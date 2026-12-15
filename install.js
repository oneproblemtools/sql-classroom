'use strict';
(()=>{
 const $=id=>document.getElementById(id),button=$('installApp'),panel=$('installPanel'),choice=$('installPlatform'),native=$('installNative'),message=$('installMessage'),bar=button.closest('.install-bar');
 const canonical='https://oneproblemtools.github.io/sql-classroom/',manifest=canonical+'manifest.webmanifest';
 let pending=null,installedHere=false,related=false,checking=true,sequence=0;
 const modes=['standalone','fullscreen','minimal-ui','window-controls-overlay'].map(x=>matchMedia('(display-mode: '+x+')'));
 const ua=navigator.userAgent||'',os=navigator.userAgentData?.platform||navigator.platform||'';
 const device=/iPad|iPhone|iPod/i.test(ua)||(/Mac/i.test(os)&&navigator.maxTouchPoints>1)?'ios':/Android/i.test(ua+' '+os)?'android':/Win/i.test(os+' '+ua)?'windows':/Mac/i.test(os+' '+ua)?'mac':'other';
 const names={windows:'Windows',mac:'Mac',android:'Android',ios:'iPhone / iPad',other:'Linux / other'};
 const steps={
 windows:['Open this page in Chrome or Edge.','Open the browser menu and find Install app (sometimes under Apps).','Confirm installation, or use the Windows portable ZIP below.'],
 mac:['Open this page in Chrome or Edge and find Install app in the browser menu.','On supported Safari versions, choose File or Share, then Add to Dock.','Open SQL Classroom from its new app icon.'],
 android:['Open this link in Chrome, not inside WhatsApp or another in-app browser.','Tap the three-dot browser menu, then Install app or Add to Home screen.','Confirm and open SQL Classroom from your home screen.'],
 ios:['Open this link in Safari.','Tap Share (square with an upward arrow). If needed, tap More, then Add to Home Screen.','Enable Open as Web App if shown, tap Add, then open SQL Classroom from the home screen.'],
 other:['Open this link in a browser that supports web apps.','Look for Install app in the browser menu or address bar.','If installation is not offered, use the website directly.']};
 const active=()=>installedHere||related||modes.some(m=>m.matches)||navigator.standalone===true;
 function close(){if(panel.open){if(typeof panel.close==='function')panel.close();else panel.removeAttribute('open');}}
 function render(){
  const hide=active();bar.hidden=checking||hide;if(hide)close();
  const chosen=choice.value;$('installSteps').replaceChildren(...steps[chosen].map(t=>{const li=document.createElement('li');li.textContent=t;return li}));
  $('installWindows').hidden=chosen!=='windows';
  const promptAvailable=!!pending&&chosen===device&&chosen!=='ios'&&!hide;
  native.hidden=!promptAvailable;$('installManual').hidden=promptAvailable;
  message.textContent=hide?'SQL Classroom is already installed.':'First open the app online and wait for Offline cache ready. Data stays on your device.';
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
  }catch{/* browser does not support detection */}
  if(n===sequence){checking=false;render()}
 }
 $('installDevice').textContent='Detected: '+names[device];choice.value=device;
 for(const m of modes){if(m.addEventListener)m.addEventListener('change',check);else if(m.addListener)m.addListener(check)}
 window.addEventListener('pageshow',check);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();if(!active())pending=e;render()});
 window.addEventListener('appinstalled',()=>{installedHere=true;pending=null;checking=false;render()});
 choice.onchange=render;
 button.onclick=()=>{if(active())return;render();if(typeof panel.showModal==='function')panel.showModal();else panel.setAttribute('open','');choice.focus()};
 $('installClose').onclick=$('installDone').onclick=()=>{close();if(!bar.hidden)button.focus()};
 $('installManual').onclick=()=>{message.textContent='Follow the three steps above using your browser menu. This browser does not provide a direct installation prompt.';$('installSteps').focus()};
 $('installCopy').onclick=async()=>{try{await navigator.clipboard.writeText(canonical);message.textContent='Link copied. Paste it into Safari or Chrome.'}catch{$('installLink').hidden=false;$('installLink').select();message.textContent='Select and copy the link, then open it in your browser.'}};
 native.onclick=async()=>{if(!pending||active())return;const e=pending;pending=null;try{await e.prompt();const r=await e.userChoice;render();message.textContent=r.outcome==='accepted'?'Installation requested. Follow your browser instructions.':'Installation cancelled. You can still use the manual steps.'}catch{render();message.textContent='Use the browser menu to install.'}};
 render();check();
})();