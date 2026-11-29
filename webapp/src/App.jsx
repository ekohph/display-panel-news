import {readAtlasResponse} from './api.js';
import {useMemo,useRef,useState,useEffect,useLayoutEffect} from 'react';
import {colors,primary,filterArticles} from './graph.js';
import {groupArticles} from './grouping.js';
import {sphereLayout,projectHemisphere,hemisphereLabels} from './hemisphere.js';

function Graph({nodes,edges,selected,onSelect,onArticle,onShowAll,onEdge,hidden,resetKey}) {
  const [zoom,setZoom]=useState(1),[pan,setPan]=useState({x:0,y:0});
  const [rotation,setRotation]=useState({yaw:0,pitch:0}),[dragging,setDragging]=useState(false);
  const suppressClick=useRef(false);
  const [motion,setMotion]=useState(()=>{
    let saved;try{saved=localStorage.getItem('panel-atlas-motion')}catch{}
    return saved?saved==='on':!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [progress,setProgress]=useState(motion?0:1);
  const [popupId,setPopupId]=useState(null),[position,setPosition]=useState({left:12,top:12});
  const mapRef=useRef(null),cardRef=useRef(null),trigger=useRef(null),closeRef=useRef(null);
  const [size,setSize]=useState({width:1000,height:600});
  useLayoutEffect(()=>{
    const observer=new ResizeObserver(([entry])=>{
      const {width,height}=entry.contentRect;
      if(width>0&&height>0)setSize({width,height});
    });
    observer.observe(mapRef.current);return()=>observer.disconnect();
  },[]);
  const centerX=size.width/2,centerY=size.height/2;
  const projected=useMemo(()=>projectHemisphere(nodes,size.width,size.height,rotation),[nodes,size,rotation]);
  const labels=useMemo(()=>hemisphereLabels(projected,size.width,size.height,selected),[projected,size,selected]);
  const frame=useRef(null);
  const settle=()=>{cancelAnimationFrame(frame.current);setProgress(1)};
  useEffect(()=>{
    const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
    const onPreference=()=>{
      let saved;try{saved=localStorage.getItem('panel-atlas-motion')}catch{}
      if(!saved)setMotion(!preference.matches);
    };
    preference.addEventListener('change',onPreference);
    if(!motion)setProgress(1);
    else {
      setProgress(0);
      let start;
      const tick=now=>{
        start??=now;
        const next=Math.max(0,Math.min(1,(now-start)/1500));
        setProgress(next);
        if(next<1)frame.current=requestAnimationFrame(tick);
      };
      frame.current=requestAnimationFrame(tick);
    }
    return()=>{cancelAnimationFrame(frame.current);preference.removeEventListener('change',onPreference)};
  },[nodes,motion]);
  useEffect(()=>{setZoom(1);setPan({x:0,y:0});setRotation({yaw:0,pitch:0});setPopupId(null)},[resetKey,nodes]);
  useEffect(()=>{setPopupId(null)},[hidden,nodes]);
  const svg=useRef(null),drag=useRef(null);
  // Animate the coordinates themselves so every edge stays attached to its dots.
  const animatedNodes=projected.map(n=>{
    const seed=[...n.id].reduce((sum,char)=>sum+char.charCodeAt(0),0);
    const delay=(seed%7)*.018;
    const t=Math.max(0,Math.min(1,(progress-delay)/(1-delay)));
    const u=t-1,ease=1+2.1*u*u*u+1.1*u*u;
    const targetX=n.x;
    const targetY=n.y;
    const startX=centerX+(targetX-centerX)*.12,startY=centerY+(targetY-centerY)*.12;
    return {...n,x:startX+(targetX-startX)*ease,y:startY+(targetY-startY)*ease};
  });
  const byId=new Map(animatedNodes.map(n=>[n.id,n]));
  const popup=popupId===selected&&!hidden?byId.get(popupId):null;
  const dismiss=(restoreFocus=false)=>{setPopupId(null);if(restoreFocus)trigger.current?.focus()};
  const selectNode=(node,event)=>{settle();trigger.current=event.currentTarget;onSelect(node.id);setPopupId(node.id)};
  useLayoutEffect(()=>{
    if(!popup||!cardRef.current)return;
    const place=()=>{
      const matrix=svg.current.getScreenCTM();if(!matrix)return;
      const anchor=new DOMPoint(centerX*(1-zoom)+pan.x+popup.x*zoom,centerY*(1-zoom)+pan.y+popup.y*zoom).matrixTransform(matrix);
      const bounds=mapRef.current.getBoundingClientRect(),card=cardRef.current.getBoundingClientRect();
      let left=anchor.x-bounds.left+18;
      if(left+card.width>bounds.width-12)left=anchor.x-bounds.left-card.width-18;
      setPosition({left:Math.max(12,Math.min(left,bounds.width-card.width-12)),top:Math.max(12,Math.min(anchor.y-bounds.top-24,bounds.height-card.height-12))});
    };
    place();const observer=new ResizeObserver(place);observer.observe(mapRef.current);observer.observe(cardRef.current);
    return()=>observer.disconnect();
  },[popupId,selected,hidden,zoom,pan,progress,nodes,size,rotation]);
  useEffect(()=>{
    if(!popupId)return;
    closeRef.current?.focus({preventScroll:true});
    const outside=e=>{if(!cardRef.current?.contains(e.target)&&!e.target.closest('.node'))setPopupId(null)};
    const escape=e=>{if(e.key==='Escape'){setPopupId(null);trigger.current?.focus()}};
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)};
  },[popupId]);
  const neighbors=new Set(edges.filter(e=>e.a===selected||e.b===selected).flatMap(e=>[e.a,e.b]));
  const scale=f=>setZoom(z=>Math.max(.5,Math.min(3,z*f)));
  useEffect(()=>{
    const el=svg.current;
    const wheel=e=>{e.preventDefault();scale(e.deltaY>0?.9:1.1)};
    el.addEventListener('wheel',wheel,{passive:false});
    return()=>el.removeEventListener('wheel',wheel);
  },[]);
  return <div id="map" className="hemisphere-map" ref={mapRef} hidden={hidden} data-layout="sphere" data-layout-progress={progress.toFixed(3)} data-reduced-motion={window.matchMedia('(prefers-reduced-motion: reduce)').matches} onPointerDownCapture={settle} onFocusCapture={settle}>
    <svg ref={svg} id="graph" className={dragging?'rotating':''} viewBox={`0 0 ${size.width} ${size.height}`} role="group" aria-label="기술 관련 뉴스 연결 지도" data-yaw={rotation.yaw.toFixed(3)} data-pitch={rotation.pitch.toFixed(3)}
      onPointerDown={e=>{if(!e.isPrimary||e.button!==0)return;suppressClick.current=false;drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,...rotation}}}
      onPointerMove={e=>{
        const start=drag.current;if(!start||e.pointerId!==start.id)return;
        const dx=e.clientX-start.x,dy=e.clientY-start.y;
        if(!suppressClick.current&&Math.hypot(dx,dy)<5)return;
        suppressClick.current=true;setDragging(true);setPopupId(null);
        e.currentTarget.setPointerCapture(e.pointerId);
        setRotation({yaw:start.yaw+dx*.006,pitch:start.pitch-dy*.006});
      }}
      onPointerUp={e=>{if(drag.current?.id!==e.pointerId)return;drag.current=null;setDragging(false);if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId)}}
      onPointerCancel={()=>{drag.current=null;setDragging(false)}} onLostPointerCapture={()=>{drag.current=null;setDragging(false)}}
      onClickCapture={e=>{if(suppressClick.current&&e.detail!==0){e.preventDefault();e.stopPropagation();suppressClick.current=false}}}>
      <defs>{Object.values(colors).map(color=><radialGradient key={color} id={`node-glow-${color.slice(1)}`}><stop offset="0%" stopColor={color} stopOpacity=".98"/><stop offset="22%" stopColor={color} stopOpacity=".82"/><stop offset="48%" stopColor={color} stopOpacity=".4"/><stop offset="75%" stopColor={color} stopOpacity=".1"/><stop offset="100%" stopColor={color} stopOpacity="0"/></radialGradient>)}</defs>
      <defs><radialGradient id="hemisphere-light" cx="44%" cy="36%" r="65%"><stop offset="0" stopColor="#ffffff" stopOpacity=".8"/><stop offset=".7" stopColor="#dcece6" stopOpacity=".2"/><stop offset="1" stopColor="#b7d4c8" stopOpacity="0"/></radialGradient></defs>
      <g transform={`translate(${centerX*(1-zoom)+pan.x},${centerY*(1-zoom)+pan.y}) scale(${zoom})`}>
        <ellipse cx={centerX} cy={centerY} rx={Math.max(20,centerX-24)} ry={Math.max(20,centerY-16)} fill="url(#hemisphere-light)" pointerEvents="none"/>
        {edges.map(e=><g key={e.a+e.b} className="edge-control" role="button" tabIndex={0} aria-label={`${byId.get(e.a).title} · ${byId.get(e.b).title} 연결 이유 · ${e.count}건`} onClick={()=>{dismiss();onEdge(e)}} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();dismiss();onEdge(e)}}}><title>같은 기사 {e.count}건에 함께 등장합니다. 클릭하면 근거 기사를 봅니다.</title><line className={`edge ${e.a===selected||e.b===selected?'highlight':''}`} x1={byId.get(e.a).x} y1={byId.get(e.a).y} x2={byId.get(e.b).x} y2={byId.get(e.b).y} strokeWidth={1+Math.min(4,e.count)*.6}/><line x1={byId.get(e.a).x} y1={byId.get(e.a).y} x2={byId.get(e.b).x} y2={byId.get(e.b).y} stroke="transparent" strokeWidth="14"/></g>)}
        {animatedNodes.map(n=><g key={n.id} className={`node ${n.id===selected?'selected':''} ${progress===1&&selected&&!neighbors.has(n.id)&&n.id!==selected?'dim':''}`} transform={`translate(${n.x},${n.y})`} role="button" tabIndex={0} aria-label={n.title} aria-pressed={n.id===selected} aria-haspopup="dialog" aria-expanded={popup?.id===n.id} onClick={e=>selectNode(n,e)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectNode(n,e)}}}>
          <title>{n.title} · {n.count}건</title><circle className="node-glow" r={n.radius} style={{opacity:.25+.75*n.depth}} fill={`url(#node-glow-${colors[primary(n)].slice(1)})`}/><text className={labels.has(n.id)?'map-label':'map-label suppressed'} x={(labels.get(n.id)|| (n.x>centerX?-1:1))*(n.radius+3)} textAnchor={(labels.get(n.id)|| (n.x>centerX?-1:1))===1?'start':'end'} y="5">{n.title} · {n.count}건</text>
        </g>)}
      </g>
    </svg>
    {popup&&<section ref={cardRef} className="article-popover" role="dialog" aria-labelledby="popover-title" style={position}>
      <button ref={closeRef} className="popover-close" aria-label="기사 카드 닫기" onClick={()=>dismiss(true)}>×</button>
      <div className="eyebrow">EXPLORE STORIES</div><h2 id="popover-title">{popup.title}</h2>
      <div className="meta">{popup.kind&&`${popup.kind} · `}현재 조건의 기사 {popup.count}건 · 최근순</div>
      <div className="popover-stories">{popup.articles.slice(0,3).map(article=><button key={article.id} onClick={()=>{dismiss();onArticle(article.id)}}><small>{article.date}</small>{article.title}</button>)}</div>
      <div className="popover-actions"><button onClick={()=>{dismiss();onShowAll()}}>전체 기사 보기 · {popup.count}건</button></div>
    </section>}
    <div className="zoom"><button aria-label="확대" onClick={()=>scale(1.2)}>＋</button><button aria-label="축소" onClick={()=>scale(1/1.2)}>−</button><button onClick={()=>{setZoom(1);setPan({x:0,y:0});setRotation({yaw:0,pitch:0})}}>전체 보기</button></div>
  </div>;
}

