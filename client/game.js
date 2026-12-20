import {move,dist,eye,wall,layouts,guns,clamp} from './world.js'
import {renderer} from './render.js'
const $=s=>document.querySelector(s),now=()=>performance.now()
const white='#f4fcff',mint='#64ffdf',red='#ff624e',black='#061521d9'
export class Game {
  constructor(cfg,send,sound,pause){
    Object.assign(this,{cfg,send,sound,pause,canvas:$('#world'),overlay:$('#overlay'),keys:new Set(),ping:0})
    this.ctx=this.overlay.getContext('2d')
    this.bind()
  }
  prepare(){this.draw??=renderer(this.canvas)}
  start(id,room){
    Object.assign(this,{id,room,active:true,menu:false,state:null,me:null,fx:{lines:[],sparks:[],bob:0,recoil:0,zoom:false},
      feed:[],last:now(),lastSend:0,hit:0,hurt:0,damage:0,lost:false,waiting:true,clock:0})
    this.mark=null;this.elim=0
    $('#signal').hidden=room.mode===2||room.solo
    this.release()
    this.frame()
  }
  stop(){
    this.active=false;cancelAnimationFrame(this.raf);this.release()
    if(document.pointerLockElement)document.exitPointerLock()
  }
  release(){
    this.keys.clear();this.firing=false;this.zoom=false;this.tap=this.jump=this.reload=false
    this.joy=[0,0];this.looking=null;this.stickId=null
    $('#stick b').style.transform=''
  }
  lock(){
    if(matchMedia('(pointer:coarse)').matches)return
    try{this.canvas.requestPointerLock()?.catch(()=>{})}catch{}
  }
  bind(){
    const ok=()=>this.active&&!this.menu
    const look=(dx,dy,touch=false)=>{
      if(!this.me||!ok())return
      const k=(touch?.005:.0026)*this.cfg.sensitivity*(this.zoom?.53:1)
      this.me.a+=dx*k;this.me.b=clamp(this.me.b-dy*k,-1.38,1.38)
    }
    addEventListener('keydown',e=>{
      if(!ok())return
      this.keys.add(e.code)
      if(['Space','Tab','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault()
      if(e.code==='Space'&&!e.repeat)this.jump=true
      if(e.code==='KeyQ'&&!e.repeat)this.send({t:'signal'})
      if(e.code==='KeyR')this.reload=true
      if(e.code==='KeyP'||(e.key==='Escape'&&!document.pointerLockElement))this.pause()
    })
    addEventListener('keyup',e=>this.keys.delete(e.code))
    addEventListener('blur',()=>this.release())
    document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement)this.release()})
    this.canvas.oncontextmenu=e=>e.preventDefault()
    this.canvas.onpointerdown=e=>{
      if(!ok())return
      if(e.pointerType==='mouse'){
        if(!document.pointerLockElement)this.lock()
        if(e.button===0)this.firing=this.tap=true
        if(e.button===2)this.zoom=true
      }
      this.canvas.setPointerCapture(e.pointerId);this.looking=e.pointerId;this.lx=e.clientX;this.ly=e.clientY
    }
    document.addEventListener('pointermove',e=>{
      if(!ok())return
      if(document.pointerLockElement&&e.pointerType==='mouse')look(e.movementX,e.movementY)
      else if(e.pointerId===this.looking){
        look(e.clientX-this.lx,e.clientY-this.ly,true);this.lx=e.clientX;this.ly=e.clientY
      }
      if(this.stickId===e.pointerId)this.stick(e)
    })
    for(const event of ['pointerup','pointercancel'])document.addEventListener(event,e=>{
      if(e.pointerId===this.looking)this.looking=null
      if(e.pointerType==='mouse'){if(e.button===0)this.firing=false;if(e.button===2)this.zoom=false}
      if(e.pointerId===this.fireId){this.firing=false;this.fireId=null}
      if(e.pointerId===this.stickId){this.stickId=null;this.joy=[0,0];$('#stick b').style.transform=''}
    })
    for(const k of ['stick','fire','zoom','reload','jump','signal'])$('#'+k).onpointerdown=e=>{
      if(!ok())return
      e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId)
      if(k==='stick'){this.stickId=e.pointerId;this.stick(e)}
      if(k==='fire'){this.firing=this.tap=true;this.fireId=this.looking=e.pointerId;this.lx=e.clientX;this.ly=e.clientY}
      if(k==='signal')this.send({t:'signal'})
      if(k==='zoom')this.zoom=!this.zoom
      if(k==='reload')this.reload=true
      if(k==='jump')this.jump=true
    }
  }
  stick(e){
    const r=$('#stick').getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2
    const n=Math.max(35,Math.hypot(x,y))
    this.joy=[x/n,-y/n];$('#stick b').style.transform=`translate(${x/n*35}px,${y/n*35}px)`
  }
  update(state){
    const p=state.players.find(q=>q.id===this.id)
    if(!p)return
    const t=now()
    this.lost=false
    if(!this.me||(!this.me.hp&&p.hp)||dist(this.me,p)>2.8){
      this.me={...p};this.offset=[0,0]
    }else{
      if(p.hp<this.me.hp){this.hurt=t;this.sound(155,.18,45,.11,'triangle')}
      const {x,z,a,b}=this.me
      this.offset=[p.x-x,p.z-z]
      Object.assign(this.me,p,{x,z,a,b})
    }
    for(const q of [...state.drones,...state.players]){
      const old=this.state?.players.find(v=>v.id===q.id)||this.state?.drones.find(v=>v.id===q.id)
      if(old&&dist(old,q)<3){
        q.walk=dist(old,q)>.04;q.dest=[q.x,q.y,q.z]
        q.x=old.x;q.y=old.y;q.z=old.z
      }
    }
    for(const [id,from,to,damage,gun] of state.shots){
      let col=gun===-1?red:guns[gun].color
      if(id===this.id){
        this.fx.recoil=this.cfg.calm?.26:1
        this.sound([320,490,185][gun],.13,51,.075,'triangle')
        if(damage){this.hit=t;this.damage=damage;this.sound(900,.1,1400,.035)}
        from[0]+=Math.cos(p.a)*.23+Math.sin(p.a)*.7
        from[2]+=-Math.sin(p.a)*.23+Math.cos(p.a)*.7
        from[1]-=.2
      }else if(Math.hypot(from[0]-p.x,from[2]-p.z)<20)this.sound(170,.085,70,.02,'triangle')
      this.fx.lines.push({from,to,col,w:.021,until:t+95})
      this.burst(to,col,4)
    }
    this.state=state
  }
  burst(pos,col,n){
    for(let i=0;i<n;i++)this.fx.sparks.push({pos:[...pos],col:i%2?col:'#ffdd79',r:n>5?.12:.045,
      vel:[Math.random()*7-3.5,Math.random()*6,Math.random()*7-3.5],until:now()+Math.random()*360+120})
  }
  signal(m){
    this.mark={...m,until:now()+4500}
    this.sound(650,.24,1300,.06)
  }
  kill(m){
    this.feed.unshift({msg:m.by+'  ›  '+m.who,until:now()+3300})
    this.burst([m.x,m.y+.4,m.z],red,22)
    if(m.id===this.id){this.sound(450,.29,1500,.09);this.elim=now()+950}
  }
  frame(){
    if(!this.active)return
    this.raf=requestAnimationFrame(()=>this.frame())
    const p=this.me,t=now(),dt=Math.min(.06,(t-this.last)/1000)
    this.last=t
    if(!p)return
    const key=k=>+this.keys.has(k)
    const input={t:'input',a:p.a,b:p.b,r:clamp(key('KeyD')-key('KeyA')+this.joy[0],-1,1),
      f:clamp(key('KeyW')-key('KeyS')+this.joy[1],-1,1),fire:this.firing,tap:this.tap,jump:this.jump,
      run:!!(key('ShiftLeft')||key('ShiftRight')||Math.hypot(...this.joy)>.92),reload:this.reload}
    if(t-this.lastSend>29||this.tap||this.jump||this.reload){
      this.send(input);this.lastSend=t;this.jump=this.tap=this.reload=false
    }
    const moving=input.r||input.f
    if(p.hp){
      move(p,input,dt,this.room.map)
      const k=Math.min(1,dt*(moving?3:13))
      p.x+=this.offset[0]*k;p.z+=this.offset[1]*k
      this.offset[0]*=1-k;this.offset[1]*=1-k
    }
    for(const q of [...this.state.players,...this.state.drones])if(q.dest){
      for(const [i,k] of ['x','y','z'].entries())q[k]+=(q.dest[i]-q[k])*Math.min(1,dt*19)
    }
    const fx=this.fx
    fx.lines=fx.lines.filter(l=>l.until>t);fx.sparks=fx.sparks.filter(e=>e.until>t)
    for(const e of fx.sparks){e.vel[1]-=dt*13;for(let j=0;j<3;j++)e.pos[j]+=e.vel[j]*dt}
    this.clock+=dt*(input.run?15:10)
    fx.bob=moving&&!this.cfg.calm?Math.sin(this.clock):0;fx.zoom=this.zoom
    fx.recoil=Math.max(0,fx.recoil-dt*9)
    fx.reload=Math.sin(Math.PI*p.reload/guns[p.gun].reload)
    const w=innerWidth,h=innerHeight,scale=Math.min(this.cfg.quality,1920/w,1500/h)
    if(this.canvas.width!==Math.round(w*scale)||this.canvas.height!==Math.round(h*scale)){
      this.canvas.width=Math.round(w*scale);this.canvas.height=Math.round(h*scale)
    }
    const dpr=Math.min(2,devicePixelRatio)
    if(this.overlay.width!==Math.round(w*dpr)||this.overlay.height!==Math.round(h*dpr)){
      this.overlay.width=Math.round(w*dpr);this.overlay.height=Math.round(h*dpr)
    }
    this.ctx.setTransform(dpr,0,0,dpr,0,0)
    const project=this.draw(p,this.state,this.room.map,t,fx)
    this.hud(w,h,t,project)
  }
  hud(w,h,t,project){
    const c=this.ctx,s=this.state,p=this.me,mode=this.room.mode,cx=w/2,cy=h/2
    const rect=(x,y,a,b,col)=>{c.fillStyle=col;c.fillRect(x,y,a,b)}
    const text=(str,x,y,size=14,col=white,align='center',font='UI')=>{
      c.font=size+'px '+font;c.textAlign=align;c.fillStyle=col;c.shadowBlur=4;c.shadowColor='#031227';c.fillText(str,x,y);c.shadowBlur=0
    }
    c.clearRect(0,0,w,h)
    for(const q of [...s.players,...s.drones]){
      if(q.id===p.id||!q.hp)continue
      const ally=p.team===q.team,col=ally?mint:red
      const o=[p.x,p.y+eye,p.z],v=[q.x-p.x,q.y+(q.name?1:0)-o[1],q.z-p.z],len=Math.hypot(...v)||1
      if(!ally&&wall(o,v.map(n=>n/len),this.room.map)<len-.1)continue
      const pt=project(q.x,q.y+(q.name?2.2:q.boss?1.8:1),q.z)
      if(!pt)continue
      const x=pt[0]*w,y=pt[1]*h
      if(q.name||q.boss)text((q.name||'WARDEN')+(q.shield?' ◇':''),x,y-7,12,ally?mint:white)
      rect(x-25,y,50,5,black);rect(x-25,y,50*q.hp/(q.max||100),4,col)
    }
    if(this.hurt&&t-this.hurt<350&&!this.cfg.calm){
      const g=c.createRadialGradient(cx,cy,0,cx,cy,Math.hypot(cx,cy));g.addColorStop(.35,'transparent');g.addColorStop(.6,'#ff2e2177')
      rect(0,0,w,h,g)
    }
    const small=w<600||h<490,sz=small?76:124,k=sz/51
    c.save();c.translate(13+sz/2,14+sz/2);rect(-sz/2,-sz/2,sz,sz,black)
    for(const [x,z,a,b] of layouts[this.room.map])rect((x-a/2)*k,(-z-b/2)*k,a*k,b*k,'#839eac')
    for(const q of [...s.players,...s.drones]){
      if(!q.hp||q.id===p.id)continue
      if(q.name&&p.team!==q.team&&!this.fx.lines.some(l=>Math.hypot(l.from[0]-q.x,l.from[2]-q.z)<1))continue
      rect(q.x*k-2,-q.z*k-2,q.boss?7:4,q.boss?7:4,p.team===q.team?mint:red)
    }
    if(this.mark?.until>t){
      const m=this.mark,pt=project(m.x,m.y,m.z)
      rect(m.x*k-3,-m.z*k-3,6,6,'#ffe345')
      if(pt){
        text('◆ '+m.name,pt[0]*w-13-sz/2,pt[1]*h-14-sz/2,14,'#ffe345')
      }
    }
    c.translate(p.x*k,-p.z*k);c.rotate(p.a);c.beginPath();c.moveTo(0,-7);c.lineTo(5,5);c.lineTo(0,3);c.lineTo(-5,5);c.closePath();c.fillStyle=white;c.fill();c.restore()
    const clock=Math.ceil(s.time/1000)
    const title=!mode?'WAVE '+Math.max(1,s.wave)+' / 5':mode===1?'TIDE  '+s.score[0]+'   :   '+s.score[1]+'  EMBER':p.k+' / 12   •   FFA'
    rect(cx-78,14,156,54,black);text(title,cx,37,17,mint)
    text(!mode?(s.next?'Incoming in '+Math.ceil(s.next/1000)+'s':s.drones.length+' hostiles'):Math.floor(clock/60)+':'+String(clock%60).padStart(2,'0'),cx,56,12)
    if(!mode)for(const q of s.players)if(q.id!==p.id)text(q.name+'  '+(!q.online?'Reconnecting':q.hp?q.hp+' HP':'Back in '+Math.ceil(q.respawn/1000)+'s'),cx,88,13,mint)
    this.feed=this.feed.filter(f=>f.until>t)
    this.feed.slice(0,3).forEach((f,i)=>text(f.msg,w-16,(w<600?112:79)+i*18,12,white,'right'))
    const width=small?112:178,base=h-17
    rect(14,base-46,width+15,48,black);rect(22,base-10,width,6,'#455166');rect(22,base-10,width*p.hp/100,6,p.hp>30?mint:red)
    text('+ '+p.hp,22,base-16,25,white,'left','Display');text(p.shield?'SHIELD':'HP',width+19,base-18,11,mint,'right')
    rect(w-width-29,base-46,width+15,48,black)
    text(guns[p.gun].name.toUpperCase(),w-width-21,base-17,small?12:15,guns[p.gun].color,'left')
    text(p.ammo+' / '+guns[p.gun].mag,w-22,base-15,small?20:26,white,'right','Display')
    if(!small&&!matchMedia('(pointer:coarse)').matches){
      text(document.pointerLockElement?'R  Reload    •    Shift  Sprint    •    Q  Ping    •    Tab  Scores    •    P  Menu':'Click to capture mouse   •   WASD to move',cx,h-25,12)
    }
    if(p.reload)text('RELOADING',cx,cy+55,12,mint)
    if(this.elim>t)text('ELIMINATION',cx,cy-74,22,mint,'center','Display')
    if(this.hit&&t-this.hit<370)text('+'+Math.round(this.damage),cx+30,cy-26,16,'#ffed8e')
    c.save();c.translate(cx,cy)
    for(let j=0;j<4;j++){
      rect(6,-1.5,10,3,black);rect(6,-1,9,2,white)
      if(this.hit&&t-this.hit<200){c.rotate(Math.PI/4);rect(7,-1,11,2,red);c.rotate(-Math.PI/4)}
      c.rotate(Math.PI/2)
    }
    rect(-1,-1,2,2,white);c.restore()
    if(!p.hp||this.lost){
      rect(0,0,w,h,'#03102288');text(this.lost?'RECONNECTING':'RESPAWN IN '+Math.ceil(p.respawn/1000),cx,cy,36,white,'center','Display')
    }
    if(this.keys.has('Tab')){
      const sorted=[...s.players].sort((a,b)=>b.k-a.k)
      rect(cx-145,cy-116,290,60+sorted.length*26,black)
      text('PILOT                         K / D',cx,cy-87,15,mint)
      sorted.forEach((q,i)=>{text(q.name,cx-120,cy-56+26*i,15,q.team===p.team?mint:white,'left');text(q.k+' / '+q.d,cx+119,cy-56+26*i,15,white,'right')})
    }
  }
}
