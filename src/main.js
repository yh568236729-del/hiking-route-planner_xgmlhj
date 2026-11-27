import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import './style.css';

maplibregl.setWorkerUrl(workerUrl);

const assetBase = new URL(import.meta.env.BASE_URL, location.href);
const assetUrl = path => new URL(path, assetBase).href;

const data = await fetch(assetUrl('data/guide.json')).then(r => { if (!r.ok) throw new Error('攻略数据加载失败'); return r.json(); });
const guide = window.__guide = { data, map: null, mapState: 'loading', terrainSamples: [], selectedRoute: 'all', selectedCategory: null, lastLocated: null };
const byId = id => document.getElementById(id);
const esc = text => String(text ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const sourceMap = new Map(data.sources.map(s => [s.id, s]));
const km = value => Number(value).toFixed(2);
const categoryNames = { start: '起点', finish: '终点', camp: '营地', toilet: '厕所', water: '饮用水', shop: '士多范围', exit: '下撤口' };
const pointButton = (id, label = '在地图查看') => `<button type="button" data-locate="${esc(id)}">${label}</button>`;
const sourceLink = id => { const s = sourceMap.get(id); return s ? `<a class="small-source" href="${esc(s.url)}" target="_blank" rel="noreferrer">${esc(s.title)}</a>` : ''; };

function renderContent() {
  byId('route-metrics').innerHTML = data.routes.map(r => `<article class="metric-row"><div>${esc(r.name)}<strong>${r.officialKm.toFixed(1)} km</strong><span>官方公布里程</span></div><div>已绘路径<strong>${km(r.measuredKm)} km</strong><span>坐标计算，不含支线</span></div><div>估算爬升<strong>约${r.ascent} m</strong><span>高程采样与平滑</span></div><p>${r.id === 'mc_1' ? '官方已绘线与公布里程存在差异。东坝是途中地点，不能把东坝起步的精华段当作完整第一段。' : '路线由官方坐标反转为正走方向；M021施工段以现场临时改道为准，不能把地图基线当作实时通行保证。'}</p></article>`).join('');
  byId('day-plans').innerHTML = data.days.map(day => `<article class="day-plan"><div class="day-sidebar"><p class="day-label">${esc(day.label)}</p><h3>${esc(day.title)}</h3><div class="timing-notes"><p>${esc(day.walk)}</p><p>${esc(day.rest)}</p><p>${esc(day.camp)}</p></div></div><div class="timeline">${day.steps.map(([time, title, text, id]) => `<div class="timeline-stop"><time>${esc(time)}</time><h4>${esc(title)}</h4><p>${esc(text)}</p>${id ? pointButton(id) : ''}</div>`).join('')}</div></article>`).join('');
  byId('camp-plans').innerHTML = data.nights.map(n => `<article class="camp-plan"><div class="camp-heading"><p class="camp-number">第${n.night === 1 ? '一' : '二'}晚</p><h3>${esc(n.title)}</h3><p class="camp-subtitle">${esc(n.subtitle)}</p><p class="camp-setup">${esc(n.detail)}</p>${pointButton(n.campId, '定位营地与进出路线')}</div><div class="camp-facts">${[['正规营地与范围',n.legalNote],['到场怎么选位',n.boundaryNote],['厕所与水',n.waterPlan],['营位及政策',n.capacityNote],['满位或条件不符时',n.backup]].map(([title,text])=>`<div class="camp-fact"><strong>${title}</strong><p>${esc(text)}</p></div>`).join('')}<div class="camp-links"><a href="${esc(n.officialUrl)}" target="_blank" rel="noreferrer">官方营地资料</a><a href="${esc(n.mapUrl)}" target="_blank" rel="noreferrer">官方营地位置图</a>${n.night === 1 ? '<a href="https://www.hiking.gov.hk/console/public/uploads/news/6850ba022cbf9.pdf" target="_blank" rel="noreferrer">当前施工影响图</a>' : ''}</div></div></article>`).join('');
  byId('water-details').className = 'water-detail';
  byId('water-details').innerHTML = `<p><strong>先算到首个已确认补给的水</strong><br>${esc(data.water.calculation)}</p><p>${esc(data.water.note)}</p><p><strong>第二天不要直接背包上营地</strong><br>${esc(data.water.day2)}</p>`;
  byId('exit-plans').innerHTML = ['exit-east-dam','exit-sai-wan','exit-pak-tam-au'].map(id => { const p = data.pois.find(p=>p.id===id); return `<article class="exit-option"><h3>${esc(p.name)}</h3><p>${esc(p.note)}</p>${pointButton(id)}</article>`; }).join('');
  byId('budget').innerHTML = '<h3>费用只做预留，不当实时价格</h3>' + data.budget.map(b=>`<div class="budget-row"><strong>${esc(b.name)}</strong><span>${esc(b.amount)}</span><span>${esc(b.note)}</span></div>`).join('');
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('maclehose-gear') || '{}'); } catch { /* Storage can be unavailable in private browsers. */ }
  byId('gear-list').innerHTML = data.equipment.map((g, gi)=>`<div class="gear-group"><h3>${esc(g.group)}</h3>${g.items.map((text, i)=>`<label class="gear-item"><input type="checkbox" data-gear="${gi}-${i}" ${saved[`${gi}-${i}`] ? 'checked' : ''}><span>${esc(text)}</span></label>`).join('')}</div>`).join('');
  byId('gear-list').addEventListener('change', e => { if (e.target.dataset.gear) { saved[e.target.dataset.gear] = e.target.checked; try { localStorage.setItem('maclehose-gear', JSON.stringify(saved)); } catch { document.querySelector('.save-label').textContent = '当前浏览器未允许保存，勾选仅本次有效'; } } });
  byId('honest-limits').innerHTML = `<ul>${data.honestLimits.map(text=>`<li>${esc(text)}</li>`).join('')}</ul>`;
  byId('source-list').innerHTML = data.sources.map(s=>`<div class="source-row"><a href="${esc(s.url)}" target="_blank" rel="noreferrer">${esc(s.title)}</a><p>${esc(s.note)} · 核验 ${esc(s.checkedAt)}</p></div>`).join('');
  byId('point-count').textContent = `${data.pois.length}处`;
  byId('point-list').innerHTML = data.pois.map(p=>`<article class="point-row"><strong>${esc(categoryNames[p.category])} · ${esc(p.name)}</strong><p>${esc(p.note)}</p><p class="point-precision">定位依据：${esc(p.precision)}</p>${pointButton(p.id)}${sourceLink(p.sourceIds[0])}</article>`).join('');
  renderProfiles();
}

