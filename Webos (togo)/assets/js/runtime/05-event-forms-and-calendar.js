
  let eventSaveInProgress=false;
  const eventEntryRenderTokens=new WeakMap();
  async function renderEventLogPage() {
    const folder=$('event-log-folder').value;
    $('event-log-new').disabled=!folder;
    const host=$('event-log-list');
    if(!folder){host.replaceChildren();$('event-log-count').textContent='0 esemény';return;}
    await renderEventEntries(host,folder,'event-log-count');
  }
  async function renderEventViewPage() {
    const folder=$('event-view-folder').value;
    const host=$('event-view-list');
    if(!folder){host.replaceChildren();$('event-view-count').textContent='0 esemény';return;}
    await renderEventEntries(host,folder,'event-view-count');
  }
  async function renderEventEntries(host,folder,countId) {
    const renderToken=(eventEntryRenderTokens.get(host)||0)+1;
    eventEntryRenderTokens.set(host,renderToken);
    host.replaceChildren();const records=await readEventRecords(folder);
    if(eventEntryRenderTokens.get(host)!==renderToken)return;
    $(countId).textContent=`${records.length} esemény`;
    if(!records.length){const empty=document.createElement('div');empty.className='event-empty';empty.textContent='Ebben a célmappában még nincs naplózott esemény.';host.append(empty);return;}
    for(const record of records) {
      const row=document.createElement('button');row.type='button';row.className='event-row';
      const time=document.createElement('span');time.className='event-time-pill';time.textContent=eventRecordDateTimeLabel(record);
      const copy=document.createElement('span');copy.className='event-row-copy';
      const nature=document.createElement('strong');nature.className='event-row-nature';nature.textContent=record.nature||'Névtelen esemény';
      const place=document.createElement('small');place.className='event-row-place';place.textContent=record.place||'';
      copy.append(nature);if(record.place)copy.append(place);
      const open=document.createElement('span');open.className='event-row-open';open.textContent='RÉSZLETEK ›';
      row.append(time,copy,open);row.addEventListener('click',()=>openEventDetail(record));host.append(row);
    }
  }
  function openEventEntryForm(folderName, editRecord=null) {
    if(!state.eventStudioDir){eventStatus('Előbb csatlakoztasd a Content mappát.');return;}
    const host=$('event-entry-host');host.replaceChildren();
    const backdrop=document.createElement('div');backdrop.className='event-entry-backdrop';
    const formId='webos-event-entry-form';
    const fixedDate=String(editRecord?.date||(parseEventFolderDate(folderName)?folderName:'')).trim();
    backdrop.innerHTML=`<section class="event-entry-window" role="dialog" aria-modal="true" aria-label="${editRecord?'Esemény szerkesztése':'Esemény naplózása'}">
      <div class="event-entry-titlebar"><div class="event-entry-heading"><span class="event-entry-symbol">${editRecord?'✎':'＋'}</span><div><strong>${editRecord?'Esemény szerkesztése':'Új esemény rögzítése'}</strong><small>EVENT STUDIO · KÉZI ADATRÖGZÍTÉS</small></div></div><button class="event-action primary event-entry-submit-top" type="submit" form="${formId}">MENTÉS</button><button class="event-entry-close" type="button" aria-label="Bezárás">×</button></div>
      <form id="${formId}" class="event-entry-form" autocomplete="off">
        <div class="event-entry-date-strip"><div class="event-entry-date-icon">◷</div><div class="event-entry-date-main"><small>DÁTUM + IDŐ</small><div class="event-entry-datetime-row"><strong class="event-entry-date-value"></strong><span class="event-datetime-separator">·</span><input class="event-entry-time-input" name="time" type="text" maxlength="120" placeholder="Időpont vagy időintervallum" autocomplete="off" spellcheck="false" aria-label="Időpont vagy időintervallum"></div><small class="event-entry-time-hint">Például: 07:30 vagy 07:30 - 12:00</small></div><div class="event-entry-folder-meta"><small>CÉLMAPPA</small><b class="event-entry-folder-name"></b></div></div>
        <div class="event-form-grid">
          <label class="event-form-field event-meta-place full"><span>Hely</span><input name="place" type="text" maxlength="500" placeholder="Helyszín, cím vagy intézmény"></label>
          <label class="event-form-field event-meta-nature full"><span>Esemény</span><input name="nature" type="text" maxlength="500" placeholder="Az esemény rövid, összefoglaló megnevezése"></label>
          <label class="event-form-field event-meta-description full"><span>Esemény leírása</span><textarea name="description" placeholder="Az esemény részletes leírása, háttérinformációk, fontos tudnivalók…"></textarea></label>
          <label class="event-form-field event-meta-contact full"><span>Kontakt</span><textarea name="contact" placeholder="Kapcsolattartó személyek, szervezetek és elérhetőségek…"></textarea></label>
        </div>
        <div class="event-entry-actions"><span class="event-entry-folder-hint">${editRecord?'A módosítás az eredeti eseményfájlba mentődik.':'Az esemény adatai manuálisan kerülnek rögzítésre.'}</span><span class="event-entry-message" aria-live="polite"></span></div>
      </form>
    </section>`;
    backdrop.dataset.eventDate=fixedDate;
    backdrop.querySelector('.event-entry-date-value').textContent=fixedDate||'Nincs dátum megadva';
    backdrop.querySelector('.event-entry-folder-name').textContent=folderName;
    backdrop.querySelector('.event-entry-close').addEventListener('click',()=>backdrop.remove());
    const form=backdrop.querySelector('form');
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      if(form.dataset.saving==='true'||eventSaveInProgress)return;
      form.dataset.saving='true';eventSaveInProgress=true;
      const submit=backdrop.querySelector('.event-entry-submit-top');
      const message=backdrop.querySelector('.event-entry-message');
      submit.disabled=true;message.textContent='';
      try { await saveEventForm(backdrop,folderName,editRecord); }
      catch(error) { console.warn('Esemény mentése visszautasítva:',error);message.textContent=error&&error.message?error.message:'A mentés nem sikerült.';eventStatus(message.textContent); }
      finally { eventSaveInProgress=false;form.dataset.saving='false';if(submit.isConnected)submit.disabled=false; }
    });
    // Az ablakon kívüli kattintás nem zárhatja be az űrlapot.
    host.append(backdrop);
    bringAppToFront(backdrop);
    const valueOf=name=>form.elements.namedItem(name);
    if(editRecord){
      valueOf('time').value=editRecord.time?formatEventTimeLabel(editRecord.time):'';
      valueOf('place').value=editRecord.place||'';
      valueOf('nature').value=editRecord.nature||'';
      valueOf('description').value=editRecord.description||'';
      valueOf('contact').value=editRecord.contact||'';
    }
    valueOf('time').focus();
  }
  function parseEventDate(value) {
    const raw=String(value||'').trim();
    if(!raw)return null;
    const m=/^(\d{4})\.(\d{1,2})\.(\d{1,2})$/.exec(raw);
    if(!m)throw new Error('A dátum formátuma YYYY.MM.DD legyen.');
    const year=Number(m[1]),month=Number(m[2]),day=Number(m[3]);
    const date=new Date(year,month-1,day);
    if(date.getFullYear()!==year||date.getMonth()!==month-1||date.getDate()!==day)throw new Error('A megadott dátum nem érvényes.');
    return {date,normalized:`${String(year).padStart(4,'0')}.${String(month).padStart(2,'0')}.${String(day).padStart(2,'0')}`};
  }
  function parseEventTime(value) {
    const raw=String(value||'').trim();
    if(!raw)return null;
    const tokenPattern=/(\d{1,2})\s*([:.])\s*(\d{1,2})/g;
    const tokens=[...raw.matchAll(tokenPattern)];
    const normalizeToken=match=>{
      const hour=Number(match[1]),minute=Number(match[3]);
      return {hour,minute,valid:hour>=0&&hour<=23&&minute>=0&&minute<=59,display:`${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}`};
    };
    const first=tokens.length?normalizeToken(tokens[0]):null;
    const second=tokens.length>1?normalizeToken(tokens[1]):null;
    const interval=/^\s*(\d{1,2})\s*[:.]\s*(\d{1,2})\s*[-–—]\s*(\d{1,2})\s*[:.]\s*(\d{1,2})\s*$/.exec(raw);
    if(interval){
      const a=normalizeToken([null,interval[1],null,interval[2]]),b=normalizeToken([null,interval[3],null,interval[4]]);
      if(a.valid&&b.valid)return {hour:a.hour,minute:a.minute,sortMinutes:a.hour*60+a.minute,normalized:`${a.display} - ${b.display}`,display:`${a.display} - ${b.display}`};
    }
    const single=/^\s*(\d{1,2})\s*([:.])\s*(\d{1,2})\s*$/.exec(raw);
    if(single){const one=normalizeToken(single);if(one.valid)return {hour:one.hour,minute:one.minute,sortMinutes:one.hour*60+one.minute,normalized:one.display,display:one.display};}
    // A mező szabad szöveget is elfogad. Rendezéshez a kezdő időpontot használjuk,
    // ha abból érvényes óra:perc érték kinyerhető; máskülönben a beírt szöveg marad.
    return {hour:first&&first.valid?first.hour:null,minute:first&&first.valid?first.minute:null,sortMinutes:first&&first.valid?first.hour*60+first.minute:null,normalized:raw,display:raw,raw};
  }
  function formatEventTimeLabel(value) {
    const parsed=parseEventTime(value);
    return parsed?parsed.display:String(value||'').trim();
  }
  function safeEventFilePart(value) {
    const source=String(value||'').trim();
    const titled=source?source.split(/\s+/).filter(Boolean).map(word=>word.charAt(0).toLocaleUpperCase('hu-HU')+word.slice(1)).join(' '):'No Value';
    return titled.replace(/[<>:"/\\|?*\x00-\x1F]/g,'-').replace(/[. ]+$/g,'').slice(0,150).trim()||'No Value';
  }
  async function uniqueEventFileName(folder,base) {
    let candidate=base+'.json',suffix=2;
    while(await entryExists(folder,candidate)) {candidate=base+` (${suffix})`+'.json';suffix++;}
    return candidate;
  }
  async function saveEventForm(backdrop,folderName,editRecord=null) {
    const form=backdrop.querySelector('form');
    const data=Object.fromEntries(new FormData(form).entries());
    const fixedDate=String(backdrop.dataset.eventDate||'').trim();
    const parsedDate=fixedDate?parseEventDate(fixedDate):null;
    const parsedTime=parseEventTime(data.time);
    const date=parsedDate?parsedDate.normalized:'';
    const time=parsedTime?parsedTime.normalized:'';
    const dateTime=date?(date+(time?' '+time:'')):'';
    const nature=String(data.nature||'').trim();
    const folder=await getEventFolderHandle(folderName);
    const now=new Date().toISOString();
    // No category/group is stored for manually entered Event Studio records.
    const payload={format:'AERO-BASE-EVENT',version:4,source:'event-studio',id:editRecord?.id||(crypto.randomUUID?crypto.randomUUID():'event-'+Date.now()),folder:folderName,date,time,dateTime,place:String(data.place||'').trim(),nature,description:String(data.description||'').trim(),contact:String(data.contact||'').trim(),createdAt:editRecord?.createdAt||now,updatedAt:editRecord?now:null};
    let fileName,handle;
    if(editRecord){
      fileName=editRecord.fileName;
      if(!fileName)throw new Error('Az eredeti eseményfájl neve nem található.');
      handle=await folder.getFileHandle(fileName);
    }else{
      const existing=await readEventRecords(folderName);
      const duplicateKey=eventDuplicateKey(payload);
      const duplicate=duplicateKey?existing.find(record=>eventDuplicateKey(record)===duplicateKey):null;
      if(duplicate)throw new Error('Ez az esemény már szerepel a kiválasztott naplóban. A másolat mentését megakadályoztam.');
      const datePart=date||'No Date',timePart=time?'_'+safeEventFilePart(time).replace(/\s+/g,'-'):'';
      const base=`${datePart}${timePart}_${safeEventFilePart(nature)}`;
      fileName=await uniqueEventFileName(folder,base);
      handle=await folder.getFileHandle(fileName,{create:true});
    }
    const writer=await handle.createWritable();
    try{await writer.write(JSON.stringify(payload,null,2));await writer.close();}catch(error){try{await writer.abort();}catch(_){}throw error;}
    backdrop.remove();
    await reloadEventFolders();
    if($('event-log-folder').value===folderName)await renderEventLogPage();
    if($('event-view-folder').value===folderName)await renderEventViewPage();
    if(selectedEventFolder===folderName)await renderSelectedEventFolder();
    if(state.contentRoot&&$('fm-window').classList.contains('open'))await refreshAll();
    eventStatus((editRecord?'Esemény módosítva: ':'Esemény mentve: ')+'Content\\Contact\\Event Studio\\'+folderName+'\\'+fileName);
    await recordActivity(editRecord?'event-updated':'event-saved',{nature,folder:folderName,fileName,path:'Content\\Contact\\Event Studio\\'+folderName+'\\'+fileName});
    notifyUser(editRecord?'Esemény módosítva':'Új esemény rögzítve',nature+' · '+folderName,'success');
  }
  function openEventDetail(record) {
    const backdrop=document.createElement('div');backdrop.className='event-detail-backdrop';
    const panel=document.createElement('section');panel.className='event-detail-window';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');
    const title=document.createElement('div');title.className='event-detail-titlebar';title.innerHTML='<span>▤</span><span>Esemény részletei</span>';
    const close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label','Bezárás');close.addEventListener('click',()=>backdrop.remove());title.append(close);
    const body=document.createElement('div');body.className='event-detail-body';
    const parsedDetailDateTime=parseEventSortValue(record.dateTime)||{};
    const detailDate=record.date||parsedDetailDateTime.dateKey||'';
    const detailTime=record.time?formatEventTimeLabel(record.time):(parsedDetailDateTime.hasTime?formatEventTimeLabel(parsedDetailDateTime.time):'');
    const detailDateTime=[detailDate,detailTime].filter(Boolean).join(' · ')||(parseEventFolderDate(record.folder)?record.folder:'');
    const fields=[['Dátum + idő',detailDateTime],['Hely',record.place],['Esemény',record.nature],['Esemény leírása',record.description],['Kontakt',record.contact]];
    for(const [labelText,value] of fields){
      const row=document.createElement('div');row.className='event-detail-row';
      const label=document.createElement('div');label.className='event-detail-label';label.textContent=labelText;
      const content=document.createElement('div');content.className='event-detail-value';content.textContent=value||'No data';
      const copy=document.createElement('button');copy.type='button';copy.className='event-copy-button';copy.textContent='Másolás';copy.disabled=!value;copy.addEventListener('click',()=>copyEventText(String(value),copy));
      row.append(label,content,copy);body.append(row);
    }
    const footer=document.createElement('div');footer.className='event-detail-footer';
    const edit=document.createElement('button');edit.type='button';edit.className='event-action primary';edit.textContent='✎ Szerkesztés';edit.addEventListener('click',()=>{backdrop.remove();openEventEntryForm(record.folder,record);});
    const copyAll=document.createElement('button');copyAll.type='button';copyAll.className='event-action';copyAll.textContent='Teljes esemény másolása';
    copyAll.addEventListener('click',()=>copyEventText(fields.map(([k,v])=>k+': '+(v||'')).join('\n'),copyAll));
    footer.append(edit,copyAll);panel.append(title,body,footer);backdrop.append(panel);
    document.body.append(backdrop);bringAppToFront(backdrop);
  }
  async function copyEventText(value,button) {
    if(!value)return;let copied=false;
    try{if(navigator.clipboard&&navigator.clipboard.writeText){await navigator.clipboard.writeText(value);copied=true;}}catch(error){console.warn('Clipboard API nem érhető el:',error);}
    if(!copied){const area=document.createElement('textarea');area.value=value;area.style.position='fixed';area.style.opacity='0';document.body.append(area);area.select();try{copied=document.execCommand('copy');}catch(_){}area.remove();}
    if(button){const old=button.textContent;button.textContent=copied?'Másolva':'Nem sikerült';setTimeout(()=>{if(button.isConnected)button.textContent=old;},1300);}
  }
  function openEventCalendar() {
    const current=validateCalendarMonthFromInput()||new Date();eventCalendarMonth=new Date(current.getFullYear(),current.getMonth(),1);
    renderEventCalendar();$('event-calendar-backdrop').style.display='flex';$('event-calendar-backdrop').setAttribute('aria-hidden','false');bringAppToFront($('event-calendar-backdrop'));
  }
  function validateCalendarMonthFromInput() {
    const raw=$('event-folder-date').value.trim();if(!raw)return null;
    const date=parseEventFolderDate(raw.replace(/\.$/,''));return date;
  }
  function closeEventCalendar() {$('event-calendar-backdrop').style.display='none';$('event-calendar-backdrop').setAttribute('aria-hidden','true');}
  function shiftEventCalendarMonth(amount) {eventCalendarMonth=new Date(eventCalendarMonth.getFullYear(),eventCalendarMonth.getMonth()+amount,1);renderEventCalendar();}
  function renderEventCalendar() {
    const monthNames=['január','február','március','április','május','június','július','augusztus','szeptember','október','november','december'];
    $('event-calendar-month').textContent=eventCalendarMonth.getFullYear()+'. '+monthNames[eventCalendarMonth.getMonth()];
    const host=$('event-calendar-grid');host.replaceChildren();
    const first=new Date(eventCalendarMonth.getFullYear(),eventCalendarMonth.getMonth(),1);
    const mondayOffset=(first.getDay()+6)%7;
    const start=new Date(first.getFullYear(),first.getMonth(),1-mondayOffset);
    const today=new Date();today.setHours(0,0,0,0);
    for(let i=0;i<42;i++){
      const day=new Date(start.getFullYear(),start.getMonth(),start.getDate()+i);const key=eventDateKey(day);
      const button=document.createElement('button');button.type='button';button.className='event-calendar-day';button.textContent=String(day.getDate());
      if(day.getMonth()!==eventCalendarMonth.getMonth())button.classList.add('other');
      if(day.getTime()===today.getTime())button.classList.add('today');
      button.addEventListener('click',()=>{$('event-folder-date').value=key;closeEventCalendar();window.dispatchEvent(new Event('event-calendar-date-selected'));});host.append(button);
    }
  }
  function eventDateKey(date) {return `${date.getFullYear()}.${String(date.getMonth()+1).padStart(2,'0')}.${String(date.getDate()).padStart(2,'0')}`;}
