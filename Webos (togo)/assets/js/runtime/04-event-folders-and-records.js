



  // EVENT STUDIO — every dated target folder contains event JSON files.
  // Event Studio is a manually maintained event log. It has no category/group field.
  let eventFolders = [];
  let selectedEventFolder = '';
  let selectedEventRecord = null;
  let selectedEventFolderRenderToken = 0;
  let eventDeleteMode = null;
  const selectedEventFoldersForDelete = new Set();
  const selectedEventRecordsForDelete = new Map();
  let eventCalendarMonth = new Date(new Date().getFullYear(),new Date().getMonth(),1);
  let eventStudioCloseTimer = 0;
  function eventStatus(message) { $('event-status').textContent = message; }
  function eventRecordDateTimeLabel(record) {
    const parsed=record?.dateTime?parseEventSortValue(record.dateTime):null;
    const date=String(record?.date||(parsed&&parsed.dateKey)||(parseEventFolderDate(record?.folder)?record.folder:'')).trim();
    const rawTime=record?.time||(parsed&&parsed.hasTime?(parsed.rawTime||parsed.time):'');
    const time=rawTime?formatEventTimeLabel(rawTime):'';
    return [date,time].filter(Boolean).join(' · ')||'Dátum nincs megadva';
  }
  async function runEventSafe(fn) {
    try { await fn(); }
    catch (error) { console.error(error); eventStatus(error && error.message ? error.message : 'Event Studio műveleti hiba'); await reportOperationFailure('Event Studio',error); }
  }
  function openEventStudio() {
    const win=$('event-studio-window');
    win.classList.remove('closing','app-minimized');
    registerTask('event-studio','◷ Event Studio',()=>{if(win.classList.contains('app-minimized'))restoreEventStudio();else minimizeEventStudio();});
    bringAppToFront(win);
    void win.offsetWidth;win.classList.add('open');setTaskActive('event-studio',true);
    $('event-disconnected').hidden=!!state.eventStudioDir;
    if(state.eventStudioDir) runEventSafe(async()=>{await reloadEventFolders();});
  }
  function minimizeEventStudio() {
    const win=$('event-studio-window');if(!win.classList.contains('open'))return;
    win.classList.add('app-minimized');setTaskActive('event-studio',false);
  }
  function restoreEventStudio() {
    const win=$('event-studio-window');win.classList.remove('app-minimized');bringAppToFront(win);setTaskActive('event-studio',true);
  }
  function closeEventStudio() {
    const win=$('event-studio-window');if(!win.classList.contains('open')&&!win.classList.contains('closing'))return;
    win.classList.remove('open');win.classList.add('closing');setTaskActive('event-studio',false);
    window.clearTimeout(eventStudioCloseTimer);
    eventStudioCloseTimer=window.setTimeout(()=>{win.classList.remove('closing','app-minimized');removeTask('event-studio');},240);
  }
  function showEventPage(page) {
    const pages={home:'event-home-page',log:'event-log-page',view:'event-view-page',folders:'event-folders-page'};
    if(!pages[page])page='home';
    Object.entries(pages).forEach(([key,id])=>$(id).hidden=key!==page);
    $('event-back').hidden=page==='home';
    $('event-toolbar-title').textContent=({home:'Eseménykezelő',log:'Esemény naplózása',view:'Napló megtekintése',folders:'Mappaszerkezet kezelése'})[page];
    if(page==='log') runEventSafe(async()=>{await reloadEventFolders();populateEventFolderSelect('event-log-folder');await renderEventLogPage();});
    if(page==='view') runEventSafe(async()=>{await reloadEventFolders();populateEventFolderSelect('event-view-folder');await renderEventViewPage();});
    if(page==='folders') runEventSafe(async()=>{await reloadEventFolders();renderEventFolderList();});
  }
  function parseEventFolderDate(name) {
    const m=/^(\d{4})\.(\d{2})\.(\d{2})$/.exec(String(name||''));if(!m)return null;
    const date=new Date(Number(m[1]),Number(m[2])-1,Number(m[3]));
    if(date.getFullYear()!==Number(m[1])||date.getMonth()!==Number(m[2])-1||date.getDate()!==Number(m[3]))return null;
    date.setHours(0,0,0,0);return date;
  }
  // Mappák: a valódi YYYY.MM.DD dátumok mindig növekvő naptári sorrendben,
  // ettől eltérő nevű mappák pedig a lista végén, név szerint következnek.
  function compareEventFolderNames(a,b) {
    const da=parseEventFolderDate(a),db=parseEventFolderDate(b);
    if(da&&db)return da.getTime()-db.getTime();
    if(da)return -1;
    if(db)return 1;
    return String(a).localeCompare(String(b),'hu',{numeric:true,sensitivity:'base'});
  }
  async function reloadEventFolders() {
    if(!state.contentRoot||!state.eventStudioDir) {
      eventFolders=[];$('event-disconnected').hidden=false;
      renderEventFolderList();
      eventStatus('Nincs csatlakoztatva: Content\\Contact\\Event Studio');return;
    }
    const found=[];
    for await(const [name,handle] of state.eventStudioDir.entries()) {
      if(handle.kind!=='directory')continue;
      found.push({name,handle});
    }
    found.sort((a,b)=>compareEventFolderNames(a.name,b.name));eventFolders=found;
    $('event-disconnected').hidden=true;
    renderEventFolderList();
    eventStatus(`${eventFolders.length} célmappa · Content\\Contact\\Event Studio`);
  }
  function populateEventFolderSelect(id) {
    const select=$(id);if(!select)return;
    const previous=select.value;
    select.replaceChildren();
    const first=document.createElement('option');first.value='';first.textContent='Válassz célmappát…';select.append(first);
    for(const folder of eventFolders){const option=document.createElement('option');option.value=folder.name;option.textContent=folder.name;select.append(option);}
    if(eventFolders.some(x=>x.name===previous))select.value=previous;
  }
  function eventRecordDeleteKey(record) {
    return String(record.folder||'')+'\\'+String(record.fileName||record.id||'');
  }
  function updateEventDeleteControls() {
    const folderButton=$('event-delete-folder'),eventButton=$('event-delete-event'),cancelButton=$('event-delete-cancel');
    if(folderButton){
      folderButton.textContent=eventDeleteMode==='folders'?`Kijelölt mappák kukázása (${selectedEventFoldersForDelete.size})`:'Mappák törlése';
      folderButton.disabled=eventDeleteMode==='folders'?selectedEventFoldersForDelete.size===0:eventFolders.length===0;
      folderButton.classList.toggle('danger',eventDeleteMode==='folders');
    }
    if(eventButton){
      eventButton.textContent=eventDeleteMode==='events'?`Kijelölt események kukázása (${selectedEventRecordsForDelete.size})`:'Események törlése';
      eventButton.disabled=eventDeleteMode==='events'?selectedEventRecordsForDelete.size===0:!selectedEventFolder;
      eventButton.classList.toggle('danger',eventDeleteMode==='events');
    }
    if(cancelButton)cancelButton.hidden=!eventDeleteMode;
    const addButton=$('event-log-new');if(addButton)addButton.disabled=!selectedEventFolder||!!eventDeleteMode;
    const folderHost=$('event-folder-list'),eventHost=$('event-view-list');
    if(folderHost)folderHost.classList.toggle('selecting',eventDeleteMode==='folders');
    if(eventHost)eventHost.classList.toggle('selecting',eventDeleteMode==='events');
  }
  function enterEventDeleteMode(mode) {
    eventDeleteMode=mode;
    selectedEventFoldersForDelete.clear();selectedEventRecordsForDelete.clear();
    selectedEventRecord=null;
    renderEventFolderList();
    updateEventDeleteControls();
    eventStatus(mode==='folders'?'Jelöld ki a törlendő mappákat, majd kattints a „Kijelölt mappák kukázása” gombra.':'Jelöld ki a törlendő eseményeket, majd kattints a „Kijelölt események kukázása” gombra.');
  }
  function cancelEventDeleteMode() {
    eventDeleteMode=null;selectedEventFoldersForDelete.clear();selectedEventRecordsForDelete.clear();
    renderEventFolderList();updateEventDeleteControls();
    eventStatus('A kijelölési mód megszakítva.');
  }
  async function activateEventFolderDelete() {
    if(eventDeleteMode!=='folders'){enterEventDeleteMode('folders');return;}
    await deleteSelectedEventFolders();
  }
  async function activateEventRecordDelete() {
    if(eventDeleteMode!=='events'){enterEventDeleteMode('events');return;}
    await deleteSelectedEventRecords();
  }
  function renderEventFolderList() {
    const host=$('event-folder-list');if(!host)return;
    const previousScrollTop=host.scrollTop;
    host.replaceChildren();
    $('event-folder-count').textContent=String(eventFolders.length);
    if(!eventFolders.length){
      const empty=document.createElement('div');empty.className='event-empty';empty.textContent='Még nincs mappa.';host.append(empty);
      selectedEventFolder='';
      $('event-log-new').disabled=true;
      updateEventDeleteControls();
      void renderSelectedEventFolder();
      return;
    }
    if(!eventFolders.some(x=>x.name===selectedEventFolder))selectedEventFolder=eventFolders[0].name;
    for(const folder of eventFolders){
      const row=document.createElement('button');row.type='button';
      const isSelectedForDelete=selectedEventFoldersForDelete.has(folder.name);
      row.className='event-folder-chip'+(folder.name===selectedEventFolder?' active':'')+(isSelectedForDelete?' delete-selected':'');
      row.setAttribute('aria-pressed',String(eventDeleteMode==='folders'?isSelectedForDelete:folder.name===selectedEventFolder));
      const marker=document.createElement('span');marker.className='event-selection-mark';marker.textContent=eventDeleteMode==='folders'?(isSelectedForDelete?'✓':''):'▰';
      const label=document.createElement('span');label.className='event-folder-label';label.textContent=folder.name;
      row.append(marker,label);
      row.addEventListener('click',()=>{
        if(eventDeleteMode==='folders'){
          if(selectedEventFoldersForDelete.has(folder.name))selectedEventFoldersForDelete.delete(folder.name);else selectedEventFoldersForDelete.add(folder.name);
          const checked=selectedEventFoldersForDelete.has(folder.name);
          row.classList.toggle('delete-selected',checked);row.setAttribute('aria-pressed',String(checked));marker.textContent=checked?'✓':'';
          updateEventDeleteControls();return;
        }
        if(eventDeleteMode==='events'){
          eventDeleteMode=null;selectedEventRecordsForDelete.clear();
        }
        selectedEventFolder=folder.name;selectedEventRecord=null;
        host.querySelectorAll('.event-folder-chip').forEach(node=>{
          const active=node===row;node.classList.toggle('active',active);node.setAttribute('aria-pressed',String(active));
        });
        void renderSelectedEventFolder();updateEventDeleteControls();
      });
      host.append(row);
    }
    host.scrollTop=Math.min(previousScrollTop,Math.max(0,host.scrollHeight-host.clientHeight));
    $('event-log-new').disabled=!selectedEventFolder;
    updateEventDeleteControls();
    void renderSelectedEventFolder();
  }
  async function renderSelectedEventFolder(){
    const host=$('event-view-list');if(!host)return;
    const renderToken=++selectedEventFolderRenderToken,folderName=selectedEventFolder;
    host.replaceChildren();selectedEventRecord=null;
    $('event-selected-folder').textContent=folderName||'Válassz mappát';
    if(!folderName){$('event-view-count').textContent='0 esemény';updateEventDeleteControls();return;}
    const records=await readEventRecords(folderName);
    // A régebben elindult, de később befejeződő renderelés nem írhatja felül az új listát.
    if(renderToken!==selectedEventFolderRenderToken||folderName!==selectedEventFolder)return;
    $('event-view-count').textContent=records.length+' esemény';
    if(!records.length){const empty=document.createElement('div');empty.className='event-empty';empty.textContent='Ebben a mappában még nincs esemény.';host.append(empty);updateEventDeleteControls();return;}
    for(const record of records){
      const row=document.createElement('button');row.type='button';row.className='event-row';
      const key=eventRecordDeleteKey(record),isSelected=selectedEventRecordsForDelete.has(key);
      if(isSelected)row.classList.add('delete-selected');
      row.setAttribute('aria-pressed',String(eventDeleteMode==='events'?isSelected:false));
      const marker=document.createElement('span');marker.className='event-selection-mark';marker.textContent=eventDeleteMode==='events'?(isSelected?'✓':''):'+';
      const time=document.createElement('span');time.className='event-time-pill';
      time.textContent=eventRecordDateTimeLabel(record);
      const textWrap=document.createElement('span');textWrap.className='event-row-copy';
      const nature=document.createElement('strong');nature.className='event-row-nature';nature.textContent=record.nature||'Névtelen esemény';
      const place=document.createElement('small');place.className='event-row-place';place.textContent=record.place||'';
      textWrap.append(nature);if(record.place)textWrap.append(place);
      const open=document.createElement('span');open.className='event-row-open';open.textContent=eventDeleteMode==='events'?'KIJELÖLÉS':'RÉSZLETEK ›';
      row.append(marker,time,textWrap,open);
      row.addEventListener('click',()=>{
        if(eventDeleteMode==='events'){
          if(selectedEventRecordsForDelete.has(key))selectedEventRecordsForDelete.delete(key);else selectedEventRecordsForDelete.set(key,record);
          const checked=selectedEventRecordsForDelete.has(key);row.classList.toggle('delete-selected',checked);row.setAttribute('aria-pressed',String(checked));marker.textContent=checked?'✓':'';open.textContent=checked?'KIJELÖLVE':'KIJELÖLÉS';
          updateEventDeleteControls();return;
        }
        selectedEventRecord=record;host.querySelectorAll('.event-row').forEach(x=>x.classList.remove('selected'));row.classList.add('selected');openEventDetail(record);
      });
      host.append(row);
    }
    updateEventDeleteControls();
  }
  function openEventFolderDialog(){
    const backdrop=document.createElement('div');backdrop.className='event-entry-backdrop';
    const panel=document.createElement('section');panel.className='event-entry-window event-folder-dialog';
    panel.innerHTML='<div class="event-entry-titlebar"><strong>Új mappa létrehozása</strong><button type="button" class="event-entry-close">×</button></div><div class="event-folder-dialog-body"><div class="event-folder-date-preview" id="event-folder-date-preview">Nincs kiválasztott nap</div><button type="button" class="event-action" id="event-folder-calendar">KIJELÖLÉS A NAPTÁRBAN</button><button type="button" class="event-action primary" id="event-folder-generate" disabled>GENERÁLÁS</button></div></section>';
    backdrop.append(panel);document.body.append(backdrop);bringAppToFront(backdrop);
    const close=()=>backdrop.remove();panel.querySelector('.event-entry-close').addEventListener('click',close);
    panel.querySelector('#event-folder-calendar').addEventListener('click',()=>{openEventCalendar();});
    panel.querySelector('#event-folder-generate').addEventListener('click',async()=>{try{await createEventFolder();close();}catch(error){eventStatus(error.message);window.alert(error.message);}});
    const sync=()=>{const value=$('event-folder-date').value;panel.querySelector('#event-folder-date-preview').textContent=value||'Nincs kiválasztott nap';panel.querySelector('#event-folder-generate').disabled=!value;};
    window.addEventListener('event-calendar-date-selected',sync);backdrop.addEventListener('remove',()=>window.removeEventListener('event-calendar-date-selected',sync));
    const observer=new MutationObserver(()=>{if(!backdrop.isConnected){window.removeEventListener('event-calendar-date-selected',sync);observer.disconnect();}});observer.observe(document.body,{childList:true,subtree:true});
    sync();
  }
  function validateEventFolderName(raw) {
    const value=String(raw||'').trim();
    // Ha dátumként van megadva, csak létező YYYY.MM.DD napot fogadunk el.
    // Más, biztonságos mappanevek (például 'abcd') is megengedettek;
    // ezek automatikusan a dátummappák után kerülnek.
    if(!value)return 'No Name';
    if(/^\d{4}\.\d{2}\.\d{2}$/.test(value)&&!parseEventFolderDate(value)) {
      throw new Error('A megadott dátum nem létező naptári nap. Használd a YYYY.MM.DD formátumot.');
    }
    return validateName(value);
  }
  async function createEventFolder() {
    if(!state.eventStudioDir)throw new Error('Előbb csatlakoztasd a Content mappát.');
    const selectedDate=$('event-folder-date').value;
    if(!selectedDate)throw new Error('Előbb jelölj ki egy napot a naptárban.');
    const folderName=validateEventFolderName(selectedDate);
    if(await entryExists(state.eventStudioDir,folderName))throw new Error('Ehhez a naphoz már létezik mappa.');
    await state.eventStudioDir.getDirectoryHandle(folderName,{create:true});
    $('event-folder-date').value='';
    await reloadEventFolders();selectedEventFolder=folderName;renderEventFolderList();
    eventStatus('Mappa létrehozva: '+folderName);
  }
  async function deleteSelectedEventFolders(){
    const names=[...selectedEventFoldersForDelete];if(!names.length)return;
    if(!window.confirm(`${names.length} kijelölt mappa és a bennük lévő összes esemény a Lomtárba kerül. Folytatod?`))return;
    let deleted=0;const failures=[];
    for(const name of names){
      try{
        const folder=await state.eventStudioDir.getDirectoryHandle(name);
        await moveItemToRecycleBin({name,kind:'directory',handle:folder,parentDir:state.eventStudioDir,path:['Contact','Event Studio',name]});
        deleted++;
      }catch(error){failures.push(name+': '+(error?.message||'hiba'));}
    }
    if(names.includes(selectedEventFolder))selectedEventFolder='';
    eventDeleteMode=null;selectedEventFoldersForDelete.clear();selectedEventRecordsForDelete.clear();
    await reloadEventFolders();updateEventDeleteControls();
    eventStatus(`${deleted} mappa a Lomtárba került.${failures.length?' Sikertelen: '+failures.join('; '):''}`);
  }
  async function deleteSelectedEventRecords(){
    const records=[...selectedEventRecordsForDelete.values()];if(!records.length)return;
    if(!window.confirm(`${records.length} kijelölt esemény a Lomtárba kerül. Folytatod?`))return;
    let deleted=0;const failures=[];
    for(const record of records){
      try{
        const parentDir=await getEventFolderHandle(record.folder);
        await moveItemToRecycleBin({name:record.fileName,kind:'file',handle:record.handle,parentDir,path:['Contact','Event Studio',record.folder,record.fileName]});
        deleted++;
      }catch(error){failures.push(record.fileName+': '+(error?.message||'hiba'));}
    }
    eventDeleteMode=null;selectedEventRecordsForDelete.clear();selectedEventFoldersForDelete.clear();selectedEventRecord=null;
    await renderSelectedEventFolder();updateEventDeleteControls();
    eventStatus(`${deleted} esemény a Lomtárba került.${failures.length?' Sikertelen: '+failures.join('; '):''}`);
  }
  async function getEventFolderHandle(folderName) {
    if(!state.eventStudioDir)throw new Error('Az Event Studio tárhely nincs csatlakoztatva.');
    return await state.eventStudioDir.getDirectoryHandle(folderName);
  }
  async function readEventRecords(folderName) {
    if(!folderName)return [];
    const folder=await getEventFolderHandle(folderName),records=[];let unreadable=0;
    const seenIds=new Set(),seenContent=new Set();
    for await(const [fileName,handle] of folder.entries()) {
      if(handle.kind!=='file'||!fileName.toLowerCase().endsWith('.json'))continue;
      try {
        const file=await handle.getFile();if(file.size>2*1024*1024){unreadable++;continue;}
        const data=JSON.parse(await file.text());
        if(!data||data.format!=='AERO-BASE-EVENT'||typeof data.nature!=='string')continue;
        const legacyDateTime=String(data.dateTime||'');
        const legacyParts=parseEventSortValue(legacyDateTime);
        const eventDate=String(data.date||((legacyParts&&legacyParts.dateKey)||''));
        const eventTime=String(data.time||((legacyParts&&legacyParts.hasTime)?legacyParts.time:''));
        const normalizedDateTime=eventDate?(eventDate+(eventTime?' '+eventTime:'')):legacyDateTime;
        const record={id:data.id||fileName,folder:folderName,fileName,handle,date:eventDate,time:eventTime,dateTime:normalizedDateTime,place:String(data.place||data.location||''),nature:String(data.nature||''),description:String(data.description||''),contact:String(data.contact||''),createdAt:data.createdAt||'',updatedAt:data.updatedAt||null};
        const idKey=String(data.id||'').trim(),contentKey=eventDuplicateKey(record);
        // Egyazon esemény több fájlnév alatt is csak egyszer jelenjen meg.
        if((idKey&&seenIds.has(idKey))||(contentKey&&seenContent.has(contentKey)))continue;
        if(idKey)seenIds.add(idKey);if(contentKey)seenContent.add(contentKey);
        records.push(record);
      } catch(error){unreadable++;console.warn('Nem olvasható eseményfájl:',fileName,error);}
    }
    records.sort(compareEventRecords);
    if(unreadable)eventStatus(`${unreadable} eseményfájl nem volt olvasható · ${folderName}`);
    return records;
  }
  function eventDuplicateKey(record) {
    const fields=[record.date,record.time,record.place,record.nature,record.description,record.contact];
    const normalized=fields.map((value,index)=>{
      let text=String(value||'').normalize('NFKC').replace(/\s+/g,' ').trim().toLocaleLowerCase('hu-HU');
      if(index===1&&text){const parsed=parseEventTime(text);if(parsed)text=parsed.display.toLocaleLowerCase('hu-HU');}
      return text;
    });
    if(!normalized.some(Boolean))return '';
    return JSON.stringify(normalized);
  }
  function parseEventSortValue(value) {
    const raw=String(value||'').trim();
    if(!raw)return null;
    const m=/^(\d{4})\.(\d{2})\.(\d{2})(?:\s+(.+))?$/.exec(raw);
    if(!m)return null;
    const year=Number(m[1]),month=Number(m[2]),day=Number(m[3]);
    const date=new Date(year,month-1,day);
    if(date.getFullYear()!==year||date.getMonth()!==month-1||date.getDate()!==day)return null;
    const rawTime=String(m[4]||'').trim(),parsedTime=rawTime?parseEventTime(rawTime):null;
    return {hasTime:!!rawTime,hasSortableTime:!!(parsedTime&&Number.isFinite(parsedTime.sortMinutes)),dayValue:Date.UTC(year,month-1,day),minuteOfDay:parsedTime&&Number.isFinite(parsedTime.sortMinutes)?parsedTime.sortMinutes:Number.MAX_SAFE_INTEGER,dateKey:m[1]+'.'+m[2]+'.'+m[3],time:parsedTime?parsedTime.display:rawTime,rawTime};
  }
  function compareEventDateTimes(a,b) {
    const pa=parseEventSortValue(a),pb=parseEventSortValue(b);
    if(pa&&pb) {
      // Először naptári nap szerint; ugyanazon a napon az idő nélküli
      // bejegyzés kerül a lista végére.
      if(pa.dayValue!==pb.dayValue)return pa.dayValue-pb.dayValue;
      if(pa.hasTime!==pb.hasTime)return pa.hasTime?-1:1;
      if(pa.hasTime&&pa.hasSortableTime!==pb.hasSortableTime)return pa.hasSortableTime?-1:1;
      if(pa.hasSortableTime&&pa.minuteOfDay!==pb.minuteOfDay)return pa.minuteOfDay-pb.minuteOfDay;
      return String(pa.rawTime||'').localeCompare(String(pb.rawTime||''),'hu',{numeric:true,sensitivity:'base'});
    }
    if(pa)return -1;
    if(pb)return 1;
    return String(a||'').localeCompare(String(b||''),'hu',{numeric:true,sensitivity:'base'});
  }
  function compareEventRecords(a,b) {
    // Az eseménylista mindig dátum, majd a kezdő időpont szerint rendez.
    const sortValue=record=>{
      const date=record.date|| (parseEventFolderDate(record.folder)?record.folder:'');
      return date?(date+(record.time?' '+record.time:'')):record.dateTime;
    };
    const dateDiff=compareEventDateTimes(sortValue(a),sortValue(b));
    if(dateDiff)return dateDiff;
    return String(a.fileName||'').localeCompare(String(b.fileName||''),'hu',{numeric:true,sensitivity:'base'});
  }
  async function sortEventFilesForFileManager(entries) {
    const decorated=await Promise.all(entries.map(async item=>{
      if(item.kind!=='file'||!item.name.toLowerCase().endsWith('.json'))return {item,isEvent:false,record:null};
      try {
        const file=await item.handle.getFile();
        const data=JSON.parse(await file.text());
        if(data&&data.format==='AERO-BASE-EVENT') {
          const legacy=String(data.dateTime||'');
          const parsedLegacy=parseEventSortValue(legacy);
          const date=String(data.date||((parsedLegacy&&parsedLegacy.dateKey)||''));
          const time=String(data.time||((parsedLegacy&&parsedLegacy.hasTime)?parsedLegacy.time:''));
          const dateTime=date?(date+(time?' '+time:'')):legacy;
          return {item,isEvent:true,record:{dateTime,fileName:item.name}};
        }
      } catch(error) { console.warn('Event Studio fájlsorrend: nem olvasható JSON',item.name,error); }
      return {item,isEvent:false,record:null};
    }));
    decorated.sort((a,b)=>{
      if(a.item.kind!==b.item.kind)return a.item.kind==='directory'?-1:1;
      if(a.isEvent&&b.isEvent)return compareEventRecords(a.record,b.record);
      if(a.isEvent!==b.isEvent)return a.isEvent?-1:1;
      return a.item.name.localeCompare(b.item.name,'hu',{numeric:true,sensitivity:'base'});
    });
    return decorated.map(x=>x.item);
  }
