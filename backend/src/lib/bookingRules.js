const fail=message=>{const e=new Error(message);e.status=400;throw e;};
export const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export function validDate(value) {return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;}
export function slotRange(slot) {
 const value=String(slot||'').toLowerCase();
 if(value==='morning'||value.startsWith('sáng'))return [540,690];
 if(value==='afternoon'||value.startsWith('chiều'))return [840,1050];
 if(value==='evening'||value.startsWith('tối'))return [1080,1230];
 const m=value.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
 if(!m)return null;
 const start=Number(m[1])*60+Number(m[2]);return [start,Math.min(1440,start+30)];
}
export function slotsOverlap(a,b) {const x=slotRange(a),y=slotRange(b);return x&&y ? x[0]<y[1]&&y[0]<x[1] : String(a)===String(b);}
export function validateViewing(date,slot) {
 if(!validDate(date)||date<today())fail('Ngày xem phải hợp lệ và không ở quá khứ.');
 if(!['morning','afternoon','evening'].includes(slot)&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(slot||''))fail('Khung giờ xem không hợp lệ.');
 if(date===today()){
   const time=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date());
   const end={morning:'11:30',afternoon:'17:30',evening:'20:30'}[slot]||slot;
   if(end<=time)fail('Khung giờ đã qua. Vui lòng chọn lịch khác.');
 }
}
export function validateLead(input) {
 if(!['viewing','reservation'].includes(input.type||'viewing'))fail('Loại yêu cầu không hợp lệ.');
 if(typeof input.customerPhone!=='string'||!/^(0\d{9}|\+84\d{9})$/.test(input.customerPhone.trim()))fail('Số điện thoại không hợp lệ.');
 if(input.note!==undefined&&(typeof input.note!=='string'||input.note.length>2000))fail('Ghi chú tối đa 2000 ký tự.');
 if(input.customerName!==undefined&&(typeof input.customerName!=='string'||input.customerName.length>150))fail('Tên khách tối đa 150 ký tự.');
 if(input.appointment!==undefined&&(typeof input.appointment!=='string'||input.appointment.length>500))fail('Nội dung lịch hẹn không hợp lệ.');
 for(const k of ['hasPet','hasVehicle'])if(input[k]!==undefined&&typeof input[k]!=='boolean')fail('Thông tin nhu cầu phải hợp lệ.');
 if(input.viewingMethod!==undefined&&!['direct','videocall'].includes(input.viewingMethod))fail('Hình thức xem không hợp lệ.');
 if((input.type||'viewing')==='viewing')validateViewing(input.viewingDate,input.timeSlot);
 else {
   if(!validDate(input.moveInDate)||input.moveInDate<today())fail('Ngày vào ở không hợp lệ.');
   if(!Number.isFinite(Number(input.depositAmount))||Number(input.depositAmount)<=0||Number(input.depositAmount)>100000000)fail('Số tiền giữ chỗ không hợp lệ.');
   if(!['vietqr','contact_later'].includes(input.paymentMethod))fail('Phương thức thanh toán không hợp lệ.');
 }
 if(input.peopleCount!==undefined&&(!Number.isInteger(Number(input.peopleCount))||Number(input.peopleCount)<1||Number(input.peopleCount)>20))fail('Số người ở từ 1 đến 20.');
}
export function canTransition(from,to) {
 if(from===to)return true;
 const allowed={pending:['contacted','confirmed','cancelled'],contacted:['confirmed','cancelled'],confirmed:['viewed','contracted','completed','cancelled'],viewed:['contracted','completed','cancelled'],contracted:['completed'],completed:[],cancelled:[]};
 return allowed[from]?.includes(to)===true;
}
