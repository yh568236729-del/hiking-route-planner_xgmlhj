import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
const root=resolve('dist');
const prefix='/hiking-route-planner_xgmlhj/';
const types={'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.geojson':'application/geo+json','.gpx':'application/gpx+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
createServer(async(req,res)=>{
  let path=new URL(req.url,'http://127.0.0.1').pathname;
  if(path===prefix.slice(0,-1)){res.writeHead(301,{Location:prefix});res.end();return;}
  if(path.startsWith(prefix))path=path.slice(prefix.length);
  else path=path.slice(1);
  if(!path)path='index.html';
  const file=resolve(root,decodeURIComponent(path));
  if(!file.startsWith(root+sep)){res.writeHead(403);res.end();return;}
  try{const body=await readFile(file);res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'});res.end(body);}
  catch{res.writeHead(404);res.end('Not found');}
}).listen(4183,'127.0.0.1',()=>console.log('http://127.0.0.1:4183/ and http://127.0.0.1:4183'+prefix));
