import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const origin=process.env.GUIDE_URL||'http://127.0.0.1:4183/hiking-route-planner_xgmlhj/';
const folder=process.env.QA_OUTPUT||'artifacts/mobile-map';
await mkdir(folder,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const report={origin,checkedAt:new Date().toISOString(),checks:[],skipped:0};
const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:'block'});
const page=await context.newPage();
const errors=[],tiles=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('response',r=>{if(/mapapi\.hkmapservice\.gov\.hk/.test(r.url()))tiles.push({url:r.url(),status:r.status()});});
const camera=()=>page.evaluate(()=>{const m=window.__guide.map;return[m.getCenter().lng,m.getCenter().lat,m.getZoom(),m.getPitch(),m.getBearing()];});
async function settled(){await page.waitForFunction(()=>!window.__guide.map.isMoving());await page.waitForTimeout(250);}
function sameCamera(before,after){before.forEach((n,i)=>assert.ok(Math.abs(n-after[i])<1e-6,`camera changed at ${i}: ${n} -> ${after[i]}`));}
async function screenshot(name){await page.locator('#map-shell').screenshot({path:`${folder}/${name}.png`});}
try{
  await page.goto(origin,{waitUntil:'networkidle',timeout:90000});
  await page.waitForFunction(()=>window.__guide?.mapState==='3d',null,{timeout:60000});
  await settled();
  assert.equal(await page.evaluate(()=>window.__guide.viewMode),'2d');
  assert.equal((await camera())[3],0);
  assert.ok(await page.evaluate(()=>window.__guide.terrainSamples.some(s=>s.elevation>30)));
  assert.ok(tiles.some(t=>t.url.includes('/label/hk/sc/')&&t.status===200),'official Chinese labels not loaded');
  assert.equal(await page.evaluate(()=>window.__guide.map.dragPan.isEnabled()),false);
  assert.equal(await page.locator('.maplibregl-canvas').evaluate(el=>getComputedStyle(el).touchAction),'pan-y');
  await page.waitForFunction(()=>document.querySelector('#map-status').hidden);
  await page.locator('#map-shell').scrollIntoViewIfNeeded();
  await screenshot('preview-390');
  report.checks.push({name:'real-terrain-chinese-labels-2d-preview',passed:true});

  await page.evaluate(()=>window.__guide.map.jumpTo({center:[114.36,22.4],zoom:12.6,bearing:18,pitch:0}));
  await settled();const before=await camera();
  for(const category of ['toilet','water'])await page.locator(`[data-category="${category}"]`).click();
  await settled();sameCamera(before,await camera());
  assert.equal(await page.locator('[data-category="toilet"]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('[data-category="water"]').getAttribute('aria-pressed'),'true');
  await page.locator('[data-category="toilet"]').click();
  await settled();sameCamera(before,await camera());
  assert.equal(await page.locator('[data-category="water"]').getAttribute('aria-pressed'),'true');
  report.checks.push({name:'independent-multiple-filters-preserve-entire-camera',camera:before,passed:true});

  const imageryResponse=page.waitForResponse(r=>r.url().includes('/xyz/imagery/')&&r.status()===200,{timeout:45000});
  await page.locator('[data-basemap="imagery"]').click();
  await imageryResponse;
  await page.waitForFunction(()=>window.__guide.map.isSourceLoaded('imagery'),null,{timeout:45000});
  sameCamera(before,await camera());
  assert.ok(tiles.some(t=>t.url.includes('/imagery/')&&t.status===200),'actual official imagery not loaded');
  assert.match(await page.locator('#basemap-credit').innerText(),/Aerial Photograph/);
  await page.locator('#map-tilt').click();await settled();
  assert.ok((await camera())[3]>45);
  assert.equal(await page.evaluate(()=>window.__guide.map.getTerrain().source),'dem');
  assert.equal(await page.locator('#map-tilt').getAttribute('aria-pressed'),'true');
  await screenshot('imagery-3d-390');
  await page.locator('#map-tilt').click();await settled();
  await page.locator('[data-basemap="map"]').click();
  report.checks.push({name:'real-imagery-and-3d-switch-preserve-location',imageryTiles:tiles.filter(t=>t.url.includes('/imagery/')&&t.status===200).length,passed:true});

  await page.locator('#map-fullscreen').focus();
  const readingPosition=await page.evaluate(()=>scrollY);
  await page.locator('#map-fullscreen').click();
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(()=>window.__guide.map.dragPan.isEnabled()),true);
  assert.ok(await page.locator('main').evaluate(el=>el.inert));
  assert.equal(await page.locator('#map-shell').getAttribute('aria-modal'),'true');
  // Dispatch a real touch drag in an anonymous Chrome context, never a mocked map.
  const session=await context.newCDPSession(page);
  const box=await page.locator('#terrain-map').boundingBox();
  const start={x:Math.round(box.x+box.width*.48),y:Math.round(box.y+box.height*.54)};
  const dragBefore=await camera();
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...start,id:1}]});
  for(let i=1;i<=6;i++){
    await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start.x+i*12,y:start.y+i*6,id:1}]});
    await page.waitForTimeout(35);
  }
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await settled();
  assert.ok(Math.abs(dragBefore[0]-(await camera())[0])>1e-4,'touch drag failed to move map');
  await screenshot('full-map-390');
  await page.locator('#map-fullscreen').click();
  await page.waitForTimeout(300);
  assert.ok(Math.abs(readingPosition-await page.evaluate(()=>scrollY))<2,'reading position not restored');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'map-fullscreen');
  assert.equal(await page.locator('main').evaluate(el=>el.inert),false);
  assert.equal(await page.evaluate(()=>window.__guide.map.dragPan.isEnabled()),false);
  report.checks.push({name:'real-single-finger-drag-and-return-scroll-focus',passed:true});

  await page.locator('#map-fullscreen').click();
  for(const category of ['camp','toilet','shop','exit'])await page.locator(`[data-category="${category}"]`).click();
  await page.locator('#map-reset').click();await settled();
  await page.waitForFunction(()=>window.__guide.map.queryRenderedFeatures({layers:['poi-clusters']}).length>0);
  const cluster=await page.evaluate(()=>{
    const m=window.__guide.map,f=m.queryRenderedFeatures({layers:['poi-clusters']})[0];
    return{...m.project(f.geometry.coordinates),count:f.properties.point_count};
  });
  const clusterBefore=(await camera())[2];
  const mapBox=await page.locator('#terrain-map').boundingBox();
  await page.touchscreen.tap(mapBox.x+cluster.x,mapBox.y+cluster.y);await settled();
  assert.ok((await camera())[2]>clusterBefore||await page.locator('.point-choice').count()>1,'cluster tap did not expand or list points');
  await page.locator('#map-points').click();
  assert.equal(await page.locator('.point-choice').count(),33);
  await page.locator('.point-choice[data-point-id="long-ke"]').click();
  await settled();
  const sheet=await page.locator('.map-point-sheet').boundingBox();
  const area=await page.locator('.map-viewport').boundingBox();
  assert.ok(Math.abs(sheet.y+sheet.height-(area.y+area.height-10))<3,'point sheet not anchored at bottom');
  assert.ok(sheet.y>area.y+65,'point sheet covers view controls');
  assert.equal(await page.locator('.map-point-sheet a').count(),2);
  assert.equal(new URL(await page.locator('.map-point-sheet a').last().getAttribute('href')).searchParams.get('coordinate'),'wgs84');
  await screenshot('camp-details-390');
  report.checks.push({name:'cluster-touch-and-33-point-list-bottom-sheet',clusterCount:cluster.count,passed:true});

  await page.keyboard.press('Escape');
  for(const width of [360,390,430]){
    await page.setViewportSize({width,height:844});
    await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});
    await page.locator('#map-fullscreen').click();
    await page.waitForTimeout(200);
    const metrics=await page.evaluate(()=>{const r=document.querySelector('#map-shell').getBoundingClientRect();return{scroll:document.documentElement.scrollWidth,width:innerWidth,height:innerHeight,shell:r.height,left:r.left,right:r.right,bad:[...document.querySelector('#map-shell').querySelectorAll('button,select,summary,a')].filter(el=>{const r=el.getBoundingClientRect();return r.width&&r.height&&(r.width<43||r.height<43);}).map(el=>el.textContent)};});
    assert.ok(metrics.scroll<=width+1);
    assert.ok(metrics.shell<=metrics.height+1);
    assert.ok(metrics.left>=0&&metrics.right<=width+1,'fullscreen frame escapes viewport');
    assert.deepEqual(metrics.bad,[]);
    await screenshot(`large-type-full-${width}`);
    await page.keyboard.press('Escape');
    await page.evaluate(()=>{document.documentElement.style.fontSize='';});
  }
  assert.deepEqual(errors,[]);
  report.checks.push({name:'mobile-large-type-fullscreen-and-no-uncaught-errors',passed:true});
  await context.close();

  const negative=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  await negative.route('**/imagery/**',r=>r.abort('failed'));
  const failed=await negative.newPage();
  await failed.goto(origin,{waitUntil:'networkidle',timeout:90000});
  await failed.waitForFunction(()=>window.__guide?.ready);
  await failed.locator('[data-basemap="imagery"]').click();
  await failed.waitForFunction(()=>document.querySelector('#map-status').textContent.includes('影像或地名加载失败'));
  assert.equal(await failed.locator('#map-status').isVisible(),true);
  await failed.locator('[data-basemap="map"]').click();
  assert.equal(await failed.evaluate(()=>window.__guide.map.getLayoutProperty('base-map','visibility')),'visible');
  assert.equal(await failed.locator('#itinerary').isVisible(),true);
  await negative.close();
  report.checks.push({name:'imagery-failure-visible-and-map-switch-available',passed:true});
  console.log('MOBILE MAP PASS',JSON.stringify(report));
}finally{
  await writeFile(`${folder}/report.json`,JSON.stringify({...report,tiles},null,2));
  await browser.close();
}
