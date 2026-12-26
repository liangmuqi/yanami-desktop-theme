'use strict';
// Seek the real scene in a clean, local page. Only the fixture's exit timer
// is held so a slow screenshot or CI runner cannot advance to another scene.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const build=require('../src/payload.cjs');
const html=fs.readFileSync(path.join(__dirname,'../preview/index.html'),'utf8');
const shots=process.env.YANAMI_SHOTS;
async function sample(browser,id){
  const asset=build.assets[id],theme=asset.theme;
  assert(asset.strokes?.paths.length>5,'Missing pen paths for '+id);
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    const later=window.setTimeout;
    window.setTimeout=(cb,ms,...a)=>later(cb,[2250,2550,6500].includes(ms)?90000:ms,...a);
  });
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin!=='http://127.0.0.1:5177')return route.abort();
    if(u.pathname==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:html.replace("art:theme==='white'?'cutout':'profile'","art:'"+id+"'")});
    if(u.pathname==='/payload.js')return route.fulfill({contentType:'text/javascript',body:build('preview-session',id)});
    if(u.pathname.startsWith('/asset/'))return route.fulfill({json:build.assets[u.pathname.slice(7)]});
    return route.fulfill({status:404});
  });
  try{
    await page.goto('http://127.0.0.1:5177/?theme='+theme,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yanamiNative?.status().paintedCount);
    const status=()=>page.evaluate(()=>window.__yanamiNative.status());
    assert.equal((await status()).openingStyle,'manga');
    const size=await page.locator('#stage').evaluate(stage=>{
      const anim=stage.getAnimations({subtree:true});
      for(const a of anim)a.pause();
      const source=stage.querySelector('.ink-drawing'),photo=stage.querySelector('.art img,.portrait img');
      const a=source.getBoundingClientRect(),b=photo.getBoundingClientRect();
      return {count:source.querySelectorAll('g path').length,offset:Math.max(...['left','top','width','height'].map(k=>Math.abs(a[k]-b[k])))};
    });
    assert(size.count>5&&size.offset<1.1,JSON.stringify(size));
    for(const ms of [360,980,1570,2210]){
      const frame=await page.locator('#stage').evaluate(async(stage,time)=>{
        for(const a of stage.getAnimations({subtree:true}))a.currentTime=time;
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const alpha=selector=>Number(getComputedStyle(stage.querySelector(selector)).opacity);
        return {photo:alpha('.art img,.portrait img'),lines:alpha('.ink-drawing g'),overlay:alpha('.ink-drawing')};
      },ms);
      if(ms===980)assert(frame.photo===0&&frame.lines===1);
      if(ms===2210)assert(frame.photo===1&&frame.overlay===0);
      if(shots)await page.screenshot({path:path.join(shots,id+'-'+ms+'.png')});
    }
    await page.keyboard.press('Escape');
    await page.evaluate(()=>{window.__yanamiNative.requestWake('test-wake');});
    await page.waitForFunction(()=>window.__yanamiNative.status().paintedCount===2);
    assert.equal((await status()).openingStyle,'classic');
    assert.equal(await page.locator('.ink-drawing').count(),0);
    await page.keyboard.press('Escape');
    if(id==='profile'){
      await page.locator('#appearance').click();
      await page.locator('#opening').selectOption('classic');
      await page.locator('#preview').click();
      await page.waitForFunction(()=>window.__yanamiNative.status().paintedCount===3);
      assert.equal((await status()).openingStyle,'classic');
      await page.keyboard.press('Escape');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',id,size.count+' groups, aligned drawing, source reveal, classic wake.');
  }finally{await page.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.YANAMI_BROWSER||undefined,headless:true,chromiumSandbox:true});
  const ids=process.argv.slice(2);
  try{for(const id of ids.length?ids:Object.keys(build.assets))await sample(browser,id);}
  finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
