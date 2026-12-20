// Lightweight WebGL renderer. Static scenery, actors and the view model are
// batched separately. No external textures, shaders or downloads are needed.
import {layouts,eye,guns} from './world.js'
const vertex=`
attribute vec3 pos, tint;
uniform vec3 camera;
uniform vec4 angle;
uniform vec2 lens;
varying vec3 rgb;
varying float depth;
void main(){
 vec3 p=pos-camera;
 float z=dot(p.xz,angle.xy);
 float x=dot(p.xz,vec2(angle.y,-angle.x));
 float y=p.y*angle.w-z*angle.z;
 z=z*angle.w+p.y*angle.z;
 gl_Position=vec4(x*lens.x,y*lens.y,z*1.0006-.08,z);
 rgb=tint;
 depth=z;
}`
const fragment=`
precision mediump float;
varying vec3 rgb;
varying float depth;
uniform vec3 mist;
void main(){gl_FragColor=vec4(mix(rgb,mist,smoothstep(11.,104.,depth)*.95),1.);}`
const skyVS=`
attribute vec2 pos;
varying vec2 uv;
void main(){uv=pos;gl_Position=vec4(pos,1.,1.);}`
const skyFS=`
precision mediump float;
varying vec2 uv;
uniform vec4 angle;
uniform vec2 lens;
uniform vec3 mist;
void main(){
 vec2 p=uv/lens;
 float z=angle.w-p.y*angle.z;
 vec3 v=normalize(vec3(p.x*angle.y+z*angle.x,p.y*angle.w+angle.z,z*angle.y-p.x*angle.x));
 float d=distance(v,normalize(vec3(.45,.38,1.)));
 vec3 top=mix(vec3(.022,.40,.62),vec3(.20,.12,.41),step(mist.b,mist.r));
 vec3 color=mix(mist,top,smoothstep(-.04,.85,v.y));
 float wave=sin(v.x*11.+v.z*4.)*.017+sin(v.x*5.+v.z*5.)*.03;
 float clouds=(1.-smoothstep(.003,.045,abs(v.y-.23-wave)))*smoothstep(-.2,.7,v.z+v.x);
 float streaks=(1.-smoothstep(.0,.013,abs(v.y-.30-wave*.8)))*smoothstep(.0,.8,v.x);
 color=mix(color,vec3(.95,1.,1.),clouds*.48+streaks*.63);
 color+=vec3(.33,.20,.07)*pow(max(0.,1.-d),4.);
 color=mix(color,vec3(1.,.99,.84),1.-smoothstep(.149,.153,d));
 gl_FragColor=vec4(color,1.);
}`
const colors=new Map()
function rgb(c){
  if(!colors.has(c))colors.set(c,[parseInt(c.slice(1,3),16)/255,parseInt(c.slice(3,5),16)/255,parseInt(c.slice(5,7),16)/255])
  return colors.get(c)
}
const faces=[[0,1,3,2,.8],[4,5,7,6,.95],[0,2,6,4,.64],[1,3,7,5,.88],[0,1,5,4,.53],[2,3,7,6,1.08]]
class Mesh {
  constructor(){this.data=[];this.at()}
  at(x=0,y=0,z=0,a=0,scale=1){this.x=x;this.y=y;this.z=z;this.s=Math.sin(a)*scale;this.c=Math.cos(a)*scale;this.scale=scale}
  point(x,y,z){return [this.x+x*this.c+z*this.s,this.y+y*this.scale,this.z+z*this.c-x*this.s]}
  quad(a,b,c,d,col,shade=1){
    const [r,g,l]=rgb(col)
    for(const v of [a,b,c,a,c,d])this.data.push(v[0],v[1],v[2],r*shade,g*shade,l*shade)
  }
  box(x,y,z,w,h,d,col,tilt=0,taper=1){
    const vs=[]
    for(let k=0;k<8;k++){
      const sign=k&2?1:-1
      vs.push(this.point(x+((k&1)?.5:-.5)*w*(sign>0?taper:1)+tilt*sign/2,y+sign*h/2,z+((k&4)?.5:-.5)*d))
    }
    for(const [a,b,c,e,f] of faces)this.quad(vs[a],vs[b],vs[c],vs[e],col,f)
  }
  beam(from,to,col,w=.025){
    for(let k=0;k<3;k++){
      const a=[...from],b=[...to],c=[...to],d=[...from]
      a[k]-=w;b[k]-=w;c[k]+=w;d[k]+=w
      this.quad(a,b,c,d,col)
    }
  }
}
const deep='#172336',mid='#435871',light='#e4f3f1',teal='#1ce9dc',red='#ff5236',gold='#ffbc42'
function scenery(map){
  const m=new Mesh(),box=m.box.bind(m)
  const accent=map?'#ff7d36':'#0aafb6'
  let seed=50
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  // Distant ridges, communications masts and stepped towers.
  for(let i=0;i<80;i++){
    const a=i*2.4,r=55+rand()*40,h=12+rand()*36,w=7+rand()*18
    m.at(Math.sin(a)*r,-10,Math.cos(a)*r,a)
    box(0,h/2,0,w,h,w*.7,'#5a8ea1',rand()*8,.02)
    box(0,h*.91,0,w*.19,h*.18,w*.705,'#d0e9ed',0,.05)
  }
  for(let i=0;i<46;i++){
    const a=6.283*i/46,r=37+rand()*18,h=2+Math.pow(rand(),2)*22,w=3+rand()*6
    m.at(Math.sin(a)*r,0,Math.cos(a)*r,a)
    box(0,h/2-8,0,w,h+16,w,rand()<.6?'#4d7086':'#86a3b3')
    box(w*.26,h/2,0,w*.25,h+4,w*1.05,mid)
    for(let j=0;j<5;j++)box(-w*.21,h-1-j*1.3,-w*.502,w*.5,.36,.08,j===0?teal:deep)
    if(i%3===0){
      box(0,h+2,0,.24,6,.24,deep);box(0,h+5,0,.33,.42,.33,red)
      box(0,h-.4,0,w*1.1,.65,w*1.1,light)
    }
  }
  m.at()
  box(0,-.13,0,48,.25,48,'#7792a2')
  for(let i=-6;i<6;i++)for(let j=-6;j<6;j++){
    const x=i*4+2,z=j*4+2
    box(x,-.05,z,3.967,.1,3.967,rand()<.3?'#a4b8c2':'#aabec9')
    if(i%3===0)box(x+1.74,.003,z,.08,.005,1.7,'#8198a5')
  }
  for(let i=0;i<4;i++){
    m.at(0,0,0,i*Math.PI/2)
    box(0,.58,24,48,1.16,.38,deep)
    box(0,1.15,24,48,.1,.44,teal)
    box(0,0,22.7,45,.02,.14,light)
    box(0,0,21.8,43,.018,.3,mid)
    for(let k=-21;k<=21;k+=6){
      box(k,.57,23.74,5.83,.93,.26,'#7e9ba8')
      box(k,.9,23.58,5.83,.25,.1,i%2?accent:gold)
      box(k-2.87,1.15,23.86,.23,2.3,.55,mid)
      box(k-2.87,2.3,23.86,.24,.12,.56,red)
      for(let j=0;j<3;j++)box(k+j*.45,.014,21.8,.22,.012,.3,gold)
    }
    for(let s of [-1,1]){
      box(s*12.4,.009,11,.14,.012,20,light)
      box(s*12.7,.009,11,.09,.012,20,accent)
      for(let j=0;j<8;j++)box(s*11.9,.009,j*2.5+2,.35,.012,.1,light)
      box(s*19,3.9,24.5,1.6,7.8,1.5,mid)
      box(s*19,6,23.7,1,3,.2,i%2?gold:teal)
      box(s*19,7.8,24.5,1.8,.3,2,deep)
      box(s*19,9,24.5,.1,3,.1,deep)
    }
  }
  m.at()
  for(const [x,z,w,d,h] of layouts[map]){
    // Projected ground shadow and layered armour panels.
    const pts=[[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2],[x-w/2,z-d/2]]
    const sh=pts.map(([a,b])=>[a-h*.65,.031,b-h*.46])
    m.quad(...sh,'#60758b')
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      m.quad([pts[i][0],.031,pts[i][1]],[pts[j][0],.031,pts[j][1]],sh[j],sh[i],'#60758b')
    }
    box(x,h/2,z,w,h,d,deep)
    box(x,h*.53,z,w+.03,h*.73,d+.03,h>2?'#cfdbd9':'#5c758c')
    box(x,h*.73,z,w+.05,h*.17,d+.05,h<2?gold:accent)
    box(x,h-.05,z,w+.06,.1,d+.06,'#eaf2f2')
    for(const s of [-1,1])for(const k of [-1,1])
      box(x+s*(w/2-.09),h/2,z+k*(d/2-.09),.25,h,.25,mid)
    for(let i=0;i<4;i++){
      m.at(x,0,z,i*Math.PI/2)
      const l=i%2?d:w,f=(i%2?w:d)/2+.04
      for(let j=0;j<3;j++)box(-l*.32+j*.14,h*.39,f,.08,h*.18,.02,deep,.065)
      box(l*.23,h*.72,f,.38,.08,.035,'#f3ffdf')
      if(l>3)box(.1,h*.53,f,.065,h*.72,.028,mid)
    }
    m.at()
  }
  return m
}
function shadow(m,x,z,r){
  m.at(x,.035,z)
  for(let i=0;i<12;i++){
    const a=Math.PI*i/6,b=a+Math.PI/6
    m.quad(m.point(0,0,0),m.point(Math.sin(a)*r,0,Math.cos(a)*r*.67),m.point(Math.sin(b)*r,0,Math.cos(b)*r*.67),m.point(0,0,0),'#5c7080')
  }
}
function pilot(m,p,friend,t){
  shadow(m,p.x,p.z,.57)
  const team=friend?teal:red
  const b=m.box.bind(m)
  m.at(p.x,p.y,p.z,p.a)
  const gait=p.walk?Math.sin(t*.014)*.19:0
  for(const s of [-1,1]){
    b(.175*s,.43,s*gait,.25,.7,.29,deep,s*.05)
    b(.175*s,.12,s*gait+.05,.28,.21,.42,mid)
    b(.175*s,.47,s*gait+.13,.23,.25,.1,light)
    b(.39*s,1.26,.12,.22,.3,.41,team,s*.09)
    b(.38*s,1.15,.32,.19,.21,.4,deep)
  }
  b(0,1,0,.5,.52,.36,deep,0,1.22)
  b(0,1.24,0,.57,.43,.45,light,0,1.23)
  b(0,1.19,0,.58,.14,.49,team)
  b(0,1.4,-.025,.58,.13,.52,team)
  b(0,1.68,0,.42,.45,.43,deep,0,1.16)
  b(0,1.81,0,.52,.19,.47,light,0,.83)
  b(0,1.68,.218,.47,.1,.06,team)
  b(0,1.63,-.222,.38,.09,.06,team)
  b(-.25,1.35,.57,.18,.22,.86,deep)
  b(-.25,1.37,.84,.16,.12,.36,team)
}
function drone(m,d,t){
  shadow(m,d.x,d.z,d.boss?1.7:.88)
  m.at(d.x,d.y,d.z,d.a,d.boss?2:1)
  const b=m.box.bind(m)
  b(0,0,0,.85,.85,.82,deep,0,1.3)
  b(0,.35,0,1.16,.31,.84,d.boss?gold:mid,0,.75)
  for(const s of [-1,1]){
    b(s*.81,.1,-.08,.66,.29,.72,deep,s*.4,.85)
    b(s*1.05,.29,-.13,.33,.13,.77,light,s*.2)
    b(s*1.18,.31,-.24,.52,.085,.48,deep,s*.27,.84)
    b(s*1.33,.38,-.27,.24,.032,.37,red,s*.06)
    b(s*.83,-.15,0,.28,.25,.52,mid)
    b(s*.83,-.32,0,.19,.13+Math.sin(t*.03)*.06,.32,gold)
    b(s*.36,-.44,0,.13,.38,.53,deep,s*.18)
  }
  b(0,0,.44,.62,.54,.16,'#6d1625')
  b(0,0,.54,.46,.4,.1,red)
  b(0,0,.6,.27,.25,.05,'#ffffbd')
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6+t*.001
    b(Math.cos(a)*.346,Math.sin(a)*.346,.525,.05,.05,.05,red)
  }
}
function blaster(m,g,t,bob,recoil,reload,zoom){
  const color=guns[g].color,b=m.box.bind(m)
  m.at((zoom?0:.32)+bob*.01,-.285+Math.abs(bob)*.009-reload*.28+recoil*.018,.47-recoil*.077,zoom?0:-.12,.84)
  b(0,-.075,.07,.161,.18,.66,deep)
  b(0,.01,.08,.15,.115,.59,mid)
  b(0,.038,.14,.127,.087,.56,light)
  b(0,.046,-.1,.17,.095,.15,deep)
  b(0,.04,-.178,.115,.022,.01,color)
  b(0,.109,.02,.112,.045,.135,deep)
  b(0,.13,.02,.056,.016,.09,color)
  b(0,.018,.47,.109,.117,.34,deep)
  for(let s of [-1,1]){
    b(.085*s,-.03,.07,.045,.129,.41,light,s*.026)
    b(.108*s,-.026,.09,.015,.027,.31,color)
    b(.06*s,.04,-.184,.022,.085,.017,mid)
    b(.077*s,.13,.02,.023,.105,.11,mid,s*.014)
    if(g===2)b(.073*s,.024,.47,.08,.08,.32,mid)
  }
  for(let j=0;j<5;j++)b(0,.085,.14+j*.05,.115,.018,.021,g===1?gold:deep)
  b(-.12,-.174,.291,.13,.15,.18,mid,-.08)
  b(-.202,-.212,.14,.149,.131,.33,deep,.043)
  b(-.212,-.197,.12,.14,.12,.23,light,.024)
  if(recoil>.6)b(0,.02,.686,.12,.12,.18,color,0,.1)
}
export function renderer(canvas){
  const gl=canvas.getContext('webgl',{alpha:false,antialias:true,powerPreference:'high-performance'})
  if(!gl)throw Error('Enable WebGL or hardware acceleration to play the 3D arena.')
  function program(v,f){
    const p=gl.createProgram()
    for(const [type,src] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
      const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s)
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
      gl.attachShader(p,s)
    }
    gl.bindAttribLocation(p,0,'pos');gl.bindAttribLocation(p,1,'tint')
    gl.linkProgram(p)
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p))
    return p
  }
  const model=program(vertex,fragment),sky=program(skyVS,skyFS)
  function load(data,buffer){
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW)
  }
  const bg=gl.createBuffer(),scene=gl.createBuffer(),live=gl.createBuffer()
  load([-1,-1,-1,3,3,-1],bg)
  let count,lastMap
  return function draw(view,state,map,t,fx){
    const aspect=canvas.width/canvas.height,lens=(fx.zoom?2.25:1.32)*Math.min(1,aspect/.85)
    const a=view.a,b=view.b+fx.recoil*.01,s=Math.sin(a),c=Math.cos(a),u=Math.sin(b),v=Math.cos(b)
    const cam=[view.x,view.y+eye+fx.bob*.026,view.z]
    function uniforms(p){
      gl.useProgram(p)
      gl.uniform4f(gl.getUniformLocation(p,'angle'),s,c,u,v)
      gl.uniform2f(gl.getUniformLocation(p,'lens'),lens/aspect,lens)
      gl.uniform3fv(gl.getUniformLocation(p,'mist'),map?[1,.69,.59]:[.8,.99,1])
    }
    gl.viewport(0,0,canvas.width,canvas.height)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.disable(gl.DEPTH_TEST)
    uniforms(sky);gl.bindBuffer(gl.ARRAY_BUFFER,bg)
    gl.enableVertexAttribArray(0);gl.disableVertexAttribArray(1)
    gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLES,0,3)
    gl.enable(gl.DEPTH_TEST);gl.enableVertexAttribArray(1)
    uniforms(model);gl.uniform3fv(gl.getUniformLocation(model,'camera'),cam)
    function paint(buffer,n){
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
      gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12)
      gl.drawArrays(gl.TRIANGLES,0,n)
    }
    if(map!==lastMap){
      const data=scenery(map).data;load(data,scene);count=data.length/6;lastMap=map
    }
    paint(scene,count)
    const actors=new Mesh()
    for(const p of state.players)if(p.id!==view.id&&p.hp)pilot(actors,p,p.team===view.team,t)
    for(const d of state.drones)drone(actors,d,t)
    for(const l of fx.lines)actors.beam(l.from,l.to,l.col,l.w)
    for(const e of fx.sparks){actors.at(...e.pos);actors.box(0,0,0,e.r,e.r,e.r,e.col)}
    load(actors.data,live);paint(live,actors.data.length/6)
    const gun=new Mesh()
    blaster(gun,view.gun,t,fx.bob,fx.recoil,fx.reload,fx.zoom)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.uniform4f(gl.getUniformLocation(model,'angle'),0,1,0,1)
    gl.uniform3f(gl.getUniformLocation(model,'camera'),0,0,0)
    const scale=Math.min(1,aspect/.95)
    gl.uniform2f(gl.getUniformLocation(model,'lens'),scale/aspect,scale)
    load(gun.data,live);paint(live,gun.data.length/6)
    return (x,y,z)=>{
      const dx=x-cam[0],dy=y-cam[1],dz=z-cam[2],f=dx*s+dz*c,depth=f*v+dy*u
      if(depth<.15)return null
      return [.5+(dx*c-dz*s)*lens/(2*depth*aspect),.5-(dy*v-f*u)*lens/(2*depth)]
    }
  }
}
