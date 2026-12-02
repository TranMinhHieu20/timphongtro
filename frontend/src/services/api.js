import axios from 'axios'

const API_URL = import.meta.env.VITE_API_URL || (
  import.meta.env.MODE === 'development'
    ? 'http://localhost:3000/api'
    : 'https://timphongonline.onrender.com/api')

export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || new URL(API_URL, window.location.origin).origin

const api = axios.create({
  baseURL: API_URL,
  withCredentials: true
})

export const roomService = {
  report:(id,data)=>api.post('/rooms/'+id+'/report',data),
  getReports:()=>api.get('/rooms/admin/reports'),
  resolveReport:id=>api.patch('/rooms/admin/reports/'+id+'/resolve'),
  verifyAvailability:id=>api.patch('/rooms/'+id+'/verify-availability'),
  places:q=>api.get('/rooms/places',{params:{q},timeout:15000}),
  getAdmin: () => api.get("/rooms/admin/all"),
  getAll: (params) => api.get('/rooms', { params }),
  getById: (id) => api.get(`/rooms/${id}`),
  search: (query) => api.get(`/rooms/search?query=${query}`),
  getLiveSheet: () => api.get('/rooms/live-sheet'),
  importZalo: (formData) =>
    api.post('/rooms/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }),
  importExcel: (formData) =>
    api.post('/rooms/import-excel', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }),
  updateStatus: (id, status) => api.patch(`/rooms/${id}/status`, { status }),
  update: (id, data) => api.put(`/rooms/${id}`, data),
  delete: (id) => api.delete(`/rooms/${id}`),
  create: (data) => api.post('/rooms', data)
}

export const leadService = {
  reschedule:(id,data)=>api.patch('/leads/my-bookings/'+id+'/reschedule',data),
  createOrUpdate: (data, config) => api.post('/leads', data, config),
  getMyLeadForRoom: (roomId) => api.get(`/leads/my-lead/${roomId}`),
  getMyBookings: (config) => api.get('/leads/my-bookings', config),
  cancelMyBooking: (id) => api.patch(`/leads/my-bookings/${id}/cancel`),
  getRoomStats: (roomId) => api.get(`/leads/room-stats/${roomId}`),
  getAllLeads: () => api.get('/leads/admin/all'),
  getPendingCount: () => api.get('/leads/admin/count'),
  updateStatus: (id, status, note, adminNote, paymentStatus) =>
    api.patch(`/leads/admin/${id}/status`, { status, note, adminNote, paymentStatus }),
  delete: (id) => api.delete(`/leads/admin/${id}`),
  getSuccessStories: () => api.get('/leads/success-stories'),
  getStats: () => api.get('/leads/stats')
}


export const userService = {
  toggleFavorite: (roomId) => api.post('/users/favorites', { roomId }),
  getFavorites: () => api.get('/users/favorites'),
  updateProfile: (data) => api.put('/users/profile', data),
  changePassword: (data) => api.put('/users/change-password', data)
}

export const chatService = {
  sendMessage: (data) => api.post('/chat/send', data),
  getMessages: (otherUserId) => api.get(`/chat/messages/${otherUserId}`),
  getUnreadTotal: () => api.get('/chat/unread-total'),
  getConversations: () => api.get('/chat/conversations'),
  searchUsers: (query) => api.get(`/chat/search-users?query=${query}`)
}

export const authService = {
  signup: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  logout: () => api.post('/auth/logout'),
  check: () => api.get('/auth/check'),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (data) => api.post('/auth/reset-password', data)
}

export const platformService={
 publisherProfile:()=>api.get('/platform/publisher-profile'),savePublisherProfile:data=>api.put('/platform/publisher-profile',data),
 requestLandlord:(contact,policyVersion)=>api.post('/platform/request-landlord',{contact,policyVersion,policyAccepted:true}),
 buildings:()=>api.get('/platform/landlord/buildings'),createBuilding:data=>api.post('/platform/landlord/buildings',data),
 ownRooms:()=>api.get('/platform/landlord/rooms'),saveRoom:(id,data)=>id?api.put('/platform/landlord/rooms/'+id,data):api.post('/platform/landlord/rooms',data),withdrawRoom:id=>api.patch('/platform/landlord/rooms/'+id+'/withdraw'),
 leads:()=>api.get('/platform/workspace/leads'),updateLead:(id,data)=>api.patch('/platform/workspace/leads/'+id,data),
 reviewQueue:()=>api.get('/platform/admin/review'),review:(id,decision,note,expectedUpdatedAt)=>api.patch('/platform/admin/review/'+id,{decision,note,expectedUpdatedAt}),
 users:()=>api.get('/platform/admin/users'),setRole:(id,role)=>api.patch('/platform/admin/users/'+id+'/role',{...(Array.isArray(role)?{workRoles:role}:{role})}),assign:(id,staffId)=>api.patch('/platform/admin/leads/'+id+'/assign',{staffId}),
 notifications:()=>api.get('/platform/notifications'),readNotification:id=>api.patch('/platform/notifications/'+id+'/read'),
};

export const assistantService={ask:message=>api.post('/assistant',{message},{timeout:30000})};

export const communityService={report:(id,reason)=>api.post("/community/posts/"+id+"/report",{reason}),reports:()=>api.get("/community/reports"),resolve:(id,decision)=>api.patch("/community/reports/"+id,{decision}),removeComment:id=>api.delete("/community/comments/"+id),posts:params=>api.get('/community/posts',{params}),create:data=>api.post('/community/posts',data),remove:id=>api.delete('/community/posts/'+id),react:(id,action,active)=>api.put('/community/posts/'+id+'/'+action,{active}),comments:(id,before)=>api.get('/community/posts/'+id+'/comments',{params:{before}}),comment:(id,content)=>api.post('/community/posts/'+id+'/comments',{content}),person:id=>api.get('/community/people/'+id),follow:(id,active)=>api.put('/community/people/'+id+'/follow',{active})};
