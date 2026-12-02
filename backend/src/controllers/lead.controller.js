import {isPublished} from '../lib/platformPolicy.js';
import {notify} from '../lib/notify.js';
import {validateLead,validateViewing,canTransition,slotsOverlap} from '../lib/bookingRules.js';
import mongoose from 'mongoose';
import Lead from "../modules/Lead.js";
import Room from "../modules/Room.js";
import User from "../modules/User.js";
import { io } from "../server.js";

export const createOrUpdateLead = async (req, res) => {
    try {
        const {
            roomId,
            type = "viewing",
            customerName,
            customerPhone,
            appointment,
            viewingDate,
            timeSlot,
            viewingMethod = "direct",
            peopleCount = 1,
            hasPet = false,
            hasVehicle = false,
            depositAmount = 0,
            paymentMethod = "contact_later",
            moveInDate,
            note
        } = req.body;
        const userId = req.user._id;
        if(!mongoose.isValidObjectId(roomId))return res.status(400).json({message:'Mã phòng không hợp lệ'});
        validateLead(req.body);
        const requestedRoom=await Room.findById(roomId);
        if(!requestedRoom||!isPublished(requestedRoom))return res.status(404).json({message:'Không tìm thấy phòng'});
        if(requestedRoom.status==='rented')return res.status(409).json({message:'Phòng đã được cho thuê. Vui lòng chọn phòng khác.'});

        // Upsert: Find if user already has a lead for this room
        let lead = await Lead.findOne({ userId, roomId });

        if(lead && (['contracted','completed'].includes(lead.status)||lead.paymentStatus==='paid'))return res.status(409).json({message:'Yêu cầu đã có giao dịch hoặc hoàn tất. Hãy liên hệ hỗ trợ để điều chỉnh.'});
        // Calculate hold expiration if reservation (default 24h)
        const holdExpiresAt = null;

        const updateData = {
            type,
            customerName: customerName || req.user.username || "Khách hàng",
            customerPhone,
            appointment: appointment || (viewingDate ? `${viewingDate} (${timeSlot || 'Cả ngày'})` : "Sớm nhất có thể"),
            viewingDate,
            timeSlot,
            viewingMethod,
            peopleCount: Number(peopleCount) || 1,
            hasPet: Boolean(hasPet),
            hasVehicle: Boolean(hasVehicle),
            depositAmount: Number(depositAmount) || 0,
            paymentMethod,
            paymentStatus: depositAmount > 0 && paymentMethod === "vietqr" ? "pending" : "pending",
            holdExpiresAt,
            moveInDate,
            note,
            status: "pending" // Reset status to pending when edited
        };

        if (lead) {
            lead=await Lead.findOneAndUpdate({_id:lead._id,updatedAt:lead.updatedAt,paymentStatus:lead.paymentStatus},{$set:updateData,$push:{history:{at:new Date(),actorId:userId,actorRole:'user',action:'submit',status:'pending',note:'Cập nhật yêu cầu'}}},{new:true,runValidators:true});
            if(!lead)return res.status(409).json({message:'Yêu cầu vừa được xử lý. Hãy tải lại trạng thái.'});
        } else {
            lead = await Lead.create({
                userId,
                roomId,
                ...updateData,history:[{actorId:userId,actorRole:"user",action:"submit",status:"pending"}]
            });
        }

        // Populate for response & global broadcast
        const populatedLead = await Lead.findById(lead._id)
            .select("-adminNote -history.actorId")
            .populate("userId", "username email avatar")
            .populate("roomId", "address price images district displayId status cashbackAmount");

        // Emit realtime event for Admin sidebar count
        io.emit('leadCountUpdate');

        await notify(userId,'Đã nhận yêu cầu của bạn','Yêu cầu đang chờ xác nhận.');
        if(requestedRoom.landlordId)await notify(requestedRoom.landlordId,'Có khách muốn xem hoặc giữ chỗ',requestedRoom.address,'/workspace');
        res.status(200).json({ success: true, lead: populatedLead });
    } catch (error) {
        console.error("Error creating/updating lead:", error);
        res.status(error.status || (error.code===11000?409:['CastError','ValidationError'].includes(error.name)?400:500)).json({ message: error.message });
    }
};

export const getUserLeadForRoom = async (req, res) => {
    try {
        const { roomId } = req.params;
        const userId = req.user._id;

        const lead = await Lead.findOne({ userId, roomId }).select("-adminNote -history.actorId")
            .populate("roomId", "address price images district displayId status cashbackAmount");
        res.status(200).json(lead);
    } catch (error) {
        res.status(error.status || (error.code===11000?409:['CastError','ValidationError'].includes(error.name)?400:500)).json({ message: error.message });
    }
};

