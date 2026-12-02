import mongoose from 'mongoose';
const schema=new mongoose.Schema({
 ownerId:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true,index:true},
 name:{type:String,required:true,maxlength:150},city:{type:String,required:true,maxlength:100},district:{type:String,required:true,maxlength:100},address:{type:String,required:true,maxlength:500},
},{timestamps:true});
export default mongoose.model('Building',schema);
