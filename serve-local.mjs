import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'dist');
const port=8080;
const types={'/':'text/html; charset=utf-8','/index.html':'text/html; charset=utf-8','/style.css':'text/css; charset=utf-8','/game.js':'application/javascript; charset=utf-8'};
const server=http.createServer(async (req,res)=>{
  try {
    const pathname=new URL(req.url,'http://127.0.0.1').pathname;
    if (!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end();}
    if (!Object.hasOwn(types,pathname)){res.writeHead(404);return res.end('Not found');}
    const data=await readFile(path.join(root,pathname==='/'?'index.html':pathname.slice(1)));
    res.writeHead(200,{'Content-Type':types[pathname],'Content-Length':data.length,'Cache-Control':'no-cache'});
    res.end(req.method==='HEAD'?undefined:data);
  } catch(e){res.writeHead(500);res.end('Local server error');}
});
server.on('error',e=>{console.error(e.message);process.exitCode=1;});
server.listen(port,'127.0.0.1',()=>console.log('Bus Overload: http://127.0.0.1:8080/ (Ctrl+C to stop)'));
