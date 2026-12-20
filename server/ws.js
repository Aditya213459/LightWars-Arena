// Minimal RFC 6455 WebSocket server (text frames, masked client frames) — zero dependencies.
import crypto from 'node:crypto';
const GUID='258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
export function attach(srv,onConn,o={}){
 const perIp=new Map();
 srv.on('upgrade',(req,socket)=>{
  const key=req.headers['sec-websocket-key'];
  if((req.url==='/arena')!==!!o.arena)return;
  if(req.headers.upgrade?.toLowerCase()!=='websocket'||!key||(o.origin&&req.headers.origin!==o.origin)){socket.destroy();return}
  const ip=req.socket.remoteAddress;if((perIp.get(ip)||0)>=20){socket.destroy();return}
  perIp.set(ip,(perIp.get(ip)||0)+1);
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+crypto.createHash('sha1').update(key+GUID).digest('base64')+'\r\n\r\n');
  const c=new Conn(socket,ip);socket.on('close',()=>perIp.set(ip,Math.max(0,(perIp.get(ip)||1)-1)));onConn(c)})}
class Conn{
 constructor(s,ip){this.s=s;this.ip=ip;this.buf=Buffer.alloc(0);this.open=true;this.h={};this.pl=null;
  s.on('data',d=>{this.buf=Buffer.concat([this.buf,d]);if(this.buf.length>1<<17)return this.close();this.parse()});s.on('close',()=>this.end());s.on('error',()=>this.end())}
 on(e,f){this.h[e]=f}
 end(){if(!this.open)return;this.open=false;this.h.close?.()}
 parse(){for(;;){const b=this.buf;if(b.length<2)return;const op=b[0]&15,fin=b[0]&128,mk=b[1]&128;let len=b[1]&127,o=2;
  if(len===126){if(b.length<4)return;len=b.readUInt16BE(2);o=4}else if(len===127){if(b.length<10)return;len=Number(b.readBigUInt64BE(2));o=10}
  if(!mk||len>65536)return this.close();if(b.length<o+4+len)return;
  const m=b.subarray(o,o+4),p=Buffer.from(b.subarray(o+4,o+4+len));for(let i=0;i<len;i++)p[i]^=m[i&3];this.buf=b.subarray(o+4+len);
  if(op===8)return this.close();if(op===9){this.frame(10,p);continue}if(op===1&&fin)this.h.message?.(p.toString('utf8'))}}
 frame(op,p){if(!this.open||this.s.destroyed)return;const n=p.length;let h;if(n<126)h=Buffer.from([128|op,n]);else if(n<65536){h=Buffer.alloc(4);h[0]=128|op;h[1]=126;h.writeUInt16BE(n,2)}else{h=Buffer.alloc(10);h[0]=128|op;h[1]=127;h.writeBigUInt64BE(BigInt(n),2)}try{if(this.s.writableLength>512000){this.s.destroy();return}this.s.write(Buffer.concat([h,p]))}catch{}}
 send(str){this.frame(1,Buffer.from(str))}
 json(o){this.send(JSON.stringify(o))}
 close(){if(this.open){this.frame(8,Buffer.alloc(0));this.s.end()}this.end()}}
