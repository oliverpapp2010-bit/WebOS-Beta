
  // EXPORT MANAGEMENT — A4 image-template PDF/Word export.
  
  

  async function saveExportBytes(bytes,fileName,mimeType){
    const blob=new Blob([bytes],{type:mimeType});
    if(window.showSaveFilePicker){
      const handle=await window.showSaveFilePicker({suggestedName:fileName,types:[{description:'Export fájl',accept:{[mimeType]:['.'+fileName.split('.').pop()]}}]});
      const writer=await handle.createWritable();await writer.write(blob);await writer.close();return;
    }
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=fileName;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  let exportCloseTimer = 0;
  let exportPageOrientation = 'landscape';
  function updateExportOrientationUI(){
    const isPortrait=exportPageOrientation==='portrait';
    const labels=[['export-orientation-portrait','export-orientation-landscape','export-orientation-label'],['mti-orientation-portrait','mti-orientation-landscape','mti-orientation-label']];
    for(const [portraitId,landscapeId,labelId] of labels){
      const portrait=$(portraitId),landscape=$(landscapeId),label=$(labelId);
      if(portrait)portrait.setAttribute('aria-pressed',String(isPortrait));
      if(landscape)landscape.setAttribute('aria-pressed',String(!isPortrait));
      if(label)label.textContent='Kiválasztva: '+(isPortrait?'Álló':'Fekvő');
    }
  }
  function setExportOrientation(orientation){
    if(orientation!=='portrait'&&orientation!=='landscape')return;
    exportPageOrientation=orientation;
    try{localStorage.setItem('webos.export.orientation',orientation);}catch(_){}
    updateExportOrientationUI();
    const label=orientation==='portrait'?'Álló':'Fekvő';
    if($('export-status'))setExportStatus('Kiválasztott tájolás: '+label+'.');
    if($('mti-status-text'))setMtiStatus('Kiválasztott exporttájolás: '+label+'.');
  }
  try{const savedOrientation=localStorage.getItem('webos.export.orientation');if(savedOrientation==='portrait'||savedOrientation==='landscape')exportPageOrientation=savedOrientation;}catch(_){}
  updateExportOrientationUI();

  function setExportStatus(message) {
    const node=$('export-status');
    if(node)node.textContent=String(message||'');
  }
  function runExportSafe(fn) {
    return Promise.resolve().then(fn).catch(error=>{
      console.error('Export Management hiba:',error);
      setExportStatus(error&&error.message?error.message:'Az exportálás nem sikerült.');
      reportOperationFailure('Export Management',error);
    });
  }
  function setEventExportButtonsDisabled(disabled) {
    const pdf=$('export-run'),word=$('export-word');
    if(pdf)pdf.disabled=!!disabled;if(word)word.disabled=!!disabled;
  }
  function populateExportFolderSelect() {
    const select=$('export-folder-select');
    if(!select)return;
    const previous=select.value;
    select.replaceChildren();
    const first=document.createElement('option');
    first.value='';first.textContent='Válassz exportálandó mappát…';select.append(first);
    for(const folder of eventFolders) {
      const option=document.createElement('option');
      option.value=folder.name;option.textContent=folder.name;select.append(option);
    }
    if(eventFolders.some(x=>x.name===previous))select.value=previous;
    setEventExportButtonsDisabled(!select.value);
    updateExportDestinationPreview();
  }
  function updateExportDestinationPreview() {
    const folder=$('export-folder-select')?.value||'';
    const date=folder&&parseEventFolderDate(folder)?folder:'ÉÉÉÉ.HH.NN';
    $('export-destination').textContent='PDF: '+date+'.pdf  ·  WORD: '+date+'.docx';
    setEventExportButtonsDisabled(!folder);
  }
  function openConverterHome(){
    openUtilityWindow('converter-home-window','converter','⇄ Converter');
  }
  function closeConverterHome(){closeUtilityWindow('converter-home-window','converter');}
  function selectConverterMode(mode){
    closeConverterHome();
    if(mode==='mti')openMtiConverter();
    if(mode==='event')openExportManagement();
  }
  function openExportManagement() {
    const win=$('export-management-window');
    win.classList.remove('closing','app-minimized');
    registerTask('export-management','⇧ Export Management',()=>{
      if(win.classList.contains('app-minimized'))restoreExportManagement();
      else minimizeExportManagement();
    });
    bringAppToFront(win);
    void win.offsetWidth;win.classList.add('open');setTaskActive('export-management',true);
    $('export-disconnected').hidden=true;
    if(state.eventStudioDir)runExportSafe(async()=>{await reloadEventFolders();populateExportFolderSelect();setExportStatus('Válassz egy célmappát az exportáláshoz.');});
    else {populateExportFolderSelect();setExportStatus('A Content mappa még nem csatlakozott.');}
  }
  function minimizeExportManagement() {
    const win=$('export-management-window');if(!win.classList.contains('open'))return;
    win.classList.add('app-minimized');setTaskActive('export-management',false);
  }
  function restoreExportManagement() {
    const win=$('export-management-window');win.classList.remove('app-minimized');bringAppToFront(win);setTaskActive('export-management',true);
  }
  function closeExportManagement() {
    const win=$('export-management-window');if(!win.classList.contains('open')&&!win.classList.contains('closing'))return;
    win.classList.remove('open');win.classList.add('closing');setTaskActive('export-management',false);
    window.clearTimeout(exportCloseTimer);
    exportCloseTimer=window.setTimeout(()=>{win.classList.remove('closing','app-minimized');removeTask('export-management');},240);
  }
  function pdfAscii(value) {return new TextEncoder().encode(String(value));}
  function concatPdfBytes(parts) {
    const total=parts.reduce((sum,p)=>sum+p.length,0),out=new Uint8Array(total);let at=0;
    for(const p of parts){out.set(p,at);at+=p.length;}
    return out;
  }
  function pdfStreamObject(extraDict,bytes) {
    return concatPdfBytes([pdfAscii('<< '+extraDict+' /Length '+bytes.length+' >>\nstream\n'),bytes,pdfAscii('\nendstream')]);
  }
  function exportDateTime(record){
    const parsed=record.dateTime?parseEventSortValue(record.dateTime):null;
    const date=String(record.date||(parsed&&parsed.dateKey)||(parseEventFolderDate(record.folder)?record.folder:'')).trim();
    let time=String(record.time||'').trim();
    if(!time&&parsed&&parsed.hasTime)time=parsed.rawTime||parsed.time||'';
    time=time?formatEventTimeLabel(time):'';
    return [date,time].filter(Boolean).join(' · ');
  }
  function exportCardData(record,mode='event'){
    const isMti=mode==='mti';
    const body=isMti?[record.nature,record.description].filter(Boolean).join('\n\n'):String(record.description||'');
    return {
      time:exportDateTime(record),
      place:String(record.place||''),
      categoryLabel:isMti?'Kategória':'Esemény',
      categoryValue:String(isMti?(record.category||''):(record.nature||'')),
      contact:String(record.contact||''),
      description:body
    };
  }
  const EXPORT_ART_WIDTH=1055;
  const EXPORT_ART_HEIGHT=1491;
  const EXPORT_PAGE_BODY_TOP=366;
  const EXPORT_PAGE_BODY_BOTTOM=1390;
  const EXPORT_CARD_X=64;
  const EXPORT_CARD_WIDTH=927;
  const EXPORT_LABEL_WIDTH=242;
  const EXPORT_FIELD_ROW_HEIGHT=45;
  const EXPORT_FIELD_ROWS_HEIGHT=EXPORT_FIELD_ROW_HEIGHT*4;
  const EXPORT_DESCRIPTION_MIN_HEIGHT=118;
  const EXPORT_DESCRIPTION_FONT='16px Arial';
  const EXPORT_DESCRIPTION_LINE_HEIGHT=23;
  const EXPORT_DESCRIPTION_PAD=17;

  function wrapCanvasExportText(context,value,maxWidth,font){
    context.font=font;
    const output=[];
    const paragraphs=String(value??'').replace(/\r\n?/g,'\n').replace(/\t/g,'    ').split('\n');
    for(const paragraph of paragraphs){
      if(!paragraph.trim()){output.push('');continue;}
      let line='';
      for(const original of paragraph.trim().split(/\s+/)){
        let word=original;
        if(context.measureText(word).width>maxWidth){
          while(word){
            let cut=1;
            while(cut<word.length&&context.measureText(word.slice(0,cut+1)).width<=maxWidth)cut++;
            const part=word.slice(0,cut);word=word.slice(cut);
            if(line){output.push(line);line='';}
            if(word)output.push(part);else line=part;
          }
          continue;
        }
        const candidate=line?line+' '+word:word;
        if(context.measureText(candidate).width<=maxWidth)line=candidate;
        else{if(line)output.push(line);line=word;}
      }
      if(line)output.push(line);
    }
    return output.length?output:[''];
  }

  function prepareCanvasExportCards(records,mode,measureContext){
    return (Array.isArray(records)?records:[]).map(record=>{
      const data=exportCardData(record,mode);
      const descriptionLines=wrapCanvasExportText(
        measureContext,
        data.description,
        EXPORT_CARD_WIDTH-EXPORT_LABEL_WIDTH-42,
        EXPORT_DESCRIPTION_FONT
      );
      return {...data,descriptionLines};
    });
  }

  function exportRoundRectPath(context,x,y,width,height,radius,roundTop=true,roundBottom=true){
    const r=Math.max(0,Math.min(radius,width/2,height/2));
    context.beginPath();
    context.moveTo(x+(roundTop?r:0),y);
    context.lineTo(x+width-(roundTop?r:0),y);
    if(roundTop)context.quadraticCurveTo(x+width,y,x+width,y+r);else context.lineTo(x+width,y);
    context.lineTo(x+width,y+height-(roundBottom?r:0));
    if(roundBottom)context.quadraticCurveTo(x+width,y+height,x+width-r,y+height);else context.lineTo(x+width,y+height);
    context.lineTo(x+(roundBottom?r:0),y+height);
    if(roundBottom)context.quadraticCurveTo(x,y+height,x,y+height-r);else context.lineTo(x,y+height);
    context.lineTo(x,y+(roundTop?r:0));
    if(roundTop)context.quadraticCurveTo(x,y,x+r,y);else context.lineTo(x,y);
    context.closePath();
  }

  function exportLeftPanelPath(context,x,y,width,height,radius,roundTop=true,roundBottom=true){
    const r=Math.max(0,Math.min(radius,width/2,height/2));
    context.beginPath();
    context.moveTo(x+(roundTop?r:0),y);
    context.lineTo(x+width,y);
    context.lineTo(x+width,y+height);
    context.lineTo(x+(roundBottom?r:0),y+height);
    if(roundBottom)context.quadraticCurveTo(x,y+height,x,y+height-r);else context.lineTo(x,y+height);
    context.lineTo(x,y+(roundTop?r:0));
    if(roundTop)context.quadraticCurveTo(x,y,x+r,y);else context.lineTo(x,y);
    context.closePath();
  }

  function drawExportGlow(context,x,y,radius,inner='rgba(255,255,255,.9)',outer='rgba(255,255,255,0)'){
    const g=context.createRadialGradient(x,y,0,x,y,radius);
    g.addColorStop(0,inner);g.addColorStop(1,outer);
    context.fillStyle=g;context.fillRect(x-radius,y-radius,radius*2,radius*2);
  }

  function drawExportWave(context,points,fillStyle,strokeStyle=null,lineWidth=1){
    context.save();context.beginPath();
    context.moveTo(points[0][0],points[0][1]);
    let consumed=1;
    for(let i=1;i+2<points.length;i+=3){
      context.bezierCurveTo(points[i][0],points[i][1],points[i+1][0],points[i+1][1],points[i+2][0],points[i+2][1]);
      consumed=i+3;
    }
    for(let i=consumed;i<points.length;i++)context.lineTo(points[i][0],points[i][1]);
    context.closePath();context.fillStyle=fillStyle;context.fill();
    if(strokeStyle){context.strokeStyle=strokeStyle;context.lineWidth=lineWidth;context.stroke();}
    context.restore();
  }

  function pointInExportPolygon(x,y,polygon){
    let inside=false;
    for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
      const xi=polygon[i][0],yi=polygon[i][1],xj=polygon[j][0],yj=polygon[j][1];
      const intersect=((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi+1e-9)+xi);
      if(intersect)inside=!inside;
    }
    return inside;
  }

  function drawExportGlobe(context){
    const cx=868,cy=91,r=126;
    context.save();
    // Atmospheric halo and several glass-like orbital rings.
    drawExportGlow(context,cx-4,cy+4,190,'rgba(79,190,255,.25)','rgba(2,23,57,0)');
    context.save();context.shadowColor='#61c9ff';context.shadowBlur=25;
    context.strokeStyle='rgba(138,220,255,.70)';context.lineWidth=2.2;
    context.beginPath();context.ellipse(cx,cy,r+3,r*.91,-.08,Math.PI*1.06,Math.PI*2.01);context.stroke();
    context.beginPath();context.ellipse(cx,cy,r+18,r*.73,.16,Math.PI*.04,Math.PI*.89);context.stroke();
    context.restore();

    const sphere=context.createRadialGradient(cx-36,cy-43,8,cx+9,cy+10,r+35);
    sphere.addColorStop(0,'#236ba4');sphere.addColorStop(.25,'#0d477f');sphere.addColorStop(.62,'#042b5b');sphere.addColorStop(.88,'#021b43');sphere.addColorStop(1,'#010f2d');
    context.fillStyle=sphere;context.beginPath();context.arc(cx,cy,r,0,Math.PI*2);context.fill();
    context.save();context.beginPath();context.arc(cx,cy,r-1,0,Math.PI*2);context.clip();

    // Blue atmospheric reflection and a subtle star/digital field on the sphere.
    const shine=context.createLinearGradient(cx-r,cy-r,cx+r,cy+r);
    shine.addColorStop(0,'rgba(176,232,255,.2)');shine.addColorStop(.42,'rgba(13,100,169,.04)');shine.addColorStop(1,'rgba(0,8,35,.4)');
    context.fillStyle=shine;context.fillRect(cx-r,cy-r,r*2,r*2);

    // Latitude and longitude lines, with perspective compression.
    context.strokeStyle='rgba(120,205,255,.11)';context.lineWidth=.75;
    for(const factor of [-.78,-.48,-.18,.18,.48,.78]){
      const yy=cy+factor*r;
      const rx=r*Math.sqrt(1-factor*factor);
      context.beginPath();context.ellipse(cx,yy,rx,Math.max(4,rx*.075),0,0,Math.PI*2);context.stroke();
    }
    for(const factor of [-.72,-.42,0,.42,.72]){
      context.beginPath();context.ellipse(cx,cy,r*Math.max(.16,Math.sqrt(1-factor*factor)),r,0,0,Math.PI*2);context.stroke();
    }

    // Continents are drawn as a reproducible dot matrix, not as a bitmap.
    const continents=[
      [[-.63,-.38],[-.48,-.58],[-.25,-.60],[-.12,-.48],[-.17,-.30],[-.31,-.18],[-.42,-.04],[-.55,-.10],[-.66,-.27]], // North America
      [[-.43,.04],[-.26,.02],[-.17,.17],[-.19,.38],[-.29,.65],[-.40,.52],[-.48,.27]], // South America
      [[-.12,-.45],[.02,-.59],[.25,-.56],[.37,-.44],[.57,-.40],[.69,-.22],[.58,-.08],[.42,-.12],[.30,-.02],[.15,-.12],[.02,-.06],[-.12,-.18]], // Europe/Asia
      [[.03,-.08],[.22,-.11],[.32,.03],[.25,.25],[.14,.53],[.00,.62],[-.11,.37],[-.13,.12]], // Africa
      [[.40,.35],[.57,.32],[.68,.44],[.56,.54],[.43,.49]], // SE Asia islands
      [[-.02,-.68],[.13,-.75],[.27,-.69],[.20,-.61],[.04,-.60]] // upper cap
    ];
    const dotStep=5.2;
    for(let py=-r*.82;py<=r*.78;py+=dotStep){
      for(let px=-r*.83;px<=r*.82;px+=dotStep){
        const nx=px/r,ny=py/r;
        if(nx*nx+ny*ny>.88)continue;
        if(!continents.some(poly=>pointInExportPolygon(nx,ny,poly)))continue;
        const front=Math.sqrt(Math.max(.05,1-nx*nx-ny*ny));
        const dotX=cx+px,dotY=cy+py;
        const radiusDot=1.02+front*.68;
        context.globalAlpha=.48+front*.43;
        context.fillStyle=(nx>.12&&ny<-.16)?'#e8fbff':'#c1efff';
        context.beginPath();context.arc(dotX,dotY,radiusDot,0,Math.PI*2);context.fill();
      }
    }
    context.globalAlpha=1;

    // Bright geographic hubs and fine digital speckles.
    for(let i=0;i<44;i++){
      const px=cx-100+(i*37%198),py=cy-96+(i*53%192);
      const dx=px-cx,dy=py-cy;if(dx*dx+dy*dy>r*r*.84)continue;
      context.fillStyle=`rgba(151,224,255,${.08+(i%4)*.035})`;
      context.fillRect(px,py,1.2,1.2);
    }
    context.restore();

    // Sphere rim and glass reflection.
    context.save();context.shadowColor='#72d5ff';context.shadowBlur=20;
    context.strokeStyle='rgba(180,232,255,.78)';context.lineWidth=2.2;
    context.beginPath();context.arc(cx,cy,r,0,Math.PI*2);context.stroke();context.restore();
    const rim=context.createLinearGradient(cx-r,cy-r,cx+r,cy+r);
    rim.addColorStop(0,'rgba(220,249,255,.55)');rim.addColorStop(.3,'rgba(95,192,255,.10)');rim.addColorStop(.72,'rgba(0,12,48,.0)');rim.addColorStop(1,'rgba(118,207,255,.36)');
    context.strokeStyle=rim;context.lineWidth=5;context.beginPath();context.arc(cx,cy,r-2,0,Math.PI*2);context.stroke();

    // Orbit trails, star glints and a blue-white lens flare.
    context.save();context.globalCompositeOperation='screen';
    context.shadowColor='#6fd5ff';context.shadowBlur=18;
    context.strokeStyle='rgba(126,218,255,.80)';context.lineWidth=2.5;
    context.beginPath();context.moveTo(658,196);context.bezierCurveTo(725,86,832,26,1047,12);context.stroke();
    context.strokeStyle='rgba(202,244,255,.82)';context.lineWidth=1.25;
    context.beginPath();context.moveTo(704,216);context.bezierCurveTo(780,139,900,115,1064,145);context.stroke();
    context.beginPath();context.ellipse(cx+8,cy+13,190,72,-.20,Math.PI*.96,Math.PI*1.94);context.stroke();
    drawExportGlow(context,1000,56,54,'rgba(170,235,255,.24)','rgba(120,200,255,0)');
    drawExportGlow(context,655,183,34,'rgba(162,228,255,.50)','rgba(120,200,255,0)');
    context.restore();
    context.restore();
  }

  function drawExportLogo(context){
    context.save();
    // Kossuth Radio ring-and-red-bar emblem in clean vector strokes.
    context.shadowColor='rgba(0,0,0,.35)';context.shadowBlur=8;
    context.strokeStyle='#f6f8ff';context.lineWidth=7.5;
    context.beginPath();context.arc(134,91,44,0,Math.PI*2);context.stroke();
    context.shadowBlur=0;
    const red=context.createLinearGradient(70,0,201,0);red.addColorStop(0,'#e31b2a');red.addColorStop(.5,'#ff3140');red.addColorStop(1,'#d70e20');
    context.fillStyle=red;context.fillRect(69,87,130,8);
    context.fillStyle='#f8fbff';context.textAlign='left';context.textBaseline='alphabetic';
    context.font='800 24px Arial';context.fillText('KOSSUTH',222,84);
    context.font='800 20px Arial';context.fillText('RÁDIÓ',222,111);
    context.strokeStyle='rgba(239,247,255,.78)';context.lineWidth=1.7;
    context.beginPath();context.moveTo(376,48);context.lineTo(376,140);context.stroke();
    context.strokeStyle='rgba(5,14,34,.48)';context.lineWidth=1;
    context.beginPath();context.moveTo(378,48);context.lineTo(378,140);context.stroke();
    const badge=context.createLinearGradient(0,60,0,122);
    badge.addColorStop(0,'#f4d9a6');badge.addColorStop(.48,'#e8c38a');badge.addColorStop(1,'#c9975a');
    context.shadowColor='rgba(0,0,0,.42)';context.shadowBlur=10;context.shadowOffsetY=3;
    context.fillStyle=badge;exportRoundRectPath(context,405,66,220,46,12,true,true);context.fill();
    context.shadowBlur=0;context.shadowOffsetY=0;
    context.strokeStyle='rgba(255,247,225,.88)';context.lineWidth=1.4;exportRoundRectPath(context,406,67,218,44,11,true,true);context.stroke();
    context.fillStyle='#111b2b';context.textAlign='center';context.textBaseline='middle';context.font='800 18px Arial';context.fillText('ÚJRA MINDENKIÉ!',515,90);
    context.restore();
  }

  function drawExportMetalHeaderWaves(context){
    context.save();
    // Dark-blue lower edge of the masthead.
    const dark=context.createLinearGradient(0,167,0,258);
    dark.addColorStop(0,'#061b3b');dark.addColorStop(.45,'#0b3263');dark.addColorStop(.72,'#597fa8');dark.addColorStop(1,'rgba(213,231,248,.94)');
    drawExportWave(context,[[0,171],[150,209],[290,196],[452,181],[622,161],[815,212],[1055,174],[1055,254],[830,260],[620,223],[420,226],[215,253],[0,218]],dark);
    // Metallic silver wave in the divider.
    const silver=context.createLinearGradient(0,175,0,249);
    silver.addColorStop(0,'rgba(255,255,255,.95)');silver.addColorStop(.25,'rgba(157,183,209,.97)');silver.addColorStop(.53,'rgba(246,251,255,.98)');silver.addColorStop(.75,'rgba(82,119,158,.90)');silver.addColorStop(1,'rgba(12,42,83,.15)');
    drawExportWave(context,[[0,173],[170,220],[310,203],[470,185],[640,174],[835,228],[1055,186],[1055,211],[842,250],[640,207],[455,210],[260,242],[0,199]],silver);
    context.strokeStyle='rgba(255,255,255,.98)';context.lineWidth=3.4;context.shadowColor='#c6ecff';context.shadowBlur=8;
    context.beginPath();context.moveTo(0,178);context.bezierCurveTo(178,224,307,208,469,190);context.bezierCurveTo(654,169,833,231,1055,189);context.stroke();
    context.shadowBlur=0;context.strokeStyle='rgba(8,31,66,.62)';context.lineWidth=2;
    context.beginPath();context.moveTo(0,202);context.bezierCurveTo(180,246,310,223,468,207);context.bezierCurveTo(660,185,845,254,1055,211);context.stroke();
    context.restore();
  }

  function drawExportBodyArt(context){
    const w=EXPORT_ART_WIDTH,h=EXPORT_ART_HEIGHT;
    const bg=context.createLinearGradient(0,205,0,h);
    bg.addColorStop(0,'#dceaf9');bg.addColorStop(.15,'#f7faff');bg.addColorStop(.42,'#eaf2fb');bg.addColorStop(.68,'#f7faff');bg.addColorStop(.88,'#d6e6f5');bg.addColorStop(1,'#b6d0e9');
    context.fillStyle=bg;context.fillRect(0,205,w,h-205);

    // Soft luminous center and cooler edge shading, as in a glossy glass panel.
    drawExportGlow(context,480,720,740,'rgba(255,255,255,.88)','rgba(255,255,255,0)');
    drawExportGlow(context,1030,780,520,'rgba(80,145,202,.20)','rgba(80,145,202,0)');
    drawExportGlow(context,10,900,470,'rgba(255,255,255,.34)','rgba(255,255,255,0)');
    drawExportGlow(context,520,1310,420,'rgba(255,255,255,.40)','rgba(255,255,255,0)');
    const edgeShade=context.createLinearGradient(0,0,w,0);
    edgeShade.addColorStop(0,'rgba(42,111,174,.20)');edgeShade.addColorStop(.16,'rgba(110,165,211,.12)');edgeShade.addColorStop(.34,'rgba(255,255,255,0)');edgeShade.addColorStop(.68,'rgba(255,255,255,0)');edgeShade.addColorStop(.86,'rgba(101,161,210,.12)');edgeShade.addColorStop(1,'rgba(35,99,160,.22)');
    context.fillStyle=edgeShade;context.fillRect(0,220,w,h-220);

    // Stronger blue translucent folds at the sides, kept behind the white center.
    let edge=context.createLinearGradient(0,360,360,820);
    edge.addColorStop(0,'rgba(25,91,153,.34)');edge.addColorStop(.38,'rgba(116,170,213,.25)');edge.addColorStop(.72,'rgba(255,255,255,.48)');edge.addColorStop(1,'rgba(255,255,255,0)');
    drawExportWave(context,[[-110,500],[15,445],[155,392],[275,340],[390,300],[420,410],[310,520],[180,650],[45,780],[-25,820],[-90,720],[-110,500]],edge,'rgba(255,255,255,.30)',1.2);
    edge=context.createLinearGradient(720,310,1100,760);
    edge.addColorStop(0,'rgba(255,255,255,.0)');edge.addColorStop(.34,'rgba(166,204,232,.30)');edge.addColorStop(.66,'rgba(74,137,190,.28)');edge.addColorStop(1,'rgba(24,82,144,.16)');
    drawExportWave(context,[[790,260],[900,315],[1005,395],[1090,520],[1070,660],[1005,730],[955,615],[900,500],[850,380],[805,315],[780,280],[785,265],[790,260]],edge,'rgba(255,255,255,.34)',1.1);

    // Left upper silver-blue sweep, built from smooth bezier ribbons.
    let g=context.createLinearGradient(0,270,430,730);
    g.addColorStop(0,'rgba(53,120,181,.43)');g.addColorStop(.22,'rgba(214,232,249,.75)');g.addColorStop(.48,'rgba(255,255,255,.88)');g.addColorStop(.72,'rgba(115,166,210,.30)');g.addColorStop(1,'rgba(255,255,255,0)');
    drawExportWave(context,[[-100,615],[15,535],[100,390],[255,302],[365,246],[470,234],[535,252],[465,380],[345,486],[220,602],[100,716],[-5,760],[-80,720]],g,'rgba(255,255,255,.42)',1.5);

    // A translucent ribbon on the right edge, sloping down toward the center.
    g=context.createLinearGradient(720,250,1080,720);
    g.addColorStop(0,'rgba(255,255,255,.80)');g.addColorStop(.3,'rgba(164,202,232,.50)');g.addColorStop(.62,'rgba(255,255,255,.72)');g.addColorStop(1,'rgba(50,119,182,.12)');
    drawExportWave(context,[[760,238],[865,275],[1000,345],[1090,468],[1080,590],[1020,682],[955,594],[880,480],[820,366],[735,300],[690,260],[720,245],[760,238]],g,'rgba(255,255,255,.55)',1.3);

    // Mid-page folded wave flowing in from the left. It stays low contrast under cards.
    g=context.createLinearGradient(0,560,600,990);
    g.addColorStop(0,'rgba(74,135,190,.25)');g.addColorStop(.25,'rgba(255,255,255,.74)');g.addColorStop(.52,'rgba(189,216,239,.42)');g.addColorStop(.78,'rgba(255,255,255,.58)');g.addColorStop(1,'rgba(255,255,255,0)');
    drawExportWave(context,[[-100,935],[-15,840],[95,690],[260,610],[420,570],[565,600],[650,680],[550,778],[415,850],[255,936],[115,1030],[5,1060],[-75,1022]],g,'rgba(255,255,255,.34)',1.2);

    // Lower glass arc: broad curved layers rather than angular diagonal polygons.
    g=context.createLinearGradient(160,890,1000,1360);
    g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(.22,'rgba(255,255,255,.78)');g.addColorStop(.48,'rgba(166,204,234,.32)');g.addColorStop(.72,'rgba(255,255,255,.68)');g.addColorStop(1,'rgba(68,139,195,.22)');
    drawExportWave(context,[[-90,1215],[55,1100],[210,1000],[390,948],[585,950],[760,1010],[930,1092],[820,1190],[650,1260],[440,1315],[240,1352],[55,1328],[-60,1280]],g,'rgba(255,255,255,.45)',1.5);

    g=context.createLinearGradient(440,1000,1100,1390);
    g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(.35,'rgba(255,255,255,.68)');g.addColorStop(.62,'rgba(106,166,213,.24)');g.addColorStop(1,'rgba(255,255,255,.08)');
    drawExportWave(context,[[370,1342],[520,1230],[675,1120],[840,1095],[1005,1140],[1080,1200],[1070,1280],[960,1335],[810,1380],[650,1400],[505,1390],[420,1370],[370,1342]],g,'rgba(255,255,255,.30)',1.2);

    // Fine pearlescent contour strokes along the larger ribbons.
    context.save();context.globalAlpha=.36;context.lineWidth=2.1;context.shadowColor='rgba(255,255,255,.9)';context.shadowBlur=7;
    context.strokeStyle='rgba(255,255,255,.85)';
    context.beginPath();context.moveTo(-20,615);context.bezierCurveTo(135,510,180,365,365,285);context.bezierCurveTo(430,257,480,252,540,258);context.stroke();
    context.beginPath();context.moveTo(-25,945);context.bezierCurveTo(135,815,205,675,395,625);context.bezierCurveTo(500,595,580,616,650,680);context.stroke();
    context.beginPath();context.moveTo(-30,1215);context.bezierCurveTo(170,1050,330,985,520,986);context.bezierCurveTo(710,987,850,1084,1000,1150);context.stroke();
    context.restore();
  }

  function drawExportFooter(context){
    const w=EXPORT_ART_WIDTH,h=EXPORT_ART_HEIGHT;
    context.save();
    const dark=context.createLinearGradient(0,1350,0,h);
    dark.addColorStop(0,'#092b58');dark.addColorStop(.42,'#031b3c');dark.addColorStop(1,'#010c24');
    drawExportWave(context,[[-20,1370],[170,1398],[315,1420],[500,1392],[700,1350],[885,1358],[1070,1394],[1070,h],[-20,h]],dark);
    const silver=context.createLinearGradient(0,1350,0,1450);
    silver.addColorStop(0,'rgba(255,255,255,.95)');silver.addColorStop(.25,'rgba(122,172,211,.85)');silver.addColorStop(.53,'rgba(255,255,255,.93)');silver.addColorStop(1,'rgba(18,67,116,.1)');
    drawExportWave(context,[[-20,1384],[170,1412],[325,1430],[510,1404],[710,1363],[890,1370],[1070,1405],[1070,1430],[890,1392],[700,1390],[500,1448],[300,1452],[120,1418],[-20,1410]],silver);
    context.strokeStyle='rgba(235,249,255,.97)';context.lineWidth=2.5;context.shadowColor='#78cbff';context.shadowBlur=12;
    context.beginPath();context.moveTo(-10,1383);context.bezierCurveTo(190,1426,320,1431,510,1409);context.bezierCurveTo(720,1360,885,1372,1065,1409);context.stroke();
    context.shadowBlur=0;context.strokeStyle='rgba(2,21,49,.95)';context.lineWidth=2;
    context.beginPath();context.moveTo(-10,1420);context.bezierCurveTo(170,1460,330,1467,515,1442);context.bezierCurveTo(730,1401,895,1401,1065,1438);context.stroke();
    drawExportGlow(context,875,1394,85,'rgba(78,190,255,.24)','rgba(78,190,255,0)');
    context.restore();
  }

  function drawExportLetterSpaced(context,text,centerX,y,spacing){
    const chars=Array.from(String(text||''));
    const widths=chars.map(char=>context.measureText(char).width);
    const total=widths.reduce((s,v)=>s+v,0)+Math.max(0,chars.length-1)*spacing;
    let x=centerX-total/2;
    for(let i=0;i<chars.length;i++){context.fillText(chars[i],x,y);x+=widths[i]+spacing;}
  }

  function drawExportPageBackground(context,reportDate,mode){
    const w=EXPORT_ART_WIDTH,h=EXPORT_ART_HEIGHT;
    // Full-page vector composition: all art is painted by Canvas, never by
    // placing the supplied JPG template as a background image.
    context.fillStyle='#eaf3fc';context.fillRect(0,0,w,h);
    drawExportBodyArt(context);

    const header=context.createLinearGradient(0,0,w,0);
    header.addColorStop(0,'#03122f');header.addColorStop(.36,'#061c40');header.addColorStop(.72,'#061e45');header.addColorStop(1,'#020e28');
    context.fillStyle=header;context.fillRect(0,0,w,238);
    // High-gloss dark header beams and blue reflections.
    context.save();context.globalAlpha=.48;
    let beam=context.createLinearGradient(0,0,600,210);beam.addColorStop(0,'rgba(0,92,174,.0)');beam.addColorStop(.46,'rgba(0,106,195,.42)');beam.addColorStop(1,'rgba(0,40,100,0)');
    drawExportWave(context,[[-40,0],[90,20],[210,18],[370,-25],[560,-55],[440,90],[260,160],[60,198]],beam);
    beam=context.createLinearGradient(650,0,1040,220);beam.addColorStop(0,'rgba(37,138,220,0)');beam.addColorStop(.5,'rgba(51,152,232,.30)');beam.addColorStop(1,'rgba(4,39,92,0)');
    drawExportWave(context,[[575,-20],[770,6],[920,42],[1080,5],[1080,188],[925,168],[780,126],[650,110]],beam);
    context.restore();

    // Subtle star points across the night-sky header.
    for(let i=0;i<74;i++){
      const x=(i*137+23)%1055,y=(i*71+17)%176;
      if(x>690&&x<1045&&y>0&&y<180)continue;
      const alpha=.12+(i%5)*.035;
      context.fillStyle=`rgba(169,222,255,${alpha})`;context.beginPath();context.arc(x,y,.45+(i%3)*.28,0,Math.PI*2);context.fill();
    }
    drawExportGlobe(context);
    drawExportLogo(context);
    drawExportMetalHeaderWaves(context);

    // Title, date and the MTI source sit on the pale central glass panel.
    context.fillStyle='#071b40';context.textAlign='center';context.textBaseline='alphabetic';
    context.shadowColor='rgba(255,255,255,.35)';context.shadowBlur=2;
    context.font='800 43px Arial';context.fillText('Eseménynapló',w/2,268);
    context.shadowBlur=0;
    context.strokeStyle='#164d80';context.lineWidth=2.2;
    context.beginPath();context.moveTo(66,294);context.lineTo(365,294);context.moveTo(690,294);context.lineTo(989,294);context.stroke();
    context.font='25px Arial';context.textAlign='center';context.textBaseline='alphabetic';
    drawExportLetterSpaced(context,String(reportDate||''),w/2,312,3.5);
    if(mode==='mti'){
      context.font='italic 20px Arial';context.fillText('Forrás: mti.hu',w/2,343);
    }
    drawExportFooter(context);
  }

  function drawCanvasExportField(context,value,x,y,width,height){
    const text=String(value||'').trim();if(!text)return;
    let chosenSize=19,lines=[text];
    for(let size=19;size>=13;size--){
      const candidate=wrapCanvasExportText(context,text,width,`${size}px Arial`);
      if(candidate.length<=2&&candidate.length*size*1.08<=height-5){chosenSize=size;lines=candidate;break;}
      chosenSize=size;lines=candidate;
    }
    context.save();context.font=`${chosenSize}px Arial`;context.fillStyle='#0b1d3a';context.textAlign='center';context.textBaseline='middle';
    const lineHeight=chosenSize*1.08,startY=y+height/2-((Math.min(lines.length,2)-1)*lineHeight)/2;
    lines.slice(0,2).forEach((line,index)=>context.fillText(line,x+width/2,startY+index*lineHeight,width));
    context.restore();
  }

  function drawCanvasExportCard(context,card,y,descriptionHeight,descriptionLines,options={}){
    const firstPage=options.firstPage!==false,lastPage=options.lastPage!==false;
    const x=EXPORT_CARD_X,w=EXPORT_CARD_WIDTH,labelW=EXPORT_LABEL_WIDTH;
    const rowHeight=EXPORT_FIELD_ROW_HEIGHT;
    const headerHeight=firstPage?EXPORT_FIELD_ROWS_HEIGHT:0;
    const height=headerHeight+descriptionHeight;
    const roundTop=firstPage||options.roundTop===true;
    const roundBottom=lastPage;
    const radius=20;
    context.save();
    const panel=context.createLinearGradient(x,y,x+w,y+height);
    panel.addColorStop(0,'rgba(255,255,255,.93)');panel.addColorStop(1,'rgba(238,246,254,.82)');
    context.fillStyle=panel;exportRoundRectPath(context,x,y,w,height,radius,roundTop,roundBottom);context.fill();

    const labelGradient=context.createLinearGradient(x,y,x+labelW,y+height);
    labelGradient.addColorStop(0,'#0a4e89');labelGradient.addColorStop(.45,'#052d5d');labelGradient.addColorStop(1,'#031d42');
    context.fillStyle=labelGradient;
    exportLeftPanelPath(context,x,y,labelW,height,radius,roundTop,roundBottom);context.fill();
    // Subtle diagonal glass facets on the navy label column, matching the template.
    context.save();
    exportLeftPanelPath(context,x,y,labelW,height,radius,roundTop,roundBottom);context.clip();
    const facet=context.createLinearGradient(x+labelW*.35,y+height*.55,x+labelW,y+height);
    facet.addColorStop(0,'rgba(15,111,190,0)');facet.addColorStop(.55,'rgba(26,132,211,.26)');facet.addColorStop(1,'rgba(2,24,61,.08)');
    context.fillStyle=facet;context.beginPath();context.moveTo(x+labelW*.43,y+height);context.lineTo(x+labelW,y+height*.46);context.lineTo(x+labelW,y+height);context.closePath();context.fill();
    context.fillStyle='rgba(80,164,224,.10)';context.beginPath();context.moveTo(x+labelW*.70,y+height);context.lineTo(x+labelW,y+height*.70);context.lineTo(x+labelW,y+height);context.closePath();context.fill();
    context.restore();

    context.strokeStyle='rgba(8,43,84,.88)';context.lineWidth=2;
    exportRoundRectPath(context,x,y,w,height,radius,roundTop,roundBottom);context.stroke();
    context.strokeStyle='rgba(20,64,108,.55)';context.lineWidth=1.4;
    context.beginPath();context.moveTo(x+labelW,y+(roundTop?0:1));context.lineTo(x+labelW,y+height-(roundBottom?0:1));context.stroke();

    const labels=['Dátum + idő','Hely',card.categoryLabel||'Kategória','Kontakt'];
    const values=[card.time,card.place,card.categoryValue,card.contact];
    if(firstPage){
      for(let i=0;i<4;i++){
        const rowY=y+i*rowHeight;
        if(i>0){context.strokeStyle='rgba(20,64,108,.63)';context.lineWidth=1.1;context.beginPath();context.moveTo(x,rowY);context.lineTo(x+w,rowY);context.stroke();}
        context.fillStyle='#f3f8ff';context.textAlign='left';context.textBaseline='middle';context.font='20px Arial';
        context.fillText(labels[i],x+26,rowY+rowHeight/2);
        drawCanvasExportField(context,values[i],x+labelW+14,rowY+2,w-labelW-28,rowHeight-4);
      }
      context.strokeStyle='rgba(20,64,108,.63)';context.lineWidth=1.1;
      context.beginPath();context.moveTo(x,y+headerHeight);context.lineTo(x+w,y+headerHeight);context.stroke();
    }

    const descriptionTop=y+headerHeight;
    context.fillStyle='#f3f8ff';context.textAlign='left';context.textBaseline='middle';context.font='20px Arial';
    context.fillText('Leírás',x+26,descriptionTop+descriptionHeight/2);
    context.fillStyle='#0b1d3a';context.textAlign='left';context.textBaseline='top';context.font=EXPORT_DESCRIPTION_FONT;
    const maxWidth=w-labelW-42;
    const lineCapacity=Math.max(0,Math.floor((descriptionHeight-EXPORT_DESCRIPTION_PAD*2)/EXPORT_DESCRIPTION_LINE_HEIGHT));
    descriptionLines.slice(0,lineCapacity).forEach((line,index)=>{
      if(line)context.fillText(line,x+labelW+21,descriptionTop+EXPORT_DESCRIPTION_PAD+index*EXPORT_DESCRIPTION_LINE_HEIGHT,maxWidth);
    });
    context.restore();
  }

  async function canvasPageToJpeg(canvas,reportDate,mode){
    const blob=await new Promise((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('Az export oldalképe nem hozható létre.')),'image/jpeg',0.97));
    return {bytes:new Uint8Array(await blob.arrayBuffer()),alt:`Eseménynapló ${reportDate||''}${mode==='mti'?' – Forrás: mti.hu':''}`};
  }

  async function renderAeroExportPages(records,reportDate,mode='event'){
    const measureCanvas=document.createElement('canvas'),measureContext=measureCanvas.getContext('2d');
    const cards=prepareCanvasExportCards(records,mode,measureContext);
    if(!cards.length)cards.push({...exportCardData({},mode),descriptionLines:['']});
    const pages=[];
    let currentPage=null;
    const newPage=()=>{
      const canvas=document.createElement('canvas');canvas.width=EXPORT_ART_WIDTH;canvas.height=EXPORT_ART_HEIGHT;
      const context=canvas.getContext('2d',{alpha:false});
      drawExportPageBackground(context,reportDate,mode);
      currentPage={canvas,context,y:EXPORT_PAGE_BODY_TOP,hasCards:false};
    };
    const finishPage=async()=>{if(currentPage){pages.push(await canvasPageToJpeg(currentPage.canvas,reportDate,mode));currentPage=null;}};
    const startAnotherPage=async()=>{await finishPage();newPage();};
    newPage();

    for(const card of cards){
      const lines=card.descriptionLines?.length?card.descriptionLines:[''];
      const naturalDescriptionHeight=Math.max(EXPORT_DESCRIPTION_MIN_HEIGHT,EXPORT_DESCRIPTION_PAD*2+lines.length*EXPORT_DESCRIPTION_LINE_HEIGHT);
      const naturalCardHeight=EXPORT_FIELD_ROWS_HEIGHT+naturalDescriptionHeight;
      let remaining=EXPORT_PAGE_BODY_BOTTOM-currentPage.y;
      if(naturalCardHeight>remaining&&currentPage.hasCards){await startAnotherPage();remaining=EXPORT_PAGE_BODY_BOTTOM-currentPage.y;}

      if(naturalCardHeight<=remaining){
        drawCanvasExportCard(currentPage.context,card,currentPage.y,naturalDescriptionHeight,lines,{firstPage:true,lastPage:true});
        currentPage.y+=naturalCardHeight+42;currentPage.hasCards=true;
        continue;
      }

      // One event stays one logical card. Only its description cell flows across
      // physical pages; metadata is drawn once and no synthetic continuation item exists.
      const firstDescriptionSpace=remaining-EXPORT_FIELD_ROWS_HEIGHT;
      let firstLineCapacity=Math.floor((firstDescriptionSpace-EXPORT_DESCRIPTION_PAD*2)/EXPORT_DESCRIPTION_LINE_HEIGHT);
      if(firstLineCapacity<1){await startAnotherPage();remaining=EXPORT_PAGE_BODY_BOTTOM-currentPage.y;firstLineCapacity=Math.floor((remaining-EXPORT_FIELD_ROWS_HEIGHT-EXPORT_DESCRIPTION_PAD*2)/EXPORT_DESCRIPTION_LINE_HEIGHT);}
      if(firstLineCapacity<1)throw new Error('Az exportoldal nem tartalmaz elegendő helyet egy esemény fejlécének.');
      const firstCount=Math.min(lines.length,firstLineCapacity);
      const firstDescHeight=remaining-EXPORT_FIELD_ROWS_HEIGHT;
      drawCanvasExportCard(currentPage.context,card,currentPage.y,firstDescHeight,lines.slice(0,firstCount),{firstPage:true,lastPage:false});
      currentPage.hasCards=true;
      let lineIndex=firstCount;
      currentPage.y=EXPORT_PAGE_BODY_BOTTOM;

      while(lineIndex<lines.length){
        await startAnotherPage();
        const pageSpace=EXPORT_PAGE_BODY_BOTTOM-EXPORT_PAGE_BODY_TOP;
        const capacity=Math.max(1,Math.floor((pageSpace-EXPORT_DESCRIPTION_PAD*2)/EXPORT_DESCRIPTION_LINE_HEIGHT));
        const count=Math.min(lines.length-lineIndex,capacity);
        const isLast=lineIndex+count>=lines.length;
        const descriptionHeight=isLast
          ?Math.max(EXPORT_DESCRIPTION_MIN_HEIGHT,EXPORT_DESCRIPTION_PAD*2+count*EXPORT_DESCRIPTION_LINE_HEIGHT)
          :pageSpace;
        drawCanvasExportCard(currentPage.context,card,EXPORT_PAGE_BODY_TOP,descriptionHeight,lines.slice(lineIndex,lineIndex+count),{firstPage:false,lastPage:isLast});
        currentPage.hasCards=true;
        currentPage.y=EXPORT_PAGE_BODY_TOP+descriptionHeight+42;
        lineIndex+=count;
      }
    }
    await finishPage();
    return pages;
  }

  function makeImagePdfFromExportPages(pages,reportDate){
    const objects={items:[null],reserve(){this.items.push(null);return this.items.length-1;},set(id,value){this.items[id]=value;}};
    const catalogId=objects.reserve(),pagesId=objects.reserve(),infoId=objects.reserve();
    const pageW=595.28,pageH=841.89,pageIds=[];
    pages.forEach((page,index)=>{
      const imageId=objects.reserve();
      objects.set(imageId,pdfStreamObject('/Type /XObject /Subtype /Image /Width '+EXPORT_ART_WIDTH+' /Height '+EXPORT_ART_HEIGHT+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',page.bytes));
      const contentId=objects.reserve(),pageId=objects.reserve();pageIds.push(pageId);
      const content=pdfAscii('q\n'+pageW+' 0 0 '+pageH+' 0 0 cm\n/Im1 Do\nQ\n');
      objects.set(contentId,pdfStreamObject('',content));
      objects.set(pageId,pdfAscii('<< /Type /Page /Parent '+pagesId+' 0 R /MediaBox [0 0 '+pageW+' '+pageH+'] /Resources << /ProcSet [/PDF /ImageC] /XObject << /Im1 '+imageId+' 0 R >> >> /Contents '+contentId+' 0 R >>'));
    });
    objects.set(pagesId,pdfAscii('<< /Type /Pages /Kids ['+pageIds.map(id=>id+' 0 R').join(' ')+'] /Count '+pageIds.length+' >>'));
    objects.set(catalogId,pdfAscii('<< /Type /Catalog /Pages '+pagesId+' 0 R /Lang (hu-HU) >>'));
    objects.set(infoId,pdfAscii('<< /Title (ESEMENYNAPLO '+String(reportDate||'')+') /Author (WEBOS) /Creator (WEBOS Export) /Producer (WEBOS Export Engine) >>'));
    const parts=[pdfAscii('%PDF-1.7\n%\xE2\xE3\xCF\xD3\n')],offsets=[0];let position=parts[0].length;
    for(let id=1;id<objects.items.length;id++){
      const body=objects.items[id];if(!body)throw new Error('PDF objektum hiányzik: '+id);
      const prefix=pdfAscii(id+' 0 obj\n'),suffix=pdfAscii('\nendobj\n');offsets[id]=position;
      parts.push(prefix,body,suffix);position+=prefix.length+body.length+suffix.length;
    }
    const xrefPosition=position;let xref='xref\n0 '+objects.items.length+'\n0000000000 65535 f \n';
    for(let id=1;id<objects.items.length;id++)xref+=String(offsets[id]).padStart(10,'0')+' 00000 n \n';
    parts.push(pdfAscii(xref+'trailer\n<< /Size '+objects.items.length+' /Root '+catalogId+' 0 R /Info '+infoId+' 0 R >>\nstartxref\n'+xrefPosition+'\n%%EOF'));
    return concatPdfBytes(parts);
  }
  function exportReportModel(records,mode='event'){
    const isMti=mode==='mti';
    const columnNames=isMti?['Dátum + idő','Hely','Kategória','Esemény','Kontakt']:['Dátum + idő','Hely','Esemény','Esemény leírása','Kontakt'];
    const rows=(Array.isArray(records)?records:[]).map(record=>{
      if(isMti){
        const eventText=[record.nature,record.description].map(value=>String(value||'').trim()).filter(Boolean).join('\n\n');
        return [exportDateTime(record),record.place,record.category,eventText,record.contact].map(value=>String(value??''));
      }
      return [exportDateTime(record),record.place,record.nature,record.description,record.contact].map(value=>String(value??''));
    });
    const ratios=isMti?[1650,1950,1650,8300,2208]:[1650,1850,2650,7600,2008];
    return {columnNames,rows,ratios};
  }
  function wrapReportPdfText(context,value,maxWidth,font){
    context.font=font;
    const lines=[];
    const paragraphs=String(value??'').replace(/\r\n?/g,'\n').replace(/\t/g,'    ').split('\n');
    for(const paragraph of paragraphs){
      if(!paragraph.trim()){lines.push('');continue;}
      let line='';
      for(const original of paragraph.trim().split(/\s+/)){
        let word=original;
        if(context.measureText(word).width>maxWidth){
          while(word){
            let cut=1;
            while(cut<word.length&&context.measureText(word.slice(0,cut+1)).width<=maxWidth)cut++;
            const piece=word.slice(0,cut);word=word.slice(cut);
            if(line){lines.push(line);line='';}
            if(word)lines.push(piece);else line=piece;
          }
          continue;
        }
        const candidate=line?line+' '+word:word;
        if(context.measureText(candidate).width<=maxWidth)line=candidate;
        else{if(line)lines.push(line);line=word;}
      }
      if(line)lines.push(line);
    }
    return lines.length?lines:['—'];
  }
  function drawReportPdfCell(context,x,y,width,height,fill,borderColor){
    context.fillStyle=fill;context.fillRect(x,y,width,height);
    context.strokeStyle=borderColor;context.lineWidth=1;context.strokeRect(x+.5,y+.5,width-1,height-1);
  }
  async function renderReportPdfPages(records,reportDate,mode='event',orientation=exportPageOrientation){
    const model=exportReportModel(records,mode);
    const landscape=orientation!=='portrait';
    const pageWidth=landscape?1754:1240,pageHeight=landscape?1240:1754;
    const marginX=landscape?60:56;
    const contentWidth=pageWidth-marginX*2;
    const bottomLimit=pageHeight-88;
    const topTable=174;
    const headerHeight=50;
    const bodyFont='17px Arial',bodyBoldFont='bold 17px Arial',headerFont='bold 16px Arial';
    const lineHeight=22,padX=11,padY=10;
    const borderColor='#D5E0EA',headerFill='#173451',alternateFill='#F1F6FA';
    const columns=model.ratios.map(ratio=>contentWidth*ratio/model.ratios.reduce((a,b)=>a+b,0));
    columns[columns.length-1]=contentWidth-columns.slice(0,-1).reduce((a,b)=>a+b,0);
    const pages=[];
    let current=null,rowOnPage=0;
    const drawHeading=context=>{
      context.fillStyle='#FFFFFF';context.fillRect(0,0,pageWidth,pageHeight);
      context.textAlign='center';context.textBaseline='alphabetic';
      context.fillStyle='#173451';context.font='bold 38px Arial';context.fillText('Eseménynapló',pageWidth/2,70);
      const subtitle=[String(reportDate||''),mode==='mti'?'Forrás: mti.hu':''].filter(Boolean).join('   ·   ');
      context.fillStyle='#58718A';context.font='20px Arial';context.fillText(subtitle,pageWidth/2,108);
      context.strokeStyle='#36A6C6';context.lineWidth=3;context.beginPath();context.moveTo(marginX,143);context.lineTo(pageWidth-marginX,143);context.stroke();
    };
    const drawHeader=()=>{
      const context=current.context;let x=marginX;
      model.columnNames.forEach((name,index)=>{
        const width=columns[index];drawReportPdfCell(context,x,current.y,width,headerHeight,headerFill,borderColor);
        context.fillStyle='#FFFFFF';context.font=headerFont;context.textAlign='center';context.textBaseline='middle';
        const lines=wrapReportPdfText(context,name,width-16,headerFont);
        const lineY=current.y+headerHeight/2-(lines.length-1)*18/2;
        lines.forEach((line,lineIndex)=>context.fillText(line,x+width/2,lineY+lineIndex*18,width-14));
        x+=width;
      });
      current.y+=headerHeight;
    };
    const newPage=()=>{
      const canvas=document.createElement('canvas');canvas.width=pageWidth;canvas.height=pageHeight;
      const context=canvas.getContext('2d',{alpha:false});
      if(!context)throw new Error('A PDF-oldal vászna nem hozható létre.');
      drawHeading(context);current={canvas,context,y:topTable};rowOnPage=0;drawHeader();
    };
    const drawRowFragment=(linesByColumn,lineStart,lineCount,recordIndex)=>{
      const visibleMax=Math.max(1,...linesByColumn.map(lines=>Math.min(lineCount,Math.max(0,lines.length-lineStart))));
      const height=Math.max(42,visibleMax*lineHeight+padY*2);
      const context=current.context;let x=marginX;
      for(let column=0;column<columns.length;column++){
        const width=columns[column];
        drawReportPdfCell(context,x,current.y,width,height,recordIndex%2===1?alternateFill:'#FFFFFF',borderColor);
        const lines=linesByColumn[column].slice(lineStart,lineStart+lineCount);
        context.font=column===0?bodyBoldFont:bodyFont;context.fillStyle=column===0?'#173451':'#26384C';
        context.textAlign='left';context.textBaseline='top';
        lines.forEach((line,index)=>{
          if(line)context.fillText(line,x+padX,current.y+padY+index*lineHeight,width-padX*2);
        });
        x+=width;
      }
      current.y+=height;rowOnPage++;
    };
    const finishPage=async()=>{
      if(!current)return;
      const context=current.context;
      context.fillStyle='#74869A';context.font='16px Arial';context.textAlign='center';context.textBaseline='alphabetic';
      context.fillText((pages.length+1)+'. oldal',pageWidth/2,pageHeight-31);
      const blob=await new Promise((resolve,reject)=>current.canvas.toBlob(value=>value?resolve(value):reject(new Error('A PDF-oldalkép nem hozható létre.')),'image/jpeg',0.96));
      pages.push({bytes:new Uint8Array(await blob.arrayBuffer()),width:pageWidth,height:pageHeight});
      current=null;
    };
    newPage();
    if(!model.rows.length){
      const context=current.context;context.fillStyle='#697C90';context.font='20px Arial';context.textAlign='center';context.textBaseline='top';
      context.fillText('Nincs exportálható esemény a kiválasztott listában.',pageWidth/2,current.y+22,contentWidth-40);
    }else{
      for(let recordIndex=0;recordIndex<model.rows.length;recordIndex++){
        const values=model.rows[recordIndex];
        const linesByColumn=values.map((value,index)=>wrapReportPdfText(current.context,value||'—',columns[index]-padX*2,index===0?bodyBoldFont:bodyFont));
        const maxLines=Math.max(1,...linesByColumn.map(lines=>lines.length));
        const naturalHeight=Math.max(42,maxLines*lineHeight+padY*2);
        const remaining=bottomLimit-current.y;
        if(naturalHeight<=bottomLimit-(topTable+headerHeight)&&naturalHeight>remaining&&rowOnPage>0){await finishPage();newPage();}
        const available=bottomLimit-current.y;
        if(naturalHeight<=available){drawRowFragment(linesByColumn,0,maxLines,recordIndex);continue;}
        // Very tall cells are split between pages without dropping text; the table header repeats.
        let lineStart=0;
        while(lineStart<maxLines){
          let room=bottomLimit-current.y;
          if(room<lineHeight+padY*2){await finishPage();newPage();room=bottomLimit-current.y;}
          const capacity=Math.max(1,Math.floor((room-padY*2)/lineHeight));
          const chunk=Math.min(capacity,maxLines-lineStart);
          drawRowFragment(linesByColumn,lineStart,chunk,recordIndex);
          lineStart+=chunk;
          if(lineStart<maxLines){await finishPage();newPage();}
        }
      }
    }
    await finishPage();
    return pages;
  }
  function makeReportPdfFromPages(pages,reportDate,orientation=exportPageOrientation){
    const objects={items:[null],reserve(){this.items.push(null);return this.items.length-1;},set(id,value){this.items[id]=value;}};
    const catalogId=objects.reserve(),pagesId=objects.reserve(),infoId=objects.reserve(),pageIds=[];
    const pageW=orientation==='portrait'?595.28:841.89,pageH=orientation==='portrait'?841.89:595.28;
    pages.forEach(page=>{
      const imageId=objects.reserve();
      objects.set(imageId,pdfStreamObject('/Type /XObject /Subtype /Image /Width '+page.width+' /Height '+page.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',page.bytes));
      const contentId=objects.reserve(),pageId=objects.reserve();pageIds.push(pageId);
      const content=pdfAscii('q\n'+pageW+' 0 0 '+pageH+' 0 0 cm\n/Im1 Do\nQ\n');
      objects.set(contentId,pdfStreamObject('',content));
      objects.set(pageId,pdfAscii('<< /Type /Page /Parent '+pagesId+' 0 R /MediaBox [0 0 '+pageW+' '+pageH+'] /Resources << /ProcSet [/PDF /ImageC] /XObject << /Im1 '+imageId+' 0 R >> >> /Contents '+contentId+' 0 R >>'));
    });
    objects.set(pagesId,pdfAscii('<< /Type /Pages /Kids ['+pageIds.map(id=>id+' 0 R').join(' ')+'] /Count '+pageIds.length+' >>'));
    objects.set(catalogId,pdfAscii('<< /Type /Catalog /Pages '+pagesId+' 0 R /Lang (hu-HU) >>'));
    objects.set(infoId,pdfAscii('<< /Title (ESEMENYNAPLO '+String(reportDate||'')+') /Author (WEBOS) /Creator (WEBOS Export) /Producer (WEBOS Export Engine) >>'));
    const parts=[pdfAscii('%PDF-1.7\n%\xE2\xE3\xCF\xD3\n')],offsets=[0];let position=parts[0].length;
    for(let id=1;id<objects.items.length;id++){
      const body=objects.items[id];if(!body)throw new Error('PDF objektum hiányzik: '+id);
      const prefix=pdfAscii(id+' 0 obj\n'),suffix=pdfAscii('\nendobj\n');offsets[id]=position;parts.push(prefix,body,suffix);position+=prefix.length+body.length+suffix.length;
    }
    const xrefPosition=position;let xref='xref\n0 '+objects.items.length+'\n0000000000 65535 f \n';
    for(let id=1;id<objects.items.length;id++)xref+=String(offsets[id]).padStart(10,'0')+' 00000 n \n';
    parts.push(pdfAscii(xref+'trailer\n<< /Size '+objects.items.length+' /Root '+catalogId+' 0 R /Info '+infoId+' 0 R >>\nstartxref\n'+xrefPosition+'\n%%EOF'));
    return concatPdfBytes(parts);
  }
  async function makeAeroEventPdf(records,reportDate,mode='event',orientation=exportPageOrientation){
    const pages=await renderReportPdfPages(records,reportDate,mode,orientation);
    return makeReportPdfFromPages(pages,reportDate,orientation);
  }

  function xmlEscape(value) {
    return String(value??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  }
  function utf8Bytes(value) { return new TextEncoder().encode(String(value)); }
  function writeZipU16(out,value) { out.push(value&255,(value>>>8)&255); }
  function writeZipU32(out,value) { out.push(value&255,(value>>>8)&255,(value>>>16)&255,(value>>>24)&255); }
  let docxCrcTable=null;
  function docxCrc32(bytes) {
    if(!docxCrcTable){docxCrcTable=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1);docxCrcTable[n]=c>>>0;}}
    let crc=0xFFFFFFFF;for(const byte of bytes)crc=docxCrcTable[(crc^byte)&255]^(crc>>>8);return (crc^0xFFFFFFFF)>>>0;
  }
  function makeStoredZip(files) {
    const localParts=[],centralParts=[];let offset=0;const dosTime=0,dosDate=0x21;
    for(const file of files){
      const name=utf8Bytes(file.name),data=typeof file.data==='string'?utf8Bytes(file.data):file.data,crc=docxCrc32(data);
      const local=[];writeZipU32(local,0x04034B50);writeZipU16(local,20);writeZipU16(local,0x0800);writeZipU16(local,0);writeZipU16(local,dosTime);writeZipU16(local,dosDate);writeZipU32(local,crc);writeZipU32(local,data.length);writeZipU32(local,data.length);writeZipU16(local,name.length);writeZipU16(local,0);
      const localBytes=new Uint8Array(local.length+name.length+data.length);localBytes.set(local,0);localBytes.set(name,local.length);localBytes.set(data,local.length+name.length);localParts.push(localBytes);
      const central=[];writeZipU32(central,0x02014B50);writeZipU16(central,20);writeZipU16(central,20);writeZipU16(central,0x0800);writeZipU16(central,0);writeZipU16(central,dosTime);writeZipU16(central,dosDate);writeZipU32(central,crc);writeZipU32(central,data.length);writeZipU32(central,data.length);writeZipU16(central,name.length);writeZipU16(central,0);writeZipU16(central,0);writeZipU16(central,0);writeZipU16(central,0);writeZipU32(central,0);writeZipU32(central,offset);
      const centralBytes=new Uint8Array(central.length+name.length);centralBytes.set(central,0);centralBytes.set(name,central.length);centralParts.push(centralBytes);
      offset+=localBytes.length;
    }
    const centralSize=centralParts.reduce((sum,item)=>sum+item.length,0),end=[];writeZipU32(end,0x06054B50);writeZipU16(end,0);writeZipU16(end,0);writeZipU16(end,files.length);writeZipU16(end,files.length);writeZipU32(end,centralSize);writeZipU32(end,offset);writeZipU16(end,0);
    return concatPdfBytes([...localParts,...centralParts,new Uint8Array(end)]);
  }
  async function makeAeroEventDocx(records,reportDate,mode='event',orientation=exportPageOrientation){
    const isMti=mode==='mti';
    const model=exportReportModel(records,mode);
    const safeRecords=Array.isArray(records)?records:[];
    const isLandscape=orientation!=='portrait';
    const pageWidth=isLandscape?16838:11906,pageHeight=isLandscape?11906:16838;
    const leftRightMargin=isLandscape?540:620,tableWidth=pageWidth-leftRightMargin*2;
    const ratioSum=model.ratios.reduce((sum,value)=>sum+value,0);
    const widths=model.ratios.map(value=>Math.floor(tableWidth*value/ratioSum));
    widths[widths.length-1]=tableWidth-widths.slice(0,-1).reduce((sum,value)=>sum+value,0);
    const columnNames=model.columnNames;
    const border='<w:top w:val="single" w:sz="5" w:space="0" w:color="D5E0EA"/><w:left w:val="single" w:sz="5" w:space="0" w:color="D5E0EA"/><w:bottom w:val="single" w:sz="5" w:space="0" w:color="D5E0EA"/><w:right w:val="single" w:sz="5" w:space="0" w:color="D5E0EA"/>';
    const run=(text,{bold=false,color='24364B',size=17,font='Arial'}={})=>{
      const content=String(text??'').length?String(text):' ';
      return '<w:r><w:rPr><w:rFonts w:ascii="'+font+'" w:hAnsi="'+font+'"/><w:sz w:val="'+size+'"/>'+(bold?'<w:b/>':'')+'<w:color w:val="'+color+'"/></w:rPr><w:t xml:space="preserve">'+xmlEscape(content)+'</w:t></w:r>';
    };
    const paragraph=(text,options={})=>{
      const lines=String(text??'').replace(/\r\n?/g,'\n').split('\n');
      const pPr='<w:pPr><w:spacing w:before="0" w:after="'+(options.after??35)+'" w:line="220" w:lineRule="auto"/>'+(options.align?'<w:jc w:val="'+options.align+'"/>':'')+(options.keepNext?'<w:keepNext/>':'')+'</w:pPr>';
      return lines.map(line=>'<w:p>'+pPr+run(line,options)+'</w:p>').join('');
    };
    const makeCell=(text,width,{header=false,alternate=false,emphasis=false}={})=>{
      const value=String(text??'').trim();
      const cellText=value||'—';
      const fill=header?'173451':(alternate?'F1F6FA':'FFFFFF');
      const cellParagraphs=header
        ? paragraph(cellText,{bold:true,color:'FFFFFF',size:16,align:'center',after:0,keepNext:false})
        : paragraph(cellText,{bold:emphasis,color:emphasis?'173451':'26384C',size:17,after:32});
      return '<w:tc><w:tcPr><w:tcW w:w="'+width+'" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="'+fill+'"/><w:tcBorders>'+border+'</w:tcBorders><w:tcMar><w:top w:w="95" w:type="dxa"/><w:left w:w="105" w:type="dxa"/><w:bottom w:w="85" w:type="dxa"/><w:right w:w="105" w:type="dxa"/></w:tcMar><w:vAlign w:val="top"/></w:tcPr>'+cellParagraphs+'</w:tc>';
    };
    const headerRow='<w:tr><w:trPr><w:tblHeader w:val="true"/></w:trPr>'+columnNames.map((name,index)=>makeCell(name,widths[index],{header:true})).join('')+'</w:tr>';
    const bodyRows=model.rows.map((values,index)=>'<w:tr>'+values.map((value,column)=>makeCell(value,widths[column],{alternate:index%2===1,emphasis:column===0})).join('')+'</w:tr>').join('');
    const tblGrid='<w:tblGrid>'+widths.map(width=>'<w:gridCol w:w="'+width+'"/>').join('')+'</w:tblGrid>';
    const table=safeRecords.length
      ? '<w:tbl><w:tblPr><w:tblW w:w="'+tableWidth+'" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/><w:tblBorders>'+border+'<w:insideH w:val="single" w:sz="5" w:space="0" w:color="D5E0EA"/><w:insideV w:val="single" w:sz="5" w:space="0" w:color="D5E0EA"/></w:tblBorders><w:tblCellMar><w:top w:w="95" w:type="dxa"/><w:left w:w="105" w:type="dxa"/><w:bottom w:w="85" w:type="dxa"/><w:right w:w="105" w:type="dxa"/></w:tblCellMar><w:tblLook w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr>'+tblGrid+headerRow+bodyRows+'</w:tbl>'
      : paragraph('Nincs exportálható esemény a kiválasztott listában.',{color:'697C90',size:20,align:'center',after:0});
    const subtitle=[String(reportDate||''),isMti?'Forrás: mti.hu':''].filter(Boolean).join('   ·   ');
    const title=paragraph('Eseménynapló',{bold:true,color:'173451',size:36,align:'center',after:55,keepNext:true});
    const dateLine=paragraph(subtitle,{color:'58718A',size:19,align:'center',after:180,keepNext:true});
    const accentLine='<w:p><w:pPr><w:spacing w:before="0" w:after="170"/><w:pBdr><w:bottom w:val="single" w:sz="18" w:space="1" w:color="36A6C6"/></w:pBdr></w:pPr>'+run(' ',{size:2,color:'FFFFFF'})+'</w:p>';
    const documentXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>'+title+dateLine+accentLine+table+'<w:sectPr><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="'+pageWidth+'" w:h="'+pageHeight+'" w:orient="'+(isLandscape?'landscape':'portrait')+'"/><w:pgMar w:top="450" w:right="'+leftRightMargin+'" w:bottom="550" w:left="'+leftRightMargin+'" w:header="0" w:footer="330" w:gutter="0"/></w:sectPr></w:body></w:document>';
    const stylesXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="17"/><w:lang w:val="hu-HU"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:before="0" w:after="35"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="17"/><w:lang w:val="hu-HU"/></w:rPr></w:style></w:styles>';
    const settingsXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:defaultTabStop w:val="720"/><w:compat><w:doNotExpandShiftReturn/><w:doNotUseHTMLParagraphAutoSpacing/></w:compat><w:zoom w:percent="100"/></w:settings>';
    const footerXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="16"/><w:color w:val="74869A"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="16"/><w:color w:val="74869A"/></w:rPr><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="16"/><w:color w:val="74869A"/></w:rPr><w:t xml:space="preserve">. oldal</w:t></w:r></w:p></w:ftr>';
    const relsRoot='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>';
    const relsDoc='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>';
    const contentTypes='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>';
    const coreXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Eseménynapló '+xmlEscape(reportDate)+'</dc:title><dc:creator>WEBOS</dc:creator><cp:lastModifiedBy>WEBOS</cp:lastModifiedBy></cp:coreProperties>';
    const appXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>WEBOS</Application></Properties>';
    return makeStoredZip([
      {name:'[Content_Types].xml',data:contentTypes},{name:'_rels/.rels',data:relsRoot},
      {name:'docProps/core.xml',data:coreXml},{name:'docProps/app.xml',data:appXml},
      {name:'word/document.xml',data:documentXml},{name:'word/styles.xml',data:stylesXml},
      {name:'word/settings.xml',data:settingsXml},{name:'word/footer1.xml',data:footerXml},
      {name:'word/_rels/document.xml.rels',data:relsDoc}
    ]);
  }

  function determineExportDate(folderName,records) {
    if(parseEventFolderDate(folderName))return folderName;
    const dates=[];for(const record of records){try{const parsed=parseEventDate(record.date);if(parsed)dates.push(parsed.normalized);}catch(_){}}
    dates.sort((a,b)=>a.localeCompare(b));
    if(dates.length)return dates[0];
    return eventDateKey(new Date());
  }
  async function exportSelectedEventFolder(format='pdf') {
    const folderName=$('export-folder-select')?.value;
    if(!folderName)throw new Error('Válassz mappát.');
    const isWord=format==='docx',extension=isWord?'docx':'pdf',label=isWord?'WORD':'PDF';
    setEventExportButtonsDisabled(true);setExportStatus('Exportálás…');
    try{
      const records=await readEventRecords(folderName);
      const date=determineExportDate(folderName,records),bytes=isWord?await makeAeroEventDocx(records,date,'event',exportPageOrientation):await makeAeroEventPdf(records,date,'event',exportPageOrientation);
      await saveExportBytes(bytes,date+'.'+extension,isWord?'application/vnd.openxmlformats-officedocument.wordprocessingml.document':'application/pdf');
      setExportStatus(label+' export elkészült.');
    }finally{setEventExportButtonsDisabled(!folderName);}
  }