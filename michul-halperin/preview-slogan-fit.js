// Preview only. Fit the second slogan line to the first line's visual width.
(function(){
  'use strict';
  const first=document.querySelector('.blessing-top');
  const second=document.querySelector('.blessing-bottom');
  if(!first||!second)return;
  function fit(){
    second.style.fontSize='';
    const target=first.getBoundingClientRect().width;
    const current=second.getBoundingClientRect().width;
    if(target<=0||current<=0)return;
    let size=parseFloat(getComputedStyle(second).fontSize)*target/current;
    second.style.fontSize=size+'px';
    const corrected=second.getBoundingClientRect().width;
    if(corrected>0)second.style.fontSize=(size*target/corrected)+'px';
  }
  window.addEventListener('resize',fit);
  requestAnimationFrame(fit);
})();