
const router = require("express").Router();
const mongoose = require("mongoose");
const { authenticate, allowRoles } = require("../../middleware/auth");
const asyncHandler = require("../../utils/asyncHandler");
const { area, nearbyPipeline } = require("./nearby");
const review = require("../users/verification");
const Product = require("./product.model");
const { availability,guardEdit } = require('../orders/offers')
const Order = require("../orders/order.model");

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const validId = (id) => mongoose.isValidObjectId(id);

const {policyIssue}=require('./load.mjs');
const {validateTrade,perKg} = require('./trade.mjs');
function validatePricing(body,existing) {
  if (body.trade === undefined && !existing?.trade) return;
  const t = body.trade === undefined ? existing.trade : body.trade;
  const error = validateTrade(t, typeof body.category==='string'?body.category.trim():existing?.category);
  if (error) return error;
  const rate = perKg(t.retail,t.unitKg);
  if (body.pricePerKg!==undefined && Number(body.pricePerKg)!==rate) return 'Retail price does not match the selected unit.';
  if (body.trade!==undefined) body.pricePerKg=rate;
}

const editableFields = [
  "name",
  "description",
  "category",
  "pricePerKg", "trade",
  "quantityKg",
  "location",
  "farmArea", "pickupKg", "samples", "paymentMode", "delivery",
  "harvestDate",
  "imageUrl",
];

function validateProductInput(body, partial = false) {
  if (body.pickupKg!=null && (!Number.isInteger(body.pickupKg)||body.pickupKg<5||body.pickupKg>5000))
    return "Pickup minimum must be 5–5,000 whole kg.";
  const s=body.samples;
  if (s!==undefined && (!s || !['off','paid','free'].includes(s.mode) ||
      !Number.isInteger(s.maxKg) || s.maxKg<1 || s.maxKg>10)) return "Choose a sample option and a limit of 1–10 kg.";
  if (!require("../orders/delivery").validPolicy(body.delivery)) return "Check delivery limits, ascending weight bands and vehicle capacity. Use whole numbers.";
  if (!partial && body.delivery && !area(body.farmArea)) return "Attach the farm area for delivery limits";
  if (body.paymentMode !== undefined && !["cod","online","both"].includes(body.paymentMode)) return "Invalid payment mode";
  if (body.farmArea != null && !area(body.farmArea)) return "Invalid farm area";
  const stringLimits = {
    name: 100,
    description: 2000,
    category: 60,
    location: 160,
    imageUrl: 1000,
  };

  for (const [field, maxLength] of Object.entries(stringLimits)) {
    if (!Object.hasOwn(body, field)) continue;
    if (typeof body[field] !== "string") {
      return `${field} must be text`;
    }
    if (body[field].length > maxLength) {
      return `${field} is too long`;
    }
    if (
      ["name", "category", "location"].includes(field) &&
      !body[field].trim()
    ) {
      return `${field} is required`;
    }
  }

  if (!partial) {
    for (const field of ["name", "category", "location"]) {
      if (typeof body[field] !== "string" || !body[field].trim()) {
        return `${field} is required`;
      }
    }
  }

  if (Object.hasOwn(body, "name") && body.name.trim().length < 2) {
    return "Name must contain at least 2 characters";
  }

  for (const field of ["pricePerKg", "quantityKg"]) {
    if (!Object.hasOwn(body, field)) {
      if (!partial) return `${field} is required`;
      continue;
    }

    const value = Number(body[field]);
    if (body[field] === "" || !Number.isFinite(value) || value <= 0) {
      return `${field} must be a positive number`;
    }
  }

  if (Object.hasOwn(body, "harvestDate") && body.harvestDate) {
    if (Number.isNaN(Date.parse(body.harvestDate))) {
      return "Invalid harvest date";
    }
  }

  if (Object.hasOwn(body, "imageUrl") && body.imageUrl) {
    try {
      const url = new URL(body.imageUrl);
      if (!["http:", "https:"].includes(url.protocol)) {
        return "Image URL must use HTTP or HTTPS";
      }
    } catch {
      return "Invalid image URL";
    }
  }

  return null;
}

