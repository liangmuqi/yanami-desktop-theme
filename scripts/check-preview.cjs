'use strict';
// Optional renderer test. A clean, offline browser only sees the project demo.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const build=require('../src/payload.cjs');
const html=fs.readFileSync(path.join(__dirname,'../preview/index.html'),'utf8');
const out=process.env.YANAMI_SHOTS;
async function check(browser,theme){
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors=[];
 await page.clock.install();
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{
  const u=new URL(route.request().url());
  if(u.origin!=='http://127.0.0.1:5177')return route.abort();
  if(u.pathname==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
  if(u.pathname==='/payload.js')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:build('preview-session',theme==='white'?'cutout':'profile')});
  if(u.pathname.startsWith('/asset/'))return route.fulfill({json:{src:build.assets[u.pathname.slice(7)].src}});
  return route.fulfill({status:404});
 });
 page.setDefaultTimeout(8500);
 const status=()=>page.evaluate(()=>window.__yanamiNative.status());
 const playing=()=>page.waitForFunction(()=>window.__yanamiNative?.status().playing&&window.__yanamiNative.status().paintedCount);
 const ended=()=>page.waitForFunction(()=>!window.__yanamiNative.status().playing);
 try{
  await page.goto('http://127.0.0.1:5177/?theme='+theme);
  await playing();
  assert.equal((await status()).openingReason,'cold');
  await page.waitForTimeout(1650);
  if(out)await page.screenshot({path:path.join(out,theme+'-opening-v2.png')});
  await ended();
  assert.equal((await status()).handoffTimedOut,false);
  await page.evaluate(()=>{window.__yanamiNative.startSession('preview-session');window.dispatchEvent(new Event('focus'))});
  await page.waitForTimeout(200);
  assert.equal((await status()).playCount,1);
  await page.evaluate(()=>{window.__yanamiNative.requestWake();window.__yanamiNative.requestWake()});
  await page.waitForFunction(()=>window.__yanamiNative.status().paintedCount===2);
  assert.equal((await status()).openingReason,'wake');
  await page.keyboard.press('Escape');await ended();
  await page.locator('textarea').fill('输入测试');
  assert.equal(await page.locator('textarea').inputValue(),'输入测试');
  assert.equal((await status()).playCount,2);
  const visible=()=>page.waitForFunction(()=>window.__yanamiNative.status().characterVisible);
  const shot=async name=>{if(out)await page.screenshot({path:path.join(out,theme+'-'+name+'.png')})};
  await visible();
  const hero=page.locator('#character'),bubble=page.locator('#usage-bubble');
  const heroBox=await hero.boundingBox(),box=await page.locator('.composer-surface-chrome').boundingBox();
  assert(heroBox.width>96&&heroBox.x>=box.x+box.width,'Character overlaps composer');
  await page.locator('textarea').fill('');
  await shot('companion');
  await page.clock.fastForward(32500);
  await page.waitForFunction(()=>window.__yanamiNative.status().pose==='snack');
  await page.waitForTimeout(1100);
  await shot('snack');
  await hero.click();
  await bubble.waitFor();
  await page.waitForTimeout(550);
  assert.equal((await status()).pose,'quota');
  assert.equal(await page.locator('#balance').textContent(),'72%');
  assert.match(await bubble.innerText(),/剩 72%/);
  const dialog=await bubble.boundingBox();
  assert(dialog.y>=box.y+box.height||dialog.y+dialog.height<=box.y,'Quota overlaps the editor');
  await shot('quota');
  await page.keyboard.press('Escape');await bubble.waitFor({state:'hidden'});
  await hero.press('Enter');await bubble.waitFor();await page.keyboard.press('Escape');
  await page.evaluate(()=>{const preview=document.createElement('div');preview.className='bg-background-artifact-preview';preview.style='position:fixed;inset:0';document.body.append(preview)});
  await page.waitForFunction(()=>!window.__yanamiNative.status().characterVisible);
  assert.equal(await page.locator('#tools').isVisible(),false);
  await page.locator('.bg-background-artifact-preview').evaluate(el=>el.remove());
  await visible();
  await page.setViewportSize({width:820,height:660});
  await page.waitForFunction(()=>!window.__yanamiNative.status().characterVisible);
  await page.setViewportSize({width:1280,height:800});
  await visible();
  await page.locator('#appearance').click();await page.locator('#companion').selectOption('art');
  await page.locator('#close-panel').click();
  await page.waitForFunction(()=>window.__yanamiNative.status().companion==='art');
  assert(await page.locator('#character img').isVisible());
  await page.locator('#appearance').click();await page.locator('#companion').selectOption('chibi');await page.locator('#close-panel').click();
  await visible();
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.clock.fastForward(33000);
  assert.equal((await status()).pose,'rest');
  await page.evaluate(()=>window.__yanamiNative.remove());
  assert.equal(await page.locator('#yanami-native-theme').count(),0);
  assert.equal(await page.locator('[data-yanami-space]').count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS '+theme+': cold, focus, wake, skip, input, snack, quota, file preview, resize, original art, reduced motion, cleanup');
 }catch(e){console.error(theme,errors,await status().catch(()=>null));throw e;}
 finally{await page.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.YANAMI_BROWSER||undefined,headless:true,chromiumSandbox:true});
 try{for(const theme of ['ink','white'])await check(browser,theme)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
