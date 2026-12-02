const fail = message => { const e=new Error(message); e.status=400; throw e; };
export function roomDetails(input) {
  const out={};
  if (input.area !== undefined) {
    if(input.area === '' || input.area === null) out.area=null;
    else if(!Number.isFinite(Number(input.area)) || Number(input.area)<=0 || Number(input.area)>10000) fail('Diện tích không hợp lệ');
    else out.area=Number(input.area);
  }
  if(input.amenities!==undefined) out.amenities=(Array.isArray(input.amenities)?input.amenities:String(input.amenities).split(',')).map(s=>String(s).trim()).filter(Boolean).slice(0,30);
  if(input.rules!==undefined) out.rules=String(input.rules).trim().slice(0,2000);
  if(input.fees!==undefined) {
    let fees=input.fees;
    if(typeof fees==='string') {try {fees=JSON.parse(fees);}catch {fail('Bảng phí không hợp lệ');}}
    if(!fees || typeof fees!=='object' || Array.isArray(fees)) fail('Bảng phí không hợp lệ');
    out.fees={};
    for(const key of ['electricityRate','waterRate','services','parking','depositMonths']) {
      const value=fees[key];
      if(value===undefined) continue;
      if(value===''||value===null) {out.fees[key]=null; continue;}
      if(typeof value==='boolean'||!Number.isFinite(Number(value))||Number(value)<0||Number(value)>(key==='depositMonths'?24:100000000)) fail('Đơn giá hoặc tiền cọc không hợp lệ');
      out.fees[key]=Number(value);
    }
  }
  // Explicit verification is required: imported legacy coordinates are not trusted.
  if(input.locationVerified!==undefined) {
    if(typeof input.locationVerified!=='boolean') fail('Trạng thái xác minh vị trí không hợp lệ');
    out.locationVerified=input.locationVerified;
    if(out.locationVerified) {
      const c=input.location?.coordinates;
      if(!Array.isArray(c)||c.length!==2||!c.every(Number.isFinite)||Math.abs(c[0])>180||Math.abs(c[1])>90) fail('Cần tọa độ hợp lệ trước khi xác nhận vị trí');
      out.location={type:'Point',coordinates:c};
    }
  }
  return out;
}
