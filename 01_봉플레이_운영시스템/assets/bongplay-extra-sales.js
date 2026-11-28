(function(g){
'use strict';
const KEY='bongplay_extra_sale_pending_v1';
let dialog,teams=[],selected=null,cart={},busy=false,pending=null;
const $=id=>document.getElementById(id),fmt=n=>Number(n).toLocaleString('ko-KR');
const day=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul'}).format(new Date());
let group='전체';
const products=()=>Object.values(BongplayID.PRODUCTS).filter(p=>p.id==='addon_net_challenge'||p.category==='fnb');
function message(t){$('extraMessage').textContent=t;}
function init(){
 if(dialog)return;
 const css=document.createElement('style');css.textContent='#extraSaleDialog{width:min(800px,96vw);max-height:92dvh;overflow:auto;background:#0f172a;color:#fff;border:1px solid #475569;border-radius:20px;padding:24px}#extraSaleDialog::backdrop{background:#000b}#extraSaleDialog button,#extraSaleDialog input,#extraSaleDialog select{padding:12px;border-radius:10px;border:1px solid #64748b;background:#1e293b;color:#fff;font:inherit}#extraSaleDialog button:disabled{opacity:.5}#extraSaleDialog .extraRow{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 0;border-bottom:1px solid #334155}#extraSaleDialog .extraGrid{display:grid;gap:10px;grid-template-columns:1fr 1fr}#extraSaleDialog input{min-width:0;width:100%}@media(max-width:500px){#extraSaleDialog{padding:16px}.extraRow{flex-wrap:wrap}}';document.head.append(css);
 dialog=document.createElement('dialog');dialog.id='extraSaleDialog';dialog.innerHTML=`<div class="extraRow"><h2 style="font-size:22px;font-weight:800">추가 이용·매점 결제</h2><button id="extraClose">닫기</button></div><p>기존 입장 고객에 연결합니다. 인원과 이용 종료시간은 바뀌지 않습니다.</p><div class="extraGrid"><input id="extraPhone" inputmode="numeric" maxlength="4" placeholder="휴대전화 뒷번호 4자리" aria-label="휴대전화 뒷번호"><button id="extraSearch">고객 찾기</button></div><div id="extraTeams"></div><p id="extraSelected"></p><div id="extraCategories" style="display:flex;flex-wrap:wrap;gap:8px;margin:12px 0"></div><div id="extraProducts" style="max-height:38dvh;overflow:auto"></div><div class="extraGrid" style="margin-top:16px"><select id="extraMethod" aria-label="결제수단"><option value="bank_transfer">계좌이체</option><option value="cash">현금</option><option value="card">카드</option></select><input id="extraApproval" placeholder="카드 승인번호" aria-label="카드 승인번호"></div><p style="font-size:24px;font-weight:800;margin:16px 0" id="extraTotal"></p><p>단말기·계좌에서 실제 수납을 확인한 뒤 기록해 주세요. 키오스크에서 이미 결제한 금액을 다시 기록하지 마세요.</p><button id="extraSave" style="width:100%;background:#047857;font-weight:800">수납 완료 · 추가 매출 기록</button><p id="extraMessage" role="status" style="margin-top:12px;white-space:pre-wrap"></p>`;document.body.append(dialog);
 $('extraClose').onclick=()=>{if(!busy)dialog.close();};dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 $('extraSearch').onclick=search;$('extraPhone').onkeydown=e=>{if(e.key==='Enter')search();};$('extraSave').onclick=save;
}
function render(){
 $('extraCategories').replaceChildren();
 for(const name of ['전체','추가 이용','음료','과자','젤리·사탕']){const b=document.createElement('button');b.textContent=name;b.setAttribute('aria-pressed',String(group===name));if(group===name)b.style.background='#047857';b.onclick=()=>{group=name;render();};$('extraCategories').append(b);}
 $('extraProducts').replaceChildren();
 products().filter(p=>group==='전체'||(p.id==='addon_net_challenge'?'추가 이용':p.shop_group||'음료')===group).forEach(p=>{const row=document.createElement('div');row.className='extraRow';const name=document.createElement('span');name.textContent=p.name+' · '+fmt(p.list_price)+'원';row.append(name);const controls=document.createElement('span');for(const delta of [-1,1]){const btn=document.createElement('button');btn.textContent=delta<0?'−':'+';btn.setAttribute('aria-label',p.name+(delta<0?' 줄이기':' 추가'));btn.disabled=busy||!!pending;btn.onclick=()=>{cart[p.id]=Math.max(0,Math.min(99,(cart[p.id]||0)+delta));render();};if(delta===1){const qty=document.createElement('span');qty.textContent=' '+(cart[p.id]||0)+' ';qty.style.padding='12px';controls.append(qty);}controls.append(btn);}row.append(controls);$('extraProducts').append(row);});
 $('extraTotal').textContent='합계 '+fmt(products().reduce((s,p)=>s+p.list_price*(cart[p.id]||0),0))+'원 · '+products().reduce((s,p)=>s+(cart[p.id]||0),0)+'개';
 $('extraSelected').textContent=selected?'선택 고객: '+(selected.formatted_queue_number||selected.queue_label||'입장 고객')+' · 뒷번호 '+(selected.phone_last4||selected.last4||'')+' · '+(selected.party_total||selected.ticket_count||0)+'명':'고객을 찾아 해당 팀을 선택해 주세요.';
 for(const id of ['extraPhone','extraSearch','extraMethod','extraApproval'])$(id).disabled=busy||!!pending;
 $('extraSave').disabled=busy;$('extraSave').textContent=pending?'기존 주문 저장 재확인 (다시 수납하지 마세요)':'수납 완료 · 추가 매출 기록';
}
function search(){
 if(pending||busy)return;const last4=$('extraPhone').value.replace(/\D/g,'');if(last4.length!==4){message('뒷번호 4자리를 입력해 주세요.');return;}
 teams=BongplayID.findStayTeamsByPhoneLast4(last4,day(),true).matches;selected=null;$('extraTeams').replaceChildren();
 teams.forEach(t=>{const btn=document.createElement('button');btn.textContent=(t.formatted_queue_number||t.queue_label||'고객')+' · '+(t.party_total||t.ticket_count||0)+'명 · 입장 '+(t.entry_time||'')+' · '+(t.inside_count===0?'퇴장':'입장');btn.onclick=()=>{if(!pending&&!busy){selected=t;render();message('고객을 선택했습니다. 품목과 수량을 선택해 주세요.');}};$('extraTeams').append(btn);});message(teams.length?'대기번호·인원·입장 시각을 확인하고 팀을 선택해 주세요.':'일치하는 입장 고객이 없습니다.');render();
}
async function save(){
 if(busy)return;
 try{
  if(!pending){
   if(!selected)throw Error('추가 주문을 연결할 고객을 선택해 주세요.');
   if(cart.addon_net_challenge && !BongplayID.findStayTeamsByPhoneLast4(selected.phone_last4||selected.last4,day(),false).matches.some(t=>(t.consent_id||t.entry_id)===(selected.consent_id||selected.entry_id)))throw Error('네트 추가는 현재 입장 중인 고객에게만 적용할 수 있습니다.');
   const items=products().filter(p=>cart[p.id]>0).map(p=>({product_id:p.id,quantity:cart[p.id],list_price:p.list_price,discount_amount:0}));if(!items.length)throw Error('품목을 하나 이상 선택해 주세요.');
   const method=$('extraMethod').value,approval=$('extraApproval').value.trim();if(method==='card'&&!approval)throw Error('카드 단말기의 승인번호를 입력해 주세요.');
   const staff=BongplaySite.defaultManager();
   pending={params:{order_id:BongplayID.generateOrderId(new Date()),consent_id:selected.consent_id||null,visit_id:selected.visit_id||selected.consent_id||null,sales_channel:'pos_counter',staff_id:staff.id||staff.staff_id,payment_method:method,approval_no:approval||null,items},selected,cart:{...cart}};
   localStorage.setItem(KEY,JSON.stringify(pending));
  }
  busy=true;render();message('추가 매출을 저장하고 있습니다…');
  const order=BongplayID.createOrder(pending.params);if(!order.success)throw Error(order.message||'주문을 저장하지 못했습니다.');
  const result=await order.savePromise;
  if(!result.ok){message('로컬 기록은 보관되어 있습니다. 서버 저장을 아직 확인하지 못했습니다. 다시 수납하지 말고 저장 재확인 버튼을 눌러 주세요.');return;}
  localStorage.removeItem(KEY);pending=null;cart={};message('추가 매출 '+fmt(order.total_amount)+'원 저장 완료. 기존 고객에 연결되었으며 입장 인원은 변하지 않습니다.');
  g.dispatchEvent(new Event('bongplay-extra-sale'));if(g.BongplayFinance)g.BongplayFinance.reconcile();
 }catch(e){message(e.message||String(e));}finally{busy=false;render();}
}
function open(){init();if(!dialog.open){try{pending=JSON.parse(localStorage.getItem(KEY)||'null');}catch{pending=null;}if(pending){selected=pending.selected;cart=pending.cart;$('extraMethod').value=pending.params.payment_method;message('저장 확인이 남은 주문입니다. 다시 수납하지 말고 저장을 재확인해 주세요.');}else{selected=null;cart={};$('extraTeams').replaceChildren();message('');}render();dialog.showModal();}}
g.BongplayExtraSales={open};
})(window);
