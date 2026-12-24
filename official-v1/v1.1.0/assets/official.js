/* FoldReader Official v1.0. Existing book rendering, settings and storage stay intact. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const bridge=()=>window.FoldBridge;
  let info={state:'idle',message:'',installedVersion:'1.1.0',version:''};
  let manual=false,checking=false,autoTimer=0,notifyTimer=0;
  const badgeTarget=()=> $('shelfViewButton')||document.querySelector('[aria-label="Library view settings"],[title="Library view settings"],[aria-label="Settings"]');
  function markSettings(){
    const el=badgeTarget();if(!el)return;
    el.title='Settings';el.setAttribute('aria-label','Settings');
    el.classList.toggle('foldOfficialPending',info.state==='available');
  }
  function render(){
    const status=$('foldOfficialUpdateStatus'),button=$('foldOfficialCheckUpdates'),version=$('foldOfficialVersion'),install=$('foldOfficialInstallUpdate');
    if(status)status.textContent=info.message||'';
    if(version)version.textContent='Version '+(info.installedVersion||'1.1.0');
    if(button){button.disabled=checking||info.state==='downloading';button.textContent=checking?'Checking…':'Check for updates';}
    if(install){install.hidden=info.state!=='available';install.textContent='Download version '+(info.version||'');}
    markSettings();
  }
  function banner(){
    if(info.state!=='available'||document.body.classList.contains('foldReading')||
      document.getElementById('read')?.style.display==='block')return;
    if($('foldOfficialNotice'))return;
    const note=document.createElement('div');note.id='foldOfficialNotice';note.setAttribute('role','status');
    const label=document.createElement('span');label.textContent='FoldReader '+info.version+' is available.';
    const view=document.createElement('button');view.textContent='Update';view.onclick=()=>{note.remove();bridge()?.downloadUpdate?.()};
    const close=document.createElement('button');close.textContent='Dismiss';close.onclick=()=>note.remove();
    note.append(label,view,close);document.body.append(note);
    clearTimeout(notifyTimer);notifyTimer=setTimeout(()=>note.remove(),18000);
  }
  window.foldUpdateStatus=function(result){
    if(!result||typeof result!=='object')return;
    const prev=info.state;info={...info,...result};checking=false;
    render();
    if(info.state==='available'&&prev!=='available'&&!manual)banner();
    manual=false;
  };
  function check(user){
    if(checking||info.state==='downloading')return;
    manual=user;
    if(!bridge()||typeof bridge().checkUpdates!=='function'){
      info={...info,state:'error',message:'This build does not have the native updater. Use the official GitHub Releases page.'};render();return;
    }
    checking=true;
    if(user)info.message='Checking the official release channel…';
    render();
    try{bridge().checkUpdates()}catch(e){checking=false;info.message='Could not check for updates.';render()}
    if(user)try{localStorage.setItem('foldOfficialLastCheck',String(Date.now()))}catch(_){}
  }
  function autoCheck(){
    let last=0;try{last=Number(localStorage.getItem('foldOfficialLastCheck'))||0}catch(_){}
    if(Date.now()-last<12*60*60*1000)return;
    try{localStorage.setItem('foldOfficialLastCheck',String(Date.now()))}catch(_){}
    check(false);
  }
  const oldModal=window.modal;
  window.modal=function(markup,...args){
    const settings=/<h2>Library view<\/h2>/.test(String(markup||''));
    const result=oldModal.apply(this,[markup,...args]);
    if(!settings)return result;
    const panel=$('panel');if(!panel)return result;
    const title=panel.querySelector('h2');if(title)title.textContent='Settings';
    if(!$('foldOfficialUpdateSection')){
      const section=document.createElement('section');section.id='foldOfficialUpdateSection';
      section.innerHTML='<div class="foldOfficialVersionLine"><img alt="" src="foldreader-logo.png"><div><strong>FoldReader</strong><small id="foldOfficialVersion">Version 1.1.0</small><small id="foldOfficialCredit">Created by Christian Cuevas</small></div></div><p id="foldOfficialUpdateStatus" aria-live="polite"></p><a id="foldOfficialGithub" href="https://github.com/ccuevas1999/FoldReaderNative/releases/latest">GitHub releases</a><button type="button" id="foldOfficialCheckUpdates">Check for updates</button><button type="button" id="foldOfficialInstallUpdate" hidden>Download update</button>';
      // Keep the existing Done action at its original end.
      const actions=[...panel.querySelectorAll('.actions')].at(-1);
      if(actions&&actions.parentNode)actions.parentNode.insertBefore(section,actions);else panel.append(section);
      $('foldOfficialCheckUpdates').onclick=()=>check(true);
      $('foldOfficialInstallUpdate').onclick=()=>bridge()?.downloadUpdate?.();
    }
    render();return result;
  };
  markSettings();
  autoTimer=setTimeout(autoCheck,2500);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){clearTimeout(autoTimer);autoTimer=setTimeout(autoCheck,1000)}});
})();
