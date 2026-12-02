import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {parsePriceValue,parseZaloText} from '../src/lib/zaloParser.js';
import {resolveRoomUpdate} from '../src/lib/roomFinancials.js';

// Controllers run unchanged in a module sandbox. DB, uploads, mail and sockets
// are isolated so the regression suite cannot write to a real service.
const require=createRequire(process.env.ADMIN_TEST_DEPENDENCIES || new URL('../package.json',import.meta.url));
const mongoose=require('mongoose'),xlsx=require('xlsx'),bcrypt=require('bcrypt');
const cache=new Map();
const emitted=[];
function synthetic(key,exports){
 if(!cache.has(key))cache.set(key,new vm.SyntheticModule(Object.keys(exports),function(){for(const [k,v] of Object.entries(exports))this.setExport(k,v)}));
 return cache.get(key);
}
async function load(url){
 if(cache.has(url))return cache.get(url);
 const source=await readFile(fileURLToPath(url),'utf8');
 const module=new vm.SourceTextModule(source,{identifier:url,importModuleDynamically:async(spec,ref)=>{const m=await link(spec,ref);if(m.status==='linked')await m.evaluate();return m;}});
 cache.set(url,module);await module.link(link);return module;
}
async function link(spec,ref){
 if(spec==='node:crypto')return synthetic('crypto',await import('node:crypto'));
 if(spec==='express'||spec==='multer')return synthetic(spec,{default:require(spec)});
 if(spec.endsWith('/optionalProtect.js'))return synthetic('optional-test',{default:(req,res,next)=>next()});
 if(spec.endsWith('/authProtect.js'))return synthetic('test-auth',{default:(req,res,next)=>{const role=req.headers['x-test-role'];if(!role)return res.status(401).json({message:'No test session'});req.user={_id:'507f1f77bcf86cd799439011',role};next();}});
 if(spec==='mongoose')return synthetic('mongoose',{default:mongoose});
 if(spec==='xlsx')return synthetic('xlsx',{default:xlsx});
 if(spec==='bcrypt')return synthetic('bcrypt',{default:bcrypt});
 if(spec==='https')return synthetic('https',{default:require('https')});
 if(spec.endsWith('/server.js'))return synthetic('socket',{io:{emit:(...args)=>emitted.push(args),to:()=>({emit:(...args)=>emitted.push(args)})}});
 if(spec.endsWith('/cloudinary.js'))return synthetic('uploads',{uploadImage:()=>{throw Error('Unexpected upload')},uploadVideo:()=>{throw Error('Unexpected upload')}});
 if(spec.endsWith('/generateToken.js'))return synthetic('token',{default:()=> 'test-token'});
 if(spec.endsWith('/emailService.js'))return synthetic('email',{sendPasswordResetEmail:()=>{throw Error('Unexpected email')}});
 return load(new URL(spec,ref.identifier).href);
}
async function imported(path){const m=await load(new URL(path,import.meta.url).href);if(m.status==='linked')await m.evaluate();return m.namespace;}
const {default:Room}=await imported('../src/modules/Room.js');
const {default:User}=await imported('../src/modules/User.js');
const roomController=await imported('../src/controllers/room.controller.js');
const authController=await imported('../src/controllers/auth.controller.js');
const communityModels=await imported('../src/modules/Community.js');
const {default:communityRouter}=await imported('../src/routes/community.routes.js');
const base={price:3500000,commissionRate:50,cashbackAmount:315000,totalCommission:1750000,ownerInfo:{name:'Chủ nhà',phone:'0900000000'}};
function response(){return {statusCode:200,status(n){this.statusCode=n;return this},json(data){this.data=data;return this}};}
const fixtures=[['number',3500000,3500000],['decimal comma','3,5tr',3500000],['decimal dot','3.5tr',3500000],['compact','3tr5',3500000],['compact digits','3tr50',3500000],['trieu','3,5 triệu',3500000],['dot grouping','3.500.000',3500000],['comma grouping','3,500,000 VND',3500000],['thousands','500k',500000],['zero',0,0]];
for(const [name,input,expected]of fixtures)test('price '+name,()=>assert.equal(parsePriceValue(input),expected));
test('invalid or negative prices never become positive amounts',()=>{for(const input of [-1,Infinity,NaN,true,null,'','abc','-3tr','3tr5xyz','3.5tr5','3.50.000'])assert.ok(Number.isNaN(parsePriceValue(input)),String(input));});
test('manual amounts including zero take precedence even when price is present',()=>{
 const data=resolveRoomUpdate({...base,cashbackAmount:0,totalCommission:900000},base);
 assert.equal(data.cashbackAmount,0);assert.equal(data.totalCommission,900000);assert.equal(data.netProfit,900000);
});
test('missing overrides recalculate on price/rate change; unrelated edits preserve amounts',()=>{
 assert.equal(resolveRoomUpdate({price:4000000},base).cashbackAmount,360000);
 assert.equal(resolveRoomUpdate({price:4000000},base).totalCommission,2000000);
 assert.equal(resolveRoomUpdate({commissionRate:25},base).totalCommission,875000);
 assert.equal(resolveRoomUpdate({description:'Updated'},base).totalCommission,1750000);
});
test('financial validation, note normalization and owner phone mapping',()=>{
 for(const invalid of [{price:-1},{cashbackAmount:-1},{totalCommission:'abc'},{commissionRate:101},{price:true}])assert.throws(()=>resolveRoomUpdate(invalid,base));
 const data=resolveRoomUpdate({notes:'A\n\nB',contactPhone:'0912345678',createdBy:'injected'},base);
 assert.deepEqual(data.notes,['A','B']);assert.equal(data.ownerInfo.name,'Chủ nhà');assert.equal(data.ownerInfo.phone,'0912345678');assert.equal(data.createdBy,undefined);
});
test('model save hooks preserve explicit zero and manual commission on creation',async()=>{
 const room=new Room({code:'TEST',displayId:'TEST-1',address:'Cầu Giấy',price:3500000,commissionRate:50,cashbackAmount:0,totalCommission:900000});
 await Room.schema.s.hooks.execPre('save',room,[]);
 assert.equal(room.cashbackAmount,0);assert.equal(room.totalCommission,900000);assert.equal(room.netProfit,900000);
 const auto=new Room({code:'AUTO',displayId:'AUTO-1',address:'Cầu Giấy',price:3500000,commissionRate:50});
 await Room.schema.s.hooks.execPre('save',auto,[]);assert.equal(auto.cashbackAmount,315000);assert.equal(auto.totalCommission,1750000);
});
test('text parser distinguishes absent cashback from explicit zero',()=>{
 assert.equal(parseZaloText('Mã: A\nGiá: 3,5tr').cashbackAmount,undefined);
 assert.equal(parseZaloText('Mã: A\nGiá: 3,5tr\nHoàn khách: 0').cashbackAmount,0);
});
test('Excel controller imports numeric price and reports invalid row without external services',async()=>{
 const originalFind=Room.findOne,originalList=Room.find,originalSave=Room.prototype.save;const saved=[];
 Room.find=()=>({select:async()=>[]});Room.findOne=async()=>null;Room.prototype.save=async function(){await Room.schema.s.hooks.execPre('save',this,[]);saved.push(this);return this};
 try{
  const wb=xlsx.utils.book_new();xlsx.utils.book_append_sheet(wb,xlsx.utils.json_to_sheet([{'Mã':'EX1','Địa chỉ':'Cầu Giấy','Giá':3500000,'Hoa hồng':50},{'Mã':'EX2','Địa chỉ':'Đống Đa','Giá':-1}]),'Phòng');
  const res=response();await roomController.importExcelRooms({files:{file:[{buffer:xlsx.write(wb,{type:'buffer',bookType:'xlsx'})}]}},res);
  assert.equal(res.statusCode,200);assert.equal(res.data.results.success,1);assert.equal(res.data.results.failed,1);assert.equal(saved[0].price,3500000);assert.equal(saved[0].commissionRate,50);
 }finally{Room.findOne=originalFind;Room.find=originalList;Room.prototype.save=originalSave;}
});
test('room update controller sends validated manual values to persistence',async()=>{
 const find=Room.findById,update=Room.findByIdAndUpdate;let payload,options;
 Room.findById=async()=>base;Room.findByIdAndUpdate=async(_id,data,opts)=>{payload=data;options=opts;return {...base,...data}};
 try{const res=response();await roomController.updateRoom({params:{id:'a'},body:{...base,cashbackAmount:0,totalCommission:123456}},res);assert.equal(res.statusCode,200);assert.equal(payload.totalCommission,123456);assert.equal(payload.cashbackAmount,0);assert.equal(options.runValidators,true);}
 finally{Room.findById=find;Room.findByIdAndUpdate=update;}
});
test('public registration ignores a supplied admin role',async()=>{
 const find=User.findOne,save=User.prototype.save;let saved;
 User.findOne=async()=>null;User.prototype.save=async function(){await this.validate();saved=this;return this};
 try{const res=response();await authController.registerUser({body:{username:'Regression',email:'regression@example.invalid',password:'test-password',role:'admin'}},res);assert.equal(res.statusCode,201);assert.equal(saved.role,'user');assert.equal(res.data.user.role,'user');}
 finally{User.findOne=find;User.prototype.save=save;}
});