function Filters({data,filters,setFilters,onReset}) {
  const categories={...data.taxonomy,'기타·미분류':[]};
  const groups=categories[filters.category]||[];
  const months=[...new Set(data.articles.map(a=>a.date.slice(0,7)))].sort((a,b)=>b.localeCompare(a));
  const selectedMonths=filters.months??months;
  const monthMenu=useRef(null);
  useEffect(()=>{
    const close=e=>{if(!monthMenu.current?.contains(e.target))monthMenu.current?.removeAttribute('open')};
    const escape=e=>{if(e.key==='Escape'&&monthMenu.current?.open){monthMenu.current.removeAttribute('open');monthMenu.current.querySelector('summary').focus()}};
    document.addEventListener('pointerdown',close);document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',escape)};
  },[]);
  const toggleMonth=month=>{
    const next=selectedMonths.includes(month)?selectedMonths.filter(m=>m!==month):[...selectedMonths,month];
    setFilters({...filters,months:next.length===months.length?null:next});
  };
  return <section className="filters explorer-filters" aria-label="뉴스 탐색 필터">
    <div className="explorer-heading"><h1 className="eyebrow">NEWS EXPLORER</h1><span className="dataset-note">{data.month==='all'?'전체 기간':data.month} · {data.files.length}개 브리핑</span></div>
    <nav aria-label="기술 분류" className="category-menu">
      <button className={'cat '+(!filters.category?'active':'')} aria-pressed={!filters.category} onClick={()=>setFilters({...filters,category:'',group:''})}><span className="category-label">전체</span><span className="num">{data.articles.length}</span></button>
      {Object.keys(categories).map(cat=><button key={cat} className={'cat '+(filters.category===cat?'active':'')} aria-pressed={filters.category===cat} onClick={()=>setFilters({...filters,category:filters.category===cat?'':cat,group:''})}><span className="category-label"><span className="dot" style={{background:colors[cat]}}/>{cat}</span><span className="num">{filterArticles(data.articles,{category:cat}).length}</span></button>)}
    </nav>
    {!!groups.length&&<nav className="subcategory-menu" aria-label={filters.category+' 하위 그룹'}>
      <button className={'group '+(!filters.group?'active':'')} aria-pressed={!filters.group} onClick={()=>setFilters({...filters,group:''})}>{filters.category} 전체</button>
      {groups.map(group=>{const n=filterArticles(data.articles,{category:filters.category,group}).length;return <button key={group} disabled={!n} className={'group '+(filters.group===group?'active':'')} aria-pressed={filters.group===group} onClick={()=>setFilters({...filters,group:filters.group===group?'':group})}>{group} <small>{n}</small></button>})}
    </nav>}
    <div className="explorer-search-row">
      <div className="search-field">
      <label className="search"><span aria-hidden="true">⌕</span><input aria-label="기사 검색" aria-describedby="search-help" type="search" placeholder="기술 키워드, 회사명 검색" value={filters.query} onChange={e=>setFilters({...filters,query:e.target.value})}/></label>
      <button className="clear-all" title="검색·기술 분류·기간과 선택을 초기화하고 지도를 기본 위치로 되돌립니다" onClick={onReset}><span aria-hidden="true">×</span> Clear All</button>
      <small id="search-help" className="search-help">예: BOE glass · 공백으로 구분하면 모두 포함</small>
      </div>
      <div className="date-control"><span id="month-label">브리핑 날짜</span><details className="month-picker" ref={monthMenu}>
        <summary aria-labelledby="month-label month-selection"><span id="month-selection">{filters.months===null?'전체 날짜':selectedMonths.length===0?'선택한 달 없음':selectedMonths.length===1?selectedMonths[0]:selectedMonths.length+'개월 선택'}</span><span aria-hidden="true">⌄</span></summary>
        <div className="month-options" role="group" aria-label="브리핑 월 선택">
          <label className="month-all"><input type="checkbox" checked={filters.months===null} onChange={e=>setFilters({...filters,months:e.target.checked?null:[]})}/>전체 날짜</label>
          {months.map(month=><label key={month}><input type="checkbox" checked={selectedMonths.includes(month)} onChange={()=>toggleMonth(month)}/>{month}</label>)}
        </div>
      </details></div>
    </div>
  </section>
}

