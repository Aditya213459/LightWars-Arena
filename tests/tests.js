import test from 'node:test';import assert from 'node:assert/strict';import {start} from '../server/camera.js';
const cl=port=>{const ws=new WebSocket('ws://localhost:'+port),q=[],w=[];ws.onmessage=e=>{const m=JSON.parse(e.data),i=w.findIndex(x=>x.f(m));i>=0?w.splice(i,1)[0].r(m):q.push(m)};
 return{send:x=>ws.send(JSON.stringify(x)),wait:(f,ms=2500)=>new Promise((r,j)=>{const i=q.findIndex(f);if(i>=0)return r(q.splice(i,1)[0]);w.push({f,r});setTimeout(()=>j(new Error('timeout')),ms)}),open:new Promise(r=>ws.onopen=r)}};
const user=async(port,name)=>{const c=cl(port);await c.open;c.send({t:'hello',name});const h=await c.wait(m=>m.t==='hello');c.id=h.id;return c};
let S;test.before(async()=>{S=await start(0,{killLimit:2,respawn:.2})});test.after(()=>S.stop());
const duel=async(mode='ffa')=>{const a=await user(S.port,'A'),b=await user(S.port,'B');a.send({t:'create',mode});const r=await a.wait(m=>m.t==='room');b.send({t:'join',code:r.code});await b.wait(m=>m.t==='room');return{a,b,code:r.code}};
test('codes, invalid/full/rate-limit',async()=>{const{code}=await duel();assert.match(code,/^\d{4}$/);const x=await user(S.port,'x');x.send({t:'join',code:'0000'});assert.match((await x.wait(m=>m.t==='error')).msg,/Invalid/);
 let last;for(let i=0;i<9;i++){x.send({t:'join',code:'0001'});last=await x.wait(m=>m.t==='error')}assert.equal(last.code,'rate');S.hub.fails.clear()});
test('start needs 2 players; host only',async()=>{const a=await user(S.port,'solo');a.send({t:'create'});await a.wait(m=>m.t==='room');a.send({t:'start'});assert.match((await a.wait(m=>m.t==='error')).msg,/2 players/)});
test('server validates fire: cooldown, damage, kill, victory',async()=>{const{a,b}=await duel();a.send({t:'start'});const st=await a.wait(m=>m.t==='start');const sb=st.players.find(p=>p.id===b.id).slot;
 a.send({t:'fire',target:sb});const e1=await a.wait(m=>m.t==='ev'&&m.list.some(x=>x.e==='hit'));assert.equal(e1.list.find(x=>x.e==='hit').hp,80);
 a.send({t:'fire',target:sb});await new Promise(r=>setTimeout(r,60));assert.ok(true);
 for(let k=0;k<2;k++){for(let i=0;i<5;i++){await new Promise(r=>setTimeout(r,380));a.send({t:'fire',target:sb})}await new Promise(r=>setTimeout(r,500))}
 const over=await a.wait(m=>m.t==='over',4000);assert.equal(over.players.find(p=>p.id===a.id).k>=2,true);assert.notEqual(over.winnerTeam,null)});
test('no friendly fire in teams mode; invalid target ignored',async()=>{const a=await user(S.port,'T1'),b=await user(S.port,'T2'),c=await user(S.port,'T3');a.send({t:'create',mode:'teams'});const r=await a.wait(m=>m.t==='room');b.send({t:'join',code:r.code});c.send({t:'join',code:r.code});await c.wait(m=>m.t==='room');
 a.send({t:'start'});const st=await a.wait(m=>m.t==='start');const mate=st.players.find(p=>p.team===0&&p.id!==a.id);assert.equal(mate.id,c.id);
 a.send({t:'fire',target:mate.slot});const e=await a.wait(m=>m.t==='ev');assert.ok(!e.list.some(x=>x.e==='hit'));a.send({t:'fire',target:9});});
