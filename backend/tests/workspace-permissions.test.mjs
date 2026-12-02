import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const source=(await readFile(new URL('../src/controllers/platform.controller.js',import.meta.url),'utf8')).replace(/^import .*;\r?\n/gm,'').replaceAll('export const ','const ');
function setup({target={_id:'other',role:'user',workRoles:[]},rooms=false,leads=false}={}){
 let writes=0,query;
 const context={console,Date,Set,Error,mongoose:{isValidObjectId:()=>true},owns:(a,b)=>String(a)===String(b),notify:async()=>{},User:{findById:async()=>target,findOneAndUpdate:(q,u)=>{writes++;return{select:async()=>({...target,...u.$set})};},findByIdAndUpdate:async()=>{writes++;return{roleRequest:{status:'pending'}};}},Room:{exists:async()=>rooms,find:()=>({select:async()=>[{_id:'owned'}]})},Lead:{exists:async()=>leads,find:q=>{query=q;return{select:()=>({populate:()=>({sort:()=>({limit:async()=>[]})})})};}},Notification:{}};
 vm.createContext(context);vm.runInContext(source+'\nthis.handlers={setUserRole,requestLandlord,workspaceLeads};',context);
 const res={code:200,status(n){this.code=n;return this;},json(data){this.data=data;}};
 return{handlers:context.handlers,res,writes:()=>writes,query:()=>query};
}
test('combined rental and support permissions are saved together; admin cannot be granted',async()=>{const x=setup();await x.handlers.setUserRole({user:{_id:'admin'},params:{id:'other'},body:{workRoles:['landlord','staff']}},x.res);assert.equal(x.res.code,200);assert.deepEqual(Array.from(x.res.data.user.workRoles),['landlord','staff']);const y=setup();await y.handlers.setUserRole({user:{_id:'admin'},params:{id:'other'},body:{workRoles:['admin']}},y.res);assert.equal(y.res.code,400);assert.equal(y.writes(),0);});
test('cannot revoke rental or support access with outstanding responsibilities',async()=>{for(const [role,extra] of [['landlord',{rooms:true}],['staff',{leads:true}]]){const x=setup({target:{_id:'other',role,workRoles:[role]},...extra});await x.handlers.setUserRole({user:{_id:'admin'},params:{id:'other'},body:{workRoles:[]}},x.res);assert.equal(x.res.code,409);assert.equal(x.writes(),0);}});
test('combined worker sees only own-room or assigned leads',async()=>{const x=setup();await x.handlers.workspaceLeads({user:{_id:'worker',role:'landlord',workRoles:['staff']}},x.res);assert.equal(x.query().$or.length,2);assert.equal(x.query().$or[1].assignedTo,'worker');assert.deepEqual(Array.from(x.query().$or[0].roomId.$in),['owned']);});
test('landlord application requires current policy consent and never grants permissions',async()=>{const x=setup();const req={user:{_id:'other',role:'user'},body:{contact:'Valid test contact'}};await x.handlers.requestLandlord(req,x.res);assert.equal(x.res.code,400);assert.equal(x.writes(),0);const y=setup();await y.handlers.requestLandlord({...req,body:{...req.body,policyAccepted:true,policyVersion:'2026-11-29'}},y.res);assert.equal(y.res.code,200);assert.equal(y.res.data.request.status,'pending');});
