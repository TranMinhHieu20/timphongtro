import Room from '../modules/Room.js';
import RoomReport from '../modules/RoomReport.js';
import {io} from '../server.js';
import mongoose from 'mongoose';
const validId=id=>mongoose.isValidObjectId(id);
export async function reportRoom(req,res) {
  try {
    if(!validId(req.params.id))return res.status(400).json({message:'Mã phòng không hợp lệ'});
    if(!['rented','wrong_info','wrong_photo','other'].includes(req.body.reason))return res.status(400).json({message:'Chọn lý do phản ánh'});
    if(typeof req.body.detail!=='string'||req.body.detail.length>1000)return res.status(400).json({message:'Nội dung tối đa 1000 ký tự'});
    if(!await Room.exists({_id:req.params.id}))return res.status(404).json({message:'Không tìm thấy phòng'});
    const existing=await RoomReport.findOne({roomId:req.params.id,userId:req.user._id,status:'pending'});
    if(existing)return res.status(409).json({message:'Phản ánh trước đang chờ xử lý.'});
    await RoomReport.create({roomId:req.params.id,userId:req.user._id,reason:req.body.reason,detail:req.body.detail.trim()});
    res.status(201).json({message:'Đã gửi phản ánh. Người quản trị sẽ kiểm tra lại thông tin phòng.'});
  }catch(e){res.status(500).json({message:'Chưa gửi được phản ánh. Vui lòng thử lại.'});}
}
export async function getReports(req,res) {
  try{res.json(await RoomReport.find().populate('roomId','displayId address status').sort({createdAt:-1}).limit(500));}
  catch{res.status(500).json({message:'Chưa tải được phản ánh'});}
}
export async function resolveReport(req,res) {
  try {
    if(!validId(req.params.id))return res.status(400).json({message:'Mã phản ánh không hợp lệ'});
    const report=await RoomReport.findByIdAndUpdate(req.params.id,{status:'resolved',resolvedAt:new Date()},{new:true});
    if(!report)return res.status(404).json({message:'Không tìm thấy phản ánh'});
    res.json({report});
  }catch{res.status(500).json({message:'Chưa cập nhật được phản ánh'});}
}
export async function verifyAvailability(req,res) {
  try {
    if(!validId(req.params.id))return res.status(400).json({message:'Mã phòng không hợp lệ'});
    const room=await Room.findByIdAndUpdate(req.params.id,{availabilityCheckedAt:new Date()},{new:true});
    if(!room)return res.status(404).json({message:'Không tìm thấy phòng'});
    // No private room data is broadcast.
    io.emit('roomAvailabilityChecked',{id:String(room._id),availabilityCheckedAt:room.availabilityCheckedAt});
    res.json({room});
  }catch{res.status(500).json({message:'Chưa xác nhận được tình trạng phòng'});}
}
const cache=new Map();let nextRequest=0;
export async function searchPlace(req,res) {
  const q=typeof req.query.q==='string'?req.query.q.trim():'';
  if(q.length<4||q.length>200)return res.status(400).json({message:'Nhập tên trường, nơi làm việc hoặc địa chỉ từ 4–200 ký tự.'});
  const key=q.toLowerCase();const hit=cache.get(key);
  if(hit&&Date.now()-hit.at<86400000)return res.json(hit.items);
  if(Date.now()<nextRequest)return res.status(429).json({message:'Vui lòng đợi một giây rồi tìm lại.'});
  nextRequest=Date.now()+1100;
  try {
    if(!process.env.GEOCODER_URL)return res.status(503).json({message:'Tìm theo tên địa điểm chưa được cấu hình. Bạn có thể dùng vị trí hiện tại hoặc tìm theo khu vực.'});
    const url=new URL(process.env.GEOCODER_URL);
    url.search=new URLSearchParams({q,format:'jsonv2',countrycodes:'vn',limit:'5','accept-language':'vi'}).toString();
    const response=await fetch(url,{headers:{'User-Agent':'TimPhongOnline/1.0 (https://timphongonline.com)'},signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw new Error();
    const data=await response.json();
    const items=data.map(p=>({label:p.display_name,lat:Number(p.lat),lng:Number(p.lon)})).filter(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lng));
    if(cache.size>=300)cache.delete(cache.keys().next().value);
    cache.set(key,{at:Date.now(),items});res.json(items);
  }catch{res.status(502).json({message:'Chưa tìm được địa điểm. Thử địa chỉ rõ hơn hoặc dùng vị trí hiện tại.'});}
}
