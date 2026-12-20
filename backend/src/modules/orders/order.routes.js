const router = require("express").Router();
const mongoose = require("mongoose");
const { authenticate, allowRoles } = require("../../middleware/auth");
const asyncHandler = require("../../utils/asyncHandler");
const Product = require("../catalogue/product.model");
const Order = require("./order.model");
const verifyLabPayment = require("./upiLab");
const { createHash } = require("node:crypto");
router.use(authenticate);

router.get("/payment-options", allowRoles("buyer"), (req, res) => {
  res.set("Cache-Control", "private, no-store").json({
    simulator: req.app.locals.paymentSimulator === true,
    upiLab: req.app.locals.paymentSimulator === true && req.app.locals.upiLab === true,
  });
});

// Only the local launcher enables simulated payments. A single receipt covers
// every farmer in one checkout and is committed in the same transaction.
function receiptModel() {
  return mongoose.models.TestReceipt || mongoose.model("TestReceipt", new mongoose.Schema({
    _id: String,
    request: String,
    orders: [mongoose.Schema.Types.ObjectId],
  }, { versionKey: false }));
}

function totalFor(items) {
  return Math.round(items.reduce((sum, item) => sum + item.lineTotal, 0) * 100) / 100;
}

function farmerView(order, farmerId) {
  const items = order.items.filter(item => String(item.farmer) === farmerId);
  if (items.length === order.items.length) return order;

  // Legacy mixed orders have one shared status. Only admins can change it.
  return {
    ...order,
    items,
    totalAmount: totalFor(items),
    statusHistory: (order.statusHistory || []).map(({ status, at }) => ({ status, at })),
    canUpdateStatus: false,
  };
}

