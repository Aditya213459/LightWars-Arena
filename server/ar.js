import {Match} from './match.js'
import {guns} from '../client/world.js'

// Both phones play in the same angular coordinate system, relative to their
// calibrated forward directions. No camera frames or location data are needed.
export class ARMatch extends Match {
  nextWave(t){
    super.nextWave(t)
    for(const [index,d] of this.drones.entries()){
      d.index=index
      if(d.boss)d.max=d.hp=this.r.solo?325:550
      d.center=(index-(this.drones.length-1)/2)*(.34+.055*this.wave)
      d.radius=d.boss?.162:.096
      d.fire+=1000
    }
  }
  drone(d,t){
    const u=t/1000
    d.a=d.center+Math.sin(u*.79+d.phase)*.16
    d.b=.21*Math.sin(u*.88+d.phase)+.055*Math.cos(u*1.5+d.phase)
    d.charge=Math.max(0,1-(d.fire-t)/1200)
    if(t<d.fire)return
    const alive=this.players.filter(p=>p.conn&&p.hp)
    if(!alive.length)return this.end(-1)
    const q=alive[(d.index+(d.burst||0))%alive.length]
    d.burst=(d.burst||0)+1
    d.fire=t+(d.boss?2700:5200-this.wave*170)
    this.shots.push([d.id,q.id,0])
    this.hit(d,q,d.boss?9:(this.r.solo?4:6),t)
  }
  shoot(p,t){
    const g=guns[p.gun]
    if(!p.ammo||p.reload||t-p.last<g.gap-2)return
    p.last=t;p.shield=0;p.shots++
    if(!--p.ammo)p.reload=t+g.reload
    let target
    if(this.mode){
      target=this.players.find(q=>q.conn&&q.hp&&q.team!==p.team&&q.color===p.input.marker&&q.shield<=t)
    }else{
      let best=Infinity
      for(const d of this.drones){
        if(!d.hp)continue
        const dot=Math.sin(p.b)*Math.sin(d.b)+Math.cos(p.b)*Math.cos(d.b)*Math.cos(p.a-d.a)
        const gap=Math.acos(Math.min(1,Math.max(-1,dot)))
        if(gap<best&&gap<d.radius+(p.gun===2?.05:0)){best=gap;target=d}
      }
    }
    const dmg=target?Math.min(target.hp,p.gun===2?70:g.damage):0
    this.shots.push([p.id,target?.id,dmg])
    if(dmg){
      p.hits++
      this.hit(p,target,dmg,t)
      if(!this.mode&&!target.hp)p.hp=Math.min(100,p.hp+8)
    }
  }
}
