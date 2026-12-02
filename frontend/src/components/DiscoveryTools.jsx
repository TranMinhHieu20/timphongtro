import { useState } from 'react';
import { Link } from 'react-router-dom';
import { roomMapLinks } from '../services/maps';
import { feeSummary, money, readSaved, matchesSaved, roomStatus } from '../services/discovery';

export function SavedSearches({ rooms, query, filters, onApply, ready }) {
  const [saved,setSaved] = useState(() => {try{return readSaved(window.localStorage);}catch{return [];}});
  const [message,setMessage] = useState('');
  function persist(next) {
    try { localStorage.setItem('tpo.saved-searches.v1',JSON.stringify(next)); setSaved(next); setMessage(''); }
    catch { setMessage('Trình duyệt chưa cho phép lưu. Hãy kiểm tra quyền lưu trữ.'); }
  }
  function save() {
    if (!ready) return;
    if(saved.length>=10) { setMessage('Bạn đã lưu 10 bộ lọc. Hãy xóa một mục trước khi thêm.'); return; }
    const item = {id:crypto.randomUUID(),query:query||'',district:filters.district,city:filters.city||'',roomType:filters.roomType||'',min:filters.priceRange[0],max:filters.priceRange[1],amenities:filters.amenities,seen:[]};
    if(saved.some(s=>s.query===item.query && s.district===item.district && s.min===item.min && s.max===item.max && (s.city||'')===item.city && (s.roomType||'')===item.roomType && JSON.stringify(s.amenities||[])===JSON.stringify(item.amenities))){setMessage('Bộ lọc này đã được lưu.');return;}
    item.seen = rooms.filter(r=>matchesSaved(r,item)).map(r=>r._id);
    persist([...saved,item]);
  }
  return <section className="discovery-panel" aria-label="Bộ lọc đã lưu"><div className="discovery-heading"><div><h2>Theo dõi phòng phù hợp</h2><p>Lưu trên trình duyệt này. Kiểm tra phòng mới khi bạn mở trang hoặc danh sách được cập nhật.</p></div><button disabled={!ready} onClick={save}>Lưu bộ lọc hiện tại</button></div>
    {message && <p role="status">{message}</p>}
    <div className="saved-searches">{saved.map(s=>{
      const fresh=ready?rooms.filter(r=>matchesSaved(r,s)&&!s.seen.includes(r._id)):[];
      return <div key={s.id}><button onClick={()=>{onApply(s);if(ready)persist(saved.map(x=>x.id===s.id?{...x,seen:rooms.filter(r=>matchesSaved(r,s)).map(r=>r._id)}:x));}}>{s.query||s.district||s.city||'Tất cả khu vực'}{s.amenities?.length?' · '+s.amenities.join(', '):''} · {money(s.max)} trở xuống {fresh.length>0&&<strong>{fresh.length} phòng mới phù hợp</strong>}</button><button aria-label="Xóa bộ lọc đã lưu" onClick={()=>persist(saved.filter(x=>x.id!==s.id))}>×</button></div>;
    })}</div>
  </section>;
}

export function ResultsMap({ rooms }) {
  const [selected,setSelected]=useState(null);
  const room=rooms.find(r=>r._id===selected)||rooms[0];
  const links=roomMapLinks(room);
  return <section className="results-map discovery-panel" aria-label="Danh sách và bản đồ"><div className="map-room-list">{rooms.slice(0,50).map(r=><button key={r._id} aria-pressed={r._id===room?._id} onClick={()=>setSelected(r._id)}><span>{r.address}</span><strong>{money(r.price)} / tháng</strong><small>{roomStatus(r)}</small></button>)}{rooms.length>50&&<p>Bản đồ hiển thị 50 kết quả đầu. Hãy thu hẹp bộ lọc để xem các phòng khác.</p>}</div><div>{links?<><iframe key={room._id} title={`Vị trí phòng ${room.displayId}`} src={links.embed} loading="lazy" referrerPolicy="strict-origin-when-cross-origin"/><p>Vị trí tìm theo địa chỉ có thể gần đúng. <Link to={`/room/${room._id}`}>Xem phòng</Link> · <a href={links.search} target="_blank" rel="noopener noreferrer">Mở Google Maps</a></p></>:<p>Chưa có địa chỉ để hiển thị.</p>}</div></section>;
}

export function ComparisonFacts({ room }) {
  const fees=room.fees||{};
  const summary=feeSummary(room);
  return <dl className="comparison-facts"><div><dt>Trạng thái</dt><dd>{roomStatus(room)}</dd></div><div><dt>Diện tích</dt><dd>{room.area?`${room.area} m²`:'Chưa cập nhật'}</dd></div><div><dt>Điện</dt><dd>{money(fees.electricityRate)} / kWh</dd></div><div><dt>Nước</dt><dd>{money(fees.waterRate)} / người</dd></div><div><dt>Dịch vụ / tháng</dt><dd>{money(fees.services)}</dd></div><div><dt>Gửi xe / tháng</dt><dd>{money(fees.parking)}</dd></div><div><dt>Cọc thuê nhà</dt><dd>{Number.isFinite(fees.depositMonths)?`${fees.depositMonths} tháng`:'Chưa cập nhật'}</dd></div><div><dt>Tiền thuê + phí cố định đã biết</dt><dd>{money(summary.base)}</dd></div><small>Chưa gồm điện, nước và phí chưa cập nhật; xem chi tiết để dự trù theo nhu cầu.</small></dl>;
}
