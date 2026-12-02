import {useState} from 'react';
import {useAuth} from '../context/AuthContext';
import {roomService} from '../services/api';
import {money,roomStatus} from '../services/discovery';

export default function RoomInformation({room}) {
 const {isAuthenticated}=useAuth();
 const [open,setOpen]=useState(false),[reason,setReason]=useState('wrong_info'),[detail,setDetail]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const fees=room.fees||{};
 async function report(e){e.preventDefault();if(busy)return;setBusy(true);setMessage('');try{const r=await roomService.report(room._id,{reason,detail});setMessage(r.data.message);setOpen(false);}catch(e){setMessage(e.response?.data?.message||'Chưa gửi được phản ánh. Hãy thử lại.');}finally{setBusy(false);}}
 return <section className="discovery-panel room-information"><h2>Thông tin trước khi đến xem</h2><p>{roomStatus(room)} · {room.availabilityCheckedAt?`Tình trạng được kiểm tra ngày ${new Date(room.availabilityCheckedAt).toLocaleDateString('vi-VN')}`:'Chưa có ngày kiểm tra tình trạng phòng'}</p>
 <dl className="comparison-facts"><div><dt>Diện tích</dt><dd>{room.area?`${room.area} m²`:'Chưa cập nhật'}</dd></div>{[['electricityRate','Điện (đ/kWh)'],['waterRate','Nước (đ/người/tháng)'],['services','Dịch vụ, Internet (đ/tháng)'],['parking','Gửi xe (đ/tháng)']].map(([k,label])=><div key={k}><dt>{label}</dt><dd>{money(fees[k])}</dd></div>)}<div><dt>Cọc thuê nhà</dt><dd>{Number.isFinite(fees.depositMonths)?`${fees.depositMonths} tháng tiền thuê`:'Chưa cập nhật'}</dd></div></dl>
 {room.amenities?.length>0&&<p>Tiện ích: {room.amenities.join(' · ')}</p>}{room.rules&&<p className="whitespace-pre-line">Nội quy: {room.rules}</p>}
 <p>Phí chưa cập nhật không có nghĩa là miễn phí. Hãy xác nhận với người hỗ trợ trước khi thuê.</p>
 <button onClick={()=>setOpen(!open)}>Báo thông tin chưa đúng</button>{message&&<p role="status">{message}</p>}
 {open&&(isAuthenticated?<form className="discovery-form" onSubmit={report}><label>Lý do<select value={reason} onChange={e=>setReason(e.target.value)}><option value="wrong_info">Thông tin hoặc giá chưa đúng</option><option value="rented">Phòng đã cho thuê</option><option value="wrong_photo">Ảnh không đúng</option><option value="other">Khác</option></select></label><label>Chi tiết<textarea value={detail} maxLength={1000} onChange={e=>setDetail(e.target.value)} placeholder="Thông tin cần kiểm tra lại"/></label><button disabled={busy}>{busy?'Đang gửi…':'Gửi phản ánh'}</button></form>:<p>Vui lòng đăng nhập để gửi phản ánh.</p>)}
 </section>;
}
