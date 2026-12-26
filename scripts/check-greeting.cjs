'use strict';
// Exercise the desktop renderer on the local fixture only.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const build=require('../src/payload.cjs');
const html=fs.readFileSync(path.join(__dirname,'../preview/index.html'),'utf8');
const out=process.env.YANAMI_SHOTS;
async function check(browser,mode){
  const page=await browser.newPage({viewport:{width:mode==='narrow'?800:1280,height:800},deviceScaleFactor:out?2:1,
    reducedMotion:mode==='reduced'?'reduce':'no-preference'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin!=='http://127.0.0.1:5177')return route.abort();
    if(u.pathname==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
    if(u.pathname==='/payload.js')return route.fulfill({contentType:'text/javascript',body:build('preview-session','profile')});
    return route.fulfill({status:404});
  });
  const wait=value=>page.waitForFunction(v=>window.__yanamiNative?.status().greeting===v,value,{timeout:12000});
  const status=()=>page.evaluate(()=>window.__yanamiNative.status());
  const settled=()=>page.waitForFunction(()=>window.__yanamiNative&&!window.__yanamiNative.status().playing);
  const shot=async label=>{
    if(!out)return;
    await page.screenshot({path:path.join(out,'welcome-'+label+'.png'),clip:{x:1050,y:430,width:230,height:370}});
  };
  try{
    await page.goto('http://127.0.0.1:5177/',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yanamiNative?.status().paintedCount);
    await page.evaluate(m=>{
      const input=document.querySelector('textarea');
      if(m==='slow')input.disabled=true;
      if(m==='timeout')input.readOnly=true;
      if(m==='file'){
        const preview=document.createElement('div');
        preview.className='bg-background-artifact-preview';preview.style.cssText='position:fixed;inset:0';document.body.append(preview);
      }
      window.phases=[];
      const actor=document.getElementById('yanami-native-theme').shadowRoot.getElementById('character');
      new MutationObserver(()=>window.phases.push(actor.dataset.welcome||'idle')).observe(actor,{attributes:true,attributeFilter:['data-welcome']});
    },mode);
    assert.equal((await status()).themeVersion,require('../package.json').version);
    if(mode==='skip')await page.keyboard.press('Escape');
    await settled();
    if(['narrow','file','reduced','skip'].includes(mode)){
      assert.equal((await status()).greeting,null);
      assert.deepEqual(await page.evaluate(()=>window.phases),[]);
    }else if(mode==='timeout'){
      await wait('waiting');await wait(null);
      assert(!(await page.evaluate(()=>window.phases)).includes('wave'));
    }else{
      if(mode==='slow'){
        await wait('waiting');await page.waitForTimeout(440);
        assert.equal((await status()).greeting,'waiting');await shot('peek');
        await page.locator('textarea').evaluate(input=>input.disabled=false);
      }
      await wait('wave');
      const phases=await page.evaluate(()=>window.phases);
      assert.deepEqual(phases.slice(0,4),['curl','peek','waiting','wave']);
      if(mode==='fast'){
        await page.locator('textarea').fill('正在输入');
        assert.equal((await status()).greeting,null);
        assert.equal(await page.locator('textarea').inputValue(),'正在输入');
      }else{
        const arm=page.locator('#welcome-arm');
        assert.deepEqual(await arm.evaluate(el=>el.getAnimations()[0].effect.getKeyframes().map(f=>f.transform)),
          [-83,-16,23,5,25,4,-28,-83].map(n=>'rotate('+n+'deg)'));
        await page.waitForTimeout(520);await shot('wave');await wait(null);await shot('idle');
        assert.equal((await status()).pose,'rest');
        const box=await page.locator('#character').boundingBox(),input=await page.locator('textarea').boundingBox();
        assert(box.x>input.x+input.width&&box.y+box.height<=800);
        await page.evaluate(()=>{
          window.dispatchEvent(new Event('blur'));
          window.dispatchEvent(new Event('focus'));
          window.__yanamiNative.startSession('preview-session');
        });
        await page.waitForTimeout(300);
        assert.equal((await status()).playCount,1);
        assert.equal((await status()).greeting,null);
        assert.equal((await page.evaluate(()=>window.phases)).filter(p=>p==='wave').length,1);
      }
    }
    assert.equal((await status()).greetingResult,({slow:'completed',fast:'interrupted',timeout:'timeout'})[mode]||null);
    assert.deepEqual(errors,[]);
    console.log('PASS greeting',mode,await page.evaluate(()=>window.phases));
  }catch(error){console.error(mode,errors,await status(),await page.evaluate(()=>window.phases));throw error;}
  finally{await page.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.YANAMI_BROWSER||undefined,headless:true,chromiumSandbox:true});
  const cases=process.argv.slice(2);
  try{for(const mode of cases.length?cases:['slow','fast','skip','narrow','file','reduced','timeout'])await check(browser,mode);}
  finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
