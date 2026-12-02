import mongoose from 'mongoose';
const schema=new mongoose.Schema({userId:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true,index:true},title:{type:String,required:true,maxlength:200},body:{type:String,maxlength:1000},link:{type:String,default:'/my-bookings'},readAt:{type:Date,default:null}},{timestamps:true});
schema.index({userId:1,createdAt:-1});
export default mongoose.model('Notification',schema);
