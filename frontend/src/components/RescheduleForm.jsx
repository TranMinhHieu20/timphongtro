import {useState} from 'react';
import {leadService} from '../services/api';
export default function RescheduleForm({booking,onUpdated}) {
 const [open,setOpen]=useState(false),[date,setDate]=useState(booking.viewingDate||''),[slot,setSlot]=useState('afternoon'),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 if(booking.type!=='viewing'||!['pending','contacted','confirmed'].includes(booking.status)||booking.paymentStatus==='paid')return null;
 async function submit(e){e.preventDefault();if(busy)return;setBusy(true);setMessage('');try{const r=await leadService.reschedule(booking._id,{viewingDate:date,timeSlot:slot});setMessage(r.data.message);setOpen(false);await onUpdated();}catch(e){setMessage(e.response?.data?.message||'Chưa đổi được lịch.');}finally{setBusy(false);}}
 return <div className="reschedule-form"><button onClick={()=>setOpen(!open)}>Đề nghị đổi lịch xem</button>{message&&<p role="status">{message}</p>}{open&&<form onSubmit={submit}><label>Ngày xem<input type="date" required value={date} onChange={e=>setDate(e.target.value)}/></label><label>Khung giờ<select value={slot} onChange={e=>setSlot(e.target.value)}><option value="morning">Sáng (09:00–11:30)</option><option value="afternoon">Chiều (14:00–17:30)</option><option value="evening">Tối (18:00–20:30)</option></select></label><p>Đề nghị mới sẽ chờ quản trị viên xác nhận lại.</p><button disabled={busy}>{busy?'Đang gửi…':'Gửi đề nghị đổi lịch'}</button></form>}</div>;
}