// Public marketplace: active products with available stock.
const marketplace = asyncHandler(async (req, res) => {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      50,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 12)
    );

    const filter = {
      ...await review.publicScope(req),
      status: "active",
      quantityKg: { $gt: 0 },
    };

    const bounds = {};
    for (const key of ["minPrice", "maxPrice", "minStock"]) {
      const value = req.query[key];
      if (value === undefined || value === "") continue;
      if (typeof value !== "string" || !/^\d+(?:\.\d{1,2})?$/.test(value) ||
          !Number.isFinite(Number(value))) {
        return res.status(422).json({ success: false, message: "Invalid " + key });
      }
      bounds[key] = Number(value);
    }
    if (bounds.minPrice > bounds.maxPrice) {
      return res.status(422).json({ success: false, message: "Maximum price must be at least the minimum price." });
    }
    if (bounds.minPrice !== undefined || bounds.maxPrice !== undefined) {
      filter.pricePerKg = {};
      if (bounds.minPrice !== undefined) filter.pricePerKg.$gte = bounds.minPrice;
      if (bounds.maxPrice !== undefined) filter.pricePerKg.$lte = bounds.maxPrice;
    }
    if (bounds.minStock > 0) filter.quantityKg = { $gte: bounds.minStock };

    if (req.query.category) {
      filter.category = String(req.query.category).slice(0, 60);
    }

    if (req.query.location) {
      const location = String(req.query.location).slice(0, 80);
      filter.location = {
        $regex: escapeRegex(location),
        $options: "i",
      };
    }

    const term = String(req.query.q || "").trim().slice(0, 100);
    if (term) {
      const pattern = { $regex: escapeRegex(term), $options: "i" };
      filter.$or = [{ name: pattern }, { location: pattern }];
    }

    if (req.query.search) {
      filter.$text = {
        $search: String(req.query.search).slice(0, 100),
      };
    }

    const sort = {};
    if (req.query.sort === "stock") sort.quantityKg = -1;
    if (req.query.sort === "price-low") sort.pricePerKg = 1;
    if (req.query.sort === "price-high") sort.pricePerKg = -1;
    if (req.method === "POST") {
      res.set("Cache-Control", "private, no-store");
      const center = area(req.body?.center);
      const radius = req.body?.radiusKm;
      if (!center || !Number.isInteger(radius) || radius < 1 || radius > 200 ||
          !Number.isSafeInteger((page - 1) * limit)) {
        return res.status(422).json({ message: "Choose a valid location and range from 1 to 200 km." });
      }
      if (!req.query.sort || req.query.sort === "nearest") sort.distanceKm = 1;
      const [result] = await Product.aggregate(nearbyPipeline(filter, center, radius, sort, page, limit));
      const total = result.counts[0]?.total || 0;
      const items = await Product.populate(result.items, { path: "farmer", select: "name address" });
      await availability(items)
      return res.json({ success: true, data: items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
    }
    const [items, total] = await Promise.all([
      Product.find(filter).select("-farmArea")
        .populate("farmer", "name address")
        .sort({ ...sort, createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Product.countDocuments(filter),
    ]);
    await availability(items)

    res.json({
      success: true,
      data: items,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  });
router.get("/", marketplace);
router.post("/nearby", marketplace);

// Farmer's own products, including hidden and sold-out listings.
router.get(
  "/mine",
  authenticate,
  allowRoles("farmer"),
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      50,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 12)
    );

    const filter = { farmer: req.user.id };

    const [items, total] = await Promise.all([
      Product.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Product.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: items,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  })
);

router.get("/:id/reviews", require("../orders/customerReviews").list);

// Public product details: active products only.
router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    if (!validId(req.params.id)) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    const item = await Product.findOne({
      ...await review.publicScope(req),
      _id: req.params.id,
      status: "active",
    }).select("-farmArea").populate("farmer", "name address");

    if (!item) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    await availability([item])
    res.json({ success: true, data: item });
  })
);

// Create a product.
router.post(
  "/",
  authenticate,
  allowRoles("farmer"),
  asyncHandler(async (req, res) => {
    if (!await review.canList(req, req.user.id)) {
      return res.status(403).json({ message: "Farmer approval is required before publishing. Open My profile." });
    }
    const error = validatePricing(req.body) || validateProductInput(req.body) || policyIssue(req.body);

    if (error) {
      return res.status(422).json({ success: false, message: error });
    }

    const data = await Product.create({
      farmer: req.user.id,
      name: req.body.name.trim(),
      description: req.body.description || "",
      category: req.body.category.trim(),
      trade:req.body.trade, pricePerKg: Number(req.body.pricePerKg),
      quantityKg: Number(req.body.quantityKg),
      location: req.body.location.trim(),
      pickupKg:req.body.pickupKg, samples:req.body.samples, paymentMode:req.body.paymentMode, delivery:req.body.delivery,
      farmArea: area(req.body.farmArea) || undefined,
      harvestDate: req.body.harvestDate || undefined,
      imageUrl: req.body.imageUrl || "",
    });

    res.status(201).json({
      success: true,
      message: "Product listed",
      data,
    });
  })
);

