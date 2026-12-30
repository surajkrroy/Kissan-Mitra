const router = require("express").Router();
const mongoose = require("mongoose");
const { authenticate, allowRoles } = require("../../middleware/auth");
const asyncHandler = require("../../utils/asyncHandler");
const review = require("../users/verification");
const Product = require("../catalogue/product.model");
const Order = require("./order.model");
const verifyLabPayment = require("./upiLab");
const { createHash } = require("node:crypto");
const razorpay = require("./razorpayTest");
const { verifiedContact } = require("../auth/mobile");
const customerReviews = require("./customerReviews");
const requirePrepayment = req => req.app.locals.requirePrepayment === true || process.env.KM_REQUIRE_PREPAYMENT === "1";
router.use(authenticate);
const {quantityWindow}=require('../catalogue/load.mjs');
const {tradeQuotes,enforceTrade} = require('../catalogue/trade.mjs');
const {routesFor}=require("./logistics");
const { quote, sampleQuote, enforce, settlement } = require("./delivery");
const User = require("../users/user.model");
const { area } = require("../catalogue/nearby");
const offers = require('./offers')
router.use('/offers', offers.router)
router.use("/support", require("./support"));
router.post("/quote", allowRoles("buyer"), asyncHandler(async(req,res)=>{
  const { ids, center, pickup=false } = req.body || {};
  if (typeof pickup!=='boolean'||(pickup&&req.body.sample)) return res.status(422).json({message:'Invalid pickup selection.'});
  if (!Array.isArray(ids) || !ids.length || ids.length>30 || !ids.every(id=>typeof id==="string" && mongoose.isObjectIdOrHexString(id)))
    return res.status(422).json({message:"Check cart items."});
  const products = await Product.find({_id:{$in:ids},status:"active"}).lean();
  if (products.length!==ids.length) return res.status(409).json({message:"A crop is unavailable. Review your cart."});
  const amounts=req.body.quantities;
  if (amounts!==undefined && (!Array.isArray(amounts) || amounts.length!==ids.length ||
    amounts.some(n=>!Number.isFinite(n)||n<=0))) return res.status(422).json({message:'Invalid quantities.'});
  const quantities=new Map(ids.map((id,i)=>[id.toLowerCase(),amounts?.[i]]))
  const deal=await offers.held(req.body.offerId,req.user.id,products,quantities,req.body.sample)
  await offers.availability(products,deal?._id)
  const routes=await routesFor(products,center,pickup);
  const lines=amounts ? tradeQuotes(products,quantities) : new Map();
  offers.applyRate(lines,deal)
  res.set("Cache-Control","no-store").json({data:products.map(p=>{
    const kg=amounts?.[ids.findIndex(id=>id.toLowerCase()===String(p._id))];
    if (req.body.sample===true) return sampleQuote(p,center,routes,kg);
    const q=quote(p,center,{pickup,routes,kg});
    const line=lines.get(q.id);
    if (line) q.trade=line;
    // An unpriced lookup (product page) knows no other batches yet.
    if (!amounts || (!p.trade && !pickup && !p.delivery?.bands)) return q;
    const limits=quantityWindow({
      stock:q.stock, quantity:kg,
      minimum:Math.max(q.minimumKg,line?.minimumKg ?? p.trade?.minimum ?? 1),
      maximum:line?.maximumKg ?? p.trade?.maximum ?? 5000,
      threshold:line?.threshold ?? p.trade?.threshold,
      otherKg:line ? line.groupKg-kg : 0,
      cashOnly:line?.cashOnly || q.payment==='cod',
      vehicle:pickup ? undefined : p.delivery?.vehicle,
    });
    const routeBlocked=q.issue && !q.overCapacity;
    delete q.overCapacity;
    if (line?.tier==='wholesale') {
      if (limits.possible && (line.cashOnly || q.payment==='cod')) q.issue ||= 'Wholesale requires online payment. Reduce the group weight.';
      q.payment='online';
    }
    if (!limits.possible) q.issue ||= 'No valid quantity fits this batch. Check stock, delivery limits and other batches.';
    if (line?.conflict || routeBlocked) {
      limits.possible=false;
      delete limits.suggestedKg;
      q.issue ||= line.issue;
    }
    Object.assign(q,limits);
    return q;
  })});
}));

router.post("/:id/reviews/:product", allowRoles("buyer"), customerReviews.submit);
router.delete("/:id/reviews/:product/:version", allowRoles("buyer"), customerReviews.withdraw);

