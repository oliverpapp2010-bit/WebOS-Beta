

  // System start entry. Content directories are initialized when storage access is granted.
  document.addEventListener('keydown',event=>{
    if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){
      event.preventDefault();openGlobalSearch();
    }
  });
  recordActivity('system-start',{build:38,interface:'WEBOS Modular Desktop',module:'WEBOS'});

  restoreSavedFolder().catch(error=>console.warn('Content mappa visszaállítási hiba:',error));
