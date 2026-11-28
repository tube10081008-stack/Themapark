(function(global) {
  'use strict';
  async function readDay(sync, date, site) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Error('마감 날짜를 확인하세요.');
    if (!sync || !sync.isConfigured() || !site) throw Error('서버 연결을 확인하세요.');
    if ((await sync.getPendingCount()) !== 0) throw Error('미전송 기록을 모두 전송한 뒤 마감하세요.');
    const start = new Date(date + 'T00:00:00+09:00');
    if (!Number.isFinite(start.getTime())) throw Error('잘못된 날짜입니다.');
    const end = new Date(start.getTime() + 86400000);
    async function pages(table, field, pk) {
      const rows = [], seen = new Set();
      for (let offset = 0; offset <= 20000;) {
        const q = '?select=*&site_id=eq.' + encodeURIComponent(site) + '&' + field + '=gte.' + encodeURIComponent(start.toISOString()) + '&' + field + '=lt.' + encodeURIComponent(end.toISOString()) + '&order=' + pk + '.asc&limit=500&offset=' + offset;
        let timer;
        const r = await Promise.race([sync.select(table, q), new Promise((_, reject) => { timer = setTimeout(() => reject(Error('서버 조회 시간 초과')), 15000); })]).finally(() => clearTimeout(timer));
        if (!r || !r.ok || r.from_local_cache || !Array.isArray(r.data)) throw Error(table + ' 전체 조회 실패. 마감을 중단합니다.');
        if (!r.data.length) return rows;
        for (const row of r.data) {
          if (!row[pk] || seen.has(row[pk])) throw Error('조회 중 원장이 변경되었습니다. 다시 조회하세요.');
          seen.add(row[pk]); rows.push(row);
        }
        offset += r.data.length;
      }
      throw Error('조회 상한 초과. 마감을 중단합니다.');
    }
    const items = await pages('order_items', 'purchased_at', 'item_id');
    const payments = await pages('order_payments', 'paid_at', 'id');
    if ((await sync.getPendingCount()) !== 0) throw Error('조회 중 미전송 기록이 생겼습니다. 다시 확인하세요.');
    return {items, payments};
  }
  global.BongplayClosingRead = {readDay};
})(typeof window !== 'undefined' ? window : globalThis);
