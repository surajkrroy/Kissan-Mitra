const router = require("express").Router();
const { authenticate, allowRoles } = require("../../middleware/auth");
const asyncHandler = require("../../utils/asyncHandler");
const Product = require("../catalogue/product.model");
const Order = require("../orders/order.model");
const User = require("../users/user.model");

const review = require("../users/verification");

router.use(authenticate, allowRoles("admin"));
router.use((_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});

router.get("/overview", asyncHandler(async (req, res) => {
  const scope = await review.publicScope(req);
  const [buyers, farmers, listings, openOrders] = await Promise.all([
    User.countDocuments({ role: "buyer" }),
    User.countDocuments({ role: "farmer" }),
    Product.countDocuments({ ...scope, status: "active", quantityKg: { $gt: 0 } }),
    Order.countDocuments({ status: { $in: ["placed", "accepted", "packed", "shipped"] } }),
  ]);
  res.json({ success: true, data: { buyers, farmers, listings, openOrders } });
}));

const reports = require("./reports");
router.get("/workload", reports.workload);
router.get("/payments", reports.payments);
router.get("/activity", reports.activity);

function directory(model, fields, searchFields, filterField, allowed) {
  return asyncHandler(async (req, res) => {
    const page = Number(req.query.page ?? 1);
    const limit = 12;
    const { q = "", filter = "" } = req.query;
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000 ||
        typeof q !== "string" || q.length > 80 || (filter !== "" && !allowed.includes(filter))) {
      return res.status(400).json({ success: false, message: "Invalid directory filters" });
    }
    const where = filter ? { [filterField]: filter } : {};
    if (q.trim()) {
      const pattern = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      where.$or = searchFields.map(field => ({ [field]: pattern }));
    }
    const query = model.find(where).select(fields).sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit).limit(limit);
    if (model === Product) query.populate("farmer", "name");
    const [data, total] = await Promise.all([query.lean(), model.countDocuments(where)]);
    res.json({ success: true, data, pagination: { page, total, pages: Math.ceil(total / limit) } });
  });
}

router.get("/accounts/:id/orders", asyncHandler(async (req,res)=>{
  if (!require("mongoose").isObjectIdOrHexString(req.params.id) || !await User.exists({_id:req.params.id,role:"buyer"}))
    return res.status(404).json({message:"Buyer unavailable."});
  const page = Number(req.query.page || 1);
  if (!Number.isSafeInteger(page) || page<1 || page>100000) return res.sendStatus(400);
  const data = await Order.find({buyer:req.params.id}).select("items.name items.quantityKg totalAmount status returnStatus createdAt")
    .sort({createdAt:-1,_id:-1}).skip((page-1)*12).limit(13).lean();
  res.json({data:data.slice(0,12),more:data.length>12});
}));
router.get("/accounts", directory(User, "name role isActive createdAt",
  ["name"], "role", ["buyer", "farmer", "admin"]));
router.get("/listings", directory(Product, "name farmer quantityKg pricePerKg status location updatedAt",
  ["name", "location"], "status", ["active", "hidden", "sold_out"]));

router.get("/farmer-verifications", review.available, review.queue);
router.patch("/farmer-verifications/:id/:requestId", review.available, review.decide);

module.exports = router;
