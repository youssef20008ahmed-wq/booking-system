let bookings=[];let pin=null;let seq=0;
const SERVICES=[
 {id:'haircut',ar:'حلاقة',en:'Haircut',price:80,mins:45},
 {id:'beard',ar:'تهذيب ذقن',en:'Beard Trim',price:50,mins:30},
 {id:'combo',ar:'حلاقة + ذقن',en:'Haircut + Beard',price:120,mins:60},
 {id:'kids',ar:'حلاقة أطفال',en:'Kids Cut',price:60,mins:30}];
module.exports=(req,res)=>{
 const url=new URL(req.url,'http://x');const p=url.pathname;
 const send=(c,o)=>{res.statusCode=c;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(o));};
 let raw='';req.on('data',c=>raw+=c);req.on('end',()=>{
  let b={};try{b=JSON.parse(raw||'{}')}catch{}
  if(p.endsWith('/services'))return send(200,SERVICES);
  if(p.endsWith('/slots')){const date=url.searchParams.get('date');
    const taken=bookings.filter(x=>x.date==date&&x.status=='confirmed').map(x=>x.time);
    const slots=[];for(let h=11;h<26;h++)for(const m of[0,30]){const t=`${String(h%24).padStart(2,'0')}:${String(m).padStart(2,'0')}`;slots.push({time:t,taken:taken.includes(t)});}
    return send(200,slots);}
  if(p.endsWith('/book')){const svc=SERVICES.find(s=>s.id==b.service);
    if(!svc||!b.date||!b.time||!b.name||!b.phone)return send(400,{error:'missing'});
    if(bookings.some(x=>x.date==b.date&&x.time==b.time&&x.status=='confirmed'))return send(409,{error:'slot taken'});
    seq++;const bk={id:seq,ref:'BK-'+String(seq).padStart(4,'0'),service:svc.ar,price:svc.price,date:b.date,time:b.time,name:b.name,phone:b.phone,status:'confirmed'};
    bookings.push(bk);return send(200,bk);}
  if(p.endsWith('/pin-status'))return send(200,{set:!!pin});
  if(p.endsWith('/pin')){if(pin&&b.current!==pin)return send(403,{error:'wrong'});
    if(!b.pin||b.pin.length<4)return send(400,{error:'short'});pin=b.pin;return send(200,{ok:true});}
  if(p.endsWith('/bookings')){if(!pin||req.headers['x-pin']!==pin)return send(403,{error:'pin'});
    return send(200,bookings);}
  if(p.endsWith('/booking-status')){if(!pin||req.headers['x-pin']!==pin)return send(403,{error:'pin'});
    const bk=bookings.find(x=>x.id==b.id);if(bk)bk.status=b.status;return send(200,{ok:true});}
  return send(404,{error:'not found'});
 });
};
