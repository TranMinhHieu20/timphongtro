export function profileFields(body){
 const fail=message=>{const error=new Error(message);error.status=400;throw error;};
 const text=(key,max)=>{const value=body[key]??'';if(typeof value!=='string'||value.length>max)fail('Thông tin liên hệ không hợp lệ.');return value.trim();};
 const displayName=text('displayName',100),phone=text('phone',20),zalo=text('zalo',20),facebook=text('facebook',300),bio=text('bio',500);
 for(const number of [phone,zalo])if(number&&!/^(?:0\d{9}|\+84\d{9})$/.test(number))fail('Số điện thoại / Zalo cần có 10 số hoặc định dạng +84.');
 if(facebook){let url;try{url=new URL(facebook);}catch{fail('Facebook cần là đường dẫn đầy đủ https://facebook.com/…');}if(url.protocol!=='https:'||!['facebook.com','www.facebook.com','m.facebook.com','fb.com','www.fb.com'].includes(url.hostname)||url.username||url.password)fail('Chỉ nhận đường dẫn Facebook HTTPS hợp lệ.');}
 return {displayName,phone,zalo,facebook,bio,isPublic:body.isPublic===true||body.isPublic==='true'};
}
export function publicProfile(profile){if(!profile?.isPublic)return null;return {displayName:profile.displayName||'',phone:profile.phone||'',zalo:profile.zalo||'',facebook:profile.facebook||'',bio:profile.bio||'',qrImage:profile.qrImage||''};}
