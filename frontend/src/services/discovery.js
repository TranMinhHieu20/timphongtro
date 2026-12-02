import {cityOf} from './catalog.js';
import { matchesRoom } from './roomSearch.js';

export const money = value => Number.isFinite(Number(value)) && value !== null && value !== '' ? Number(value).toLocaleString('vi-VN') + ' đ' : 'Chưa cập nhật';
export const roomStatus = room => ({available:'Còn phòng', 'coming-soon':'Sắp trống', rented:'Đã thuê'}[room?.status] || 'Chưa xác nhận');
export function verifiedPoint(room) {
  const c = room?.location?.coordinates;
  return room?.locationVerified === true && Array.isArray(c) && c.length === 2 && c.every(Number.isFinite) && Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 90 ? c : null;
}
export function distanceKm(a, b) {
  if (!a || !b) return null;
  const rad = v => v * Math.PI / 180;
  const p = Math.sin(rad(b[1]-a[1])/2)**2 + Math.cos(rad(a[1]))*Math.cos(rad(b[1]))*Math.sin(rad(b[0]-a[0])/2)**2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, p)));
}
export function matchesSaved(room, search) {
  return room?.status !== 'rented' && !['pending','rejected','draft'].includes(room?.publicationStatus) && (!search.city || cityOf(room)===search.city) && (!search.roomType || (room.roomType||'room')===search.roomType) && matchesRoom(room, search.query || '') &&
    Number(room.price) >= search.min && Number(room.price) <= search.max &&
    (!search.amenities?.length || search.amenities.every(a=>matchesRoom(room,a))) &&
    (!search.district || matchesRoom({...room, description:'', notes:[]}, search.district));
}
export function readSaved(storage) {
  try {
    const data = JSON.parse(storage.getItem('tpo.saved-searches.v1') || '[]');
    return Array.isArray(data) ? data.filter(s => s && typeof s.id === 'string' && typeof s.query === 'string' && typeof s.district === 'string' && Number.isFinite(s.min) && Number.isFinite(s.max) && s.min >= 0 && s.max >= s.min && Array.isArray(s.seen) && (s.amenities===undefined || Array.isArray(s.amenities)&&s.amenities.every(a=>typeof a==='string'))).slice(0,10) : [];
  } catch { return []; }
}
export function feeSummary(room) {
  const fees = room?.fees || {};
  const known = ['services','parking'].filter(key => Number.isFinite(fees[key]));
  return { base: Number(room.price || 0) + known.reduce((sum,key)=>sum+fees[key],0), known: known.length };
}
