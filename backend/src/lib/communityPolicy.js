export const POST_KINDS=['rental','seeking','roommate','discussion'];
export const literalSearch=value=>[...value].map(c=>'\\^$.*+?()[]{}|'.includes(c)?'\\'+c:c).join('');
export function postFields(body){
 const fail=message=>{const e=new Error(message);e.status=400;throw e;};
 const content=typeof body.content==='string'?body.content.trim():'';
 if(content.length<10||content.length>3000)fail('Nội dung cần từ 10 đến 3.000 ký tự.');
 if(!POST_KINDS.includes(body.kind))fail('Chọn đúng loại bài đăng.');
 const city=typeof body.city==='string'?body.city.trim():'';if(city.length>100)fail('Khu vực tối đa 100 ký tự.');
 const budget=body.budget===''||body.budget==null?null:Number(body.budget);
 if(budget!==null&&(typeof body.budget==='boolean'||!Number.isFinite(budget)||budget<0||budget>1000000000))fail('Ngân sách chưa hợp lệ.');
 return{content,kind:body.kind,city,budget};
}
export function authorView(user){return user?{_id:String(user._id),name:user.publisherProfile?.isPublic&&user.publisherProfile.displayName?user.publisherProfile.displayName:user.username||'Thành viên'}:{_id:null,name:'Thành viên'};}
