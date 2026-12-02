import {validDate} from './bookingRules.js';
export const ROOM_TYPES=['room','studio','mini-apartment','shared'];
export const PUBLIC_FILTER={publicationStatus:{$nin:['pending','rejected','draft']}};
export const isPublished=room=>room && !['pending','rejected','draft'].includes(room.publicationStatus);
export const owns=(userId,ownerId)=>Boolean(userId&&ownerId&&String(userId)===String(ownerId));
export const PRIVATE_ROOM_FIELDS=['code','commissionRate','totalCommission','netProfit','commissionRaw','ownerInfo','landlordId','createdBy','reviewNote'];
export function publicRoom(room,isAdmin=false){const obj=room.toObject?room.toObject():{...room};if(!isAdmin)PRIVATE_ROOM_FIELDS.forEach(k=>delete obj[k]);return obj;}
export function ownerRoom(room){const obj=room.toObject?room.toObject():{...room};for(const key of ['code','commissionRate','totalCommission','netProfit','commissionRaw','ownerInfo','createdBy'])delete obj[key];return obj;}
export function listingFields(input) {
 const fail=message=>{const e=new Error(message);e.status=400;throw e;};
 const text=(key,max,required=true)=>{if(typeof input[key]!=='string'||input[key].trim().length>max||(required&&!input[key].trim()))fail('Thông tin '+key+' chưa hợp lệ');return input[key].trim();};
 const price=Number(input.price);if(typeof input.price==='boolean'||!Number.isFinite(price)||price<=0||price>1000000000)fail('Giá thuê phải lớn hơn 0 và không quá 1 tỷ đồng');
 if(!ROOM_TYPES.includes(input.roomType))fail('Loại chỗ ở không hợp lệ');
 if(input.availableFrom && !validDate(input.availableFrom))fail('Ngày nhận phòng không hợp lệ');
 if(!['available','coming-soon','rented'].includes(input.status))fail('Trạng thái phòng không hợp lệ');
 return {description:text('description',5000),price,city:text('city',100),district:text('district',100),address:text('address',500),roomNumber:text('roomNumber',40,false),roomType:input.roomType,status:input.status,availableFrom:input.availableFrom||null};
}
