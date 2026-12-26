'use strict';
// Isolated renderer. No real desktop connection, profile, or account.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const build=require('../src/payload.cjs');
const html=fs.readFileSync(require.resolve('../preview/index.html'),'utf8');
async function run(browser){
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(30000);
  await page.addInitScript(()=>{
    window.focused=false;
    document.hasFocus=()=>window.focused;
    const decode=HTMLImageElement.prototype.decode;
    window.fault='fail';
    HTMLImageElement.prototype.decode=async function(){
      if(this.closest('.portrait,.art')){
        if(window.fault==='lose')window.focused=false;
        if(window.fault==='slow')await new Promise(r=>setTimeout(r,320));
        if(window.fault==='fail'||window.fault==='permanent'){
          if(window.fault==='fail')window.fault=null;
          throw Error('Simulated image decode failure');
        }
      }
      return decode.call(this);
    };
  });
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin!=='http://127.0.0.1:5177')return route.abort();
    if(u.pathname==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
    if(u.pathname==='/payload.js')return route.fulfill({contentType:'text/javascript',body:build('native:first')});
    return route.fulfill({status:404});
  });
  const api=fn=>page.evaluate(fn);
  const state=()=>api(()=>window.__yanamiNative.status());
  const wait=target=>page.waitForFunction(s=>window.__yanamiNative?.status().openingState===s,target);
  const start=(id,fault)=>page.evaluate(([id,fault])=>{
    window.fault=fault;window.focused=true;window.__yanamiNative.startSession('native:'+id);
  },[id,fault]);
  const focus=()=>api(()=>{window.focused=true;window.dispatchEvent(new Event('focus'));});
  const esc=()=>page.keyboard.press('Escape');
  try{
    await page.goto('http://127.0.0.1:5177/',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>!!window.__yanamiNative);
    assert.equal((await state()).playCount,0);
    await focus();await wait('painted');
    assert.equal((await state()).openingAttempts,2);
    assert.equal((await state()).paintedCount,1);
    await esc();await start('second','lose');await wait('retry');
    assert.equal(await api(()=>localStorage.getItem('yanami-native-last-startup')),'native:first');
    await api(()=>window.fault=null);await focus();await wait('painted');
    assert.equal((await state()).paintedCount,2);
    await esc();await start('third','slow');await wait('preparing');
    await page.locator('textarea').fill('输入时不能补播');
    await wait('skipped');await page.waitForTimeout(400);
    assert.equal((await state()).paintedCount,2);
    await start('fourth','permanent');await wait('failed');await focus();
    assert.equal((await state()).openingAttempts,2);
    await start('fifth','slow');await wait('preparing');await esc();await wait('skipped');
    await start('sixth',null);await wait('painted');
    await api(()=>window.dispatchEvent(new Event('blur')));await focus();
    await page.waitForTimeout(240);
    assert.equal((await state()).playing,false);
    assert.equal((await state()).paintedCount,3);
    await start('minimized','slow');await wait('preparing');
    await api(()=>{
      Object.defineProperty(document,'hidden',{value:true,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await focus();await page.waitForTimeout(480);
    assert.equal((await state()).openingState,'skipped');
    assert.equal((await state()).paintedCount,3);
    console.log('PASS: retry, skip, blur and minimize. Starting 20 consecutive sessions.');
    for(let i=0;i<20;i++){
      await start('cycle-'+i,null);await wait('painted');
      await esc();await focus();await start('cycle-'+i,null);
      assert.equal((await state()).paintedCount,4+i);
    }
    const rows=await api(()=>JSON.parse(localStorage.getItem('yanami-opening-history-v1')));
    assert.equal(rows.length,20);
    assert.equal(rows.filter(r=>r.state==='painted').length,20);
    assert(!JSON.stringify(rows).includes('输入时'));
    // Recreate a resumed renderer without a prior startup stamp.
    await api(()=>{window.__yanamiNative.remove();localStorage.removeItem('yanami-native-last-startup');});
    await page.evaluate(build(null,'profile'));
    await focus();await page.waitForTimeout(350);
    assert.equal((await state()).playCount,0);
    assert.equal((await state()).greeting,null);
    // A window already mounted while unfocused must not spend its first
    // foreground frame on the intro when the user explicitly restores it.
    await api(()=>{window.focused=false;window.__yanamiNative.startSession('native:tray');});
    await api(()=>window.__yanamiNative.startSession(null));
    await focus();await page.waitForTimeout(320);
    assert.equal((await state()).playCount,0);
    await start('next-process',null);await wait('painted');
    assert.equal((await state()).paintedCount,1);
    assert.equal((await state()).openingReason,'cold');
    assert.deepEqual(errors,[]);
    console.log('PASS: deferred focus, one retry, delayed decode, user input, skip, bounded failure, quiet restore, next cold start, 20 sessions without duplicate playback.');
  }catch(error){console.error(errors,await state());throw error;}
  finally{await page.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.YANAMI_BROWSER||undefined,headless:true,chromiumSandbox:true});
  try{await run(browser);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
