import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
await mkdir('artifacts',{recursive:true});
const results=[];
try{
  for(const path of ['/','/hiking-route-planner_xgmlhj/']){
    const context=await browser.newContext({viewport:{width:390,height:844}});
    const page=await context.newPage();const failures=[];const responses=[];
    page.on('pageerror',e=>failures.push(e.message));
    page.on('response',r=>{if(r.url().startsWith('http://127.0.0.1:4183'))responses.push({url:r.url(),status:r.status()});});
    await page.goto('http://127.0.0.1:4183'+path,{waitUntil:'networkidle',timeout:90000});
    await page.waitForFunction(()=>window.__guide?.mapState==='3d');
    const elevations=await page.evaluate(()=>window.__guide.terrainSamples.map(p=>p.elevation));
    assert.ok(elevations.some(n=>Number.isFinite(n)&&n>30));
    assert.ok(responses.filter(r=>r.url.includes('/terrain/')).length>0);
    assert.ok(responses.every(r=>r.status===200&&new URL(r.url).pathname.startsWith(path)),'resource escaped project path or failed');
    await page.locator('[data-locate="long-ke"]').first().click();
    const navigation=await page.locator('.maplibregl-popup-content a').last().getAttribute('href');
    assert.equal(new URL(navigation).hostname,'uri.amap.com');
    assert.equal(new URL(navigation).searchParams.get('coordinate'),'wgs84');
    await page.evaluate(()=>navigator.serviceWorker.ready);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    assert.equal(await page.evaluate(()=>new URL(navigator.serviceWorker.controller.scriptURL).pathname),path+'sw.js');
    await context.setOffline(true);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForSelector('#day-plans .day-plan');
    assert.equal(await page.locator('#day-plans .day-plan').count(),3);
    const gpx=await page.evaluate(async path=>{const r=await fetch(path+'data/maclehose-1-2.gpx');return r.ok&&(await r.text()).includes('<trkpt');},path);
    assert.ok(gpx,'offline GPX missing');
    await context.setOffline(false);
    await page.reload({waitUntil:'networkidle',timeout:90000});
    await page.waitForFunction(()=>window.__guide?.mapState==='3d');
    assert.deepEqual(failures,[]);
    await page.screenshot({path:'artifacts/'+(path==='/'?'root':'project')+'-mobile.png'});
    results.push({path,passed:true,elevations,localRequests:responses.length,offlineGuideAndGpx:true,amapWgs84:true});
    await context.close();
  }
  console.log('PORTABILITY PASS',JSON.stringify(results));
}finally{await writeFile('artifacts/portability-report.json',JSON.stringify({results,skipped:0},null,2));await browser.close();}
