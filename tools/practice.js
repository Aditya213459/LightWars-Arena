// Reuse the arena and its match rules without a socket for the offline demo.
import {readFileSync,writeFileSync} from 'node:fs'
const read=file=>readFileSync(file,'utf8')
const bundle=file=>read(file).replace(/^import .*$/gm,'').replace(/^export /gm,'')
const mime={webp:'image/webp',ttf:'font/ttf',svg:'image/svg+xml'}
function asset(file){
  return 'data:'+mime[file.split('.').pop()]+';base64,'+readFileSync('client/'+file).toString('base64')
}
const css=read('client/style.css').replace(/url\((art\/[\w.]+)\)/g,(_,file)=>'url('+asset(file)+')')
const data=readFileSync('client/art/modes.webp').toString('base64')
const style=css.replaceAll('url(data:image/webp;base64,'+data+')','var(--tiles)')+':root{--tiles:url(data:image/webp;base64,'+data+')} #picker, .footlinks a {display:none} #feature{padding-bottom:10vh}'
const wrap=(name,file)=>'const '+name+'=(()=>{\n'+bundle(file)+'\nreturn '+name+'})()\n'
const code=bundle('client/world.js')+'\n'+wrap('renderer','client/render.js')+wrap('Game','client/game.js')+wrap('Match','server/match.js')
let app=bundle('client/app.js')
const local=read('tools/solo.txt')
app=app.slice(0,app.indexOf('function send(m)'))+local+app.slice(app.indexOf('const game=new Game'))
app=app.slice(0,app.indexOf('function connect()'))+app.slice(app.indexOf('async function copy('))
app=app.slice(0,app.indexOf("addEventListener('keydown'"))+read('tools/solo-menu.txt')
const html=read('client/arena.html')
  .replace(/<link .*?>/g,'').replace('src="art/icon.svg"','src="'+asset('art/icon.svg')+'"')
  .replace('</head>',()=>'<style>'+style+'</style></head>')
  .replace('<script type="module" src="app.js"></script>',()=>'<script type="module">\n'+code+'\n'+app+'\n</script>')
const licenses=['barlow-condensed','dm-sans'].map(f=>read('client/art/'+f+'-license.txt')).join('\n')
writeFileSync(process.argv[2]||'LightWars-Practice.html',html+'\n<!--\n'+licenses+'\n-->')
