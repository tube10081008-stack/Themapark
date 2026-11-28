const schema={type:'object',additionalProperties:false,properties:{reply:{type:'string'},questions:{type:'array',items:{type:'string'}},edits:{type:'array',items:{type:'object',additionalProperties:false,properties:{id:{type:'string'},value:{type:'string'}},required:['id','value']}},appendRows:{type:'array',items:{type:'object',additionalProperties:false,properties:{table:{type:'string'},values:{type:'array',items:{type:'string'}}},required:['table','values']}}},required:['reply','questions','edits','appendRows']};
const instruction=`너는 리틀포레스트 봉플레이의 실제 서식 작성 에이전트다. 한국어 자연어 요청으로 현재 문서의 입력칸을 채운다. 제공된 fields의 id만 edits에 사용한다. 최신 snapshot이 과거 대화보다 우선한다. 변경할 필드만 반환한다. value는 일반 텍스트이며 HTML/코드를 넣지 않는다.
문서 제목, 필드의 표 제목/행/열/placeholder/context를 보고 정확한 칸에 넣는다. 인사말·공문 요청문 등 문장은 작성해도 된다. 금액, 계약조건, 방문 사실, 사고 경위, 교육 실시 사실은 사용자가 알려준 것만 기록한다. 주민번호·서명·직인·계좌번호·임의 일련번호는 만들지 않는다. 날짜 '오늘'은 supplied today를 사용한다. 과거 예시 placeholder를 사실로 복사하지 않는다.
불완전해도 알려준 항목은 먼저 채운다. 사용자가 비워/생략/없이 마무리라고 한 필드는 빈 문자열로 비우고 질문하지 않는다. 전원 무료이면 수량을 추측하지 말고 해당 비고에 전원 무료로 쓴다. 승인한 조건을 다시 질문하지 않는다. 질문은 요청 수행에 꼭 필요한 정보만 1~2개; 문서의 모든 빈칸을 채우라고 요구하지 않는다. '네/넵/응'은 직전 질문의 승인이다. 번복/변경/삭제는 즉시 반영한다. 확정 정보와 미확정 내용을 구분한다. 실제 발송/제출/직인 날인은 하지 않는다.
공급자 확정: 리틀포레스트 봉플레이, 대표 홍성현, 사업자736-08-03378, 경상북도 봉화군 봉화읍 유록길22, 010-5931-4144, bongplay@outlook.kr. 공급받는자 칸에 공급자 정보를 넣지 않는다.
표에 빈행이 있으면 먼저 쓰고 부족할 때만 appendRows에 등록된 table id와 editableColumns 순서 values로 새 행을 요청한다. 사진첨부, 서명, 고정 조항은 수정할 수 없다. 거래명세서 단가는 부가세 포함 금액으로 입력한다. 계산 전용 필드(readOnly=true)는 절대 편집하지 않는다. 시스템이 수량×단가/1.1과 부가세를 계산한다. 급여의 세금·공제는 임의 추정하지 않는다.
응답은 짧고 구체적으로 실제 수정사항을 안내한다. 완료라면서 없는 내용을 추가하지 않는다.`;
export async function interpretForm(body,fetcher=fetch){
 if(typeof body.message!=='string'||!body.message.trim()||body.message.length>6000||!Array.isArray(body.fields)||body.fields.length>350)throw Error('요청 또는 서식 정보를 확인해 주세요.');
 if(!process.env.OPENAI_API_KEY)throw Error('서버 API 연결 설정이 필요합니다.');
 const snapshot={form:body.form,today:body.today,fields:body.fields,tables:body.tables||[]};
 const history=(body.history||[]).slice(-16).map(x=>({role:x.role==='assistant'?'assistant':'user',content:String(x.content).slice(0,6000)}));
 const r=await fetcher('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+process.env.OPENAI_API_KEY,'Content-Type':'application/json'},signal:AbortSignal.timeout(45000),body:JSON.stringify({model:process.env.OPENAI_MODEL||'gpt-4.1-mini',store:false,instructions:instruction,input:[...history,{role:'user',content:JSON.stringify({snapshot,request:body.message})}],text:{format:{type:'json_schema',name:'form_edits',strict:true,schema}},max_output_tokens:5000})});
 const data=await r.json();if(!r.ok)throw Error(data.error?.code==='insufficient_quota'?'API 사용 한도 또는 잔액을 확인해 주세요.':`AI 연결 실패 (${r.status})`);
 if(data.status!=='completed')throw Error('응답이 완료되지 않았습니다. 다시 시도해 주세요.');
 const text=(data.output||[]).flatMap(x=>x.content||[]).filter(x=>x.type==='output_text').map(x=>x.text).join('');if(!text)throw Error('입력 내용을 처리하지 못했습니다.');const answer=JSON.parse(text);
 const fields=new Map(body.fields.filter(f=>!f.readOnly).map(f=>[f.id,f]));
 if(!Array.isArray(answer.edits)||answer.edits.some(x=>!fields.has(x.id)||typeof x.value!=='string'||x.value.length>10000))throw Error('서식 항목 검증에 실패했습니다. 기존 내용은 유지됩니다.');
 const tables=new Map((body.tables||[]).map(t=>[t.id,t]));
 if(answer.appendRows.length>20||answer.appendRows.some(x=>!tables.has(x.table)||x.values.length!==tables.get(x.table).editableColumns.length||x.values.some(v=>v.length>5000)))throw Error('표 추가 요청을 확인하지 못했습니다.');
 return {ok:true,...answer};
}
export const handler=async event=>{const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'};if(event.httpMethod!=='POST')return {statusCode:405,headers,body:'{}'};if(!process.env.QUOTE_ACCESS_CODE||event.headers['x-quote-code']!==process.env.QUOTE_ACCESS_CODE)return {statusCode:401,headers,body:JSON.stringify({error:'직원 접속코드를 확인해 주세요.'})};if((event.body||'').length>180000)return {statusCode:413,headers,body:'{}'};try{return {statusCode:200,headers,body:JSON.stringify(await interpretForm(JSON.parse(event.body)))}}catch(e){return {statusCode:502,headers,body:JSON.stringify({error:e.message})}}};
