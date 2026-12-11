'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{WebSocketServer,WebSocket}=require('ws'),E=require('./engine');
const files={'/':'index.html','/index.html':'index.html','/style.css':'style.css','/app.js':'app.js','/engine.js':'engine.js','/three.module.js':'node_modules/three/build/three.module.js'};
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost').pathname;if(u==='/health'){res.writeHead(200,{'Content-Type':'text/plain'});return res.end('ok')}const f=files[u];if(!f){res.writeHead(404);return res.end('Not found')}res.writeHead(200,{'Content-Type':f.endsWith('.js')?'text/javascript; charset=utf-8':f.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-cache'});res.end(fs.readFileSync(path.join(__dirname,f)))});
const wss=new WebSocketServer({server,maxPayload:2048}),rooms=new Map(),profiles=new Map();
const send=(ws,o)=>{if(ws.readyState===WebSocket.OPEN&&ws.bufferedAmount<262144)ws.send(JSON.stringify(o))};
const token=()=>crypto.randomBytes(24).toString('hex');
const secret=process.env.SESSION_SECRET||crypto.randomBytes(32).toString('hex');
function sign(p){let data=Buffer.from(JSON.stringify(p)).toString('base64url');return data+'.'+crypto.createHmac('sha256',secret).update(data).digest('base64url')}
function read(t){if(typeof t!=='string'||t.length>1000)return null;try{let [data,sig]=t.split('.'),expected=crypto.createHmac('sha256',secret).update(data).digest('base64url');if(!sig||sig.length!==expected.length||!crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(expected)))return null;let p=JSON.parse(Buffer.from(data,'base64url'));return p&&Array.isArray(p.owned)&&p.owned.length&&Number.isInteger(p.coins)?p:null}catch{return null}}
function save(s){send(s,{type:'profile',profile:s.profile,token:sign(s.profile)})}
function roster(r){for(const s of r.members)send(s,{type:'room',code:r.code,host:r.host.id,players:r.members.map(p=>({id:p.id,name:p.name,c:p.c,v:p.v})),running:!!r.game})}
function leave(s){const r=s.room;if(!r)return;s.room=null;r.members=r.members.filter(x=>x!==s);if(r.game){const p=r.game.players.find(p=>p.id===s.id);if(p){p.bot=true;p.name='CPU '+p.name}}if(!r.members.length)rooms.delete(r.code);else{if(r.host===s)r.host=r.members[0];roster(r)}}
function start(r,fill){const players=r.members.map(s=>E.makePlayer(s.id,s.name,s.c,s.v));let target=fill?8:players.length;while(players.length<target){let i=players.length;players.push(E.makePlayer('bot'+i,'CPU '+(i+1),Math.floor(Math.random()*8),E.roll(),true))}r.game=E.create(players);r.paid=false;roster(r);for(const s of r.members)send(s,{type:'start',id:s.id})}
function room(s){let code;do{code=crypto.randomBytes(3).toString('hex').toUpperCase()}while(rooms.has(code));let r={code,host:s,members:[s],game:null};s.room=r;rooms.set(code,r);return r}
const valid=(x,n)=>Number.isInteger(x)&&x>=0&&x<n;
wss.on('connection',s=>{s.id=token();s.name='PLAYER';s.c=0;s.v=0;s.last=0;s.rate=0;s.window=Date.now();s.alive=true;send(s,{type:'hello',id:s.id});s.on('pong',()=>s.alive=true);s.on('error',()=>{});s.on('close',()=>{leave(s);if(s.profile&&profiles.get(s.profile.id)===s)profiles.delete(s.profile.id)});s.on('message',raw=>{let m;try{m=JSON.parse(raw)}catch{return}if(!m||typeof m!=='object')return;let now=Date.now();if(now-s.window>1000){s.window=now;s.rate=0}if(++s.rate>80)return;
if(m.type==='init'){if(s.profile)return;let p=read(m.token);if(!p)p={id:token(),owned:[E.roll()],coins:0,wins:0,matches:0};if(profiles.has(p.id)){const old=profiles.get(p.id);p=old.profile;if(old!==s)old.close(4001,'new connection')}s.profile=p;profiles.set(p.id,s);s.v=p.owned[0];save(s);return}
if(!s.profile)return;
if(m.type==='leave'){leave(s);return}
if(m.type==='input'){if(!s.room?.game||s.room.game.ended)return;let p=s.room.game.players.find(p=>p.id===s.id);if(p&&!p.bot){p.input={x:Number.isFinite(m.x)?m.x:0,y:Number.isFinite(m.y)?m.y:0,angle:Number.isFinite(m.angle)?m.angle:0,attack:m.attack===true,super:m.super===true};p.lastInput=now}return}
if(s.room?.game&&!s.room.game.ended)return;
if(m.type==='select'){if(valid(m.c,8))s.c=m.c;if(valid(m.v,6)&&s.profile.owned.includes(m.v))s.v=m.v;if(typeof m.name==='string')s.name=m.name.trim().slice(0,16)||'PLAYER';if(s.room)roster(s.room);return}
if(m.type==='roll'){if(s.profile.coins<100||s.profile.owned.length===6)return send(s,{type:'error',message:'100コイン必要、または全バージョン所持済み'});s.profile.coins-=100;let v=E.roll();if(!s.profile.owned.includes(v))s.profile.owned.push(v);else s.profile.coins+=25;save(s);send(s,{type:'rolled',v});return}
if(m.type==='create'||m.type==='solo'){leave(s);let r=room(s);roster(r);if(m.type==='solo')start(r,true);return}
if(m.type==='join'){let r=rooms.get(String(m.code||'').toUpperCase());if(!r||r.game||r.members.length>=10)return send(s,{type:'error',message:'ルームがないか満員・試合中です'});if(s.room===r)return;leave(s);s.room=r;r.members.push(s);roster(r);return}
if(m.type==='start'&&s.room?.host===s&&!s.room.game){if(s.room.members.length<2)return send(s,{type:'error',message:'オンライン対戦は2人以上必要です'});start(s.room,m.fill===true)}
})});
setInterval(()=>{for(const s of wss.clients){if(!s.alive){s.terminate();continue}s.alive=false;s.ping()}},30000).unref();
let frames=0;setInterval(()=>{frames++;for(const r of rooms.values()){let g=r.game;if(!g)continue;for(const p of g.players)if(!p.bot&&Date.now()-p.lastInput>400)p.input={};if(!g.ended)E.tick(g,1/30);if(g.ended&&!r.paid){r.paid=true;const sorted=[...g.players].sort((a,b)=>b.kills-a.kills||a.deaths-b.deaths);for(const s of r.members){let p=g.players.find(p=>p.id===s.id);if(!p)continue;let won=sorted[0]===p;s.profile.coins+=30+p.kills*5+(won?35:0);s.profile.matches++;if(won)s.profile.wins++;save(s)}}
if(frames%2===0&&(!g.ended||!r.sentEnd)){let state={type:'state',time:g.time,ended:g.ended,players:g.players.map(({id,name,c,v,x,y,hp,ammo,charge,kills,deaths,angle,dead,shield})=>({id,name,c,v,x,y,hp,ammo,charge,kills,deaths,angle,dead,shield})),bullets:g.bullets,events:g.events};for(const s of r.members)send(s,state);if(g.ended)r.sentEnd=true}}},1000/30);
server.listen(Number(process.env.PORT)||3035,'0.0.0.0',()=>console.log('VERSION WAR ready'));
