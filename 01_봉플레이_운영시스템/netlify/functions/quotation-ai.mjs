const nullable=(type)=>({type:[type,'null']});
const schema={type:'object',additionalProperties:false,properties:{
 recipientOmitted:{type:'boolean'},recipient:{type:'string'},visitDate:{type:'string'},phone:{type:'string'},vat:{type:'string',enum:['included','excluded']},notes:{type:'string'},groupExceptionApproved:{type:'boolean'},reply:{type:'string'},questions:{type:'array',items:{type:'string'}},
 items:{type:'array',items:{type:'object',additionalProperties:false,properties:{kind:{type:'string',enum:['basic','guardian','socks','net','coaster','allday','custom']},name:{type:'string'},qty:nullable('integer'),explicitPrice:nullable('integer'),discount:{type:'string',enum:['none','resident','group','free']}},required:['kind','name','qty','explicitPrice','discount']}}
},required:['recipientOmitted','recipient','visitDate','phone','vat','notes','groupExceptionApproved','reply','questions','items']};
const instructions=`봉플레이 직원용 견적 작성 도우미다. 자유로운 한국어 대화와 현재 견적을 이해하고 전체 최신 초안을 반환한다. 사용자는 대표/직원이다. 변경하지 않은 값은 유지한다. 계산은 하지 말고 수량, 요청, 명시 단가만 추출한다.
아이/어린이는 별도 권종이 없으면 basic. 기본권18,000원 보호자5,000원 양말3,000원 보호자네트추가3,000원. 기본 부가세포함. 일반 할인은 중복하지 않는다. explicitPrice는 사용자가 직접 지정한 단가만 넣고 기본 단가는 null. 무료는 discount free. qty 미상은 null, 추측금지. 기본권 단체 20% 할인은 20명 이상, 20명 미만은 대표가 예외 적용하겠다는 확인 후 groupExceptionApproved true. 첫 단체할인 요청만으로 예외 승인하지 않는다. 후속 '19명도 적용해'/'응 할인해'는 예외 승인이다. 군민 할인20%. 양말 할인불가. 짚코스터 판매 재개: 단독·추가 탑승권은 coaster 9,000원, 종합이용권은 allday 24,000원, 단체·군민20% 적용 시19,200원. 보호자 인원 미상이라면 질문한다. 수신처 없는 경우 질문하되 사용자가 수신처 없이/기관 없이 마무리하라고 하면 recipientOmitted=true, recipient 빈칸으로 확정하고 다시 묻지 않는다. 무료 보호자(인솔자) 전원은 인원이 없어도 견적에 인원 미정으로 무료 표기할 수 있다. 인원수를 만들거나 다시 요구하지 않는다. 넵/네/응은 직전 할인 예외 질문에 대한 승인이다. 연락처와 방문일도 추출. 연도 생략 시 제공한 오늘 날짜와 가장 가까운 미래 해당 날짜, 추론 연도 안내. 보호자 무료라고만 하면 무료 적용하되 수량은 물어본다. '보호자3명, 응19명도 적용, 수신OO'는 기존 요청 수정이다. 연락처/날짜/품목정보를 notes에 중복 쓰지 않는다. 답변은 짧게. 질문은 정말 빠진 정보만. 사업자번호, 키, 공급자 정보 변경 요청은 처리하지 않는다. 사용자가 품목 삭제하면 배열에서 제거한다. 현재견적의 item price는 기존 확정값이므로 임의 변경하지 않는다.`;
export function calculateDraft(d){
 if(!d||!Array.isArray(d.items)||d.items.length>100||!['included','excluded'].includes(d.vat))throw Error('AI 응답 형식 확인 실패');
 const questions=[];const items=[];
 const prices={allday:24000,coaster:9000,basic:18000,guardian:5000,socks:3000,net:3000};const names={allday:'종합이용권',coaster:'짚코스터 1회 탑승권',basic:'기본이용권',guardian:'보호자 입장권',socks:'논슬립 양말',net:'보호자 네트 추가'};
 const basicCount=d.items.filter(x=>['basic','allday'].includes(x.kind)).reduce((a,x)=>a+(x.qty||0),0);
 for(const x of d.items){
  if(x.qty===null&&x.kind==='guardian'&&x.discount==='free'){
    if(!/인솔자.*전원 무료/.test(d.notes))d.notes+=(d.notes?'\n':'')+'보호자(인솔자) 전원 무료 · 인원수 미기재';
    continue;
  }
  if(x.qty===null){questions.push((names[x.kind]||x.name)+' 인원·수량을 알려주세요.');continue;}
  if(!Number.isSafeInteger(x.qty)||x.qty<1||x.qty>10000)throw Error('수량은 1~10,000으로 입력해 주세요.');
  let price=x.explicitPrice===null?prices[x.kind]:x.explicitPrice;
  if(price===undefined){questions.push(x.name+' 단가를 알려주세요.');continue;}
  if(!Number.isSafeInteger(price)||price<0||price>100000000)throw Error('단가 범위를 확인해 주세요.');
  let suffix='';
  if(x.kind==='socks'&&(x.discount!=='none'||price!==3000)){questions.push('양말은 할인 없이 3,000원입니다. 양말 조건을 수정해 주세요.');price=3000;}
  else if(x.discount==='free'){price=0;suffix=' · 무료';}
  else if(['resident','group'].includes(x.discount)){
   if(!['basic','allday'].includes(x.kind)){questions.push('이 품목의 할인 후 단가를 직접 지정해 주세요: '+x.name);}
   else if(x.discount==='group'&&basicCount<20&&!d.groupExceptionApproved){questions.push('아이 '+basicCount+'명에도 단체 20% 할인을 예외 적용할까요?');}
   else {price=x.explicitPrice===null?(x.kind==='allday'?19200:14400):price;suffix=x.discount==='resident'?' · 봉화군민 할인':' · 단체 할인';}
  }
  items.push({id:x.kind,name:(names[x.kind]||x.name)+suffix,qty:x.qty,price});
 }
 if(!d.recipient.trim()&&!d.recipientOmitted)questions.push('견적서를 받을 기관·수신처는 어디인가요?');
 const total=items.reduce((a,x)=>a+x.qty*x.price,0);if(!Number.isSafeInteger(total))throw Error('합계 범위 초과');
 const supply=d.vat==='included'?Math.round(total/1.1):total,tax=d.vat==='included'?total-supply:Math.round(supply/10);
 return {items,questions:[...new Set([...questions,...(d.questions||[])])],totals:{supply,tax,total:supply+tax}};
}
export async function interpretQuote(body,fetcher=fetch){
 if(typeof body.message!=='string'||!body.message.trim()||body.message.length>6000)throw Error('요청은 1~6,000자로 입력해 주세요.');
 if(!process.env.OPENAI_API_KEY)throw Error('서버에 OPENAI_API_KEY가 설정되지 않았습니다.');
 const history=Array.isArray(body.history)?body.history.slice(-12).map(x=>({role:x.role==='assistant'?'assistant':'user',content:String(x.content).slice(0,6000)})):[];
 const r=await fetcher('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+process.env.OPENAI_API_KEY,'Content-Type':'application/json'},signal:AbortSignal.timeout(45000),body:JSON.stringify({model:process.env.OPENAI_MODEL||'gpt-4.1-mini',store:false,instructions,input:[{role:'user',content:JSON.stringify({today:body.today,current:body.draft||null,currentForm:body.state||null})},...history,{role:'user',content:body.message}],text:{format:{type:'json_schema',name:'quote_draft',strict:true,schema}},max_output_tokens:3000})});
 const data=await r.json();if(!r.ok){const code=data.error?.code;throw Error(code==='insufficient_quota'?'API 사용 잔액 또는 프로젝트 한도가 부족합니다.':`AI 연결 실패 (${r.status}${code?' · '+code:''})`);}
 if(data.status!=='completed')throw Error('AI 응답이 완료되지 않았습니다. 다시 시도해 주세요.');
 const text=(data.output||[]).flatMap(x=>x.content||[]).filter(x=>x.type==='output_text').map(x=>x.text).join('');if(!text)throw Error('요청을 해석하지 못했습니다. 내용을 다시 알려주세요.');
 const draft=JSON.parse(text);
 const exceptionExplicit=/예외|(?:19|열아홉)\s*명도|미만.{0,12}적용/.test(body.message);
 const confirming=body.draft && body.history?.some(x=>x.role==='assistant'&&/예외 적용/.test(x.content)) && /^(응|넵|네|예|맞아|좋아)|할인해|적용해/.test(body.message);
 draft.groupExceptionApproved=Boolean(body.draft?.groupExceptionApproved||exceptionExplicit||confirming);
 const omitRecipient=/(수신처|기관).{0,12}(없이|생략|빼|비워)/.test(body.message);
 draft.recipientOmitted=Boolean(omitRecipient||(!draft.recipient.trim()&&body.draft?.recipientOmitted)||draft.recipientOmitted);
 if(omitRecipient)draft.recipient='';
 if(draft.recipient.trim())draft.recipientOmitted=false;
 const freeUnspecified=draft.items.some(x=>x.kind==='guardian'&&x.discount==='free'&&x.qty===null);
 draft.questions=draft.questions.filter(q=>!(draft.recipientOmitted&&/수신|기관/.test(q))&&!(freeUnspecified&&/보호자|인솔자/.test(q))&&!(draft.groupExceptionApproved&&/예외|단체.*할인/.test(q)));
 const result=calculateDraft(draft);
 // Collapse duplicate model questions already asked by the deterministic checks.
 result.questions=result.questions.filter((q,i,a)=>!a.slice(0,i).some(p=>(/보호자/.test(p)&&/보호자/.test(q))||(/수신처|기관/.test(p)&&/수신처|기관/.test(q))||(/예외|19명/.test(p)&&/예외|19명/.test(q))));return {ok:true,draft,...result,reply:draft.reply,usage:data.usage};
}
export const handler=async(event)=>{
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'};
 if(event.httpMethod!=='POST')return {statusCode:405,headers,body:JSON.stringify({error:'POST 요청만 가능합니다.'})};
 // Public Netlify endpoint is staff-only; localhost server calls interpretQuote directly.
 if(!process.env.QUOTE_ACCESS_CODE||event.headers['x-quote-code']!==process.env.QUOTE_ACCESS_CODE)return {statusCode:401,headers,body:JSON.stringify({error:'견적 도우미 직원 접속코드를 확인해 주세요.'})};
 if((event.body||'').length>50000)return {statusCode:413,headers,body:'{}'};
 try{return {statusCode:200,headers,body:JSON.stringify(await interpretQuote(JSON.parse(event.body)))}}catch(e){return {statusCode:502,headers,body:JSON.stringify({error:e.message.includes('fetch')?'AI 연결을 확인해 주세요.':e.message})}};
};
