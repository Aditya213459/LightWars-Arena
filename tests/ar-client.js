import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setTimeout as sleep} from 'node:timers/promises'
import {start} from '../server/server.js'

test('AR home, permission retry, preview, live solo camera, fire and cleanup',async()=>{
  const server=await start(0)
  const html=readFileSync(new URL('../client/index.html',import.meta.url),'utf8')
  let stopped=false,frame,plays=0,draws=0
  const listeners={}
  const graphics=new Proxy({
    createLinearGradient:()=>({addColorStop(){}}),
    ellipse(...v){draws++;assert(v.every(Number.isFinite))},
    setTransform(...v){assert(v.every(Number.isFinite))}
  },{get:(o,k)=>o[k]||(()=>{})})
  const element=()=>({
    append(){},replaceChildren(){},setAttribute(){},setPointerCapture(){},
    classList:{toggle(){}},style:{},value:'',clientWidth:390,clientHeight:800,
    getContext:()=>graphics,play:async()=>{plays++}
  })
  const els=Object.fromEntries([...html.matchAll(/id="([\w-]+)"/g)].map(m=>[m[1],element()]))
  const listen=(event,fn)=>{listeners[event]=fn}
  const host='127.0.0.1:'+server.port
  Object.assign(globalThis,{
    location:{protocol:'http:',host,href:'http://'+host},
    document:{getElementById:k=>els[k],createElement:element,querySelectorAll:()=>[element(),element(),element()],addEventListener:listen},
    window:{isSecureContext:true,addEventListener:listen,removeEventListener:k=>delete listeners[k]},
    devicePixelRatio:2,screen:{orientation:{angle:0}},
    requestAnimationFrame:fn=>{frame=fn}
  })
  const track={stop(){stopped=true}}
  let denied=true
  navigator.mediaDevices={getUserMedia:async opts=>{
    assert.equal(opts.video.facingMode.ideal,'environment')
    assert.equal(opts.audio,false)
    if(denied)throw new DOMException('Blocked','NotAllowedError')
    return {getTracks:()=>[track],getVideoTracks:()=>[track]}
  }}
  async function waitFor(condition){
    for(let i=0;i<180;i++){
      if(condition())return
      await sleep(25)
    }
    assert.fail('Timeout '+condition)
  }
  try{
    await import('../client/ar.js')
    frame(10);assert(draws>0);draws=0
    els.solo.onclick()
    await waitFor(()=>els.digits.textContent==='SOLO')
    await els.enable.onclick()
    assert.match(els.notice.textContent,/blocked/i)
    denied=false
    await els.enable.onclick()
    assert.equal(plays,1)
    listeners.deviceorientation({alpha:190,beta:90,gamma:0})
    assert.equal(els.sensor.textContent,'MOTION ON')
    await els.enable.onclick()
    await waitFor(()=>els.hp.textContent==='100')
    assert.equal(els.feed.hidden,false)
    assert.equal(els.hud.hidden,false)
    await waitFor(()=>{frame(performance.now());return draws>0})
    els.fire.onpointerdown({preventDefault(){},pointerId:1})
    await waitFor(()=>!els.reload.textContent.startsWith('18'))
    els.fire.onpointerup()
    els.quit.onclick()
    assert(stopped);assert(els.feed.hidden);assert(!els.home.hidden)
    assert.equal(listeners.deviceorientation,undefined)
  }finally{server.stop()}
})