function renderProfiles() {
  byId('elevation-profile').innerHTML = data.routes.map(r => {
    const width = 490, height = 145, top = 20, baseline = 119, max = 360;
    const pts = r.profile.map(p=>[12 + p.km / r.measuredKm * (width-24), baseline - Math.max(0,p.elevation) / max * 90]);
    const path = pts.map((p,i)=>`${i?'L':'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    const fill = `${path} L${pts.at(-1)[0]},${baseline} L${pts[0][0]},${baseline} Z`;
    return `<div><p class="profile-name">${esc(r.name)}</p><svg class="profile-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(r.name)}海拔剖面，估算爬升${r.ascent}米"><path d="M12 ${baseline}H478 M12 ${top+19}H478" stroke="#cbd5c3" stroke-dasharray="3 5"/><path d="${fill}" fill="${r.color}" opacity=".12"/><path d="${path}" fill="none" stroke="${r.color}" stroke-width="2.5"/><text x="12" y="${top+11}" font-size="12" fill="#59665d">约300m</text><text x="12" y="140" font-size="12" fill="#59665d">0 km</text><text x="478" y="140" text-anchor="end" font-size="12" fill="#59665d">${km(r.measuredKm)} km 已绘路径</text></svg></div>`;
  }).join('');
}

function setMapStatus(state, text) {
  guide.mapState = state;
  const node = byId('map-status');
  node.textContent = text; node.className = `map-status ${state === '3d' ? 'ready' : state}`;
}

function updateFilters() {
  const map = guide.map;
  if (!map?.getLayer('route-lines')) return;
  const routeFilter = guide.selectedRoute === 'all' ? null : ['==',['get','id'],guide.selectedRoute];
  map.setFilter('route-lines',routeFilter); map.setFilter('route-halo',routeFilter);
  map.setFilter('poi-circles', guide.selectedCategory ? ['any',['==',['get','category'],guide.selectedCategory],['in',['get','category'],['literal',['start','finish']]]] : null);
  for (const node of document.querySelectorAll('[data-category]')) node.setAttribute('aria-pressed',String(node.dataset.category === guide.selectedCategory));
  if (guide.selectedRoute !== 'all') {
    const r = data.routes.find(r=>r.id===guide.selectedRoute);
    fitLine(r.geometry.coordinates);
  } else fitAll();
}

function boundsOf(coords) { return coords.reduce((b,p)=>b.extend(p),new maplibregl.LngLatBounds()); }
function fitLine(coords) { guide.map.fitBounds(boundsOf(coords), { padding: {top:100,bottom:70,left:40,right:40}, pitch:45, bearing:-15, duration:650, maxZoom:13.1 }); }
function fitAll() { fitLine(data.routes.flatMap(r=>r.geometry.coordinates)); }
function locate(id) {
  const p = data.pois.find(p=>p.id===id);
  if (!p || !guide.map) return;
  guide.lastLocated = id;
  const y = byId('map-section').getBoundingClientRect().top + scrollY - 70;
  window.scrollTo({top:y,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
  guide.map.flyTo({center:p.coordinates,zoom:14,pitch:guide.mapState==='3d'?55:0,duration:650,essential:false});
  showPoint(p);
}
let popup;
function showPoint(p) {
  popup?.remove();
  const navigation = `https://uri.amap.com/marker?position=${p.coordinates[0]},${p.coordinates[1]}&name=${encodeURIComponent(p.name)}&src=maclehose-guide&coordinate=wgs84&callnative=0`;
  const source = sourceMap.get(p.sourceIds[0]);
  popup = new maplibregl.Popup({offset:12,maxWidth:'310px',closeButton:true}).setLngLat(p.coordinates).setHTML(`<strong>${esc(p.name)}</strong><p>${esc(p.note)}</p><p>${esc(p.precision)}</p><a href="${esc(source.url)}" target="_blank" rel="noreferrer">核对来源</a><a href="${navigation}" target="_blank" rel="noreferrer">地图定位</a>`).addTo(guide.map);
}

async function initMap() {
  const terrainUrl = assetUrl('terrain/12/3349/1786.png');
  let demAvailable = false;
  try { const r = await fetch(terrainUrl); if (!r.ok) throw new Error(String(r.status)); const b = new Uint8Array(await r.arrayBuffer()); demAvailable = b[0]===137 && b[1]===80; } catch { /* A visible two-dimensional fallback is created below. */ }
  try {
    const map = guide.map = new maplibregl.Map({container:'terrain-map',center:[114.356,22.399],zoom:11.6,pitch:50,bearing:-15,maxZoom:16,minZoom:10,maxBounds:[[114.29,22.34],[114.41,22.46]],cooperativeGestures:true,attributionControl:false,style:{version:8,sources:{base:{type:'raster',tiles:['https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/basemap/WGS84/{z}/{x}/{y}.png'],tileSize:256,minzoom:10,maxzoom:20,attribution:'© Map from Lands Department'},dem:{type:'raster-dem',tiles:[`${assetBase.href}terrain/{z}/{x}/{y}.png`],tileSize:256,encoding:'terrarium',maxzoom:12,bounds:[114.29,22.34,114.41,22.46],attribution:'Mapzen / AWS Terrain · USGS / NOAA'}},layers:[{id:'base',type:'raster',source:'base',paint:{'raster-saturation':-.35,'raster-contrast':.06}}]}});
    map.addControl(new maplibregl.NavigationControl({visualizePitch:true}),'top-right');
    map.addControl(new maplibregl.AttributionControl({compact:true}),'bottom-right');
    map.addControl(new maplibregl.ScaleControl({maxWidth:100,unit:'metric'}),'bottom-left');
    map.on('error', e => { if (e.sourceId === 'dem' || /\/terrain\//.test(e.error?.message||'')) { map.setTerrain(null); setMapStatus('degraded','地形加载失败，已显示二维路线；路书和点位仍可查看。'); } });
    map.on('load',()=>{
      const routeFeatures = data.routes.map(r=>({type:'Feature',properties:{id:r.id,color:r.color},geometry:r.geometry}));
      map.addSource('routes',{type:'geojson',data:{type:'FeatureCollection',features:routeFeatures}});
      map.addLayer({id:'route-halo',type:'line',source:'routes',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#ffffff','line-width':8,'line-opacity':.9}});
      map.addLayer({id:'route-lines',type:'line',source:'routes',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':['get','color'],'line-width':4.5}});
      map.addSource('connectors',{type:'geojson',data:{type:'FeatureCollection',features:data.connectors.map(c=>({type:'Feature',properties:{id:c.id,name:c.name},geometry:c.geometry}))}});
      map.addLayer({id:'connector-lines',type:'line',source:'connectors',paint:{'line-color':'#626e86','line-width':3,'line-dasharray':[2,2]}});
      map.addSource('pois',{type:'geojson',data:{type:'FeatureCollection',features:data.pois.map(p=>({type:'Feature',properties:{id:p.id,category:p.category},geometry:{type:'Point',coordinates:p.coordinates}}))}});
      map.addLayer({id:'poi-circles',type:'circle',source:'pois',paint:{'circle-radius':['match',['get','category'],'camp',8,'start',8,'finish',8,6],'circle-color':['match',['get','category'],'camp','#bd5930','water','#2d7094','toilet','#6f6b88','shop','#94702f','exit','#405c6b','#244c3b'],'circle-stroke-color':'#fff','circle-stroke-width':2}});
      map.on('click','poi-circles',e=>{const p=data.pois.find(p=>p.id===e.features[0].properties.id);if(p)showPoint(p);});
      map.on('mouseenter','poi-circles',()=>map.getCanvas().style.cursor='pointer'); map.on('mouseleave','poi-circles',()=>map.getCanvas().style.cursor='');
      for (const [id,label] of [['start','北潭涌 · 起点'],['long-ke','第一晚 · 浪茄'],['pak-tam-au','第二晚 · 北潭凹'],['finish','二段终点']]) {
        const el=document.createElement('div');el.className='map-place-label';el.textContent=label;el.style.cssText='background:#fffefaed;color:#244c3b;font:600 12px/1.4 "Microsoft YaHei",sans-serif;border-radius:3px;padding:4px 7px;box-shadow:0 1px 5px #0002;pointer-events:none;transform:translateY(-16px)';
        new maplibregl.Marker({element:el,anchor:'bottom',offset:[0,-13]}).setLngLat(data.pois.find(p=>p.id===id).coordinates).addTo(map);
      }
      if (demAvailable) map.setTerrain({source:'dem',exaggeration:1.25});
      else setMapStatus('degraded','地形加载失败，已显示二维路线；路书和点位仍可查看。');
      fitAll();
    });
    const sampleCoords = data.routes.map(r=>r.profile.reduce((best,p)=>p.elevation>best.elevation?p:best).coordinates);
    const checkTerrain = ()=>{
      if(!demAvailable || guide.mapState==='degraded' || !map.getTerrain())return;
      guide.terrainSamples = sampleCoords.map(coordinates=>({coordinates,elevation:map.queryTerrainElevation(coordinates)}));
      if(guide.terrainSamples.some(p=>Number.isFinite(p.elevation)&&p.elevation>30))setMapStatus('3d','真实三维地形已就绪 · 点位可点开查看');
    };
    map.on('idle',checkTerrain); map.on('sourcedata',e=>{if(e.sourceId==='dem')checkTerrain();});
    setTimeout(()=>{if(guide.mapState==='loading'){setMapStatus('degraded','地形仍未就绪，先查看二维路线；可刷新重试三维。');map.setTerrain(null);}},25000);
  } catch (error) {
    setMapStatus('degraded','设备暂不能开启三维地图，请展开下方点位列表和每日路书。');
    byId('terrain-map').innerHTML='<div style="padding:70px 25px;max-width:540px"><h3>路书仍在，路线数据也已保留。</h3><p>当前设备或网络没有成功开启地图。可下载GPX，用独立离线地图核对，或展开下面的全部点位。</p></div>';
    console.warn('Map initialization failed:',error.message);
  }
}

renderContent();
document.addEventListener('click',e=>{const button=e.target.closest('[data-locate]');if(button)locate(button.dataset.locate);});
byId('route-select').addEventListener('change',e=>{guide.selectedRoute=e.target.value;updateFilters();});
for(const button of document.querySelectorAll('[data-category]'))button.addEventListener('click',()=>{guide.selectedCategory=guide.selectedCategory===button.dataset.category?null:button.dataset.category;updateFilters();});
byId('map-reset').addEventListener('click',()=>{popup?.remove();guide.selectedRoute='all';byId('route-select').value='all';updateFilters();});
byId('map-tilt').addEventListener('click',()=>{if(guide.map)guide.map.easeTo({pitch:guide.map.getPitch()>20?0:60,duration:500});});
byId('map-fullscreen').addEventListener('click',async()=>{
  const shell=byId('map-shell');
  if(document.fullscreenElement){await document.exitFullscreen();return;}
  if(shell.classList.contains('is-expanded')){shell.classList.remove('is-expanded');byId('map-fullscreen').textContent='全屏';guide.map?.resize();return;}
  shell.classList.add('is-expanded');byId('map-fullscreen').textContent='退出';
  try{await shell.requestFullscreen();}catch{/* iOS Safari uses the expanded layout fallback. */}
  guide.map?.resize();
});
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement){byId('map-shell').classList.remove('is-expanded');byId('map-fullscreen').textContent='全屏';}guide.map?.resize();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){byId('map-shell').classList.remove('is-expanded');byId('map-fullscreen').textContent='全屏';guide.map?.resize();}});
initMap();
if('serviceWorker' in navigator)navigator.serviceWorker.register(assetUrl('sw.js'), {scope:assetBase.pathname}).then(()=>navigator.serviceWorker.ready).then(()=>{byId('offline-status').textContent='离线阅读已准备：正文、轨迹和已加载的地形可保留；在线底图、外部导航和最新公告仍需网络。';}).catch(()=>{byId('offline-status').textContent='本浏览器未启用离线缓存；出发前请下载GPX并保存路书。';});
