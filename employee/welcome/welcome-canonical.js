(()=>{'use strict';
const slug=document.documentElement.dataset.employee;
const host=document.getElementById('card-host');
const nameElement=document.querySelector('.employee');
const roleElement=document.querySelector('.role');
const copyButton=document.getElementById('copy-link');
const copyStatus=document.getElementById('copy-status');
if(!slug||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||!host||!window.PPBackend)return;
const cardURL=new URL('../../../'+encodeURIComponent(slug)+'/',document.baseURI).href;
const iframe=document.createElement('iframe');
iframe.id='canonical-card-preview';
iframe.title='Your original interactive Pantry Packers digital business card';
iframe.src=cardURL+'?view=welcome';
iframe.loading='eager';
iframe.referrerPolicy='strict-origin-when-cross-origin';
iframe.setAttribute('scrolling','no');
host.replaceChildren(iframe);
function fitFrame(){
 try{
  const d=iframe.contentDocument;if(!d)return;
  const flip=d.querySelector('.flip-button');
  const scene=d.querySelector('.card-scene');
  if(!flip||!scene)return;
  const end=flip.getBoundingClientRect().bottom;
  const start=d.body.getBoundingClientRect().top;
  const height=Math.ceil(end-start+14);
  if(height>140&&height<900)iframe.style.height=height+'px';
 }catch(err){console.warn('Welcome card fit unavailable',err)}
}
iframe.addEventListener('load',()=>{
 fitFrame();
 try{
  const d=iframe.contentDocument;
  if(d?.defaultView?.ResizeObserver){
   const observer=new d.defaultView.ResizeObserver(()=>fitFrame());
   const screen=d.querySelector('.wallet-screen');
   if(screen)observer.observe(screen);
  }
  if(d?.fonts)d.fonts.ready.then(fitFrame);
 }catch(err){console.warn('Welcome card fit unavailable',err)}
});
window.addEventListener('resize',fitFrame);
const info=document.getElementById('copy-status');
if(info)info.textContent=cardURL.replace(/^https:\/\//,'');
const launch=document.querySelector('.open-card');
if(launch)launch.href=cardURL;
const helpCard=document.querySelector('.faq-link:not(.green)');
if(helpCard)helpCard.href=new URL('../../../michul-halperin/',document.baseURI).href;
const qr=document.getElementById('download-qr');
if(qr)qr.href=new URL('../assets/qr-'+slug+'.png',document.baseURI).href;
const items=Array.from(document.querySelectorAll('.faq-item'));
items.forEach((item,i)=>{item.open=i===0;item.addEventListener('toggle',()=>{if(item.open)items.forEach(other=>{if(item!==other)other.open=false})})});
if(copyButton)copyButton.addEventListener('click',async()=>{
 let success=false;
 try{await navigator.clipboard.writeText(cardURL);success=true}
 catch(err){const t=document.createElement('textarea');t.value=cardURL;t.style.cssText='position:fixed;left:-9999px;top:0';document.body.append(t);t.select();try{success=!!document.execCommand('copy')}catch(e){}t.remove()}
 if(copyStatus)copyStatus.textContent=success?'Link copied!':'Unable to copy — use Open Digital Card';
});
window.PPBackend.getPublicCard(slug).then(person=>{
 if(!person){nameElement.textContent='Card unavailable';roleElement.textContent='This card is not currently published';return}
 nameElement.textContent=person.display_name||'';
 roleElement.textContent=person.job_title||'';
 document.title=(person.display_name||'Your card')+' | Your card is ready · Pantry Packers';
}).catch(error=>{
 console.error('Failed to load Welcome employee details',error);
 nameElement.textContent='Employee details unavailable';
 roleElement.textContent='Please check your connection and reload.';
});
})();