function ArticlePanel({node,selectedArticle,onSelect}) {
  const article=node?.articles.find(a=>a.id===selectedArticle)||node?.articles[0];
  return <section id="article-panel" className="article-panel" tabIndex={-1} aria-label="관련 기사 목록">
    <div className="panel-heading"><div><div className="eyebrow">{node?.connection?'WHY CONNECTED':'STORIES IN THIS GROUP'}</div><h2>{node?node.title:'지도에서 키워드 또는 조직을 선택하세요'}</h2></div>{node&&<span>{node.kind&&`${node.kind} · `}{node.count}개 기사 · 최근순</span>}</div>
    {node?.connection&&<div className="connection-reason"><strong>같은 기사 {node.count}건에 두 항목이 함께 언급되어 연결했습니다.</strong><p>비교·특허 배경·출처 표기의 공동 등장도 포함합니다. 선 자체가 협력·거래·특허 라이선스 관계를 뜻하지는 않습니다.</p>{node.evidence.filter(e=>e.articleId===article?.id).map(e=><div key={e.articleId}><p><b>{node.labels[0]}</b>: {e.a}</p>{e.b!==e.a&&<p><b>{node.labels[1]}</b>: {e.b}</p>}</div>)}</div>}
    {node&&<div className="reading-grid"><div className="group-articles">{node.articles.map(a=><button key={a.id} className={`group-article ${article?.id===a.id?'active':''}`} aria-pressed={article?.id===a.id} onClick={()=>onSelect(a.id)}><small>{a.date}</small><strong>{a.title}</strong><p>{a.text.replace(/\*/g,'').slice(0,100)}…</p></button>)}</div>
      {article&&<article className="reading-detail" aria-live="polite"><div className="meta">브리핑 {article.date}</div><h3>{article.title}</h3><div className="chips">{article.tags.map(t=><span className="chip" key={t.cat+t.group}>{t.cat} / {t.group}</span>)}</div><div className="article-text">{article.text}</div><div className="source-links">{article.links.map((l,i)=><a key={l.url+i} href={l.url} target="_blank" rel="noopener noreferrer">{l.label} · 원문 보기</a>)}</div></article>}
    </div>}
  </section>
}