// GET MY BOOKINGS (For regular user)
export const getMyBookings = async (req, res) => {
    try {
        const userId = req.user._id;
        const bookings = await Lead.find({ userId }).select("-adminNote -history.actorId")
            .populate("roomId", "address price images district displayId status availability cashbackAmount")
            .sort({ createdAt: -1 });
        res.status(200).json(bookings);
    } catch (error) {
        res.status(error.status || (error.code===11000?409:['CastError','ValidationError'].includes(error.name)?400:500)).json({ message: error.message });
    }
};

// CANCEL MY BOOKING (For regular user)
export const cancelMyBooking = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user._id;

        const existing=await Lead.findOne({_id:id,userId});
        if(!existing)return res.status(404).json({message:'Không tìm thấy yêu cầu'});
        if(!['pending','contacted','confirmed','viewed'].includes(existing.status)||existing.paymentStatus==='paid')return res.status(409).json({message:'Yêu cầu đã thanh toán hoặc kết thúc. Hãy liên hệ hỗ trợ để xử lý.'});
        const lead=await Lead.findOneAndUpdate({_id:id,userId,status:existing.status,updatedAt:existing.updatedAt},{$set:{status:'cancelled'},$push:{history:{at:new Date(),actorId:userId,actorRole:'user',action:'status',status:'cancelled'}}},{new:true}).select('-adminNote -history.actorId');
        if(!lead)return res.status(409).json({message:'Trạng thái vừa thay đổi. Hãy tải lại.'});
        const cancelledRoom=await Room.findById(lead.roomId).select('landlordId address');
        if(cancelledRoom?.landlordId)await notify(cancelledRoom.landlordId,'Khách đã hủy lịch hoặc yêu cầu',cancelledRoom.address,'/workspace');
        if(lead.assignedTo)await notify(lead.assignedTo,'Khách đã hủy yêu cầu','Kiểm tra lại công việc được giao.','/workspace');
        io.emit('leadCountUpdate');
        res.status(200).json({ success: true, lead });
    } catch (error) {
        res.status(error.status || (error.code===11000?409:['CastError','ValidationError'].includes(error.name)?400:500)).json({ message: error.message });
    }
};

// GET ROOM BOOKING STATS (Social proof for room page)
export const getRoomStats = async (req, res) => {
    try {
        const { roomId } = req.params;
        const now = new Date();

        // Check active reservation
        const activeReservation = await Lead.findOne({
            roomId,
            type: "reservation",
            status: "confirmed",
            paymentStatus:"paid",
            holdExpiresAt: { $gt: now }
        }).select("holdExpiresAt createdAt");

        // Count recent viewings (last 7 days)
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        const recentViewingsCount = await Lead.countDocuments({
            roomId,
            type: "viewing",
            createdAt: { $gte: sevenDaysAgo }
        });

        res.status(200).json({
            hasActiveReservation: Boolean(activeReservation),
            holdExpiresAt: activeReservation?.holdExpiresAt || null,
            recentViewingsCount
        });
    } catch (error) {
        res.status(error.status || (error.code===11000?409:['CastError','ValidationError'].includes(error.name)?400:500)).json({ message: error.message });
    }
};

export const getLeads = async (req, res) => {
    try {
        const leads = await Lead.find()
            .populate("userId", "username email avatar")
            .populate("roomId", "address price images district displayId status availability cashbackAmount")
            .sort({ createdAt: -1 });
        res.status(200).json(leads);
    } catch (error) {
        res.status(error.status || (error.code===11000?409:['CastError','ValidationError'].includes(error.name)?400:500)).json({ message: error.message });
    }
};

export const getPendingCount = async (req, res) => {
    try {
        const count = await Lead.countDocuments({ status: "pending" });
        const viewingPending = await Lead.countDocuments({ type: "viewing", status: "pending" });
        const reservationPending = await Lead.countDocuments({ type: "reservation", status: "pending" });
        res.status(200).json({ count, viewingPending, reservationPending });
    } catch (error) {
        res.status(error.status || (error.code===11000?409:['CastError','ValidationError'].includes(error.name)?400:500)).json({ message: error.message });
    }
};

