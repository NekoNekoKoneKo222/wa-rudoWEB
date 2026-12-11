const assert=require('node:assert/strict'),E=require('./engine');
assert.equal(E.roll(0),0);assert.equal(E.roll(.999),5);
for(let c=0;c<8;c++)for(let v=0;v<6;v++)assert.ok(E.stats(c,v).hp>0);
const p=E.makePlayer('a','A',6,0),q=E.makePlayer('b','B',0,5,true);q.easy=true;
let g=E.create([p,q]);p.past=[80,80];p.charge=100;p.input={super:true,seq:3};E.tick(g,1/30);assert.ok(p.lag>0);assert.equal(p.ack,3);p.input={};for(let i=0;i<6;i++)E.tick(g,1/30);assert.equal(p.lag,0);assert.equal(p.x,80);
let a={x:100,y:100};E.move(a,20,0);assert.equal(a.x,120);
g=E.create([E.makePlayer('a','A',0,0,true),E.makePlayer('b','B',1,5,true)]);for(let i=0;i<9001;i++)E.tick(g,1/30);assert.ok(g.ended);assert.ok(g.players.every(p=>Number.isFinite(p.x+p.y+p.hp)));console.log('engine tests passed');