const emptyFilters={query:'',category:'',group:'',months:null};
function Explorer({data}) {
  const [filters,setFilters]=useState(emptyFilters),[selected,setSelected]=useState(null),[mode,setMode]=useState('technology'),[resetKey,setResetKey]=useState(0),[selectedArticle,setSelectedArticle]=useState(null);
  const [connection,setConnection]=useState(null);
  const visible=useMemo(()=>filterArticles(data.articles,filters),[filters]);
  const grouped=useMemo(()=>groupArticles(visible,mode,filters),[visible,mode,filters]);
  const arranged=useMemo(()=>sphereLayout(grouped.nodes,grouped.edges),[grouped]);
  const active=grouped.nodes.find(n=>n.id===selected);
  const edge=connection&&grouped.edges.find(e=>e.a===connection.a&&e.b===connection.b);
  const labels=edge?[edge.a,edge.b].map(id=>grouped.nodes.find(n=>n.id===id).title):[];
  const readingNode=edge?{...edge,title:labels.join(' · '),labels,connection:true}:active;
  const selectGroup=id=>{setSelected(id);setSelectedArticle(null);setConnection(null)};
  const changeFilters=next=>{setFilters(next);setSelected(null);setSelectedArticle(null);setConnection(null)};
  const changeMode=next=>{setMode(next);setSelected(null);setSelectedArticle(null);setConnection(null)};
  const reset=()=>{changeFilters(emptyFilters);setResetKey(k=>k+1)};
  const showArticles=()=>{requestAnimationFrame(()=>{const panel=document.getElementById('article-panel');panel?.focus({preventScroll:true});panel?.scrollIntoView({block:'start',behavior:'auto'})})};
  const openArticle=id=>{setSelectedArticle(id);showArticles()};
  return <>
    <main className="atlas-main"><Filters data={data} filters={filters} setFilters={changeFilters} onReset={reset}/><div className="atlas-content"><section className="workspace">
      <div className="toolbar"><div><strong>{grouped.nodes.length}개 {mode==='technology'?'키워드':'조직 묶음'}</strong><span id="edgeCount">{visible.length} / {data.articles.length}개 기사</span><p className="map-instruction">점을 선택하면 관련 기사들을 볼 수 있습니다.</p></div><div className="switch" aria-label="탐색 기준"><button aria-pressed={mode==='technology'} onClick={()=>changeMode('technology')}>기술 키워드</button><button aria-pressed={mode==='company'} onClick={()=>changeMode('company')}>조직</button></div></div>
      <Graph resetKey={resetKey} hidden={!visible.length} nodes={arranged} edges={grouped.edges} selected={active?.id} onSelect={selectGroup} onArticle={openArticle} onShowAll={showArticles} onEdge={edge=>{setConnection({a:edge.a,b:edge.b});setSelected(null);setSelectedArticle(null);showArticles()}}/>
      {!visible.length&&<div id="empty">조건에 맞는 기사가 없습니다.<br/><button onClick={reset}>필터 초기화</button></div>}
      <footer><span>드래그: 회전 · 선 클릭: 연결 근거 · 점 크기: 기사 수·깊이</span><span>복수 키워드·조직 허용 · 전체 기사는 중복 제외</span></footer>
    </section>{readingNode&&<ArticlePanel node={readingNode} selectedArticle={selectedArticle} onSelect={setSelectedArticle}/>}</div></main>
  </>
}

export default function App() {
  const [data,setData]=useState(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    setError('');setData(null);
    const timer=setTimeout(()=>controller.abort(),15000);
    let active=true;
    fetch('/api/news-explorer/atlas',{signal:controller.signal,cache:'no-store'})
      .then(readAtlasResponse)
      .then(next=>{
        if(active)setData(next);
      })
      .catch(err=>{if(active)setError(err.name==='AbortError'?'응답이 지연되고 있습니다. 다시 시도해 주세요.':err.message)})
      .finally(()=>clearTimeout(timer));
    return()=>{active=false;clearTimeout(timer);controller.abort()};
  },[attempt]);
  if(!data)return <main className="api-state" aria-live="polite"><div className="eyebrow">NEWS EXPLORER</div><h1>{error?'뉴스를 불러올 수 없습니다':'뉴스를 불러오는 중입니다'}</h1>{error&&<><p role="alert">{error}</p><button onClick={()=>setAttempt(n=>n+1)}>다시 시도</button></>}</main>;
  return <Explorer data={data}/>;
}
