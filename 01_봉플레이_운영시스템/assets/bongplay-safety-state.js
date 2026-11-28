(function(g) {
  'use strict';
  const time = v => { const n = Date.parse(v || ''); return Number.isFinite(n) ? n : 0; };
  function compare(a,b) {
    return time(b.audit_at || b.date) - time(a.audit_at || a.date) ||
      time(b.updated_at || b.timestamp) - time(a.updated_at || a.timestamp) ||
      String(b.id || '').localeCompare(String(a.id || ''));
  }
  function passed(rows) {
    if (!Array.isArray(rows) || !rows.length) return false;
    const latest = new Map();
    rows.slice().sort(compare).forEach(r => { const f=r.facility_id || 'all_facilities'; if(!latest.has(f)) latest.set(f,r); });
    return Array.from(latest.values()).every(r => ['pass','passed'].includes(String(r.decision || '').toLowerCase()));
  }
  g.BongplaySafetyState = {compare, passed};
})(typeof window !== 'undefined' ? window : globalThis);
