/* 봉플레이 연간 운영계획. 판매구성은 확정 실적이 아닌 계획 가정이다. */
function bongSeasonPlan(year) {
  const seasons=[
    {name:'성수기',months:[7,8],share:.40},
    {name:'준성수기',months:[4,5,6,9,10],share:.35},
    {name:'비수기',months:[1,2,3,11,12],share:.25}
  ];
  const arpu=14000; // 대표 확정 예상 객단가
  for(const s of seasons){
    s.days=0; s.weekdays=0; s.weekends=0;
    for(const m of s.months)for(let day=1;day<=new Date(year,m,0).getDate();day++){
      const w=new Date(year,m-1,day).getDay();if(w===4)continue;
      s.days++; if(w===0||w===6)s.weekends++;else s.weekdays++;
    }

  }
  const visitors=Math.ceil(228900000/(arpu*.97));
  // 기존 계획의 평일 30 : 주말 148 방문 비중을 사용. 금요일은 평일, 목요일 휴무.
  for(const s of seasons){
    const unit=visitors*s.share/(s.weekdays*30+s.weekends*148);
    s.weekdayDaily=Math.ceil(unit*30);s.weekendDaily=Math.ceil(unit*148);
    s.daily=Math.ceil(visitors*s.share/s.days);
  }
  return {arpu,visitors,seasons};
}
function bongTodayPlan(now=new Date()){
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric',month:'numeric',day:'numeric'}).formatToParts(now);
  const n=k=>Number(parts.find(x=>x.type===k).value);
  const w=new Date(n('year'),n('month')-1,n('day')).getDay();
  const plan=bongSeasonPlan(n('year')),season=plan.seasons.find(s=>s.months.includes(n('month')));
  const dayType=w===4?'closed':w===0||w===6?'weekend':'weekday';
  const dayGoal=dayType==='closed'?0:dayType==='weekend'?season.weekendDaily:season.weekdayDaily;
  return {...plan,season,dayType,dayGoal,revGoal:dayGoal*plan.arpu};
}
function bongPlanText(count){
  const p=bongTodayPlan(),fmt=n=>Math.round(n).toLocaleString('ko-KR');
  return '예상 객단가 '+fmt(p.arpu)+'원 · 연간 손익분기 '+fmt(p.visitors)+'명 | '+p.seasons.map(s=>s.name+' 평일 '+s.weekdayDaily+'명 / 주말 '+s.weekendDaily+'명 ('+s.days+'일)').join(' · ')+(count==null?'':p.dayGoal?' | 오늘 '+count+' / '+p.dayGoal+'명 · 방문 목표 '+fmt(count/p.dayGoal*100)+'%':' | 목요일 정기휴무');
}

function bongPeriodGoal(start,end){
 let visitors=0,revenue=0,days=0;
 for(let t=Date.parse(start+'T12:00:00+09:00');t<=Date.parse(end+'T12:00:00+09:00');t+=86400000){
  const g=bongTodayPlan(new Date(t));visitors+=g.dayGoal;revenue+=g.revGoal;if(g.dayGoal)days++;
 }
 return {visitors,revenue,days};
}