export const updateLeadStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, note, adminNote, paymentStatus } = req.body;

        const existing=await Lead.findById(id);
        if(!existing)return res.status(404).json({message:'Không tìm thấy yêu cầu'});
        if(status && (!canTransition(existing.status,status)||(status==='viewed'&&existing.type!=='viewing')))return res.status(409).json({message:'Không thể chuyển trạng thái này. Hãy kiểm tra tiến trình hiện tại.'});
        if(note!==undefined&&(typeof note!=='string'||note.length>2000))return res.status(400).json({message:'Ghi chú tối đa 2000 ký tự'});
        if(adminNote!==undefined&&(typeof adminNote!=='string'||adminNote.length>4000))return res.status(400).json({message:'Ghi chú nội bộ tối đa 4000 ký tự'});
        if(paymentStatus!==undefined&&existing.type!=='reservation')return res.status(400).json({message:'Yêu cầu xem phòng không có giao dịch giữ chỗ.'});
        if(paymentStatus==='paid'&&['cancelled','completed'].includes(existing.status))return res.status(409).json({message:'Không thể ghi nhận tiền cho yêu cầu đã kết thúc.'});
        const payments={pending:['paid'],paid:['refunded'],refunded:[]};
        if(paymentStatus!==undefined&&paymentStatus!==existing.paymentStatus&&!payments[existing.paymentStatus]?.includes(paymentStatus))return res.status(409).json({message:'Trạng thái thanh toán không hợp lệ.'});
        if(status==='cancelled'&&(paymentStatus||existing.paymentStatus)==='paid')return res.status(409).json({message:'Cần xử lý hoàn tiền trước khi hủy yêu cầu đã thanh toán.'});
        if(status==='confirmed'&&existing.type==='viewing'){
          const dayBookings=await Lead.find({_id:{$ne:existing._id},roomId:existing.roomId,type:'viewing',viewingDate:existing.viewingDate,status:'confirmed'}).select('timeSlot');
          const conflict=dayBookings.some(b=>slotsOverlap(b.timeSlot,existing.timeSlot));
          if(conflict)return res.status(409).json({message:'Phòng đã có lịch xác nhận trong khung giờ này. Hãy thống nhất lịch khác.'});
        }
        if(status==='confirmed'&&existing.type==='reservation'&&(paymentStatus||existing.paymentStatus)!=='paid')return res.status(409).json({message:'Cần đối soát khoản giữ chỗ trước khi xác nhận.'});
        const updateFields={};const events=[];
        if(status==='confirmed'&&existing.type==='reservation'){
          const other=await Lead.exists({_id:{$ne:existing._id},roomId:existing.roomId,type:'reservation',status:'confirmed',paymentStatus:'paid',holdExpiresAt:{$gt:new Date()}});
          if(other)return res.status(409).json({message:'Phòng đang có yêu cầu giữ chỗ khác đã xác nhận. Hãy kiểm tra trước khi tiếp tục.'});
          updateFields.holdExpiresAt=new Date(Date.now()+24*60*60*1000);
        }
        if(status){updateFields.status=status;if(status!==existing.status)events.push({at:new Date(),actorId:req.user._id,actorRole:req.user.role,action:'status',status,...(status==='cancelled'?{note:note||'Quản trị viên hủy yêu cầu'}:{})});}
        if(note!==undefined)updateFields.note=note;
        if(adminNote!==undefined)updateFields.adminNote=adminNote;
        if(paymentStatus!==undefined){updateFields.paymentStatus=paymentStatus;if(paymentStatus!==existing.paymentStatus)events.push({at:new Date(),actorId:req.user._id,actorRole:'admin',action:'payment',paymentStatus});}
        const lead=await Lead.findOneAndUpdate({_id:id,status:existing.status,updatedAt:existing.updatedAt},{$set:updateFields,...(events.length?{$push:{history:{$each:events}}}:{})},{new:true,runValidators:true}).populate('userId','username email avatar').populate('roomId','address price images district displayId status availability cashbackAmount landlordId');
        if(!lead)return res.status(409).json({message:'Yêu cầu vừa thay đổi. Hãy tải lại trước khi cập nhật.'});
        // Notify user in their personal room
        if (lead.userId?._id) {
            io.to(lead.userId._id.toString()).emit('myBookingUpdated', {id:String(lead._id)});
        }

        const publicChange=(status&&status!==existing.status)||(paymentStatus&&paymentStatus!==existing.paymentStatus)||(note!==undefined&&note!==existing.note);
        if(publicChange){await notify(lead.userId?._id,'Yêu cầu của bạn đã được cập nhật',status==='cancelled'?(note||'Yêu cầu đã hủy.'):'Mở yêu cầu để xem trạng thái mới.');
        if(lead.roomId?.landlordId)await notify(lead.roomId.landlordId,'Yêu cầu phòng vừa cập nhật',lead.roomId.address,'/workspace');
        if(lead.assignedTo&&String(lead.assignedTo)!==String(req.user._id))await notify(lead.assignedTo,'Yêu cầu được giao vừa cập nhật','Mở công việc để kiểm tra thay đổi.','/workspace');}
        // Update counts for all admin sidebars
        io.emit('leadCountUpdate');

        res.status(200).json({ success: true, lead });
    } catch (error) {
        res.status(error.status || (error.code===11000?409:['CastError','ValidationError'].includes(error.name)?400:500)).json({ message: error.message });
    }
};

