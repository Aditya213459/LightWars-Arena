// Vector airframe in local coordinates, shared by the hangar and the live camera.
export function drone(c,x,y,r,t,boss=false,bank=0,charge=0){
  c.save()
  c.translate(x,y);c.rotate(bank);c.scale(r/100,r/100)
  const glow=charge>.55?'#ff522e':boss?'#ffac32':'#caff43'
  const metal=c.createLinearGradient(0,-43,0,44)
  ;['#fff','#c4cde8','#737fae','#303453','#181832'].forEach((k,i)=>metal.addColorStop(i/4,k))
  function panel(fill,...points){
    c.fillStyle=fill;c.beginPath();c.moveTo(points[0],points[1])
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
    c.closePath();c.fill()
  }
  function oval(x,y,w,h,color){
    c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fillStyle=color;c.fill()
  }
  const black='#111427',ink='#25284a'
  for(const side of [-1,1]){
    c.save();c.scale(side,1)
    panel(black,20,-7,91,-26,82,10,45,22,24,15)
    panel(metal,36,-6,62,-42,91,-43,81,-8,51,7)
    panel('#edf4ff',52,-29,64,-45,96,-47,89,-42)
    panel(ink,62,-24,82,-29,76,-15,58,-7)
    panel(glow,70,-20,79,-23,75,-16,66,-13)
    panel(black,21,26,46,30,32,58,23,59,32,35)
    if(boss)panel(glow,35,-21,62,-78,74,-83,61,-21)
    oval(82,-46,34,11,black);oval(82,-50,35,10,'#bec7ea');oval(82,-50,31,8,ink)
    const spin=Math.cos(t*.038)*26
    oval(82+spin,-51,7,2,glow);oval(82-spin,-49,7,2,glow)
    oval(82,-51,10,4,'#828cb5');oval(82,-53,7,3,'white')
    c.restore()
  }
  panel(black,-56,-18,-28,-41,28,-41,56,-18,44,23,25,43,-25,43,-44,23)
  panel(metal,-56,-18,-26,-45,26,-45,56,-18,35,22,0,36,-35,22)
  panel('#f1f6ff',-55,-18,-27,-45,26,-45,43,-30,6,-34,-30,-28)
  panel(boss?'#fa5829':'#6b55ff',-16,-45,12,-45,24,-31,1,-31)
  panel(black,-52,-13,-22,-21,24,-21,52,-13,41,11,0,27,-41,11)
  for(const i of [-1,1])oval(i*37,-4,8,3,glow)
  oval(0,5,29,29,ink);oval(0,4,26,26,black)
  c.shadowColor=glow;c.shadowBlur=Math.min(r*.13,30)
  oval(0,4,20,20,glow);c.shadowBlur=0
  oval(0,4,15,15,black);oval(0,4,8,8,glow);oval(-6,-3,4,4,'white')
  c.restore()
}
export function fit(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight,k=Math.min(2,devicePixelRatio||1)
  if(canvas.width!==Math.round(w*k)||canvas.height!==Math.round(h*k)){
    canvas.width=Math.round(w*k);canvas.height=Math.round(h*k)
  }
  const c=canvas.getContext('2d')
  c.setTransform(k,0,0,k,0,0);c.clearRect(0,0,w,h)
  return {c,w,h}
}
export function paintPoster(canvas,t){
  const {c,w,h}=fit(canvas),r=Math.min(w*.335,h*.38)
  c.translate(w*.5,h*.398)
  c.save();c.rotate(-.25)
  for(let i=0;i<3;i++){
    c.beginPath();c.ellipse(0,0,r*(1.17+i*.33),r*(.65+i*.29),0,0,Math.PI*2)
    c.strokeStyle='#ffffff55';c.lineWidth=i===0?2:1;c.stroke()
  }
  c.fillStyle='#edfffa'
  for(let j=0;j<48;j++){
    const px=((j*37.3+t*.023)%(w*1.4))-w*.7,py=((j*79.3)%(h*1.4))-h*.7
    c.globalAlpha=.2+(j%4)*.13;c.fillRect(px,py,j%8?2:37,j%3?1:3)
  }
  c.restore()
  drone(c,0,Math.sin(t*.002)*5,r,t,false,-.135+.04*Math.cos(t*.002))
}
