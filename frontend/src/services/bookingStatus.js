export function progressFor(booking) {
  const order=booking.type==='reservation'?['pending','contacted','confirmed','contracted','completed']:['pending','contacted','confirmed','viewed','contracted','completed'];
  const labels={pending:'Đã gửi',contacted:'Đã liên hệ',confirmed:booking.type==='reservation'?'Xác nhận giữ chỗ':'Xác nhận lịch xem',viewed:'Đã xem phòng',contracted:'Ký hợp đồng',completed:'Hoàn tất'};
  const steps=order.map(s=>labels[s]);
  const index=order.indexOf(booking.status);
  return {steps,index,cancelled:booking.status === 'cancelled'};
}

export function bookingStatusLabel(lead) {
  switch (lead?.status) {
    case 'viewed': return 'Đã xem phòng';
    case 'contacted': return 'Đã liên hệ';
    case 'confirmed': return lead.type === 'reservation' ? 'Đã xác nhận giữ chỗ' : 'Đã xác nhận lịch xem';
    case 'contracted': return 'Đã ký hợp đồng';
    case 'completed': return 'Đã hoàn tất';
    case 'cancelled': return 'Đã hủy';
    default: return 'Chờ xác nhận';
  }
}

export const slotLabel=slot=>({morning:'Sáng (09:00–11:30)',afternoon:'Chiều (14:00–17:30)',evening:'Tối (18:00–20:30)'}[slot]||slot||'Chưa chốt giờ');
