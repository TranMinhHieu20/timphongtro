import {useState,useEffect,useRef} from 'react';
import {Link} from 'react-router-dom';
import {Heart,Scale,MapPin,Home,Video,ChevronLeft,ChevronRight} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {userService} from '../services/api';
import {money,roomStatus,feeSummary} from '../services/discovery';
export default function RoomCard({room,onCompareToggle,isSelected,onFavoriteToggle}) {
 const {user,isAuthenticated,isAdmin}=useAuth();
 const [favorite,setFavorite]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[failedImage,setFailedImage]=useState(false),[photo,setPhoto]=useState(0);
 const saving=useRef(false);
 const images=Array.isArray(room.images)?room.images.filter(s=>typeof s==='string'&&s):[];
 const index=Math.min(photo,Math.max(0,images.length-1)),image=images[index];
 useEffect(()=>{setFavorite(Boolean(user?.favorites?.some(f=>String(f?._id||f)===String(room._id))));},[user,room._id]);
 useEffect(()=>setFailedImage(false),[image]);
 async function toggle(){if(saving.current)return;if(!isAuthenticated){setError('Đăng nhập để lưu phòng yêu thích.');return;}saving.current=true;setBusy(true);setError('');try{await userService.toggleFavorite(room._id);setFavorite(v=>!v);onFavoriteToggle?.();}catch{setError('Chưa lưu được phòng. Hãy thử lại.');}finally{saving.current=false;setBusy(false);}}
 const url='/room/'+room._id,summary=feeSummary(room);
 const rent=Number(room.price);const priceLabel=Number.isFinite(rent)&&rent>=1000000&&rent%1000===0?(rent/1000000).toLocaleString('vi-VN',{maximumFractionDigits:3})+' triệu':money(room.price);
 const title=room.description?.split('\n').find(l=>l.trim())||(room.roomNumber?'Phòng '+room.roomNumber:'Phòng trọ cho thuê');
 return <article className={'listing-card '+(room.status==='rented'?'listing-rented':'')}>
 <div className="listing-photo"><Link to={url} aria-label={'Xem '+title}>{image&&!failedImage?<img src={image} alt={'Phòng tại '+room.address} loading="lazy" onError={()=>setFailedImage(true)}/>:room.videoUrl?<video src={room.videoUrl+'#t=0.1'} muted playsInline preload="metadata" aria-label={'Video phòng tại '+room.address}/>:<div className="listing-placeholder"><Home size={32}/><span>Ảnh đang cập nhật</span></div>}</Link><span className={'listing-status '+room.status}><i/>{roomStatus(room)}</span><button className="listing-favorite" disabled={busy} onClick={toggle} aria-label={favorite?'Bỏ lưu phòng':'Lưu phòng'} aria-pressed={favorite}><Heart size={18} fill={favorite?'currentColor':'none'}/></button>{room.videoUrl&&<span className="listing-video"><Video size={13}/> Video</span>}{images.length>1&&<><div className="listing-gallery"><button aria-label="Ảnh trước" disabled={index===0} onClick={()=>setPhoto(index-1)}><ChevronLeft size={17}/></button><button aria-label="Ảnh tiếp theo" disabled={index===images.length-1} onClick={()=>setPhoto(index+1)}><ChevronRight size={17}/></button></div><span className="listing-photo-count">{index+1} / {images.length}</span></>}</div>
 <div className="listing-body"><div className="listing-location"><span>{room.district||room.city||'Phòng cho thuê'}</span>{onCompareToggle&&<button title="So sánh phòng" aria-label={isSelected?'Bỏ so sánh phòng':'So sánh phòng'} aria-pressed={Boolean(isSelected)} onClick={()=>onCompareToggle(room)}><Scale size={14}/><span>{isSelected?'Đã chọn':'So sánh'}</span></button>}</div><Link to={url}><h3>{title}</h3></Link><div className="listing-address"><MapPin size={12}/><span>{room.address}</span></div>{(room.area||room.amenities?.length>0)&&<div className="listing-meta">{room.area&&<span>{room.area} m²</span>}{room.amenities?.length>0&&<span>{room.amenities.slice(0,2).join(' · ')}</span>}</div>}<p className="listing-price">{priceLabel}<small> / tháng</small></p>
 {summary.known>0&&<p className="listing-fees">Thuê + phí cố định đã biết: {money(summary.base)}<br/>Chưa gồm điện nước và phí chưa cập nhật.</p>}{room.cashbackAmount>0&&<Link className="listing-cashback" to={url}>Có ưu đãi hoàn tiền · Xem điều kiện</Link>}
 {room.availabilityCheckedAt&&<p className="listing-checked">Kiểm tra tình trạng {new Date(room.availabilityCheckedAt).toLocaleDateString('vi-VN')}</p>}{isAdmin&&<p className="listing-checked">{room.displayId} · Mã {room.code} · Phòng {room.roomNumber||'—'}</p>}
 {error&&<p className="listing-error" role="status">{error}{!isAuthenticated&&<> <Link to="/login">Đăng nhập</Link></>}</p>}
 </div></article>;
}
