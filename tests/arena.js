import test from 'node:test'
import assert from 'node:assert/strict'
import {start} from '../server/server.js'
import {Match} from '../server/match.js'
import {move,dist,layouts,eye,wall,forward} from '../client/world.js'

let server
test.before(async()=>{server=await start(0)})
test.after(()=>server.stop())
async function client(){
  const ws=new WebSocket('ws://127.0.0.1:'+server.port+'/arena')
  const queue=[],waiters=[]
  ws.onmessage=e=>{
    const data=JSON.parse(e.data)
    const i=waiters.findIndex(w=>w.f(data))
    if(i>=0)waiters.splice(i,1)[0].resolve(data)
    else queue.push(data)
  }
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject})
  const wait=(t,f=()=>true)=>new Promise((resolve,reject)=>{
    const match=m=>m.t===t&&f(m), i=queue.findIndex(match)
    if(i>=0)return resolve(queue.splice(i,1)[0])
    const tm=setTimeout(()=>reject(Error('Timeout waiting for '+t+' '+f.toString())),4600)
    waiters.push({f:match,resolve:m=>{clearTimeout(tm);resolve(m)}})
  })
  return {wait,ws,send:m=>ws.send(JSON.stringify(m))}
}
async function lobby(mode){
  const [a,b]=await Promise.all([client(),client()])
  a.send({t:'create',mode,name:'Alpha'})
  a.user=await a.wait('welcome')
  const {code}=await a.wait('room')
  assert.match(code,/^\d{5}$/)
  b.send({t:'join',code,name:'Bravo'})
  b.user=await b.wait('welcome')
  await a.wait('room',r=>r.people.length===2)
  return [a,b,code]
}
test('Game, assets, modules and classic camera mode load over HTTP',async()=>{
  for(const path of ['/','/app.js','/render.js','/style.css','/world.js','/game.js','/art/sky.webp','/art/modes.webp','/art/display.ttf','/art/ui.ttf','/camera.html']){
    const r=await fetch('http://127.0.0.1:'+server.port+path)
    assert.equal(r.status,200,path);assert((await r.arrayBuffer()).byteLength>100)
  }
})
test('Drone Hunt supports two clients, shared damage, movement and session recovery',async()=>{
  const [a,b,code]=await lobby(0)
  const c=await client()
  c.send({t:'join',code});assert.match((await c.wait('error')).msg,/full/)
  a.send({t:'start'})
  const first=await b.wait('state')
  a.send({t:'input',r:-1,a:0})
  await b.wait('state',s=>s.players[0].x<first.players[0].x-.5)
  a.send({t:'input',r:0,a:0})
  const sa=await a.wait('state',s=>s.wave===1),sb=await b.wait('state',s=>s.wave===1)
  assert.deepEqual(sa.drones,sb.drones)
  a.send({t:'signal'});assert.deepEqual(await a.wait('signal'),await b.wait('signal'))
  assert.equal(sa.drones.length,3)
  const q=sa.drones[1],p=sa.players[0]
  a.send({t:'input',tap:true,a:Math.atan2(q.x-p.x,q.z-p.z),b:Math.atan2(q.y-eye,dist(p,q))})
  const damaged=await b.wait('state',s=>s.drones[1]?.hp<q.hp)
  assert.equal(damaged.drones[1].hp,q.hp-25)
  assert.equal((await a.wait('state',s=>s.drones[1]?.hp<q.hp)).drones[1].hp,damaged.drones[1].hp)
  b.ws.close()
  await a.wait('room',r=>r.people.length===2&&!r.people[1].online)
  c.send({t:'resume',token:b.user.token})
  assert.equal((await c.wait('welcome')).id,b.user.id)
  assert.equal((await c.wait('state')).wave,1)
  a.ws.close();c.ws.close()
})
test('Squads, map selection, empty team prevention, host privileges and transfer',async()=>{
  const [a,b,code]=await lobby(1)
  b.send({t:'team',team:0})
  await a.wait('room',r=>r.people.length===2&&r.people.every(q=>!q.team))
  a.send({t:'start'});assert.match((await a.wait('error')).msg,/squads/)
  const c=await client();c.send({t:'join',code})
  await c.wait('welcome')
  b.send({t:'start'});b.send({t:'gun',gun:2})
  assert.equal((await a.wait('room',r=>r.people[1]?.gun===2)).phase,'lobby')
  a.send({t:'map',map:1});a.send({t:'leave'})
  await b.wait('room',r=>r.host===b.user.id&&r.map===1)
  b.send({t:'start'})
  const s=await c.wait('state')
  assert.deepEqual(s.players.map(p=>p.team),[0,1])
  a.ws.close();b.ws.close();c.ws.close()
})
test('Eight distinct free-for-all pilots, unique names and synchronized results',async()=>{
  const [a,b,code]=await lobby(2)
  const others=await Promise.all(Array.from({length:6},client))
  for(const c of others)c.send({t:'join',code,name:'Alpha'})
  const r=await a.wait('room',r=>r.people.length===8)
  assert.equal(new Set(r.people.map(p=>p.name)).size,8)
  a.send({t:'start'})
  const s=await b.wait('state')
  assert.equal(new Set(s.players.map(p=>p.team)).size,8)
  server.rooms.get(code).match.until=0
  const results=await Promise.all([a,b,...others].map(c=>c.wait('over')))
  for(const v of results)assert.deepEqual(v,results[0])
  a.send({t:'again'});await b.wait('room',v=>v.phase==='lobby'&&v.people.length===8)
  for(const c of [a,b,...others])c.ws.close()
})
const fixture=(mode=0,map=0,n=2)=>{
  const r={mode,map,people:Array.from({length:n},(_,i)=>({id:'p'+i,name:'P'+i,gun:0,team:i%2,conn:true})),send(){}}
  return new Match(r,10000)
}
test('Both maps allow all eight spawn positions, block walls and permit jumping',()=>{
  for(const map of [0,1]){
    for(const p of fixture(2,map,8).players)
      for(const [x,z,w,d] of layouts[map])
        assert(Math.abs(p.x-x)>w/2+.36||Math.abs(p.z-z)>d/2+.36,'spawn blocked '+JSON.stringify([map,p.x,p.z,x,z]))
  }
  const p={a:0,x:0,y:0,z:-17,v:0}
  for(let i=0;i<20;i++)move(p,{f:1,r:0},.025,0)
  assert(p.z<-15)
  for(let i=0;i<19;i++)move(p,{f:1,r:0,jump:i===0},.025,0)
  assert(p.z>-14&&p.y>=1)
})
test('Friendly fire, cover, cooldown, respawn, reload, team and FFA wins',()=>{
  for(const mode of [1,2]){
    const m=fixture(mode,0,3),[p,q,mate]=m.players
    Object.assign(p,{x:0,z:-5,a:0,b:0})
    Object.assign(q,{x:0,z:6})
    m.shoot(p,12000);assert.equal(q.hp,100)
    Object.assign(p,{x:12,z:4});Object.assign(q,{x:12,z:10})
    Object.assign(mate,{x:12,z:7})
    m.shoot(p,12300);m.shoot(p,12320)
    assert.equal(p.ammo,16)
    assert.equal(mate.hp,mode===1?100:75)
    assert.equal(q.hp,mode===1?75:100)
    mate.x=15
    for(let i=0;i<4;i++)m.shoot(p,13000+250*i)
    assert.equal(q.hp,0)
    m.step(18000,.025);assert.equal(q.hp,100)
    Object.assign(p,{ammo:1});m.shoot(p,18100);assert(p.reload)
    m.step(20100,.025);assert.equal(p.ammo,18)
    m.score[p.team]=mode===1?19:11
    m.hit(p,q,100,21100)
    assert.equal(m.r.result.winner,p.team)
  }
})
test('Co-op respawns, shared defeat and a full five-wave mission through the Warden',()=>{
  const loss=fixture(),[p,q]=loss.players
  loss.hit({},p,100,12000);loss.step(17001,.025);assert.equal(p.hp,100)
  loss.hit({},p,100,20000);loss.hit({},q,100,20000);assert.equal(loss.r.result.winner,-1)
  for(const map of [0,1]){
    const m=fixture(0,map)
    let boss=false
    for(let t=10025;t<200000&&!m.done;t+=25){
      for(const p of m.players){
        if(!p.hp)continue
        const o=[p.x,p.y+eye,p.z]
        const d=m.drones.filter(d=>d.hp).sort((a,b)=>dist(a,p)-dist(b,p)).find(d=>{
          const a=Math.atan2(d.x-p.x,d.z-p.z),b=Math.atan2(d.y-o[1],dist(p,d))
          return wall(o,forward(a,b),map)>Math.hypot(dist(p,d),d.y-o[1])-.2
        })
        if(!d)continue
        p.a=Math.atan2(d.x-p.x,d.z-p.z);p.b=Math.atan2(d.y-o[1],dist(p,d))
        p.input={r:0,f:0,fire:true,at:t}
        boss||=d.boss
      }
      m.step(t,.025);m.snapshot(t)
    }
    assert(m.players.every(p=>p.hits>0),"Both pilots must be able to fire from spawn")
    assert(boss);assert.equal(m.r.result?.winner,0);assert.equal(m.wave,5)
  }
})

