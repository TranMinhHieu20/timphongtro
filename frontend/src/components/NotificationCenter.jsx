import {useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {Bell,X} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {platformService} from '../services/api';

export default function NotificationCenter(){
 const {isAuthenticated,socket,user}=useAuth();
 const [items,setItems]=useState([]),[unread,setUnread]=useState(0);
 const seen=useRef(new Set());
 useEffect(()=>{
  if(!isAuthenticated)return;
  let active=true,version=0;const delivered=seen.current;
  const refresh=async()=>{const v=++version;try{const r=await platformService.notifications();if(active&&v===version)setUnread(r.data.unread||0);}catch{/* Persistent notifications remain available after reconnect. */}};
  const receive=data=>{if(!active)return;refresh();if(!data?.id||delivered.has(data.id))return;delivered.add(data.id);if(delivered.size>200)delivered.delete(delivered.values().next().value);setItems(prev=>[...prev,data].slice(-3));};
  const focus=()=>{if(!document.hidden)refresh();};
  refresh();socket?.on('notificationCreated',receive);socket?.on('connect',refresh);
  window.addEventListener('focus',focus);window.addEventListener('notificationsRead',refresh);
  const timer=setInterval(focus,30000);
  return()=>{active=false;clearInterval(timer);socket?.off('notificationCreated',receive);socket?.off('connect',refresh);window.removeEventListener('focus',focus);window.removeEventListener('notificationsRead',refresh);delivered.clear();};
 },[isAuthenticated,socket,user?._id]);
 useEffect(()=>{window.dispatchEvent(new CustomEvent('notificationUnread',{detail:isAuthenticated?unread:0}));},[unread,isAuthenticated]);
 if(!isAuthenticated)return null;
 return <aside className="instant-notifications" aria-label="Thông báo mới" aria-live="polite" aria-relevant="additions">{items.map(item=><article key={item.id}><Bell size={20}/><div><strong>{item.title||'Bạn có cập nhật mới'}</strong><p>{item.body||'Mở thông báo để xem chi tiết.'}</p><Link to={item.link?.startsWith('/')&&!item.link.startsWith('//')?item.link:'/notifications'} onClick={()=>setItems(prev=>prev.filter(x=>x.id!==item.id))}>Xem chi tiết →</Link></div><button aria-label="Đóng thông báo" onClick={()=>setItems(prev=>prev.filter(x=>x.id!==item.id))}><X size={17}/></button></article>)}</aside>;
}
