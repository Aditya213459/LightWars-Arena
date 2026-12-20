// Node smoke test for the client event handlers and networking. The DOM and
// drawing surfaces are test doubles. The server and both sockets are real.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as sleep} from 'node:timers/promises'
import {start} from '../server/server.js'

test('Client menu to shared match, render loop, controls, pause, exit and practice',async()=>{
  const s=await start(0)
  const surfaces=new Map(),events={}
  let frames=0,triangles=0
  const graphics=new Proxy({
    getShaderParameter:()=>true,getProgramParameter:()=>true,
    bufferData(k,v){assert(v.every(Number.isFinite))},
    drawArrays(k,first,count){triangles+=count/3},
    clearRect(){frames++},createRadialGradient(){return {addColorStop(){}}}
  },{get:(t,k)=>t[k]??(()=>{})})
  function element(k){
    if(!surfaces.has(k))surfaces.set(k,{
      style:{setProperty(){}},dataset:{},animate(){},append(){},focus(){},
      getContext:()=>graphics,addEventListener(k,fn){this[k+'event']=fn},
      showModal(){this.open=true},close(){this.open=false;this.closeevent?.()}
    })
    return surfaces.get(k)
  }
  const event=(k,fn)=>{(events[k]??=[]).push(fn)}
  const emit=(k,e)=>events[k].forEach(fn=>fn(e))
  Object.assign(globalThis,{
    document:{querySelector:element,querySelectorAll:()=>[],createElement:()=>element('i'),addEventListener:event},
    window:{},location:{host:'127.0.0.1:'+s.port,protocol:'http:',href:'http://127.0.0.1:'+s.port},
    addEventListener:event,matchMedia:()=>({matches:false}),
    requestAnimationFrame:f=>setTimeout(f,20),cancelAnimationFrame:clearTimeout,localStorage:{},
    innerWidth:1366,innerHeight:768,devicePixelRatio:1
  })
  const click=(action,id=0)=>emit('click',{target:{closest:()=>({dataset:{action,id}})}})
  const wait=async fn=>{
    for(let i=0;i<120;i++){if(fn())return;await sleep(25)}
    assert.fail('Timed out: '+fn.toString())
  }
  const b=new WebSocket('ws://'+location.host+'/arena')
  let state,signal
  b.onmessage=e=>{
    const m=JSON.parse(e.data)
    if(m.t==='state')state=m
    if(m.t==='signal')signal=m
  }
  try{
    await import('../client/app.js')
    await wait(()=>element('#status').textContent?.startsWith('Online'))
    assert.equal(element('h1').textContent,'Drone Hunt')
    click('settings');click('close');click('mode',1);click('loadout');click('pick',1);click('close')
    click('create')
    await wait(()=>element('#room').innerHTML?.includes('roomcode'))
    const code=element('#room').innerHTML.match(/roomcode">([0-9]+)/)[1]
    b.send(JSON.stringify({t:'join',code,name:'Bravo'}))
    await wait(()=>element('#room').innerHTML.includes('Bravo'))
    click('start')
    await wait(()=>frames>1&&state)
    assert(triangles>2000);assert.equal(state.players[0].gun,1)
    const z=state.players[0].z
    emit('keydown',{code:'KeyW'})
    await wait(()=>state.players[0].z>z+.5)
    emit('keyup',{code:'KeyW'})
    element('#world').setPointerCapture=()=>{}
    element('#world').onpointerdown({pointerType:'mouse',button:0,pointerId:3})
    await wait(()=>state.players[0].ammo<36)
    emit('pointerup',{pointerId:3,pointerType:'mouse',button:0})
    emit('keydown',{code:'KeyQ'})
    await sleep(160)
    assert(!signal,'Opponents should not receive a team ping')
    click('pause');assert(element('#modal').open);click('leave')
    await wait(()=>element('#home').hidden===false)
    await sleep(80)
    innerWidth=390;innerHeight=844
    const f=frames
    click('practice')
    await wait(()=>frames>f+3)
    assert.equal(element('#overlay').width,390)
    click('pause');click('leave')
  }finally{b.close();s.stop()}
})
