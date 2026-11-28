/* ============================================================
   봉플레이 데이터 동기화 & 오프라인 원장 엔진 (BP-001)
   ------------------------------------------------------------
   설계 원칙 (v2026.Offline-First Resilient Ledger):
   1. 오프라인 자립성: 봉화 현장의 불안정한 LTE/WiFi 환경에서도
      안전동의서 서약, 발권, 게이트 체크인이 1ms 지연 없이 즉시 체결됨.
   2. IndexedDB 아웃박스(Outbox) 보존:
      네트워크 단절 또는 Supabase 장애 시 모든 트랜잭션은
      로컬 IndexedDB 아웃박스에 영구 보관되며 절대로 유실되거나 강제 삭제되지 않음.
   3. 선입선출(FIFO) 멱등성 동기화:
      네트워크 복구 즉시 순차적으로 Supabase 클라우드로 안전 전송 (UPSERT).
   4. 로컬 캐시 & 반응형 뱃지:
      온·오프라인 상태와 미전송 대기 건수를 실시간 뱃지로 UI에 명확히 표시.
   ============================================================ */
(function (global) {
  'use strict';

  var CFG_KEY = 'bongplay_supabase_config';
  var DEVICE_KEY = 'bongplay_device_id';
  var LS_OUTBOX_KEY = 'bongplay_outbox_queue_v2';
  var DB_NAME = 'BongplayLocalDB_v1';
  var DB_VERSION = 1;

  function getStorage() {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
    if (typeof global !== 'undefined' && global.localStorage) return global.localStorage;
    if (typeof localStorage !== 'undefined') return localStorage;
    return null;
  }
  function getSession() {
    if (typeof window !== 'undefined' && window.sessionStorage) return window.sessionStorage;
    if (typeof global !== 'undefined' && global.sessionStorage) return global.sessionStorage;
    if (typeof sessionStorage !== 'undefined') return sessionStorage;
    return null;
  }
  function isOnline() {
    if (typeof window !== 'undefined' && window.__BONGPLAY_NET_DISCONNECTED__ === true) {
      return false;
    }
    if (typeof window !== 'undefined' && window.navigator && typeof window.navigator.onLine === 'boolean') {
      return window.navigator.onLine;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
      return navigator.onLine;
    }
    return true;
  }
  function getFetch() {
    if (typeof window !== 'undefined' && typeof window.fetch === 'function') return window.fetch;
    if (typeof global !== 'undefined' && typeof global.fetch === 'function') return global.fetch;
    if (typeof fetch === 'function') return fetch;
    return null;
  }

  // 컬럼 캐시 (스키마에 존재하지 않는 컬럼을 기억하여 자동 제외)
  var invalidColumnCache = {};
  try {
    var sess = getSession();
    var rawCache = sess ? sess.getItem('bongplay_invalid_columns') : null;
    if (rawCache) invalidColumnCache = JSON.parse(rawCache);
  } catch (e) {}

  var dbInstance = null;
  var isFlushing = false;
  var currentPendingCount = 0;

  /* ============================================================
     1. IndexedDB 아웃박스 스토리지 (BP-001 핵심)
     ============================================================ */
  function openIndexedDb() {
    if (dbInstance) return Promise.resolve(dbInstance);
    if (typeof indexedDB === 'undefined') {
      return Promise.resolve(null);
    }
    return new Promise(function (resolve) {
      try {
        var req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = function (ev) {
          var db = ev.target.result;
          if (!db.objectStoreNames.contains('outbox')) {
            var outStore = db.createObjectStore('outbox', { keyPath: 'id' });
            outStore.createIndex('created_at', 'created_at', { unique: false });
            outStore.createIndex('table', 'table', { unique: false });
          }
          if (!db.objectStoreNames.contains('local_ledger')) {
            db.createObjectStore('local_ledger', { keyPath: 'store_key' });
          }
        };
        req.onsuccess = function (ev) {
          dbInstance = ev.target.result;
          resolve(dbInstance);
        };
        req.onerror = function () {
          console.warn('IndexedDB unavailable, fallback to localStorage outbox');
          resolve(null);
        };
      } catch (e) {
        console.warn('IndexedDB exception:', e);
        resolve(null);
      }
    });
  }

  // localStorage 폴백 함수군
  function getLsOutbox() {
    try {
      var s = getStorage();
      var raw = s ? s.getItem(LS_OUTBOX_KEY) : null;
      return raw ? JSON.parse(raw) : [];
    } catch (e) { return []; }
  }
  function saveLsOutbox(arr) {
    try {
      var s = getStorage();
      if (s) s.setItem(LS_OUTBOX_KEY, JSON.stringify(arr));
    } catch (e) {}
  }

  // 아웃박스 적재 (Enqueue)
  async function enqueueOutbox(item) {
    item.id = item.id || ('out_' + Date.now() + '_' + Math.random().toString(36).slice(2, 9));
    item.created_at = item.created_at || new Date().toISOString();
    item.retry_count = item.retry_count || 0;

    var db = await openIndexedDb();
    if (db) {
      await new Promise(function (resolve) {
        try {
          var tx = db.transaction(['outbox'], 'readwrite');
          tx.objectStore('outbox').put(item);
          tx.oncomplete = function () { resolve(); };
          tx.onerror = function () { resolve(); };
        } catch (e) { resolve(); }
      });
    } else {
      var q = getLsOutbox();
      var idx = q.findIndex(function (x) { return x.id === item.id; });
      if (idx >= 0) q[idx] = item;
      else q.push(item);
      saveLsOutbox(q);
    }
    await refreshPendingCount();
    notifyStatus();
    return item;
  }

  // 아웃박스 조회 (FIFO: created_at 오름차순)
  async function getOutboxItems() {
    var db = await openIndexedDb();
    if (db) {
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(['outbox'], 'readonly');
          var store = tx.objectStore('outbox');
          var index = store.index('created_at');
          var req = index.getAll();
          req.onsuccess = function (ev) { resolve(ev.target.result || []); };
          req.onerror = function () { resolve([]); };
        } catch (e) { resolve([]); }
      });
    }
    var q = getLsOutbox();
    q.sort(function (a, b) { return new Date(a.created_at || 0) - new Date(b.created_at || 0); });
    return q;
  }

  // 아웃박스 항목 제거 (성공 후)
  async function removeOutboxItem(id) {
    var db = await openIndexedDb();
    if (db) {
      await new Promise(function (resolve) {
        try {
          var tx = db.transaction(['outbox'], 'readwrite');
          tx.objectStore('outbox').delete(id);
          tx.oncomplete = function () { resolve(); };
          tx.onerror = function () { resolve(); };
        } catch (e) { resolve(); }
      });
    } else {
      var q = getLsOutbox().filter(function (x) { return x.id !== id; });
      saveLsOutbox(q);
    }
    await refreshPendingCount();
    notifyStatus();
  }

  // 미전송 건수 계산
  async function refreshPendingCount() {
    var db = await openIndexedDb();
    if (db) {
      currentPendingCount = await new Promise(function (resolve) {
        try {
          var tx = db.transaction(['outbox'], 'readonly');
          var req = tx.objectStore('outbox').count();
          req.onsuccess = function (ev) { resolve(ev.target.result || 0); };
          req.onerror = function () { resolve(0); };
        } catch (e) { resolve(0); }
      });
    } else {
      currentPendingCount = getLsOutbox().length;
    }
    return currentPendingCount;
  }

  /* ---------- 기기 식별 ---------- */
  function getDeviceId() {
    var s = getStorage();
    var id = s ? s.getItem(DEVICE_KEY) : null;
    if (!id) {
      id = 'dev_' + Math.random().toString(36).slice(2, 8);
      if (s) s.setItem(DEVICE_KEY, id);
    }
    return id;
  }
  function getDeviceLabel() {
    var s = getStorage();
    return (s ? s.getItem('bongplay_device_label') : null) || '현장단말';
  }
  function setDeviceLabel(label) {
    var s = getStorage();
    if (s) s.setItem('bongplay_device_label', label);
  }

  /* ---------- 설정 ---------- */
  function getConfig() {
    try {
      if (typeof window !== 'undefined' && window.__BONGPLAY_MOCK_MODE__ === true) return null;
      var s = getStorage();
      var raw = s ? s.getItem(CFG_KEY) : null;
      if (raw) {
        var parsedCfg = JSON.parse(raw);
        if (parsedCfg && parsedCfg.url && parsedCfg.key) return parsedCfg;
        return null;
      }
      if (global.BONGPLAY_CONFIG && global.BONGPLAY_CONFIG.SUPABASE_URL) {
        return {
          url: global.BONGPLAY_CONFIG.SUPABASE_URL.replace(/\/+$/, ''),
          key: global.BONGPLAY_CONFIG.SUPABASE_ANON_KEY.trim()
        };
      }
      return null;
    } catch (e) { return null; }
  }
  function setConfig(url, anonKey) {
    var s = getStorage();
    if (!url || !anonKey) { if (s) s.removeItem(CFG_KEY); return false; }
    if (s) {
      s.setItem(CFG_KEY, JSON.stringify({
        url: url.replace(/\/+$/, ''),
        key: anonKey.trim()
      }));
    }
    initRealtime();
    return true;
  }
  function isConfigured() { return !!getConfig(); }

  /* ---------- 상태 알림 & UI 뱃지 ---------- */
  var statusListeners = [];
  function onStatusChange(fn) {
    if (typeof fn === 'function') {
      statusListeners.push(fn);
      fn(getStatus());
    }
  }
  function notifyStatus() {
    var s = getStatus();
    statusListeners.forEach(function (fn) { try { fn(s); } catch (e) {} });
    updateAllBadges();
  }
  function getStatus() {
    return {
      configured: isConfigured(),
      online: isOnline(),
      pending: currentPendingCount,
      syncing: isFlushing
    };
  }

  /* ---------- 실시간 동기화 상태 뱃지 렌더러 ---------- */
  function renderBadge(containerOrId) {
    var el = (typeof containerOrId === 'string') ? document.getElementById(containerOrId) : containerOrId;
    if (!el) return;
    var status = getStatus();
    var html = '';

    if (!status.configured) {
      html = '<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-800 text-slate-400 border border-slate-700 cursor-pointer" onclick="window.BongplaySync && window.BongplaySync.testConnection().then(r=>alert(r.msg))" title="클라우드 DB 미연동 (로컬 전용 모드)">' +
             '<span class="w-1.5 h-1.5 rounded-full bg-slate-500"></span>' +
             '<span>DB 미연동</span></span>';
    } else if (status.syncing) {
      html = '<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-sky-950 text-sky-300 border border-sky-700 animate-pulse">' +
             '<span class="w-2 h-2 rounded-full bg-sky-400"></span>' +
             '<span>동기화 중 (' + status.pending + '건)</span></span>';
    } else if (!status.online) {
      html = '<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-950 text-amber-300 border border-amber-700 shadow-sm" title="오프라인 모드: 로컬 원장에 정상 저장되며 통신 복구 시 자동 전송됩니다.">' +
             '<span class="w-2 h-2 rounded-full bg-amber-400 animate-ping"></span>' +
             '<span>오프라인 (' + status.pending + '건 보관)</span></span>';
    } else if (status.pending > 0) {
      html = '<button type="button" onclick="window.BongplaySync && window.BongplaySync.flushOutbox()" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-950/90 hover:bg-amber-900 text-amber-300 border border-amber-600 transition shadow-sm" title="클릭 시 즉시 클라우드로 전송">' +
             '<span class="w-2 h-2 rounded-full bg-amber-400"></span>' +
             '<span>미전송 ' + status.pending + '건 (전송 ↻)</span></button>';
    } else {
      html = '<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-950/90 text-emerald-300 border border-emerald-700/80">' +
             '<span class="w-2 h-2 rounded-full bg-emerald-400"></span>' +
             '<span>온라인 동기화 완료</span></span>';
    }
    el.innerHTML = html;
  }

  function updateAllBadges() {
    if (typeof document === 'undefined') return;
    var targets = document.querySelectorAll('[data-bongplay-sync-badge], #syncStatusBadge');
    targets.forEach(function (t) { renderBadge(t); });
  }

  /* ---------- 이벤트 버스 & 실시간 알림 ---------- */
  var crossChannel = (typeof window !== 'undefined' && typeof window.document !== 'undefined' && typeof BroadcastChannel !== 'undefined') ? new BroadcastChannel('bongplay_system_bus') : null;
  if (crossChannel && typeof crossChannel.unref === 'function') {
    try { crossChannel.unref(); } catch (e) {}
  }
  var dataChangeListeners = [];

  function onDataChange(fn) {
    if (typeof fn === 'function') dataChangeListeners.push(fn);
  }

  function notifyDataChange(detail) {
    dataChangeListeners.forEach(function (fn) {
      try { fn(detail); } catch (e) { console.warn('dataChange listener error:', e); }
    });
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new CustomEvent('bongplay:data-changed', { detail: detail }));
      } catch (e) {}
    }
  }

  function broadcast(detail) {
    if (crossChannel) {
      try { crossChannel.postMessage(detail); } catch (e) {}
    }
    notifyDataChange(detail);
  }

  if (crossChannel) {
    crossChannel.onmessage = function (ev) {
      if (ev && ev.data) notifyDataChange(ev.data);
    };
  }

  /* ---------- 로컬 시각 변환 유틸리티 (KST 9시간 오차 방지) ---------- */
  function toLocalTimeStr(isoOrDate) {
    if (!isoOrDate) return '';
    var d = new Date(isoOrDate);
    if (isNaN(d.getTime())) {
      var s = String(isoOrDate);
      return s.length >= 16 ? s.slice(11, 16) : s;
    }
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function toLocalDateStr(isoOrDate) {
    if (!isoOrDate) return '';
    var d = new Date(isoOrDate);
    if (isNaN(d.getTime())) return String(isoOrDate).slice(0, 10);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function toLocalDatetimeLocalStr(d) {
    d = d ? new Date(d) : new Date();
    return d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0') + 'T' +
      String(d.getHours()).padStart(2, '0') + ':' +
      String(d.getMinutes()).padStart(2, '0');
  }

  /* ---------- 로컬 캐시 즉시 반영 헬퍼 ---------- */
  function updateLocalCache(table, row) {
    try {
      var pkField = (table === 'ticket_ledger') ? 'ticket_id' : 'id';
      var idVal = row[pkField];
      var cacheKey = '';
      if (table === 'safety_consents') cacheKey = 'bongplay_safety_consents';
      else if (table === 'ticket_ledger') cacheKey = 'bongplay_ticket_ledger';
      else if (table === 'safety_audits') cacheKey = 'bongplay_safety_audit_logs';
      else if (table === 'closing_records') cacheKey = 'bongplay_closing_board_data';
      else if (table === 'sales_records') cacheKey = 'bongtteurak_actual_records_v4';

      if (cacheKey && idVal) {
        var raw = localStorage.getItem(cacheKey);
        var parsed = null;
        try { parsed = raw ? JSON.parse(raw) : null; } catch (e) { parsed = null; }

        if (table === 'closing_records') {
          var updatedClose = (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? Object.assign({}, parsed, row) : row;
          localStorage.setItem(cacheKey, JSON.stringify(updatedClose));
        } else {
          if (!Array.isArray(parsed)) parsed = [];
          var idx = parsed.findIndex(function (it) { return it && (it[pkField] === idVal || it.id === idVal); });
          if (idx >= 0) {
            parsed[idx] = Object.assign({}, parsed[idx], row);
          } else {
            parsed.unshift(row);
          }
          localStorage.setItem(cacheKey, JSON.stringify(parsed));
        }
      }

      if (table === 'closing_records') {
        var histRaw = localStorage.getItem('bongplay_closing_records_history');
        var histList = [];
        try { histList = histRaw ? JSON.parse(histRaw) : []; } catch (e) { histList = []; }
        if (!Array.isArray(histList)) histList = [];
        var hIdx = histList.findIndex(function (it) { return it.date === row.date || it.id === row.id; });
        if (hIdx >= 0) {
          histList[hIdx] = Object.assign({}, histList[hIdx], row);
        } else {
          histList.unshift(row);
        }
        localStorage.setItem('bongplay_closing_records_history', JSON.stringify(histList));
      }
    } catch (e) {
      console.warn('updateLocalCache error:', e);
    }
  }

  /* ---------- 캐시 조회 API (R2: 일일 마감 이력 및 오프라인 로컬 데이터 조회) ---------- */
  function getCached(table) {
    try {
      var storage = (typeof window !== 'undefined' && window.localStorage) ? window.localStorage : ((typeof localStorage !== 'undefined') ? localStorage : null);
      if (!storage) return null;
      if (table === 'closing_records') {
        var histRaw = storage.getItem('bongplay_closing_records_history');
        var histList = histRaw ? JSON.parse(histRaw) : null;
        if (Array.isArray(histList) && histList.length > 0) return histList;
        var singleRaw = storage.getItem('bongplay_closing_board_data');
        return singleRaw ? JSON.parse(singleRaw) : null;
      }
      var keyMap = {
        safety_consents: 'bongplay_safety_consents',
        ticket_ledger: 'bongplay_ticket_ledger',
        safety_audits: 'bongplay_safety_audit_logs',
        sales_records: 'bongtteurak_actual_records_v4'
      };
      var k = keyMap[table];
      if (k) {
        var r = storage.getItem(k);
        return r ? JSON.parse(r) : null;
      }
      return null;
    } catch (e) {
      return null;
    }
  }

  /* ---------- 게스트 모드 판별 (손님 폰 PII 다운로드 원천 차단) ---------- */
  function isGuestMode() {
    if (typeof window === 'undefined') return false;
    if (window.BONGPLAY_GUEST_MODE === true) return true;
    var path = (window.location && window.location.pathname) ? window.location.pathname.toLowerCase() : '';
    return path.endsWith('consent.html') || path.endsWith('survey.html') || path.endsWith('booking.html');
  }

  /* ---------- Supabase 조회 (SELECT) ---------- */
  async function select(table, query) {
    // 손님 모바일 화면(서약/설문)에서는 타인의 안전동의서 목록 일체 조회 불가
    if (isGuestMode() && table === 'safety_consents') {
      return { ok: true, data: [], guest_mode_blocked: true };
    }

    var cfg = getConfig();
    if (!cfg || !isOnline()) {
      // 오프라인 시 로컬 캐시에서 서빙 시도
      var cacheKey = (table === 'safety_consents') ? (isGuestMode() ? '' : 'bongplay_safety_consents') :
                     (table === 'ticket_ledger') ? 'bongplay_ticket_ledger' :
                     (table === 'safety_audits') ? 'bongplay_safety_audit_logs' : '';
      if (cacheKey) {
        try {
          var s = getStorage() || localStorage;
          var localData = JSON.parse((s ? s.getItem(cacheKey) : null) || '[]');
          return { ok: true, data: localData, from_local_cache: true };
        } catch (e) {}
      }
      return { ok: false, data: null, reason: 'offline_or_unconfigured' };
    }
    try {
      var fetchFn = getFetch() || fetch;
      var url = cfg.url + '/rest/v1/' + table + (query || '?select=*');
      var res = await fetchFn(url, {
        headers: {
          'apikey': cfg.key,
          'Authorization': 'Bearer ' + cfg.key,
          'Accept': 'application/json'
        }
      });
      if (!res.ok) {
        var errTxt = await res.text();
        console.warn('Supabase select error on', table, res.status, errTxt);
        return { ok: false, data: null, reason: 'http_' + res.status, detail: errTxt };
      }
      var json = (typeof res.json === 'function') ? await res.json() : JSON.parse(await res.text());
      return { ok: true, data: json };
    } catch (e) {
      return { ok: false, data: null, reason: 'network', detail: String(e) };
    }
  }

  /* ---------- Supabase RPC 호출 (Remote Procedure Call) ---------- */
  async function rpc(fnName, params) {
    var cfg = getConfig();
    if (!cfg || !isOnline()) {
      return { ok: false, reason: 'offline_or_unconfigured' };
    }
    var _fetch = getFetch();
    if (!_fetch) return { ok: false, reason: 'no_fetch' };
    try {
      var url = cfg.url + '/rest/v1/rpc/' + fnName;
      var res = await _fetch(url, {
        method: 'POST',
        headers: {
          'apikey': cfg.key,
          'Authorization': 'Bearer ' + cfg.key,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(params || {})
      });
      if (!res.ok) {
        var errTxt = await res.text();
        console.warn('Supabase RPC error:', fnName, res.status, errTxt);
        return { ok: false, status: res.status, error: errTxt };
      }
      var data = await res.json();
      return { ok: true, data: data };
    } catch (e) {
      console.warn('Supabase RPC exception:', fnName, e);
      return { ok: false, error: String(e) };
    }
  }

  /* ---------- 스마트 쓰기 (UPSERT with Resilient Offline Outbox) ---------- */
  async function upsert(table, row) {
    var cfg = getConfig();
    var pkField = (table === 'ticket_ledger') ? 'ticket_id' : 'id';
    
    // PK 자동 보장 (멱등성 확보)
    if (!row[pkField]) {
      row[pkField] = 'rec_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    }

    var payload = Object.assign({}, row, {
      device_id: getDeviceId(),
      device_label: getDeviceLabel(),
      updated_at: new Date().toISOString()
    });

    payload = operatorPayload(table, payload);

    // 이미 알려진 누락 컬럼 제거
    if (invalidColumnCache[table]) {
      invalidColumnCache[table].forEach(function (col) {
        if (['status','cancelled_at','cancel_reason','closing_status','adult_count','child_count','party_size'].indexOf(col) < 0) delete payload[col];
      });
    }

    // 1. 로컬 캐시 즉시 업데이트 (UI 반응성 보장)
    updateLocalCache(table, payload);

    // 2. 오프라인 또는 설정 누락 시 처리
    var _fetch = getFetch();
    if (!isOnline()) {
      var outId = payload[pkField] || ('out_' + Date.now());
      await enqueueOutbox({
        id: outId,
        table: table,
        action: 'upsert',
        payload: payload,
        created_at: new Date().toISOString()
      });
      broadcast({ type: 'UPSERT_OFFLINE_QUEUED', table: table, row: payload, offline: true });
      return { ok: true, queued: true, offline: true, row: payload };
    }
    if (!cfg || !_fetch) {
      // DB 미연결 로컬 모의(Mock) 모드에서는 온라인 상태에서 로컬 캐시 저장을 즉시 확정으로 처리
      broadcast({ type: 'UPSERT_SUCCESS', table: table, row: payload, from_local_mock: true });
      return { ok: true, queued: false, from_local_mock: true, row: payload };
    }

    // 3. 온라인 상태: Supabase로 전송 시도
    //    누락 컬럼 제거 재시도는 필드 수만큼 필요하므로 상한을 필드 수 기준으로 잡습니다.
    //    (이전 상한 6회: 누락 컬럼이 7개 이상인 테이블은 끝내 저장되지 못했습니다)
    var maxRetries = Object.keys(payload).length + 2;
    for (var attempt = 0; attempt < maxRetries; attempt++) {
      try {
        var res = await _fetch(cfg.url + '/rest/v1/' + table, {
          method: 'POST',
          headers: {
            'apikey': cfg.key,
            'Authorization': 'Bearer ' + cfg.key,
            'Content-Type': 'application/json',
            'Prefer': 'resolution=merge-duplicates,return=minimal'
          },
          body: JSON.stringify(payload)
        });

        if (res.ok) {
          await removeOutboxItem(payload[pkField]);
          broadcast({ type: 'UPSERT_SUCCESS', table: table, row: payload });
          return { ok: true, row: payload };
        }

        var errBody = await res.text();

        // 3-1. DB 컬럼 누락 시 자동 제거 후 재시도
        var match = errBody.match(/Could not find the '([^']+)' column/);
        if (match && match[1]) {
          var missingCol = match[1];
          if (!invalidColumnCache[table]) invalidColumnCache[table] = [];
          if (invalidColumnCache[table].indexOf(missingCol) === -1) {
            invalidColumnCache[table].push(missingCol);
            try { var sess = getSession() || sessionStorage; if (sess) sess.setItem('bongplay_invalid_columns', JSON.stringify(invalidColumnCache)); } catch (e) {}
          }
          var criticalCols = ['status', 'cancelled_at', 'cancel_reason', 'closing_status', 'adult_count', 'child_count', 'party_size'];
          if (criticalCols.indexOf(missingCol) !== -1) {
            var outId = payload[pkField] || ('out_' + Date.now());
            await enqueueOutbox({
              id: outId,
              table: table,
              action: 'upsert',
              payload: payload,
              created_at: new Date().toISOString()
            });
            broadcast({ type: 'SCHEMA_BLOCKED', table: table, row: payload, missing_column: missingCol });
            return { ok: false, schema_blocked: true, queued: true, missing_column: missingCol, row: payload };
          }
          delete payload[missingCol];
          continue;
        }

        // 3-2. 충돌 시 PATCH 시도
        var pkVal = payload[pkField];
        if (pkVal) {
          try {
            var patchData = Object.assign({}, payload);
            delete patchData[pkField];
            var resPatch = await _fetch(cfg.url + '/rest/v1/' + table + '?' + pkField + '=eq.' + encodeURIComponent(pkVal), {
              method: 'PATCH',
              headers: {
                'apikey': cfg.key,
                'Authorization': 'Bearer ' + cfg.key,
                'Content-Type': 'application/json',
                'Prefer': 'return=representation'
              },
              body: JSON.stringify(patchData)
            });
            if (resPatch.ok) {
              // RLS 가 수정을 막으면 PostgREST 는 오류 대신 "200 + 빈 배열"을 돌려줍니다.
              // (예: 마감 확정된 closing_records, 과거 날짜 서약서) → 성공으로 오인하지 않음
              var patched = null;
              try { patched = await resPatch.json(); } catch (jsonErr) {}
              if (Array.isArray(patched) && patched.length === 0) {
                // [C5 / 벤 지시] POST 가 5xx 이거나 SAFETY_INTERLOCK_BLOCKED 등 일시 장애였던 경우:
                // 신규 행이라 서버에 레코드가 아직 존재하지 않아 PATCH 대상이 0건일 뿐, 권한 정책 거부(RLS)가 아님.
                // 미전송 데이터를 삭제하지 않고 Outbox 에 인큐하여 보존한다.
                if (res.status >= 500 || /SAFETY_INTERLOCK_BLOCKED/.test(errBody || '')) {
                  await enqueueOutbox({
                    id: payload[pkField],
                    table: table,
                    action: 'upsert',
                    payload: payload,
                    created_at: new Date().toISOString()
                  });
                  return { ok: true, queued: true, row: payload };
                }
                // 실제 권한 오류(RLS 잠금/보존) 또는 4xx 인 경우에만 outbox 항목 정리 및 거부 반환
                await removeOutboxItem(payload[pkField]);
                console.warn('Upsert rejected by RLS (0 rows updated):', table, pkVal);
                return { ok: false, reason: 'rls_denied', detail: '권한 정책에 의해 수정이 거부되었습니다 (잠금/보존 기록).' };
              }
              await removeOutboxItem(payload[pkField]);
              broadcast({ type: 'UPSERT_SUCCESS', table: table, row: payload });
              return { ok: true, row: payload };
            }
          } catch (patchErr) {}
        }

        // 400 이어도 "금일 안전점검 PASS 전" 서버 트리거 거부(SAFETY_INTERLOCK_BLOCKED)는
        // 당일 점검 완료 후 반드시 기록되어야 하는 임시 상태이므로 5xx와 같이 Outbox로 재시도한다.
        if (res.status >= 500 || /SAFETY_INTERLOCK_BLOCKED/.test(errBody || '')) {
          await enqueueOutbox({
            id: payload[pkField],
            table: table,
            action: 'upsert',
            payload: payload,
            created_at: new Date().toISOString()
          });
          return { ok: true, queued: true, row: payload };
        }

        console.warn('Upsert failed for table:', table, res.status, errBody);
        return { ok: false, reason: 'http_' + res.status, detail: errBody };
      } catch (e) {
        console.warn('Upsert network exception, queued to outbox:', table, e);
        await enqueueOutbox({
          id: payload[pkField],
          table: table,
          action: 'upsert',
          payload: payload,
          created_at: new Date().toISOString()
        });
        return { ok: true, queued: true, offline: true, row: payload };
      }
    }

    await enqueueOutbox({
      id: payload[pkField],
      table: table,
      action: 'upsert',
      payload: payload,
      created_at: new Date().toISOString()
    });
    return { ok: true, queued: true, row: payload };
  }

  /* ---------- 직접 수정 (PATCH with Outbox) ---------- */
  async function patch(table, idVal, patchData, idCol) {
    var cfg = getConfig();
    idCol = idCol || (table === 'ticket_ledger' ? 'ticket_id' : 'id');

    // 호출자의 patchData 객체를 직접 수정(변조)하지 않음
    var patchPayload = Object.assign({}, patchData);
    patchPayload[idCol] = idVal;
    updateLocalCache(table, patchPayload);

    var sendData = Object.assign({}, patchData);

    // 이미 알려진 누락 컬럼이 패치 대상에 포함된 경우:
    // 필수 상태/계약 필드는 버리지 않고 아웃박스에 영구 보존하며 schema_blocked로 대기
    var criticalCols = ['status', 'cancelled_at', 'cancel_reason', 'closing_status', 'adult_count', 'child_count', 'party_size'];
    if (invalidColumnCache[table]) {
      var hasBlockedCritical = invalidColumnCache[table].some(function (c) {
        return criticalCols.indexOf(c) !== -1 && sendData[c] !== undefined;
      });
      if (hasBlockedCritical) {
        await enqueueOutbox({
          id: 'patch_' + idVal,
          idVal: idVal,
          idCol: idCol,
          table: table,
          action: 'patch',
          payload: sendData,
          created_at: new Date().toISOString()
        });
        broadcast({ type: 'SCHEMA_BLOCKED', table: table, id: idVal, data: patchPayload, offline: true });
        return { ok: false, schema_blocked: true, queued: true };
      }
    }

    var _fetch = getFetch();
    if (!cfg || !isOnline() || !_fetch) {
      await enqueueOutbox({
        id: 'patch_' + idVal,
        idVal: idVal,
        idCol: idCol,
        table: table,
        action: 'patch',
        payload: sendData,
        created_at: new Date().toISOString()
      });
      broadcast({ type: 'UPDATE_SUCCESS', table: table, id: idVal, data: patchPayload, offline: true });
      return { ok: true, queued: true };
    }

    try {
      var url = cfg.url + '/rest/v1/' + table + '?' + idCol + '=eq.' + encodeURIComponent(idVal);
      var res = await _fetch(url, {
        method: 'PATCH',
        headers: {
          'apikey': cfg.key,
          'Authorization': 'Bearer ' + cfg.key,
          'Content-Type': 'application/json',
          'Prefer': 'return=representation'
        },
        body: JSON.stringify(sendData)
      });
      if (res.ok) {
        broadcast({ type: 'UPDATE_SUCCESS', table: table, id: idVal, data: patchPayload });
        return { ok: true };
      }
      var errTxt = await res.text();
      console.warn('Supabase patch error:', res.status, errTxt);

      // 서버 DB 스키마 컬럼 부재(미적용 SQL 제안 상태) 감지 시:
      // status, cancelled_at 등 필수 필드를 임의로 drop하고 성공 처리하면 안 됨!
      var colMatch = errTxt.match(/Could not find the '([^']+)' column/);
      if (colMatch && colMatch[1]) {
        var missingCol = colMatch[1];
        if (!invalidColumnCache[table]) invalidColumnCache[table] = [];
        if (invalidColumnCache[table].indexOf(missingCol) === -1) {
          invalidColumnCache[table].push(missingCol);
          try { var sess = getSession() || sessionStorage; if (sess) sess.setItem('bongplay_invalid_columns', JSON.stringify(invalidColumnCache)); } catch (e) {}
        }

        // 원본 payload를 아웃박스에 보존하고 schema_blocked로 명시적 보류 처리 (성공 방송 방지)
        await enqueueOutbox({
          id: 'patch_' + idVal,
          idVal: idVal,
          idCol: idCol,
          table: table,
          action: 'patch',
          payload: sendData,
          created_at: new Date().toISOString()
        });
        broadcast({ type: 'SCHEMA_BLOCKED', table: table, id: idVal, data: patchPayload, missing_column: missingCol, offline: true });
        return { ok: false, schema_blocked: true, queued: true, missing_column: missingCol };
      }

      await enqueueOutbox({
        id: 'patch_' + idVal,
        idVal: idVal,
        idCol: idCol,
        table: table,
        action: 'patch',
        payload: sendData,
        created_at: new Date().toISOString()
      });
      return { ok: true, queued: true };
    } catch (e) {
      await enqueueOutbox({
        id: 'patch_' + idVal,
        idVal: idVal,
        idCol: idCol,
        table: table,
        action: 'patch',
        payload: sendData,
        created_at: new Date().toISOString()
      });
      return { ok: true, queued: true };
    }
  }

  /* ---------- 직접 삭제 (DELETE with Outbox) ---------- */
  async function remove(table, idVal, idCol) {
    var cfg = getConfig();
    idCol = idCol || (table === 'ticket_ledger' ? 'ticket_id' : 'id');

    try {
      var cacheKey = (table === 'safety_consents') ? 'bongplay_safety_consents' :
                     (table === 'safety_audits') ? 'bongplay_safety_audit_logs' : '';
      if (cacheKey) {
        var rawLocal = localStorage.getItem(cacheKey);
        if (rawLocal) {
          var localItems = JSON.parse(rawLocal);
          if (Array.isArray(localItems)) {
            var filtered = localItems.filter(function (it) { return it[idCol] !== idVal && it.id !== idVal; });
            localStorage.setItem(cacheKey, JSON.stringify(filtered));
          }
        }
      }
    } catch (cle) {}

    broadcast({ type: 'DELETE_SUCCESS', table: table, id: idVal });

    var _fetch = getFetch();
    if (!cfg || !isOnline() || !_fetch) {
      await enqueueOutbox({
        id: 'del_' + idVal,
        idVal: idVal,
        idCol: idCol,
        table: table,
        action: 'delete',
        created_at: new Date().toISOString()
      });
      return { ok: true, queued: true };
    }

    try {
      var url = cfg.url + '/rest/v1/' + table + '?' + idCol + '=eq.' + encodeURIComponent(idVal);
      var res = await _fetch(url, {
        method: 'DELETE',
        headers: {
          'apikey': cfg.key,
          'Authorization': 'Bearer ' + cfg.key,
          'Prefer': 'return=representation'
        }
      });
      if (res.ok) {
        await pullAll();
        return { ok: true };
      }
      var errTxt = await res.text();
      console.warn('Supabase delete error:', res.status, errTxt);
      await enqueueOutbox({
        id: 'del_' + idVal,
        idVal: idVal,
        idCol: idCol,
        table: table,
        action: 'delete',
        created_at: new Date().toISOString()
      });
      return { ok: true, queued: true };
    } catch (e) {
      await enqueueOutbox({
        id: 'del_' + idVal,
        idVal: idVal,
        idCol: idCol,
        table: table,
        action: 'delete',
        created_at: new Date().toISOString()
      });
      return { ok: true, queued: true };
    }
  }

  /* ============================================================
     2. 선입선출(FIFO) 아웃박스 자동 동기화 (Flush Engine)
     ============================================================ */
  function operatorPayload(table, row) {
    if (table === 'congestion_telemetry') {
      var occupancy = row.headcount != null ? row.headcount : row.current_occupancy;
      var capacity = Number(row.capacity);
      return { id: row.id || row.telemetry_id, site_id: row.site_id,
        zone_id: row.zone_id || row.facility_id,
        headcount: Number.isFinite(Number(occupancy)) ? Number(occupancy) : 0,
        congestion_rate: row.congestion_rate != null ? row.congestion_rate :
          (capacity > 0 ? Math.round(Number(occupancy || 0) / capacity * 10000) / 100 : null),
        timestamp: row.timestamp || row.measured_at || row.created_at,
        updated_at: row.updated_at || new Date().toISOString() };
    }
    if (table === 'asset_measurements') {
      var measurement = Object.assign({}, row);
      delete measurement.device_id; delete measurement.device_label;
      return measurement;
    }
    if (table !== 'operator_action_logs') return row;
    var details = Object.assign({}, row.details || {});
    Object.keys(row).forEach(function(k) {
      if (['id','site_id','operator_id','action_type','details','timestamp','device_id','device_label','updated_at'].indexOf(k) < 0) details[k] = row[k];
    });
    return { id: row.id || row.action_id, site_id: row.site_id,
      operator_id: row.operator_id || row.decided_by || null,
      action_type: row.action_type, timestamp: row.timestamp || row.created_at,
      details: details };
  }

  async function flushOutbox() {
    if (isFlushing || !isOnline()) {
      return { processed: 0, pending: await refreshPendingCount() };
    }
    var cfg = getConfig();
    if (!cfg) return { processed: 0, pending: await refreshPendingCount() };

    isFlushing = true;
    notifyStatus();

    var items = await getOutboxItems();
    var processed = 0;
    var fetchFn = getFetch() || fetch;

    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      item.payload = operatorPayload(item.table, item.payload);
      try {
        var success = false;
        if (item.action === 'upsert') {
          var res = await fetchFn(cfg.url + '/rest/v1/' + item.table, {
            method: 'POST',
            headers: {
              'apikey': cfg.key,
              'Authorization': 'Bearer ' + cfg.key,
              'Content-Type': 'application/json',
              'Prefer': 'resolution=merge-duplicates,return=minimal'
            },
            body: JSON.stringify(item.payload)
          });

          if (res.ok) {
            success = true;
          } else if (res.status === 409) {
            var pkField = (item.table === 'ticket_ledger') ? 'ticket_id' : 'id';
            var pkVal = item.payload[pkField];
            if (pkVal) {
              var pData = Object.assign({}, item.payload);
              delete pData[pkField];
              var resPatch = await fetchFn(cfg.url + '/rest/v1/' + item.table + '?' + pkField + '=eq.' + encodeURIComponent(pkVal), {
                method: 'PATCH',
                headers: {
                  'apikey': cfg.key,
                  'Authorization': 'Bearer ' + cfg.key,
                  'Content-Type': 'application/json',
                  'Prefer': 'return=representation'
                },
                body: JSON.stringify(pData)
              });
              if (resPatch.ok) {
                var pJson = null;
                try { pJson = await resPatch.json(); } catch (e) {}
                if (!Array.isArray(pJson) || pJson.length > 0) {
                  success = true;
                }
              }
            }
          } else if (res.status >= 400 && res.status < 500) {
            var errTxt = await res.text();
            var colMatch = errTxt.match(/Could not find the '([^']+)' column/);
            if (colMatch && colMatch[1]) {
              var missingColU = colMatch[1];
              var criticalColsU = ['status', 'cancelled_at', 'cancel_reason', 'closing_status', 'adult_count', 'child_count', 'party_size'];
              if (criticalColsU.indexOf(missingColU) !== -1) {
                // 필수 상태 컬럼 누락: 아웃박스에서 삭제하지 않고 대기 유지
                success = false;
              } else {
                delete item.payload[missingColU];
                var resRetry = await fetchFn(cfg.url + '/rest/v1/' + item.table, {
                  method: 'POST',
                  headers: {
                    'apikey': cfg.key,
                    'Authorization': 'Bearer ' + cfg.key,
                    'Content-Type': 'application/json',
                    'Prefer': 'resolution=merge-duplicates,return=minimal'
                  },
                  body: JSON.stringify(item.payload)
                });
                if (resRetry.ok) success = true;
              }
            }
          }
        } else if (item.action === 'patch') {
          var pk = item.idCol || (item.table === 'ticket_ledger' ? 'ticket_id' : 'id');
          var patchSend = Object.assign({}, item.payload);
          delete patchSend[pk];

          var resP = await fetchFn(cfg.url + '/rest/v1/' + item.table + '?' + pk + '=eq.' + encodeURIComponent(item.idVal), {
            method: 'PATCH',
            headers: {
              'apikey': cfg.key,
              'Authorization': 'Bearer ' + cfg.key,
              'Content-Type': 'application/json',
              'Prefer': 'return=representation'
            },
            body: JSON.stringify(patchSend)
          });
          if (resP.ok) {
            success = true;
          } else if (resP.status >= 400 && resP.status < 500) {
            var errTxtP = await resP.text();
            var matchP = errTxtP.match(/Could not find the '([^']+)' column/);
            if (matchP && matchP[1]) {
              var missingColP = matchP[1];
              if (!invalidColumnCache[item.table]) invalidColumnCache[item.table] = [];
              if (invalidColumnCache[item.table].indexOf(missingColP) === -1) {
                invalidColumnCache[item.table].push(missingColP);
                try { var sess = getSession() || sessionStorage; if (sess) sess.setItem('bongplay_invalid_columns', JSON.stringify(invalidColumnCache)); } catch (e) {}
              }
              // 스키마 미적용 상태: 필수 필드를 삭제하거나 큐를 해소하지 않고 대기 보류
              success = false;
            }
          }
        } else if (item.action === 'delete') {
          var pkD = item.idCol || (item.table === 'ticket_ledger' ? 'ticket_id' : 'id');
          var resD = await fetchFn(cfg.url + '/rest/v1/' + item.table + '?' + pkD + '=eq.' + encodeURIComponent(item.idVal), {
            method: 'DELETE',
            headers: {
              'apikey': cfg.key,
              'Authorization': 'Bearer ' + cfg.key,
              'Prefer': 'return=representation'
            }
          });
          if (resD.ok || resD.status === 401 || resD.status === 403 || resD.status === 404) {
            success = true;
          }
        }

        if (success) {
          await removeOutboxItem(item.id);
          processed++;
        } else {
          item.retry_count = (item.retry_count || 0) + 1;
          break;
        }
      } catch (err) {
        console.warn('Outbox flush network error:', item.id, err);
        break;
      }
    }

    isFlushing = false;
    await refreshPendingCount();
    notifyStatus();

    if (processed > 0) {
      broadcast({ type: 'OUTBOX_FLUSHED', processed: processed });
    }
    return { processed: processed, pending: currentPendingCount };
  }

  function getQueue() { return getOutboxItems(); }
  function clearQueue() {
    refreshPendingCount().then(notifyStatus);
  }
  function flushQueue() { return flushOutbox(); }

  /* ---------- 클라우드 DB 전체 풀 (PULL ALL) ---------- */
  async function pullAll() {
    // 손님 모바일 화면에서는 타인 개인정보 및 운영 원장 PULL을 원천 차단
    if (isGuestMode()) return { ok: true, reason: 'guest_mode_skip_pii' };

    var cfg = getConfig();
    if (!cfg || !isOnline()) return { ok: false, reason: 'offline_or_unconfigured' };

    var results = { safety_audits: 0, safety_consents: 0, sales_records: 0, closing_records: 0, ticket_ledger: 0 };
    try {
      // 1. safety_audits
      var rAudits = await select('safety_audits', '?select=*&order=updated_at.desc&limit=100');
      if (rAudits.ok && Array.isArray(rAudits.data)) {
        var cloudAudits = rAudits.data.map(function (row) {
          return {
            id: row.id,
            site_id: row.site_id || 'bongplay_bonghwa',
            // 실제 점검 시각(audit_at)이 있으면 그대로 사용. 없을 때만 날짜만 복원한다.
            // (이전에는 무조건 'T10:00' 을 붙여 인쇄본 점검시각이 10:00 으로 바뀌었음)
            date: row.audit_at ? toLocalDatetimeLocalStr(new Date(row.audit_at))
                 : (row.audit_date ? row.audit_date + 'T00:00' : toLocalDatetimeLocalStr()),
            audit_date: row.audit_date,
            facility_id: row.facility_id,
            site_id: row.site_id,
            audit_at: row.audit_at || null,
            inspector: row.inspector || '점검자',
            manager: row.manager || '',
            weather: row.weather || '',
            temperature: row.temperature || '',
            signature: row.signature_data || null,
            decision: row.decision || '',
            checklist: row.items || {},
            actionNotes: row.note || '',
            updated_at: row.updated_at
          };
        });
        cloudAudits.sort(function (a, b) {
          return new Date(b.date || 0) - new Date(a.date || 0) || new Date(b.updated_at || 0) - new Date(a.updated_at || 0);
        });
        localStorage.setItem('bongplay_safety_audit_logs', JSON.stringify(cloudAudits));
        results.safety_audits = cloudAudits.length;
      }

      // 2. safety_consents
      // anon 직접 SELECT 는 RLS 로 "당일" 건만 보이므로, 운영자 인증 RPC(최근 3일)를 우선 사용한다.
      var rConsents = null;
      var staffCode = (window.BongplayAuth && BongplayAuth.getAccessCode) ? BongplayAuth.getAccessCode() : null;
      if (staffCode) {
        var rpcConsents = await rpc('get_today_consents_secure', { p_access_code: staffCode });
        if (rpcConsents.ok && Array.isArray(rpcConsents.data)) rConsents = rpcConsents;
      }
      if (!rConsents) rConsents = await select('safety_consents', '?select=*&order=updated_at.desc&limit=200');
      if (rConsents.ok && Array.isArray(rConsents.data)) {
        var cloudConsents = rConsents.data.map(function (row) {
          return {
            id: row.id,
            site_id: row.site_id || 'bongplay_bonghwa',
            visit_id: row.visit_id,
            household_id: row.household_id,
            booking_id: row.booking_id,
            campaign_id: row.campaign_id,
            passCode: row.pass_code,
            isIssued: (row.is_issued !== undefined) ? row.is_issued : false,
            arrival_at: row.arrival_at,
            ticket_issued_at: row.ticket_issued_at,
            entry_at: row.entry_at,
            exit_at: row.exit_at,
            stay_duration_minutes: row.stay_duration_minutes,
            guardianName: row.guardian_name,
            guardianPhone: row.guardian_phone,
            residence: row.residence,
            children: row.children || [],
            adult_count: row.adult_count,
            child_count: row.child_count,
            party_size: row.party_size,
            created_at: row.created_at,
            createdDate: row.created_date,
            created_date: row.created_date,
            timestamp: row.timestamp_text,
            ticket_ids: row.ticket_ids,
            signatureData: row.signature_data,
            consentMarketing: row.consent_marketing,
            status: row.status || 'active',
            inside_count: row.inside_count,
            returned_count: row.returned_count,
            gate_status: row.gate_status,
            queue_number: row.queue_number,
            queue_id: row.queue_id,
            cancelled_at: row.cancelled_at || null,
            cancel_reason: row.cancel_reason || null,
            legal_hold_until: row.legal_hold_until || null,
            pii_masked_at: row.pii_masked_at || null
          };
        });
        // 서버 응답에 없는 로컬 기록(어제 이전 접수분, 미전송분, 로컬 반납 상태)을 덮어써 지우지 않도록 병합한다.
        // 기기에 남기는 개인정보는 요일 탭 조회 범위인 최근 7일로 제한한다.
        try {
          var store = getStorage() || localStorage;
          var cloudIds = {};
          var localConsents = JSON.parse((store ? store.getItem('bongplay_safety_consents') : null) || '[]');
          var localMap = {};
          localConsents.forEach(function (lc) { if (lc && lc.id) localMap[lc.id] = lc; });
          cloudConsents = cloudConsents.map(function (c) {
            cloudIds[c.id] = true;
            var lc = localMap[c.id];
            if (lc) {
              if (c.inside_count == null && lc.inside_count != null) c.inside_count = lc.inside_count;
              if (c.returned_count == null && lc.returned_count != null) c.returned_count = lc.returned_count;
              if (!c.return_history && lc.return_history) c.return_history = lc.return_history;
              if (!c.gate_status && lc.gate_status) c.gate_status = lc.gate_status;
              if (c.queue_number == null && lc.queue_number != null) c.queue_number = lc.queue_number;
              if (!c.queue_id && lc.queue_id) c.queue_id = lc.queue_id;
              if (!c.entry_at && lc.entry_at) c.entry_at = lc.entry_at;
              if (!c.exit_at && lc.exit_at) c.exit_at = lc.exit_at;
            }
            return c;
          });
          var keepFrom = toLocalDateStr(new Date(Date.now() - 7 * 86400000));
          localConsents.forEach(function (c) {
            var d = c.created_date || c.createdDate || (c.arrival_at || '').slice(0, 10);
            if (c && c.id && !cloudIds[c.id] && d && d >= keepFrom) cloudConsents.push(c);
          });
          cloudConsents.sort(function (a, b) {
            return new Date(b.arrival_at || b.created_date || 0) - new Date(a.arrival_at || a.created_date || 0);
          });
          if (store) store.setItem('bongplay_safety_consents', JSON.stringify(cloudConsents));
        } catch (mergeErr) {}
        results.safety_consents = cloudConsents.length;
      }

      // 3. ticket_ledger
      var rTickets = await select('ticket_ledger', '?select=*&order=issued_at.desc&limit=400');
      if (rTickets.ok && Array.isArray(rTickets.data)) {
        var storeL = getStorage() || localStorage;
        try {
          var localTickets = JSON.parse((storeL ? storeL.getItem('bongplay_ticket_ledger') : null) || '[]');
          var ltMap = {};
          localTickets.forEach(function (lt) { if (lt && lt.ticket_id) ltMap[lt.ticket_id] = lt; });
          var mergedTickets = rTickets.data.map(function (ct) {
            var lt = ltMap[ct.ticket_id];
            if (lt) {
              delete ltMap[ct.ticket_id];
              if (!ct.return_status && lt.return_status) ct.return_status = lt.return_status;
              if (!ct.exited_at && lt.exited_at) ct.exited_at = lt.exited_at;
            }
            return ct;
          });
          Object.keys(ltMap).forEach(function (k) { mergedTickets.unshift(ltMap[k]); });
          if (storeL) storeL.setItem('bongplay_ticket_ledger', JSON.stringify(mergedTickets));
          results.ticket_ledger = mergedTickets.length;
        } catch (tErr) {
          if (storeL) storeL.setItem('bongplay_ticket_ledger', JSON.stringify(rTickets.data));
          results.ticket_ledger = rTickets.data.length;
        }
      }

      // 3-1. order_items (POS 결제 원장) — 마감 PC가 매표 PC의 결제를 집계할 수 있도록 최근 3일분 수신
      //      서버에 아직 올라가지 않은 이 기기의 주문(아웃박스 대기분)은 지우지 않고 병합합니다.
      var since = toLocalDateStr(new Date(Date.now() - 2 * 24 * 3600 * 1000));
      var rOrders = await select('order_items', '?select=*&purchased_at=gte.' + since + 'T00:00:00&order=purchased_at.desc&limit=2000');
      if (rOrders.ok && Array.isArray(rOrders.data)) {
        var byId = {};
        rOrders.data.forEach(function (row) {
          var key = row.id || row.item_id;
          if (key) byId[key] = Object.assign({}, row, { id: key });
        });
        try {
          var localOrders = JSON.parse(localStorage.getItem('bongplay_order_items') || '[]');
          localOrders.forEach(function (row) {
            var key = row.id || row.item_id;
            if (key && !byId[key]) byId[key] = row;
          });
        } catch (e) {}
        var mergedOrders = Object.keys(byId).map(function (k) { return byId[k]; });
        mergedOrders.sort(function (a, b) {
          return new Date(b.purchased_at || b.created_at || 0) - new Date(a.purchased_at || a.created_at || 0);
        });
        localStorage.setItem('bongplay_order_items', JSON.stringify(mergedOrders));
        results.order_items = rOrders.data.length;
      }

      // 3-2. order_payments (결제수단별 수납 원장 — 복합 결제/취소 상태 포함)
      var rPays = await select('order_payments', '?select=*&paid_at=gte.' + since + 'T00:00:00&order=paid_at.desc&limit=2000');
      if (rPays.ok && Array.isArray(rPays.data)) {
        var payById = {};
        rPays.data.forEach(function (row) { if (row.id) payById[row.id] = row; });
        try {
          var localPays = JSON.parse(localStorage.getItem('bongplay_order_payments') || '[]');
          localPays.forEach(function (row) { if (row.id && !payById[row.id]) payById[row.id] = row; });
        } catch (e) {}
        var mergedPays = Object.keys(payById).map(function (k) { return payById[k]; });
        mergedPays.sort(function (a, b) { return new Date(b.paid_at || 0) - new Date(a.paid_at || 0); });
        localStorage.setItem('bongplay_order_payments', JSON.stringify(mergedPays));
        results.order_payments = rPays.data.length;
      }

      // 3-3. customer_experience_surveys (퇴장 설문 — 손님 폰·퇴장 태블릿에서 올라온 응답, 최근 30일)
      if (!isGuestMode()) {
        var srvSince = toLocalDateStr(new Date(Date.now() - 30 * 86400000));
        var rSrv = await select('customer_experience_surveys', '?select=*&submitted_at=gte.' + srvSince + 'T00:00:00&order=submitted_at.desc&limit=1000');
        if (rSrv.ok && Array.isArray(rSrv.data)) {
          var srvById = {};
          rSrv.data.forEach(function (row) { if (row.id) srvById[row.id] = row; });
          try {
            var localSrv = JSON.parse(localStorage.getItem('bongplay_customer_experience_surveys') || '[]');
            localSrv.forEach(function (row) { if (row && row.id && !srvById[row.id]) srvById[row.id] = row; });
          } catch (e) {}
          var mergedSrv = Object.keys(srvById).map(function (k) { return srvById[k]; });
          mergedSrv.sort(function (a, b) { return new Date(b.submitted_at || b.created_at || 0) - new Date(a.submitted_at || a.created_at || 0); });
          localStorage.setItem('bongplay_customer_experience_surveys', JSON.stringify(mergedSrv.slice(0, 1000)));
          results.customer_experience_surveys = rSrv.data.length;
        }
      }

      // 4. sales_records
      var rSales = await select('sales_records', '?select=*&order=date.desc&limit=90');
      if (rSales.ok && Array.isArray(rSales.data)) {
        var cloudSales = rSales.data.map(function (s) {
          return {
            date: s.date,
            opMode: s.op_mode || 'weekday',
            targetRevenue: Number(s.target_revenue) || 0,
            targetVisitors: Number(s.target_visitors) || 0,
            child: Number(s.child) || 0,
            adult: Number(s.adult) || 0,
            group: Number(s.group) || 0,
            ticketRevenue: Number(s.ticket_revenue) || 0,
            extraRevenue: Number(s.extra_revenue) || 0,
            totalVisitors: Number(s.total_visitors) || 0,
            totalRevenue: Number(s.total_revenue) || 0,
            isSafe: s.is_safe !== undefined ? s.is_safe : true,
            memo: s.memo || '',
            channels: s.channels || null,
            dataSource: s.data_source || 'manual'
          };
        });
        if(window.BongplayFinance) cloudSales=cloudSales.filter(s=>s.date>=BongplayFinance.startDate);
        cloudSales.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
        localStorage.setItem('bongtteurak_actual_records_v4', JSON.stringify(cloudSales));

        var todayStr = toLocalDateStr(new Date());
        var todaySales = cloudSales.find(function (s) { return s.date === todayStr; });
        var dashData = {
          date: todayStr,
          todayRevenue: todaySales ? todaySales.totalRevenue : 0,
          todayVisitors: todaySales ? todaySales.totalVisitors : 0,
          monthRevenue: cloudSales.reduce(function (sum, s) { return sum + (Number(s.totalRevenue) || 0); }, 0)
        };
        localStorage.setItem('bongplay_dashboard_data', JSON.stringify(dashData));
        localStorage.setItem('bongtteurak_dashboard_data', JSON.stringify(dashData));
        results.sales_records = cloudSales.length;
      }

      // 5. closing_records
      var rClosing = await select('closing_records', '?select=*&order=date.desc&limit=30');
      if (rClosing.ok && Array.isArray(rClosing.data)) {
        localStorage.setItem('bongplay_closing_records_history', JSON.stringify(rClosing.data));
        var todayStr2 = toLocalDateStr(new Date());
        var todayClose = rClosing.data.find(function (c) { return c.date === todayStr2; });
        if (todayClose) {
          var closeData = {
            date: todayClose.date,
            manager: todayClose.manager || todayClose.settled_by,
            staff: todayClose.staff,
            cash: todayClose.cash,
            actualCash: todayClose.actual_cash,
            diff: todayClose.diff,
            notes: todayClose.notes,
            is_locked: !!todayClose.is_locked,
            locked_at: todayClose.locked_at || null
          };
          localStorage.setItem('bongplay_closing_board_data', JSON.stringify(closeData));
          localStorage.setItem('bongtteurak_closing_board_data', JSON.stringify(closeData));
        }
        results.closing_records = rClosing.data.length;
      }

      if(window.BongplayFinance) BongplayFinance.reconcile();
      notifyDataChange({ type: 'CLOUD_PULL_SUCCESS', results: results });
      return { ok: true, results: results };
    } catch (e) {
      console.warn('pullAll error:', e);
      return { ok: false, error: String(e) };
    }
  }

  /* ---------- Supabase Realtime WebSocket 구독 초기화 ---------- */
  var supabaseRealtimeClient = null;
  function initRealtime() {
    if (isGuestMode()) return;
    var cfg = getConfig();
    if (!cfg || !global.supabase || !global.supabase.createClient) return;

    try {
      if (!supabaseRealtimeClient) {
        supabaseRealtimeClient = global.supabase.createClient(cfg.url, cfg.key);
      }
      var channel = supabaseRealtimeClient.channel('bongplay-realtime-bus');
      var tables = ['safety_consents', 'safety_audits', 'sales_records', 'closing_records', 'ticket_ledger', 'order_items', 'order_payments'];

      tables.forEach(function (tbl) {
        channel.on('postgres_changes', { event: '*', schema: 'public', table: tbl }, function (payload) {
          if (!isGuestMode()) pullAll();
        });
      });

      channel.subscribe(function (status) {
        console.log('[Supabase Realtime Channel Status]', status);
      });
    } catch (e) {
      console.warn('Realtime init error:', e);
    }
  }

  /* ---------- 연결 테스트 ---------- */
  async function testConnection() {
    var cfg = getConfig();
    if (!cfg) return { ok: false, msg: 'Supabase URL/Key 설정이 없습니다.' };
    var _fetch = getFetch();
    if (!_fetch || !isOnline()) return { ok: false, msg: '네트워크 연결 불가 (오프라인 상태)' };
    try {
      var res = await _fetch(cfg.url + '/rest/v1/sales_records?select=id&limit=1', {
        headers: { 'apikey': cfg.key, 'Authorization': 'Bearer ' + cfg.key }
      });
      if (res.ok) return { ok: true, msg: '연결 성공 (Supabase 클라우드 온라인)' };
      if (res.status === 401 || res.status === 403) return { ok: false, msg: 'API 키 권한 오류 (HTTP ' + res.status + ')' };
      return { ok: false, msg: '서버 응답 오류 (HTTP ' + res.status + ')' };
    } catch (e) {
      return { ok: false, msg: '네트워크 연결 불가 (오프라인 상태)' };
    }
  }

  /* ---------- CSV 다운로드 ---------- */
  function toCsv(rows) {
    if (!rows || !rows.length) return '';
    var keys = Object.keys(rows[0]);
    var esc = function (v) {
      if (v === null || v === undefined) return '';
      if (typeof v === 'object') v = JSON.stringify(v);
      v = String(v);
      return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    };
    return keys.join(',') + '\n' +
      rows.map(function (r) { return keys.map(function (k) { return esc(r[k]); }).join(','); }).join('\n');
  }
  function downloadCsv(filename, rows) {
    var csv = toCsv(rows);
    if (!csv) { alert('내보낼 데이터가 없습니다.'); return; }
    var blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  /* ---------- 라이프사이클 이벤트 & 백그라운드 동기화 ---------- */
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('DOMContentLoaded', function () {
      openIndexedDb().then(function () {
        refreshPendingCount().then(function () {
          notifyStatus();
          if (isOnline()) {
            flushOutbox();
            if (!isGuestMode()) {
              pullAll();
              initRealtime();
            }
          }
        });
      });
    });

    window.addEventListener('online', function () {
      notifyStatus();
      flushOutbox();
      if (!isGuestMode()) {
        pullAll();
        initRealtime();
      }
    });

    window.addEventListener('offline', function () {
      notifyStatus();
    });

    window.addEventListener('focus', function () {
      if (isOnline() && isConfigured()) {
        flushOutbox();
        if (!isGuestMode()) {
          pullAll();
        }
      }
    });

    // 10초마다 아웃박스 동기화 확인 (브라우저 DOM 환경)
    if (typeof window.document !== 'undefined') {
      setInterval(function () {
        if (isOnline() && isConfigured() && !isFlushing) {
          flushOutbox();
        }
      }, 10000);
    }
  }

  // 전역 API 노출
  global.BongplaySync = {
    getConfig: getConfig,
    setConfig: setConfig,
    isConfigured: isConfigured,
    getDeviceId: getDeviceId,
    getDeviceLabel: getDeviceLabel,
    setDeviceLabel: setDeviceLabel,
    upsert: upsert,
    patch: patch,
    select: select,
    rpc: rpc,
    remove: remove,
    delete: remove,
    pullAll: pullAll,
    getCached: getCached,
    getQueue: getQueue,
    clearQueue: clearQueue,
    flushQueue: flushQueue,
    flushOutbox: flushOutbox,
    getPendingCount: refreshPendingCount,
    testConnection: testConnection,
    getStatus: getStatus,
    onStatusChange: onStatusChange,
    onDataChange: onDataChange,
    broadcast: broadcast,
    initRealtime: initRealtime,
    toLocalTimeStr: toLocalTimeStr,
    toLocalDateStr: toLocalDateStr,
    toLocalDatetimeLocalStr: toLocalDatetimeLocalStr,
    downloadCsv: downloadCsv,
    renderBadge: renderBadge,
    updateAllBadges: updateAllBadges
  };
})(window);
