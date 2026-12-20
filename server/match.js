import {guns,dist,eye,wall,forward,ray,move,clamp,layouts} from '../client/world.js'

const points=[[-7,-20],[7,20],[9,-20],[-9,20],[-20,-9],[20,9],[20,-10],[-20,10]]
export class Match {
  constructor(room,t){
    this.r=room
    this.players=room.people
    this.mode=room.mode
    this.map=room.map
    this.drones=[]
    this.shots=[]
    this.wave=0
    this.until=t+240000
    this.next=t+1800
    this.score=Array(8).fill(0)
    let n=0
    for(const p of this.players){
      if(this.mode!==1)p.team=this.mode===0?0:n
      Object.assign(p,{k:0,d:0,last:0,slot:n++,hits:0,shots:0})
      this.spawn(p,t,true)
    }
  }
  spawn(p,t,first=false){
    let options=points
    if(this.mode===1)options=points.filter((_,j)=>j%2===p.team)
    let point=this.mode===0?[p.slot===0?-7:7,-18]:options[this.mode===1?this.players.filter(q=>q.team===p.team&&q.slot<p.slot).length%4:p.slot%8]
    if(!first){
      const danger=[...this.players.filter(q=>q.team!==p.team && q.hp>0),...this.drones]
      const safe=([x,z])=>Math.min(100,...danger.map(q=>dist({x,z},q)))
      point=[...options].sort((a,b)=>safe(b)-safe(a))[0]
    }
    const [x,z]=point
    Object.assign(p,{x,z,y:0,v:0,a:Math.atan2(-x,-z),b:0,hp:100,ammo:guns[p.gun].mag,
      input:{},reload:0,shield:t+1600,hit:t,respawn:0})
  }
  nextWave(t){
    this.wave++
    this.next=0
    const count=(this.r.solo?1:2)+this.wave
    for(let i=0;i<count;i++){
      const boss=this.wave===5&&i===0
      const max=(boss?850:40+this.wave*10)*(this.r.solo?.8:1)
      this.drones.push({id:'d'+this.wave+'-'+i,x:(i-(count-1)/2)*5,z:6+(i%2)*5,
        y:5,a:Math.PI,hp:max,max,boss,phase:i*2.4,fire:t+2900+i*350})
    }
    for(const p of this.players)if(p.hp>0)p.hp=100
  }
  hit(p,q,damage,t){
    if(!q.hp || q.shield>t)return
    q.hp=Math.max(0,q.hp-damage)
    q.hit=t
    if(q.hp)return
    if(q.conn!==undefined){
      q.d++
      q.respawn=t+(this.mode?3000:5000)
      q.input={}
    }
    if(p.k!==undefined){p.k++;this.score[p.team]++}
    this.r.send({t:'kill',by:p.name||'Drone',who:q.name||(q.boss?'Warden':'Drone'),id:p.id,victim:q.id,x:q.x,y:q.y,z:q.z})
    if(this.mode && this.score[p.team]>=(this.mode===1?20:12))this.end(p.team)
    if(!this.mode && !this.players.some(q=>q.hp>0&&q.conn))this.end(-1)
  }
  shoot(p,t){
    const g=guns[p.gun]
    if(p.reload||t-p.last<g.gap-2||!p.ammo||!p.hp)return
    p.last=t;p.shield=0;p.ammo--;p.shots++
    if(!p.ammo)p.reload=t+g.reload
    const o=[p.x,p.y+eye,p.z],targets=this.mode?this.players:this.drones
    let damage=0,endpoint
    for(let i=0;i<(p.gun===2?8:1);i++){
      const v=forward(p.a+(i?Math.sin(i*2.4)*.052:0),p.b+(i?Math.cos(i*2.4)*.052:0))
      let range=wall(o,v,this.map),victim
      for(const q of targets){
        if(!q.hp||q.team===p.team||q.shield>t)continue
        const scale=q.boss?2:1
        const d=this.mode?ray(o,v,q.x,q.y+.96,q.z,.9,1.92,.9):
          ray(o,v,q.x,q.y,q.z,1.95*scale,1.1*scale,1.95*scale)
        if(d<range){victim=q;range=d}
      }
      if(!i)endpoint=o.map((n,k)=>n+range*v[k])
      if(victim){
        const amount=Math.min(victim.hp,g.damage)
        this.hit(p,victim,amount,t)
        damage+=amount
        if(this.done)break
      }
    }
    if(damage)p.hits++
    this.shots.push([p.id,o,endpoint,damage,p.gun])
  }
  drone(d,t,dt){
    const target=this.players.filter(p=>p.hp&&p.conn).sort((a,b)=>dist(a,d)-dist(b,d))[0]
    if(!target)return
    const gap=dist(d,target),angle=Math.atan2(target.x-d.x,target.z-d.z)
    d.a=angle
    const slide=Math.sin(t/1350+d.phase)*2.2,approach=clamp((gap-7)*.95,-2.4,4)
    d.x=clamp(d.x+dt*(Math.sin(angle)*approach+Math.cos(angle)*slide),-22,22)
    d.z=clamp(d.z+dt*(Math.cos(angle)*approach-Math.sin(angle)*slide),-22,22)
    let height=(d.boss?5:3.15)+Math.sin(t/800+d.phase)*.46
    for(const [x,z,w,l,h] of layouts[this.map])
      if(Math.abs(x-d.x)<w/2+1.3&&Math.abs(z-d.z)<l/2+1.3)height=Math.max(height,h+1.1)
    d.y+=(height-d.y)*dt*5
    if(t<d.fire||gap>21)return
    const o=[d.x,d.y,d.z],end=[target.x,target.y+1,target.z]
    const length=Math.hypot(gap,end[1]-d.y)
    if(wall(o,end.map((v,k)=>(v-o[k])/length),this.map)<length)return
    d.fire=t+(d.boss?1150:2850-this.wave*130)
    this.shots.push([d.id,o,end,0,-1])
    this.hit(d,target,d.boss?14:5+this.wave,t)
  }
  step(t,dt){
    if(this.done)return
    for(const p of this.players){
      if(!p.conn)continue
      if(!p.hp){if(p.respawn<=t)this.spawn(p,t);continue}
      if(t-p.hit>4900&&p.hp<100)p.hp=Math.min(100,p.hp+dt*13)
      if(p.reload&&t>=p.reload){p.ammo=guns[p.gun].mag;p.reload=0}
      const i=p.input
      if(i.at && t-i.at<400){
        move(p,i,dt,this.map)
        i.jump=false
        if(i.fire||i.tap){this.shoot(p,t);i.tap=false}
        if(this.done)return
      }
    }
    if(!this.mode){
      this.drones=this.drones.filter(d=>d.hp>0)
      if(!this.drones.length){
        if(this.wave===5)return this.end(0)
        if(!this.next)this.next=t+3500
        if(t>=this.next)this.nextWave(t)
      }
      for(const d of this.drones){this.drone(d,t,dt);if(this.done)return}
    }else if(t>=this.until){
      const best=Math.max(...this.score)
      this.end(this.score.filter(n=>n===best).length===1?this.score.indexOf(best):null)
    }
  }
  snapshot(t){
    const players=this.players.map(p=>({id:p.id,name:p.name,team:p.team,x:p.x,y:p.y,z:p.z,v:p.v,a:p.a,b:p.b,
      hp:Math.ceil(p.hp),ammo:p.ammo,gun:p.gun,k:p.k,d:p.d,online:!!p.conn,shield:p.shield>t,
      respawn:Math.max(0,p.respawn-t),reload:Math.max(0,p.reload-t)}))
    return {t:'state',players,drones:this.drones,shots:this.shots.splice(0),score:this.score,
      wave:this.wave,next:Math.max(0,this.next-t),time:Math.max(0,this.until-t)}
  }
  end(winner){
    if(this.done)return
    this.done=true
    this.r.phase='over'
    this.r.result={t:'over',winner,wave:this.wave,score:this.score,
      players:this.players.map(({id,name,k,d,hits,shots,team})=>({id,name,k,d,hits,shots,team}))}
    this.r.send(this.r.result)
  }
}
