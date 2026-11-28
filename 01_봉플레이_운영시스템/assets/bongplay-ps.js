// 2026-10-31 대표 승인. 시뮬레이션용이며 실제 권리대장을 변경하지 않는다.
(function(root){
 function rights(bongMonths,replayceMonths,status='active'){
  if(!Number.isInteger(bongMonths)||!Number.isInteger(replayceMonths)||bongMonths<0||replayceMonths<0||bongMonths>replayceMonths) return {error:'봉플레이 인정 개월 수는 리플레이스 재직 개월 수 이하여야 합니다. 완료한 개월 수를 입력하세요.'};
  const acquired=.07+.08*Math.min(bongMonths,24)/24;
  if(status==='other') return {acquired,rate:null,message:'비자발적 퇴사 등 기타 종료는 별도 약정 확인 필요'};
  const rate=status==='voluntary'&&replayceMonths<48?0:acquired;
  return {acquired,rate,message:status==='voluntary'?(replayceMonths>=48?'취득분 유지 · 추가 취득 중단':'48개월 미만 자발적 퇴사 · 취득권리 소멸'):(replayceMonths>=48?'자발적 퇴사 후에도 취득분 유지 가능':'재직 중 유효 · 48개월 전 자발적 퇴사 시 소멸')};
 }
 root.BongplayPs={rights};
 if(typeof module!=='undefined') module.exports=root.BongplayPs;
})(typeof globalThis!=='undefined'?globalThis:this);
