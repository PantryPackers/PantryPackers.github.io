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
    const isMichul=route.request().url().includes('slug=eq.michul-halperin');
        await route.fulfill({status:200,headers:{'access-control-allow-origin':'*','content-type':'application/json'},body:JSON.stringify([{
      slug:isMichul?'michul-halperin':'qa-employee', display_name:isMichul?'Michul Halperin':'QA Employee',job_title:isMichul?'Marketing Design':'QA Position',public_email:isMichul?'michul@pantrypackers.org':'qa@example.test',
      phones:[{number:isMichul?'053.3850.032':'0123456789'}],website:'https://pantrypackers.org/',published:true,photo_path:null
    }])});
   });
   for(const slug of employees){
    const expectedName=slug==='michul-halperin'?'Michul Halperin':'QA Employee';
    await page.goto('http://127.0.0.1:8000/employee/welcome/'+slug+'/',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(name=>document.querySelector('.employee')?.textContent===name,expectedName,{timeout:15000});
    const frameElement=await page.waitForSelector('#canonical-card-preview',{timeout:12000});
    const frame=await frameElement.contentFrame();
    assert(frame,'Embedded original card must have accessible frame');
    await frame.waitForFunction(name=>document.querySelector('#name')?.textContent===name,expectedName,{timeout:15000});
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
        const isMichul=route.request().url().includes('slug=eq.michul-halperin');
        await route.fulfill({status:200,headers:{'access-control-allow-origin':'*','content-type':'application/json'},body:JSON.stringify([{
          slug:isMichul?'michul-halperin':'qa-employee', display_name:isMichul?'Michul Halperin':'QA Employee',job_title:isMichul?'Marketing Design':'QA Position',public_email:isMichul?'michul@pantrypackers.org':'qa@example.test',
      phones:[{number:isMichul?'053.3850.032':'0123456789'}],website:'https://pantrypackers.org/',published:true,photo_path:null
        }])});
      });
      await standalone.goto('http://127.0.0.1:8000/michul-halperin/',{waitUntil:'domcontentloaded'});
      await standalone.waitForFunction(name=>document.querySelector('#name')?.textContent===name,expectedName);
      await standalone.evaluate(()=>document.fonts.ready);
      const originalBox=await standalone.locator('.card').boundingBox();
      console.log('CARD_DIMENSIONS',{width,slug,embedded:embeddedBox,original:originalBox,frame:frameBounds});
      assert(Math.abs(embeddedBox.width-originalBox.width)<.6,'Original and embedded cards must have identical widths');
      assert(Math.abs(embeddedBox.height-originalBox.height)<.6,'Original and embedded cards must have identical heights');
      assert.equal(await standalone.locator('.action-panel').isVisible(),true,'Full standalone card actions visible');
      assert((await standalone.locator('#save').getAttribute('href')).startsWith('blob:'),'Save contact is a downloadable vCard');
      assert((await standalone.locator('#email-action').getAttribute('href')).startsWith('mailto:'),'Email link is actionable');
      assert((await standalone.locator('#call-action').getAttribute('href')).startsWith('tel:'),'Call link is actionable');
      assert((await standalone.locator('#sms-action').getAttribute('href')).startsWith('sms:'),'SMS link is actionable');
      assert.equal(await standalone.locator('#site-action').getAttribute('href'),'https://pantrypackers.org/','Website link is correct');
      const vcfPromise=standalone.waitForEvent('download',{timeout:12000});
      await standalone.locator('#save').click();
      const vcf=await vcfPromise;
      assert(vcf.suggestedFilename().endsWith('.vcf'),'Save Contact downloads vCard');
      await standalone.close();
      const downloadPromise=page.waitForEvent('download',{timeout:12000});
      await page.locator('#download-qr').click();
      const download=await downloadPromise;
      assert(download.suggestedFilename().endsWith('.png'),'QR button downloads PNG');
      await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:'http://127.0.0.1:8000'});
      await page.locator('#copy-link').click();
      await page.waitForFunction(()=>document.querySelector('#copy-status')?.textContent==='Link copied!');
      const copied=await page.evaluate(()=>navigator.clipboard.readText());
      assert.equal(copied,'http://127.0.0.1:8000/michul-halperin/','Copy card link copies the expected destination');
      await page.screenshot({path:'welcome-'+width+'-front.png',fullPage:true});
    }
    const frontPixels=slug==='michul-halperin'?await card.screenshot():null;
    await card.click();
    assert((await card.getAttribute('class')).includes('flipped'),'Card flips correctly');
    await page.waitForTimeout(850); // The canonical 680ms flip animation must complete before visual QA.
    if(frontPixels){const backPixels=await card.screenshot();assert(!frontPixels.equals(backPixels),'Front and back must look different after the flip');}
    if(slug==='michul-halperin'){
      await page.screenshot({path:'welcome-'+width+'-back.png',fullPage:true});
      await page.locator('.faq-item').nth(1).locator('summary').click();
      await page.waitForFunction(()=>document.querySelector('.faq-item')?.open===false,{timeout:5000});
      assert.equal(await page.locator('.faq-item').first().evaluate(el=>el.open),false,'Opening another FAQ closes the first');
    }
   }
   await page.close();
  }
  console.log('PASS: eight original card embeds, flip controls, headings, hidden wallet actions, desktop/mobile');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
