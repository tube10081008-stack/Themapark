// 봉플레이 출근 도장 (출퇴근 기록) — 3D 메타버스 매표동 모드
// - 직원별 PIN 4자리, 등록된 매표동 태블릿에서만 기록, 휴게 기록 없음, 기록 수정은 대표만
// - 저장소 두 가지: 'demo'(이 기기 localStorage, 시범용) / 'server'(Supabase RPC, 운영용)
//   window.BONGPLAY_ATT_CONFIG = { mode: 'server', url: 'https://<project>.supabase.co', key: '<publishable key>' }
//   설정이 없으면 시범판(demo)으로 동작하며 화면에 '시범판'이라고 표시한다.
(function () {
  'use strict';

  const CFG = Object.assign({ mode: 'demo' }, window.BONGPLAY_ATT_CONFIG || {});
  const IS_SERVER = CFG.mode === 'server' && CFG.url && CFG.key;
  const LS = { db: 'bp_att_demo_db_v1', device: 'bp_att_device_v1' };
  const LOCK_MAX = 5, LOCK_MIN = 5;

  const STAFF_LOOK = {
    hong_seonghyeon: { emoji: '🧑‍💼', color: '#0B4A2B' },
    kim_juseong: { emoji: '🦺', color: '#1F5FBF' },
    lim_juhyeong: { emoji: '🧭', color: '#7A3FB8' },
    kim_nayeon: { emoji: '🎟️', color: '#E2558B' }
  };
  const DEFAULT_STAFF = [
    { id: 'hong_seonghyeon', name: '홍성현', role: '대표', is_owner: true },
    { id: 'kim_juseong', name: '김주성', role: 'COO · 운영 총괄' },
    { id: 'lim_juhyeong', name: '임주형', role: 'CSO · 전략 총괄' },
    { id: 'kim_nayeon', name: '김나연', role: '주말 스태프' }
  ];
  const CHEERS = {
    in: ['오늘도 안전하게 시작해요!', '아이들이 기다리고 있어요!', '봉플레이 문을 열 시간!', '오늘도 반가워요!'],
    out: ['오늘도 수고 많으셨어요!', '푹 쉬고 내일 만나요!', '오늘 하루 고마워요!', '집까지 조심히 가세요!']
  };

  // ---------- 시간 도우미 (KST) ----------
  const kstDate = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(d);
  const kstHM = (iso) => iso ? new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso)) : '';
  const fmtDur = (a, b) => { if (!a || !b) return ''; const m = Math.max(0, Math.round((new Date(b) - new Date(a)) / 60000)); return `${Math.floor(m / 60)}시간 ${String(m % 60).padStart(2, '0')}분`; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const randHex = (n) => { const a = new Uint8Array(n); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => { a[i] = Math.floor(Math.random() * 256); }); return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join(''); };
  async function sha256(text) {
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return 'fnv' + (h >>> 0).toString(16);
  }
  function streakOf(days, today) {
    const set = new Set(days); let n = 0; const d = new Date(today + 'T12:00:00+09:00');
    if (!set.has(today)) d.setDate(d.getDate() - 1);
    while (set.has(kstDate(d))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  // ---------- 시범판 저장소 (이 기기 안에서만) ----------
  const Demo = {
    load() { try { return JSON.parse(localStorage.getItem(LS.db)) || null; } catch (e) { return null; } },
    save(db) { try { localStorage.setItem(LS.db, JSON.stringify(db)); } catch (e) {} },
    db() {
      let db = this.load();
      if (!db) { db = { salt: randHex(8), staff: DEFAULT_STAFF.map((s) => Object.assign({ pin_hash: null, fails: 0, lock_until: 0 }, s)), devices: [], records: [], corrections: [] }; this.save(db); }
      return db;
    },
    token() { try { return localStorage.getItem(LS.device) || ''; } catch (e) { return ''; } },
    async deviceOk(db) { const t = this.token(); if (!t) return null; const h = await sha256(t); return db.devices.find((d) => d.token_hash === h && d.active) || null; },
    async checkPin(db, staff, pin) {
      if (staff.lock_until && Date.now() < staff.lock_until) return { ok: false, error: 'LOCKED', message: `PIN을 여러 번 틀려 ${LOCK_MIN}분 동안 잠겼어요.` };
      if (!staff.pin_hash) return { ok: false, error: 'PIN_NOT_SET', message: '아직 PIN이 없어요. 대표에게 PIN 설정을 부탁해 주세요.' };
      const ok = (await sha256(db.salt + staff.id + pin)) === staff.pin_hash;
      if (!ok) {
        staff.fails = (staff.fails || 0) + 1;
        if (staff.fails >= LOCK_MAX) { staff.lock_until = Date.now() + LOCK_MIN * 60000; staff.fails = 0; }
        this.save(db);
        return { ok: false, error: 'BAD_PIN', message: 'PIN이 맞지 않아요.' };
      }
      staff.fails = 0; staff.lock_until = 0; this.save(db);
      return { ok: true };
    },
    async owner(db, pin) { const o = db.staff.find((s) => s.is_owner); if (!o) return { ok: false, message: '대표 계정이 없어요.' }; return this.checkPin(db, o, pin); },
    async status() {
      const db = this.db(); const dev = await this.deviceOk(db); const today = kstDate(); const month = today.slice(0, 7);
      return {
        server_time: new Date().toISOString(), work_date: today,
        device: dev ? { registered: true, label: dev.label } : { registered: false },
        owner_ready: Boolean(db.staff.find((s) => s.is_owner && s.pin_hash)),
        staff: db.staff.filter((s) => s.active !== false).map((s) => {
          const rec = db.records.find((r) => r.staff_id === s.id && r.work_date === today);
          const days = db.records.filter((r) => r.staff_id === s.id && r.work_date.slice(0, 7) === month && r.check_in).map((r) => r.work_date);
          return { id: s.id, name: s.name, role: s.role, is_owner: !!s.is_owner, pin_set: !!s.pin_hash,
            state: !rec ? 'off' : rec.check_out ? 'out' : 'in', check_in: rec && rec.check_in, check_out: rec && rec.check_out,
            month_days: days, streak: streakOf(db.records.filter((r) => r.staff_id === s.id && r.check_in).map((r) => r.work_date), today) };
        })
      };
    },
    async punch(staffId, pin) {
      const db = this.db(); const dev = await this.deviceOk(db);
      if (!dev) return { ok: false, error: 'DEVICE_NOT_REGISTERED', message: '이 기기는 출근 기록 기기로 등록되지 않았어요. 매표동 태블릿에서 찍어 주세요.' };
      const s = db.staff.find((x) => x.id === staffId); if (!s) return { ok: false, message: '직원을 찾을 수 없어요.' };
      const chk = await this.checkPin(db, s, pin); if (!chk.ok) return chk;
      const today = kstDate(); const now = new Date().toISOString();
      let rec = db.records.find((r) => r.staff_id === staffId && r.work_date === today);
      if (rec && rec.check_out) return { ok: false, error: 'ALREADY_OUT', message: '오늘은 이미 퇴근 도장을 찍었어요. 고칠 일이 있으면 대표에게 말해 주세요.' };
      let kind;
      if (!rec) { rec = { id: 'att_' + today + '_' + staffId, staff_id: staffId, work_date: today, check_in: now, check_out: null, device_id: dev.id, corrected: false }; db.records.push(rec); kind = 'in'; }
      else { rec.check_out = now; rec.out_device_id = dev.id; kind = 'out'; }
      this.save(db);
      return { ok: true, kind, at: now, record: rec };
    },
    async registerDevice(ownerPin, label) {
      const db = this.db(); const chk = await this.owner(db, ownerPin); if (!chk.ok) return chk;
      const token = randHex(24); const dev = { id: 'dev_' + randHex(4), label: label || '매표동 태블릿', token_hash: await sha256(token), active: true, registered_at: new Date().toISOString() };
      db.devices.push(dev); this.save(db); try { localStorage.setItem(LS.device, token); } catch (e) {}
      return { ok: true, device: { id: dev.id, label: dev.label } };
    },
    async unregisterThisDevice(ownerPin) {
      const db = this.db(); const chk = await this.owner(db, ownerPin); if (!chk.ok) return chk;
      const dev = await this.deviceOk(db); if (dev) dev.active = false; this.save(db);
      try { localStorage.removeItem(LS.device); } catch (e) {}
      return { ok: true };
    },
    async bootstrapOwner(pin) {
      const db = this.db(); const o = db.staff.find((s) => s.is_owner);
      if (o.pin_hash) return { ok: false, message: '대표 PIN이 이미 있어요.' };
      o.pin_hash = await sha256(db.salt + o.id + pin); this.save(db); return { ok: true };
    },
    async setPin(ownerPin, staffId, newPin) {
      const db = this.db(); const chk = await this.owner(db, ownerPin); if (!chk.ok) return chk;
      const s = db.staff.find((x) => x.id === staffId); if (!s) return { ok: false, message: '직원을 찾을 수 없어요.' };
      s.pin_hash = await sha256(db.salt + s.id + newPin); s.fails = 0; s.lock_until = 0; this.save(db); return { ok: true };
    },
    async list(ownerPin, from, to) {
      const db = this.db(); const chk = await this.owner(db, ownerPin); if (!chk.ok) return chk;
      const name = (id) => (db.staff.find((s) => s.id === id) || {}).name || id;
      return { ok: true,
        records: db.records.filter((r) => r.work_date >= from && r.work_date <= to).sort((a, b) => (a.work_date + a.staff_id).localeCompare(b.work_date + b.staff_id)).map((r) => Object.assign({ staff_name: name(r.staff_id) }, r)),
        corrections: db.corrections.filter((c) => c.work_date >= from && c.work_date <= to) };
    },
    async edit(ownerPin, staffId, workDate, checkIn, checkOut, reason) {
      const db = this.db(); const chk = await this.owner(db, ownerPin); if (!chk.ok) return chk;
      if (!reason || reason.trim().length < 2) return { ok: false, message: '수정 사유를 적어 주세요.' };
      if (checkIn && checkOut && new Date(checkOut) < new Date(checkIn)) return { ok: false, message: '퇴근 시각이 출근보다 빨라요.' };
      let rec = db.records.find((r) => r.staff_id === staffId && r.work_date === workDate);
      const before = rec ? { check_in: rec.check_in, check_out: rec.check_out } : null;
      if (!rec) { rec = { id: 'att_' + workDate + '_' + staffId, staff_id: staffId, work_date: workDate, check_in: null, check_out: null, device_id: null }; db.records.push(rec); }
      rec.check_in = checkIn || null; rec.check_out = checkOut || null; rec.corrected = true;
      db.corrections.push({ id: 'cor_' + randHex(4), staff_id: staffId, work_date: workDate, before, after: { check_in: rec.check_in, check_out: rec.check_out }, reason: reason.trim(), by: 'owner', at: new Date().toISOString() });
      this.save(db); return { ok: true };
    }
  };

  // ---------- 운영 저장소 (Supabase RPC) ----------
  const Server = {
    token() { try { return localStorage.getItem(LS.device) || ''; } catch (e) { return ''; } },
    async rpc(fn, params) {
      try {
        const res = await fetch(CFG.url.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: CFG.key, 'Content-Type': 'application/json' }, body: JSON.stringify(params || {}) });
        const data = await res.json().catch(() => null);
        if (!res.ok) return { ok: false, error: 'HTTP_' + res.status, message: (data && (data.message || data.hint)) || '서버 오류가 났어요. 잠시 뒤 다시 시도해 주세요.' };
        return data && typeof data === 'object' ? data : { ok: false, message: '서버 응답을 읽지 못했어요.' };
      } catch (e) { return { ok: false, error: 'NETWORK', message: '인터넷 연결을 확인해 주세요. 기록되지 않았어요.' }; }
    },
    status() { return this.rpc('att_status', { p_device_token: this.token() || null }); },
    punch(staffId, pin) { return this.rpc('att_punch', { p_device_token: this.token() || null, p_staff_id: staffId, p_pin: pin }); },
    async registerDevice(ownerPin, label) { const r = await this.rpc('att_owner_register_device', { p_owner_pin: ownerPin, p_label: label }); if (r.ok && r.device_token) { try { localStorage.setItem(LS.device, r.device_token); } catch (e) {} delete r.device_token; } return r; },
    async unregisterThisDevice(ownerPin) { const r = await this.rpc('att_owner_unregister_device', { p_owner_pin: ownerPin, p_device_token: this.token() || null }); if (r.ok) { try { localStorage.removeItem(LS.device); } catch (e) {} } return r; },
    async bootstrapOwner() { return { ok: false, message: '운영판의 대표 PIN 최초 등록은 관리자가 DB에서 합니다.' }; },
    setPin(ownerPin, staffId, newPin) { return this.rpc('att_owner_set_pin', { p_owner_pin: ownerPin, p_staff_id: staffId, p_new_pin: newPin }); },
    list(ownerPin, from, to) { return this.rpc('att_owner_list', { p_owner_pin: ownerPin, p_from: from, p_to: to }); },
    edit(ownerPin, staffId, workDate, checkIn, checkOut, reason) { return this.rpc('att_owner_edit', { p_owner_pin: ownerPin, p_staff_id: staffId, p_work_date: workDate, p_check_in: checkIn || null, p_check_out: checkOut || null, p_reason: reason }); }
  };
  const Store = IS_SERVER ? Server : Demo;

  // ---------- 화면 ----------
  const css = `
  #att-btn{margin-left:8px}
  #att-panel{position:fixed;top:72px;right:14px;bottom:14px;width:min(430px,calc(100vw - 28px));z-index:60;display:none;flex-direction:column;gap:10px;background:rgba(12,19,40,.9);border:1px solid rgba(255,255,255,.22);border-radius:22px;padding:16px;color:#fff;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:0 18px 40px rgba(0,0,0,.35);overflow:auto;font-family:var(--font-body)}
  #att-panel.show{display:flex}
  .att-head{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
  .att-title{font-family:var(--font-display);font-size:26px;color:#FFD54F;line-height:1.1}
  .att-clock{font-family:var(--font-display);font-size:40px;letter-spacing:1px;line-height:1}
  .att-date{font-size:13px;opacity:.85;margin-top:2px}
  .att-chip{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;background:rgba(255,255,255,.12);margin:2px 4px 0 0}
  .att-chip.ok{background:rgba(105,240,174,.18);color:#69F0AE}.att-chip.no{background:rgba(255,128,128,.18);color:#FF9E9E}.att-chip.demo{background:rgba(255,213,79,.18);color:#FFD54F}
  .att-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .att-card{border:0;cursor:pointer;text-align:left;border-radius:18px;padding:12px;background:rgba(255,255,255,.08);color:#fff;display:flex;flex-direction:column;gap:6px;transition:transform .12s, background .12s}
  .att-card:active{transform:scale(.97)}.att-card:hover{background:rgba(255,255,255,.14)}
  .att-ava{width:46px;height:46px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:26px;box-shadow:0 0 0 3px rgba(255,255,255,.25)}
  .att-name{font-family:var(--font-display);font-size:20px}.att-role{font-size:11.5px;opacity:.8}
  .att-st{font-size:12.5px;font-weight:700}.att-st.in{color:#69F0AE}.att-st.out{color:#80D8FF}.att-st.off{color:#c9d1e3}
  .att-foot{display:flex;gap:8px;margin-top:auto}
  .att-foot button,.att-btn2{flex:1;border:0;border-radius:14px;padding:11px;font-weight:800;font-size:14px;cursor:pointer;background:rgba(255,255,255,.12);color:#fff}
  .att-btn2.pri{background:#FFD54F;color:#132146}.att-btn2.red{background:#FF6B6B;color:#fff}
  #att-modal{position:fixed;inset:0;z-index:80;display:none;align-items:center;justify-content:center;background:rgba(5,10,25,.55);padding-top:64px}
  #att-modal.show{display:flex}
  .att-box{width:min(380px,calc(100vw - 24px));max-height:calc(100dvh - 88px);overflow:auto;background:#0E1630;border:1px solid rgba(255,255,255,.22);border-radius:24px;padding:18px;color:#fff;font-family:var(--font-body)}
  .att-box h3{font-family:var(--font-display);font-weight:400;font-size:24px;margin:0 0 4px;color:#FFD54F}
  .att-box p{margin:0 0 10px;font-size:13.5px;opacity:.9;line-height:1.5}
  .att-dots{display:flex;justify-content:center;gap:14px;margin:12px 0}
  .att-dots i{width:16px;height:16px;border-radius:50%;border:2px solid #FFD54F}.att-dots i.on{background:#FFD54F}
  .att-pad{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
  .att-pad button{border:0;border-radius:16px;padding:16px 0;font-size:24px;font-weight:800;background:rgba(255,255,255,.1);color:#fff;cursor:pointer}
  .att-pad button:active{background:rgba(255,213,79,.35)}
  .att-err{min-height:20px;color:#FF9E9E;font-size:13px;text-align:center;font-weight:700}
  .att-row{display:flex;gap:8px;margin-top:12px}
  .att-stamp{position:fixed;inset:0;z-index:90;display:none;align-items:center;justify-content:center;pointer-events:none}
  .att-stamp.show{display:flex}
  .att-stamp .seal{width:250px;height:250px;border-radius:50%;border:10px solid #E53935;color:#E53935;background:rgba(255,255,255,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:var(--font-display);transform:rotate(-14deg) scale(2.2);opacity:0;animation:attStamp .55s cubic-bezier(.2,1.6,.4,1) forwards;box-shadow:0 20px 50px rgba(0,0,0,.35)}
  .att-stamp .seal.out{border-color:#1F5FBF;color:#1F5FBF}
  .att-stamp .seal b{font-size:44px;line-height:1}.att-stamp .seal span{font-size:30px}.att-stamp .seal small{font-size:15px;margin-top:4px}
  @keyframes attStamp{to{transform:rotate(-14deg) scale(1);opacity:1}}
  .att-conf{position:fixed;top:-40px;font-size:28px;z-index:91;pointer-events:none;animation:attFall 1.8s linear forwards}
  @keyframes attFall{to{transform:translateY(110vh) rotate(540deg)}}
  .att-cal{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin-top:6px}
  .att-cal div{aspect-ratio:1;border-radius:8px;background:rgba(255,255,255,.07);display:flex;align-items:center;justify-content:center;font-size:12px;position:relative}
  .att-cal div.w{font-size:0;background:rgba(255,213,79,.22)}.att-cal div.w::after{content:'🐾';font-size:17px}
  .att-cal div.t{box-shadow:0 0 0 2px #FFD54F inset}.att-cal div.h{background:transparent}
  .att-badge{display:inline-block;margin-top:8px;padding:6px 12px;border-radius:999px;background:linear-gradient(90deg,#FFD54F,#FF80AB);color:#132146;font-weight:800;font-size:13px}
  .att-tabs{display:flex;gap:6px;margin:8px 0}
  .att-tabs button{flex:1;border:0;border-radius:12px;padding:8px;font-weight:800;background:rgba(255,255,255,.1);color:#fff;cursor:pointer}.att-tabs button.on{background:#FFD54F;color:#132146}
  .att-tbl{width:100%;border-collapse:collapse;font-size:12.5px}
  .att-tbl th,.att-tbl td{border-bottom:1px solid rgba(255,255,255,.12);padding:6px 4px;text-align:left}
  .att-tbl th{color:#FFD54F;font-weight:700}.att-tbl td.c{text-align:center}
  .att-in{width:100%;border-radius:10px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:#fff;padding:8px;font-size:14px;margin:4px 0 8px;font-family:inherit}
  .att-lbl{font-size:12px;opacity:.85}
  .att-mini{border:0;border-radius:9px;padding:4px 9px;font-weight:700;font-size:12px;cursor:pointer;background:rgba(255,255,255,.14);color:#fff}`;

  let app = null, state = null, ownerPin = null, clockTimer = null, refreshTimer = null, open = false;
  const $ = (id) => document.getElementById(id);

  function injectUI() {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const anchor = $('btn-mode-explore');
    const btn = document.createElement('button');
    btn.id = 'att-btn'; btn.type = 'button'; btn.className = 'seg-btn'; btn.textContent = '⏰ 출근 도장';
    if (anchor && anchor.parentElement) anchor.parentElement.appendChild(btn); else document.body.appendChild(btn);
    btn.addEventListener('click', () => (open ? closePanel() : openPanel()));
    const panel = document.createElement('section'); panel.id = 'att-panel'; panel.setAttribute('aria-label', '출퇴근 기록'); document.body.appendChild(panel);
    const modal = document.createElement('div'); modal.id = 'att-modal'; modal.innerHTML = '<div class="att-box" id="att-box"></div>'; document.body.appendChild(modal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
    const stamp = document.createElement('div'); stamp.className = 'att-stamp'; stamp.id = 'att-stamp'; document.body.appendChild(stamp);
  }

  function sfx(name) { try { window.MV_SFX && window.MV_SFX[name] && window.MV_SFX[name](); } catch (e) {} }

  async function refresh() {
    const r = await Store.status();
    if (r && r.ok === false) { state = null; renderPanel(r.message); return; }
    state = r; renderPanel(); syncNpcs();
  }

  function renderPanel(errMsg) {
    const p = $('att-panel'); if (!p) return;
    const dev = state && state.device;
    const cards = state ? state.staff.map((s) => {
      const look = STAFF_LOOK[s.id] || { emoji: '🙂', color: '#455A64' };
      const st = s.state === 'in' ? `근무 중 · ${kstHM(s.check_in)} 출근` : s.state === 'out' ? `퇴근 ${kstHM(s.check_out)} · ${fmtDur(s.check_in, s.check_out)}` : '아직 출근 전';
      return `<button class="att-card" type="button" data-staff="${esc(s.id)}"><div style="display:flex;gap:10px;align-items:center"><div class="att-ava" style="background:${look.color}">${look.emoji}</div><div><div class="att-name">${esc(s.name)}</div><div class="att-role">${esc(s.role)}</div></div></div><div class="att-st ${s.state}">${s.state === 'in' ? '🟢' : s.state === 'out' ? '🔵' : '⚪'} ${st}</div>${s.streak >= 2 ? `<div class="att-role">🔥 ${s.streak}일 연속 출근</div>` : ''}</button>`;
    }).join('') : '';
    p.innerHTML = `
      <div class="att-head"><div><div class="att-title">⏰ 출근 도장</div><div class="att-date" id="att-date"></div></div><div style="text-align:right"><div class="att-clock" id="att-clock">--:--</div></div></div>
      <div>${!IS_SERVER ? '<span class="att-chip demo">🧪 시범판 · 이 기기에만 저장</span>' : ''}${dev ? (dev.registered ? `<span class="att-chip ok">✅ ${esc(dev.label)}</span>` : '<span class="att-chip no">⛔ 등록되지 않은 기기 · 기록 불가</span>') : ''}</div>
      ${errMsg ? `<div class="att-err">${esc(errMsg)}</div>` : ''}
      ${state && !state.owner_ready && !IS_SERVER ? '<p style="font-size:13px;opacity:.9;margin:0">처음 쓰는 기기예요. 아래 <b>🔑 대표 관리</b>에서 대표 PIN부터 만들어 주세요.</p>' : ''}
      <div class="att-grid">${cards}</div>
      <p style="font-size:11.5px;opacity:.7;margin:0">카드를 누르고 PIN 4자리를 입력하면 도장이 찍혀요. 휴게시간은 따로 찍지 않아요. 기록을 고칠 일은 대표에게 말해 주세요.</p>
      <div class="att-foot"><button type="button" id="att-owner">🔑 대표 관리</button><button type="button" id="att-close">닫기</button></div>`;
    p.querySelectorAll('.att-card').forEach((b) => b.addEventListener('click', () => onStaff(b.dataset.staff)));
    $('att-owner').addEventListener('click', onOwner);
    $('att-close').addEventListener('click', closePanel);
    tick();
  }

  function tick() {
    const now = state && state.server_time ? new Date(Date.now() + (state._skew || 0)) : new Date();
    const c = $('att-clock'), d = $('att-date');
    if (c) c.textContent = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
    if (d) d.textContent = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'long' }).format(now);
  }

  // ---------- 모달 ----------
  function showModal(html) { $('att-box').innerHTML = html; $('att-modal').classList.add('show'); }
  function closeModal() { $('att-modal').classList.remove('show'); }

  function pinPad(title, sub, onDone) {
    let pin = '';
    showModal(`<h3>${title}</h3><p>${sub}</p><div class="att-dots" id="att-dots">${'<i></i>'.repeat(4)}</div><div class="att-err" id="att-err"></div>
      <div class="att-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-k="${n}">${n}</button>`).join('')}<button type="button" data-k="c">취소</button><button type="button" data-k="0">0</button><button type="button" data-k="b">⌫</button></div>`);
    const dots = () => $('att-dots').querySelectorAll('i').forEach((el, i) => el.classList.toggle('on', i < pin.length));
    $('att-box').querySelectorAll('.att-pad button').forEach((b) => b.addEventListener('click', async () => {
      const k = b.dataset.k; sfx('click');
      if (k === 'c') return closeModal();
      if (k === 'b') { pin = pin.slice(0, -1); return dots(); }
      if (pin.length >= 4) return;
      pin += k; dots();
      if (pin.length === 4) {
        const res = await onDone(pin);
        if (res && res.ok === false) { $('att-err').textContent = res.message || '다시 시도해 주세요.'; pin = ''; setTimeout(dots, 120); }
      }
    }));
  }

  async function onStaff(staffId) {
    if (!state) return;
    const s = state.staff.find((x) => x.id === staffId); if (!s) return;
    if (!state.device || !state.device.registered) {
      showModal(`<h3>⛔ 기록할 수 없는 기기</h3><p>출퇴근 도장은 <b>매표동 태블릿</b>에서만 찍을 수 있어요. 이 기기를 쓰려면 대표가 <b>🔑 대표 관리 → 기기</b>에서 등록해야 해요.</p><div class="att-row"><button class="att-btn2" type="button" onclick="document.getElementById('att-modal').classList.remove('show')">확인</button></div>`);
      return;
    }
    if (s.state === 'out') {
      showModal(`<h3>${esc(s.name)} · 오늘은 퇴근 완료</h3><p>${kstHM(s.check_in)} 출근 → ${kstHM(s.check_out)} 퇴근 (${fmtDur(s.check_in, s.check_out)})<br>고칠 일이 있으면 대표에게 말해 주세요.</p><div class="att-row"><button class="att-btn2" type="button" onclick="document.getElementById('att-modal').classList.remove('show')">확인</button></div>`);
      return;
    }
    const kind = s.state === 'in' ? 'out' : 'in';
    pinPad(`${esc(s.name)} · ${kind === 'in' ? '출근' : '퇴근'} 도장`, `${esc(s.role)} · PIN 4자리를 눌러 주세요.`, async (pin) => {
      const r = await Store.punch(staffId, pin);
      if (!r.ok) return r;
      closeModal(); celebrate(s, r); await refresh();
      return r;
    });
  }

  function celebrate(s, r) {
    const kind = r.kind; sfx(kind === 'in' ? 'fanfare' : 'door');
    const st = $('att-stamp');
    st.innerHTML = `<div class="seal ${kind === 'out' ? 'out' : ''}"><b>${kind === 'in' ? '출근' : '퇴근'}</b><span>${kstHM(r.at)}</span><small>${esc(s.name)}</small></div>`;
    st.classList.add('show');
    if (kind === 'in') for (let i = 0; i < 26; i++) { const e = document.createElement('div'); e.className = 'att-conf'; e.textContent = ['🐾', '⭐', '🌲', '🎉', '🐯'][i % 5]; e.style.left = Math.random() * 100 + 'vw'; e.style.animationDelay = Math.random() * 0.5 + 's'; document.body.appendChild(e); setTimeout(() => e.remove(), 2600); }
    setTimeout(() => st.classList.remove('show'), 1700);
    const cheer = CHEERS[kind][Math.floor(Math.random() * CHEERS[kind].length)];
    app && app.showToast && app.showToast(`${kind === 'in' ? '🟢' : '🔵'} ${s.name} ${kind === 'in' ? '출근' : '퇴근'} ${kstHM(r.at)} · ${cheer}`, 3600);
    setTimeout(() => flyToStaff(s.id, kind), 900);
    setTimeout(() => showBoard(s.id), 1800);
  }

  function showBoard(staffId) {
    const s = state && state.staff.find((x) => x.id === staffId); if (!s) return;
    const today = state.work_date; const [y, m] = today.split('-').map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1)); const days = new Date(Date.UTC(y, m, 0)).getUTCDate(); const pad = first.getUTCDay();
    const set = new Set(s.month_days);
    let cells = ''; for (let i = 0; i < pad; i++) cells += '<div class="h"></div>';
    for (let d = 1; d <= days; d++) { const ds = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; cells += `<div class="${set.has(ds) ? 'w' : ''} ${ds === today ? 't' : ''}">${d}</div>`; }
    const n = s.month_days.length;
    const badge = s.streak >= 5 ? `🏆 ${s.streak}일 연속 출근! 봉플레이 지킴이` : s.streak >= 3 ? `🔥 ${s.streak}일 연속 출근 중` : n === 1 ? '🌱 이번 달 첫 도장!' : '';
    showModal(`<h3>🐾 ${esc(s.name)}의 ${m}월 도장판</h3><p>이번 달 ${n}일 출근했어요.</p>
      <div class="att-cal">${['일', '월', '화', '수', '목', '금', '토'].map((d) => `<div class="h" style="font-size:11px;opacity:.7">${d}</div>`).join('')}${cells}</div>
      ${badge ? `<div class="att-badge">${badge}</div>` : ''}<div class="att-row"><button class="att-btn2 pri" type="button" onclick="document.getElementById('att-modal').classList.remove('show')">좋아요!</button></div>`);
  }

  // ---------- 3D 연동 ----------
  function npcOf(id) { return app && app.world && app.world.teamNpcs ? app.world.teamNpcs.find((n) => n.id === id) : null; }
  function syncNpcs() {
    if (!open || !state || !app || !app.world || !app.world.teamNpcs) return;
    state.staff.forEach((s) => { const n = npcOf(s.id); if (n) n.model.root.visible = s.state === 'in'; });
  }
  function flyToStaff(id, kind) {
    const n = npcOf(id); if (!n || !app) return;
    if (kind === 'out') { app.area !== 'outdoor' ? app.setArea('outdoor') : null; setTimeout(() => app.flyTo([34, 14, 34], [24, 1, 22], 1.1), 300); return; }
    const go = () => { const p = new THREE.Vector3(); n.model.root.getWorldPosition(p); app.flyTo([p.x + 6, p.y + 6, p.z + 8], [p.x, p.y + 1.4, p.z], 1.0); };
    if (app.area !== n.area) { app.setArea(n.area); setTimeout(go, 420); } else go();
  }

  function openPanel() {
    app = window.MetaverseApp || app; open = true;
    $('att-btn').classList.add('active'); $('att-panel').classList.add('show');
    if (app) {
      if (app.mode !== 'briefing') app.setMode('briefing');
      app.closeBriefingDrawer && app.closeBriefingDrawer();
      if (app.area !== 'pavilion') app.setArea('pavilion');
      setTimeout(() => app.flyTo([0, 11, 15], [0, 1.6, 0], 0.9), 450);
    }
    refresh();
    clockTimer = setInterval(tick, 1000);
    refreshTimer = setInterval(() => { if (!$('att-modal').classList.contains('show')) refresh(); }, 60000);
  }
  function closePanel() {
    open = false; ownerPin = null;
    $('att-btn').classList.remove('active'); $('att-panel').classList.remove('show'); closeModal();
    clearInterval(clockTimer); clearInterval(refreshTimer);
    if (app && app.world && app.world.syncTeamNpcVisibility) app.world.syncTeamNpcVisibility();
    else if (app && app.world && app.world.teamNpcs) app.world.teamNpcs.forEach((n) => { n.model.root.visible = true; });
  }

  // ---------- 대표 관리 ----------
  async function onOwner() {
    if (state && !state.owner_ready && !IS_SERVER) {
      let first = null;
      pinPad('🔑 대표 PIN 만들기', '이 기기(시범판)에서 쓸 대표 PIN 4자리를 정해 주세요.', async (pin) => {
        if (!first) { first = pin; showModal(''); return pinPad('🔑 한 번 더', '확인을 위해 같은 PIN을 다시 눌러 주세요.', async (p2) => { if (p2 !== first) { first = null; return { ok: false, message: 'PIN이 서로 달라요. 처음부터 다시 해 주세요.' }; } const r = await Store.bootstrapOwner(p2); if (!r.ok) return r; ownerPin = p2; await refresh(); ownerHome('device'); return r; }); }
      });
      return;
    }
    if (ownerPin) return ownerHome('records');
    pinPad('🔑 대표 관리', '대표 PIN 4자리를 눌러 주세요.', async (pin) => {
      const today = kstDate();
      const r = await Store.list(pin, today, today);
      if (!r.ok) return r;
      ownerPin = pin; ownerHome('records'); return r;
    });
  }

  function ownerHome(tab) {
    const tabs = [['records', '📋 기록'], ['pins', '🔢 PIN'], ['device', '📱 기기']];
    showModal(`<h3>🔑 대표 관리</h3><div class="att-tabs">${tabs.map(([k, l]) => `<button type="button" data-t="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div><div id="att-ow"></div><div class="att-row"><button class="att-btn2" type="button" id="att-ow-close">닫기</button></div>`);
    $('att-box').querySelectorAll('.att-tabs button').forEach((b) => b.addEventListener('click', () => ownerHome(b.dataset.t)));
    $('att-ow-close').addEventListener('click', () => { closeModal(); });
    if (tab === 'records') ownerRecords(); else if (tab === 'pins') ownerPins(); else ownerDevice();
  }

  async function ownerRecords(from, to) {
    const today = kstDate(); from = from || today.slice(0, 8) + '01'; to = to || today;
    const box = $('att-ow'); box.innerHTML = '<p>불러오는 중…</p>';
    const r = await Store.list(ownerPin, from, to);
    if (!r.ok) { box.innerHTML = `<div class="att-err">${esc(r.message)}</div>`; return; }
    const rows = r.records.map((x) => `<tr><td>${x.work_date.slice(5).replace('-', '/')}</td><td>${esc(x.staff_name || x.staff_id)}</td><td class="c">${kstHM(x.check_in) || '—'}</td><td class="c">${kstHM(x.check_out) || '—'}</td><td>${fmtDur(x.check_in, x.check_out)}${x.corrected ? ' ✏️' : ''}</td><td><button class="att-mini" type="button" data-e="${esc(x.staff_id)}|${esc(x.work_date)}">수정</button></td></tr>`).join('');
    box.innerHTML = `<div style="display:flex;gap:6px;align-items:center"><input class="att-in" type="date" id="att-f" value="${from}"><span>~</span><input class="att-in" type="date" id="att-t" value="${to}"><button class="att-mini" type="button" id="att-q">조회</button></div>
      <table class="att-tbl"><tr><th>날짜</th><th>이름</th><th class="c">출근</th><th class="c">퇴근</th><th>근무</th><th></th></tr>${rows || '<tr><td colspan="6" style="opacity:.7">기록이 없어요.</td></tr>'}</table>
      <p style="font-size:11.5px;opacity:.75;margin-top:6px">✏️ = 대표가 수정한 기록 (수정 전 값과 사유가 함께 남아요). 근무시간은 출근~퇴근 그대로이며 휴게시간은 빼지 않았어요.</p>
      <div class="att-row"><button class="att-btn2" type="button" id="att-add">＋ 빠진 기록 추가</button><button class="att-btn2" type="button" id="att-csv">⬇ CSV</button></div>`;
    $('att-q').addEventListener('click', () => ownerRecords($('att-f').value, $('att-t').value));
    box.querySelectorAll('[data-e]').forEach((b) => b.addEventListener('click', () => { const [sid, wd] = b.dataset.e.split('|'); editForm(sid, wd, r.records.find((x) => x.staff_id === sid && x.work_date === wd)); }));
    $('att-add').addEventListener('click', () => editForm(null, today, null));
    $('att-csv').addEventListener('click', () => {
      const lines = [['날짜', '이름', '출근', '퇴근', '근무(분)', '수정'].join(',')].concat(r.records.map((x) => [x.work_date, x.staff_name || x.staff_id, kstHM(x.check_in), kstHM(x.check_out), x.check_in && x.check_out ? Math.round((new Date(x.check_out) - new Date(x.check_in)) / 60000) : '', x.corrected ? 'Y' : ''].join(',')));
      const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `봉플레이_출퇴근_${from}_${to}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
  }

  function toLocalInput(iso) { if (!iso) return ''; const d = new Date(iso); const k = new Date(d.getTime() + 9 * 3600000); return k.toISOString().slice(11, 16); }
  function fromLocalInput(date, hm) { return hm ? new Date(`${date}T${hm}:00+09:00`).toISOString() : null; }

  function editForm(staffId, workDate, rec) {
    const box = $('att-ow');
    const opts = (state ? state.staff : DEFAULT_STAFF).map((s) => `<option value="${esc(s.id)}" ${s.id === staffId ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
    box.innerHTML = `<div class="att-lbl">직원</div><select class="att-in" id="att-es" ${staffId ? 'disabled' : ''}>${opts}</select>
      <div class="att-lbl">날짜</div><input class="att-in" type="date" id="att-ed" value="${workDate}" ${staffId ? 'disabled' : ''}>
      <div style="display:flex;gap:8px"><div style="flex:1"><div class="att-lbl">출근</div><input class="att-in" type="time" id="att-ei" value="${toLocalInput(rec && rec.check_in)}"></div><div style="flex:1"><div class="att-lbl">퇴근</div><input class="att-in" type="time" id="att-eo" value="${toLocalInput(rec && rec.check_out)}"></div></div>
      <div class="att-lbl">수정 사유 (필수)</div><input class="att-in" id="att-er" placeholder="예: 퇴근 도장 누락, 현장 확인">
      <div class="att-err" id="att-ee"></div><div class="att-row"><button class="att-btn2" type="button" id="att-eb">취소</button><button class="att-btn2 pri" type="button" id="att-ok">저장</button></div>`;
    $('att-eb').addEventListener('click', () => ownerRecords());
    $('att-ok').addEventListener('click', async () => {
      const sid = $('att-es').value, wd = $('att-ed').value;
      const r = await Store.edit(ownerPin, sid, wd, fromLocalInput(wd, $('att-ei').value), fromLocalInput(wd, $('att-eo').value), $('att-er').value);
      if (!r.ok) { $('att-ee').textContent = r.message || '저장하지 못했어요.'; return; }
      app && app.showToast && app.showToast('✏️ 기록을 수정했어요. 수정 전 값과 사유가 함께 남았어요.', 2600);
      await refresh(); ownerRecords();
    });
  }

  function ownerPins() {
    const box = $('att-ow'); const list = state ? state.staff : [];
    box.innerHTML = `<p>직원마다 PIN 4자리를 정해 주세요. PIN은 암호화되어 저장되고, 대표도 나중에 볼 수 없어요(잊으면 새로 정하기).</p>
      <table class="att-tbl">${list.map((s) => `<tr><td>${esc(s.name)}<div class="att-role">${esc(s.role)}</div></td><td class="c">${s.pin_set ? '✅ 설정됨' : '⚪ 없음'}</td><td><button class="att-mini" type="button" data-p="${esc(s.id)}">${s.pin_set ? '바꾸기' : '정하기'}</button></td></tr>`).join('')}</table>`;
    box.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => {
      const s = list.find((x) => x.id === b.dataset.p); let first = null;
      const step1 = () => pinPad(`🔢 ${esc(s.name)} 새 PIN`, '새 PIN 4자리를 눌러 주세요. 본인에게만 알려 주세요.', async (p) => { first = p; setTimeout(step2, 0); return { ok: true }; });
      const step2 = () => pinPad('🔢 한 번 더', '같은 PIN을 다시 눌러 주세요.', async (p2) => {
        if (p2 !== first) return { ok: false, message: 'PIN이 서로 달라요. 취소 후 다시 해 주세요.' };
        if (/^(\d)\1{3}$/.test(p2) || ['1234', '4321', '0000'].includes(p2)) return { ok: false, message: '너무 쉬운 PIN이에요. 다른 숫자로 정해 주세요.' };
        const r = await Store.setPin(ownerPin, s.id, p2); if (!r.ok) return r;
        await refresh(); ownerHome('pins'); app && app.showToast && app.showToast(`🔢 ${s.name} PIN을 정했어요.`, 2200); return r;
      });
      step1();
    }));
  }

  function ownerDevice() {
    const box = $('att-ow'); const dev = state && state.device;
    box.innerHTML = dev && dev.registered
      ? `<p>✅ 이 기기는 <b>${esc(dev.label)}</b>(으)로 등록되어 있어요. 이 기기에서만 출퇴근 도장을 찍을 수 있어요.</p><div class="att-row"><button class="att-btn2 red" type="button" id="att-dun">이 기기 등록 해제</button></div>`
      : `<p>⛔ 이 기기는 등록되지 않았어요. <b>매표동 태블릿에서만</b> 등록해 주세요. 등록된 기기가 아니면 PIN이 맞아도 도장이 찍히지 않아요.</p><div class="att-lbl">기기 이름</div><input class="att-in" id="att-dl" value="매표동 태블릿"><div class="att-err" id="att-de"></div><div class="att-row"><button class="att-btn2 pri" type="button" id="att-dreg">이 기기 등록</button></div>`;
    const reg = $('att-dreg'); if (reg) reg.addEventListener('click', async () => { const r = await Store.registerDevice(ownerPin, $('att-dl').value.trim() || '매표동 태블릿'); if (!r.ok) { $('att-de').textContent = r.message; return; } await refresh(); ownerHome('device'); app && app.showToast && app.showToast('✅ 매표동 태블릿으로 등록했어요.', 2200); });
    const un = $('att-dun'); if (un) un.addEventListener('click', async () => { if (!confirm('이 기기 등록을 해제할까요? 해제하면 여기서 도장을 찍을 수 없어요.')) return; const r = await Store.unregisterThisDevice(ownerPin); if (r.ok) { await refresh(); ownerHome('device'); } });
  }

  function boot() {
    injectUI();
    const wait = setInterval(() => { if (window.MetaverseApp) { app = window.MetaverseApp; clearInterval(wait); if (/[?&]att=1/.test(location.search)) setTimeout(openPanel, 800); } }, 300);
  }
  window.BONGPLAY_ATTENDANCE = { open: () => openPanel(), close: () => closePanel(), _store: Store, _isServer: IS_SERVER };
  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot); else boot();
})();
