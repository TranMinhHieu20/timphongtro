import Notification from '../modules/Notification.js';
import {io} from '../server.js';
export async function notify(userId,title,body,link='/my-bookings') {
 if(!userId)return;
 try {const item=await Notification.create({userId,title,body,link});io.to(String(userId)).emit('notificationCreated',{id:String(item._id),title:item.title,body:item.body,link:item.link,createdAt:item.createdAt});}
 catch(e){console.error('Notification persistence failed:',e.name);}
}
