import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const dist=fileURLToPath(new URL('./dist/',import.meta.url));
export function createFrontendServer({apiOrigin=process.env.API_ORIGIN||'http://127.0.0.1:8001',root=dist}={}) {
  const upstream=new URL(apiOrigin);
  if(upstream.protocol!=='http:')throw new Error('API_ORIGIN must use http on the private backend connection');
  return http.createServer((req,res)=>{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname.startsWith('/api/')) {
      const proxy=http.request({hostname:upstream.hostname,port:upstream.port||80,path:req.url,method:req.method,headers:{...req.headers,host:upstream.host}},reply=>{
        res.writeHead(reply.statusCode,reply.headers);reply.pipe(res);
      });
      proxy.setTimeout(30000,()=>proxy.destroy(new Error('API timeout')));
      proxy.on('error',()=>{if(!res.headersSent){res.writeHead(502,{'Content-Type':'application/json'});res.end(JSON.stringify({detail:'뉴스 API 서버에 연결할 수 없습니다.'}))}else res.destroy()});
      req.on('aborted',()=>proxy.destroy());req.pipe(proxy);return;
    }
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return}
    if(url.pathname==='/'||url.pathname==='/news-explorer'){res.writeHead(302,{Location:'/news-explorer/'});res.end();return}
    if(!url.pathname.startsWith('/news-explorer/')){res.writeHead(404);res.end();return}
    let relative;
    try{relative=decodeURIComponent(url.pathname.slice('/news-explorer/'.length))||'index.html'}catch{res.writeHead(400);res.end();return}
    const target=path.resolve(root,relative),base=path.resolve(root)+path.sep;
    if(!target.startsWith(base)){res.writeHead(403);res.end();return}
    fs.stat(target,(error,stat)=>{
      if(error||!stat.isFile()){res.writeHead(404);res.end('File not found. Run npm run build first.');return}
      const type={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'}[path.extname(target)]||'application/octet-stream';
      res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
      if(req.method==='HEAD'){res.end();return}
      fs.createReadStream(target).on('error',()=>res.destroy()).pipe(res);
    });
  });
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const port=Number(process.env.PORT||3000),host=process.env.HOST||'127.0.0.1';
  createFrontendServer().listen(port,host,()=>console.log(`News Explorer: http://${host}:${port}/news-explorer/`));
}
