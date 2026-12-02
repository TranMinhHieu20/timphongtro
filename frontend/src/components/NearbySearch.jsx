import {useState} from 'react';
import {roomService} from '../services/api';
export default function NearbySearch({value,onChange}) {
 const [query,setQuery]=useState(''),[places,setPlaces]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[radius,setRadius]=useState('3');
 async function search(e){e.preventDefault();if(busy)return;setBusy(true);setError('');setPlaces([]);try{const r=await roomService.places(query);setPlaces(r.data);if(!r.data.length)setError('Chưa thấy địa điểm. Hãy thêm quận và thành phố.');}catch(e){setError(e.response?.data?.message||'Chưa tìm được địa điểm.');}finally{setBusy(false);}}
 function locate(){if(!navigator.geolocation){setError('Trình duyệt không hỗ trợ định vị.');return;}setBusy(true);setError('');navigator.geolocation.getCurrentPosition(p=>{onChange({label:'Vị trí hiện tại',coordinates:[p.coords.longitude,p.coords.latitude],radius:Number(radius)});setBusy(false);},()=>{setError('Chưa lấy được vị trí. Hãy kiểm tra quyền định vị.');setBusy(false);},{timeout:12000,maximumAge:60000});}
 return <section className="discovery-panel nearby-search"><h2>Tìm gần trường học hoặc nơi làm việc</h2><form onSubmit={search} className="nearby-form"><label className="grow">Địa điểm<input value={query} minLength={4} maxLength={200} required onChange={e=>setQuery(e.target.value)} placeholder="Tên trường, đường, quận và thành phố"/></label><label>Bán kính<select value={radius} onChange={e=>{setRadius(e.target.value);if(value)onChange({...value,radius:Number(e.target.value)});}}>{[1,3,5,10].map(k=><option key={k} value={k}>{k} km</option>)}</select></label><button disabled={busy}>{busy?'Đang tìm…':'Tìm địa điểm'}</button><button type="button" disabled={busy} onClick={locate}>Dùng vị trí của tôi</button></form>
 {error&&<p role="alert">{error}</p>}{places.length>0&&<div className="place-results">{places.map((p,i)=><button key={i} onClick={()=>{onChange({label:p.label,coordinates:[p.lng,p.lat],radius:Number(radius)});setPlaces([]);}}>{p.label}</button>)}</div>}
 {value&&<p>Đang lọc trong {value.radius} km từ {value.label}. <button onClick={()=>onChange(null)}>Bỏ lọc khoảng cách</button></p>}
 <p className="muted">Khoảng cách đường thẳng; chỉ áp dụng với phòng có tọa độ đã xác nhận. Phòng chưa xác nhận tọa độ vẫn xem được khi bỏ bộ lọc này.</p>
 </section>;
}
