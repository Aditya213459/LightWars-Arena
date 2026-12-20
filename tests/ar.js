import assert from 'node:assert/strict'
import test from 'node:test'
import {pose,project,scan,markers} from '../client/tracking.js'
import {ARMatch} from '../server/ar.js'
test('Camera direction holds through rotation and crossing north',()=>{
  const front=pose({alpha:0,beta:90,gamma:0})
  const landscape=pose({alpha:90,beta:0,gamma:-90},90)
  for(const q of [front,landscape]){
    assert(Math.abs(q.a)+Math.abs(q.b)+Math.abs(q.roll)<1e-6)
    assert(Math.abs(project({a:0,b:0,radius:.1},q,400).x)<.1)
  }
  assert.equal(pose({alpha:null,beta:0,gamma:0}),null)
  const right=pose({alpha:350,beta:90,gamma:0})
  assert(project({a:0,b:0,radius:.1},right,400).x<0)
  assert(project({a:0,b:0,radius:.1},pose({alpha:0,beta:100,gamma:0}),400).y>0)
})
test('Camera scanner recognizes each printed target but rejects plain colour',()=>{
  for(const [k,[,hex]] of markers.entries()){
    const rgb=hex.slice(1).match(/../g).map(n=>parseInt(n,16))
    const pixels=new Uint8ClampedArray(64*64*4)
    for(let i=0;i<4096;i++)pixels.set([...rgb,255],i*4)
    assert.equal(scan(pixels),-1)
    for(let i=0;i<4096;i++)if(Math.hypot(i%64-32,(i>>6)-32)>10)pixels.set([8,8,8,255],i*4)
    assert.equal(scan(pixels),k)
  }
})
for(const n of [1,2])test('AR drone hunt through boss for '+n+' players',()=>{
  const room={people:Array.from({length:n},(_,id)=>({id,conn:true,gun:0})),mode:0,map:0,solo:n===1,send(){}}
  const m=new ARMatch(room,10000)
  for(let t=10000;t<160000&&!m.done;t+=25){
    for(const p of m.players){
      const d=m.drones[0]
      if(d){p.input={at:t,f:0,r:0,fire:true};p.a=t%1000<330?d.a+Math.PI:d.a;p.b=d.b}
    }
    m.step(t,.025)
  }
  assert.equal(room.result?.winner,0)
  assert.equal(room.result.wave,5)
})
test('AR free for all ends after twelve tags',()=>{
  const room={people:[0,1].map(id=>({id,color:id,conn:true,gun:0})),mode:2,map:0,send(){}}
  const m=new ARMatch(room,10000)
  for(let t=10000;t<160000&&!m.done;t+=25){
    m.players[0].input={at:t,f:0,r:0,fire:true,marker:1}
    m.step(t,.025)
  }
  assert.equal(room.result?.winner,0)
  assert.equal(room.result.score[0],12)
})
