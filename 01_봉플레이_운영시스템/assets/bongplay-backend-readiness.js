(function (global) {
  'use strict';
  const required = ['verify_visit_guardian_last4', 'confirm_visit_entry', 'search_visit_entries',
    'get_visit_entry', 'return_visit_wristbands', 'get_visit_occupancy'];
  async function check(fetcher) {
    const cfg = global.BongplaySync && global.BongplaySync.getConfig();
    if (!cfg || !cfg.url || !cfg.key) return {ok:false, reason:'unconfigured'};
    try {
      // Empty staff credentials are rejected before reads/writes by every entry RPC.
      // Public clients cannot query OpenAPI on this project. Never send staff secrets here.
      const args = {
        verify_visit_guardian_last4:{p_queue_id:'',p_last4:''},
        confirm_visit_entry:{p_queue_id:'',p_order_id:'',p_ticket_ids:[],p_request_id:''},
        search_visit_entries:{},get_visit_entry:{p_entry_id:''},
        return_visit_wristbands:{p_entry_id:''},get_visit_occupancy:{}
      };
      const results = await Promise.all(required.map(async name => {
        const response = await (fetcher || global.fetch)(cfg.url.replace(/\/+$/, '') + '/rest/v1/rpc/'+name, {
          method:'POST', headers:{apikey:cfg.key,Authorization:'Bearer '+cfg.key,'Content-Type':'application/json'},
          body:JSON.stringify(Object.assign({p_access_code:''},args[name])),
          cache:'no-store',signal:AbortSignal.timeout(8000)
        });
        if(!response.ok) return false;
        const result=await response.json();
        return result.ok===false && result.error==='UNAUTHORIZED_STAFF';
      }));
      const missing = required.filter((name,index)=>!results[index]);
      return {ok:missing.length===0, missing, reason:missing.length?'missing_contract':null};
    } catch (_) { return {ok:false, reason:'network'}; }
  }
  global.BongplayBackendReadiness = {check, required};
})(window);
