(function(g){
'use strict';
const START='2026-11-27', KEY='bongtteurak_actual_records_v4';
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))||f;}catch{return f;}};
function fromClosing(c,existing){
 const raw=typeof c.raw_payload==='string'?JSON.parse(c.raw_payload):c.raw_payload||c;
 const sys=raw.system;
 if(!c.date || !(c.is_locked||raw.is_locked) || !sys || sys.linked!==true) return existing||null;
 const record=Object.assign({date:c.date,opMode:'weekday',targetRevenue:0,targetVisitors:0,child:0,adult:0,group:0,isSafe:true,channels:{}},existing||{});
 const sum=(Number(sys.cash)||0)+(Number(sys.card)||0)+(Number(sys.voucher)||0)+(Number(sys.youth)||0)+(Number(sys.transfer)||0);
 const external=Number(record.channels?._external_kiosk?.net_revenue)||0;
 record.ticketRevenue=Number(sys.ticketRevenue)||0;
 record.extraRevenue=sum-record.ticketRevenue+external;
 record.totalRevenue=sum+external;
 record.dataSource='closing_ledger';
 if(raw.total_visitors!=null && Number.isFinite(Number(raw.total_visitors)))record.totalVisitors=Number(raw.total_visitors);
 else if(g.BongplayID?.getDailyAttendance){const a=g.BongplayID.getDailyAttendance(c.date);if(Number.isFinite(a.issuedVis) && (a.issuedVis>0 || !Number.isFinite(record.totalVisitors)))record.totalVisitors=a.issuedVis;}
 if(!Number.isFinite(record.totalVisitors))record.totalVisitors=0;
 return record;
}
function dailyMetrics(date,record){
 const orders=g.BongplayID?.getOrdersByDate?.(date)||[];
 const attendance=g.BongplayID?.getDailyAttendance?.(date);
 const liveRevenue=orders.reduce((sum,o)=>sum+(o.items||[]).reduce((n,i)=>n+(Number(i.paid_amount)||0),0),0);
 const revenue=orders.length?liveRevenue+(Number(record?.channels?._external_kiosk?.net_revenue)||0):Number(record?.totalRevenue)||0;
 const visitors=Number(attendance?.issuedVis)>0?Number(attendance.issuedVis):Number(record?.totalVisitors)||0;
 return {revenue,visitors,arpu:visitors>0?Math.round(revenue/visitors):null};
}
function reconcile(){
 const stored=read(KEY,[]), byDate=new Map(stored.map(r=>[r.date,r]));
 const history=read('bongplay_closing_records_history',[]);
 const local=read('bongplay_closing_board_data',null);
 for(const c of [...history,...(local?[local]:[])]){try{const r=fromClosing(c,byDate.get(c.date));if(r)byDate.set(r.date,r);}catch(e){console.warn('마감 집계 형식 확인 필요',c.date);}}
 const all=[...byDate.values()];const before=all.filter(r=>r.date<START);
 if(before.length){const archived=read('bongplay_preopening_sales_archive',[]);const archiveMap=new Map([...archived,...before].map(r=>[r.date,r]));localStorage.setItem('bongplay_preopening_sales_archive',JSON.stringify([...archiveMap.values()]));}
 const rows=all.filter(r=>r.date>=START).sort((a,b)=>b.date.localeCompare(a.date));localStorage.setItem(KEY,JSON.stringify(rows));
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul'}).format(new Date());const r=rows.find(r=>r.date===today);
 const dash={date:today,todayRevenue:r?.totalRevenue||0,todayVisitors:r?.totalVisitors||0,monthRevenue:rows.filter(r=>r.date.slice(0,7)===today.slice(0,7)).reduce((s,r)=>s+(Number(r.totalRevenue)||0),0)};
 for(const k of ['bongplay_dashboard_data','bongtteurak_dashboard_data'])localStorage.setItem(k,JSON.stringify(dash));
 return rows;
}
async function saveClosingSummary(c){
 const records=reconcile();const r=records.find(r=>r.date===c.date)||fromClosing(c,null);if(!r||r.date<START)return {ok:true,archived:true};
 return g.BongplaySync.upsert('sales_records',{id:r.date,date:r.date,site_id:'bongplay_bonghwa',op_mode:r.opMode,target_revenue:r.targetRevenue,target_visitors:r.targetVisitors,child:r.child,adult:r.adult,group:r.group,ticket_revenue:r.ticketRevenue,extra_revenue:r.extraRevenue,total_visitors:r.totalVisitors,total_revenue:r.totalRevenue,is_safe:r.isSafe,channels:r.channels,data_source:r.dataSource});
}
g.BongplayFinance={startDate:START,reconcile,fromClosing,saveClosingSummary,dailyMetrics};
try{reconcile();}catch(e){console.warn('운영 실적 초기화 확인 필요');}
})(window);
