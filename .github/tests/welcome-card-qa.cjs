const { chromium } = require('playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const employees = ['avi-maurer','aviva-wallick','daniel-sherman','leah-groner','mark-roth','meital-fishhaut','michul-halperin','shlomo-lebowitz'];
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const width of [1280,375]){
   const page=await browser.newPage({viewport:{width,height:920},deviceScaleFactor:1});
   await page.route('https://rhlcoaumodozprsbjmlb.supabase.co/**',async route=>{
    await route.fulfill({status:200,headers:{'access-control-allow-origin':'*','content-type':'application/json'},body:JSON.stringify([{
      slug:'michul-halperin', display_name:'QA Employee',job_title:'QA Position',public_email:'qa@example.test',
      phones:[{number:'0123456789'}],website:'https://pantrypackers.org/',published:true,photo_path:null
    }])});
   });
   for(const slug of employees){
    await page.goto('http://127.0.0.1:8000/employee/welcome/'+slug+'/',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.querySelector('.employee')?.textContent==='QA Employee',{timeout:15000});
    const frameElement=await page.waitForSelector('#canonical-card-preview',{timeout:12000});
    const frame=await frameElement.contentFrame();
    assert(frame,'Embedded original card must have accessible frame');
    await frame.waitForFunction(()=>document.querySelector('#name')?.textContent==='QA Employee',{timeout:15000});
    assert.equal(await frame.locator('.card').count(),1,'Exactly one card');
    assert.equal(await frame.locator('.action-panel').isVisible(),false,'No full wallet action interface');
    assert.equal(await frame.locator('#flip').isVisible(),true,'Flip button visible');
    const card=frame.locator('#card');
    await frame.evaluate(() => document.fonts.ready);
    const embeddedBox=await card.boundingBox();
    assert(embeddedBox.width>250,'Card has a meaningful width');
    const frameBounds=await frameElement.boundingBox();
    const marginNeeded=width<=380?12:15;
    assert(embeddedBox.x-frameBounds.x>marginNeeded,'Left card shadow respects original viewport padding');
    assert(frameBounds.x+frameBounds.width-embeddedBox.x-embeddedBox.width>marginNeeded,'Right card shadow respects original viewport padding');
    if(slug==='michul-halperin'){
      const standalone=await browser.newPage({viewport:{width,height:920},deviceScaleFactor:1});
      await standalone.route('https://rhlcoaumodozprsbjmlb.supabase.co/**',async route=>{
        await route.fulfill({status:200,headers:{'access-control-allow-origin':'*','content-type':'application/json'},body:JSON.stringify([{
          slug:'michul-halperin', display_name:'QA Employee',job_title:'QA Position',public_email:'qa@example.test',
          phones:[{number:'0123456789'}],website:'https://pantrypackers.org/',published:true,photo_path:null
        }])});
      });
      await standalone.goto('http://127.0.0.1:8000/michul-halperin/',{waitUntil:'domcontentloaded'});
      await standalone.waitForFunction(()=>document.querySelector('#name')?.textContent==='QA Employee');
      await standalone.evaluate(()=>document.fonts.ready);
      const originalBox=await standalone.locator('.card').boundingBox();
      console.log('CARD_DIMENSIONS',{width,slug,embedded:embeddedBox,original:originalBox,frame:frameBounds});
      assert(Math.abs(embeddedBox.width-originalBox.width)<.6,'Original and embedded cards must have identical widths');
      assert(Math.abs(embeddedBox.height-originalBox.height)<.6,'Original and embedded cards must have identical heights');
      await standalone.close();
      const downloadPromise=page.waitForEvent('download',{timeout:12000});
      await page.locator('#download-qr').click();
      const download=await downloadPromise;
      assert(download.suggestedFilename().endsWith('.png'),'QR button downloads PNG');
      assert.equal(await page.locator('#copy-link').count(),1,'Copy link available');
      await page.screenshot({path:'welcome-'+width+'.png',fullPage:true});
    }
    await card.click();
    assert((await card.getAttribute('class')).includes('flipped'),'Card flips correctly');
   }
   await page.close();
  }
  console.log('PASS: eight original card embeds, flip controls, headings, hidden wallet actions, desktop/mobile');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
