
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: [2, "Name must contain at least 2 characters"],
      maxlength: [80, "Name cannot exceed 80 characters"],
    },

    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a valid email"],
    },

    password: {
      type: String,
      required: [true, "Password is required"],
      select: false,
    },

    role: {
      type: String,
      enum: ["farmer", "buyer", "admin", "partner"],
      required: true,
      default: "buyer",
    },

    phone: {
      type: String,
      trim: true,
      maxlength: 20,
      default: "",
    },

    address: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },

    businessRevision: { type: Number, select: false, default: undefined },
    business: {
      type: new mongoose.Schema({
        category: { type: String, required: true, enum: [
          "wholesaler", "shop", "restaurant", "supermarket", "processor", "institution",
        ] },
        name: { type: String, required: true, trim: true, maxlength: 100 },
      }, { _id: false }),
      select: false, default: undefined,
    },
    addressRevision: { type:Number, select:false, default:undefined },
    addresses: {
      type:[new mongoose.Schema({
        label:String, fullName:String, mobile:String, address:String, city:String, pinCode:String
      })], select:false, default:undefined
    },
    partner: {
      type:new mongoose.Schema({
        vehicle:String, plate:String, payloadKg:Number, status:{type:String,enum:['pending','approved','rejected']},
        submittedAt:Date, phoneVerifiedAt:Date, reviewedAt:Date, reviewedBy:mongoose.Schema.Types.ObjectId,
        reason:String, code:String
      }), select:false, default:undefined
    },
    reviewHistory: {
      type: [new mongoose.Schema({
        request: mongoose.Schema.Types.ObjectId, actor: mongoose.Schema.Types.ObjectId,
        at: Date, decision: { type:String, enum:['approved','rejected'] },
      }, { _id:false })],
      select:false, default:undefined,
    },
    tickets: {
      type: [new mongoose.Schema({
        kind: String, message: String, createdAt: Date, closed: Boolean,
        orderId: mongoose.Schema.Types.ObjectId, reply: String, answeredAt: Date,
        agent: mongoose.Schema.Types.ObjectId,
      })],
      select: false, default: undefined,
    },
    verification: {
      type: new mongoose.Schema({
        status: { type: String, enum: ["pending", "approved", "rejected"], required: true },
        submittedAt: { type: Date, required: true },
        reviewedAt: Date,
        reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        reason: { type: String, enum: ["name_mismatch", "farm_unconfirmed", "check_incomplete"] },
      }),
      default: undefined,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

userSchema.index({ role: 1, isActive: 1 });

module.exports = mongoose.model("User", userSchema);
