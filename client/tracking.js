export const markers=[
  ['Coral','#ff293d',356],['Azure','#195aff',223],
  ['Green','#00d55a',145],['Gold','#ffcb00',48]
]
export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const rad=Math.PI/180

// Rear camera looks down the negative device Z axis. Heading is derived
// from the view direction so the same anchor works in either orientation.
export function pose({alpha,beta,gamma},rotation=0){
  if(![alpha,beta,gamma].every(Number.isFinite))return null
  const a=alpha*rad,b=beta*rad,g=gamma*rad
  const x=-Math.cos(a)*Math.sin(g)-Math.sin(a)*Math.sin(b)*Math.cos(g)
  const y=Math.cos(a)*Math.sin(b)*Math.cos(g)-Math.sin(a)*Math.sin(g)
  const z=-Math.cos(b)*Math.cos(g)
  if(Math.hypot(x,y)<.08)return null
  return {a:Math.atan2(x,y),b:Math.asin(z),
    roll:wrap(Math.atan2(-Math.cos(b)*Math.sin(g),Math.sin(b))-rotation*rad)}
}
export function project(d,aim,f){
  const delta=d.a-aim.a
  const x=Math.sin(delta)*Math.cos(d.b),z=Math.cos(delta)*Math.cos(d.b),y=Math.sin(d.b)
  const up=y*Math.cos(aim.b)-z*Math.sin(aim.b),depth=z*Math.cos(aim.b)+y*Math.sin(aim.b)
  const scale=f/Math.max(.04,depth),c=Math.cos(aim.roll),s=Math.sin(aim.roll)
  return {x:(c*x+s*up)*scale,y:(s*x-c*up)*scale,depth,r:scale*Math.tan(d.radius)}
}
function classify(r,g,b){
  const high=Math.max(r,g,b),low=Math.min(r,g,b),diff=high-low
  if(high<75||diff<high*.43)return -1
  const hue=60*(high===r?(g-b)/diff:high===g?2+(b-r)/diff:4+(r-g)/diff)
  return markers.findIndex(m=>Math.abs(wrap((hue-m[2])*rad))<rad*23)
}
// 64x64 crop. Require a saturated centre and a dark surround on all sides
// so a large patch of plain colour alone does not count as a target.
export function scan(data){
  const idx=(x,y)=>(y*64+x)*4
  const votes=[0,0,0,0]
  for(let y=30;y<=34;y++)for(let x=30;x<=34;x++){
    const i=idx(x,y),m=classify(data[i],data[i+1],data[i+2])
    if(m>=0)votes[m]++
  }
  const winner=votes.findIndex(n=>n>=18)
  if(winner<0)return -1
  const center=idx(32,32),limit=Math.max(...data.slice(center,center+3))*.53
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
    let dark=0
    for(let j=3;j<32;j++){
      const i=idx(32+j*dx,32+j*dy)
      dark=Math.max(data[i],data[i+1],data[i+2])<limit?dark+1:0
      if(dark===2)break
    }
    if(dark<2)return -1
  }
  return winner
}
