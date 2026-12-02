import {profileFields} from '../lib/publisherProfile.js';
import mongoose from 'mongoose';
import {randomUUID} from 'node:crypto';
import Room from '../modules/Room.js';
import User from '../modules/User.js';
import Building from '../modules/Building.js';
import Lead from '../modules/Lead.js';
import Notification from '../modules/Notification.js';
import {roomDetails} from '../lib/roomDetails.js';
import {listingFields,owns,publicRoom,ownerRoom} from '../lib/platformPolicy.js';
import {uploadImage} from '../lib/cloudinary.js';
import {notify} from '../lib/notify.js';
import {io} from '../server.js';
import {updateLeadStatus} from './lead.controller.js';
const id=value=>mongoose.isValidObjectId(value);
const fail=(message,status=400)=>{const e=new Error(message);e.status=status;throw e;};
export const endpoint=handler=>async(req,res)=>{try{await handler(req,res);}catch(e){res.status(e.status||(e.code===11000?409:['ValidationError','CastError'].includes(e.name)?400:500)).json({message:e.status||e.name==='ValidationError'?e.message:'Chưa xử lý được yêu cầu. Vui lòng thử lại.'});}};
export const requestLandlord=endpoint(async(req,res)=>{
 if(req.user.role==='admin'||req.user.role==='landlord'||req.user.workRoles?.includes('landlord'))fail('Tài khoản đã có quyền cho thuê.',409);
 if(req.body.policyAccepted!==true||req.body.policyVersion!=='2026-11-29')fail('Vui lòng đọc và xác nhận điều kiện đăng tin mới nhất.');
 const contact=String(req.body.contact||'').trim();if(contact.length<10||contact.length>500)fail('Điền thông tin liên hệ từ 10–500 ký tự.');
 const user=await User.findByIdAndUpdate(req.user._id,{$set:{roleRequest:{role:'landlord',status:'pending',contact,submittedAt:new Date(),policyVersion:req.body.policyVersion,policyAcceptedAt:new Date()}}},{new:true});
 res.json({message:'Đã gửi đăng ký chủ nhà, chờ quản trị viên xét duyệt.',request:user.roleRequest});
});
export const getBuildings=endpoint(async(req,res)=>res.json(await Building.find({ownerId:req.user._id}).sort({createdAt:-1})));
export const createBuilding=endpoint(async(req,res)=>{
 const data={ownerId:req.user._id};for(const [key,max] of [['name',150],['city',100],['district',100],['address',500]]){if(typeof req.body[key]!=='string'||!req.body[key].trim()||req.body[key].length>max)fail('Điền đúng tên tòa nhà và địa chỉ.');data[key]=req.body[key].trim();}
 res.status(201).json(await Building.create(data));
});
export const ownRooms=endpoint(async(req,res)=>res.json((await Room.find({landlordId:req.user._id}).sort({updatedAt:-1})).map(ownerRoom)));
export const saveListing=endpoint(async(req,res)=>{
 let room=null;
 if(req.params.id){if(!id(req.params.id))fail('Mã phòng không hợp lệ');room=await Room.findOne({_id:req.params.id,landlordId:req.user._id});if(!room)fail('Không tìm thấy phòng của bạn.',404);}
 const data=listingFields(req.body);Object.assign(data,roomDetails(req.body));
 if(!id(req.body.buildingId))fail('Chọn tòa nhà của bạn');
 const building=await Building.findOne({_id:req.body.buildingId,ownerId:req.user._id});if(!building)fail('Bạn không có quyền đăng phòng cho tòa nhà này.',403);
 // Address belongs to the selected building; a tenant cannot override ownership.
 Object.assign(data,{buildingId:building._id,buildingName:building.name,city:building.city,district:building.district,address:building.address,landlordId:req.user._id,createdBy:req.user._id,publisherName:req.user.username,publicationStatus:'pending',reviewNote:'',locationVerified:false});
 let retained=[];try{retained=JSON.parse(req.body.existingImages||'[]');}catch{fail('Danh sách ảnh không hợp lệ');}
 if(!Array.isArray(retained)||retained.some(x=>!room?.images?.includes(x)))fail('Chỉ được giữ ảnh đã có trong phòng của bạn');
 if(retained.length+(req.files||[]).length>10)fail('Mỗi phòng tối đa 10 ảnh.');
 const images=[...retained];
 for(const file of req.files||[]){if(!['image/jpeg','image/png','image/webp'].includes(file.mimetype))fail('Chỉ nhận ảnh JPG, PNG, WebP.');const result=await uploadImage(`data:${file.mimetype};base64,${file.buffer.toString('base64')}`);images.push(result.secure_url);}
 if(!images.length)fail('Cần ít nhất một ảnh phòng.');if(images.length>10)fail('Mỗi phòng tối đa 10 ảnh.');data.images=images;
 if(room){Object.assign(room,data);await room.save();io.emit('roomDeleted',String(room._id));}
 else room=await Room.create({...data,displayId:'TP-'+randomUUID().slice(0,8).toUpperCase(),code:'OWNER-'+randomUUID().slice(0,10),cashbackAmount:0,totalCommission:0,commissionRate:0});
 res.status(req.params.id?200:201).json({room:ownerRoom(room),message:'Đã gửi tin chờ duyệt. Tin chỉ xuất hiện công khai sau khi được chấp thuận.'});
});
export const withdrawListing=endpoint(async(req,res)=>{
 const room=await Room.findOneAndUpdate({_id:req.params.id,landlordId:req.user._id},{$set:{publicationStatus:'draft'}},{new:true});if(!room)fail('Không tìm thấy phòng của bạn.',404);io.emit('roomDeleted',String(room._id));res.json({room:ownerRoom(room)});
});
export const reviewQueue=endpoint(async(req,res)=>res.json(await Room.find({publicationStatus:{$in:['pending','rejected']}}).populate('landlordId','username').sort({updatedAt:-1})));
export const reviewListing=endpoint(async(req,res)=>{
 const {decision,note,expectedUpdatedAt}=req.body;if(!['approved','rejected'].includes(decision))fail('Quyết định không hợp lệ');
 if(typeof note!=='string'||note.length>1000||(decision==='rejected'&&!note.trim()))fail('Cần lý do từ chối, tối đa 1000 ký tự.');
 if(!expectedUpdatedAt||Number.isNaN(Date.parse(expectedUpdatedAt)))fail('Tải lại bản tin mới nhất trước khi duyệt.');
 const room=await Room.findOneAndUpdate({_id:req.params.id,publicationStatus:'pending',updatedAt:new Date(expectedUpdatedAt)},{$set:{publicationStatus:decision,reviewNote:note.trim()}},{new:true,runValidators:true});if(!room)fail('Tin đã được xử lý hoặc không còn chờ duyệt.',409);
 await notify(room.landlordId,decision==='approved'?'Tin phòng đã được duyệt':'Tin phòng cần chỉnh sửa',note||room.address,'/workspace');
 if(decision==='approved')io.emit('newRoomCreated',publicRoom(room));else io.emit('roomDeleted',String(room._id));res.json({room});
});
export const listUsers=endpoint(async(req,res)=>res.json(await User.find().select('username email role workRoles roleRequest').sort({createdAt:-1}).limit(500)));
export const setUserRole=endpoint(async(req,res)=>{
 const requested=req.body.workRoles??(req.body.role==='user'?[]:[req.body.role]);
 if(!Array.isArray(requested)||requested.some(r=>!['landlord','staff'].includes(r)))fail('Quyền làm việc không hợp lệ');
 const workRoles=[...new Set(requested)];
 if(owns(req.user._id,req.params.id))fail('Không tự đổi vai trò tài khoản quản trị.',403);
 const target=await User.findById(req.params.id);if(!target)fail('Không tìm thấy tài khoản',404);if(target.role==='admin')fail('Không thay đổi quản trị viên qua chức năng này.',403);
 const previous=[...new Set([target.role,...(target.workRoles||[])])];
 if(previous.includes('landlord')&&!workRoles.includes('landlord')&&await Room.exists({landlordId:target._id}))fail('Cần chuyển giao hoặc xử lý các phòng trước khi thu hồi quyền cho thuê.',409);
 if(previous.includes('staff')&&!workRoles.includes('staff')&&await Lead.exists({assignedTo:target._id,status:{$nin:['completed','cancelled']}}))fail('Hãy phân công lại các yêu cầu đang xử lý trước khi thu hồi quyền hỗ trợ.',409);
 const role=workRoles.includes('landlord')?'landlord':workRoles.includes('staff')?'staff':'user';
 const updated=await User.findOneAndUpdate({_id:target._id,role:target.role,...(target.updatedAt?{updatedAt:target.updatedAt}:{})},{$set:{role,workRoles,'roleRequest.status':workRoles.includes('landlord')?'approved':'none'}},{new:true}).select('username email role workRoles roleRequest');
 if(!updated)fail('Quyền vừa thay đổi. Hãy tải lại.',409);
 await notify(target._id,'Quyền làm việc đã cập nhật',workRoles.length?workRoles.map(r=>r==='landlord'?'Quản lý cho thuê':'Hỗ trợ lịch xem').join(' · '):'Khách tìm phòng','/workspace');res.json({user:updated});
});
export const workspaceLeads=endpoint(async(req,res)=>{
 const owned={roomId:{$in:(await Room.find({landlordId:req.user._id}).select('_id')).map(r=>r._id)}};const canOwn=req.user.role==='landlord'||req.user.workRoles?.includes('landlord'),canSupport=req.user.role==='staff'||req.user.workRoles?.includes('staff');const filter=canOwn&&canSupport?{$or:[owned,{assignedTo:req.user._id}]}:canOwn?owned:{assignedTo:req.user._id};
 res.json(await Lead.find(filter).select('-adminNote').populate('roomId','displayId address price status').sort({updatedAt:-1}).limit(300));
});
export const assignLead=endpoint(async(req,res)=>{
 if(req.body.staffId && !id(req.body.staffId))fail('Chọn nhân viên hợp lệ');
 if(req.body.staffId&&!await User.exists({_id:req.body.staffId,$or:[{role:'staff'},{workRoles:'staff'}]}))fail('Tài khoản không phải nhân viên');
 const lead=await Lead.findByIdAndUpdate(req.params.id,{$set:{assignedTo:req.body.staffId||null}},{new:true});if(!lead)fail('Không tìm thấy yêu cầu',404);
 if(lead.assignedTo)await notify(lead.assignedTo,'Bạn có yêu cầu cần hỗ trợ','Có yêu cầu mới được phân công.','/workspace');res.json({lead});
});
export const updateWorkspaceLead=endpoint(async(req,res)=>{
 const lead=await Lead.findById(req.params.id);if(!lead)fail('Không tìm thấy yêu cầu',404);
 const assigned=(req.user.role==='staff'||req.user.workRoles?.includes('staff'))&&owns(req.user._id,lead.assignedTo);
 const owned=(req.user.role==='landlord'||req.user.workRoles?.includes('landlord'))&&await Room.exists({_id:lead.roomId,landlordId:req.user._id});
 if(!assigned&&!owned)fail('Yêu cầu không thuộc phạm vi được giao.',403);
 if(lead.type!=='viewing')fail('Yêu cầu có giao dịch cần quản trị viên xử lý.',403);
 if(!['contacted','confirmed','viewed','cancelled'].includes(req.body.status))fail('Vai trò này chỉ được xử lý lịch xem phòng.');
 req.body={status:req.body.status,note:typeof req.body.note==='string'?req.body.note:undefined};
 return updateLeadStatus(req,res);
});
export const notifications=endpoint(async(req,res)=>{
 const items=await Notification.find({userId:req.user._id}).sort({createdAt:-1}).limit(100);
 const unread=await Notification.countDocuments({userId:req.user._id,readAt:null});res.json({items,unread});
});
export const readNotification=endpoint(async(req,res)=>{
 const item=await Notification.findOneAndUpdate({_id:req.params.id,userId:req.user._id},{$set:{readAt:new Date()}},{new:true});if(!item)fail('Không tìm thấy thông báo',404);res.json({item});
});

export const getPublisherProfile=endpoint(async(req,res)=>res.json(req.user.publisherProfile||{}));
export const savePublisherProfile=endpoint(async(req,res)=>{
 const data=profileFields(req.body);const existing=req.user.publisherProfile||{};data.qrImage=existing.qrImage||'';
 if(req.body.removeQr==='true')data.qrImage='';
 if(req.file){const result=await uploadImage('data:'+req.file.mimetype+';base64,'+req.file.buffer.toString('base64'));data.qrImage=result.secure_url;}
 const user=await User.findByIdAndUpdate(req.user._id,{$set:{publisherProfile:data}},{new:true,runValidators:true});res.json({profile:user.publisherProfile,message:'Đã lưu hồ sơ liên hệ.'});
});
