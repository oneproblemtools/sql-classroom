'use strict';
(()=>{
 const $=id=>document.getElementById(id),button=$('installApp'),panel=$('installPanel'),choice=$('installPlatform'),native=$('installNative'),message=$('installMessage');
 let pending=null,installed=false;const bar=button.closest('.install-bar');const modes=['standalone','fullscreen','minimal-ui','window-controls-overlay'].map(x=>matchMedia('(display-mode: '+x+')'));
 const ua=navigator.userAgent||'',os=navigator.userAgentData?.platform||navigator.platform||'';
 const device=/iPad|iPhone|iPod/i.test(ua)||(/Mac/i.test(os)&&navigator.maxTouchPoints>1)?'ios':/Android/i.test(ua+' '+os)?'android':/Win/i.test(os+' '+ua)?'windows':/Mac/i.test(os+' '+ua)?'mac':'other';
 const names={windows:'Windows',mac:'Mac',android:'Android',ios:'iPhone / iPad',other:'Linux / other'};
 const help={windows:'Chrome or Edge: use Install app in the browser menu or address bar. Or download the separate portable Windows ZIP.',mac:'Chrome or Edge: use Install app. Safari (macOS Sonoma or later): File > Add to Dock, or Share > Add to Dock.',android:'Open in Chrome. Tap the menu, then Install app or Add to Home screen. If using an in-app browser, open the link in Chrome first.',ios:'Open in Safari. Tap Share > Add to Home Screen. Enable Open as Web App if shown, then tap Add.',other:'Use the Install app option in Chrome or Edge, if available. Otherwise continue in the browser.'};
 $('installDevice').textContent='Detected: '+names[device];choice.value=device;
 function render(){const active=installed||modes.some(m=>m.matches)||navigator.standalone===true;bar.hidden=active;if(active&&panel.open)panel.close();$('installSteps').textContent=help[choice.value];$('installWindows').hidden=choice.value!=='windows';native.hidden=!(pending&&choice.value===device&&!active);button.textContent='Install / Download App';message.textContent=active?'Web app already installed.':'First open online and wait for Offline cache ready. Web data stays in your browser.'}
 for(const m of modes)m.addEventListener?.('change',render);window.addEventListener('pageshow',render);
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();pending=e;render()});window.addEventListener('appinstalled',()=>{installed=true;pending=null;render()});choice.onchange=render;
 button.onclick=()=>{render();panel.showModal();choice.focus()};$('installClose').onclick=()=>{panel.close();button.focus()};
 native.onclick=async()=>{if(!pending)return;const e=pending;pending=null;try{await e.prompt();const r=await e.userChoice;render();message.textContent=r.outcome==='accepted'?'Installation requested. Follow the browser instructions.':'Installation cancelled.'}catch{render();message.textContent='Use the browser installation menu instead.'}};
 render();
})();