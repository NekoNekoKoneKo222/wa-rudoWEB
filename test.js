const assert=require('node:assert/strict'),E=require('./engine');
assert.deepEqual(E.unlocks,{gadget:5,passive:6,star:7,passive2:8,gear:10});assert.equal(E.upgradeCost(10),null);
for(let c=0;c<8;c++)for(let v=0;v<6;v++){
 let ab=E.ability(c,v);assert.ok(ab.starDescription&&ab.passive2Description);
 let p=E.makePlayer('a','A',c,v);p.level=4;let g=E.create([p]);assert.equal(p.gadgetLeft,0);assert.equal(E.useGadget(g,p),false);
 p.level=5;g=E.create([p]);p.history=Array.from({length:90},()=>[100,100]);assert.equal(p.gadgetLeft,3);assert.ok(E.useGadget(g,p));assert.equal(p.gadgetLeft,2);assert.equal(E.useGadget(g,p),false);
 let a=E.stats(c,v,5),b=E.stats(c,v,6),d=E.stats(c,v,7),h=E.stats(c,v,8);assert.ok(b.hp>a.hp&&h.hp>d.hp);
 assert.ok(['reload','speed','reduction','range','heal','damage'].some(k=>k==='damage'?c===7&&b[k]/a[k]>1.03:b[k]!==a[k]));
 assert.ok(['chargeGain','regenDelay','hp','damage','reduction','range','reload','speed'].some(k=>['hp','damage'].includes(k)?((c===2&&k==='hp'||c===3&&k==='damage')&&h[k]/d[k]>1.04):h[k]!==d[k]));
 p.level=6;assert.equal(E.applyStar(p),false);p.level=7;assert.equal(E.applyStar(p),true);
 p=E.makePlayer('a','A',c,v);p.level=7;g=E.create([p]);p.ammo=0;p.hp=1000;p.charge=100;p.past=[100,100];p.input={super:true};E.tick(g,1/30);assert.ok(p.charge<100);
 if(c===0)assert.equal(p.ammo,ab.starValue);if(c===1)assert.ok(p.shield>=ab.starValue);if(c===4)assert.equal(p.charge,ab.starValue);if(c===5)assert.equal(g.bullets.length,5+ab.starValue);if(c===7)assert.equal(p.boost,ab.starValue);
}
let p=E.makePlayer('a','A',6,0),q=E.makePlayer('b','B',0,5,true),g=E.create([p,q]);p.past=[80,80];p.charge=100;p.input={super:true};E.tick(g,1/30);assert.ok(p.lag>0);p.input={};for(let i=0;i<6;i++)E.tick(g,1/30);assert.equal(p.x,80);
g=E.create([E.makePlayer('a','A',0,0,true),E.makePlayer('b','B',1,5,true)]);for(let i=0;i<9001;i++)E.tick(g,1/30);assert.ok(g.ended);console.log('engine tests passed');
for(let c=0;c<8;c++)for(let v=0;v<6;v++){let p=E.makePlayer('a','A',c,v);p.level=10;let g=E.create([p]);let plan=E.attackPlan(p,0,false,0,220);assert.ok(plan.type&&Number.isFinite(plan.range));p.input={attack:true,angle:0,distance:220};E.tick(g,1/30);assert.equal(p.ammo,2)}
assert.ok(E.rayDistance(100,220,0,600,5,false)<180);assert.equal(E.rayDistance(100,220,0,600,5,true),600);
function fight(c,v,positions){let p=E.makePlayer('a','A',c,v),qs=positions.map(([x,y],i)=>E.makePlayer('q'+i,'Q',2,5));let g=E.create([p,...qs]);p.x=100;p.y=100;p.shield=0;qs.forEach((q,i)=>{[q.x,q.y]=positions[i];q.shield=0});p.input={attack:true,angle:0,distance:220};E.tick(g,1/30);p.input={};for(let i=0;i<35;i++)E.tick(g,1/30);return qs.map(q=>E.stats(q.c,q.v).hp-q.hp)}
assert.ok(fight(1,0,[[200,100],[200,130]]) .every(d=>d>0));
assert.ok(fight(5,0,[[320,100],[320,145]]) .every(d=>d>0));
assert.ok(fight(6,0,[[210,100],[300,100]]) .every(d=>d>0));
assert.ok(fight(7,0,[[200,100],[200,190]]) .every(d=>d>0));
console.log('attack trajectory tests passed');