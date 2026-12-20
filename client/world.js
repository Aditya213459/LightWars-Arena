// Metres. Y is vertical, positive yaw turns from +Z toward +X.
export const guns=[
  {name:'Pulse',class:'Pulse carbine',damage:25,gap:200,mag:18,reload:1250,color:'#53f5ec'},
  {name:'Rapid',class:'Auto repeater',damage:12,gap:85,mag:36,reload:1680,color:'#ffbd51'},
  {name:'Scatter',class:'Arc shotgun',damage:14,gap:700,mag:6,reload:1900,color:'#d091ff'}
]
export const modes=[
  {name:'Drone Hunt',label:'Co-op',size:'2 players',max:2,desc:'Team up with a friend, survive five drone waves and destroy the Warden.'},
  {name:'Team Clash',label:'Team PvP',size:'2–8 players',max:8,desc:'Pick a side and take control of the arena. First squad to 20 eliminations wins.'},
  {name:'Free for All',label:'Solo PvP',size:'2–8 players',max:8,desc:'Every pilot for themselves. Race to 12 eliminations before time runs out.'}
]
export const clamp=(v,l,h)=>Math.min(h,Math.max(l,v))
export const edge=24, eye=1.52
export const maps=['Skyline','Crossfire']
// Each solid stores centre x/z, width, depth and height.
export const layouts=[
  [[-8,-7,5,3,3],[8,7,5,3,3],[-8,7,3,5,2.4],[8,-7,3,5,2.4],
   [-16,0,3,8,4],[16,0,3,8,4],[-2,0,4,3,2.7],[3,1,2,2,1],
   [-15,-14,4,2,1],[15,14,4,2,1],[-14,15,3,3,3],[14,-15,3,3,3],
   [0,-14,6,1.6,1],[0,14,6,1.6,1],[-4,19,2,2,2.3],[4,-19,2,2,2.3]],
  [[0,0,5,5,4],[-12,0,6,2,1],[12,0,6,2,1],[0,-12,2,6,1],[0,12,2,6,1],
   ...[-1,1].flatMap(i=>[-1,1].flatMap(j=>[[i*10,j*10,7,2,3],[i*10,j*6,2,6,3],
   [i*17,j*15,2.5,2.5,2],[i*5,j*17,3,2,1],[i*18,j*4,2,4,2.4]]))]
]
export const forward=(a,b=0)=>[Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)]
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export function move(p,i,dt,map){
  const s=Math.sin(p.a), c=Math.cos(p.a)
  const speed=(i.run?8.6:5.9)*dt/Math.max(1,Math.hypot(i.f,i.r))
  let x=clamp(p.x+(i.f*s+i.r*c)*speed,-23.5,23.5)
  let z=clamp(p.z+(i.f*c-i.r*s)*speed,-23.5,23.5)
  let floor=0
  for(const [cx,cz,w,d,h] of layouts[map]){
    const rx=w/2+.36,rz=d/2+.36
    if(p.y>=h-.001)continue
    if(Math.abs(x-cx)<rx && Math.abs(p.z-cz)<rz)x=p.x
    if(Math.abs(x-cx)<rx && Math.abs(z-cz)<rz)z=p.z
  }
  for(const [cx,cz,w,d,h] of layouts[map])
    if(Math.abs(x-cx)<w/2+.36 && Math.abs(z-cz)<d/2+.36)floor=Math.max(floor,h)
  if(i.jump && p.y<=floor && p.v===0)p.v=7.5
  p.x=x;p.z=z;p.v-=21*dt;p.y+=p.v*dt
  if(p.y<=floor){p.y=floor;p.v=0}
}
// Slab intersection. Return the nearest positive distance on the ray.
export function ray(o,v,x,y,z,w,h,d){
  const b=[x,y,z],e=[w/2,h/2,d/2]
  let low=0,high=Infinity
  for(let k=0;k<3;k++){
    const t=b[k]-o[k]
    if(Math.abs(v[k])<1e-7){if(Math.abs(t)>e[k])return Infinity;continue}
    const l=(t-e[k])/v[k],r=(t+e[k])/v[k]
    low=Math.max(low,Math.min(l,r));high=Math.min(high,Math.max(l,r))
    if(high<low)return Infinity
  }
  return low
}
export function wall(o,v,map){
  let t=75
  for(const [x,z,w,d,h] of layouts[map])t=Math.min(t,ray(o,v,x,h/2,z,w,h,d))
  if(v[1]<0)t=Math.min(t,-o[1]/v[1])
  for(const k of [0,2])if(v[k])t=Math.min(t,(Math.sign(v[k])*edge-o[k])/v[k])
  return t
}
