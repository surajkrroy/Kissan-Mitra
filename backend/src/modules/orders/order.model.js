const mongoose = require("mongoose");
const orderItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
  farmer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  name: { type: String, required: true },
  tier:{type:String,enum:['retail','wholesale']}, variety:String, grade:String, groupKg:Number,
  pricePerKg: { type: Number, required: true, min: 0 },
  quantityKg: { type: Number, required: true, min: 0.01 },
  review: {
    type: new mongoose.Schema({
      version: { type: mongoose.Schema.Types.ObjectId, required: true },
      rating: { type: Number, min: 1, max: 5, required: true },
      comment: { type: String, maxlength: 500 },
      createdAt: { type: Date, required: true },
      hidden: Boolean,
    }, { _id: false }),
    default: undefined,
  },
  origin:String, pickupLocation:String, minutes:Number, capacityKg:Number, trips:Number,
  distanceKm:Number, rangeKm:Number, minimumKg:Number,
  lineTotal: { type: Number, required: true, min: 0 },
}, { _id: false });
const orderSchema = new mongoose.Schema({
  buyer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  items: { type: [orderItemSchema], validate: v => v.length > 0 },
  assignment:{type:new mongoose.Schema({
    driver:mongoose.Schema.Types.ObjectId, application:mongoose.Schema.Types.ObjectId,
    name:String, state:{type:String,enum:['offered','accepted']}, offeredAt:Date, acceptedAt:Date
  }),default:undefined},
  pickup:Boolean,
  totalAmount: { type: Number, required: true, min: 0 },
  sample: { type: Boolean, immutable: true },
  sampleNote: { type: String, maxlength: 300, immutable: true },
  labRefund: { type: String, enum: ['pending', 'confirmed'] },
  razorpayTestPayment: { type: String, immutable: true },
  labTransaction: { type: String, immutable: true },
  testPaymentId: { type: String, immutable: true },
  mobileVerified: { type: Boolean, immutable: true },
  shipment: {
    type: new mongoose.Schema({
      partner: { type: String, required: true, maxlength: 60 },
      trackingId: { type: String, required: true, maxlength: 48 },
      updatedAt: { type: Date, required: true },
      revision: { type: Number, required: true, min: 1 },
    }, { _id: false }),
    default: undefined,
  },
  deliveryAddress: { type: String, required: true, trim: true, maxlength: 500 },
  status: { type: String, enum: ["placed", "accepted", "packed", "shipped", "delivered", "cancelled"], default: "placed", index: true },
  returnStatus: { type: String, enum: ["return_requested", "return_approved", "return_rejected", "returned"] },
  returnReason: { type: String, maxlength: 300 },
  statusHistory: [{ status: String, at: { type: Date, default: Date.now }, by: { type: mongoose.Schema.Types.ObjectId, ref: "User" } }],
}, { timestamps: true, versionKey: false });
module.exports = mongoose.model("Order", orderSchema);
