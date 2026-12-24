'use strict';
(()=>{
 const $=id=>document.getElementById(id),button=$('installApp'),panel=$('installPanel'),message=$('installMessage'),bar=button.closest('.install-bar');
 const canonical='https://oneproblemtools.github.io/sql-classroom/',manifest=canonical+'manifest.webmanifest';
 let pending=null,installedHere=false,related=false,checking=true,sequence=0,prompting=false;
 const modes=['standalone','fullscreen','minimal-ui','window-controls-overlay'].map(x=>matchMedia('(display-mode: '+x+')'));
 const ua=navigator.userAgent||'',os=navigator.userAgentData?.platform||navigator.platform||'';
 const device=/iPad|iPhone|iPod/i.test(ua)||(/Mac/i.test(os)&&navigator.maxTouchPoints>1)?'ios':/Android/i.test(ua+' '+os)?'android':/Win/i.test(os+' '+ua)?'windows':/Mac/i.test(os+' '+ua)?'mac':'other';
 const names={windows:'Windows',mac:'Mac',android:'Android',ios:'iPhone / iPad',other:'your device'};
 const steps={
 windows:['Open this page in Chrome or Edge.','In the browser menu, choose Install app (or Apps → Install this site as an app).'],
 mac:['In Safari, choose File → Add to Dock.','Or in Chrome or Edge, choose Install app from the browser menu.'],
 android:['Open this link in Chrome.','Tap ⋮ → Install app (or Add to Home screen), then confirm.'],
 ios:['Open this link in Safari.','Tap Share → Add to Home Screen → Add. Enable Open as Web App if shown.'],
 other:['Open in a browser that supports web apps.','Choose Install app from the browser menu or use the website directly.']};
 const active=()=>installedHere||related||modes.some(m=>m.matches)||navigator.standalone===true;
 function close(){if(panel.open)panel.close();}
 function render(){bar.hidden=checking||active();button.disabled=prompting;if(active())close();}
 function instructions(note=''){
  if(active())return;
  $('installFor').textContent='On '+names[device]+':';
  $('installSteps').replaceChildren(...steps[device].map(t=>{const li=document.createElement('li');li.textContent=t;return li}));
  $('installWindows').hidden=device!=='windows';$('installOptions').open=false;$('installLink').hidden=true;
  message.textContent=note||'Open the app online once to prepare it for offline use.';
  if(!panel.open)panel.showModal();$('installDone').focus();
 }
 async function check(){
  const n=++sequence;
  if(modes.some(m=>m.matches)||navigator.standalone===true||installedHere){checking=false;render();return}
  try{
   if(typeof navigator.getInstalledRelatedApps==='function'){
    const result=await Promise.race([navigator.getInstalledRelatedApps(),new Promise(r=>setTimeout(()=>r(null),1200))]);
    if(n!==sequence)return;
    if(Array.isArray(result))related=result.some(a=>a.platform==='webapp'&&a.url===manifest);
   }
  }catch{/* Unsupported detection: keep install action available. */}
  if(n===sequence){checking=false;render()}
 }
 $('installDevice').textContent='Detected: '+names[device];
 for(const m of modes){if(m.addEventListener)m.addEventListener('change',check);else if(m.addListener)m.addListener(check)}
 window.addEventListener('pageshow',check);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();if(!active())pending=e;render()});
 window.addEventListener('appinstalled',()=>{installedHere=true;pending=null;checking=false;render()});
 button.onclick=async()=>{
  if(active()||prompting)return;
  // Call prompt during the original user gesture, never after opening another dialog.
  if(!pending||device==='ios'){instructions();return}
  const e=pending;pending=null;prompting=true;render();
  try{await e.prompt();const r=await e.userChoice;if(!active()&&r?.outcome!=='accepted')instructions('Installation cancelled. You can install later or keep using the website.')}
  catch{instructions('Use the browser menu to install.')}
  finally{prompting=false;render()}
 };
 $('installClose').onclick=$('installDone').onclick=close;
 panel.addEventListener('close',()=>{if(!bar.hidden)button.focus()});
 $('installCopy').onclick=async()=>{try{await navigator.clipboard.writeText(canonical);message.textContent='Link copied. Open it in your browser.'}catch{$('installLink').hidden=false;$('installLink').select();message.textContent='Copy this link and open it in your browser.'}};
 render();check();
})();