router.post("/", allowRoles("buyer"), asyncHandler(async (req, res) => {
  const { items, deliveryAddress, paymentMethod = "cod", attemptId, scenario } = req.body || {};
  const lab = paymentMethod === "upi-lab";
  const simulation = paymentMethod === "simulator" || lab;
  if (lab && req.app.locals.upiLab !== true) {
    return res.status(403).json({ message: "UPI Lab is disabled." });
  }
  if (simulation && req.app.locals.paymentSimulator !== true) {
    return res.status(403).json({ message: "Test payments are available only on the local site." });
  }
  if (simulation ? (typeof attemptId !== "string" || !/^[a-f0-9-]{36}$/.test(attemptId) ||
      (lab ? scenario !== undefined : !["approve", "decline", "cancel"].includes(scenario))) :
      (paymentMethod !== "cod" || scenario !== undefined || attemptId !== undefined)) {
    return res.status(422).json({ message: "Invalid payment option." });
  }
  if (!Array.isArray(items) || !items.length || items.length > 30 || typeof deliveryAddress !== "string" || deliveryAddress.trim().length < 8) return res.status(422).json({ success: false, message: "Provide order items and a complete delivery address" });
  const normalized = new Map();
  const expectedPrices = new Map();
  for (const item of items) {
    if (!item || !mongoose.isValidObjectId(item.productId) || !Number.isFinite(Number(item.quantityKg)) || Number(item.quantityKg) <= 0) return res.status(422).json({ success: false, message: "Each item needs a valid productId and positive quantityKg" });
    const key = String(item.productId).toLowerCase();
    if (item.expectedPricePerKg !== undefined) {
      const price = item.expectedPricePerKg;
      if (!Number.isFinite(price) || price <= 0 ||
          (expectedPrices.has(key) && expectedPrices.get(key) !== price)) {
        return res.status(422).json({ success: false, message: "Invalid product price" });
      }
      expectedPrices.set(key, price);
    }
    normalized.set(key, (normalized.get(key) || 0) + Number(item.quantityKg));
  }
  if (simulation && !lab && scenario !== "approve") {
    const reason = scenario === "cancel" ? "cancelled" : "declined";
    return res.status(422).json({ message: "Test payment " + reason + ". No order placed. Your cart is unchanged." });
  }
  const receiptId = simulation ? req.user.id + ":" + attemptId : null;
  const receipt = simulation && receiptModel();
  const fingerprint = simulation && createHash("sha256")
    .update(JSON.stringify([items, deliveryAddress.trim(), ...(lab ? ["upi-lab"] : [])])).digest("hex");
  // Only the opaque attempt key and integer paise go to the local lab.
  const labKey = lab && createHash("sha256").update(receiptId).digest("hex");
  let verified;
  const session = await mongoose.startSession();
  let orders;
  try {
    orders = await session.withTransaction(async () => {
      if (simulation) {
        const prior = await receipt.findById(receiptId).session(session);
        if (prior) {
          if (prior.request !== fingerprint) {
            throw Object.assign(new Error("Test checkout already used. Review your orders."), { statusCode: 409 });
          }
          return Order.find({ _id: { $in: prior.orders }, buyer: req.user.id }).session(session);
        }
      }
      const groups = new Map();
      for (const [productId, quantityKg] of normalized) {
        const product = await Product.findOneAndUpdate({ _id: productId, status: "active", quantityKg: { $gte: quantityKg } }, { $inc: { quantityKg: -quantityKg } }, { returnDocument: "after", session });
        if (!product) { const error = new Error("One or more products are unavailable or have insufficient stock"); error.statusCode = 409; throw error; }
        // A mismatch aborts the whole checkout, including earlier stock deductions.
        if (expectedPrices.has(productId) && expectedPrices.get(productId) !== product.pricePerKg) {
          const error = new Error("Price changed. Remove " + product.name + " and add it again to review the new price.");
          error.statusCode = 409;
          throw error;
        }
        if (product.farmer.toString() === req.user.id) { const error = new Error("Farmers cannot order their own products"); error.statusCode = 403; throw error; }

        if (product.quantityKg === 0) {
          await Product.updateOne(
            { _id: product._id },
            { $set: { status: "sold_out" } },
            { session }
          );
        }

        const farmerId = String(product.farmer);
        if (!groups.has(farmerId)) groups.set(farmerId, []);
        groups.get(farmerId).push({ product: product._id, farmer: product.farmer, name: product.name, pricePerKg: product.pricePerKg, quantityKg, lineTotal: Math.round(product.pricePerKg * quantityKg * 100) / 100 });
      }
      const documents = Array.from(groups.values(), items => ({
        buyer: req.user.id,
        ...(simulation && { testPaymentId: attemptId }),
        items,
        totalAmount: totalFor(items),
        deliveryAddress: deliveryAddress.trim(),
        statusHistory: [{ status: "placed", by: req.user.id }],
      }));
      if (lab) {
        const amount = documents.reduce((sum, order) => sum + Math.round(order.totalAmount * 100), 0);
        // A MongoDB transaction retry must not submit another demo payment.
        if (!verified) verified = { amount, id: await verifyLabPayment(amount, labKey) };
        if (verified.amount !== amount) {
          throw Object.assign(Error("Demo total changed. Review your cart."), { statusCode: 409 });
        }
        for (const doc of documents) doc.labTransaction = verified.id;
      }
      const created = await Order.create(documents, { session, ordered: true });
      if (simulation) {
        await receipt.create([{ _id: receiptId, request: fingerprint, orders: created.map(o => o._id) }], { session });
      }
      return created;
    });
  } catch (error) {
    if (simulation && error.code === 11000) return res.status(409).json({ message: "Duplicate test attempt. Check My Orders." });
    throw error;
  } finally { await session.endSession(); }
  const single = orders.length === 1;
  res.status(201).json({
    success: true,
    message: single ? "Order placed" : "Orders placed",
    data: single ? orders[0] : orders,
  });
}));
router.get("/mine", asyncHandler(async (req, res) => {
  let filter;
  if (req.user.role === "buyer") filter = { buyer: req.user.id };
  else if (req.user.role === "farmer") filter = { "items.farmer": req.user.id };
  else if (req.user.role === "admin") filter = {};
  else return res.status(403).json({ success: false, message: "Access denied" });
  if (req.query.orderId !== undefined) {
    const { orderId } = req.query;
    if (typeof orderId !== "string" || !mongoose.isObjectIdOrHexString(orderId)) {
      return res.status(400).json({ success: false, message: "Invalid order ID" });
    }
    filter._id = orderId;
    res.set("Cache-Control", "private, no-store");
  }
  const orders = await Order.find(filter).populate("buyer", "name email").sort({ createdAt: -1 }).lean();
  const data = req.user.role === "farmer"
    ? orders.map(order => farmerView(order, req.user.id))
    : orders;
  res.json({ success: true, data });
}));
router.patch("/:id/status", allowRoles("farmer", "admin"), asyncHandler(async (req, res) => {
  const allowedTransitions = { placed: ["accepted", "cancelled"], accepted: ["packed", "cancelled"], packed: ["shipped"], shipped: ["delivered"] };
  const order = await Order.findById(req.params.id);
  if (!order) return res.status(404).json({ success: false, message: "Order not found" });
  if (req.user.role !== "admin" &&
      !order.items.every(item => String(item.farmer) === req.user.id)) {
    return res.status(403).json({ success: false, message: "You can manage only orders entirely from your farm" });
  }
  const nextStatus = req.body.status;
  if (!allowedTransitions[order.status]?.includes(nextStatus)) return res.status(409).json({ success: false, message: `Cannot change order from ${order.status} to ${nextStatus}` });
  const session = await mongoose.startSession();

  const originalStatus = order.status;
  let committedOrder;
  try {
    committedOrder = await session.withTransaction(async () => {
      const updatedOrder = await Order.findOneAndUpdate(
        { _id: order._id, status: originalStatus },
        {
          $set: { status: nextStatus },
          $push: {
            statusHistory: {
              status: nextStatus,
              by: req.user.id,
              at: new Date()
            }
          }
        },
        { returnDocument: "after", session, runValidators: true }
      );

      if (!updatedOrder) {
        const error = new Error("Order status has already changed");
        error.statusCode = 409;
        throw error;
      }

      if (nextStatus === "cancelled") {
        for (const item of updatedOrder.items) {
          const restored = await Product.updateOne(
            { _id: item.product },
            { $inc: { quantityKg: item.quantityKg } },
            { session }
          );

          if (restored.matchedCount !== 1) {
            const error = new Error("Product unavailable for stock restoration");
            error.statusCode = 409;
            throw error;
          }
          await Product.updateOne(
            { _id: item.product, status: "sold_out", quantityKg: { $gt: 0 } },
            { $set: { status: "active" } },
            { session }
          );
        }
      }

      return updatedOrder;
    });
  } finally {
    await session.endSession();
  }
  res.json({ success: true, message: "Order status updated", data: committedOrder });
}));
module.exports = router;
