(() => {
 const consent = location.pathname.endsWith('/consent.html');
 const cssTarget = consent ? '#guardianPhone,input[name="childBirth[]"],input[name="childHeight[]"],input[name="childWeight[]"]' : '#returnPhoneLast4Input,input[inputmode="numeric"]';
 let active;
 const pad=document.createElement('aside');pad.id='bpTouchPad';pad.setAttribute('aria-label','숫자 입력');
 pad.innerHTML='<div id="bpTouchLabel" aria-live="polite">입력할 칸을 선택하세요</div><div class="bpTouchKeys">'+['1','2','3','4','5','6','7','8','9','지우기','0','전체 지우기'].map(x=>'<button type="button" data-key="'+x+'">'+x+'</button>').join('')+'</div><button type="button" id="bpTouchNext">다음 입력</button><button type="button" id="bpFullScreen">화면 확대</button>';
 document.body.append(pad);document.body.classList.add('bp-touch-page'); if(consent) document.body.classList.add('bp-consent-kiosk');
 const fullScreenButton=pad.querySelector('#bpFullScreen');
 const header=document.querySelector('header');
 const headerBar=consent?header?.firstElementChild:header;
 if(headerBar){headerBar.append(fullScreenButton);header.classList.add('bp-touch-header');}
 const display=document.createElement('div'); display.id='bpTouchDisplay'; display.textContent='입력 대기'; pad.insertBefore(display,pad.querySelector('.bpTouchKeys'));
 const refreshDisplay=()=>{display.textContent=active ? (active.value||'숫자를 입력해 주세요') : '입력 대기';}; document.addEventListener('input',e=>{if(e.target===active) refreshDisplay();});
 
 function setup(){document.querySelectorAll(cssTarget).forEach(el=>{el.readOnly=true;el.inputMode='none';el.setAttribute('autocomplete','off');el.classList.add('bp-touch-field');});}
 setup();new MutationObserver(setup).observe(document.body,{childList:true,subtree:true});
 function selectField(field) {
  if (!field || !field.matches(cssTarget)) return;
  active=field;
  document.querySelectorAll('.bp-touch-active').forEach(x=>x.classList.remove('bp-touch-active'));
  field.classList.add('bp-touch-active');
  document.getElementById('bpTouchLabel').textContent=field.id==='guardianPhone'?'휴대전화 번호':field.id==='returnPhoneLast4Input'?'휴대전화 뒤 4자리':field.name==='childBirth[]'?'아이 생년월일 8자리':field.placeholder||'숫자 입력';
  refreshDisplay();
 }
 // Selection does not depend on editable focus or the OS keyboard.
 document.addEventListener('pointerdown',e=>{
  if(!e.target.matches(cssTarget)) return;
  e.preventDefault();
  selectField(e.target);
 },true);
 document.addEventListener('click',e=>{if(e.target.matches(cssTarget)){e.preventDefault();selectField(e.target);}},true);
 document.addEventListener('focusin',e=>{if(e.target.matches(cssTarget)){if(!active)selectField(e.target);e.target.blur();}});
 pad.addEventListener('click',e=>{const key=e.target.closest('[data-key]')?.dataset.key;if(!key)return;if(!active||!active.isConnected){selectField([...document.querySelectorAll(cssTarget)].find(x=>x.getClientRects().length));}if(!active)return;let v=active.value.replace(/\D/g,'');const max=active.id==='guardianPhone'?11:active.name==='childBirth[]'?8:active.maxLength>0?active.maxLength:12;if(key==='지우기')v=v.slice(0,-1);else if(key==='전체 지우기')v='';else if(v.length<max)v+=key;active.value=v;active.dispatchEvent(new Event('input',{bubbles:true}));active.dispatchEvent(new Event('change',{bubbles:true}));});
 document.getElementById('bpTouchNext').onclick=()=>{const fields=[...document.querySelectorAll(cssTarget)].filter(x=>x.getClientRects().length);const index=fields.indexOf(active);selectField(fields[(index+1)%fields.length]); active?.scrollIntoView({block:'nearest',behavior:'smooth'});};
 function updateFullscreenButton(){const expanded=!!document.fullscreenElement||document.body.classList.contains('bp-expanded');fullScreenButton.textContent=expanded?'화면 축소':'화면 확대';fullScreenButton.setAttribute('aria-pressed',String(expanded));}
 document.addEventListener('fullscreenchange',updateFullscreenButton);
 fullScreenButton.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.body.classList.contains('bp-expanded'))document.body.classList.remove('bp-expanded');else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else document.body.classList.add('bp-expanded');}catch{document.body.classList.toggle('bp-expanded');}updateFullscreenButton();};updateFullscreenButton();
 if(consent){if(typeof setDeviceMode==='function')setDeviceMode('tablet',{skipReset:true});const old=window.resetForNewGuest;if(typeof old==='function')window.resetForNewGuest=function(...args){old(...args);active=null;document.getElementById('bpTouchLabel').textContent='입력할 칸을 선택하세요';display.textContent='입력 대기';};}
})();