// DELETE LEAD
export const deleteLead = async (req, res) => {
    try {
        const lead = await Lead.findByIdAndDelete(req.params.id);
        if (!lead) return res.status(404).json({ message: "Lead not found" });

        // Update counts for all admin sidebars
        io.emit('leadCountUpdate');

        res.status(200).json({ success: true, message: "Lead deleted successfully" });
    } catch (error) {
        res.status(error.status || (error.code===11000?409:['CastError','ValidationError'].includes(error.name)?400:500)).json({ message: error.message });
    }
};

// GET SUCCESS STORIES (Completed in last 30 days)
export const getSuccessStories = async (req, res) => {
    try {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        const stories = await Lead.find({
            status: "completed",
            updatedAt: { $gte: thirtyDaysAgo }
        })
        .populate("userId", "username")
        .populate("roomId", "address")
        .sort({ updatedAt: -1 });

        res.status(200).json(stories);
    } catch (error) {
        res.status(error.status || (error.code===11000?409:['CastError','ValidationError'].includes(error.name)?400:500)).json({ message: error.message });
    }
};

// GET GLOBAL STATS (Total counts for auto-display)
export const getGlobalStats = async (req, res) => {
    try {
        const totalLeads = await Lead.countDocuments();
        const totalRooms = await Room.countDocuments();
        const totalUsers = await User.countDocuments();
        
        res.status(200).json({
            totalLeads,
            totalRooms,
            totalUsers
        });
    } catch (error) {
        res.status(error.status || (error.code===11000?409:['CastError','ValidationError'].includes(error.name)?400:500)).json({ message: error.message });
    }
};


export async function rescheduleBooking(req,res){
 try{
  const {viewingDate,timeSlot}=req.body;validateViewing(viewingDate,timeSlot);
  const label={morning:'Sáng (09:00–11:30)',afternoon:'Chiều (14:00–17:30)',evening:'Tối (18:00–20:30)'}[timeSlot]||timeSlot;
  const lead=await Lead.findOne({_id:req.params.id,userId:req.user._id});
  if(!lead)return res.status(404).json({message:'Không tìm thấy yêu cầu'});
  if(lead.type!=='viewing'||!['pending','contacted','confirmed'].includes(lead.status)||lead.paymentStatus==='paid')return res.status(409).json({message:'Yêu cầu này không thể tự đổi lịch. Hãy liên hệ hỗ trợ.'});
  const room=await Room.findById(lead.roomId);
  if(!room||room.status==='rented')return res.status(409).json({message:'Phòng không còn nhận lịch xem.'});
  const updated=await Lead.findOneAndUpdate({_id:lead._id,status:lead.status,updatedAt:lead.updatedAt},{$set:{viewingDate,timeSlot,appointment:viewingDate+' · '+label,status:'pending'},$push:{history:{at:new Date(),actorId:req.user._id,actorRole:'user',action:'reschedule',status:'pending',note:'Đề nghị '+viewingDate+' · '+label}}},{new:true}).select('-adminNote -history.actorId');
  if(!updated)return res.status(409).json({message:'Yêu cầu vừa thay đổi. Hãy tải lại.'});
  await notify(lead.userId,'Đã nhận đề nghị đổi lịch','Lịch mới đang chờ xác nhận lại.');
  if(room.landlordId)await notify(room.landlordId,'Khách đề nghị đổi lịch',room.address,'/workspace');
  io.emit('leadCountUpdate');res.json({lead:updated,message:'Đã gửi đề nghị đổi lịch, chờ xác nhận lại.'});
 }catch(e){res.status(e.status||(e.name==='CastError'?400:500)).json({message:e.message});}
}
