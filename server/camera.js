import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {fileURLToPath} from 'node:url';
import {attach} from './ws.js';
export const WEAPONS={pulse:{dmg:20,rate:350,mag:12,reload:1400},rapid:{dmg:8,rate:110,mag:30,reload:1800},scatter:{dmg:45,rate:900,mag:4,reload:2200}};
const now=()=>Date.now(),clean=s=>String(s||'').replace(/[^\w \-]/g,'').trim().slice(0,12)||'Player';
export class Hub{
 constructor(o={}){this.o={killLimit:10,time:180,respawn:3,...o};this.rooms=new Map();this.fails=new Map();this.last=now();this.sn=0;this.t=setInterval(()=>this.tick(),100)}
 stop(){clearInterval(this.t)}
 bc(r,o){const s=JSON.stringify(o);for(const p of r.p.values())p.conn.send(s)}
 err(c,msg,code='error'){c.json({t:'error',code,msg})}
 view(r){return{t:'room',code:r.code,host:r.host,mode:r.mode,state:r.state,players:[...r.p.values()].map(p=>({id:p.id,name:p.name,slot:p.slot,w:p.w}))}}
 push(r){this.bc(r,this.view(r))}
 drop(c){const p=c.pl;if(p?.room)this.leave(p)}
 leave(p){const r=p.room;if(!r)return;r.p.delete(p.id);p.room=null;if(!r.p.size){this.rooms.delete(r.code);return}if(r.host===p.id)r.host=[...r.p.values()][0].id;this.bc(r,{t:'ev',list:[{e:'left',n:p.name}]});this.push(r);if(r.state==='live'&&r.p.size<2)this.finish(r)}
 handle(c,m){const t=now();c.tk=Math.min(100,(c.tk??100)+(t-(c.tl||t))*.05);c.tl=t;if(c.tk<1)return;c.tk--;
  if(m.t==='hello'){c.pl={id:crypto.randomBytes(4).toString('hex'),name:clean(m.name),conn:c,room:null,w:'pulse'};return c.json({t:'hello',id:c.pl.id})}
  const p=c.pl;if(!p)return this.err(c,'hello first');const r=p.room;
  switch(m.t){
   case'create':{if(r)return this.err(c,'Already in a room');let code,n=0;do{code=String(crypto.randomInt(1000,10000))}while(this.rooms.has(code)&&++n<100);
    const room={code,host:p.id,mode:m.mode==='teams'?'teams':'ffa',state:'lobby',p:new Map(),tl:0};this.rooms.set(code,room);this.add(room,p);return this.push(room)}
   case'join':{if(r)return this.err(c,'Already in a room');const fl=(this.fails.get(c.ip)||[]).filter(x=>t-x<60e3);this.fails.set(c.ip,fl);if(fl.length>=8)return this.err(c,'Too many wrong codes, wait a minute','rate');
    const room=/^\d{4}$/.test(String(m.code))?this.rooms.get(String(m.code)):null,bad=x=>{fl.push(t);this.err(c,x)};
    if(!room)return bad('Invalid or expired code');if(room.state!=='lobby')return bad('Match already started');if(room.p.size>=4)return bad('Room is full');this.add(room,p);return this.push(room)}
   case'leave':this.leave(p);return c.json({t:'left'});
   case'weapon':if(typeof m.w==='string'&&Object.hasOwn(WEAPONS,m.w)){p.w=m.w;if(r){if(r.state==='live'){p.ammo=WEAPONS[p.w].mag;p.rl=0}this.push(r)}}return;
   case'start':{if(!r||r.host!==p.id||r.state!=='lobby')return;if(r.p.size<2)return this.err(c,'Need at least 2 players');
    r.state='live';r.tl=this.o.time;for(const q of r.p.values())this.spawn(q,true);
    return this.bc(r,{t:'start',mode:r.mode,killLimit:this.o.killLimit,time:this.o.time,players:[...r.p.values()].map(q=>({id:q.id,name:q.name,slot:q.slot,team:q.team}))})}
   case'again':if(r&&r.state==='over'){r.state='lobby';this.push(r)}return;
   case'reload':if(r?.state==='live')this.reload(p,t);return;
   case'fire':if(r?.state==='live')this.fire(r,p,m.target,t);return}}
 add(r,p){const used=new Set([...r.p.values()].map(q=>q.slot));p.slot=[0,1,2,3].find(s=>!used.has(s));p.room=r;r.p.set(p.id,p);Object.assign(p,{hp:100,alive:true,k:0,d:0,rl:0,ls:0,ra:0});
  while([...r.p.values()].some(q=>q!==p&&q.name===p.name))p.name=p.name.slice(0,9)+'#'+(1+(Math.random()*98|0))}
 spawn(p,first){const W=WEAPONS[p.w];p.hp=100;p.alive=true;p.ammo=W.mag;p.rl=0;p.team=p.room.mode==='teams'?p.slot%2:p.slot;if(first){p.k=0;p.d=0}}
 reload(p,t){const W=WEAPONS[p.w];if(!p.alive||p.rl||p.ammo>=W.mag)return;p.rl=t+W.reload}
 fire(r,p,target,t){const W=WEAPONS[p.w];if(!p.alive||p.rl||t-p.ls<W.rate*.9)return;if(p.ammo<=0){this.reload(p,t);return}
  p.ls=t;p.ammo--;const ev=[{e:'shot',by:p.id}];if(p.ammo===0)this.reload(p,t);
  const q=Number.isInteger(target)?[...r.p.values()].find(x=>x.slot===target):null;
  if(q&&q!==p&&q.alive&&q.team!==p.team){q.hp-=W.dmg;ev.push({e:'hit',by:p.id,to:q.id,dmg:W.dmg,hp:Math.max(0,q.hp)});
   if(q.hp<=0){q.hp=0;q.alive=false;q.d++;p.k++;q.ra=t+this.o.respawn*1000;ev.push({e:'kill',by:p.id,to:q.id})}}
  this.bc(r,{t:'ev',list:ev});this.checkEnd(r)}
 score(r){const s={};for(const p of r.p.values())s[p.team]=(s[p.team]||0)+p.k;return s}
 checkEnd(r){if(r.state!=='live')return;const s=this.score(r);if(Object.values(s).some(v=>v>=this.o.killLimit))this.finish(r)}
 finish(r){if(r.state!=='live')return;r.state='over';const s=this.score(r);let best=-1,win=null,tie=false;for(const[k,v]of Object.entries(s)){if(v>best){best=v;win=+k;tie=false}else if(v===best)tie=true}
  this.bc(r,{t:'over',winnerTeam:tie?null:win,mode:r.mode,players:[...r.p.values()].map(p=>({id:p.id,name:p.name,slot:p.slot,team:p.team,k:p.k,d:p.d}))});this.push(r)}
 tick(){const t=now(),dt=Math.min(.3,(t-this.last)/1000);this.last=t;
  for(const r of this.rooms.values()){if(r.state!=='live')continue;r.tl-=dt;
   for(const p of r.p.values()){if(p.rl&&t>=p.rl){p.rl=0;p.ammo=WEAPONS[p.w].mag}if(!p.alive&&t>=p.ra){this.spawn(p,false);this.bc(r,{t:'ev',list:[{e:'respawn',id:p.id}]})}}
   if(r.tl<=0){this.finish(r);continue}
   if(++this.sn%3===0)this.bc(r,{t:'st',tl:Math.ceil(r.tl),p:[...r.p.values()].map(p=>[p.id,p.hp,p.ammo,p.rl?1:0,p.k,p.d,p.alive?1:0])})}}}
const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'..','client'),MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css'};
export function start(port=+process.env.PORT||8080,o={}){const hub=new Hub(o);
 const srv=http.createServer((req,res)=>{const u=new URL(req.url,'http://x');if(u.pathname==='/health')return res.end('ok');let p=path.normalize(decodeURIComponent(u.pathname));if(p.endsWith('/'))p+='index.html';const f=path.join(root,p);if(!f.startsWith(root)){res.writeHead(403).end();return}
  fs.readFile(f,(e,d)=>{if(e){res.writeHead(404).end('Not found');return}res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream','X-Content-Type-Options':'nosniff'});res.end(d)})});
 attach(srv,c=>{c.on('message',s=>{let m;try{m=JSON.parse(s)}catch{return}if(m&&typeof m==='object')hub.handle(c,m)});c.on('close',()=>hub.drop(c))},{origin:process.env.ALLOWED_ORIGIN});
 return new Promise(r=>srv.listen(port,()=>r({srv,hub,port:srv.address().port,stop:()=>{hub.stop();srv.close()}})))}
if(import.meta.url===`file://${process.argv[1]}`)start().then(s=>console.log('Light Wars server on :'+s.port));
