import mongoose from 'mongoose';
const schema=new mongoose.Schema({
  roomId:{type:mongoose.Schema.Types.ObjectId,ref:'Room',required:true,index:true},
  userId:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true},
  reason:{type:String,enum:['rented','wrong_info','wrong_photo','other'],required:true},
  detail:{type:String,maxlength:1000,default:''},
  status:{type:String,enum:['pending','resolved'],default:'pending'},
  resolvedAt:Date,
},{timestamps:true});
export default mongoose.model('RoomReport',schema);
