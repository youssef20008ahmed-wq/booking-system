const http = require('http');
const fs = require('fs');
const path = require('path');
const {DatabaseSync} = require('node:sqlite');

const db = new DatabaseSync(path.join(__dirname, 'bookings.db'));
db.exec(`CREATE TABLE IF NOT EXISTS bookings(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT, service TEXT, price INTEGER, date TEXT, time TEXT,
  name TEXT, phone TEXT, status TEXT DEFAULT 'confirmed',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP)`);
db.exec(`CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT)`);

const SERVICES = [
  {id:'haircut', ar:'حلاقة', en:'Haircut', price:80, mins:45},
  {id:'beard', ar:'تهذيب ذقن', en:'Beard Trim', price:50, mins:30},
  {id:'combo', ar:'حلاقة + ذقن', en:'Haircut + Beard', price:120, mins:60},
  {id:'kids', ar:'حلاقة أطفال', en:'Kids Cut', price:60, mins:30},
];

function json(res, code, obj){res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(obj));}
function body(req){return new Promise(r=>{let d='';req.on('data',c=>d+=c);req.on('end',()=>{try{r(JSON.parse(d||'{}'))}catch{r({})}})});}
function pinOk(req){
  const row = db.prepare("SELECT value FROM settings WHERE key='pin'").get();
  if(!row) return false;
  return req.headers['x-pin'] === row.value;
}

const server = http.createServer(async (req,res)=>{
  const url = new URL(req.url, 'http://x');
  if(url.pathname === '/api/services') return json(res,200,SERVICES);
  if(url.pathname === '/api/slots'){
    const date = url.searchParams.get('date');
    const taken = db.prepare("SELECT time FROM bookings WHERE date=? AND status='confirmed'").all(date).map(r=>r.time);
    const slots=[];
    for(let h=11;h<26;h++) for(const m of [0,30]){
      const t=`${String(h%24).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
      slots.push({time:t, taken:taken.includes(t)});
    }
    return json(res,200,slots);
  }
  if(url.pathname === '/api/book' && req.method==='POST'){
    const b = await body(req);
    const svc = SERVICES.find(s=>s.id===b.service);
    if(!svc || !b.date || !b.time || !b.name || !b.phone) return json(res,400,{error:'missing fields'});
    const clash = db.prepare("SELECT id FROM bookings WHERE date=? AND time=? AND status='confirmed'").get(b.date,b.time);
    if(clash) return json(res,409,{error:'slot taken'});
    const info = db.prepare("INSERT INTO bookings(service,price,date,time,name,phone) VALUES(?,?,?,?,?,?)")
      .run(svc.ar, svc.price, b.date, b.time, b.name, b.phone);
    const ref = 'BK-' + String(info.lastInsertRowid).padStart(4,'0');
    db.prepare("UPDATE bookings SET ref=? WHERE id=?").run(ref, info.lastInsertRowid);
    return json(res,200,{ref, service:svc.ar, price:svc.price, date:b.date, time:b.time});
  }
  if(url.pathname === '/api/pin' && req.method==='POST'){
    const b = await body(req);
    const row = db.prepare("SELECT value FROM settings WHERE key='pin'").get();
    if(row && b.current !== row.value) return json(res,403,{error:'wrong current pin'});
    if(!b.pin || b.pin.length < 4) return json(res,400,{error:'pin too short'});
    db.prepare("INSERT OR REPLACE INTO settings(key,value) VALUES('pin',?)").run(b.pin);
    return json(res,200,{ok:true});
  }
  if(url.pathname === '/api/pin-status'){
    const row = db.prepare("SELECT value FROM settings WHERE key='pin'").get();
    return json(res,200,{set: !!row});
  }
  if(url.pathname === '/api/bookings'){
    if(!pinOk(req)) return json(res,403,{error:'pin required'});
    const rows = db.prepare("SELECT * FROM bookings ORDER BY date, time").all();
    return json(res,200,rows);
  }
  if(url.pathname === '/api/booking-status' && req.method==='POST'){
    if(!pinOk(req)) return json(res,403,{error:'pin required'});
    const b = await body(req);
    db.prepare("UPDATE bookings SET status=? WHERE id=?").run(b.status, b.id);
    return json(res,200,{ok:true});
  }
  const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  const fp = path.join(__dirname,'public',file);
  if(fs.existsSync(fp) && fs.statSync(fp).isFile()){
    const types={'.html':'text/html','.css':'text/css','.js':'text/javascript'};
    res.writeHead(200,{'Content-Type':types[path.extname(fp)]||'text/plain'});
    return res.end(fs.readFileSync(fp));
  }
  res.writeHead(404); res.end('not found');
});
const PORT = process.env.PORT || 3000;
server.listen(PORT, ()=>console.log('listening', PORT));
