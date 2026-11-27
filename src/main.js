import './style.css';
import './map.css';
import {initGuideMap} from './map.js';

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


renderContent();
initGuideMap({data,guide});
if('serviceWorker' in navigator)navigator.serviceWorker.register(assetUrl('sw.js'), {scope:assetBase.pathname}).then(()=>navigator.serviceWorker.ready).then(()=>{byId('offline-status').textContent='离线阅读已准备：正文、轨迹和已加载的地形可保留；在线底图、外部导航和最新公告仍需网络。';}).catch(()=>{byId('offline-status').textContent='本浏览器未启用离线缓存；出发前请下载GPX并保存路书。';});