const {default:Lead}=await imported('../src/modules/Lead.js');
const leadController=await imported('../src/controllers/lead.controller.js');
test('Excel preview rejects existing and duplicate codes and performs no writes',async()=>{
 const oldFind=Room.find,oldSave=Room.prototype.save;let writes=0;
 Room.find=()=>({select:async()=>[{code:'EXISTING'}]});Room.prototype.save=async()=>{writes++;};
 try{const wb=xlsx.utils.book_new();xlsx.utils.book_append_sheet(wb,xlsx.utils.json_to_sheet([{'Mã':'NEW','Địa chỉ':'Cầu Giấy','Giá':3000000},{'Mã':'NEW','Địa chỉ':'Đống Đa','Giá':3000000},{'Mã':'EXISTING','Địa chỉ':'Hà Nội','Giá':3000000}]),'Phòng');const res=response();await roomController.importExcelRooms({body:{preview:'true'},files:{file:[{buffer:xlsx.write(wb,{type:'buffer',bookType:'xlsx'})}]}},res);assert.equal(res.statusCode,200);assert.equal(res.data.results.success,1);assert.equal(res.data.results.failed,2);assert.equal(res.data.preview.length,3);assert.equal(writes,0);}finally{Room.find=oldFind;Room.prototype.save=oldSave;}
});
test('customer cannot cancel a paid reservation',async()=>{
 const old=Lead.findOne;Lead.findOne=async()=>({status:'confirmed',paymentStatus:'paid'});
 try{const res=response();await leadController.cancelMyBooking({params:{id:'x'},user:{_id:'u'}},res);assert.equal(res.statusCode,409);}finally{Lead.findOne=old;}
});
test('admin cannot reset completed booking to pending',async()=>{
 const old=Lead.findById;Lead.findById=async()=>({status:'completed',paymentStatus:'paid'});
 try{const res=response();await leadController.updateLeadStatus({params:{id:'x'},body:{status:'pending'},user:{_id:'u'}},res);assert.equal(res.statusCode,409);}finally{Lead.findById=old;}
});
test('admin cannot confirm a reservation before payment reconciliation',async()=>{
 const old=Lead.findById;Lead.findById=async()=>({status:'pending',type:'reservation',paymentStatus:'pending'});
 try{const res=response();await leadController.updateLeadStatus({params:{id:'x'},body:{status:'confirmed'},user:{_id:'u'}},res);assert.equal(res.statusCode,409);}finally{Lead.findById=old;}
});
test('conflicting confirmed viewing returns 409 instead of confirming twice',async()=>{
 const old=Lead.findById,list=Lead.find;Lead.findById=async()=>({_id:'x',roomId:'r',status:'pending',type:'viewing',viewingDate:'2099-01-01',timeSlot:'morning'});Lead.find=()=>({select:async()=>[{timeSlot:'09:30'}]});
 try{const res=response();await leadController.updateLeadStatus({params:{id:'x'},body:{status:'confirmed'},user:{_id:'u'}},res);assert.equal(res.statusCode,409);}finally{Lead.findById=old;Lead.find=list;}
});
test('global statistics return actual database counts',async()=>{
 const a=Lead.countDocuments,b=Room.countDocuments,c=User.countDocuments;Lead.countDocuments=async()=>2;Room.countDocuments=async()=>3;User.countDocuments=async()=>4;
 try{const res=response();await leadController.getGlobalStats({},res);assert.equal(res.data.totalLeads,2);assert.equal(res.data.totalRooms,3);assert.equal(res.data.totalUsers,4);}finally{Lead.countDocuments=a;Room.countDocuments=b;User.countDocuments=c;}
});