router.get("/payment-options", allowRoles("buyer"), (req, res) => {
  res.set("Cache-Control", "private, no-store").json({
    razorpayTest: razorpay.enabled(),
    prepaymentRequired: requirePrepayment(req),
    simulator: !requirePrepayment(req) && req.app.locals.paymentSimulator === true,
    upiLab: req.app.locals.paymentSimulator === true && req.app.locals.upiLab === true,
  });
});

// Keep the original collection so existing test receipts remain readable.
const Receipt = mongoose.model("CheckoutReceipt", new mongoose.Schema({
  _id: String,
  request: String,
  orders: [mongoose.Schema.Types.ObjectId],
  closed: Boolean,
  rzpStarted: Boolean, rzpOrder: String, rzpAmount: Number, rzpKey: String,
  labDue: Date,
  sentTarget: Number,
  refundedPaise: Number,
  revision: { type: Number, default: 0 },
}, { versionKey: false, collection: "testreceipts" }));
const validKey = key => typeof key === "string" &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(key);

router.get("/attempts/:id", allowRoles("buyer"), asyncHandler(async (req, res) => {
  if (!validKey(req.params.id)) return res.status(400).json({ message: "Invalid checkout ID." });
  const receipt = await Receipt.findById(req.user.id + ":" + req.params.id).lean();
  res.set("Cache-Control", "private, no-store").json({
    state: receipt?.orders.length ? "placed" : receipt?.closed ? "closed" : receipt ? "pending" : "unknown",
    orderIds: receipt?.orders || [],
  });
}));

// A delayed POST cannot place an order after the buyer closes an unresolved attempt.
router.post("/attempts/:id/close", allowRoles("buyer"), asyncHandler(async (req, res) => {
  if (!validKey(req.params.id)) return res.status(400).json({ message: "Invalid checkout ID." });
  const id = req.user.id + ":" + req.params.id;
  try {
    const result = await Receipt.findOneAndUpdate(
      { _id: id, "orders.0": { $exists: false } }, { $set: { closed: true } },
      { upsert: true, returnDocument: "after" }
    );
    if (result.labDue && req.app.locals.upiLab) {
      await Receipt.updateOne({ _id: id, labDue: { $exists: true } }, { $set: { labDue: new Date() } });
      await require("./labRefund").check(id);
    }
    return res.json({ state: result.closed ? "closed" : "pending" });
  } catch (error) {
    if (error.code !== 11000) throw error;
    return res.status(409).json({ message: "Checkout changed. Check its status again." });
  }
}));

function totalFor(items) {
  return Math.round(items.reduce((sum, item) => sum + item.lineTotal, 0) * 100) / 100;
}

function farmerView(order, farmerId) {
  const items = order.items.filter(item => String(item.farmer) === farmerId);
  if (items.length === order.items.length) return order;

  // Legacy mixed orders have one shared status. Keep them read-only.
  return {
    ...order,
    items,
    totalAmount: totalFor(items),
    statusHistory: (order.statusHistory || []).map(({ status, at }) => ({ status, at })),
    canUpdateStatus: false,
  };
}

