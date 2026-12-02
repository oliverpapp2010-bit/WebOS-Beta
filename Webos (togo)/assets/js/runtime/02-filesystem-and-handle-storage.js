

  // A kiválasztott gyökérmappa-handle IndexedDB-ben marad; a fájlírásokhoz nem kérünk engedélyt mentésenként.
  const HANDLE_DB_NAME = 'aero-base-local-handles';
  let handleDbPromise = null;
  function openHandleDb() {
    if (!('indexedDB' in window)) return Promise.reject(new Error('Az IndexedDB nem érhető el.'));
    if (handleDbPromise) return handleDbPromise;
    handleDbPromise = new Promise((resolve,reject) => {
      const request = indexedDB.open(HANDLE_DB_NAME,1);
      request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains('handles')) request.result.createObjectStore('handles'); };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('A helyi tárhely-adatbázis nem nyitható meg.'));
    });
    return handleDbPromise;
  }
  let packageHandleSaved = false;
  async function requestPersistentWebStorage() {
    // Preserve IndexedDB (and therefore the saved directory handle) against automatic storage eviction.
    try {
      if (navigator.storage && typeof navigator.storage.persist === 'function') {
        const persisted = await navigator.storage.persist();
        console.info('WEBOS persistent storage:', persisted ? 'enabled' : 'not granted by browser');
        return persisted;
      }
    } catch (error) { console.warn('A böngésző nem engedélyezte a tartós webes tárhelyet:', error); }
    return false;
  }
  async function persistPackageHandle(handle,isContent=false) {
    try {
      const db = await openHandleDb();
      await new Promise((resolve,reject) => {
        const tx = db.transaction('handles','readwrite');
        tx.objectStore('handles').put(handle,'packageRoot');
        tx.objectStore('handles').put(!!isContent,'packageRootIsContent');
        tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error || new Error('A mappakapcsolat mentése megszakadt.'));
      });
      packageHandleSaved = true;
      await requestPersistentWebStorage();
    } catch (error) {
      packageHandleSaved = false;
      console.warn('A Content mappa-kapcsolat nem jegyezhető meg ezen a böngészőprofilon:',error);
      return false;
    }
    return true;
  }
  async function readPackageHandle() {
    const db = await openHandleDb();
    return new Promise((resolve,reject) => {
      const tx = db.transaction('handles','readonly');
      const store=tx.objectStore('handles');
      const handleRequest=store.get('packageRoot');
      const flagRequest=store.get('packageRootIsContent');
      let handle=null,isContent=false,complete=0;
      const finish=()=>{complete++;if(complete===2)resolve({handle:handle||null,isContent:!!isContent});};
      handleRequest.onsuccess=()=>{handle=handleRequest.result||null;finish();};
      flagRequest.onsuccess=()=>{isContent=!!flagRequest.result;finish();};
      handleRequest.onerror=()=>reject(handleRequest.error||new Error('A korábbi mappakapcsolat nem olvasható be.'));
      flagRequest.onerror=()=>reject(flagRequest.error||new Error('A mappakapcsolat beállítása nem olvasható be.'));
    });
  }

  async function connectFixedContentFolder() {
    if (!window.isSecureContext) {
      throw new Error('A helyi Content mappa eléréséhez biztonságos HTTPS-kapcsolat szükséges.');
    }
    if (typeof window.showDirectoryPicker !== 'function') {
      throw new Error('A böngésző nem támogatja a helyi mappaválasztást. Használj naprakész Google Chrome vagy Microsoft Edge böngészőt.');
    }
    // A picker közvetlenül a CONNECT kattintásból fut; nincs localhost- vagy Kiosk-függő útvonal.
    const packageHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
    await initializePackageFolder(packageHandle,true);
  }

  async function copyDirectoryContents(source,destination){
    for await (const [name,handle] of source.entries()){
      if(name==='.webos-folder')continue;
      if(handle.kind==='directory'){
        const target=await destination.getDirectoryHandle(name,{create:true});
        await copyDirectoryContents(handle,target);
      }else if(handle.kind==='file'){
        // Ütköző nevű régi fájlt nem hagyunk el és nem írunk felül: egyedi migrációs nevet kap.
        let targetName=name,exists=true;try{await destination.getFileHandle(targetName);}catch(error){if(error.name!=='NotFoundError')throw error;exists=false;}
        if(exists){const dot=name.lastIndexOf('.'),stem=dot>0?name.slice(0,dot):name,ext=dot>0?name.slice(dot):'';let suffix=1;while(exists){targetName=stem+' (migralt '+suffix+')'+ext;try{await destination.getFileHandle(targetName);suffix++;}catch(error){if(error.name!=='NotFoundError')throw error;exists=false;}}}
        const target=await destination.getFileHandle(targetName,{create:true});
        const file=await handle.getFile(),writer=await target.createWritable();try{await writer.write(await file.arrayBuffer());await writer.close();}catch(error){try{await writer.abort();}catch(_){}throw error;}
      }
    }
  }
  async function migrateLegacyEventFolders(content,eventJson,eventExport){
    const migrations=[['Event Studio',eventJson],['Event Export',eventExport]];
    for(const [legacyName,target] of migrations){
      let legacy=null;try{legacy=await content.getDirectoryHandle(legacyName);}catch(error){if(error.name!=='NotFoundError')console.warn('Régi eseménymappa nem olvasható:',legacyName,error);}
      if(!legacy)continue;
      try{await copyDirectoryContents(legacy,target);await content.removeEntry(legacyName,{recursive:true});console.info('Régi eseménymappa migrálva:',legacyName);}
      catch(error){console.error('Eseménymappa-migráció nem teljes:',legacyName,error);}
    }
  }
  async function migrateLegacyMtiPdfExport(mtiCollect,newPdfExport){
    let legacy=null;
    try{legacy=await mtiCollect.getDirectoryHandle('PDF EXPORT');}
    catch(error){if(error.name!=='NotFoundError')console.warn('Régi MTI PDF EXPORT mappa nem olvasható:',error);}
    if(!legacy)return;
    try{
      await copyDirectoryContents(legacy,newPdfExport);
      await mtiCollect.removeEntry('PDF EXPORT',{recursive:true});
      console.info('Régi MTI PDF EXPORT mappa az új EXPORT\\PDF helyre migrálva.');
    }catch(error){
      console.error('MTI exportmappa-migráció nem teljes; a régi mappa megmaradt:',error);
    }
  }
  async function initializePackageFolder(packageHandle, persist=true, selectedIsContent=null) {
    const isContent=typeof selectedIsContent==='boolean'?selectedIsContent:String(packageHandle.name||'').toLocaleLowerCase('hu-HU')==='content';
    const content = isContent ? packageHandle : await packageHandle.getDirectoryHandle('Content',{create:true});
    const contacts = await content.getDirectoryHandle('Contact',{create:true});
    const eventRoot = await contacts.getDirectoryHandle('Event Studio',{create:true});
    const eventStudio = eventRoot;
    const eventExport = null, eventWordExport = null, eventPdfExport = null;
    // Korábbi Event\Event Json mappák és eseményfájlok megőrzése az új Contact\Event Studio helyen.
    try{
      const legacyEventRoot=await content.getDirectoryHandle('Event');
      const legacyJson=await legacyEventRoot.getDirectoryHandle('Event Json');
      for await(const [folderName,folderHandle] of legacyJson.entries()){
        if(folderHandle.kind!=='directory')continue;
        let targetName=folderName,suffix=2;
        while(true){try{await eventStudio.getDirectoryHandle(targetName);targetName=folderName+' (régi '+suffix+++')';}catch(e){if(e.name==='NotFoundError')break;throw e;}}
        const target=await eventStudio.getDirectoryHandle(targetName,{create:true});
        await copyDirectoryContents(folderHandle,target);
      }
      await content.removeEntry('Event',{recursive:true});
    }catch(e){if(e.name!=='NotFoundError')console.warn('Régi Event struktúra migrációja:',e);}

    const mtiCollect = await content.getDirectoryHandle('MTI Collect',{create:true});
    const mtiJsonImport = await mtiCollect.getDirectoryHandle('JSON IMPORT',{create:true});
    const mtiExport = null, mtiWordExport = null, mtiPdfExport = null;
    for(const obsolete of ['EXPORT','PDF EXPORT']){try{await mtiCollect.removeEntry(obsolete,{recursive:true});}catch(e){if(e.name!=='NotFoundError')console.warn('MTI exportmappa törlése sikertelen:',obsolete,e);}}

    const recycleBinDir = await content.getDirectoryHandle('Recycle Bin',{create:true});
    const musicDir = null;
    try{await content.removeEntry('Music',{recursive:true});}catch(e){if(e.name!=='NotFoundError')console.warn('Music mappa törlése sikertelen:',e);}
    for (const obsoleteName of ['Notifications','Log']) { try { await content.removeEntry(obsoleteName,{recursive:true}); } catch(error) { if(error.name!=='NotFoundError') console.warn('Régi Content-mappa eltávolítása nem sikerült:',obsoleteName,error); } }
    state.packageRoot = packageHandle; state.packageRootIsContent=isContent; state.contentRoot = content; state.contactDir = contacts; state.eventRootDir=eventRoot; state.eventStudioDir = eventStudio; state.eventExportDir = eventExport; state.eventWordExportDir=eventWordExport; state.eventPdfExportDir=eventPdfExport; state.mtiCollectDir=mtiCollect; state.mtiJsonImportDir=mtiJsonImport; state.mtiExportDir=mtiExport; state.mtiWordExportDir=mtiWordExport; state.mtiPdfExportDir=mtiPdfExport; state.recycleBinDir=recycleBinDir; state.musicDir=musicDir;
    window.AERO_FILES={getMusicDirectory:()=>state.musicDir,getContentDirectory:()=>state.contentRoot};
    window.AERO_CONTENT_CONNECTED=true;
    await recordActivity('content-connected',{path:'Content',packageRoot:packageHandle.name||''});
    state.currentPath = []; state.currentDir = content; state.selected = null;
    state.unlocked.clear(); state.expanded = new Set(['']);
    const handlePersisted = persist ? await persistPackageHandle(packageHandle,isContent) : true;
    await loadMeta();
    state.expanded=new Set(['']);
    await expandAllTreeDirectories(state.contentRoot,[],0);
    $('fm-empty').hidden = true; setButtons(true);
    await refreshAll(); await reloadContacts(); await reloadEventFolders(); await reloadMtiFiles();
    status(handlePersisted ? ('Content csatlakoztatva: ' + (packageHandle.displayPath || (isContent?packageHandle.name:packageHandle.name + '\\Content'))) : 'A Content csatlakozott, de a mappahivatkozás mentése nem szükséges vagy nem érhető el.');
    contactStatus('Tárhely csatlakoztatva — Content\\Contact');
    $('contact-disconnected').hidden = true;
    $('event-disconnected').hidden = true;
    eventStatus('Tárhely csatlakoztatva — Content\\Contact\\Event Studio');
    setExportStatus('Exportálás kész');
    $('export-disconnected').hidden = true;
    $('mti-disconnected').hidden = true;
    setMtiStatus('Tárhely csatlakoztatva — Content\\MTI Collect\\JSON IMPORT');
    
    window.dispatchEvent(new Event('aero:content-connected'));
    // If a saved folder handle finishes restoring after login, skip the gate automatically.
    if(window.AERO_CURRENT_USER && $('server-gate-screen').classList.contains('visible')) finishServerGate();
  }
  async function connectPackageFolder() {
    await connectFixedContentFolder();
  }
  async function connectOrResumeFolder() {
    await connectFixedContentFolder();
  }
  async function restoreSavedFolder() {
    const gateButton = $('server-gate-connect');
    const gateStatus = $('server-gate-status');
    const pickerAvailable = window.isSecureContext && typeof window.showDirectoryPicker === 'function';
    if (gateButton) {
      gateButton.disabled = !pickerAvailable;
      gateButton.textContent = 'Content mappa csatlakoztatása';
    }
    if (gateStatus) {
      gateStatus.textContent = pickerAvailable
        ? 'Válaszd ki a saját gépeden található WebosContentFolder mappát.'
        : 'A mappaválasztáshoz HTTPS és naprakész Chrome vagy Edge böngésző szükséges.';
    }
  }
  async function loadMeta() {
    state.meta = {version:1,folderColors:{},vaults:{}};
    try {
      const handle = await state.contentRoot.getFileHandle(META_FILE);
      const file = await handle.getFile();
      const parsed = JSON.parse(await file.text());
      if (parsed && typeof parsed === 'object') {
        state.meta.folderColors = parsed.folderColors || {};
        state.meta.vaults = parsed.vaults || {};
      }
    } catch (e) { if (e.name !== 'NotFoundError') throw e; }
  }
  async function saveMeta() {
    const handle = await state.contentRoot.getFileHandle(META_FILE, {create:true});
    const writer = await handle.createWritable();
    await writer.write(JSON.stringify(state.meta, null, 2));
    await writer.close();
  }
  const pathKey = parts => parts.join('/');
  const joinPath = (a,b) => a ? a + '/' + b : b;
  function isLocked(key) { return !!state.meta.vaults[key] && !state.unlocked.has(key); }
  async function ensureUnlocked(parts) {
    for (let i=1; i<=parts.length; i++) {
      const key = pathKey(parts.slice(0,i));
      const record = state.meta.vaults[key];
      if (!record || state.unlocked.has(key)) continue;
      const result = await showDialog('Vault', [{name:'password',label:'Jelszó',type:'password'}]);
      if (!result) return false;
      const actual = await passwordHash(result.password, fromBase64(record.salt), record.iterations || 260000);
      if (actual !== record.hash) { status('Hibás jelszó. A mappa zárolva maradt.'); return false; }
      state.unlocked.add(key);
    }
    return true;
  }
  async function passwordHash(password, salt, iterations=260000) {
    if (!crypto.subtle) throw new Error('A Vault funkcióhoz Web Crypto támogatás szükséges.');
    const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations,hash:'SHA-256'}, material, 256);
    return [...new Uint8Array(bits)].map(x => x.toString(16).padStart(2,'0')).join('');
  }
  function toBase64(bytes) { let binary=''; bytes.forEach(b=>binary+=String.fromCharCode(b)); return btoa(binary); }
  function fromBase64(value) { return Uint8Array.from(atob(value), c=>c.charCodeAt(0)); }
