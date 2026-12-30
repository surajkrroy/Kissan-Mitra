const mongoose = require("mongoose");
const productSchema = new mongoose.Schema({
  farmer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
  description: { type: String, trim: true, maxlength: 2000, default: "" },
  category: { type: String, required: true, trim: true, maxlength: 60 },
  trade: {type:new mongoose.Schema({
    mandi: {type:new mongoose.Schema({
      state:{type:String,required:true,trim:true,maxlength:80},
      district:{type:String,required:true,trim:true,maxlength:80},
      market:{type:String,required:true,trim:true,maxlength:80},
    },{_id:false}),default:undefined},
    variety:{type:String,trim:true},grade:{type:String,trim:true},
    unitKg:Number,retail:Number,wholesale:Number,threshold:Number,minimum:Number,maximum:Number
  },{_id:false}),default:undefined},
  pricePerKg: { type: Number, required: true, min: 0.01 },
  quantityKg: { type: Number, required: true, min: 0 },
  location: { type: String, required: true, trim: true, maxlength: 160 },
  samples: {type:new mongoose.Schema({
    mode:{type:String,enum:['off','paid','free'],required:true},
    maxKg:{type:Number,min:1,max:10,required:true}
  },{_id:false}),default:undefined},
  paymentMode: {type:String, enum:["both","online","cod"], default:"both"},
  pickupKg: {type:Number,min:5,max:5000},
  delivery: {type:new mongoose.Schema({
    rangeKm:Number, minimumKg:Number, stepKg:Number,
    maxMinutes:Number,bands:{type:[Number],default:undefined},
    vehicle:{type:new mongoose.Schema({
      lengthCm:Number,widthCm:Number,heightCm:Number,payloadKg:Number,maxTrips:Number,
      kind:String,density:Number,
      pack:{lengthCm:Number,widthCm:Number,heightCm:Number,netKg:Number,tareG:Number}
    },{_id:false}),default:undefined}
  }, {_id:false}), default:undefined},
  farmArea: {
    type: new mongoose.Schema({
      lat: { type: Number, required: true, min: -90, max: 90 },
      lng: { type: Number, required: true, min: -180, max: 180 },
    }, { _id: false }),
    default: undefined,
  },
  harvestDate: { type: Date },
  imageUrl: { type: String, trim: true, maxlength: 1000, default: "" },
  status: { type: String, enum: ["active", "sold_out", "hidden"], default: "active", index: true },
}, { timestamps: true, versionKey: false });
productSchema.index({ name: "text", category: "text", location: "text" });
module.exports = mongoose.model("Product", productSchema);
