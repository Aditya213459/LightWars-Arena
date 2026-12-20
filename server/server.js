import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {networkInterfaces} from 'node:os'
import {fileURLToPath} from 'node:url'
import {randomBytes,randomInt} from 'node:crypto'
import {attach} from './ws.js'
import {Hub} from './camera.js'
import {ARMatch} from './ar.js'
import {Match} from './match.js'
import {modes,guns,clamp,eye,wall,forward} from '../client/world.js'

const mime={html:'text/html',js:'text/javascript',css:'text/css',webp:'image/webp',ttf:'font/ttf',svg:'image/svg+xml',txt:'text/plain',webmanifest:'application/manifest+json'}
const valid=(v,max)=>Number.isInteger(v)&&v>=0&&v<max
const number=(v,n=1)=>Number.isFinite(v)?clamp(v,-n,n):0
const label=n=>String(n||'').replace(/[^a-zA-Z0-9 _-]/g,'').trim().slice(0,14)||'Pilot'
const token=()=>randomBytes(16).toString('hex')
function staticFiles(req,res){
  const path=req.url.split('?')[0]
  if(path==='/health')return res.end('ok')
  const file=path==='/'?'/index.html':path
  const type=mime[file.split('.').pop()]
  if(!/^\/(art\/)?[\w-]+\.[a-z0-9]+$/.test(file)||typeof type!=='string')return res.writeHead(404).end()
  readFile(new URL('../client'+file,import.meta.url)).then(data=>{
    res.writeHead(200,{'Content-Type':type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'})
    res.end(data)
  }).catch(()=>res.writeHead(404).end())
}
class Room {
  constructor(m,code){
    this.ar=m.ar===true;this.code=code;this.mode=valid(m.mode,3)?m.mode:0;this.solo=!!m.solo&&this.mode===0
    this.phase='lobby';this.people=[];this.map=0
  }
  send(msg){const s=JSON.stringify(msg);for(const p of this.people)p.conn?.send(s)}
  notify(){
    this.send({t:'room',ar:this.ar,phase:this.phase,mode:this.mode,code:this.code,map:this.map,host:this.host,solo:this.solo,
      people:this.people.map(p=>({id:p.id,name:p.name,team:p.team,gun:p.gun,color:p.color,ready:p.ready,online:!!p.conn}))})
  }
  remove(p){
    this.people.splice(this.people.indexOf(p),1)
    if(this.host===p.id)this.host=this.people.find(q=>q.conn)?.id||this.people[0]?.id
    if(this.people.length&&this.phase==='live'&&this.mode&&new Set(this.people.map(q=>q.team)).size<2)
      this.match.end(this.people[0].team)
    this.notify()
  }
}
export async function start(port=Number(process.env.PORT)||8080){
  const srv=createServer(staticFiles),rooms=new Map(),sessions=new Map(),ar=new Hub()
  const origin=process.env.ALLOWED_ORIGIN
  attach(srv,c=>{
    c.on('message',s=>{let m;try{m=JSON.parse(s)}catch{return}
      if(m&&typeof m==='object'&&(!c.pl||m.t!=='hello'))ar.handle(c,m)})
    c.on('close',()=>ar.drop(c))
  },{origin})
  function leave(p){
    const r=p.room
    if(p.conn)p.conn.player=null
    sessions.delete(p.token);r.remove(p)
    if(!r.people.length)rooms.delete(r.code)
  }
  attach(srv,c=>{
    let reset=0,count=0,tries=0
    const err=(msg,expired=false)=>c.json({t:'error',msg,expired})
    c.on('close',()=>{
      const p=c.player
      if(p){p.conn=null;p.input={};p.expire=Date.now()+20000;p.room.notify()}
    })
    c.on('message',s=>{
      const t=Date.now()
      if(t>reset){count=tries=0;reset=t+1000}
      if(s.length>1024||++count>100)return
      let m;try{m=JSON.parse(s)}catch{return}
      if(!m||typeof m!=='object')return
      if(m.t==='ping')return c.json({t:'pong',at:m.at})
      let p=c.player
      if(!p){
        if(++tries>5)return err('Wait a moment before retrying.')
        if(m.t==='resume'){
          p=sessions.get(m.token)
          if(!p||p.conn)return err('Session expired. Join a new room.',true)
        }else if(m.t==='create'||m.t==='join'){
          let r
          if(m.t==='create'){
            if(rooms.size>=300)return err('Server full.')
            let code
            do{code=String(randomInt(10000,100000))}while(rooms.has(code))
            r=new Room(m,code);rooms.set(code,r)
          }else r=rooms.get(String(m.code))
          if(!r||(r.solo&&m.t==='join'))return err('Room not found. Check the five digits.')
          if(r.ar!==(m.ar===true))return err(r.ar?'Use the AR home page for this code.':'Use the 3D arena for this code.')
          if(r.phase!=='lobby')return err('Match already started.')
          if(r.people.length>=(r.ar&&r.mode?4:modes[r.mode].max))return err('Room is full.')
          const blue=r.people.filter(q=>q.team===0).length
          p={id:token().slice(0,10),token:token(),room:r,name:label(m.name),gun:valid(m.gun,3)?m.gun:0,
            team:r.mode===1&&blue>r.people.length/2?1:0}
          if(r.ar){p.ready=false;p.color=[0,1,2,3].find(k=>!r.people.some(q=>q.color===k))}
          const base=p.name
          for(let i=2;r.people.some(q=>q.name===p.name);i++)p.name=base+' '+i
          sessions.set(p.token,p);r.people.push(p);r.host??=p.id
        }else return
        p.conn=c;c.player=p
        c.json({t:'welcome',id:p.id,token:p.token});p.room.notify()
        if(p.room.phase==='over')c.json(p.room.result)
        if(p.room.ar||!p.room.solo||p.room.phase!=='lobby')return
        m={t:'start'}
      }
      const r=p.room,host=p.id===r.host
      if(m.t==='leave'){leave(p);return c.json({t:'left'})}
      if(r.phase==='over'&&m.t==='again'&&host){
        r.phase='lobby';r.match=null
        if(r.ar)for(const q of r.people)q.ready=false
        r.notify()
        if(r.ar||!r.solo)return
        m.t='start'
      }
      if(r.phase==='lobby'){
        if(r.ar&&m.t==='ready'){p.ready=m.ready===true;r.notify()}
        if(m.t==='team'&&r.mode===1&&valid(m.team,2)){
          if(r.people.filter(q=>q.team===m.team).length>=(r.ar?2:4))return err('That squad is full.')
          p.team=m.team;r.notify()
        }
        if(m.t==='gun'&&valid(m.gun,3)){p.gun=m.gun;r.notify()}
        if(m.t==='map'&&host&&valid(m.map,2)){r.map=m.map;r.notify()}
        if(m.t==='start'&&host){
          if(!r.solo&&r.people.length<2)return err('Invite one more pilot.')
          if(r.people.some(q=>!q.conn))return err('Waiting for a player to reconnect.')
          if(r.mode===1&&new Set(r.people.map(q=>q.team)).size<2)return err('Both squads need a pilot.')
          if(r.ar&&r.people.some(q=>!q.ready))return err('Everyone must enable their camera first.')
          r.phase='live';r.match=r.ar?new ARMatch(r,t):new Match(r,t);r.notify()
        }
      }else if(r.phase==='live'&&p.hp){
        if(!r.ar&&m.t==='signal'&&r.mode!==2&&(!p.marked||t-p.marked>1000)){
          p.marked=t
          const o=[p.x,p.y+eye,p.z],v=forward(p.a,p.b)
          const range=Math.min(28,wall(o,v,r.map))
          const mark={t:'signal',name:p.name,x:o[0]+range*v[0],y:clamp(o[1]+range*v[1],.5,6),z:o[2]+range*v[2]}
          for(const q of r.people)if(q.team===p.team)q.conn?.json(mark)
        }
        if(m.t==='input'){
          p.a=number(m.a,10000);p.b=number(m.b,1.38)
          p.input={at:t,r:number(m.r),f:number(m.f),jump:!!(m.jump||p.input.jump),
            run:!!m.run,fire:!!m.fire,tap:!!(m.tap||p.input.tap)}
          if(r.ar){
            p.input.r=p.input.f=0;p.input.jump=false
            p.input.marker=valid(m.marker,4)?m.marker:-1
          }
          if(m.reload&&!p.reload&&p.ammo<guns[p.gun].mag)p.reload=t+guns[p.gun].reload
        }
      }
    })
  },{arena:true,origin})
  let last=Date.now(),frame=0
  const timer=setInterval(()=>{
    const t=Date.now(),dt=Math.min(.08,(t-last)/1000);last=t;frame++
    for(const r of rooms.values()){
      for(const p of [...r.people])if(!p.conn&&p.expire<t)leave(p)
      if(r.phase!=='live'||!r.people.some(p=>p.conn))continue
      r.match.step(t,dt)
      if(frame%2===0&&r.phase==='live')r.send(r.match.snapshot(t))
    }
  },25)
  await new Promise(resolve=>srv.listen(port,'0.0.0.0',resolve))
  return {port:srv.address().port,rooms,stop(){clearInterval(timer);ar.stop();srv.close()}}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const s=await start()
  console.log('LightWars  |  Open http://localhost:'+s.port)
  try { for(const net of Object.values(networkInterfaces()).flat())if(net.family==='IPv4'&&!net.internal)
    console.log('Same Wi-Fi  |  http://'+net.address+':'+s.port)
  } catch { console.log("LAN address unavailable. Use the host computer’s local IP.") }
}
