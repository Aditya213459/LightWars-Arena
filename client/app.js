import {guns,modes,maps} from './world.js'
import {Game} from './game.js'
const $=s=>document.querySelector(s),modal=$('#modal')
const icons={
 signal:'M12 22C9 18 4 13 4 9a8 8 0 0 1 16 0c0 4-5 9-8 13M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 settings:'M4 7h5m4 0h7M4 17h10m4 0h2M9 4v6h4V4zM14 14v6h4v-6z',
 audio:'M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14',
 muted:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',
 chev:'M6 9l6 6 6-6',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',plus:'M4 12h16M12 4v16',
 target:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 1v5m0 12v5M1 12h5m12 0h5M11 12h2',
 scope:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v8m0 6v8M1 12h8m6 0h8',
 users:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4q6 3 0 6M18 14q4 1 4 7',
 arrow:'M3 12h17m-6-6 6 6-6 6',enter:'M3 12h12m-5-5 5 5-5 5M13 3h7v18h-7',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3l-1 2m0 3v.1',
 camera:'M2 7h5l2-3h6l2 3h5v13H2zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 drone:'M3 5l6 3h6l6-3-2 8-4 1-3 5-3-5-4-1zM10 12h4',
 check:'M5 12l4 4L19 6',close:'M5 5l14 14M19 5 5 19',pause:'M8 5v14M16 5v14',
 jump:'M4 13l8-8 8 8m-8-8v15',reload:'M20 4v6h-6M20 10a8 8 0 1 0-.5 6'
}
const icon=k=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[k]}"/></svg>`
for(const e of document.querySelectorAll('[data-icon]'))e.innerHTML=icon(e.dataset.icon)
let cfg={name:'Pilot'+Math.floor(100+Math.random()*900),gun:0,sound:true,quality:1,sensitivity:1,calm:false,xp:0,wins:0,kills:0,rounds:0}
try{Object.assign(cfg,JSON.parse(localStorage.lightwars2||'{}'))}catch{}
const clean=s=>String(s).replace(/[^a-zA-Z0-9 _-]/g,'').trim().slice(0,14)||'Pilot'
cfg.name=clean(cfg.name)
function save(){
  try{localStorage.lightwars2=JSON.stringify(cfg)}catch{}
  $('#name').innerHTML=cfg.name+`<small>LV. ${1+Math.floor(cfg.xp/500)}</small>`
  $('[data-action=sound]').innerHTML=icon(cfg.sound?'audio':'muted')
}
save()
let ac
function beep(f=650,seconds=.07,end=400,vol=.045,wave='sine'){
  if(!cfg.sound||!ac)return
  const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime
  o.type=wave;o.frequency.value=f;o.frequency.exponentialRampToValueAtTime(end,t+seconds)
  g.gain.value=vol;g.gain.exponentialRampToValueAtTime(.0001,t+seconds)
  o.connect(g);g.connect(ac.destination);o.start();o.stop(t+seconds)
}
document.addEventListener('pointerdown',()=>{if(window.AudioContext){ac??=new AudioContext();if(ac.state==='suspended')ac.resume()}},{passive:true})
let mode=0,room,id,socket,delay=0,token='',lastMsg,pending,active=false,result,latency
function toast(msg){
  const e=modal.open?$('.warn'):$('#message')
  if(e)e.textContent=msg
  clearTimeout(lastMsg);lastMsg=setTimeout(()=>{if(e)e.textContent=''},3800)
}
const btn=(a,title,c='',more='')=>`<button class="${c}" data-action="${a}" ${more}>${title}</button>`
const choices=(a,arr,sel)=>`<div class="row">${arr.map((v,i)=>btn(a,v,i===sel?'choice':'',`data-id="${i}"`)).join('')}</div>`
function show(title,html){
  modal.innerHTML=`<button class="icon" aria-label="Close" data-action="close">${icon('close')}</button><h2>${title}</h2>${html}<div class="warn" role="alert"></div>`
  if(!modal.open)modal.showModal()
}
function select(n){
  mode=(n+3)%3
  const m=modes[mode]
  $('#category').textContent=m.label;$('#size').textContent=m.size;$('h1').textContent=m.name
  $('#description').textContent=m.desc
  $('#menu').dataset.mode=mode
  $('#modes').innerHTML=modes.map((v,i)=>btn('mode',`<i>${icon(['drone','users','target'][i])}</i><span><small>${v.label}</small>${v.name}</span><b>${icon('check')}</b>`,'tile '+(mode===i?'active':''),`style="--y:${[0,50,100][i]}%" data-id="${i}" aria-pressed="${mode===i}"`)).join('')
  if(!matchMedia('(prefers-reduced-motion:reduce)').matches)$('#feature').animate([{opacity:.2,transform:'translateX(-8px)'},{opacity:1,transform:'translateX(0)'}],{duration:250})
}
select(0)
for(let i=0;i<27;i++){
  const e=document.createElement('i')
  e.style.cssText=`left:${Math.random()*97}%;animation-delay:-${Math.random()*12}s;animation-duration:${6+Math.random()*9}s`
  $('#dust').append(e)
}
function profile(){
  show('Your pilot',`<form id="identity"><label for="nickname">Callsign</label><input id="nickname" maxlength="14" required value="${cfg.name}"><button class="primary">Save callsign</button></form>`)
  $('#identity').onsubmit=e=>{e.preventDefault();cfg.name=clean($('#nickname').value);save();modal.close();if(room)toast('Callsign saved for your next room.')}
}
function settings(){
  show('Settings',`<label for="sensitivity">Aim sensitivity</label><input type="range" id="sensitivity" min=".35" max="2.4" step=".05" value="${cfg.sensitivity}"><label for="quality">Render resolution</label><select id="quality"><option value=".7">Performance</option><option value="1">Balanced</option><option value="1.5">High</option></select><div class="row">${btn('audio','Sound '+(cfg.sound?'on':'off'))}${btn('calm','Calm FX '+(cfg.calm?'on':'off'))}</div>${btn('full','Toggle fullscreen','text')}${btn(active?'pause':'close','Done','primary')}`)
  $('#quality').value=String(cfg.quality)
  for(const k of ['quality','sensitivity'])$('#'+k).oninput=e=>{cfg[k]=+e.target.value;save()}
}
function arsenal(){
  const g=guns[cfg.gun]
  show('Loadout',choices('pick',guns.map(g=>g.name),cfg.gun)+`<div class="label" style="color:${g.color}">${g.class}</div><h3>${g.name}</h3><p>${g.damage}${cfg.gun===2?' × 8 pellets':''} damage · ${g.mag} rounds · ${(g.reload/1000).toFixed(2)}s reload</p><p>${['Precise mid-range shots with steady automatic fire.','Fast automatic fire for chasing moving targets.','A wide spread with high damage up close.'][cfg.gun]}</p>`+btn('close','Equip '+g.name,'primary'))
}
function career(){
  show('Career',`<div class="meta">${cfg.name} · Level ${1+Math.floor(cfg.xp/500)}</div><p>${cfg.xp} XP · ${500-cfg.xp%500} XP to next level</p><progress style="width:100%;accent-color:var(--a)" value="${cfg.xp%500}" max="500"></progress>${[['Matches',cfg.rounds],['Wins',cfg.wins],['Eliminations',cfg.kills]].map(([s,v])=>`<div class="person"><span>${s}</span>${v}</div>`).join('')}<p>Progress is stored on this device. Solo practice is unranked.</p>`)
}
function join(code=''){
  show('Join room',`<form id="join"><label for="code">Five-digit room code</label><input id="code" inputmode="numeric" maxlength="5" pattern="[0-9]{5}" placeholder="00000" value="${code}" required><p>Joining as ${cfg.name}</p><button class="primary">Join room ${icon('enter')}</button></form>`)
  $('#code').focus()
  $('#join').onsubmit=e=>{e.preventDefault();enter({t:'join',code:$('#code').value})}
}
function help(){
  show('How to play',`<p>Create a room and send the invite link to your friends. On the same Wi-Fi, they can also open the server’s network address and enter your five-digit code.</p><p>Choose a weapon, pick a squad in Team Clash, then let the host start. Drone Hunt ends if both pilots go down together. Stay alive for five seconds to bring your partner back.</p><details open><summary>Keyboard & mouse</summary><p>Click the arena to capture your mouse. WASD moves, Shift sprints, Space jumps. Hold left click to fire, right click to aim. Q marks a location for your squad. R reloads, Tab shows scores and Esc releases the mouse.</p></details><details><summary>Touch</summary><p>Drag the left stick to move. Swipe to look around. Hold the large crosshair to fire and drag it to aim. The smaller buttons jump, reload and zoom. Use the pin under the map to signal your squad.</p></details>`)
}
function send(m){if(socket?.readyState===1){socket.send(JSON.stringify(m));return true}return false}
const game=new Game(cfg,send,beep,()=>actions.pause())
function enter(m){
  if(token||pending)return
  try{game.prepare()}catch(e){return toast(e.message)}
  if(!send({...m,gun:cfg.gun,name:cfg.name}))return toast('Waiting for the game server. Run npm start and open the server URL.')
  pending=true
}
function screen(s){
  $('#menu').hidden=s==='game';$('#game').hidden=s!=='game'
  $('#home').hidden=s!=='home';$('#room').hidden=s!=='room'
  $('nav').style.visibility=s==='home'?'visible':'hidden'
  if(s!=='game'&&active){active=false;game.stop();modal.close()}
}
function lobby(){
  screen('room')
  const me=room.people.find(p=>p.id===id),host=room.host===id
  const teams=['Tide','Ember'],team=room.mode===1
  const can=room.people.length>=2&&room.people.every(p=>p.online)&&(!team||new Set(room.people.map(p=>p.team)).size>1)
  $('#room').innerHTML=`<article><h2>${modes[room.mode].name}</h2><div class="row"><div class="roomcode">${room.code}</div>${btn('copy','Copy code')}${btn('invite','Invite')}</div>
  <div class="label">Pilots · ${room.people.length} / ${modes[room.mode].max}</div>
  ${room.people.map(p=>`<div class="person" style="border-color:${team&&p.team?'#ff825c':'var(--a)'}"><span>${p.name}${p.id===id?' (you)':''}</span><small>${p.online?(p.id===room.host?'Host · ':'')+(team?teams[p.team]+' · ':'')+guns[p.gun].name:'Reconnecting'}</small></div>`).join('')}
  ${team?'<div class="label">Choose squad</div>'+choices('team',teams,me.team):''}
  <div class="label">Weapon</div>${choices('gun',guns.map(g=>g.name),me.gun)}
  <div class="label">Arena · ${maps[room.map]}</div>${host?choices('map',maps,room.map):''}
  ${host?btn('start',can?'Start match':room.people.length<2?'Waiting for a friend':room.people.some(p=>!p.online)?'Reconnecting':'Fill both squads','primary',can?'':'disabled'):'<p>Waiting for the host to start…</p>'}
  ${btn('leave','Leave room','text')}</article>`
}
function finish(m){
  const me=m.players.find(p=>p.id===id),win=m.winner===me.team
  const xp=me.k*10+(win?100:25)
  if(!result&&!room.solo){cfg.xp+=xp;cfg.rounds++;cfg.kills+=me.k;if(win)cfg.wins++;save()}
  result=m
  screen('room')
  beep(win?380:240,.7,win?960:70,.12)
  $('#room').innerHTML=`<article><div class="meta">${modes[room.mode].name} · ${room.solo?'Practice':'+'+xp+' XP'}</div><h2 style="margin-top:15px">${win?'Victory':m.winner===null?'Draw':'Defeat'}</h2><p>${room.mode===0?'Wave '+m.wave+' / 5 · ':''}Accuracy ${Math.round(100*me.hits/(me.shots||1))}%</p><div class="label">Pilot · Eliminations / Deaths</div>${m.players.sort((a,b)=>b.k-a.k).map(p=>`<div class="person"><span>${p.name}</span>${p.k} / ${p.d}</div>`).join('')}${room.host===id?btn('again',room.solo?'Play again':'Back to lobby','primary'):'<p>Waiting for the host to rematch…</p>'}${btn('leave','Exit to menu','text')}</article>`
}
function forget(){
  token='';room=null;id=null;result=null;pending=false;modal.close();screen('home')
}
function receive(m){
  if(m.t==='pong'){
    latency=Math.max(0,Date.now()-m.at);game.ping=latency
    $('#status').textContent='Online  ·  '+latency+' ms';$('#status').style.setProperty('--c','var(--a)');return
  }
  if(m.t==='error'){pending=false;if(m.expired)forget();toast(m.msg);return}
  if(m.t==='left')return forget()
  if(m.t==='welcome'){pending=false;id=m.id;token=m.token;modal.close();return}
  if(!token)return
  if(m.t==='room'){
    room=m
    if(m.phase==='lobby'){
      result=null;select(m.mode)
      if(!m.solo)lobby()
    }else if(m.phase==='live'&&!active){
      modal.close();screen('game');active=true;result=null
      game.start(id,m)
    }else if(m.phase==='over'&&result)finish(result)
  }
  if(m.t==='state'&&active)game.update(m)
  if(m.t==='signal'&&active)game.signal(m)
  if(m.t==='kill'&&active)game.kill(m)
  if(m.t==='over'&&!result)finish(m)
}
function connect(){
  socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/arena')
  socket.onopen=()=>{
    delay=0;send({t:'ping',at:Date.now()})
    if(token)send({t:'resume',token})
  }
  socket.onmessage=e=>receive(JSON.parse(e.data))
  socket.onclose=()=>{
    pending=false;$('#status').textContent='Reconnecting';$('#status').style.removeProperty('--c')
    if(active)game.lost=true
    setTimeout(connect,delay=Math.min(2500,delay+500))
  }
}
connect()
setInterval(()=>send({t:'ping',at:Date.now()}),3500)
async function copy(text){
  try{await navigator.clipboard.writeText(text);toast('Copied to clipboard')}
  catch{show('Copy invite',`<input readonly id="link"><p>Select and copy the text above.</p>`);$('#link').value=text;$('#link').select()}
}
const actions={
  profile,settings,career,help,loadout:arsenal,mode:select,prev:()=>select(mode-1),next:()=>select(mode+1),
  play:()=>modal.close(),close:()=>modal.close(),
  full:async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('Fullscreen unavailable in this browser.')}},
  sound:()=>{cfg.sound=!cfg.sound;save()},audio:()=>{actions.sound();settings()},calm:()=>{cfg.calm=!cfg.calm;save();settings()},
  pick:i=>{chosen(i);arsenal()},gun:chosen,team:i=>send({t:'team',team:i}),map:i=>send({t:'map',map:i}),
  create:()=>enter({t:'create',mode}),join:()=>join(),practice:()=>enter({t:'create',mode:0,solo:true}),
  start:()=>send({t:'start'}),again:()=>send({t:'again'}),leave:()=>{send({t:'leave'});forget()},
  copy:()=>copy(room.code),
  invite:async()=>{
    const url=location.origin+'/arena.html?join='+room.code
    if(['localhost','127.0.0.1','[::1]'].includes(location.hostname)){
      show('Invite a friend',`<p>Room ${room.code}</p><p>Open the “Same Wi-Fi” address printed by the server on your friend’s device, then enter this code. A localhost link only works on your device.</p>${btn('copy','Copy code','primary')}`);return
    }
    if(navigator.share)try{await navigator.share({title:'LightWars',text:'Join room '+room.code,url});return}catch(e){if(e.name==='AbortError')return}
    copy(url)
  },
  pause:()=>{
    if(!active)return
    game.menu=true;game.release()
    if(document.pointerLockElement)document.exitPointerLock()
    show('Match menu','<p>The match continues while this menu is open.</p>'+btn('resume','Resume','primary')+btn('settings','Settings','text')+btn('leave','Leave match','text'))
  },
  resume:()=>{modal.close();game.lock()}
}
function chosen(i){cfg.gun=i;save();if(room?.phase==='lobby')send({t:'gun',gun:i})}
modal.addEventListener('close',()=>{game.menu=false})
document.addEventListener('click',e=>{
  const target=e.target.closest('[data-action]')
  if(!target||target.disabled)return
  beep();actions[target.dataset.action]?.(Number(target.dataset.id))
})
addEventListener('keydown',e=>{
  if(active||modal.open||room)return
  if(e.key==='ArrowRight'||e.key==='ArrowLeft')select(mode+(e.key==='ArrowLeft'?-1:1))
})
const code=new URL(location.href).searchParams.get('join')
if(/^\d{5}$/.test(code)){join(code);history.replaceState(null,'','/')}

