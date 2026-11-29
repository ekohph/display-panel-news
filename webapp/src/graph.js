export const colors = {장비:'#d69a38',공정:'#3b9d86',재료:'#a678c8','표시·발광 기술':'#4d8ac4',광학:'#8f84cc','패키징·모듈':'#b48b60',BP:'#df7769',구동:'#6c9a52',센서:'#28a6b5','기타·미분류':'#929eac'};
export const primary = a => a.tags[0]?.cat || '기타·미분류';
export function layout(articles, edges) {
  const nodes = articles.map((a,i)=>({...a,x:500+Math.cos(i*2.399)*Math.sqrt(i+1)*47,y:405+Math.sin(i*2.399)*Math.sqrt(i+1)*47,vx:0,vy:0}));
  const byId=new Map(nodes.map(n=>[n.id,n]));
  for(let t=0;t<360;t++) {
    for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++) {
      const a=nodes[i],b=nodes[j],dx=a.x-b.x,dy=a.y-b.y,d2=dx*dx+dy*dy+1,f=1100/d2,d=Math.sqrt(d2);
      a.vx+=dx/d*f;a.vy+=dy/d*f;b.vx-=dx/d*f;b.vy-=dy/d*f;
    }
    for(const e of edges) {
      const a=byId.get(e.a),b=byId.get(e.b),dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1,f=(d-(130-70*e.score))*.009;
      a.vx+=dx/d*f;a.vy+=dy/d*f;b.vx-=dx/d*f;b.vy-=dy/d*f;
    }
    for(const n of nodes){n.vx+=(500-n.x)*.002;n.vy+=(410-n.y)*.002;n.vx*=.75;n.vy*=.75;n.x+=n.vx;n.y+=n.vy;}
  }
  const xs=nodes.map(n=>n.x),ys=nodes.map(n=>n.y),minX=Math.min(...xs),minY=Math.min(...ys),dx=Math.max(...xs)-minX,dy=Math.max(...ys)-minY;
  return nodes.map(n=>({...n,x:dx?95+(n.x-minX)/dx*780:500,y:dy?130+(n.y-minY)/dy*550:410}));
}
import {articleQueryMatcher} from './grouping.js';
export function filterArticles(articles,{query='',date='',months=null,category='',group=''}={}) {
  const matches=articleQueryMatcher(query);
  return articles.filter(a=>matches(a)&&(!date||a.date===date)&&(months===null||months.includes(a.date.slice(0,7)))&&(!category||(category==='기타·미분류'?!a.tags.length:a.tags.some(t=>t.cat===category&&(!group||t.group===group)))));
}