const platform=await imported('../src/controllers/platform.controller.js');
const {default:Building}=await imported('../src/modules/Building.js');
const {default:Notification}=await imported('../src/modules/Notification.js');
test('landlord signup creates a pending application without granting roles from the body',async()=>{
 const old=User.findByIdAndUpdate;let update;User.findByIdAndUpdate=async(id,value)=>{update=value;return{roleRequest:value.$set.roleRequest};};
 try{const res=response();await platform.requestLandlord({user:{_id:'u',role:'user'},body:{contact:'Thông tin liên hệ thử nghiệm',role:'admin',policyAccepted:true,policyVersion:'2026-11-29'}},res);assert.equal(res.statusCode,200);assert.equal(update.$set.role,undefined);assert.equal(update.$set.roleRequest.status,'pending');assert.equal(update.$set.roleRequest.role,'landlord');}finally{User.findByIdAndUpdate=old;}
});
test('owner cannot edit another landlords room',async()=>{
 const old=Room.findOne;Room.findOne=async()=>null;
 try{const res=response();await platform.saveListing({params:{id:'507f1f77bcf86cd799439012'},user:{_id:'507f1f77bcf86cd799439011',role:'landlord'},body:{}},res);assert.equal(res.statusCode,404);}finally{Room.findOne=old;}
});
test('landlord edits are forced back to pending and cannot alter finance or ownership',async()=>{
 const a=Room.findOne,b=Building.findOne;const room={_id:'507f1f77bcf86cd799439012',landlordId:'507f1f77bcf86cd799439011',publicationStatus:'approved',images:['https://example.invalid/old.jpg'],cashbackAmount:123,save:async()=>{}};
 Room.findOne=async()=>room;Building.findOne=async()=>({_id:'507f1f77bcf86cd799439013',name:'Test building',city:'Hà Nội',district:'Cầu Giấy',address:'Địa chỉ tòa nhà'});
 try{const res=response();await platform.saveListing({params:{id:room._id},user:{_id:room.landlordId,username:'Test owner',role:'landlord'},body:{buildingId:'507f1f77bcf86cd799439013',city:'Giả',district:'Giả',address:'Giả',description:'Phòng thử nghiệm',price:'3000000',roomNumber:'201',roomType:'studio',status:'available',existingImages:JSON.stringify(room.images),publicationStatus:'approved',landlordId:'other',cashbackAmount:9999999}},res);assert.equal(res.statusCode,200);assert.equal(room.publicationStatus,'pending');assert.equal(room.landlordId,'507f1f77bcf86cd799439011');assert.equal(room.cashbackAmount,123);assert.equal(room.address,'Địa chỉ tòa nhà');assert.equal(room.locationVerified,false);}finally{Room.findOne=a;Building.findOne=b;}
});
test('staff cannot process a lead assigned to another staff member',async()=>{
 const old=Lead.findById;Lead.findById=async()=>({assignedTo:'other'});
 try{const res=response();await platform.updateWorkspaceLead({params:{id:'x'},user:{_id:'me',role:'staff'},body:{status:'confirmed'}},res);assert.equal(res.statusCode,403);}finally{Lead.findById=old;}
});
test('workspace users cannot process reservation payments through viewing endpoint',async()=>{
 const old=Lead.findById;Lead.findById=async()=>({assignedTo:'me',type:'reservation'});
 try{const res=response();await platform.updateWorkspaceLead({params:{id:'x'},user:{_id:'me',role:'staff'},body:{status:'confirmed',paymentStatus:'paid'}},res);assert.equal(res.statusCode,403);}finally{Lead.findById=old;}
});
test('admin cannot promote an account to admin through role-management endpoint',async()=>{
 const res=response();await platform.setUserRole({params:{id:'someone'},user:{_id:'admin',role:'admin'},body:{role:'admin'}},res);assert.equal(res.statusCode,400);
});
test('approval requires the exact reviewed revision and does not approve changed content',async()=>{
 const old=Room.findOneAndUpdate;let filter;Room.findOneAndUpdate=async query=>{filter=query;return null;};
 try{const res=response();await platform.reviewListing({params:{id:'x'},user:{_id:'a',role:'admin'},body:{decision:'approved',note:'',expectedUpdatedAt:'2026-11-27T00:00:00Z'}},res);assert.equal(res.statusCode,409);assert.equal(filter.publicationStatus,'pending');assert.equal(filter.updatedAt.toISOString(),'2026-11-27T00:00:00.000Z');}finally{Room.findOneAndUpdate=old;}
});
test('notification read endpoint always scopes the update to the signed-in user',async()=>{
 const old=Notification.findOneAndUpdate;let filter;Notification.findOneAndUpdate=async query=>{filter=query;return null;};
 try{const res=response();await platform.readNotification({params:{id:'notification'},user:{_id:'owner'}},res);assert.equal(res.statusCode,404);assert.equal(filter.userId,'owner');}finally{Notification.findOneAndUpdate=old;}
});
test('platform route middleware rejects guests and wrong roles before accessing data',async()=>{
 const {default:router}=await imported('../src/routes/platform.routes.js');
 for(const [role,path] of [['','/admin/users'],['user','/admin/users'],['landlord','/admin/review'],['staff','/landlord/buildings']]){
  const result=await new Promise((resolve,reject)=>{const req={method:'GET',url:path,headers:role?{'x-test-role':role}:{}};const res={statusCode:200,status(code){this.statusCode=code;return this;},json(data){resolve({status:this.statusCode,data});return this;},setHeader(){}};router.handle(req,res,e=>e?reject(e):reject(new Error('Route unexpectedly passed all guards')));});
  assert.equal(result.status,role?403:401);
 }
});

