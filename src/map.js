import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import {createIcons,Tent,Toilet,Droplets,Store,LogOut,Navigation,Flag} from 'lucide';

maplibregl.setWorkerUrl(workerUrl);
const icons={Tent,Toilet,Droplets,Store,LogOut,Navigation,Flag};
const iconNames={camp:'tent',toilet:'toilet',water:'droplets',shop:'store',exit:'log-out',start:'navigation',finish:'flag'};
const colors={camp:'#b94f28',toilet:'#716486',water:'#22698e',shop:'#956e26',exit:'#405d6b',start:'#244c3b',finish:'#244c3b'};
const names={camp:'正规营地',toilet:'厕所',water:'饮用水',shop:'士多补给',exit:'下撤口',start:'起点',finish:'终点'};
const important=new Map([['long-ke','第一晚 · 浪茄'],['pak-tam-au','第二晚 · 北潭凹'],['start','北潭涌 · 起点'],['finish','二段终点']]);
const esc=text=>String(text??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const byId=id=>document.getElementById(id);

function svgIcon(category){
  const host=document.createElement('span');
  host.innerHTML=`<i data-lucide="${iconNames[category]}"></i>`;
  createIcons({icons,root:host,attrs:{'aria-hidden':'true','stroke-width':2.2,width:24,height:24}});
  return host.querySelector('svg');
}

async function addPointImages(map,count){
  for(const category of Object.keys(iconNames)){
    const svg=svgIcon(category);svg.setAttribute('stroke','#fff');
    const image=new Image();
    image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));
    await image.decode();
    const canvas=document.createElement('canvas');canvas.width=64;canvas.height=64;
    const ctx=canvas.getContext('2d');
    ctx.beginPath();ctx.arc(32,32,29,0,Math.PI*2);ctx.fillStyle='#fffef9';ctx.fill();
    ctx.beginPath();ctx.arc(32,32,25,0,Math.PI*2);ctx.fillStyle=colors[category];ctx.fill();
    ctx.drawImage(image,14,14,36,36);
    map.addImage('point-'+category,ctx.getImageData(0,0,64,64),{pixelRatio:2});
  }
  for(let n=2;n<=count;n++){
    const canvas=document.createElement('canvas');canvas.width=76;canvas.height=76;
    const ctx=canvas.getContext('2d');
    ctx.beginPath();ctx.arc(38,38,35,0,Math.PI*2);ctx.fillStyle='#fffef9';ctx.fill();
    ctx.beginPath();ctx.arc(38,38,30,0,Math.PI*2);ctx.fillStyle='#244c3b';ctx.fill();
    ctx.fillStyle='#fff';ctx.font='600 29px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(n),38,39);
    map.addImage('cluster-'+n,ctx.getImageData(0,0,76,76),{pixelRatio:2});
  }
}

