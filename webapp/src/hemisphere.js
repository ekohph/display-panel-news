// Fibonacci seeds, weak graph attraction and repulsion constrained to a unit sphere.
export function sphereLayout(nodes,edges=[]) {
  const sorted=[...nodes].sort((a,b)=>a.id.localeCompare(b.id));
  const points=sorted.map((n,i)=>{
    const sz=sorted.length===1?1:1-2*(i+.5)/sorted.length;
    const r=Math.sqrt(1-sz*sz),angle=i*Math.PI*(3-Math.sqrt(5));
    return {...n,sx:r*Math.cos(angle),sy:r*Math.sin(angle),sz};
  });
  const byId=new Map(points.map((n,i)=>[n.id,i]));
  const links=edges.filter(e=>byId.has(e.a)&&byId.has(e.b));
  const degree=new Map();
  for(const e of links)for(const id of [e.a,e.b])degree.set(id,(degree.get(id)||0)+e.score);
  for(let step=0;step<220;step++){
    const forces=points.map(()=>[0,0,0]);
    for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){
      const a=points[i],b=points[j],delta=[a.sx-b.sx,a.sy-b.sy,a.sz-b.sz];
      const d2=delta.reduce((s,v)=>s+v*v,0)+.015;
      const strength=.065/Math.max(1,points.length)/(d2*Math.sqrt(d2));
      for(let k=0;k<3;k++){forces[i][k]+=delta[k]*strength;forces[j][k]-=delta[k]*strength;}
    }
    for(const e of links){
      const i=byId.get(e.a),j=byId.get(e.b),a=points[i],b=points[j];
      const strength=.035*e.score/Math.max(1,degree.get(e.a),degree.get(e.b));
      for(const [k,key] of ['sx','sy','sz'].entries()){
        const f=(b[key]-a[key])*strength;forces[i][k]+=f;forces[j][k]-=f;
      }
    }
    points.forEach((n,i)=>{
      const f=forces[i],dot=n.sx*f[0]+n.sy*f[1]+n.sz*f[2];
      const rate=1-step/280;
      const xyz=[n.sx,n.sy,n.sz].map((v,k)=>v+Math.max(-.04,Math.min(.04,f[k]-dot*v))*rate);
      const length=Math.hypot(...xyz);
      [n.sx,n.sy,n.sz]=xyz.map(v=>v/length);
    });
  }
  return points;
}

// Project the complete sphere; screen-space correction separates nearby dots.
// Depth is visual only: it is not an embedding similarity score.
export function projectHemisphere(nodes, width, height, rotation={yaw:0,pitch:0}) {
  if (!nodes.length) return [];
  const cx=width/2, cy=height/2;
  const rx=Math.max(20,cx-38), ry=Math.max(20,cy-30);
  const ordered=nodes.every(n=>Number.isFinite(n.sz))?nodes:sphereLayout(nodes);
  const points=ordered.map(n=>{
    const {sx,sy,sz}=n;
    const x=sx*Math.cos(rotation.yaw)+sz*Math.sin(rotation.yaw);
    const z=-sx*Math.sin(rotation.yaw)+sz*Math.cos(rotation.yaw);
    const y=sy*Math.cos(rotation.pitch)-z*Math.sin(rotation.pitch);
    const rotatedZ=sy*Math.sin(rotation.pitch)+z*Math.cos(rotation.pitch);
    // Keep the far side available in this 2.5D view, with softer, smaller dots.
    const depth=Math.max(0,Math.min(1,(rotatedZ+1)/2));
    const radius=(13+Math.min(12,Math.sqrt(n.count)*1.7))*(.72+.28*depth);
    return {...n,x:cx+x*rx,y:cy+y*ry,radius,depth};
  });
  // Shrink only when the viewport cannot reasonably hold the original dot sizes.
  const area=points.reduce((sum,n)=>sum+Math.PI*(n.radius+4)**2,0);
  const fit=Math.min(1,Math.sqrt(Math.PI*rx*ry*.48/area));
  points.forEach(n=>n.radius*=fit);
  for(let step=0;step<240;step++) {
    let overlap=0;
    for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++) {
      const a=points[i],b=points[j];
      let dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
      if(d<.0001){dx=Math.cos(i*2.399);dy=Math.sin(i*2.399);d=1;}
      const gap=a.radius+b.radius+5-d;
      if(gap>0){const shift=gap*.51; a.x-=dx/d*shift;a.y-=dy/d*shift;b.x+=dx/d*shift;b.y+=dy/d*shift;overlap=Math.max(overlap,gap);}
    }
    for(const n of points){
      const bx=Math.max(1,rx-n.radius),by=Math.max(1,ry-n.radius);
      const r=Math.hypot((n.x-cx)/bx,(n.y-cy)/by);
      if(r>1){n.x=cx+(n.x-cx)/r;n.y=cy+(n.y-cy)/r;}
    }
    if(overlap<.05)break;
  }
  return points.sort((a,b)=>a.depth-b.depth||a.id.localeCompare(b.id));
}

// Reserve label rectangles and dot footprints. Hover/focus still reveals every name.
export function hemisphereLabels(nodes,width,height,selected) {
  const occupied=[], labels=new Map();
  const intersects=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
  for(const n of [...nodes].sort((a,b)=>(b.id===selected)-(a.id===selected)||b.count-a.count||a.id.localeCompare(b.id))){
    if(n.depth<.5&&n.id!==selected)continue;
    const w=[...`${n.title} · ${n.count}건`].reduce((s,c)=>s+(/[\u1100-\uffff]/.test(c)?12:7),0)+8;
    for(const side of [1,-1]){
      const box={x:side===1?n.x+n.radius+3:n.x-n.radius-3-w,y:n.y-9,w,h:20};
      if(box.x<6||box.x+w>width-6||box.y<4||box.y+20>height-4)continue;
      if(occupied.some(b=>intersects(box,b)))continue;
      if(nodes.some(p=>p.id!==n.id&&intersects(box,{x:p.x-p.radius*.65,y:p.y-p.radius*.65,w:p.radius*1.3,h:p.radius*1.3})))continue;
      labels.set(n.id,side);occupied.push(box);break;
    }
  }
  return labels;
}