test('unapproved room details are unavailable to public visitors',async()=>{const old=Room.findById;Room.findById=async()=>({publicationStatus:'pending',price:3000000});try{const res=response();await roomController.getRoomById({params:{id:'x'}},res);assert.equal(res.statusCode,404);}finally{Room.findById=old;}});
test('public approved room details exclude internal fields',async()=>{const oldUser=User.findById;User.findById=()=>({select:async()=>({publisherProfile:{isPublic:false}})});const old=Room.findById;Room.findById=async()=>({publicationStatus:'approved',price:3000000,code:'secret',landlordId:'private',netProfit:999});try{const res=response();await roomController.getRoomById({params:{id:'x'}},res);assert.equal(res.statusCode,200);assert.equal(res.data.code,undefined);assert.equal(res.data.landlordId,undefined);assert.equal(res.data.netProfit,undefined);}finally{Room.findById=old;User.findById=oldUser;}});
const communityHandler=(path,method)=>communityRouter.stack.find(layer=>layer.route?.path===path&&layer.route.methods[method]).route.stack.at(-1).handle;
test('community rental post cannot link another owners room and seeking post persists server author',async()=>{
 const {CommunityPost:Post}=communityModels;const oldExists=Post.exists,oldCreate=Post.create,oldRoom=Room.findOne;let saved;
 Post.exists=async()=>false;Post.create=async data=>{saved=data;return{_id:'507f1f77bcf86cd799439012'};};Room.findOne=async()=>null;
 try{const req={user:{_id:'507f1f77bcf86cd799439011',role:'user'},body:{kind:'rental',content:'Phòng có cửa sổ và đầy đủ nội thất',roomId:'507f1f77bcf86cd799439012'}};const denied=response();await communityHandler('/posts','post')(req,denied);assert.equal(denied.statusCode,403);assert.equal(saved,undefined);const allowed=response();await communityHandler('/posts','post')({...req,body:{kind:'seeking',content:'Tìm phòng khu vực Cầu Giấy',author:'forged',budget:3000000}},allowed);assert.equal(allowed.statusCode,201);assert.equal(saved.author,req.user._id);assert.equal(saved.kind,'seeking');}finally{Post.exists=oldExists;Post.create=oldCreate;Room.findOne=oldRoom;}
});
test('community cannot remove another members post; moderation uses soft delete',async()=>{
 const {CommunityPost:Post}=communityModels;const oldFind=Post.findOne,oldUpdate=Post.updateOne;let updates=0;Post.findOne=async()=>({_id:'507f1f77bcf86cd799439012',author:'other'});Post.updateOne=async(q,update)=>{assert.equal(update.$set.deleted,true);updates++;};
 try{const req={user:{_id:'507f1f77bcf86cd799439011',role:'user'},params:{id:'507f1f77bcf86cd799439012'}};const denied=response();await communityHandler('/posts/:id','delete')(req,denied);assert.equal(denied.statusCode,403);assert.equal(updates,0);const allowed=response();await communityHandler('/posts/:id','delete')({...req,user:{...req.user,role:'admin'}},allowed);assert.equal(allowed.statusCode,200);assert.equal(updates,1);}finally{Post.findOne=oldFind;Post.updateOne=oldUpdate;}
});
test('community moderation denies non-admin access before querying reports',async()=>{const route=communityRouter.stack.find(layer=>layer.route?.path==='/reports'&&layer.route.methods.get).route;const res=response();let passed=false;await route.stack[1].handle({user:{role:'landlord'}},res,()=>{passed=true;});assert.equal(res.statusCode,403);assert.equal(passed,false);});
test('community report uses authenticated author and validates reason',async()=>{const {CommunityPost:Post,CommunityReport:Report}=communityModels;const oldFind=Post.findOne,oldUpdate=Report.updateOne;let query;Post.findOne=async()=>({_id:'507f1f77bcf86cd799439012',kind:'discussion'});Report.updateOne=async(q)=>{query=q;};try{const req={user:{_id:'507f1f77bcf86cd799439011'},params:{id:'507f1f77bcf86cd799439012'},body:{reason:'Tin có nội dung sai lệch',user:'forged'}};const res=response();await communityHandler('/posts/:id/report','post')(req,res);assert.equal(res.statusCode,200);assert.equal(query.user,req.user._id);query=null;const invalid=response();await communityHandler('/posts/:id/report','post')({...req,body:{reason:'x'}},invalid);assert.equal(invalid.statusCode,400);assert.equal(query,null);}finally{Post.findOne=oldFind;Report.updateOne=oldUpdate;}});