router.post("/", allowRoles("buyer"), asyncHandler(async (req, res) => {
  const { items, deliveryAddress, paymentMethod = "cod", attemptId: bodyId, scenario } = req.body || {};
  const { sample = false, sampleNote = "",pickup=false } = req.body || {};
  if (typeof pickup!=='boolean'||(pickup&&sample)) return res.status(422).json({message:'Invalid pickup selection.'});
  if (typeof sample !== "boolean" || typeof sampleNote !== "string" ||
      (!sample && sampleNote) || sampleNote.length > 300) {
    return res.status(422).json({ message: "Invalid sample details." });
  }
  if (sample && (paymentMethod !== "cod" || !Array.isArray(items) || items.length !== 1 ||
      !Number.isInteger(items[0]?.quantityKg) || items[0].quantityKg < 1 || items[0].quantityKg > 10 ||
      !Number.isFinite(items[0].expectedPricePerKg) || typeof deliveryAddress !== "string" ||
      deliveryAddress.trim().length > 500)) {
    return res.status(422).json({ message: "Samples require one crop, 1–10 whole kg, listed price, delivery address and cash on delivery." });
  }
  const online = paymentMethod === "razorpay-test";
  if (online && !razorpay.enabled()) return res.status(403).json({ message: "Razorpay test checkout disabled." });
  if (online && typeof deliveryAddress === "string" && deliveryAddress.trim().length > 500) {
    return res.status(422).json({ message: "Delivery address is too long." });
  }
  const lab = paymentMethod === "upi-lab";
  const simulation = paymentMethod === "simulator" || lab;
  if (lab && req.app.locals.upiLab !== true) {
    return res.status(403).json({ message: "UPI Lab is disabled." });
  }
  if (simulation && req.app.locals.paymentSimulator !== true) {
    return res.status(403).json({ message: "Test payments are available only on the local site." });
  }
  if (lab ? scenario !== undefined : simulation ? !["approve", "decline", "cancel"].includes(scenario)
      : (!online && paymentMethod !== "cod") || scenario !== undefined) {
    return res.status(422).json({ message: "Invalid payment option." });
  }
  const attemptId = req.get("Idempotency-Key") ?? bodyId;
  if (!validKey(attemptId) || (bodyId !== undefined && attemptId !== bodyId)) {
    return res.status(400).json({ message: "A matching UUID checkout key is required. Reload checkout." });
  }
  if (!Array.isArray(items) || !items.length || items.length > 30 || typeof deliveryAddress !== "string" || deliveryAddress.trim().length < 8) return res.status(422).json({ success: false, message: "Provide order items and a complete delivery address" });
  const normalized = new Map();
  const expectedPrices = new Map();
  for (const item of items) {
    if (!item || !mongoose.isValidObjectId(item.productId) || !Number.isFinite(Number(item.quantityKg)) || Number(item.quantityKg) <= 0) return res.status(422).json({ success: false, message: "Each item needs a valid productId and positive quantityKg" });
    const key = String(item.productId).toLowerCase();
    if (item.expectedPricePerKg !== undefined) {
      const price = item.expectedPricePerKg;
      if (!Number.isFinite(price) || price < 0 || (!sample && price === 0) ||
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
  const offerId=items.find(i=>i.offerId!==undefined)?.offerId
  if (offerId!==undefined && (items.length!==1 || sample || paymentMethod==='cod'))
    return res.status(422).json({message:'Checkout one negotiated crop with online payment.'})
  const receiptId = req.user.id + ":" + attemptId;
  const center = pickup ? null : area(req.body.center);
  const fingerprint = createHash("sha256")
    .update(JSON.stringify([items, deliveryAddress.trim(), ...(paymentMethod === "simulator" ? [] : [paymentMethod]), ...(sample ? ["sample", sampleNote.trim()] : []), ...(pickup ? ["pickup"] : []), ...(center ? [center] : [])]))
    .digest("hex");
  // Honour completed retries from before a policy change. A new order needs
  // an independent provider check, never a client-selected approval scenario.
  if (requirePrepayment(req) && !online && !lab &&
      !await Receipt.exists({ _id: receiptId, request: fingerprint, "orders.0": { $exists: true } })) {
    return res.status(409).json({ message: "Prepayment required. COD, samples and manual simulation are unavailable." });
  }
  // Bind the key before contacting a separate service, even if MongoDB later aborts.
  try {
    await Receipt.updateOne({ _id: receiptId }, { $setOnInsert: {
      request: fingerprint, ...(lab && { labDue: new Date(Date.now() + 600000) }),
    } }, { upsert: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  // Only the opaque attempt key and integer paise go to the local lab.
  const labKey = lab && createHash("sha256").update(receiptId).digest("hex");
  if (online && review.enforced(req) && !await Receipt.exists({ _id: receiptId, "orders.0": { $exists: true } })) {
    const count = await Product.countDocuments({ _id: { $in: [...normalized.keys()] }, ...await review.publicScope(req) });
    if (count !== normalized.size) return res.status(409).json({ message: "A listing is unavailable. Review your cart." });
  }
  let routes, agreement;
  if (!await Receipt.exists({_id:receiptId, "orders.0":{$exists:true}})) {
    const crops = await Product.find({_id:{$in:[...normalized.keys()]}}).lean();
    routes=await routesFor(crops,center,pickup);
    agreement=await offers.held(offerId,req.user.id,crops,normalized,sample)
    if (online || agreement) {
      await offers.availability(crops,agreement?._id)
      for (const p of crops) {
        const kg=normalized.get(String(p._id))
        if (kg>p.quantityKg) throw Object.assign(Error('Insufficient stock for checkout.'),{statusCode:409})
        enforce(p,center,kg,paymentMethod,sample,pickup,routes)
      }
    }
    if (agreement) {
      if (expectedPrices.get(agreement.product)!==agreement.paise/100)
        return res.status(409).json({message:'Check the agreed rate.'})
      if (online || lab) {
        if (!await Receipt.exists({_id:receiptId,request:fingerprint,closed:{$ne:true}}))
          return res.status(409).json({message:'Checkout closed or changed.'})
        await offers.claim(agreement,receiptId)
      }
    }
  }
  const paid = online && await razorpay.prepare(Receipt, receiptId, fingerprint, normalized, expectedPrices, req.body.proof, agreement);
  if (paid?.checkout) return res.status(202).set("Cache-Control", "no-store").json({ checkout: paid.checkout });
  let verified;
  const session = await mongoose.startSession();
  let orders;
  try {
    orders = await session.withTransaction(async () => {
      const prior = await Receipt.findById(receiptId).session(session);
      if (!prior || prior.closed || prior.request !== fingerprint) {
        throw Object.assign(new Error("Checkout closed or details changed. Review My Orders."), { statusCode: 409 });
      }
      if (prior.orders.length) {
        const existing = await Order.find({ _id: { $in: prior.orders }, buyer: req.user.id }).select("-assignment").session(session);
        const byId = new Map(existing.map(order => [String(order._id), order]));
        if (existing.length !== prior.orders.length) throw Error("Incomplete checkout receipt");
        return prior.orders.map(id => byId.get(String(id)));
      }
      // Concurrent submissions conflict here, before stock or lab activity.
      await Receipt.updateOne({ _id: receiptId }, { $inc: { revision: 1 } }, { session });
      const groups = new Map();
      const listings=await Product.find({_id:{$in:[...normalized.keys()]}}).session(session).lean();
      const deal=await offers.held(offerId,req.user.id,listings,normalized,sample,session)
      await offers.availability(listings,deal?._id,session)
      const lines=sample ? new Map() : tradeQuotes(listings,normalized);
      offers.applyRate(lines,deal)
      if (deal) await offers.claim(deal,receiptId,session)
      for (const [productId, quantityKg] of normalized) {
        const line=lines.get(productId);
        enforceTrade(line,paymentMethod);
        const available=listings.find(p=>String(p._id)===productId)
        if (available && available.quantityKg<quantityKg)
          throw Object.assign(Error('One or more products are unavailable or have insufficient stock'),{statusCode:409})
        const product = await Product.findOneAndUpdate({ _id: productId, status: "active", quantityKg: { $gte: quantityKg } }, { $inc: { quantityKg: -quantityKg } }, { returnDocument: "after", session });
        if (!product) { const error = new Error("One or more products are unavailable or have insufficient stock"); error.statusCode = 409; throw error; }
        if (!groups.has(String(product.farmer)) && !await review.canList(req, product.farmer, session)) {
          throw Object.assign(new Error("A listing is awaiting farmer approval. Review your cart."), { statusCode: 409 });
        }
        // A mismatch aborts the whole checkout, including earlier stock deductions.
        const unitPrice=sample ? sampleQuote(product,center).samplePrice : (line?.price ?? product.pricePerKg);
        if (expectedPrices.has(productId) && expectedPrices.get(productId) !== unitPrice) {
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
        groups.get(farmerId).push({ ...enforce(product, center, quantityKg, paymentMethod, sample,pickup,routes), product: product._id, farmer: product.farmer, name: product.name, origin:product.location, pricePerKg: unitPrice, quantityKg,
          ...(line && {tier:line.tier,groupKg:line.groupKg,variety:product.trade.variety,grade:product.trade.grade}),
          lineTotal: (line?.linePaise ?? Math.round(unitPrice * quantityKg * 100)) / 100 });
      }
      const documents = Array.from(groups.values(), items => ({
        buyer: req.user.id,
        ...(pickup && {pickup:true}),
        ...(sample && { sample: true, sampleNote: sampleNote.trim() }),
        ...((simulation || online) && { testPaymentId: attemptId }),
        ...(online && { razorpayTestPayment: paid.id }),
        items,
        totalAmount: totalFor(items),
        ...(verifiedContact(req.body.contact, deliveryAddress.trim()) && { mobileVerified: true }),
        deliveryAddress: deliveryAddress.trim(),
        statusHistory: [{ status: "placed", by: req.user.id }],
      }));
      if (online && (!paid.id || prior.rzpOrder !== paid.orderId ||
          documents.reduce((sum, doc) => sum + Math.round(doc.totalAmount * 100), 0) !== paid.amount)) {
        throw Object.assign(Error("Test payment total changed. Review checkout."), { statusCode: 409 });
      }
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
      await Receipt.updateOne({ _id: receiptId }, { $set: { orders: created.map(o => o._id) }, $unset: { labDue: 1 } }, { session });
      return created;
    });
  } finally { await session.endSession(); }
  const single = orders.length === 1;
  res.status(201).json({
    success: true,
    message: single ? "Order placed" : "Orders placed",
    data: single ? orders[0] : orders,
  });
}));
// Return only the event metadata needed by the in-app inbox.
router.get("/notifications", allowRoles("buyer", "farmer"), asyncHandler(async (req, res) => {
  const id = new mongoose.Types.ObjectId(req.user.id);
  const farmer = req.user.role === "farmer";
  const scope = farmer ? { "items.farmer": id } : req.user.role === "buyer" ? { buyer: id } : {};
  const data = await Order.aggregate([
    { $match: scope },
    { $project: {
      statusHistory: 1, sample: 1,
      test: { $ne: [{ $ifNull: ["$testPaymentId", null] }, null] },
      crops: { $map: {
        input: farmer ? { $filter: { input: "$items", as: "item", cond: { $eq: ["$$item.farmer", id] } } } : "$items",
        as: "item", in: "$$item.name"
      } }
    } },
    { $unwind: { path: "$statusHistory", includeArrayIndex: "position" } },
    { $match: { "statusHistory.at": { $type: "date" } } },
    { $sort: { "statusHistory.at": -1, _id: -1, position: -1 } },
    { $limit: 50 },
    { $project: {
      _id: 0, orderId: "$_id", status: "$statusHistory.status", at: "$statusHistory.at",
      position: 1, crops: 1, sample: 1, test: 1
    } }
  ]);
  res.set("Cache-Control", "private, no-store").json({ success: true, data });
}));

router.get("/mine", asyncHandler(async (req, res) => {
  let filter;
  if (req.user.role === "buyer") filter = { buyer: req.user.id };
  else if (req.user.role === "farmer") filter = { "items.farmer": req.user.id };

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
  for(const order of data) {
    if(req.user.role==='buyer') delete order.assignment;
    else if(order.assignment) {
      const {_id,name,state}=order.assignment;
      order.assignment={_id,name,state};
    }
  }
  const ids = data.filter(o=>o.testPaymentId).map(o=>o._id);
  const holds = ids.length ? await User.aggregate([
    {$match:{"tickets.orderId":{$in:ids}}}, {$unwind:"$tickets"},
    {$match:{"tickets.orderId":{$in:ids},"tickets.closed":false,"tickets.kind":"Complaint"}},
    {$group:{_id:"$tickets.orderId"}}
  ]) : [];
  const disputed = new Set(holds.map(row=>String(row._id)));
  for (const order of data) order.settlement = settlement(order, disputed.has(String(order._id)));
  res.json({ success: true, data });
}));
router.patch("/:id/status", allowRoles("buyer", "farmer"), asyncHandler(async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(400).json({ success: false, message: "Invalid order ID" });
  const buyer = req.user.role === "buyer";
  const nextStatus = req.body?.status;
  if (typeof nextStatus !== "string") return res.status(400).json({ success: false, message: "Status required" });
  const allowedTransitions = { placed: ["accepted", "cancelled"], accepted: ["packed", "cancelled"], packed: ["shipped"], shipped: ["delivered"] };
  const order = await Order.findById(req.params.id);
  if (!order) return res.status(404).json({ success: false, message: "Order not found" });
  if (buyer && (String(order.buyer) !== req.user.id || !(order.pickup&&nextStatus==="delivered") && !["cancelled", "return_requested"].includes(nextStatus))) {
    return res.status(403).json({ success: false, message: "Action not allowed" });
  }
  if (!buyer &&
      !order.items.every(item => String(item.farmer) === req.user.id)) {
    return res.status(403).json({ success: false, message: "You can manage only orders entirely from your farm" });
  }
  // The original shipment and status commit together. Later corrections use a
  // revision so a stale tab cannot silently overwrite another dispatch update.
  let shipment;
  if(order.assignment && nextStatus==='shipped') {
    if(order.assignment.state!=='accepted'||order.status!=='packed'||req.body.shipment!==undefined)
      return res.status(409).json({message:'Wait for acceptance and use the assigned partner.'});
    if(!await User.exists({_id:order.assignment.driver,role:'partner',isActive:true,'partner._id':order.assignment.application,'partner.status':'approved'}))
      return res.status(409).json({message:'Partner no longer available.'});
    shipment={partner:order.assignment.name.slice(0,60),trackingId:'KM-'+order.assignment._id,updatedAt:new Date(),revision:1};
  }
  if (order.pickup) {
    allowedTransitions.packed=buyer?['delivered']:[];
    if(req.body.shipment!==undefined) return res.status(409).json({message:'Pickup orders cannot be shipped.'});
  }
  if (req.body.shipment !== undefined) {
    const { partner, trackingId, revision } = req.body.shipment || {};
    if (nextStatus !== "shipped" || !["packed", "shipped"].includes(order.status)) {
      return res.status(409).json({ message: "Tracking can only be added at dispatch or while in transit." });
    }
    if (typeof partner !== "string" || !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} &().'-]{1,59}$/u.test(partner.trim()) ||
        typeof trackingId !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{2,47}$/.test(trackingId.trim())) {
      return res.status(422).json({ message: "Enter a partner name and a 3–48 character tracking ID using letters, numbers, - or _." });
    }
    if (revision !== (order.shipment?.revision || 0)) {
      return res.status(409).json({ message: "Shipment changed. Refresh before editing." });
    }
    shipment = { partner: partner.trim(), trackingId: trackingId.trim(), revision: revision + 1, updatedAt: new Date() };
    if (order.status === "shipped") {
      const updated = await Order.findOneAndUpdate(
        { _id: order._id, status: "shipped", "shipment.revision": revision || null },
        { $set: { shipment }, $push: { statusHistory: { status: "tracking_updated", by: req.user.id, at: shipment.updatedAt } } },
        { returnDocument: "after", runValidators: true }
      );
      if (!updated) return res.status(409).json({ message: "Refresh to see the latest shipment." });
      return res.json({ success: true, data: updated });
    }
  }
  // Keep delivery history intact. A returned crop needs inspection before resale.
  if (["return_requested", "return_approved", "return_rejected", "returned"].includes(nextStatus)) {
    if (buyer !== (nextStatus === "return_requested")) {
      return res.status(403).json({ success: false, message: "Action not allowed" });
    }
    const previous = nextStatus === "return_requested" ? null :
      nextStatus === "returned" ? "return_approved" : "return_requested";
    const changes = { returnStatus: nextStatus };
    if (buyer) {
      const reason = req.body.reason;
      if (typeof reason !== "string" || !reason.trim() || reason.trim().length > 300) {
        return res.status(422).json({ success: false, message: "Enter a return reason (1–300 characters)." });
      }
      changes.returnReason = reason.trim();
    }
    const updated = await Order.findOneAndUpdate(
      { _id: order._id, status: "delivered", returnStatus: previous, ...(buyer && { buyer: req.user.id }) },
      { $set: changes, $push: { statusHistory: { status: nextStatus, by: req.user.id, at: new Date() } } },
      { returnDocument: "after", runValidators: true }
    );
    if (!updated) return res.status(409).json({ success: false, message: "Return unavailable. Check the latest order status." });
    updated.assignment=undefined;
    return res.json({ success: true, data: updated });
  }
  if (!allowedTransitions[order.status]?.includes(nextStatus)) return res.status(409).json({ success: false, message: `Cannot change order from ${order.status} to ${nextStatus}` });
  const session = await mongoose.startSession();

  const refundId = nextStatus === "cancelled" && order.labTransaction && order.testPaymentId
    ? order.buyer + ":" + order.testPaymentId : null;
  const originalStatus = order.status;
  let committedOrder;
  try {
    committedOrder = await session.withTransaction(async () => {
      const updatedOrder = await Order.findOneAndUpdate(
        { _id: order._id, status: originalStatus, ...(originalStatus==='packed' &&
          (order.assignment?{'assignment._id':order.assignment._id,'assignment.state':order.assignment.state}:{assignment:null})) },
        {
          $set: { status: nextStatus, ...(shipment && { shipment }), ...(refundId && { labRefund: "pending" }) },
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

      if (refundId) {
        await Receipt.updateOne({ _id: refundId, orders: order._id },
          { $set: { labDue: new Date() }, $inc: { revision: 1 } }, { session });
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
  if (refundId && req.app.locals.upiLab === true) {
    await require("./labRefund").check(refundId);
    committedOrder = await Order.findById(order._id);
  }
  res.json({ success: true, message: "Order status updated", data: committedOrder.toObject({ transform: (_doc, row) => { delete row.assignment; return row; } }) });
}));
module.exports = router;
