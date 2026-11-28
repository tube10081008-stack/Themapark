(() => {
 // Disabled until the matching DB migration has been installed and checked.
 const enabled=window.BONGPLAY_JOURNEY_ENABLED===true;
 let session=crypto.randomUUID(),seq=0;
 const allowed=new Set(['phone','region','adult','count','Birth','Height','Weight','terms','sign','submitted']);
 window.BongplayJourney={reset(){session=crypto.randomUUID();seq=0},record(step){
  if(!enabled||!allowed.has(step)||seq>=100||!window.BongplaySync)return;
  const n=++seq;
  // No input values, phone numbers, birth dates, signatures, URL or visit identifiers.
  Promise.resolve(window.BongplaySync.rpc('record_intake_step',{p_session:session,p_seq:n,p_step:step})).catch(()=>{});
 }};
})();
