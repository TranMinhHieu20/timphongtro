import express from 'express';
import mongoose from 'mongoose';
import protect from '../middlewares/authProtect.js';
import optional from '../middlewares/optionalProtect.js';
import {CommunityPost as Post,CommunityComment as Comment,CommunityEdge as Edge,CommunityReport as Report} from '../modules/Community.js';
import User from '../modules/User.js';
import Room from '../modules/Room.js';
import {postFields,authorView,literalSearch} from '../lib/communityPolicy.js';
import {PUBLIC_FILTER,isPublished,publicRoom,owns} from '../lib/platformPolicy.js';
import {publicProfile} from '../lib/publisherProfile.js';
import {notify} from '../lib/notify.js';
import {io} from '../server.js';
const r=express.Router();
const endpoint=fn=>async(req,res)=>{try{await fn(req,res);}catch(e){res.status(e.status||(['ValidationError','CastError'].includes(e.name)?400:500)).json({message:e.status?e.message:'Chưa xử lý được. Vui lòng thử lại.'});}};
const fail=(message,status=400)=>{const e=new Error(message);e.status=status;throw e;};
const id=value=>{if(typeof value!=='string'||!mongoose.isValidObjectId(value))fail('Mã không hợp lệ.');return new mongoose.Types.ObjectId(value);};
const authorFields='username publisherProfile';
const admin=(req,res,next)=>req.user.role==='admin'?next():res.status(403).json({message:'Chức năng dành cho quản trị viên.'});
async function visible(postId){const post=await Post.findOne({_id:id(postId),deleted:false});if(!post)fail('Bài đăng không còn khả dụng.',404);if(post.kind==='rental'&&!await Room.exists({_id:post.room,...PUBLIC_FILTER}))fail('Tin phòng không còn công khai.',404);return post;}
async function cards(posts,user){
 const visiblePosts=posts.filter(p=>p.kind!=='rental'||p.room&&isPublished(p.room));const ids=visiblePosts.map(p=>p._id);
 const [likes,comments,mine]=await Promise.all([Edge.aggregate([{$match:{target:{$in:ids},kind:'like'}},{$group:{_id:'$target',count:{$sum:1}}}]),Comment.aggregate([{$match:{post:{$in:ids},deleted:false}},{$group:{_id:'$post',count:{$sum:1}}}]),user?Edge.find({user:user._id,target:{$in:ids},kind:{$in:['like','save']}}).lean():[]]);
 return visiblePosts.map(p=>({_id:String(p._id),author:authorView(p.author),kind:p.kind,content:p.content,city:p.city,budget:p.budget,createdAt:p.createdAt,room:p.room?publicRoom(p.room):null,likes:likes.find(x=>String(x._id)===String(p._id))?.count||0,comments:comments.find(x=>String(x._id)===String(p._id))?.count||0,liked:mine.some(x=>String(x.target)===String(p._id)&&x.kind==='like'),saved:mine.some(x=>String(x.target)===String(p._id)&&x.kind==='save')}));
}
r.get('/posts',optional,endpoint(async(req,res)=>{
 const filter={deleted:false};if(req.query.kind&&req.query.kind!=='all')filter.kind=postFields({content:'validation only',kind:req.query.kind}).kind;
 if(req.query.author)filter.author=id(req.query.author);
 if(req.query.before)filter._id={$lt:id(req.query.before)};
 if(req.query.city){if(typeof req.query.city!=='string'||req.query.city.length>100)fail('Khu vực chưa hợp lệ.');filter.city={$regex:literalSearch(req.query.city),$options:'i'};}
 if(['following','saved'].includes(req.query.feed)){if(!req.user)fail('Đăng nhập để xem mục này.',401);const edges=await Edge.find({user:req.user._id,kind:req.query.feed==='following'?'follow':'save'}).select('target');if(req.query.feed==='following')filter.author={$in:edges.map(e=>e.target)};else filter._id={...filter._id,$in:edges.map(e=>e.target)};}
 const posts=await Post.find(filter).sort({_id:-1}).limit(21).populate('author',authorFields).populate('room');
 const batch=posts.slice(0,20);res.json({items:await cards(batch,req.user),next:posts.length>20?String(batch.at(-1)._id):null});
}));
r.get('/people/:id',optional,endpoint(async(req,res)=>{const user=await User.findById(id(req.params.id)).select(authorFields);if(!user)fail('Không tìm thấy thành viên.',404);const [followers,following]=await Promise.all([Edge.countDocuments({target:user._id,kind:'follow'}),req.user?Edge.exists({user:req.user._id,target:user._id,kind:'follow'}):false]);res.json({...authorView(user),contact:publicProfile(user.publisherProfile),followers,following:Boolean(following)});}));
r.post('/posts',protect,endpoint(async(req,res)=>{
 const data=postFields(req.body);if(await Post.exists({author:req.user._id,createdAt:{$gt:new Date(Date.now()-15000)}}))fail('Bạn vừa đăng bài. Vui lòng chờ một chút.',429);
 if(data.kind==='rental'){const room=await Room.findOne({_id:id(req.body.roomId),landlordId:req.user._id,...PUBLIC_FILTER});if(!room)fail('Chọn phòng đã duyệt do bạn đăng.',403);data.room=room._id;data.city=room.city||data.city;}
 const post=await Post.create({...data,author:req.user._id});io.emit('communityUpdated',{id:String(post._id)});res.status(201).json({id:post._id,message:'Đã đăng bài lên cộng đồng.'});
}));
r.delete('/posts/:id',protect,endpoint(async(req,res)=>{const post=await Post.findOne({_id:id(req.params.id),deleted:false});if(!post)fail('Không tìm thấy bài đăng.',404);if(req.user.role!=='admin'&&!owns(req.user._id,post.author))fail('Bạn chỉ được gỡ bài của mình.',403);await Post.updateOne({_id:post._id},{$set:{deleted:true}});io.emit('communityUpdated',{id:String(post._id)});res.json({message:'Đã gỡ bài đăng.'});}));
r.put('/posts/:id/:action',protect,endpoint(async(req,res)=>{if(!['like','save'].includes(req.params.action)||typeof req.body.active!=='boolean')fail('Thao tác không hợp lệ.');const post=await visible(req.params.id),query={user:req.user._id,target:post._id,kind:req.params.action};if(req.body.active)await Edge.updateOne(query,{$setOnInsert:query},{upsert:true});else await Edge.deleteOne(query);res.json({active:req.body.active});}));
r.get('/posts/:id/comments',optional,endpoint(async(req,res)=>{const post=await visible(req.params.id);const filter={post:post._id,deleted:false};if(req.query.before)filter._id={$lt:id(req.query.before)};const items=await Comment.find(filter).sort({_id:-1}).limit(21).populate('author',authorFields);res.json({items:items.slice(0,20).map(c=>({_id:c._id,author:authorView(c.author),content:c.content,createdAt:c.createdAt})),next:items.length>20?String(items[19]._id):null});}));
r.post('/posts/:id/comments',protect,endpoint(async(req,res)=>{const post=await visible(req.params.id);const content=typeof req.body.content==='string'?req.body.content.trim():'';if(!content||content.length>1000)fail('Bình luận cần từ 1 đến 1.000 ký tự.');if(await Comment.exists({author:req.user._id,createdAt:{$gt:new Date(Date.now()-5000)}}))fail('Vui lòng chờ vài giây trước khi bình luận tiếp.',429);const item=await Comment.create({post:post._id,author:req.user._id,content});if(!owns(req.user._id,post.author))await notify(post.author,'Có bình luận mới trên bài của bạn',content.slice(0,120),'/community?author='+post.author);io.emit('communityUpdated',{id:String(post._id)});res.status(201).json({item:{_id:item._id,author:authorView(req.user),content:item.content,createdAt:item.createdAt}});}));
r.put('/people/:id/follow',protect,endpoint(async(req,res)=>{const target=id(req.params.id);if(owns(target,req.user._id))fail('Không thể tự theo dõi.');if(typeof req.body.active!=='boolean')fail('Thao tác không hợp lệ.');if(!await User.exists({_id:target}))fail('Thành viên không còn tồn tại.',404);const query={user:req.user._id,target,kind:'follow'};if(req.body.active)await Edge.updateOne(query,{$setOnInsert:query},{upsert:true});else await Edge.deleteOne(query);res.json({active:req.body.active});}));
r.delete('/comments/:id',protect,endpoint(async(req,res)=>{const comment=await Comment.findOne({_id:id(req.params.id),deleted:false});if(!comment)fail('Bình luận không còn tồn tại.',404);if(req.user.role!=='admin'&&!owns(req.user._id,comment.author))fail('Bạn chỉ được gỡ bình luận của mình.',403);await Comment.updateOne({_id:comment._id},{$set:{deleted:true}});io.emit('communityUpdated',{id:String(comment.post)});res.json({message:'Đã gỡ bình luận.'});}));
r.post('/posts/:id/report',protect,endpoint(async(req,res)=>{const post=await visible(req.params.id);const reason=typeof req.body.reason==='string'?req.body.reason.trim():'';if(reason.length<5||reason.length>500)fail('Nêu lý do từ 5 đến 500 ký tự.');await Report.updateOne({post:post._id,user:req.user._id},{$set:{reason,resolvedAt:null}},{upsert:true,runValidators:true});res.json({message:'Đã gửi báo cáo cho quản trị viên.'});}));
r.get('/reports',protect,admin,endpoint(async(req,res)=>{const items=await Report.find({resolvedAt:null}).sort({createdAt:-1}).limit(100).populate({path:'post',populate:{path:'author',select:authorFields}}).populate('user','username');res.json(items.map(item=>({_id:item._id,reason:item.reason,reporter:item.user?.username||'Thành viên',createdAt:item.createdAt,post:item.post?{_id:item.post._id,content:item.post.content,deleted:item.post.deleted,author:authorView(item.post.author)}:null})));}));
r.patch('/reports/:id',protect,admin,endpoint(async(req,res)=>{if(!['keep','remove'].includes(req.body.decision))fail('Chọn cách xử lý.');const report=await Report.findById(id(req.params.id));if(!report)fail('Không tìm thấy báo cáo.',404);if(req.body.decision==='remove')await Post.updateOne({_id:report.post},{$set:{deleted:true}});await Report.updateMany({post:report.post,resolvedAt:null},{$set:{resolvedAt:new Date()}});io.emit('communityUpdated',{id:String(report.post)});res.json({message:req.body.decision==='remove'?'Đã gỡ bài và xử lý báo cáo.':'Đã kiểm tra và giữ bài.'});}));
export default r;
