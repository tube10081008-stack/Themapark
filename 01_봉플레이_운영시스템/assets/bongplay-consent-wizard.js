function initConsentWizard() {
 const form=document.getElementById('consentForm'), sections=[...form.querySelectorAll(':scope > section')];
 const phone=document.getElementById('guardianPhone'), container=document.getElementById('childrenContainer');
 sections.slice(0,2).forEach(x=>x.hidden=true);
 form.parentElement.querySelector(':scope > section')?.setAttribute('hidden','');
 const ui=document.createElement('section');ui.id='consentWizard';form.prepend(ui);
 ui.innerHTML='<div id="wizardProgress"></div><h2 id="wizardTitle"></h2><p id="wizardHint"></p><output id="wizardValue" aria-live="polite"></output><div id="wizardChoices"></div><div id="wizardKeys"></div><p id="wizardError" role="alert"></p><div id="wizardNavigation"><button type="button" id="wizardBack">이전</button><button type="button" id="wizardNext">다음</button></div>';
 const $=id=>document.getElementById(id), keys=$('wizardKeys'), choices=$('wizardChoices');
 for(const key of ['1','2','3','4','5','6','7','8','9','지우기','0','전체 지우기']){const b=document.createElement('button');b.type='button';b.textContent=key;b.dataset.digit=key;keys.append(b);}
 let stage=0, count=1, adult=0, region='', steps=[];
 // Keep the existing eight-digit data contract; only the customer input uses YYMMDD.
 function birthDate(raw) {
  if (!/^\d{6}$/.test(raw)) return '';
  const now=new Date(), yy=Number(raw.slice(0,2));
  const year=(yy<=now.getFullYear()%100?2000:1900)+yy;
  const month=Number(raw.slice(2,4)), day=Number(raw.slice(4,6)), date=new Date(year,month-1,day);
  if(date.getFullYear()!==year||date.getMonth()!==month-1||date.getDate()!==day||date>now)return '';
  return String(year)+raw.slice(2);
 }
 function entryValue(step){return step.kind==='Birth'?(step.field.dataset.shortBirth??step.field.value.slice(-6)):step.field.value.replace(/\D/g,'');}
 function displayValue(step){
  const value=step.kind==='Birth'?entryValue(step):step.field.value;
  $('wizardValue').textContent=value||'숫자를 입력해 주세요';
  if(step.kind==='Birth') { const date=birthDate(value); $('wizardHint').textContent=date?String(Number(date.slice(0,4)))+'년 '+Number(date.slice(4,6))+'월 '+Number(date.slice(6,8))+'일 · 확인 후 다음을 눌러 주세요.':step.hint; }
 }
 function startPhone(){if(!phone.value){phone.value='010';phone.dispatchEvent(new Event('input',{bubbles:true}));}}

 function makeSteps(){steps=[{kind:'phone',title:'휴대전화 번호를 입력해 주세요',hint:'아래 숫자를 눌러 주세요. 호출 시 고객 확인에 사용해요.',field:phone,max:11},{kind:'region',title:'어디에서 오셨나요?'},{kind:'adult',title:'함께 입장하는 어른은 몇 명인가요?'},{kind:'count',title:'함께 온 아이는 몇 명인가요?'}];
  const rows=[...container.children];for(let i=0;i<count;i++){for(const [kind,title,max] of [['Birth','생년월일',6],['Height','키 (cm)',3],['Weight','몸무게 (kg)',3]])steps.push({kind,title:`아이 ${i+1} · ${title}`,hint:kind==='Birth'?'생년월일 6자리 · 예: 2012년 10월 31일 → 121031':'짚코스터 이용 확인용이에요. 모르면 입력하지 않고 다음으로 넘어갈 수 있어요.',field:rows[i].querySelector(`[name="child${kind}[]"]`),max});}
  steps.push({kind:'terms',title:'안전수칙을 확인해 주세요'},{kind:'sign',title:'내용을 확인하고 서명해 주세요'});
 }
 function changeCount(n){count=n;while(container.children.length<n)addChildRow();while(container.children.length>n)container.lastElementChild.remove();makeSteps();if(typeof updatePartySummary==='function')updatePartySummary();}
 function choose(values,selected,onSelect){for(const [value,label] of values){const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.choice=value;b.setAttribute('aria-pressed',String(String(value)===String(selected)));b.onclick=()=>{onSelect(value);render();};choices.append(b);}}
 function render(){makeSteps();const step=steps[stage];window.BongplayJourney?.record(step.kind);$('wizardProgress').textContent=`${stage+1} / ${steps.length}`;$('wizardTitle').textContent=step.title;$('wizardHint').textContent=step.hint||'';$('wizardError').textContent='';choices.replaceChildren();keys.hidden=!step.field;$('wizardValue').hidden=!step.field;if(step.field)displayValue(step);
  sections[2].hidden=step.kind!=='terms';sections[3].hidden=step.kind!=='sign';$('btnSubmitConsent').hidden=step.kind!=='sign';$('wizardNext').hidden=step.kind==='sign';$('wizardBack').disabled=stage===0;
  if(step.kind==='region')choose(['봉화군민','영주·안동','대구·경북','수도권·기타'].map(x=>[x,x]),region,v=>{region=v;form.querySelectorAll('[name="residenceType"]').forEach(x=>x.checked=x.value===v);});
  if(step.kind==='adult')choose([1,2,3,4,5,6].map(x=>[x,`${x}명`]),adult,v=>{adult=v;setAdultCount(v);});
  if(step.kind==='count')choose([1,2,3,4,5,6].map(x=>[x,`${x}명`]),count,changeCount);
  if(step.kind==='sign'){$('wizardHint').textContent=`${phone.value} · ${region} · 어른 ${adult}명 / 아이 ${count}명`;requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));}
 }
 keys.onclick=e=>{const key=e.target.closest('[data-digit]')?.dataset.digit,step=steps[stage];if(!key||!step.field)return;let value=entryValue(step);if(key==='지우기')value=value.slice(0,-1);else if(key==='전체 지우기')value=step.kind==='phone'?'010':'';else if(value.length<step.max)value+=key;if(step.kind==='Birth'){step.field.dataset.shortBirth=value;step.field.value=birthDate(value);}else step.field.value=value;step.field.dispatchEvent(new Event('input',{bubbles:true}));step.field.dispatchEvent(new Event('change',{bubbles:true}));displayValue(step);};
 function error(text){$('wizardError').textContent=text;return false;}
 $('wizardNext').onclick=()=>{const s=steps[stage],v=s.field?entryValue(s):'';
  if(s.kind==='phone'&&!/^01[016789]\d{7,8}$/.test(v))return error('휴대전화 번호를 끝까지 입력해 주세요.');
  if(s.kind==='region'&&!region)return error('거주 지역을 선택해 주세요.');
  if(s.kind==='adult'&&!adult)return error('함께 입장하는 어른 수를 선택해 주세요.');
  if(s.kind==='Birth'&&!birthDate(v))return error('실제 생년월일 6자리를 입력해 주세요. 예: 121031');
  if(s.kind==='terms'&&!['agreeRules','agreeGuardian','agreePrivacy'].every(id=>$(id).checked))return error('필수 안전수칙과 개인정보 동의를 확인해 주세요.');
  stage++;render();ui.scrollIntoView({block:'start'});
 };
 $('wizardBack').onclick=()=>{if(stage){stage--;render();ui.scrollIntoView({block:'start'});}};
 // No editable field is rendered in numeric steps: the value is an output, keys are buttons.
 const fullscreen=document.createElement('button');fullscreen.type='button';fullscreen.id='wizardFullscreen';fullscreen.textContent='화면 확대';document.querySelector('header > div').append(fullscreen);
 const update=()=>{fullscreen.textContent=document.fullscreenElement?'화면 축소':'화면 확대';};document.addEventListener('fullscreenchange',update);
 fullscreen.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{$('wizardError').textContent='이 브라우저는 전체화면을 지원하지 않아요.';}};
 setDeviceMode('tablet',{skipReset:true});const reset=window.resetForNewGuest;window.resetForNewGuest=function(...args){reset(...args);window.BongplayJourney?.reset();stage=0;count=1;adult=0;region='';startPhone();$('formError').classList.add('hidden');$('formError').textContent='';render();};
 const originalError=window.showFormError;window.showFormError=function(msg,el){if(el?.id==='sigCanvas'||el?.contains?.($('sigCanvas'))){stage=steps.length-1;render();}return originalError(msg,el);};
 render();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initConsentWizard);else initConsentWizard();
