import {bookingStatusLabel} from '../services/bookingStatus';
export default function BookingHistory({booking}) {
 const history=Array.isArray(booking.history)?booking.history:[];
 return history.length?<details className="booking-history"><summary>Lịch sử xử lý ({history.length})</summary><ol>{history.map((h,i)=><li key={i}><time>{new Date(h.at).toLocaleString('vi-VN')}</time><span>{h.action==='reschedule'?'Đề nghị đổi lịch':h.action==='payment'?`Thanh toán: ${{pending:'Chờ đối soát',paid:'Đã đối soát',refunded:'Đã hoàn tiền'}[h.paymentStatus]||h.paymentStatus}`:bookingStatusLabel({...booking,status:h.status})} · {({admin:'Quản trị viên',landlord:'Chủ nhà',staff:'Nhân viên hỗ trợ',user:'Khách hàng'})[h.actorRole]||'Hệ thống'}</span>{h.note&&<small>{h.note}</small>}</li>)}</ol></details>:<p className="text-xs text-slate-400">Yêu cầu cũ chưa có lịch sử xử lý.</p>;
}
