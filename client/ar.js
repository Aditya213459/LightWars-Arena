import {guns,clamp} from './world.js'
import {markers,pose,scan,project,wrap} from './tracking.js'
import {drone,fit,paintPoster} from './drone.js'

const $=id=>document.getElementById(id)
const names=['Drone Hunt','Team Clash','Free for All']
const briefs=['Clear five waves in your own space. Fly solo or bring a friend.','Pick a side. Scan the other squad’s cards to reach 20 tags together.','Every card is a rival. Be first to score 12 tags in your space.']
const modes=[...document.querySelectorAll('[data-mode]')]
let mode=0,room,id,ws,token,state,stream,raw,zero,drag,audio,noticeTimer,attempt=0,joining=false
let aim={a:0,b:0,roll:0},marker=-1,held=false,flash=0,hit=0,hurt=0,call='',until=0,particles=[],lastScan=0
const feed=$('feed'),field=$('field'),crop=document.createElement('canvas')
crop.width=crop.height=64
const reader=crop.getContext('2d',{willReadFrequently:true})
const show=(key,on)=>$(key).hidden=!on
const set=(key,value)=>{if($(key).textContent!==String(value))$(key).textContent=String(value)}
const mine=()=>room?.people.find(q=>q.id===id)
const me=()=>state?.players.find(q=>q.id===id)
const live=()=>room?.phase==='live'
function note(s,ms=3600){
  set('notice',s);show('notice',true)
  clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>show('notice',false),ms)
}
function message(s,ms=1400){call=s;until=performance.now()+ms}
function tone(hz,seconds=.07){
  if(!audio||audio.state!=='running')return
  const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime
  o.type='triangle';o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(hz*.35,t+seconds)
  g.gain.setValueAtTime(.14,t);g.gain.exponentialRampToValueAtTime(.001,t+seconds)
  o.connect(g);g.connect(audio.destination);o.start();o.stop(t+seconds)
}
function select(n){
  mode=n;set('title',names[n]);set('brief',briefs[n])
  modes.forEach((el,i)=>el.setAttribute('aria-pressed',String(i===n)))
  show('solo',!n)
}
select(0)
modes.forEach((el,i)=>el.onclick=()=>select(i))
try{$('name').value=localStorage.getItem('lw-ar')||''}catch{}
$('help').onclick=()=>$('guide').showModal()
$('join').onclick=()=>$('invite').showModal()
$('cancel').onclick=()=>$('invite').close()
$('enter').onsubmit=e=>{e.preventDefault();$('invite').close();connect({t:'join',code:$('code').value})}
$('create').onclick=()=>connect({t:'create',mode})
$('solo').onclick=()=>connect({t:'create',mode:0,solo:true})
const code=new URL(location.href).searchParams.get('join')
if(/^\d{5}$/.test(code)){
  $('code').value=code
  history.replaceState({},'','/')
  $('invite').showModal()
}
function send(packet){if(ws?.readyState===1)ws.send(JSON.stringify(packet))}
function connect(packet){
  if(joining)return
  joining=true
  const name=$('name').value.trim()||'Pilot'
  try{localStorage.setItem('lw-ar',name)}catch{}
  note(token?'Reconnecting…':'Connecting to server…',15000)
  const socket=ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/arena')
  const timeout=setTimeout(()=>{if(ws===socket&&joining)socket.close()},13000)
  socket.onopen=()=>send(token?{t:'resume',token}:{...packet,ar:true,name})
  socket.onmessage=e=>{
    if(socket!==ws)return
    const m=JSON.parse(e.data)
    if(m.t==='welcome'){
      clearTimeout(timeout);joining=false;token=m.token;id=m.id;attempt=0;show('notice',false)
    }
    if(m.t==='error'){
      if(m.expired||!token)leave()
      note(m.msg);return
    }
    if(m.t==='room'){
      if(m.phase==='live'&&!live()){
        state=null;marker=-1;held=false;particles=[];until=0;show('notice',false)
      }
      room=m;renderRoom()
    }
    if(m.t==='state')update(m)
    if(m.t==='kill')message(m.by+'  ›  '+m.who)
    if(m.t==='over')finish(m)
  }
  socket.onclose=()=>{
    clearTimeout(timeout)
    if(socket!==ws)return
    joining=false;held=false
    if(token&&attempt++<8){
      note('Connection lost. Reconnecting…')
      setTimeout(()=>{if(ws===socket)connect()},1000)
    }else{leave();note('Disconnected. Check your connection and rejoin.')}
  }
}
function leave(){
  send({t:'leave'});const old=ws;ws=null;old?.close()
  id=token=room=state=null;attempt=0;joining=false;stopCamera()
  for(const k of ['lobby','hud','end','notice'])show(k,false)
  show('home',true)
}
$('leave').onclick=$('quit').onclick=$('back').onclick=leave
$('again').onclick=()=>send({t:'again'})
$('share').onclick=async()=>{
  const link=location.origin+'/?join='+room.code
  try{await navigator.clipboard.writeText(link);note('Invite copied · '+room.code)}
  catch{note('Share room code '+room.code)}
}
$('team').onclick=()=>send({t:'team',team:1-mine().team})
$('weapon').onclick=()=>send({t:'gun',gun:(mine().gun+1)%guns.length})
$('start').onclick=()=>send({t:'start'})
function row(box,a,b,color){
  const line=document.createElement('div')
  line.className='person'
  for(const text of [a,b]){
    const el=document.createElement('span');el.textContent=text;line.append(el)
  }
  if(color)line.firstChild.style.color=color
  $(box).append(line)
}
function renderRoom(){
  const p=mine(),lobby=room.phase==='lobby',host=room.host===id
  show('home',false);show('lobby',lobby);show('hud',live());show('end',room.phase==='over')
  show('field',live()&&stream);show('feed',!!stream)
  if(!lobby){show('again',host);return}
  const ready=room.people.every(q=>q.online&&q.ready)
  $('lobby').classList.toggle('preview',!!stream)
  set('mode',names[room.mode]);set('digits',room.solo?'SOLO':room.code)
  show('share',!room.solo);show('team',room.mode===1)
  set('weapon',guns[p.gun].name+'  ↻')
  set('hint',room.mode?'Place your '+markers[p.color][0]+' card in a clear private space. Aim only at rival cards. ':
    'Stay still in a clear space. Face the same direction as your teammate before tapping Ready. Video stays on your device.')
  if(room.mode){
    const a=document.createElement('a');a.href='/markers.html';a.target='_blank';a.textContent='Get cards ↗'
    $('hint').append(a)
  }
  $('roster').replaceChildren()
  for(const q of room.people){
    const team=room.mode===1?['A · ','B · '][q.team]:''
    row('roster',team+q.name+(q.id===id?' (you)':'')+(room.mode?' / '+markers[q.color][0]:''),
      !q.online?'Offline':q.ready?'Ready':'Setting up',room.mode?markers[q.color][1]:null)
  }
  show('enable',!p.ready||!stream)
  set('enable',stream?(room.solo?'Ready · Play solo':'Ready'):'Enable camera')
  show('start',p.ready&&stream)
  $('start').disabled=!host||!ready||room.people.length<2
  set('start',!host?'Waiting for host…':room.people.length<2?'Invite a friend to join':!ready?'Waiting for players…':'Start match')
  sensorLabel()
}
function sensorLabel(){
  set('sensor',!stream?'CAMERA OFF':room.mode?'CARD SCAN':raw?'MOTION ON':'DRAG TO AIM')
}
function orient(e){
  const v=pose(e,screen.orientation?.angle??window.orientation??0)
  if(!v||!stream)return
  if(!raw){
    zero={a:v.a-aim.a,b:v.b-aim.b}
    raw=v;sensorLabel()
  }
  raw=v
  aim={a:wrap(v.a-zero.a),b:clamp(v.b-zero.b,-1.38,1.38),roll:v.roll}
}
function center(){
  zero=raw;aim={a:0,b:0,roll:raw?.roll||0}
}
let cameraJob=0
function stopCamera(){
  cameraJob++;held=false;raw=zero=drag=null;center();marker=-1
  window.removeEventListener('deviceorientation',orient)
  stream?.getTracks().forEach(t=>t.stop())
  feed.srcObject=stream=null;show('feed',false);show('field',false)
  $('enable').disabled=false
}
$('enable').onclick=async()=>{
  if(stream){
    center();send({t:'ready',ready:true})
    if(room.solo)send({t:'start'})
    return
  }
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)
    return note('Open the HTTPS game link in Chrome or Safari to use the camera.',6000)
  show('notice',false)
  const job=++cameraJob
  $('enable').disabled=true
  try{
    try{audio??=new AudioContext();audio.resume().catch(()=>{})}catch{}
    if(!room.mode){
      const orientation=window.DeviceOrientationEvent
      if(orientation?.requestPermission)await orientation.requestPermission().catch(()=>{})
    }
    if(job!==cameraJob)return
    const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}})
    if(job!==cameraJob){s.getTracks().forEach(t=>t.stop());return}
    stream=s;feed.srcObject=s;show('feed',true);await feed.play()
    if(job!==cameraJob)return
    if(!room.mode)window.addEventListener('deviceorientation',orient)
    s.getVideoTracks()[0].onended=()=>{if(s===stream){leave();note('Camera stopped. Rejoin to restart.')}}
    renderRoom()
  }catch(e){
    if(job!==cameraJob)return
    stopCamera()
    note(e.name==='NotAllowedError'?'Camera blocked. Allow camera access in site settings, then retry.':'Camera unavailable. Close other camera apps and retry.',6200)
  }finally{if(job===cameraJob)$('enable').disabled=false}
}
$('reset').onclick=()=>{center();message(room.mode?'Centre a coloured card':'View centred')}
window.addEventListener('pagehide',leave)
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){held=false;input()}
})
function input(tap=false,reload=false){
  if(!live()||!stream)return
  send({t:'input',a:aim.a,b:aim.b,fire:held,tap,reload,marker:performance.now()-lastScan<160?marker:-1})
}
setInterval(()=>{if(!document.hidden)input()},50)
$('fire').onpointerdown=e=>{
  e.preventDefault();$('fire').setPointerCapture(e.pointerId)
  held=true;input(true);navigator.vibrate?.(12)
}
$('fire').onlostpointercapture=$('fire').onpointercancel=$('fire').onpointerup=()=>{held=false;input()}
$('reload').onclick=()=>input(false,true)
field.onpointerdown=e=>{
  if(raw||room.mode)return
  field.setPointerCapture(e.pointerId)
  drag={x:e.clientX,y:e.clientY,...aim}
}
field.onpointermove=e=>{
  if(!drag||raw)return
  aim.a=wrap(drag.a+(drag.x-e.clientX)*.004)
  aim.b=clamp(drag.b+(e.clientY-drag.y)*.004,-1.38,1.38)
}
field.onlostpointercapture=()=>{drag=null}
function update(next){
  const old=me(),t=performance.now()
  state=next
  const p=me()
  if(!p)return
  if(old&&p.hp<old.hp){hurt=t+300;tone(110,.17);navigator.vibrate?.(34)}
  if(!room.mode&&p.hp&&old&&!old.hp)message('Back online')
  for(const [source,victim,damage] of next.shots){
    if(source===id){flash=t+90;tone(damage?840:390)}
    if(!damage)continue
    if(source===id)hit=t+150
    const d=next.drones.find(d=>d.id===victim)
    if(d)particles.push({...d,time:t})
  }
  const sec=Math.ceil(next.time/1000)
  const clock=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')
  set('score',room.mode?(room.mode===1?next.score.slice(0,2).join('  –  '):p.k+' / 12')+'   ·   '+clock:
    'Wave '+Math.max(1,next.wave)+' / 5  ·  '+p.k+' tags')
  const partner=next.players.find(q=>q.id!==id&&q.team===p.team)
  set('teamStatus',partner?partner.name+' · '+(!partner.online?'Offline':partner.hp+' HP'):
    room.mode?(room.mode===1?'Squad '+['A','B'][p.team]:'Your card · '+markers[mine().color][0]):raw?'Motion aim':'Drag to aim')
  set('hp',p.hp);$('life').value=p.hp
  set('reload',p.reload?'↻ '+(p.reload/1000).toFixed(1)+'s':p.ammo+' / '+guns[p.gun].mag+' ↻')
}
function finish(m){
  room.phase='over';stopCamera();renderRoom()
  const p=m.players.find(q=>q.id===id)
  set('result',m.winner===null?'Draw':m.winner===p.team?(room.mode?'Victory':'Warden down'):room.mode?'Round over':'Wave '+m.wave)
  $('stats').replaceChildren()
  for(const q of m.players.sort((a,b)=>b.k-a.k))
    row('stats',q.name,q.k+' tags · '+Math.round(100*q.hits/(q.shots||1))+'% hits')
  show('again',room.host===id)
}
function readCard(t){
  if(t-lastScan>=66){
    lastScan=t;marker=-1
    const w=feed.videoWidth,h=feed.videoHeight
    if(w&&h&&feed.readyState>=2){
      const size=.4*Math.min(w,h)
      reader.drawImage(feed,(w-size)/2,(h-size)/2,size,size,0,0,64,64)
      marker=scan(reader.getImageData(0,0,64,64).data)
    }
  }
  const card=room.people.find(q=>q.color===marker)
  const q=state.players.find(p=>p.id===card?.id)
  set('lock',!q?'Centre a rival card':q.id===id?'Your card':q.team===me().team?'Friendly':
    !q.online?'Offline':!q.hp?'Rebooting':q.shield?'Protected':'Locked · '+q.name+' · '+q.hp+' HP')
}
function target(c,d,w,h,f,t){
  const {x,y,depth,r}=project(d,aim,f)
  if(depth<.15||Math.abs(x)>w/2||Math.abs(y)>h/2){
    const ratio=Math.min((w/2-21)/(Math.abs(x)||.01),(h/2-95)/(Math.abs(y)||.01))
    c.save();c.translate(x*ratio,y*ratio);c.rotate(Math.atan2(y,x))
    c.beginPath();c.moveTo(9,0);c.lineTo(-6,-8);c.lineTo(-6,8);c.closePath()
    c.fillStyle='#daff56';c.strokeStyle='#181522';c.stroke();c.fill();c.restore()
    return
  }
  drone(c,x,y,r,t,d.boss,.13*Math.sin(t*.002+d.phase),d.charge)
  c.fillStyle='#0c101a';c.fillRect(x-r*.7-2,y-r-2,r*1.4+4,8)
  c.fillStyle=d.charge>.55?'#ff6346':'#ceff4d';c.fillRect(x-r*.7,y-r,r*1.4*d.hp/d.max,4)
  if(d.charge){
    c.beginPath();c.arc(x,y,r,-Math.PI/2,Math.PI*(2*d.charge-.5))
    c.strokeStyle='#ff593d';c.lineWidth=3;c.stroke()
  }
}
function draw(t){
  const {c,w,h}=fit(field)
  const f=Math.max(w,h)*.73
  c.translate(w/2,h/2)
  if(t<hurt){
    c.strokeStyle='rgba(255,56,60,'+(hurt-t)/350+')';c.lineWidth=32;c.strokeRect(-w/2,-h/2,w,h)
  }
  const p=me()
  if(!p)return
  set('callout',!p.hp?'Rebooting · '+Math.ceil(p.respawn/1000):
    state.next?'Wave '+(state.wave+1)+' in '+Math.ceil(state.next/1000):t<until?call:'')
  if(room.mode)readCard(t)
  else{
    set('lock',state.drones.some(d=>d.boss)?'WARDEN':'')
    for(const d of state.drones)target(c,d,w,h,f,t)
    particles=particles.filter(d=>t-d.time<290)
    for(const d of particles){
      const q=project(d,aim,f),age=(t-d.time)/290
      if(q.depth<=0)continue
      c.fillStyle='rgba(255,240,136,'+(1-age)+')'
      for(let i=0;i<11;i++)c.fillRect(q.x+Math.sin(i*7)*age*q.r*1.6,q.y+Math.cos(i*7)*age*q.r*1.6,5,5)
    }
  }
  c.save()
  c.lineWidth=2.5;c.shadowColor='#050613';c.shadowBlur=4
  c.strokeStyle=c.fillStyle=t<hit?'#d0ff50':marker>=0?markers[marker][1]:'#fff'
  c.beginPath();c.arc(0,0,2.4,0,Math.PI*2);c.fill()
  if(t<hit)c.rotate(Math.PI/4)
  for(let i=0;i<4;i++){
    c.rotate(Math.PI/2);c.beginPath();c.arc(0,0,t<flash?24:19,.28,1.28)
    c.moveTo(7,0);c.lineTo(16,0);c.stroke()
  }
  c.restore()
}
let posterTime=-100
function frame(t){
  if(live()&&stream)draw(t)
  else if(!room&&t-posterTime>32){paintPoster($('poster'),t);posterTime=t}
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
