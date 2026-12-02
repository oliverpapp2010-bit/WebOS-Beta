(()=>{
  'use strict';
  const overlay=document.getElementById('beta-warning-overlay');
  const dialog=overlay&&overlay.querySelector('.beta-warning');
  const countdown=document.getElementById('beta-warning-countdown');
  const message=document.getElementById('beta-warning-countdown-message');
  const closeButton=document.getElementById('beta-warning-close');
  if(!overlay||!dialog||!countdown||!message||!closeButton)throw new Error('A béta tájékoztató ablak elemei hiányoznak.');

  let countdownTimer=null;
  function closeWarning(){
    overlay.hidden=true;
    overlay.setAttribute('aria-hidden','true');
    document.removeEventListener('keydown',handleKeydown,true);
  }
  function handleKeydown(event){
    if(overlay.hidden)return;
    if(event.key==='Escape'){
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if(event.key==='Tab'){
      if(closeButton.hidden){
        event.preventDefault();
        dialog.focus();
        return;
      }
      const focusable=Array.from(dialog.querySelectorAll('a[href],button:not([hidden]),[tabindex]:not([tabindex="-1"])'))
        .filter(element=>element.offsetWidth||element.offsetHeight||element.getClientRects().length);
      if(!focusable.length)return;
      const first=focusable[0],last=focusable[focusable.length-1];
      if(event.shiftKey&&(document.activeElement===first||!dialog.contains(document.activeElement))){
        event.preventDefault();
        last.focus();
      }else if(!event.shiftKey&&(document.activeElement===last||!dialog.contains(document.activeElement))){
        event.preventDefault();
        first.focus();
      }
    }
  }
  function showWarning(){
    overlay.hidden=false;
    overlay.setAttribute('aria-hidden','false');
    dialog.focus();
    document.addEventListener('keydown',handleKeydown,true);

    const deadline=performance.now()+20000;
    function updateCountdown(){
      const remaining=Math.max(0,deadline-performance.now());
      const seconds=Math.ceil(remaining/1000);
      countdown.textContent=String(seconds);
      if(remaining===0){
        window.clearInterval(countdownTimer);
        closeButton.hidden=false;
        message.textContent='A tájékoztatás elolvasása után az ablak bezárható.';
        closeButton.focus();
      }
    }
    updateCountdown();
    countdownTimer=window.setInterval(updateCountdown,100);
  }

  closeButton.addEventListener('click',closeWarning);
  window.addEventListener('webos:modules-ready',showWarning,{once:true});
})();