export async function initGuideMap({data,guide}){
  const shell=byId('map-shell');
  const viewport=document.querySelector('.map-viewport');
  const sourceMap=new Map(data.sources.map(s=>[s.id,s]));
  const assetBase=new URL(import.meta.env.BASE_URL,location.href);
  const assetUrl=path=>new URL(path,assetBase).href;
  Object.assign(guide,{selectedCategories:new Set(),viewMode:'2d',basemap:'map',expanded:false,ready:false});
  let popup,pendingPoint,placeholder,returnScroll=0,returnFocus,inertStates=[],previousOverflow='',statusTimer,labelFrame;
  const labels=[];
  for(const button of document.querySelectorAll('[data-category]'))button.prepend(svgIcon(button.dataset.category));

  function status(state,text){
    if(state)guide.mapState=state;
    const node=byId('map-status');node.textContent=text;node.className='map-status'+(state==='degraded'?' degraded':'');node.hidden=false;
    clearTimeout(statusTimer);
    if(state==='3d')statusTimer=setTimeout(()=>{node.hidden=true;},1800);
  }
  function visiblePois(){return data.pois.filter(p=>important.has(p.id)||guide.selectedCategories.has(p.category));}
  function poiData(){return{type:'FeatureCollection',features:visiblePois().map(p=>({type:'Feature',id:p.id,properties:{id:p.id,category:p.category},geometry:{type:'Point',coordinates:p.coordinates}}))};}
  function refreshFilters(){
    for(const button of document.querySelectorAll('[data-category]'))button.setAttribute('aria-pressed',String(guide.selectedCategories.has(button.dataset.category)));
    const map=guide.map;if(!guide.ready)return;
    const filter=guide.selectedRoute==='all'?null:['==',['get','id'],guide.selectedRoute];
    map.setFilter('route-lines',filter);map.setFilter('route-halo',filter);
    map.getSource('pois').setData(poiData());
  }
  function fitSelected(){
    if(!guide.ready)return;
    const coords=data.routes.filter(r=>guide.selectedRoute==='all'||r.id===guide.selectedRoute).flatMap(r=>r.geometry.coordinates);
    const bounds=coords.reduce((b,p)=>b.extend(p),new maplibregl.LngLatBounds());
    guide.map.fitBounds(bounds,{padding:{top:75,bottom:45,left:35,right:35},pitch:guide.viewMode==='3d'?50:0,bearing:0,duration:500,maxZoom:13.3});
  }
  function setGestures(){
    const map=guide.map;if(!map)return;
    map.cooperativeGestures.disable();
    for(const handler of ['dragPan','scrollZoom','touchZoomRotate','dragRotate','touchPitch','keyboard','doubleClickZoom','boxZoom']){
      if(guide.expanded)map[handler].enable();else map[handler].disable();
    }
  }
  function setExpanded(expanded){
    if(expanded===guide.expanded)return;
    guide.expanded=expanded;
    if(expanded){
      returnScroll=scrollY;returnFocus=document.activeElement;
      placeholder=document.createElement('div');placeholder.style.height=shell.getBoundingClientRect().height+'px';shell.before(placeholder);
      document.body.append(shell);shell.classList.add('is-expanded');shell.setAttribute('role','dialog');shell.setAttribute('aria-modal','true');shell.setAttribute('aria-label','路线地图');
      inertStates=[...document.body.children].filter(el=>el!==shell).map(el=>[el,el.inert]);
      for(const [el]of inertStates)el.inert=true;
      previousOverflow=document.body.style.overflow;document.body.style.overflow='hidden';byId('map-fullscreen').textContent='返回攻略';
      byId('map-fullscreen').focus({preventScroll:true});
    }else{
      for(const [el,inert]of inertStates)el.inert=inert;
      inertStates=[];placeholder.before(shell);placeholder.remove();placeholder=null;
      shell.classList.remove('is-expanded');shell.removeAttribute('role');shell.removeAttribute('aria-modal');shell.removeAttribute('aria-label');
      document.body.style.overflow=previousOverflow;byId('map-fullscreen').textContent='打开地图';
      window.scrollTo({top:returnScroll,behavior:'instant'});returnFocus?.focus({preventScroll:true});
    }
    setGestures();requestAnimationFrame(()=>guide.map?.resize());
  }
  function openPopup(html,coordinates){
    popup?.remove();
    popup=new maplibregl.Popup({className:'map-point-sheet',offset:0,maxWidth:'none',closeOnClick:false,focusAfterOpen:false}).setLngLat(coordinates).setHTML(html).addTo(guide.map);
    shell.classList.add('has-point');popup.on('close',()=>shell.classList.remove('has-point'));
    popup.getElement().setAttribute('role','dialog');popup.getElement().setAttribute('aria-label','点位详情');
    popup.getElement().querySelector('.maplibregl-popup-close-button').setAttribute('aria-label','关闭点位详情');
  }
  function showPoint(p){
    const source=sourceMap.get(p.sourceIds[0]);
    const navigation=`https://uri.amap.com/marker?position=${p.coordinates[0]},${p.coordinates[1]}&name=${encodeURIComponent(p.name)}&src=maclehose-guide&coordinate=wgs84&callnative=0`;
    guide.lastLocated=p.id;
    openPopup(`<span class="point-sheet-kind">${esc(names[p.category])}</span><strong>${esc(p.name)}</strong><p>${esc(p.note)}</p><p class="point-sheet-precision">${esc(p.precision)}</p><div class="point-sheet-links"><a href="${esc(source.url)}" target="_blank" rel="noreferrer">核对来源</a><a href="${esc(navigation)}" target="_blank" rel="noreferrer">地图定位</a></div>`,p.coordinates);
  }
  function showList(points){
    openPopup(`<strong class="point-list-title">${points.length}处点位</strong>${points.map(p=>`<button class="point-choice" type="button" data-point-id="${esc(p.id)}"><i data-lucide="${iconNames[p.category]}"></i><span>${esc(p.name)}</span></button>`).join('')}`,guide.map.getCenter().toArray());
    createIcons({icons,root:popup.getElement(),attrs:{'aria-hidden':'true'}});
  }
  function locate(id){
    const p=data.pois.find(p=>p.id===id);if(!p)return;
    if(!guide.ready){pendingPoint=id;status(null,'地图正在准备，稍后定位…');return;}
    if(!important.has(id)){guide.selectedCategories.add(p.category);refreshFilters();}
    if(!guide.expanded)window.scrollTo({top:byId('map-section').getBoundingClientRect().top+scrollY-70,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    guide.map.flyTo({center:p.coordinates,zoom:14.3,pitch:guide.viewMode==='3d'?50:0,duration:500,essential:false});showPoint(p);
  }
  async function selectMapPoint(event){
    const map=guide.map;
    const box=[[event.point.x-23,event.point.y-23],[event.point.x+23,event.point.y+23]];
    const hits=map.queryRenderedFeatures(box,{layers:['poi-icons','poi-clusters']});
    if(!hits.length)return;
    hits.sort((a,b)=>map.project(a.geometry.coordinates).dist(event.point)-map.project(b.geometry.coordinates).dist(event.point));
    const hit=hits[0];
    if(hit.properties.cluster){
      try{
        const source=map.getSource('pois');const zoom=await source.getClusterExpansionZoom(hit.properties.cluster_id);
        if(zoom<=17.5&&map.getZoom()<16){map.easeTo({center:hit.geometry.coordinates,zoom:Math.min(zoom+.7,17.5),duration:450});}
        else{const leaves=await source.getClusterLeaves(hit.properties.cluster_id,hit.properties.point_count,0);showList(leaves.map(f=>data.pois.find(p=>p.id===f.properties.id)).filter(Boolean));}
      }catch{status(null,'点位正在更新，请再点一次或打开“点位”列表。');}
    }else{
      const nearby=new Map();
      for(const f of map.querySourceFeatures('pois'))if(!f.properties.cluster&&map.project(f.geometry.coordinates).dist(event.point)<24)nearby.set(f.properties.id,data.pois.find(p=>p.id===f.properties.id));
      const points=[...nearby.values()].filter(Boolean);
      if(points.length>1)showList(points);else{const p=data.pois.find(p=>p.id===hit.properties.id);if(p)showPoint(p);}
    }
  }
  function scheduleLabels(){
    if(labelFrame)return;
    labelFrame=requestAnimationFrame(()=>{
      labelFrame=null;if(!guide.ready)return;
      const ids=new Set(guide.map.queryRenderedFeatures({layers:['poi-icons']}).map(f=>f.properties.id));
      const area=viewport.getBoundingClientRect();
      const sheet=popup?.getElement().getBoundingClientRect();
      const candidates=labels.map(item=>({...item,rect:item.el.getBoundingClientRect()}));
      const placed=[];
      for(const item of candidates){
        const r=item.rect;
        const show=ids.has(item.id)&&r.left>area.left+4&&r.right<area.right-4&&r.top>area.top+65&&r.bottom<area.bottom-15&&(!sheet||r.bottom<sheet.top-7)&&!placed.some(b=>r.left<b.right+8&&r.right>b.left-8&&r.top<b.bottom+5&&r.bottom>b.top-5);
        item.el.style.visibility=show?'visible':'hidden';if(show)placed.push(r);
      }
    });
  }

  byId('route-select').addEventListener('change',event=>{guide.selectedRoute=event.target.value;refreshFilters();fitSelected();});
  for(const button of document.querySelectorAll('[data-category]'))button.addEventListener('click',()=>{
    const category=button.dataset.category;
    if(guide.selectedCategories.has(category))guide.selectedCategories.delete(category);else guide.selectedCategories.add(category);
    guide.selectedCategory=guide.selectedCategories.has(category)?category:[...guide.selectedCategories][0]||null;
    refreshFilters();
  });
  for(const button of document.querySelectorAll('[data-basemap]'))button.addEventListener('click',()=>{
    if(!guide.ready)return;
    guide.basemap=button.dataset.basemap;
    guide.map.setLayoutProperty('base-map','visibility',guide.basemap==='map'?'visible':'none');
    guide.map.setLayoutProperty('base-imagery','visibility',guide.basemap==='imagery'?'visible':'none');
    for(const item of document.querySelectorAll('[data-basemap]'))item.setAttribute('aria-pressed',String(item.dataset.basemap===guide.basemap));
    byId('basemap-credit').textContent=guide.basemap==='imagery'?'Aerial Photograph from Lands Department':'Map from Lands Department';
  });
  byId('map-reset').addEventListener('click',()=>{popup?.remove();guide.selectedRoute='all';byId('route-select').value='all';refreshFilters();fitSelected();});
  byId('map-points').addEventListener('click',()=>{if(guide.ready)showList(visiblePois());});
  byId('map-tilt').addEventListener('click',()=>{
    if(!guide.ready||guide.mapState!=='3d')return;
    guide.viewMode=guide.viewMode==='2d'?'3d':'2d';
    byId('map-tilt').setAttribute('aria-pressed',String(guide.viewMode==='3d'));
    byId('map-tilt').setAttribute('aria-label',guide.viewMode==='3d'?'当前三维视图，切换至平面':'当前平面视图，切换至三维');
    for(const item of document.querySelectorAll('[data-view]'))item.classList.toggle('is-current',item.dataset.view===guide.viewMode);
    guide.map.easeTo({pitch:guide.viewMode==='3d'?55:0,duration:450});
  });
  byId('map-fullscreen').addEventListener('click',()=>setExpanded(!guide.expanded));
  document.addEventListener('click',event=>{
    const point=event.target.closest('[data-locate],[data-point-id]');if(point)locate(point.dataset.locate||point.dataset.pointId);
  });
  document.addEventListener('keydown',event=>{
    if(!guide.expanded)return;
    if(event.key==='Escape'){event.preventDefault();setExpanded(false);}
    if(event.key==='Tab'){
      const elements=[...shell.querySelectorAll('button:not(:disabled),select,summary,a,canvas[tabindex]')].filter(el=>el.getClientRects().length);
      const first=elements[0],last=elements.at(-1);
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    }
  });
  byId('map-sources').addEventListener('toggle',()=>{if(byId('map-sources').open)popup?.remove();});

  let demAvailable=false;
  try{const response=await fetch(assetUrl('terrain/12/3349/1786.png'));const bytes=new Uint8Array(await response.arrayBuffer());demAvailable=response.ok&&bytes[0]===137&&bytes[1]===80;}catch{/* The guide stays readable without terrain. */}
  try{
    const api='https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/';
    const map=guide.map=new maplibregl.Map({container:'terrain-map',center:[114.356,22.399],zoom:11.6,pitch:0,bearing:0,maxZoom:18,minZoom:10,maxBounds:[[114.29,22.34],[114.41,22.46]],cooperativeGestures:false,attributionControl:false,style:{version:8,sources:{base:{type:'raster',tiles:[api+'basemap/WGS84/{z}/{x}/{y}.png'],tileSize:256,minzoom:10,maxzoom:20},imagery:{type:'raster',tiles:[api+'imagery/WGS84/{z}/{x}/{y}.png'],tileSize:256,maxzoom:20},labels:{type:'raster',tiles:[api+'label/hk/sc/WGS84/{z}/{x}/{y}.png'],tileSize:256,maxzoom:20},dem:{type:'raster-dem',tiles:[`${assetBase.href}terrain/{z}/{x}/{y}.png`],tileSize:256,encoding:'terrarium',maxzoom:12,bounds:[114.29,22.34,114.41,22.46]}},layers:[{id:'base-map',type:'raster',source:'base',paint:{'raster-saturation':-.15}},{id:'base-imagery',type:'raster',source:'imagery',layout:{visibility:'none'}},{id:'place-labels',type:'raster',source:'labels'}]}});
    setGestures();map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right');map.addControl(new maplibregl.ScaleControl({maxWidth:90,unit:'metric'}),'bottom-left');
    map.on('error',event=>{
      if(event.sourceId==='dem'||/\/terrain\//.test(event.error?.message||'')){map.setTerrain(null);status('degraded','地形加载失败，当前显示平面路线；路书仍可查看。');}
      else if(event.sourceId==='imagery'||event.sourceId==='labels')status(null,'影像或地名加载失败，可切回“地图”继续查看。');
    });
    map.on('load',async()=>{
      try{
        await addPointImages(map,data.pois.length);
        map.addSource('routes',{type:'geojson',data:{type:'FeatureCollection',features:data.routes.map(r=>({type:'Feature',properties:{id:r.id,color:r.color},geometry:r.geometry}))}});
        map.addLayer({id:'route-halo',type:'line',source:'routes',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#fffef8','line-width':8,'line-opacity':.95}});
        map.addLayer({id:'route-lines',type:'line',source:'routes',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':['get','color'],'line-width':4.5}});
        map.addSource('connectors',{type:'geojson',data:{type:'FeatureCollection',features:data.connectors.map(c=>({type:'Feature',properties:{id:c.id},geometry:c.geometry}))}});
        map.addLayer({id:'connector-lines',type:'line',source:'connectors',paint:{'line-color':'#6e7891','line-width':3,'line-dasharray':[2,2]}});
        map.addSource('pois',{type:'geojson',data:poiData(),cluster:true,clusterRadius:42,clusterMaxZoom:17});
        map.addLayer({id:'poi-icons',type:'symbol',source:'pois',filter:['!', ['has','point_count']],layout:{'icon-image':['concat','point-',['get','category']],'icon-allow-overlap':false}});
        map.addLayer({id:'poi-clusters',type:'symbol',source:'pois',filter:['has','point_count'],layout:{'icon-image':['concat','cluster-',['to-string',['get','point_count']]],'icon-allow-overlap':true}});
        guide.ready=true;refreshFilters();
        for(const [id,text]of important){
          const el=document.createElement('div');el.className='map-place-label';el.textContent=text;el.style.visibility='hidden';
          new maplibregl.Marker({element:el,anchor:'bottom',offset:[0,-19]}).setLngLat(data.pois.find(p=>p.id===id).coordinates).addTo(map);labels.push({id,el});
        }
        map.on('click',event=>{selectMapPoint(event).catch(()=>status(null,'点位暂未准备好，请重试或打开点位列表。'));});
        map.on('mousemove',event=>{map.getCanvas().style.cursor=map.queryRenderedFeatures(event.point,{layers:['poi-icons','poi-clusters']}).length?'pointer':guide.expanded?'grab':'';});
        map.on('render',scheduleLabels);
        if(demAvailable)map.setTerrain({source:'dem',exaggeration:1.25});else status('degraded','地形加载失败，当前显示平面路线；路书仍可查看。');
        fitSelected();if(pendingPoint){locate(pendingPoint);pendingPoint=null;}
      }catch(error){status('degraded','地图点位加载失败，请使用下方点位列表和每日路书。');console.warn('Map points:',error.message);}
    });
    const samples=data.routes.map(r=>r.profile.reduce((best,p)=>p.elevation>best.elevation?p:best).coordinates);
    function checkTerrain(){
      if(!demAvailable||guide.mapState==='degraded'||!map.getTerrain())return;
      guide.terrainSamples=samples.map(coordinates=>({coordinates,elevation:map.queryTerrainElevation(coordinates)}));
      if(guide.terrainSamples.some(p=>Number.isFinite(p.elevation)&&p.elevation>30)&&guide.mapState!=='3d')status('3d','地形数据已就绪，可切换3D。');
    }
    map.on('idle',checkTerrain);map.on('sourcedata',event=>{if(event.sourceId==='dem')checkTerrain();});
    setTimeout(()=>{if(guide.mapState==='loading'){map.setTerrain(null);status('degraded','地形仍未加载完成，先查看平面路线；可刷新重试。');}},25000);
  }catch(error){status('degraded','此设备暂未开启地图；下方点位列表、每日路书和轨迹仍可使用。');console.warn('Map initialization:',error.message);}
}
