


  // STARTUP GATE — the desktop is revealed only after connect or skip.
  function finishServerGate() {
    const gate=$('server-gate-screen');
    gate.classList.remove('visible');gate.setAttribute('aria-hidden','true');
    document.querySelectorAll('.desktop,.taskbar').forEach(el=>el.style.visibility='visible');
    document.body.classList.add('desktop-enter');
  }
  async function connectFromServerGate() {
    const button=$('server-gate-connect'),statusNode=$('server-gate-status');
    button.disabled=true;statusNode.textContent='Mappaválasztás…';
    try {
      await connectPackageFolder();
      statusNode.textContent='Sikeres csatlakozás.';
      finishServerGate();
    } catch(error) {
      if(error&&error.name==='AbortError')statusNode.textContent='Megszakítva.';
      else statusNode.textContent=error&&error.message?error.message:'A csatlakozás nem sikerült.';
    } finally {button.disabled=false;}
  }

  const serverGateConnectButton=$('server-gate-connect');
  if(serverGateConnectButton)serverGateConnectButton.addEventListener('click',connectFromServerGate);

  window.addEventListener('webos:modules-ready',async()=>{
    document.body.classList.remove('booting');
    ['boot-screen','login-screen','server-gate-screen'].forEach(id=>{const el=$(id);if(el){el.classList.remove('visible');el.setAttribute('aria-hidden','true');el.style.display='none';}});
    document.querySelectorAll('.desktop,.taskbar').forEach(el=>el.style.visibility='visible');
    document.body.classList.add('desktop-enter');
    // A helyi mappaválasztó kizárólag felhasználói kattintásból indítható.
  },{once:true});
