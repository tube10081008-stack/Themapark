'use strict';
const $=id=>document.getElementById(id),KEY='bongplay_quote_v1';
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
const fresh=()=>({recipient:'',docno:'봉플레이-견적-'+today().replaceAll('-','')+'-'+Date.now().toString().slice(-6),date:today(),valid:'견적일로부터 30일',vat:'included',notes:'',visitDate:'',phone:'',items:[],history:[],questions:[]});
let state=fresh(),previous=null;
try{const saved=JSON.parse(localStorage.getItem(KEY));if(saved&&validState(saved))state=saved;}catch{}
const catalog=[{id:'basic',name:'기본이용권',price:18000,re:/기본(?:이용)?권|어린이|아이|아동/},{id:'guardian',name:'보호자 입장권',price:5000,re:/보호자|어른|성인/},{id:'socks',name:'논슬립 양말',price:3000,re:/양말/},{id:'net',name:'보호자 네트 추가',price:3000,re:/네트(?:플레이)?(?: 추가)?/}];
function validState(s){return s&&['included','excluded'].includes(s.vat)&&Array.isArray(s.items)&&s.items.length<=100&&['recipient','docno','date','valid','notes'].every(k=>typeof s[k]==='string')&&s.items.every(x=>typeof x.name==='string'&&Number.isSafeInteger(x.qty)&&x.qty>0&&x.qty<=10000&&Number.isSafeInteger(x.price)&&x.price>=0&&x.price<=100000000);}
function totals(s){const sum=s.items.reduce((a,x)=>a+x.qty*x.price,0);if(!Number.isSafeInteger(sum))throw Error('금액이 너무 큽니다.');const supply=s.vat==='included'?Math.round(sum/1.1):sum;const tax=s.vat==='included'?sum-supply:Math.round(supply/10);return {supply,tax,total:supply+tax};}
function parseRequest(text,original){
 const next=structuredClone(original),messages=[],unknown=[];
 const normalized=text.trim().replace(/(명|개|켤레|매)\s*(?:그리고|하고|와|과)?\s+(?=기본|보호자|양말|어른|성인|네트)/g,'$1, ');
 const clauses=normalized.split(/[,，\n;]+(?!\d{3}(?:\D|$))/).map(x=>x.trim()).filter(Boolean);
 for(const clause of clauses){
  let m;
  if((m=clause.match(/^(?:수신(?:처)?|받는 ?곳)\s*[:：]?\s*(.+)$/))){next.recipient=m[1].replace(/(?:으로|로)\s*(?:변경|해줘)$/,'');messages.push('수신처 반영');continue;}
  if((m=clause.match(/^(비고|유효기간|문서번호)\s*[:：]?\s*(.+)$/))){next[{비고:'notes',유효기간:'valid',문서번호:'docno'}[m[1]]]=m[2];messages.push(m[1]+' 반영');continue;}
  if(/^(?:부가세|부가가치세|VAT)\s*(?:포함|별도)(?:로|으로)?(?:\s*(?:변경|해줘))?$/i.test(clause)){next.vat=/별도/.test(clause)?'excluded':'included';messages.push('단가 기준: 부가세 '+(next.vat==='included'?'포함':'별도'));continue;}
  if(/^(?:봉화)?군민\s*할인(?:\s*적용)?$/.test(clause)){
   const affected=next.items.filter(x=>x.id==='basic');if(!affected.length){unknown.push(clause+' — 기본권을 먼저 추가해 주세요.');continue;}
   affected.forEach(x=>{x.price=14400;x.name='기본이용권 · 봉화군민 20% 할인';});messages.push('기본권 군민 할인 적용: 14,400원');continue;
  }
  if(/^단체\s*할인/.test(clause)){unknown.push(clause+' — 단체 적용 대상과 단가를 직접 입력해 주세요.');continue;}
  const found=catalog.filter(x=>x.re.test(clause));
  // 보호자 네트 추가는 보호자 입장권과 구별한다.
  let prod=found.find(x=>x.id==='net')||found[0];
  if(found.length>1&&!found.some(x=>x.id==='net')){unknown.push(clause+' — 품목별로 쉼표 또는 줄바꿈으로 나눠 주세요.');continue;}
  if(/할인|%/.test(clause)&&!/군민/.test(clause)){unknown.push(clause+' — 할인 후 단가를 ‘단가 14400원’처럼 입력해 주세요.');continue;}
  if(!prod){unknown.push(clause);continue;}
  if(/삭제|제외/.test(clause)){next.items=next.items.filter(x=>x.id!==prod.id);messages.push(prod.name+' 삭제');continue;}
  let row=next.items.find(x=>x.id===prod.id);
  m=clause.match(/(\d+)\s*(?:명|개|켤레|매)/);const qty=m?Number(m[1]):null;
  const priceMatch=clause.match(/(?:단가|인당|개당|명당)\s*([\d,]+)\s*(만)?\s*원/);
  let price=priceMatch?Number(priceMatch[1].replaceAll(',',''))*(priceMatch[2]?10000:1):null;
  if(/무료/.test(clause))price=0;
  if(!row&&!qty){unknown.push(clause+' — 수량을 알려주세요.');continue;}
  if(qty!==null&&(qty<=0||qty>10000)){unknown.push(clause+' — 수량은 1~10,000으로 입력해 주세요.');continue;}
  if(!row){row={id:prod.id,name:prod.name,qty,price:prod.price};next.items.push(row);}
  else if(qty!==null)row.qty=/추가/.test(clause)&&prod.id!=='net'?row.qty+qty:qty;
  if(price!==null)row.price=price;
  if(/군민/.test(clause)&&prod.id==='basic'&&price===null){row.price=14400;row.name='기본이용권 · 봉화군민 20% 할인';}
  messages.push(row.name+' '+row.qty+'명/개 × '+row.price.toLocaleString()+'원');
 }
 if(!validState(next))throw Error('수량·단가 입력 범위를 확인해 주세요.');
 return {state:next,messages,unknown};
}
function persist(){try{localStorage.setItem(KEY,JSON.stringify(state));}catch{$('feedback').textContent='브라우저에 초안을 저장하지 못했습니다. 견적 파일 저장을 이용해 주세요.';}}
function syncPrint(){document.querySelectorAll('.print-value').forEach(x=>x.remove());document.querySelectorAll('.paper input,.paper textarea').forEach(el=>{const span=document.createElement('span');span.className='print-value';span.textContent=el.type==='number'?Number(el.value).toLocaleString():el.value;el.after(span);});}
function render(){
 ['recipient','docno','date','valid','vat','notes','visitDate','phone'].forEach(k=>$(k).value=state[k]||'');
 $('rows').replaceChildren();
 state.items.forEach((item,i)=>{const tr=document.createElement('tr');for(const k of ['name','qty','price']){const td=document.createElement('td'),input=document.createElement('input');input.type=k==='name'?'text':'number';input.value=item[k];input.setAttribute('aria-label',`${i+1}행 ${k}`);if(k!=='name'){input.min=k==='qty'?1:0;input.step=1;}input.onchange=()=>{const v=k==='name'?input.value:Number(input.value);const next=structuredClone(state);next.items[i][k]=v;if(!validState(next)){alert('수량·단가를 확인해 주세요.');render();return;}previous=structuredClone(state);state=next;render();};td.append(input);tr.append(td);}const amount=document.createElement('td');amount.textContent=(item.qty*item.price).toLocaleString();tr.append(amount);const td=document.createElement('td');td.className='no-print';const del=document.createElement('button');del.textContent='×';del.className='delete';del.setAttribute('aria-label',item.name+' 삭제');del.onclick=()=>{previous=structuredClone(state);state.items.splice(i,1);render();};td.append(del);tr.append(td);$('rows').append(tr);});
 const t=totals(state);for(const k of ['supply','tax','total'])$(k).textContent=t[k].toLocaleString();$('basis').textContent='단가: 부가세 '+(state.vat==='included'?'포함':'별도')+' · 부가세 10% · 합계 기준 원 단위 반올림';syncPrint();persist();renderConversation();
}
for(const k of ['recipient','docno','date','valid','vat','notes','visitDate','phone'])$(k).onchange=()=>{previous=structuredClone(state);state[k]=$(k).value;render();};
function renderConversation(){
 const el=$('conversation');el.replaceChildren();
 for(const m of state.history||[]){const p=document.createElement('p');p.style.cssText='padding:12px;border-radius:10px;white-space:pre-wrap;background:'+(m.role==='user'?'#edf4ef':'#f5f5f5');p.textContent=(m.role==='user'?'나: ':'봉플레이: ')+m.content;el.append(p);}el.scrollTop=el.scrollHeight;
}
$('apply').onclick=async()=>{
 const message=$('message').value.trim();if(!message)return;
 if(location.protocol==='file:'){$('feedback').textContent='AI 견적은 실행 중인 서버에서 이용해 주세요: http://127.0.0.1:4207/forms/quotation.html';return;}
 const btn=$('apply');btn.disabled=true;btn.textContent='내용 확인 중…';
 try{
  const send=()=>fetch('/.netlify/functions/quotation-ai',{method:'POST',headers:{'Content-Type':'application/json','X-Quote-Code':sessionStorage.getItem('quote-access-code')||''},body:JSON.stringify({message,today:today(),state,draft:state.aiDraft||null,history:state.history||[]})});
  let res=await send();if(res.status===401){const code=prompt('견적 도우미 직원 접속코드를 입력해 주세요.');if(!code)throw Error('접속코드를 입력하면 이어서 작성할 수 있습니다.');sessionStorage.setItem('quote-access-code',code);res=await send();}
  const data=await res.json();if(!res.ok||!data.ok)throw Error(data.error||'AI 응답을 확인하지 못했습니다.');
  previous=structuredClone(state);const d=data.draft;
  state={...state,recipient:d.recipient,visitDate:d.visitDate,phone:d.phone,vat:d.vat,notes:d.notes,items:data.items,aiDraft:d,questions:data.questions,history:[...(state.history||[]),{role:'user',content:message},{role:'assistant',content:(data.questions.length?'확인된 내용은 초안에 반영했습니다.\n'+data.questions.join('\n'):data.reply)}].slice(-20)};
  render();renderConversation();$('feedback').textContent=data.questions.length?'확인할 내용을 답해 주세요. 아래 금액은 임시 계산입니다.':'견적을 반영했습니다. 인쇄 전에 내용을 확인해 주세요.';$('message').value='';
 }catch(e){$('feedback').textContent=e.message;}finally{btn.disabled=false;btn.textContent='보내기';}
};
$('undo').onclick=()=>{if(previous){[state,previous]=[previous,state];render();$('feedback').textContent='직전 상태로 되돌렸습니다.';}};
$('new').onclick=()=>{if(state.items.length&&!confirm('새 견적을 시작할까요? 필요한 견적은 파일로 저장해 주세요.'))return;previous=structuredClone(state);state=fresh();render();};
$('add').onclick=()=>{previous=structuredClone(state);state.items.push({id:'custom-'+Date.now(),name:'품목 입력',qty:1,price:0});render();};
$('print').onclick=()=>{if(state.questions?.length){alert('아직 확인할 내용이 있습니다. 대화에 답한 뒤 출력해 주세요.');return;}if((!state.recipient.trim()&&!state.aiDraft?.recipientOmitted)||!state.items.length){alert('수신처 또는 수신처 생략 의사와 품목을 확인해 주세요.');return;}syncPrint();window.print();};
window.addEventListener('beforeprint',syncPrint);
$('save').onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='봉플레이_견적_'+state.date+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
$('load').onchange=async e=>{try{const v=JSON.parse(await e.target.files[0].text());if(!validState(v))throw Error('올바른 견적 파일이 아닙니다.');previous=structuredClone(state);state=v;render();}catch(err){$('feedback').textContent=err.message;}};
render();
