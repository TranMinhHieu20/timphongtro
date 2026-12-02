import {useCallback,useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {useAuth} from '../context/AuthContext';
import {platformService} from '../services/api';
export default function NotificationsPage(){
 const {isAuthenticated,socket}=useAuth();const [data,setData]=useState({items:[],unread:0}),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const load=useCallback(async()=>{try{const r=await platformService.notifications();setData(r.data);setError('');}catch{setError('Chưa tải được thông báo.');}},[]);
 useEffect(()=>{if(!isAuthenticated)return;load();const refresh=()=>{if(!document.hidden)load();};socket?.on('notificationCreated',refresh);socket?.on('connect',refresh);window.addEventListener('focus',refresh);const timer=setInterval(refresh,30000);return()=>{socket?.off('notificationCreated',refresh);socket?.off('connect',refresh);window.removeEventListener('focus',refresh);clearInterval(timer);};},[isAuthenticated,socket,load]);
 async function mark(item){if(busy)return;setBusy(true);try{await platformService.readNotification(item._id);window.dispatchEvent(new Event("notificationsRead"));await load();}catch{setError('Chưa đánh dấu được thông báo.');}finally{setBusy(false);}}
 if(!isAuthenticated)return <section className="platform-panel"><h1>Thông báo của bạn</h1><p><Link to="/login" state={{from:'/notifications'}}>Đăng nhập</Link> để xem cập nhật lịch xem và tin đăng.</p></section>;
 return <div className="platform-page"><header><p className="eyebrow">TÀI KHOẢN CỦA BẠN</p><h1>Thông báo</h1><p>{data.unread} thông báo chưa đọc</p></header>{error&&<p role="alert">{error}<button onClick={load}>Thử lại</button></p>}<div className="platform-panel notification-list">{data.items.map(item=><article key={item._id} className={item.readAt?'':'unread'}><div><time>{new Date(item.createdAt).toLocaleString('vi-VN')}</time><h2>{item.title}</h2><p>{item.body}</p><Link to={item.link?.startsWith('/')&&!item.link.startsWith('//')?item.link:'/my-bookings'} onClick={()=>{if(!item.readAt)mark(item);}}>Xem chi tiết →</Link></div>{!item.readAt&&<button disabled={busy} onClick={()=>mark(item)}>Đánh dấu đã đọc</button>}</article>)}{!data.items.length&&!error&&<p>Chưa có thông báo. Các cập nhật về yêu cầu và tin đăng sẽ xuất hiện tại đây.</p>}</div></div>;
}
