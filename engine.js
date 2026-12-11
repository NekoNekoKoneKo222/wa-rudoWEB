'use strict';
const makeEngine = function makeEngine(){
const versions=[
["v0.0.1","開発初期版",1,"#ff637e"],["v0.2.0","アルファ版",4,"#ffbe65"],["v0.5.0","ベータ版",10,"#b694ff"],["v1.0.0","正式版",20,"#6fa9ff"],["v2.0.0","大型更新版",30,"#52e5ac"],["v3.0.0","安定版",35,"#aab9d3"]];
const chars=[
["BLASTER","連射ロボ","#ff795e", [2400,3200,3800,4200,4600,4800],[800,1400,1100,1000,850,950], [2,1,1,3,1,1], [0,0,1,0,0,0],560,210,0.65],
["PHANTOM","高速アサシン","#b694ff",[2000,2600,3000,3400,3800,4200],[600,800,1200,1400,1600,1800],[1,1,1,1,1,2],[0,0,0,0,0,0],180,290,0.58],
["TANK","重装甲","#ffbe65",[6500,9200,7500,6900,7500,6400],[1100,1500,1250,1200,1300,1150],[1,1,1,1,1,1],[0,0,0,0,0,0],240,155,0.85],
["SNIPER","長距離狙撃","#67d7ff",[2800,3200,3000,3500,3600,3800],[2400,1500,1200,1750,1600,1950],[1,1,1,1,1,1],[1,0,0,0,0,0],850,185,1.15],
["MEDIC","回復支援","#52e5ac",[2800,3000,3600,5200,4400,4500],[600,700,850,1100,950,1000],[1,1,1,1,1,1],[0,0,0,0,0,0],450,220,0.7],
["ENGINEER","ドローン技師","#f9de72",[3500,4000,4800,4100,3800,4400],[750,1000,1250,850,750,1100],[1,1,2,1,1,1],[0,0,0,0,0,0],510,195,0.75],
["GLITCH","空間異常","#f68bef",[3000,3400,3900,4200,4400,4600],[900,1100,850,1200,1050,1150],[1,1,1,1,1,1],[0,1,0,0,0,0],480,230,0.72],
["VOLT","電撃戦士","#87a7ff",[3000,3200,3500,3900,5000,4500],[800,950,1100,1200,1550,1250],[1,1,1,1,2,1],[0,0,0,0,0,0],390,245,0.67]];
const bugs=[["弾丸複製","高速装填","壁貫通","3連射","耐久強化","安定強化"],["未完成ダッシュ","壁抜けダッシュ","高速ダッシュ","長距離ダッシュ","ダッシュ強化","分身連撃"],["旧装甲","過剰装甲","重装甲","防御","強化装甲","軽量装甲"],["壁貫通狙撃","旧式狙撃","低出力","精密狙撃","安定狙撃","高出力"],["試作回復","低出力回復","回復","回復オーバーフロー","強化回復","安定回復"],["試作連射","強化連射","弾丸複製","安定連射","低出力","高速連射"],["座標復帰","壁貫通","座標復帰","座標復帰","座標復帰","座標復帰"],["試作電撃","電撃","強化電撃","電撃","電撃複製","高速電撃"]];
const W=1600,H=1000,walls=[[280,190,170,78],[690,105,220,85],[1150,190,170,78],[230,470,210,75],[670,385,260,80],[1160,470,210,75],[690,625,220,80],[280,755,170,78],[1150,755,170,78]];
const spawns=[[100,100],[1500,900],[1500,100],[100,900],[800,250],[800,850],[100,500],[1500,500],[520,500],[1080,500]];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function roll(r=Math.random()){let x=r*100;for(let i=0;i<versions.length;i++){x-=versions[i][2];if(x<0)return i}return 5}
function stats(c,v){let a=chars[c];return {hp:a[3][v],damage:a[4][v],shots:a[5][v],pierce:!!a[6][v],range:a[7],speed:a[8],reload:a[9]*(c===0&&v===1?.55:1),bug:bugs[c][v]}}
function blocked(x,y,r=18){return walls.some(([a,b,w,h])=>Math.hypot(x-clamp(x,a,a+w),y-clamp(y,b,b+h))<r)}
function makePlayer(id,name,c,v,bot=false){return {id,name,c,v,bot,x:0,y:0,hp:0,ammo:3,charge:0,kills:0,deaths:0,angle:0,dead:0,cool:0,regen:0,reload:0,shield:0,input:{},history:[],past:[],lastInput:0}}
function spawn(p,i){const [x,y]=spawns[i%spawns.length];Object.assign(p,{x,y,hp:stats(p.c,p.v).hp,ammo:3,dead:0,cool:0,regen:0,reload:0,shield:1.5,history:[],past:[],input:{}})}
function create(players){const g={players,bullets:[],time:300,ended:false,events:[],next:0};players.forEach(spawn);return g}
function move(p,dx,dy,clip=false){let nx=clamp(p.x+dx,20,W-20),ny=clamp(p.y+dy,20,H-20);if(clip||!blocked(nx,p.y))p.x=nx;if(clip||!blocked(p.x,ny))p.y=ny}
function fire(g,p,a,superShot=false){let s=stats(p.c,p.v),n=superShot?Math.max(s.shots,5):s.shots;for(let j=0;j<n;j++){let ang=a+(j-(n-1)/2)*(superShot?.15:.09);g.bullets.push({id:++g.next,owner:p.id,x:p.x+Math.cos(ang)*23,y:p.y+Math.sin(ang)*23,vx:Math.cos(ang)*760,vy:Math.sin(ang)*760,life:s.range/760,damage:Math.round(s.damage*(superShot?.65:1)*(p.c===0&&p.v===3?.58:1)),pierce:s.pierce,c:p.c})}}
function hit(g,p,b){if(p.shield>0)return;let owner=g.players.find(x=>x.id===b.owner);p.hp-=b.damage;p.regen=3;if(owner)owner.charge=Math.min(100,owner.charge+24);if(p.hp<=0){p.hp=0;p.dead=3;p.deaths++;if(owner)owner.kills++;g.events.push({text:(owner?.name||"?")+" → "+p.name,t:g.time});g.events=g.events.slice(-6)}}
function ai(g,p){let target=g.players.filter(q=>q!==p&&!q.dead).sort((a,b)=>dist(p,a)-dist(p,b))[0];if(!target)return {};let a=Math.atan2(target.y-p.y,target.x-p.x),d=dist(p,target),s=stats(p.c,p.v),m=d>s.range*.7?1:d<s.range*.35?-1:0;let side=Math.sin(g.time*2+p.x*.003)*.65;let dx=Math.cos(a)*m-Math.sin(a)*side,dy=Math.sin(a)*m+Math.cos(a)*side;if(blocked(p.x+dx*40,p.y+dy*40)){dx=-Math.sin(a);dy=Math.cos(a);if(blocked(p.x+dx*40,p.y+dy*40)){dx=-dx;dy=-dy}}return {x:dx,y:dy,angle:a,attack:d<s.range*.95&&Math.random()<.24,super:p.charge>=100&&d<s.range}}
function tick(g,dt){if(g.ended)return;g.time=Math.max(0,g.time-dt);if(g.time===0){g.ended=true;return}for(let i=0;i<g.players.length;i++){let p=g.players[i],s=stats(p.c,p.v);if(p.dead>0){p.dead-=dt;if(p.dead<=0)spawn(p,i);continue}p.shield=Math.max(0,p.shield-dt);p.cool=Math.max(0,p.cool-dt);p.regen=Math.max(0,p.regen-dt);if(p.regen===0)p.hp=Math.min(s.hp,p.hp+s.hp*.10*dt);if(p.ammo<3){p.reload+=dt;if(p.reload>=s.reload){p.ammo++;p.reload=0}}let inp=p.bot?ai(g,p):p.input;let dx=clamp(Number(inp.x)||0,-1,1),dy=clamp(Number(inp.y)||0,-1,1),l=Math.max(1,Math.hypot(dx,dy));move(p,dx/l*s.speed*dt,dy/l*s.speed*dt);if(Number.isFinite(inp.angle))p.angle=inp.angle;p.history.push([p.x,p.y]);if(p.history.length>90)p.past=p.history.shift();if(inp.attack&&p.cool===0&&p.ammo>0){p.ammo--;p.cool=.26;fire(g,p,p.angle)}if(inp.super&&p.charge>=100){p.charge=0;if(p.c===1){if(p.v>0){let ox=p.x,oy=p.y;for(let j=0;j<(p.v>=4?16:p.v>=3?12:9);j++)move(p,Math.cos(p.angle)*20,Math.sin(p.angle)*20,p.v===1);if(blocked(p.x,p.y)){p.x=ox;p.y=oy}}fire(g,p,p.angle,true)}else if(p.c===4){p.hp=Math.min(s.hp*(p.v===3?1.35:1),p.hp+s.hp*(p.v===3?.9:.65));p.regen=4}else if(p.c===2){p.shield=p.v===1?4:2.4;fire(g,p,p.angle,true)}else if(p.c===6&&p.past.length){[p.x,p.y]=p.past;p.hp=Math.min(s.hp,p.hp+s.hp*.25)}else fire(g,p,p.angle,true)}}
for(const b of g.bullets){if(b.life<=0)continue;b.life-=dt;b.x+=b.vx*dt;b.y+=b.vy*dt;if(b.x<0||b.x>W||b.y<0||b.y>H||(!b.pierce&&blocked(b.x,b.y,3))){b.life=0;continue}for(const p of g.players){if(p.id===b.owner||p.dead||p.hp<=0)continue;if(Math.hypot(p.x-b.x,p.y-b.y)<25){hit(g,p,b);b.life=0;break}}}g.bullets=g.bullets.filter(b=>b.life>0)}
return {versions,chars,bugs,W,H,walls,roll,stats,makePlayer,create,tick};
};
if(typeof module!=='undefined')module.exports=makeEngine();