test('AR co-op requires two calibrated clients and shares drone hits',async()=>{
  const [a,b,c]=await Promise.all([client(),client(),client()])
  a.send({t:'create',ar:true,mode:0})
  const {code}=await a.wait('room')
  c.send({t:'join',code})
  assert.match((await c.wait('error')).msg,/AR home/)
  b.send({t:'join',ar:true,code})
  await a.wait('room',m=>m.people.length===2)
  a.send({t:'ready',ready:true});a.send({t:'start'})
  assert.match((await a.wait('error')).msg,/camera/)
  b.send({t:'ready',ready:true})
  await a.wait('room',m=>m.people.every(p=>p.ready))
  a.send({t:'start'})
  const first=await a.wait('state',m=>m.wave===1)
  const d=first.drones[0]
  a.send({t:'input',a:d.a,b:d.b,tap:true})
  const second=await b.wait('state',m=>m.drones[0]?.hp<d.hp)
  assert.equal(second.drones[0].hp,d.hp-25)
  b.send({t:'input',a:d.a,b:d.b,tap:true})
  assert.equal((await a.wait('kill')).victim,d.id)
  for(const q of [a,b,c])q.ws.close()
})
test('AR team cards are unique and friendly tags do no damage',async()=>{
  const [a,b,c]=await Promise.all([client(),client(),client()])
  a.send({t:'create',ar:true,mode:1})
  const {code}=await a.wait('room')
  for(const q of [b,c]){q.send({t:'join',ar:true,code});await q.wait('welcome')}
  for(const q of [a,b,c])q.send({t:'ready',ready:true})
  const r=await a.wait('room',m=>m.people.length===3&&m.people.every(q=>q.ready))
  assert.deepEqual(r.people.map(q=>q.color),[0,1,2])
  a.send({t:'start'})
  await a.wait('state',m=>m.players.every(p=>!p.shield))
  a.send({t:'input',marker:2,tap:true})
  const miss=await c.wait('state',m=>m.shots.length)
  assert.equal(miss.players[2].hp,100)
  a.send({t:'input',marker:1,fire:true})
  const tag=await c.wait('state',m=>m.players[1].hp<100)
  assert.equal(tag.players[1].hp,75)
  for(const q of [a,b,c])q.ws.close()
})