// Edit a product or change its visibility.
router.patch(
  "/:id",
  authenticate,
  allowRoles("farmer"),
  asyncHandler(async (req, res) => {
    if (!validId(req.params.id)) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    if (
      req.user.role !== "admin" &&
      product.farmer.toString() !== req.user.id
    ) {
      return res.status(403).json({
        success: false,
        message: "You can update only your own products",
      });
    }

    const conflict = "Listing changed. Reopen it to review the latest stock.";
    if (Object.hasOwn(req.body, "expectedUpdatedAt") &&
        req.body.expectedUpdatedAt !== product.updatedAt?.toISOString()) {
      return res.status(409).json({ success: false, message: conflict });
    }
    // Include the version read above in the save condition, even for legacy clients.
    await guardEdit(product)
    product.$where = { updatedAt: product.updatedAt };
    const allowedKeys = [...editableFields, "status", "expectedUpdatedAt"];
    const unknownKeys = Object.keys(req.body).filter(
      (key) => !allowedKeys.includes(key)
    );

    if (unknownKeys.length) {
      return res.status(422).json({
        success: false,
        message: `Unsupported fields: ${unknownKeys.join(", ")}`,
      });
    }

    const error = validatePricing(req.body,product) || validateProductInput(req.body, true);

    if (error) {
      return res.status(422).json({ success: false, message: error });
    }

    if (
      Object.hasOwn(req.body, "status") &&
      !["active", "hidden", "sold_out"].includes(req.body.status)
    ) {
      return res.status(422).json({
        success: false,
        message: "Invalid status",
      });
    }

    if (Object.hasOwn(req.body, "location") && req.body.location.trim() !== product.location &&
        !Object.hasOwn(req.body, "farmArea")) product.farmArea = undefined;
    for (const field of editableFields) {
      if (!Object.hasOwn(req.body, field)) continue;

      let value = req.body[field];

      if (["pricePerKg", "quantityKg"].includes(field)) {
        value = Number(value);
      } else if (
        ["name", "category", "location"].includes(field)
      ) {
        value = value.trim();
      } else if (field === "harvestDate" && !value) {
        value = undefined;
      }

      product[field] = field === "farmArea" ? area(value) || undefined : value;
    }

    if (["trade","pickupKg","delivery","paymentMode"].some(k=>Object.hasOwn(req.body,k))) {
      const conflict=policyIssue(product);
      if (conflict) return res.status(422).json({message:conflict});
    }
    if (product.delivery && !product.farmArea) return res.status(422).json({message:"Attach the farm area for delivery limits"});
    if (Object.hasOwn(req.body, "status")) {
      product.status = req.body.status;
    }

    if (product.status === "sold_out" && product.quantityKg > 0 &&
        Object.hasOwn(req.body, "quantityKg") && !Object.hasOwn(req.body, "status")) {
      product.status = "active";
    }
    if (product.status === "active" && product.quantityKg === 0) {
      product.status = "sold_out";
    }

    if (product.status === "active" && !await review.canList(req, product.farmer)) {
      return res.status(403).json({ message: "The farmer needs approval before this listing can go live." });
    }
    try {
      await product.save();
    } catch (err) {
      if (err.name === "DocumentNotFoundError") {
        return res.status(409).json({ success: false, message: conflict });
      }
      throw err;
    }

    res.json({
      success: true,
      message: "Product updated",
      data: product,
    });
  })
);

// Delete a product.
router.delete(
  "/:id",
  authenticate,
  allowRoles("farmer"),
  asyncHandler(async (req, res) => {
    if (!validId(req.params.id)) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    if (
      req.user.role !== "admin" &&
      product.farmer.toString() !== req.user.id
    ) {
      return res.status(403).json({
        success: false,
        message: "You can delete only your own products",
      });
    }

    // Checkout writes this same document, so a concurrent sale forces a retry.
    await mongoose.connection.transaction(async session => {
      await guardEdit(product,session)
      const removed = await Product.deleteOne({ _id: product._id, farmer: product.farmer }, { session });
      if (!removed.deletedCount) {
        throw Object.assign(new Error("Product not found"), { statusCode: 404 });
      }
      const pending = await Order.exists({
        "items.product": product._id,
        status: { $in: ["placed", "accepted", "packed", "shipped"] },
      }).session(session);
      if (pending) {
        throw Object.assign(new Error("This product has open orders. Hide it instead."), { statusCode: 409 });
      }
    });

    res.json({
      success: true,
      message: "Product deleted",
    });
  })
);

module.exports = router;
