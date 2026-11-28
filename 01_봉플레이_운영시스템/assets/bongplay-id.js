/* ============================================================
   봉플레이 운영시스템 — 11대 공통 ID 표준 & AI 인과 데이터 파이프라인
   ------------------------------------------------------------
   설계 원칙:
   1. 데이터 침묵(Silo) 제거: visit_id를 마스터 스파인으로 하여
      [유입(Campaign)] -> [가구/이용자(Household/Visitor)] -> [발권(Ticket)]
      -> [시설이용(Facility/Asset)] -> [운영/대기(Staff/Ops)] -> [결과(매출/사고/민원)]
      전체 라이프사이클을 1:1로 관통한다.
   2. 개인정보 보호와 AI 학습의 양립: 휴대폰번호를 직접 평문 보관하지 않고
      단방향 솔트 해시(Salted Hash)로 변환하여 익명 household_id 생성.
   3. 오프라인 우선: 클라우드 접속 여부와 무관하게 로컬에서 즉시 발급.
   ============================================================ */

(function (global) {
  'use strict';

  const SITE_ID = 'bongplay_bonghwa';
  const SALT = 'bongplay_causal_salt_2026_';

  /* ---------- 1. 초고속 결정론적 단방향 해시 (FNV-1a 32bit -> Hex) ---------- */
  function fnv1a(str) {
    let hash = 2166136261;
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
  }

  function normalizePhone(phone) {
    return String(phone || '').replace(/[^0-9]/g, '');
  }

  function getLocalYmdCompact(dateStr) {
    let d = dateStr ? new Date(dateStr) : new Date();
    if (Number.isNaN(d.getTime())) d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return String(y) + m + day;
  }

  /* ---------- 2. 11대 공통 ID 생성기 ---------- */
  function generateHouseholdId(phone) {
    const clean = normalizePhone(phone);
    if (!clean) return 'hh_anon_' + Math.random().toString(36).slice(2, 8);
    return 'hh_' + fnv1a(SALT + clean);
  }

  function generateVisitId(dateStr) {
    const d = dateStr ? new Date(dateStr) : new Date();
    const ymd = getLocalYmdCompact(dateStr);
    const rand = Math.random().toString(36).slice(2, 8);
    return `vst_${ymd}_${rand}`;
  }

  function generateVisitorId(householdId, index, childName) {
    const raw = `${householdId}_${index}_${childName || ''}`;
    return 'vis_' + fnv1a(raw).slice(0, 8);
  }

  function generateBookingId(dateStr) {
    const d = dateStr ? new Date(dateStr) : new Date();
    const ymd = getLocalYmdCompact(dateStr);
    const rand = Math.random().toString(36).slice(2, 6);
    return `bkg_${ymd}_${rand}`;
  }

  function generateOrderId(dateStr) {
    const d = dateStr ? new Date(dateStr) : new Date();
    const ymd = getLocalYmdCompact(dateStr);
    const rand = Math.random().toString(36).slice(2, 7);
    return `ord_${ymd}_${rand}`;
  }

  function generateTicketId(visitId, index) {
    const cleanVisit = (visitId || '').replace(/^vst_/, '');
    const seq = String(index || 1).padStart(2, '0');
    return `tkt_${cleanVisit}_${seq}`;
  }

  function detectCampaignId() {
    try {
      const p = new URLSearchParams(window.location.search);
      const utm = p.get('utm_campaign') || p.get('campaign_id') || p.get('channel') || p.get('ref');
      if (utm) return 'cmp_' + utm.toLowerCase().replace(/[^a-z0-9_]/g, '_');
    } catch (e) {}
    return 'cmp_walkin';
  }

  /* ---------- 3. 표준 시설/장비/직원 마스터 사전 ---------- */
  const FACILITIES = {
    outdoor_coaster:   { id: 'outdoor_coaster',   name: '실버 짚코스터 (포레스트 어드벤처)', space: 'outdoor', capHr: 18 },
    outdoor_net:       { id: 'outdoor_net',       name: '센트럴 어드벤처 네트',         space: 'outdoor', capHr: 45 },
    outdoor_deck:      { id: 'outdoor_deck',      name: '스카이워크 전망 데크',         space: 'outdoor', capHr: 60 },
    indoor_trampoline: { id: 'indoor_trampoline', name: '실내 대형 트램펄린 아레나',     space: 'play_indoor', capHr: 40 },
    indoor_foampit:    { id: 'indoor_foampit',    name: '스카이블루 폼큐브 & 볼풀장',   space: 'play_indoor', capHr: 30 },
    indoor_junglegym:  { id: 'indoor_junglegym',  name: '복층 정글짐 & 옐로우 슬라이드', space: 'play_indoor', capHr: 35 },
    indoor_volcano:    { id: 'indoor_volcano',    name: '화산 클라이밍 마운드 & 스카이브릿지', space: 'play_indoor', capHr: 25 },
    indoor_ninja:      { id: 'indoor_ninja',      name: '닌자 어질리티 코스',           space: 'play_indoor', capHr: 20 },
    indoor_bouldering: { id: 'indoor_bouldering', name: '유아 안전 볼더링 & 소방설비',  space: 'play_indoor', capHr: 15 },
    indoor_cafe:       { id: 'indoor_cafe',       name: '포레스트 카페테리아 (휴게음식점)', space: 'admin_indoor', capHr: 50 },
    indoor_ticket:     { id: 'indoor_ticket',     name: '매표 & 키오스크 발권소',       space: 'admin_indoor', capHr: 80 },
    indoor_office:     { id: 'indoor_office',     name: '운영관리실 & 행정데스크',       space: 'admin_indoor', capHr: 10 },
    indoor_restroom:   { id: 'indoor_restroom',   name: '남녀 & 다목적 화장실 (정화조 10㎥)', space: 'admin_indoor', capHr: 60 }
  };

  const ASSETS = {
    outdoor_coaster: [
      { id: 'zip_trolley_01', name: '짚코스터 1호 트롤리' },
      { id: 'zip_trolley_02', name: '짚코스터 2호 트롤리' },
      { id: 'zip_trolley_03', name: '짚코스터 3호 트롤리' },
      { id: 'zip_harness_01', name: '어드벤처 하네스 A조 (소형)' },
      { id: 'zip_harness_02', name: '어드벤처 하네스 B조 (중형)' },
      { id: 'zip_wire_main',  name: '주 와이어 로프 및 앵커' },
      { id: 'zip_brake_main', name: '도착지 유압 마그네틱 브레이크' }
    ],
    outdoor_net: [
      { id: 'net_mesh_zone1', name: '중앙 넷 메쉬 바닥망' },
      { id: 'net_suspension', name: '외곽 현수 지지선 및 비너' }
    ],
    indoor_trampoline: [
      { id: 'tramp_bed_01',    name: '트램펄린 1번 베드' },
      { id: 'tramp_bed_02',    name: '트램펄린 2번 베드' },
      { id: 'tramp_spring_set',name: '외곽 완충 스프링 & 황동 커버' }
    ],
    indoor_foampit: [
      { id: 'foam_cubes_lot1', name: '스카이블루 고밀도 폼큐브 롯트' },
      { id: 'foam_guard_rim',  name: '안전 완충 가드 테두리' }
    ],
    indoor_cafe: [
      { id: 'espresso_mach_01', name: '상업용 2그룹 에스프레소 머신' },
      { id: 'ice_dispenser_01', name: '제빙기 및 냉장 쇼케이스' }
    ],
    indoor_office: [
      { id: 'cctv_server_01', name: '통합 방범 CCTV 관제 서버' },
      { id: 'pos_terminal_01', name: '매표 POS 메인 단말기' }
    ],
    indoor_restroom: [
      { id: 'septic_tank_50', name: '50인용 오수정화조(10㎥) 펌프' }
    ]
  };

  /* 직원 사전: 기준정보(bongplay-site.js)의 인력 명단에서 생성합니다.
     기준정보가 없으면(단독 로드) 최소한의 익명 항목만 둡니다. */
  const STAFF = (function () {
    const map = {};
    const list = (global.BongplaySite && global.BongplaySite.staff) ? global.BongplaySite.staff() : [];
    list.forEach(function (s) {
      map[s.id] = { id: s.id, name: (s.name + ' ' + (s.title || '')).trim(), role: s.role || '' };
    });
    // 외부 협력 주체 (직원 명단과 별개)
    const county = (global.BongplaySite && global.BongplaySite.partner) ? global.BongplaySite.partner('county') : null;
    if (county) {
      map.stf_county = { id: 'stf_county', name: county.contact || county.name, role: county.name };
    }
    map.stf_barista = { id: 'stf_barista', name: '카페 바리스타', role: '식음료 제조 및 F&B 운영' };
    map.staff_etc = { id: 'staff_etc', name: '기타 근무자', role: '' };
    return map;
  })();

  // 기준정보 기반 기본 담당자 (표시용 문자열)
  function siteStaffLabel(kind) {
    if (!global.BongplaySite) return '';
    const s = kind === 'inspector' ? BongplaySite.defaultInspector() : BongplaySite.defaultManager();
    return s ? (s.name + ' ' + (s.title || '')).trim() : '';
  }

  /* ---------- 3-1. 표준 상품 및 서비스 카탈로그 (P0-1 Item-level Master) ---------- */
  /* 판매 상품 카탈로그 (SSOT) — 2026 공식 요금표
     ------------------------------------------------------------
     매표 데스크 결제 모달, 운영 POS, 마감 정산이 모두 이 한 벌만 사용합니다.
     (이전에는 POS용 PRODUCTS / MASTER_PRODUCTS / 내부 목록이 각각 다른 가격을 갖고 있었음)

     · 동절기 실내전용 요금제(어린이 12,000원 등)는 2026 개장 시즌에는 운영하지 않습니다.
       (2026-09-20 대표 결정: 11월 개장을 할인 요금으로 시작하지 않음)
     · 야외 시설(짚코스터·네트)의 기상·결빙 중단은 요금제가 아니라
       안전 인터록(getCoasterWeatherLock)이 판단합니다.
     · 할인은 정률 규칙으로만 표현하고 중복 적용하지 않습니다. (아래 DISCOUNT_RULES)
  */
  const PRODUCT_CATALOG = [
    // 1. 이용권 (입장권 계열 — 할인 대상)
    { id: 'tkt_allday',        name: '종합이용권 (기본+짚코스터 1회)', short: '종합권',   category: 'ticket', list_price: 24000, customer: 'child',  discountable: true,  headcount: 1, coaster: true, sort: 10 },
    { id: 'tkt_basic',         name: '기본이용권 (실내+네트챌린지 2시간)', short: '기본권', category: 'ticket', list_price: 18000, customer: 'child',  discountable: true,  headcount: 1, sort: 20 },
    { id: 'tkt_guardian',      name: '보호자 입장권',  short: '보호자',   category: 'ticket', list_price: 5000,  customer: 'adult',  discountable: true,  headcount: 1, sort: 40 },
    { id: 'tkt_infant_free',   name: '영유아 무료 (36개월 미만)',      short: '영유아',   category: 'ticket', list_price: 0,     customer: 'infant', discountable: false, headcount: 1, sort: 50 },
    { id: 'tkt_teacher_free',  name: '단체 인솔교사 무료',             short: '인솔교사', category: 'ticket', list_price: 0,     customer: 'adult',  discountable: false, headcount: 1, sort: 60 },
    // 2. 놀이시설 단품 / 추가권 (정액 — 할인 비대상)
    { id: 'ride_coaster_single', name: '짚코스터 1회 탑승권 (단품)',   short: '짚1회',   category: 'addon_attraction', list_price: 9000, discountable: false, coaster: true, sort: 70 },
    { id: 'addon_coaster_extra', name: '짚코스터 추가 탑승권',         short: '짚추가',   category: 'addon_attraction', list_price: 9000, discountable: false, coaster: true, sort: 80 },
    { id: 'addon_net_challenge', name: '보호자 네트 추가권',                            category: 'addon_attraction', list_price: 3000, discountable: false, sort: 90 },
    { id: 'addon_sled_slope',    name: '사계절 썰매 5회권',                               category: 'addon_attraction', list_price: 3000, discountable: false, sort: 100 },
    // 2026-11-28 대표 제공 매점 가격표. 판매금액 그대로 수납, 매장 할인 제외.
    {id:'fnb_mineral_water',name:'생수',category:'fnb',list_price:1500,discountable:false,sort:110},
    {id:'fnb_pororo',name:'뽀로로 (밀크/딸기/보리차)',category:'fnb',list_price:3000,discountable:false,sort:111},
    {id:'fnb_mogu',name:'모구모구 (망고/요거트)',category:'fnb',list_price:3000,discountable:false,sort:112},
    {id:'fnb_ion',name:'이온음료 (토레타/게토레이/포카리)',category:'fnb',list_price:3000,discountable:false,sort:113},
    {id:'fnb_delmonte',name:'델몬트 (토마토/알로에/망고)',category:'fnb',list_price:3000,discountable:false,sort:114},
    {id:'fnb_soda',name:'탄산음료 (사이다/콜라)',category:'fnb',list_price:3000,discountable:false,sort:115},
    {"id": "fnb_chocosongi", "name": "초코송이 2박스", "list_price": 2000, "category": "fnb", "shop_group": "과자", "discountable": false, "sort": 116},
    {"id": "fnb_pepero", "name": "빼빼로 (아몬드/화이트/초코)", "list_price": 2000, "category": "fnb", "shop_group": "과자", "discountable": false, "sort": 117},
    {"id": "fnb_banana", "name": "바나나킥", "list_price": 2500, "category": "fnb", "shop_group": "과자", "discountable": false, "sort": 118},
    {"id": "fnb_cheetos", "name": "치토스 (매콤한맛/바베큐맛)", "list_price": 2500, "category": "fnb", "shop_group": "과자", "discountable": false, "sort": 119},
    {"id": "fnb_egg", "name": "계란과자", "list_price": 2800, "category": "fnb", "shop_group": "과자", "discountable": false, "sort": 120},
    {"id": "fnb_pororo_friends", "name": "뽀로로와친구들", "list_price": 2800, "category": "fnb", "shop_group": "과자", "discountable": false, "sort": 121},
    {"id": "fnb_homerun", "name": "홈런볼", "list_price": 3000, "category": "fnb", "shop_group": "과자", "discountable": false, "sort": 122},
    {"id": "fnb_homerun_cup", "name": "홈런볼 컵", "list_price": 3500, "category": "fnb", "shop_group": "과자", "discountable": false, "sort": 123},
    {"id": "fnb_kancho", "name": "칸쵸컵", "list_price": 3500, "category": "fnb", "shop_group": "과자", "discountable": false, "sort": 124},
    {"id": "fnb_cereal", "name": "씨리얼 초코", "list_price": 3500, "category": "fnb", "shop_group": "과자", "discountable": false, "sort": 125},
    {"id": "fnb_car_choco", "name": "얼초 자동차만들기", "list_price": 3500, "category": "fnb", "shop_group": "과자", "discountable": false, "sort": 126},
    {"id": "fnb_ppotto", "name": "뽀또 체다치즈버터", "list_price": 3800, "category": "fnb", "shop_group": "과자", "discountable": false, "sort": 127},
    {"id": "fnb_yupi_burger", "name": "유피 빅버거젤리", "list_price": 1100, "category": "fnb", "shop_group": "젤리·사탕", "discountable": false, "sort": 128},
    {"id": "fnb_yupi_frank", "name": "유피 빅프랭크젤리", "list_price": 1100, "category": "fnb", "shop_group": "젤리·사탕", "discountable": false, "sort": 129},
    {"id": "fnb_mychew", "name": "마이쮸 (골든파인/스틱 핑크)", "list_price": 1500, "category": "fnb", "shop_group": "젤리·사탕", "discountable": false, "sort": 130},
    {"id": "fnb_lychee", "name": "리찌알맹이", "list_price": 2000, "category": "fnb", "shop_group": "젤리·사탕", "discountable": false, "sort": 131},
    {"id": "fnb_beetles", "name": "뉴비틀즈", "list_price": 2000, "category": "fnb", "shop_group": "젤리·사탕", "discountable": false, "sort": 132},
    {"id": "fnb_pinkfong", "name": "핑크퐁 엄마상어젤리", "list_price": 2500, "category": "fnb", "shop_group": "젤리·사탕", "discountable": false, "sort": 133},
    {"id": "fnb_happy_shower", "name": "해피샤워믹스", "list_price": 2600, "category": "fnb", "shop_group": "젤리·사탕", "discountable": false, "sort": 134},
    {"id": "fnb_rattle", "name": "딸랑이롤리팝", "list_price": 2800, "category": "fnb", "shop_group": "젤리·사탕", "discountable": false, "sort": 135},
    {"id": "fnb_dinosaur", "name": "쥬라기공룡 젤리", "list_price": 3300, "category": "fnb", "shop_group": "젤리·사탕", "discountable": false, "sort": 136},
    {"id": "fnb_honey", "name": "꿀젤리 (꿀/사이다/콜라)", "list_price": 3500, "category": "fnb", "shop_group": "젤리·사탕", "discountable": false, "sort": 137},
    {"id": "fnb_vitagold", "name": "딸기 비타골드", "list_price": 5500, "category": "fnb", "shop_group": "젤리·사탕", "discountable": false, "sort": 138},
    // 4. 안전/굿즈 (Merchandise) — 논슬립 양말(md_safety_socks)은 켤레당 3,000원, 기본 수량 0켤레 확정 (2026-11-03 대표 결정)
    { id: 'md_safety_socks',   name: '트램펄린 논슬립 양말',   category: 'merchandise', list_price: 3000, discountable: false, sort: 160 },
    { id: 'md_forest_cape',    name: '봉플레이 방수 케이프',   category: 'merchandise', list_price: 12000, discountable: false, sort: 170 }
  ];

  // POS 탭 정의 (탭 키 = 상품 category 값과 반드시 일치시킬 것)
  const POS_CATEGORIES = [
    { key: 'all',              label: '전체 품목' },
    { key: 'ticket',           label: '🎫 이용권' },
    { key: 'addon_attraction', label: '🎢 체험 / 짚코스터' },
    { key: 'fnb',              label: '☕ F&B / 카페' },
    { key: 'merchandise',      label: '🧦 굿즈 / 용품' }
  ];

  /* 결제수단 정의 (SSOT)
     ------------------------------------------------------------
     · bucket : 마감 정산에서 묶이는 계정 구분
       - cash        : 금고 현금 실사 대상
       - local_pay   : 지류 봉화사랑상품권 (실물 금고 보관 → 농협/군청 제출 정산)
       - youth_voucher: 봉화 청소년 바우처 (지자체 정산 청구 대상)
       - card        : 카드·간편결제 (단말기 매출 대사)
     · 모든 화면에서 이 목록으로 버튼을 만들고, 복합(분할) 결제를 허용한다.
  */
  const PAYMENT_METHODS = [
    { id:'bank_transfer', label:'계좌이체', short:'계좌이체', icon:'🏦', bucket:'bank_transfer', needs_approval:false, color:'cyan' },
    { id: 'card',          label: '신용/체크카드',      short: '카드',     icon: '💳', bucket: 'card',          needs_approval: true,  color: 'sky' },
    { id: 'cash',          label: '현금',               short: '현금',     icon: '💵', bucket: 'cash',          needs_approval: false, color: 'emerald' },
    { id: 'local_pay',     label: '봉화사랑상품권(지류)', short: '상품권',  icon: '🎫', bucket: 'local_pay',     needs_approval: false, color: 'violet' },
    { id: 'youth_voucher', label: '봉화 청소년 바우처',  short: '청소년바우처', icon: '🧒', bucket: 'youth_voucher', needs_approval: false, color: 'amber' },
    { id: 'mobile_pay',    label: '간편결제(카카오/네이버)', short: '간편결제', icon: '📱', bucket: 'card',       needs_approval: true,  color: 'slate' }
  ];

  function getPaymentMethods() { return PAYMENT_METHODS.slice(); }
  function getPaymentMethod(id) { return PAYMENT_METHODS.find(function (m) { return m.id === id; }) || null; }
  function getPaymentBucket(id) {
    const m = getPaymentMethod(id);
    return m ? m.bucket : 'card';   // 미등록 수단은 보수적으로 카드 계정에 귀속
  }

  // 배분표 {method: amount} → 결제 건 배열 + 검증
  function buildPayments(alloc, total) {
    const payments = Object.keys(alloc || {})
      .map(function (id) { return { method: id, amount: Math.round(Number(alloc[id]) || 0) }; })
      .filter(function (p) { return p.amount > 0; });
    const sum = payments.reduce(function (s, p) { return s + p.amount; }, 0);
    return {
      payments: payments,
      sum: sum,
      remain: Math.round(Number(total) || 0) - sum,
      valid: (payments.length > 0 || Number(total) === 0) && sum === Math.round(Number(total) || 0)
    };
  }

  // 할인 규칙: 중복 적용하지 않고 가장 유리한 1건만 적용 (입장권 계열에만)
  const DISCOUNT_RULES = [
    { id: 'group20',  label: '20인 이상 단체 20% 할인', rate: 0.20 },
    { id: 'resident', label: '봉화 관내 주민 20% 감면', rate: 0.20 }
  ];
  const GROUP_MIN_HEADCOUNT = 20;

  // 하위 호환: 기존 코드가 PRODUCTS[product_id] 로 조회 (createOrder 등)
  const PRODUCTS = {};
  PRODUCT_CATALOG.forEach(function (p) {
    p.price = p.list_price;          // 화면에서 prod.price 를 쓰는 곳 호환
    p.category_label = (POS_CATEGORIES.find(function (c) { return c.key === p.category; }) || {}).label || p.category;
    PRODUCTS[p.id] = p;
  });

  /* ---------- 3-2. 기준정보 마스터 사전 (Section 7: Single Source of Truth, v2026.v1) ---------- */
  const MASTER_PRODUCTS = {
    PROD_CHILD_BASIC_STD: {
      product_id: 'PROD_CHILD_BASIC_STD',
      product_name: '어린이 기본이용권 (2시간)',
      product_category: 'ticket_child',
      price: 18000,
      effective_from: '2026-01-01',
      effective_to: null,
      customer_type: 'child',
      season_type: 'regular',
      weekday_type: 'all',
      discount_rule_id: 'none',
      version: '2026.v1',
      description: '놀이동(연면적 924㎡ / 실내 놀이공간 657.8㎡) + 야외 네트어드벤처 2시간 정규 고시가'
    },
    PROD_CHILD_BASIC_PROMO: {
      product_id: 'PROD_CHILD_BASIC_PROMO',
      product_name: '어린이 기본이용권 (오픈/평일 프로모션)',
      product_category: 'ticket_child',
      price: 14000,
      effective_from: '2026-01-01',
      effective_to: '2026-09-29',
      is_active: false,
      deprecated: true,
      customer_type: 'child',
      season_type: 'regular',
      weekday_type: 'weekday',
      discount_rule_id: 'promo_open_1000',
      version: '2026.v1',
      description: '평일 오픈 기념 1,000원 할인 프로모션가 (2026-09-29 대표 결정으로 폐지, 과거 정산 호환 보존)'
    },
    PROD_CHILD_ALL_STD: {
      product_id: 'PROD_CHILD_ALL_STD',
      product_name: '어린이 종합이용권 (실내+네트+짚코스터 1회)',
      product_category: 'ticket_child',
      price: 24000,
      effective_from: '2026-01-01',
      effective_to: null,
      customer_type: 'child',
      season_type: 'regular',
      weekday_type: 'all',
      discount_rule_id: 'none',
      version: '2026.v1',
      description: '전 시설 및 짚코스터 1회 포함 올인원 이용권'
    },
    PROD_ADULT_STD: {
      product_id: 'PROD_ADULT_STD',
      product_name: '보호자 입장권',
      product_category: 'ticket_adult',
      price: 5000,
      effective_from: '2026-01-01',
      effective_to: null,
      customer_type: 'adult',
      season_type: 'regular',
      weekday_type: 'all',
      discount_rule_id: 'none',
      version: '2026.v1',
      description: '보호자 입장, 네트 추가 3,000원'
    },
    PROD_GROUP_ALL: {
      product_id: 'PROD_GROUP_ALL',
      product_name: '단체 종합이용권 (20인 이상, 20% 할인)',
      product_category: 'ticket_group',
      price: 19200,
      effective_from: '2026-01-01',
      effective_to: null,
      customer_type: 'group',
      season_type: 'regular',
      weekday_type: 'all',
      discount_rule_id: 'group_20pct',
      version: '2026.v1',
      description: '20인 이상 유치원/초등 단체 종합이용권 (정가 24,000원에서 20% 할인, BEP 초과 마진 확보)'
    },
    PROD_GROUP_BASIC: {
      product_id: 'PROD_GROUP_BASIC',
      product_name: '단체 기본이용권 (20인 이상)',
      product_category: 'ticket_group',
      price: 14400,
      effective_from: '2026-01-01',
      effective_to: null,
      customer_type: 'group',
      season_type: 'regular',
      weekday_type: 'weekday',
      discount_rule_id: 'group_basic_b2b',
      version: '2026.v1',
      description: '교육기관 평일 대규모 단체 기본이용권'
    },
    PROD_GROUP_VOUCHER: {
      product_id: 'PROD_GROUP_VOUCHER',
      product_name: '지자체 바우처 단체 지원권',
      product_category: 'ticket_group',
      price: 7000,
      effective_from: '2026-01-01',
      effective_to: '2026-09-29',
      is_active: false,
      deprecated: true,
      customer_type: 'voucher',
      season_type: 'regular',
      weekday_type: 'weekday',
      discount_rule_id: 'bonghwa_voucher',
      version: '2026.v1',
      description: '봉화군 및 인근 지자체 연계 보조금/바우처 지원 단체권 (2026-09-29 대표 결정으로 폐지, 과거 정산 호환 보존)'
    },
    PROD_ADDON_COASTER: {
      product_id: 'PROD_ADDON_COASTER',
      product_name: '실버 짚코스터 1회 탑승권',
      product_category: 'addon_attraction',
      price: 9000,
      effective_from: '2026-01-01',
      effective_to: null,
      customer_type: 'all',
      season_type: 'regular',
      weekday_type: 'all',
      discount_rule_id: 'none',
      version: '2026.v1',
      description: '기본권 소지자 짚코스터 개별 추가 이용'
    },
    PROD_FNB_APPLEJUICE: {
      product_id: 'PROD_FNB_APPLEJUICE',
      product_name: '봉화 명품 사과 착즙주스 (100% 원액)',
      product_category: 'fnb',
      price: 4000,
      effective_from: '2026-01-01',
      effective_to: null,
      customer_type: 'all',
      season_type: 'regular',
      weekday_type: 'all',
      discount_rule_id: 'none',
      version: '2026.v1',
      description: '봉화 특산물 연계 시그니처 어린이 건강음료'
    },
    PROD_FNB_AMERICANO: {
      product_id: 'PROD_FNB_AMERICANO',
      product_name: '포레스트 블렌드 아메리카노',
      product_category: 'fnb',
      price: 3500,
      effective_from: '2026-01-01',
      effective_to: null,
      customer_type: 'all',
      season_type: 'regular',
      weekday_type: 'all',
      discount_rule_id: 'none',
      version: '2026.v1',
      description: '스페셜티 프리미엄 로스팅 원두 커피'
    }
  };

  const MASTER_FACILITIES = {
    play_dome: {
      facility_id: 'play_dome',
      official_name: '놀이동 실내 어드벤처 & 트램펄린 (돔형)',
      facility_type: 'indoor_play',
      capacity: 80,
      building_area_sqm: 924.00,  // 놀이동 건물 연면적 (건축물대장)
      play_area_sqm: 657.785,     // 실내 놀이공간 면적 (시설명세 세부내역, 약 199평)
      area_sqm: 924.00,           // 호환성 유지용 (놀이동 건물 연면적)
      operating_start: '10:00',
      operating_end: '18:00',
      safety_class: 'statutory_inspection_passed',
      version: '2026.v1',
      specs: {
        equipment_count: 21,
        floors: 2,
        structure: '대형 막구조 및 경량철골 돔',
        fire_safety: '소화기 8기, 옥내소화전 2개소, 자동화재탐지설비',
        key_attractions: ['트램펄린 아레나', '폼큐브 볼풀', '복층 정글짐 슬라이드', '화산 마운드', '닌자 코스', '안전 볼더링']
      }
    },
    admin_pavilion: {
      facility_id: 'admin_pavilion',
      official_name: '사무동 본관 파빌리온 (제1종근린생활시설)',
      facility_type: 'admin_pavilion',
      capacity: 50,
      area_sqm: 297.99,
      operating_start: '09:00',
      operating_end: '18:30',
      safety_class: 'statutory_inspection_passed',
      version: '2026.v1',
      specs: {
        structure: '18.9m 정팔각 파빌리온 구조',
        sub_spaces: {
          cafe: { name: '포레스트 카페테리아 (휴게음식점)', area_sqm: 119.70 },
          office: { name: '운영관리실 및 행정 관제', area_sqm: 24.50 },
          ticket: { name: '매표소 및 무인 키오스크', area_sqm: 18.00 },
          gallery: { name: '상설 공예품 갤러리', area_sqm: 35.00 },
          restroom: { name: '남녀/장애인 화장실 및 수유실', area_sqm: 32.00, septic_tank: '50인용 10㎥' }
        }
      }
    },
    central_net: {
      facility_id: 'central_net',
      official_name: '센트럴 어드벤처 네트 타워',
      facility_type: 'outdoor_adventure',
      capacity: 40,
      area_sqm: 420.00,
      operating_start: '10:00',
      operating_end: '17:30',
      safety_class: 'statutory_inspection_passed',
      version: '2026.v1',
      specs: {
        layers: 3,
        material: '16mm 고강도 폴리에스터/와이어 네트',
        drop_safety: '하부 30cm 바크 완충재 포설'
      }
    },
    silver_coaster: {
      facility_id: 'silver_coaster',
      official_name: '실버 짚코스터 (포레스트 어드벤처)',
      facility_type: 'outdoor_adventure',
      capacity: 18,
      area_sqm: 850.00,
      operating_start: '10:30',
      operating_end: '17:00',
      safety_class: 'statutory_inspection_passed',
      version: '2026.v1',
      specs: {
        rail_length_m: 280,
        trolley_count: 8,
        harness_count: 30,
        wind_limit_gust_ms: 12.0,
        rain_limit_mm: 5.0
      }
    },
    parking_lot: {
      facility_id: 'parking_lot',
      official_name: '봉뜨락 북측 공영 주차장',
      facility_type: 'parking',
      capacity: 42,
      area_sqm: 1450.00,
      operating_start: '08:30',
      operating_end: '19:00',
      safety_class: 'pass',
      version: '2026.v1',
      specs: {
        passenger_cars: 38,
        large_buses: 4,
        ev_chargers: 2
      }
    },
    welcome_plaza: {
      facility_id: 'welcome_plaza',
      official_name: '웰컴 게이트 및 사암 유록길 진입광장',
      facility_type: 'plaza',
      capacity: 120,
      area_sqm: 1280.00,
      operating_start: '09:00',
      operating_end: '18:30',
      safety_class: 'pass',
      version: '2026.v1',
      specs: {
        pavement: '천연 사암 블록 포장',
        features: ['야외 쉼터 벤치 6기', '종합 안내도 키오스크', '비상벨/CCTV']
      }
    }
  };

  // 사업 기준값(BEP·객단가 등)은 배포별 설정 파일(config.js)이 1순위,
  // 값이 없을 때만 아래 기본값을 사용합니다. (중복 정의로 화면마다 숫자가 달라지던 문제 방지)
  const CFG = (global.BONGPLAY_CONFIG || {});
  const cfgNum = (key, fallback) => (CFG[key] !== undefined && CFG[key] !== null && isFinite(Number(CFG[key]))) ? Number(CFG[key]) : fallback;
  const approvedBy = (global.BongplaySite && BongplaySite.defaultManager)
    ? (BongplaySite.defaultManager().name + ' 총괄') : '현장 총괄';

  const MASTER_TARGETS = {
    annual_bep: {
      target_id: 'annual_bep',
      target_type: 'annual_bep',
      period_start: '2026-01-01',
      period_end: '2026-12-31',
      target_visitors: cfgNum('ANNUAL_BEP_VISITORS', 16856),
      target_revenue: cfgNum('ANNUAL_BEP_REVENUE', 235984000),
      fixed_cost: cfgNum('ANNUAL_FIXED_COST', 228900000),
      variable_cost_per_person: cfgNum('VARIABLE_COST', 420),
      blended_price: cfgNum('BLENDED_PRICE', 14000),
      operating_days: 350,
      assumption_version: CFG.MASTER_VERSION || '2026.v1',
      approved_by: approvedBy,
      description: '연간 고정비 2.289억 원 회수를 위한 손익분기점(BEP) 연간 총 목표'
    },
    daily_baseline_bep: {
      target_id: 'daily_baseline_bep',
      target_type: 'daily_baseline_bep',
      period_start: '2026-01-01',
      period_end: '2026-12-31',
      get target_visitors() { return bongTodayPlan().dayGoal; },
      get target_revenue() { return bongTodayPlan().revGoal; },
      assumption_version: '2026.v1',
      approved_by: approvedBy,
      description: '해당 날짜의 계절별 운영 목표'
    },
    weekday_target: {
      target_id: 'weekday_target',
      target_type: 'weekday',
      period_start: '2026-01-01',
      period_end: '2026-12-31',
      get target_visitors() { return bongTodayPlan().dayGoal; },
      get target_revenue() { return bongTodayPlan().revGoal; },
      assumption_version: '2026.v1',
      approved_by: approvedBy,
      description: '해당 날짜의 계절별 운영 목표'
    },
    weekend_target: {
      target_id: 'weekend_target',
      target_type: 'weekend',
      period_start: '2026-01-01',
      period_end: '2026-12-31',
      get target_visitors() { return bongTodayPlan().dayGoal; },
      get target_revenue() { return bongTodayPlan().revGoal; },
      assumption_version: '2026.v1',
      approved_by: approvedBy,
      description: '해당 날짜의 계절별 운영 목표'
    },
    festival_target: {
      target_id: 'festival_target',
      target_type: 'festival',
      period_start: '2026-01-01',
      period_end: '2026-12-31',
      get target_visitors() { return bongTodayPlan().dayGoal; },
      get target_revenue() { return bongTodayPlan().revGoal; },
      assumption_version: '2026.v1',
      approved_by: approvedBy,
      description: '해당 날짜의 계절별 운영 목표'
    }
  };

  /* ---------- 3-3. 11대 공간 관리 구역 (Section 8: Spatial Zones) ---------- */
  const SPATIAL_ZONES = [
    { id: 'parking',          name: '북측 주차장',           space: 'outdoor',      maxCap: 42,  targetDwell: 120 },
    { id: 'plaza',            name: '웰컴 게이트 진입광장',    space: 'outdoor',      maxCap: 120, targetDwell: 15 },
    { id: 'indoor_ticket',    name: '사무동 매표/키오스크',   space: 'admin_indoor', maxCap: 25,  targetDwell: 8 },
    { id: 'indoor_cafe',      name: '포레스트 카페테리아',    space: 'admin_indoor', maxCap: 50,  targetDwell: 45 },
    { id: 'indoor_counter',   name: '놀이동 검표 & 락커',     space: 'play_indoor',  maxCap: 30,  targetDwell: 10 },
    { id: 'indoor_trampoline',name: '트램펄린 바운스 아레나', space: 'play_indoor',  maxCap: 40,  targetDwell: 40 },
    { id: 'central_net',      name: '센트럴 어드벤처 네트',   space: 'outdoor',      maxCap: 40,  targetDwell: 45 },
    { id: 'coaster_queue',    name: '짚코스터 대기구역',      space: 'outdoor',      maxCap: 25,  targetDwell: 20 },
    { id: 'silver_coaster',   name: '짚코스터 출발대',       space: 'outdoor',      maxCap: 18,  targetDwell: 5 },
    { id: 'coaster_landing',  name: '짚코스터 도착/회수존',   space: 'outdoor',      maxCap: 15,  targetDwell: 5 },
    { id: 'indoor_firstaid',  name: '의무실 & 비상대피구',    space: 'play_indoor',  maxCap: 10,  targetDwell: 15 }
  ];

  const STORAGE_KEYS = {
    CONSENTS: 'bongplay_safety_consents',
    LEGACY_CONSENTS: 'bongtteurak_consents_v1',
    TICKETS: 'bongplay_ticket_ledger',
    ORDER_ITEMS: 'bongplay_order_items',
    ORDER_PAYMENTS: 'bongplay_order_payments',
    FACILITY_EVENTS: 'bongplay_facility_usage_events',
    TELEMETRY: 'bongplay_congestion_telemetry',
    ACTION_LOGS: 'bongplay_operator_action_logs',
    ASSET_MEASUREMENTS: 'bongplay_asset_measurements',
    EQUIPMENT_ASSETS: 'bongplay_equipment_assets',
    FACILITY_INTERVALS: 'bongplay_facility_intervals',
    INCIDENTS: 'bongplay_incident_logs',
    COMPLAINTS: 'bongplay_complaint_logs',
    CAMPAIGNS: 'bongplay_marketing_campaigns',
    SURVEYS: 'bongplay_customer_experience_surveys',
    STAFF_SHIFTS: 'bongplay_staff_shifts',
    STAFF_ASSIGNMENTS: 'bongplay_staff_assignment_events',
    STAFF_TASKS: 'bongplay_staff_task_logs',
    GROUP_BOOKINGS: 'bongtteurak_group_bookings_v1',
    WEATHER_TELEMETRY: 'bongplay_weather_environment_telemetry',
    MASTER_PRODUCTS: 'bongplay_master_products',
    MASTER_FACILITIES: 'bongplay_master_facilities',
    MASTER_TARGETS: 'bongplay_master_targets',
    SPATIAL_ZONE_TELEMETRY: 'bongplay_spatial_zone_telemetry',
    QUEUE_SNAPSHOTS: 'bongplay_queue_snapshots',
    SENSOR_READINGS: 'bongplay_sensor_readings',
    MAINTENANCE_LOGS: 'bongplay_asset_maintenance_logs',
    USAGE_COUNTERS: 'bongplay_asset_usage_counters',
    VISIT_IDENTITY_CHECKS: 'bongplay_visit_identity_checks_v1',
    VISIT_ENTRIES: 'bongplay_visit_entries_v1',
    VISIT_ENTRY_TICKETS: 'bongplay_visit_entry_tickets_v1',
    VISIT_ENTRY_REQUESTS: 'bongplay_visit_entry_requests_v1',
    QUEUE_CALL_NOTIFICATIONS: 'bongplay_queue_call_notifications_v1',
    VISIT_FOLLOWUPS: 'bongplay_visit_settlement_followups_v1',
    VISIT_EVACUATIONS: 'bongplay_visit_evacuations_v1'
  };

  /* Helper to check if household has visited before */
  function checkIsRepeatHousehold(householdId) {
    if (!householdId) return false;
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CONSENTS) || localStorage.getItem(STORAGE_KEYS.LEGACY_CONSENTS) || '[]';
      const list = JSON.parse(raw);
      return list.some(c => c.household_id === householdId);
    } catch (e) {
      return false;
    }
  }

  /* Helper to read/write consents */
  function getStoredConsents() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CONSENTS) || localStorage.getItem(STORAGE_KEYS.LEGACY_CONSENTS) || '[]';
      return JSON.parse(raw);
    } catch (e) { return []; }
  }

  function updateStoredConsent(visitId, updates) {
    const list = getStoredConsents();
    const idx = list.findIndex(c => c.visit_id === visitId || c.id === visitId);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...updates };
      localStorage.setItem(STORAGE_KEYS.CONSENTS, JSON.stringify(list));
      if (global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
        global.BongplaySync.upsert('safety_consents', {
          id: list[idx].id || list[idx].visit_id,
          ...updates
        });
      }
      return list[idx];
    }
    return null;
  }

  /* ---------- 4. 방문 세션 (Visit Session) 통합 번들 생성 (P0-2) ---------- */
  function createVisitSession(params) {
    params = params || {};
    const now = new Date();
    const visitId = params.visit_id || generateVisitId(now);
    const householdId = params.household_id || generateHouseholdId(params.phone || params.guardianPhone);
    const bookingId = params.booking_id || (params.isBooking ? generateBookingId(now) : null);
    const campaignId = params.campaign_id || detectCampaignId();

    const children = Array.isArray(params.children) ? params.children : [];
    const visitorIds = children.map((k, idx) => generateVisitorId(householdId, idx, k.name));

    // 티켓 ID 프리 번들
    const adultCount = Number(params.adultCount || params.adult_count) || 1;
    const childCount = children.length;
    const totalCount = childCount + adultCount;
    const ticketIds = [];
    for (let i = 1; i <= totalCount; i++) {
      ticketIds.push(generateTicketId(visitId, i));
    }

    const firstOrRepeat = checkIsRepeatHousehold(householdId) ? 'repeat' : 'first';

    return {
      site_id: SITE_ID,
      visit_id: visitId,
      household_id: householdId,
      booking_id: bookingId,
      campaign_id: campaignId,
      arrival_at: now.toISOString(),
      ticket_issued_at: null,
      entry_at: null,
      exit_at: null,
      stay_duration_minutes: null,
      party_size: totalCount,
      child_count: childCount,
      adult_count: adultCount,
      residence_region: params.residence || '관외(영주/안동)',
      visit_type: bookingId ? 'group_booking' : 'walkin',
      first_or_repeat: firstOrRepeat,
      guardian_name: params.guardianName || params.guardian_name || '',
      guardian_phone: params.guardianPhone || params.phone || '',
      residence: params.residence || '일반',
      children: children,
      visitor_ids: visitorIds,
      ticket_ids: ticketIds,
      created_at: now.toISOString()
    };
  }

  /* ---------- 4-1. 세션 수명주기 전이 함수 (P0-2 Lifecycle Transitions) ---------- */
  function markVisitIssued(visitId, customTime) {
    const ts = customTime || new Date().toISOString();
    return updateStoredConsent(visitId, {
      ticket_issued_at: ts,
      isIssued: true,
      issue_status: 'issued'
    });
  }

  function markVisitEntry(visitId, customTime) {
    const ts = customTime || new Date().toISOString();
    return updateStoredConsent(visitId, {
      entry_at: ts,
      gate_status: 'entered'
    });
  }

  function markVisitExit(visitId, customTime) {
    const ts = customTime || new Date().toISOString();
    const list = getStoredConsents();
    const item = list.find(c => c.visit_id === visitId || c.id === visitId);
    let stayMinutes = null;
    if (item && item.entry_at) {
      const diffMs = new Date(ts).getTime() - new Date(item.entry_at).getTime();
      stayMinutes = Math.max(0, Math.round(diffMs / 60000));
    }
    return updateStoredConsent(visitId, {
      exit_at: ts,
      stay_duration_minutes: stayMinutes,
      gate_status: 'exited'
    });
  }

  /* ---------- 4-1-1. 상품 폐지 여부 및 상품 정보 매핑 헬퍼 (Section 7 SSOT 연동) ---------- */
  const KNOWN_DEPRECATED_PRODUCT_IDS = ['PROD_GROUP_VOUCHER', 'PROD_CHILD_BASIC_PROMO'];

  function isDeprecatedProduct(productId, item) {
    if (item && (item.deprecated === true || item.is_active === false)) {
      return true;
    }
    if (!productId) return false;

    if (KNOWN_DEPRECATED_PRODUCT_IDS.indexOf(productId) !== -1) {
      return true;
    }

    const pProd = PRODUCTS[productId];
    if (pProd && (pProd.deprecated === true || pProd.is_active === false)) {
      return true;
    }

    const pMaster = MASTER_PRODUCTS[productId];
    if (pMaster && (pMaster.deprecated === true || pMaster.is_active === false)) {
      return true;
    }

    const pCat = PRODUCT_CATALOG.find(function (p) { return p.id === productId; });
    if (pCat && (pCat.deprecated === true || pCat.is_active === false)) {
      return true;
    }

    return false;
  }

  function resolveProduct(item) {
    if (!item) {
      return {
        id: 'custom_item',
        name: '기타 상품',
        category: 'fnb',
        list_price: 0
      };
    }

    const productId = item.product_id;
    // 1. PRODUCTS (PRODUCT_CATALOG 기반)
    const catProd = productId ? (PRODUCTS[productId] || PRODUCT_CATALOG.find(function (p) { return p.id === productId; })) : null;
    if (catProd) {
      return {
        id: catProd.id,
        name: item.product_name || catProd.name,
        category: item.product_category || catProd.category,
        list_price: Number(item.list_price != null ? item.list_price : (catProd.list_price != null ? catProd.list_price : (catProd.price || 0)))
      };
    }

    // 2. MASTER_PRODUCTS (기준정보 마스터)
    const masterProd = productId ? MASTER_PRODUCTS[productId] : null;
    if (masterProd) {
      return {
        id: masterProd.product_id,
        name: item.product_name || masterProd.product_name,
        category: item.product_category || masterProd.product_category,
        list_price: Number(item.list_price != null ? item.list_price : (masterProd.price || 0))
      };
    }

    // 3. 허용된 커스텀/기타 품목 (custom_item)
    return {
      id: productId || 'custom_item',
      name: item.product_name || '기타 상품',
      category: item.product_category || 'fnb',
      list_price: Number(item.list_price != null ? item.list_price : (item.price || 0))
    };
  }

  /* ---------- 4-2. 주문 및 상품 항목 단위 등록 (P0-1 Order Items Ledger) ---------- */
  function createOrder(orderParams) {
    orderParams = orderParams || {};
    const now = new Date();
    const orderId = orderParams.order_id || generateOrderId(now);
    const visitId = orderParams.visit_id || null;
    const salesChannel = orderParams.sales_channel || 'pos_counter';
    const paymentMethod = orderParams.payment_method || 'card';
    const couponId = orderParams.coupon_id || null;
    const staffId = orderParams.staff_id || 'stf_jiyeon';

    const itemsInput = Array.isArray(orderParams.items) ? orderParams.items : [];

    if (getCoasterWeatherLock().locked && itemsInput.some(isCoasterProduct)) {
      return { success:false, error:'COASTER_OPERATION_SUSPENDED', message:getCoasterWeatherLock().reason,
        order_id:orderId, visit_id:visitId, items:[], payments:[], total_amount:0, total_quantity:0,
        savePromise:Promise.resolve({ok:false,queued:false,error:'COASTER_OPERATION_SUSPENDED',results:[]}) };
    }

    // [사전 검증 1] 품목 배열 유무 검증
    if (itemsInput.length === 0) {
      console.warn('[createOrder] Empty items in orderParams:', orderId);
      return {
        success: false,
        error: 'EMPTY_ORDER_ITEMS',
        message: '주문 품목이 비어있습니다.',
        order_id: orderId,
        visit_id: visitId,
        items: [],
        payments: [],
        total_amount: 0,
        total_quantity: 0,
        savePromise: Promise.resolve({ ok: false, queued: false, error: 'EMPTY_ORDER_ITEMS', results: [] })
      };
    }

    // [사전 검증 2] 폐지 상품 전수 사전 검증 (All-or-Nothing 무결성 원칙)
    // 주문 항목 중 단 1건이라도 폐지 상품이면 전체 주문을 즉시 거부하며,
    // order_items / order_payments 로컬 저장 및 BongplaySync.upsert 쓰기 0건을 엄격 보장
    for (let i = 0; i < itemsInput.length; i++) {
      const item = itemsInput[i];
      const pId = item ? (item.product_id || item.id) : null;
      if (isDeprecatedProduct(pId, item)) {
        console.warn(`[createOrder] Deprecated product blocked: ${pId} in order ${orderId}`);
        return {
          success: false,
          error: 'DEPRECATED_PRODUCT_BLOCKED',
          message: `폐지된 상품(${pId || '알 수 없음'})은 신규 주문할 수 없습니다.`,
          order_id: orderId,
          visit_id: visitId,
          items: [],
          payments: [],
          total_amount: 0,
          total_quantity: 0,
          savePromise: Promise.resolve({ ok: false, queued: false, error: 'DEPRECATED_PRODUCT_BLOCKED', results: [] })
        };
      }
    }

    const rejectCalculation = (error, message) => ({
      success: false, error, message, order_id: orderId, visit_id: visitId,
      items: [], payments: [], total_amount: 0, total_quantity: 0,
      savePromise: Promise.resolve({ ok: false, queued: false, error, results: [] })
    });
    for (const item of itemsInput) {
      if (!item) return rejectCalculation('INVALID_ITEM', '주문 품목을 확인해 주세요.');
      const prod = resolveProduct(item);
      const qty = item.quantity == null ? 1 : Number(item.quantity);
      const price = Number(item.list_price != null ? item.list_price : (prod.list_price || 0));
      const discount = item.discount_amount == null ? 0 : Number(item.discount_amount);
      if (!Number.isSafeInteger(qty) || qty <= 0 ||
          !Number.isSafeInteger(price) || price < 0 ||
          !Number.isSafeInteger(price * qty) ||
          !Number.isSafeInteger(discount) || discount < 0 || discount > price * qty) {
        return rejectCalculation('INVALID_ORDER_AMOUNT', '수량은 양의 정수, 금액은 0원 이상의 정수여야 하며 할인은 상품금액을 넘을 수 없습니다.');
      }
    }
    const orderItems = [];
    itemsInput.forEach((item, idx) => {
      const prod = resolveProduct(item);
      const qty = Math.max(1, Number(item.quantity) || 1);
      const listPrice = Number(item.list_price != null ? item.list_price : (prod.list_price || 0));
      const discount = Number(item.discount_amount) || 0;
      const paid = Math.max(0, (listPrice * qty) - discount);

      const record = {
        id: `${orderId}_${idx + 1}`,
        item_id: `${orderId}_${idx + 1}`, // FINAL 스키마의 기본키(item_id)와 구 스키마의 id 를 모두 채움
        order_id: orderId,
        site_id: SITE_ID,
        visit_id: visitId,
        purchased_at: now.toISOString(),
        sales_channel: salesChannel,
        product_id: prod.id,
        product_name: prod.name,
        category: prod.category,
        product_category: prod.category,
        quantity: qty,
        unit_price: listPrice,
        list_price: listPrice,
        discount_amount: discount,
        total_price: paid,
        paid_amount: paid,
        payment_method: paymentMethod,
        approval_no: orderParams.approval_no || null,   // 외부 결제단말기(토스 등) 승인번호 — 마감 카드 대사용
        discount_rule: item.discount_rule || null,
        consent_id: orderParams.consent_id || null,
        coupon_id: couponId,
        staff_id: staffId,
        status: 'paid',
        created_at: now.toISOString(),
        updated_at: now.toISOString()
      };

      orderItems.push(record);
    });

    // 결제 수납 원장 (복합 결제 지원)
    //   params.payments = [{ method, amount, approval_no }]  (없으면 단일 결제수단 1건으로 기록)
    const totalPaid = orderItems.reduce((sum, it) => sum + it.paid_amount, 0);
    const paymentsInput = Array.isArray(orderParams.payments) && orderParams.payments.length > 0
      ? orderParams.payments
      : [{ method: paymentMethod, amount: totalPaid, approval_no: orderParams.approval_no || null }];

    if (!Number.isSafeInteger(totalPaid) ||
        paymentsInput.some(p => !p || !Number.isSafeInteger(Number(p.amount)) || Number(p.amount) < 0) ||
        paymentsInput.reduce((sum, p) => sum + Number(p.amount), 0) !== totalPaid) {
      return rejectCalculation('PAYMENT_TOTAL_MISMATCH', '결제수단별 금액 합계가 주문금액과 일치하지 않습니다.');
    }

    const orderPayments = paymentsInput
      .filter(p => p && Number(p.amount) > 0)
      .map((p, idx) => ({
        id: `${orderId}_pay${idx + 1}`,
        order_id: orderId,
        site_id: SITE_ID,
        consent_id: orderParams.consent_id || null,
        visit_id: visitId,
        method: p.method,
        amount: Number(p.amount),
        approval_no: p.approval_no || null,
        paid_at: now.toISOString(),
        status: 'paid',
        staff_id: staffId
      }));

    // Save locally (idempotent upsert by id/item_id to prevent duplicate rows on retry)
    const savePromises = [];
    try {
      const existingRaw = localStorage.getItem(STORAGE_KEYS.ORDER_ITEMS) || '[]';
      const list = JSON.parse(existingRaw);
      orderItems.forEach(rec => {
        const idx = list.findIndex(x => x && (x.id === rec.id || x.item_id === rec.item_id));
        if (idx >= 0) list[idx] = Object.assign({}, list[idx], rec);
        else list.unshift(rec);
      });
      localStorage.setItem(STORAGE_KEYS.ORDER_ITEMS, JSON.stringify(list));

      const payRaw = localStorage.getItem(STORAGE_KEYS.ORDER_PAYMENTS) || '[]';
      const payList = JSON.parse(payRaw);
      orderPayments.forEach(rec => {
        const idx = payList.findIndex(x => x && x.id === rec.id);
        if (idx >= 0) payList[idx] = Object.assign({}, payList[idx], rec);
        else payList.unshift(rec);
      });
      localStorage.setItem(STORAGE_KEYS.ORDER_PAYMENTS, JSON.stringify(payList));
    } catch (e) {
      console.error('Failed to save order items to localStorage:', e);
    }

    function syncOrderRecords() {
      const savePromises = [];
      try {
        if (global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
          orderItems.forEach(rec => {
            try {
              const p = global.BongplaySync.upsert('order_items', rec);
              savePromises.push(Promise.resolve(p));
            } catch (err) {
              savePromises.push(Promise.resolve({ ok: false, error: err }));
            }
          });
          orderPayments.forEach(rec => {
            try {
              const p = global.BongplaySync.upsert('order_payments', rec);
              savePromises.push(Promise.resolve(p));
            } catch (err) {
              savePromises.push(Promise.resolve({ ok: false, error: err }));
            }
          });
        }
      } catch (e) {
        console.error('Failed to sync order items:', e);
      }

      const expectedCount = orderItems.length + orderPayments.length;
      return (savePromises.length > 0)
        ? Promise.all(savePromises).then(results => {
            const allConfirmed = results.length === expectedCount &&
              results.length > 0 &&
              results.every(r => Boolean(r && r.ok === true && !r.queued));
            const hasQueued = results.some(r => Boolean(r && r.queued));
            return {
              ok: allConfirmed,
              queued: hasQueued,
              results: results
            };
          }).catch(err => ({
            ok: false,
            queued: false,
            error: err,
            results: []
          }))
        : Promise.resolve({
            ok: false,
            queued: false,
            reason: 'no_sync_client',
            results: []
          });
    }

    const savePromise = syncOrderRecords();

    const result = {
      success: true,
      order_id: orderId,
      visit_id: visitId,
      items: orderItems,
      payments: orderPayments,
      total_amount: orderItems.reduce((sum, it) => sum + it.paid_amount, 0),
      total_quantity: orderItems.reduce((sum, it) => sum + it.quantity, 0),
      savePromise: savePromise,
      retrySave: function() {
        this.savePromise = syncOrderRecords();
        return this.savePromise;
      },
      resyncSave: function() {
        this.savePromise = syncOrderRecords();
        return this.savePromise;
      },
      waitForSave: function() { return this.savePromise; }
    };

    return result;
  }

  async function createOrderAsync(orderParams) {
    const order = createOrder(orderParams);
    if (order.savePromise) {
      const syncRes = await order.savePromise;
      order.server_confirmed = syncRes.ok;
      order.sync = syncRes;
    }
    return order;
  }

  /* ---------- 4-2-1. 일자별 실제 주문 원장 조회 (P0-1 Orders by Date) ---------- */
  function getOrdersByDate(dateStr) {
    if (!dateStr) return [];
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.ORDER_ITEMS) || '[]';
      const items = JSON.parse(raw);
      if (!Array.isArray(items)) return [];

      // purchased_at 은 UTC(ISO) 문자열이므로 앞 10자리를 자르면 한국 날짜와 어긋날 수 있음 → 현지 날짜로 변환
      const localYmd = (iso) => {
        const d = new Date(iso || '');
        if (isNaN(d.getTime())) return '';
        const p = (n) => String(n).padStart(2, '0');
        return new Date(d.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
      };
      // 같은 품목이 로컬·서버 양쪽에서 들어와도 한 번만 집계 (id 기준 중복 제거)
      // 발권취소된 건(status='cancelled')은 실적·마감 집계에서 제외
      // 서약서(safety_consents)가 존재하는 경우 현재 발권완료(is_issued: true) 상태인 건만 유효 주문으로 인정
      const consentMap = {};
      try {
        const cRaw = localStorage.getItem(STORAGE_KEYS.CONSENTS) || localStorage.getItem('bongtteurak_consents_v1');
        if (cRaw) {
          const cList = JSON.parse(cRaw);
          if (Array.isArray(cList)) {
            cList.forEach(c => { if (c && c.id) consentMap[c.id] = c; });
          }
        }
      } catch (e) {}

      const seen = {};
      const filtered = items.filter(it => {
        const key = it.id || it.item_id;
        if (key) {
          if (seen[key]) return false;
          seen[key] = true;
        }
        if (it.status === 'cancelled') return false;

        // 서약서 연계 주문인 경우: 서약서가 발권완료 상태여야 함. 정상 추가 주문을 최신 주문으로 덮지 않는다.
        if (it.consent_id) {
          const c = consentMap[it.consent_id];
          if (c && !(c.isIssued || c.is_issued)) return false; // 미발권/발권취소 서약서 주문 제외

        }

        return localYmd(it.purchased_at || it.created_at) === dateStr;
      });

      const ordersMap = {};
      filtered.forEach(it => {
        const oid = it.order_id || it.id;
        if (!ordersMap[oid]) {
          ordersMap[oid] = {
            order_id: oid,
            purchased_at: it.purchased_at || it.created_at,
            payment_method: it.payment_method || 'card',
            final_amount: 0,
            sales_channel: it.sales_channel || 'pos_counter',
            items: []
          };
        }
        ordersMap[oid].final_amount += Number(it.paid_amount || 0);
        ordersMap[oid].items.push(it);
      });

      return Object.values(ordersMap);
    } catch (e) {
      console.warn('[BongplayID] getOrdersByDate error:', e);
      return [];
    }
  }

  /* ---------- 4-2-2. 결제 수납 원장 조회 / 발권취소 ---------- */
  // 일자별 결제수단 합계 (취소분 제외) — 마감 3원화 집계의 기준
  function getPaymentsByDate(dateStr) {
    if (!dateStr) return [];
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.ORDER_PAYMENTS) || '[]';
      const list = JSON.parse(raw);
      if (!Array.isArray(list)) return [];
      const localYmd = (iso) => {
        const d = new Date(iso || '');
        if (isNaN(d.getTime())) return '';
        const p = (n) => String(n).padStart(2, '0');
        return new Date(d.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
      };
      const seen = {};
      return list.filter(p => {
        if (p.id) {
          if (seen[p.id]) return false;
          seen[p.id] = true;
        }
        if (p.status === 'cancelled') return false;
        return localYmd(p.paid_at || p.created_at) === dateStr;
      });
    } catch (e) {
      console.warn('[BongplayID] getPaymentsByDate error:', e);
      return [];
    }
  }

  // 결제수단 계정별 합계 { cash, local_pay, youth_voucher, card, total } — 취소분 제외
  function getPaymentTotalsByDate(dateStr) {
    const totals = { bank_transfer:0, cash: 0, local_pay: 0, youth_voucher: 0, card: 0, total: 0 };
    getPaymentsByDate(dateStr).forEach(p => {
      const amt = Number(p.amount || 0);
      totals.total += amt;
      const bucket = getPaymentBucket(p.method);
      totals[bucket] = (totals[bucket] || 0) + amt;
    });
    return totals;
  }

  // 발권취소: 원장을 삭제하지 않고 상태만 cancelled 로 전환 (법정 기록 보존 + 집계 자동 제외)
  //   대상: order_items(품목) · order_payments(수납) · ticket_ledger(발권)
  async function cancelOrdersByConsent(consentId, reason) {
    if (!consentId) return { ok: false, reason: 'no_consent_id' };
    const now = new Date().toISOString();
    const patchData = { status: 'cancelled', cancelled_at: now, cancel_reason: reason || '현장 발권취소' };
    const result = { order_items: 0, order_payments: 0, tickets: 0, order_ids: [] };

    const readList = (key) => {
      try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; }
      catch (e) { return []; }
    };
    const saveList = (key, list) => {
      try { localStorage.setItem(key, JSON.stringify(list)); } catch (e) {}
    };

    // 1) 품목 원장
    const items = readList(STORAGE_KEYS.ORDER_ITEMS);
    for (const it of items) {
      if (it.consent_id === consentId && it.status !== 'cancelled') {
        Object.assign(it, patchData);
        result.order_items++;
        if (it.order_id && result.order_ids.indexOf(it.order_id) === -1) result.order_ids.push(it.order_id);
        if (global.BongplaySync) await global.BongplaySync.patch('order_items', it.id || it.item_id, patchData);
      }
    }
    saveList(STORAGE_KEYS.ORDER_ITEMS, items);

    // 2) 수납 원장
    const pays = readList(STORAGE_KEYS.ORDER_PAYMENTS);
    for (const p of pays) {
      const linked = p.consent_id === consentId || result.order_ids.indexOf(p.order_id) !== -1;
      if (linked && p.status !== 'cancelled') {
        Object.assign(p, patchData);
        result.order_payments++;
        if (global.BongplaySync) await global.BongplaySync.patch('order_payments', p.id, patchData);
      }
    }
    saveList(STORAGE_KEYS.ORDER_PAYMENTS, pays);

    // 3) 발권 원장 (ticket_ledger 는 status 컬럼이 active/cancelled)
    const tickets = readList(STORAGE_KEYS.TICKETS);
    const cancelledTicketIds = [];
    for (const t of tickets) {
      const linked = t.consent_id === consentId || result.order_ids.indexOf(t.order_id) !== -1;
      if (linked && t.status !== 'cancelled') {
        t.status = 'cancelled';
        t.cancelled_at = now;
        result.tickets++;
        if (t.ticket_id) cancelledTicketIds.push(t.ticket_id);
        if (global.BongplaySync) {
          await global.BongplaySync.patch('ticket_ledger', t.ticket_id, { status: 'cancelled', cancelled_at: now }, 'ticket_id');
        }
      }
    }
    saveList(STORAGE_KEYS.TICKETS, tickets);

    // 3-1) 입장 원장(visit_entries / visit_entry_tickets) 동기화 (trg_ticket_ledger_cancel_sync_visit 반영)
    if (cancelledTicketIds.length > 0) {
      const veTickets = readList(STORAGE_KEYS.VISIT_ENTRY_TICKETS);
      const affectedEntryIds = {};
      veTickets.forEach(vt => {
        if (vt && cancelledTicketIds.indexOf(vt.ticket_id) !== -1 && vt.status !== 'cancelled') {
          vt.status = 'cancelled';
          vt.updated_at = now;
          if (vt.entry_id) affectedEntryIds[vt.entry_id] = true;
        }
      });
      saveList(STORAGE_KEYS.VISIT_ENTRY_TICKETS, veTickets);

      const veList = readList(STORAGE_KEYS.VISIT_ENTRIES);
      veList.forEach(ve => {
        if (ve && (affectedEntryIds[ve.entry_id] || ve.consent_id === consentId)) {
          const rows = veTickets.filter(t => t && t.entry_id === ve.entry_id);
          const vInside = rows.filter(t => t.status === 'inside').length;
          const vReturned = rows.filter(t => t.status === 'returned').length;
          const vTotal = rows.filter(t => t.status !== 'cancelled').length;
          ve.ticket_count = vTotal;
          ve.inside_count = vInside;
          ve.returned_count = vReturned;
          ve.status = vTotal === 0 ? 'cancelled' : (vInside === 0 ? 'exited' : (vReturned > 0 ? 'partial' : 'inside'));
          ve.exited_at = (vInside === 0 && vTotal > 0) ? (ve.exited_at || now) : ve.exited_at;
          ve.updated_at = now;
        }
      });
      saveList(STORAGE_KEYS.VISIT_ENTRIES, veList);
    }

    // 4) 안전서약 원장 (safety_consents: 취소 시 게이트 무단입장 방지)
    const consents = readList(STORAGE_KEYS.CONSENTS);
    for (const c of consents) {
      if (c.id === consentId || (c.visit_id && result.order_ids.some(oid => oid.includes(c.visit_id)))) {
        c.status = 'cancelled';
        c.is_issued = false;
        c.isIssued = false;
        c.cancelled_at = now;
        c.cancel_reason = reason || '현장 발권취소';
        if (global.BongplaySync) {
          await global.BongplaySync.patch('safety_consents', c.id, {
            status: 'cancelled',
            is_issued: false,
            cancelled_at: now,
            cancel_reason: reason || '현장 발권취소'
          });
        }
      }
    }
    saveList(STORAGE_KEYS.CONSENTS, consents);

    return Object.assign({ ok: true }, result);
  }

  /* ---------- 4-3. 시설 이용 이벤트 로거 (P0-3 Facility Usage Events) ---------- */
  function recordFacilityEvent(params) {
    params = params || {};
    const now = new Date();
    const eventId = 'evt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const facilityId = params.facility_id || 'outdoor_coaster';

    const record = {
      id: eventId,
      event_id: eventId,
      site_id: SITE_ID,
      visit_id: params.visit_id || null,
      ticket_id: params.ticket_id || null,
      facility_id: facilityId,
      entered_at: params.entered_at || now.toISOString(),
      started_at: params.started_at || params.entered_at || now.toISOString(),
      completed_at: params.completed_at || now.toISOString(),
      exited_at: params.exited_at || now.toISOString(),
      result: params.result || 'completed', // completed, re_ride, cancelled_weather, height_weight_fail, customer_giveup
      stop_reason: params.stop_reason || null,
      operator_staff_id: params.operator_staff_id || 'stf_jusung',
      created_at: now.toISOString()
    };

    try {
      const raw = localStorage.getItem(STORAGE_KEYS.FACILITY_EVENTS) || '[]';
      const list = JSON.parse(raw);
      list.unshift(record);
      localStorage.setItem(STORAGE_KEYS.FACILITY_EVENTS, JSON.stringify(list));

      if (global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
        global.BongplaySync.upsert('facility_usage_events', record);
      }
    } catch (e) {
      console.error('Failed to save facility usage event:', e);
    }

    return record;
  }

  /* ---------- 4-4. 대기열·혼잡도 시계열 텔레메트리 (P0-4 Queue Telemetry) ---------- */
  function recordCongestionTelemetry(params) {
    params = params || {};
    const now = new Date();
    const telemetryId = 'tel_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const facilityId = params.facility_id || 'outdoor_coaster';
    const queueCount = Number(params.queue_count) || 0;

    // Automatic estimation if not supplied
    let waitMin = Number(params.estimated_wait_minutes);
    if (isNaN(waitMin) || waitMin === null) {
      waitMin = facilityId === 'outdoor_coaster' ? Math.round(queueCount * 1.5) : Math.round(queueCount * 0.8);
    }

    let status = params.status;
    if (!status) {
      if (waitMin >= 25) status = 'congested';
      else if (waitMin >= 10) status = 'moderate';
      else status = 'smooth';
    }

    const capacity = Number(params.capacity) || (FACILITIES[facilityId]?.capHr ? Math.round(FACILITIES[facilityId].capHr / 3) : 20);

    const record = {
      id: telemetryId,
      telemetry_id: telemetryId,
      site_id: SITE_ID,
      facility_id: facilityId,
      measured_at: params.measured_at || now.toISOString(),
      queue_count: queueCount,
      estimated_wait_minutes: waitMin,
      current_occupancy: Number(params.current_occupancy) || Math.min(capacity, queueCount),
      capacity: capacity,
      throughput_last_15m: Number(params.throughput_last_15m) || 0,
      status: status,
      created_at: now.toISOString()
    };

    try {
      const raw = localStorage.getItem(STORAGE_KEYS.TELEMETRY) || '[]';
      const list = JSON.parse(raw);
      list.unshift(record);
      if (list.length > 300) list.length = 300; // retain last 300 snapshots
      localStorage.setItem(STORAGE_KEYS.TELEMETRY, JSON.stringify(list));

      if (global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
        global.BongplaySync.upsert('congestion_telemetry', record);
      }
    } catch (e) {
      console.error('Failed to save congestion telemetry:', e);
    }

    return record;
  }

  /* ---------- 4-5. 운영 결정 행동 로그 (P0-5 Operator Action Log) ---------- */
  function recordOperatorAction(params) {
    params = params || {};
    const now = new Date();
    const actionId = 'act_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);

    const record = {
      id: actionId,
      action_id: actionId,
      site_id: SITE_ID,
      timestamp: params.timestamp || now.toISOString(),
      action_type: params.action_type || 'staff_dispatch', // staff_dispatch, facility_pause, facility_resume, group_routing, time_extension, discount_coupon, staff_reassign, flow_rerouting
      target_facility_id: params.target_facility_id || 'outdoor_coaster',
      previous_state: typeof params.previous_state === 'object' ? params.previous_state : { desc: params.previous_state },
      new_state: typeof params.new_state === 'object' ? params.new_state : { desc: params.new_state },
      reason_code: params.reason_code || 'manual_intervention',
      decided_by: params.decided_by || siteStaffLabel('inspector'),
      expected_effect: params.expected_effect || '대기시간 단축 및 안전 확보',
      created_at: now.toISOString()
    };

    try {
      const raw = localStorage.getItem(STORAGE_KEYS.ACTION_LOGS) || '[]';
      const list = JSON.parse(raw);
      list.unshift(record);
      localStorage.setItem(STORAGE_KEYS.ACTION_LOGS, JSON.stringify(list));

      if (global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
        global.BongplaySync.upsert('operator_action_logs', record);
      }
    } catch (e) {
      console.error('Failed to save operator action log:', e);
    }

    return record;
  }

  /* ---------- 4-6. 정량 측정값 원장 (P0-6 Asset Measurements) ---------- */
  function recordAssetMeasurement(params) {
    params = params || {};
    const now = new Date();
    const eventId = 'meas_' + now.toISOString().slice(0, 10).replace(/-/g, '') + '_' + Math.random().toString(36).slice(2, 7);

    const record = {
      id: eventId,
      inspection_event_id: eventId,
      site_id: SITE_ID,
      asset_id: params.asset_id || 'unknown_asset',
      inspection_item_id: params.inspection_item_id || 'general',
      metric_name: params.metric_name || 'value',
      measured_at: params.measured_at || now.toISOString(),
      measured_value: Number(params.measured_value) || 0,
      unit: params.unit || '',
      status: params.status || 'pass', // pass, warn, fail
      photo_url: params.photo_url || null,
      inspector_id: params.inspector_id || 'inspector_main',
      notes: params.notes || '',
      created_at: now.toISOString()
    };

    try {
      const raw = localStorage.getItem(STORAGE_KEYS.ASSET_MEASUREMENTS) || '[]';
      const list = JSON.parse(raw);
      list.unshift(record);
      localStorage.setItem(STORAGE_KEYS.ASSET_MEASUREMENTS, JSON.stringify(list));

      if (global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
        global.BongplaySync.upsert('asset_measurements', record);
      }
    } catch (e) {
      console.error('Failed to save asset measurement:', e);
    }

    return record;
  }

  /* ---------- 4-7. 장비 개체 단위 관리 & AI 예지보전 (P0-7 Equipment Individual Registry) ----------
     ※ 아래 기본 목록은 구입일·사용횟수·불량이력이 임의로 채워진 '시연용 예시 데이터'입니다.
        운영 환경에서 실제 장비 대장과 섞이지 않도록, 기준정보(bongplay-site.js)의
        demo_data 플래그가 true 일 때만 생성합니다. (기본값: false)
        실제 장비는 장비 관리 화면에서 등록하십시오. */
  function isDemoDataEnabled() {
    try {
      if (global.BONGPLAY_SITE && typeof global.BONGPLAY_SITE.demo_data === 'boolean') {
        return global.BONGPLAY_SITE.demo_data;
      }
    } catch (e) {}
    return false;
  }

  function initDefaultEquipmentAssets() {
    try {
      const existing = localStorage.getItem(STORAGE_KEYS.EQUIPMENT_ASSETS);
      if (!isDemoDataEnabled()) {
        if (!existing) localStorage.setItem(STORAGE_KEYS.EQUIPMENT_ASSETS, '[]');
        return;
      }
      if (!existing || existing === '[]') {
        const list = [];
        // 12 전신 하네스
        for (let i = 1; i <= 12; i++) {
          const num = String(i).padStart(3, '0');
          list.push({
            asset_id: `HARNESS-${num}`,
            asset_name: i <= 8 ? `어린이 전신 하네스 #${i}` : `성인 안전 하네스 #${i}`,
            asset_type: i <= 8 ? 'harness_child' : 'harness_adult',
            facility_id: 'outdoor_coaster',
            purchased_at: '2025-05-10',
            first_used_at: '2025-06-01',
            usage_count: i === 3 ? 1420 : 650 + (i * 45),
            last_inspected_at: '2026-09-14',
            defect_count: i === 3 ? 2 : 0,
            repair_history: i === 3 ? [{ date: '2026-08-10', type: '웨빙 마모 점검', note: '경미한 보풀 정리' }] : [],
            status: i === 3 ? 'warn' : 'active',
            retired_at: null
          });
        }
        // 6 롤러 트롤리
        for (let i = 1; i <= 6; i++) {
          const num = String(i).padStart(3, '0');
          list.push({
            asset_id: `TROLLEY-${num}`,
            asset_name: `짚코스터 고속 롤러 트롤리 #${i}`,
            asset_type: 'trolley_coaster',
            facility_id: 'outdoor_coaster',
            purchased_at: '2025-04-15',
            first_used_at: '2025-05-01',
            usage_count: i === 3 ? 2850 : 1750 + (i * 110),
            last_inspected_at: '2026-09-15',
            defect_count: i === 3 ? 3 : 0,
            repair_history: i === 3 ? [{ date: '2026-09-02', type: '베어링 구리스 주입', note: '회전 소음 주의 1회' }] : [],
            status: i === 3 ? 'warn' : 'active',
            retired_at: null
          });
        }
        // 15 헬멧
        for (let i = 1; i <= 15; i++) {
          const num = String(i).padStart(3, '0');
          list.push({
            asset_id: `HELMET-${num}`,
            asset_name: i <= 10 ? `어린이 숲 헬멧 #${i}` : `성인 헬멧 #${i}`,
            asset_type: i <= 10 ? 'helmet_kids' : 'helmet_adult',
            facility_id: 'outdoor_coaster',
            purchased_at: '2025-05-10',
            first_used_at: '2025-06-01',
            usage_count: 480 + (i * 35),
            last_inspected_at: '2026-09-15',
            defect_count: 0,
            repair_history: [],
            status: 'active',
            retired_at: null
          });
        }
        // 24 오토락 카라비너
        for (let i = 1; i <= 24; i++) {
          const num = String(i).padStart(3, '0');
          list.push({
            asset_id: `CARABINER-${num}`,
            asset_name: `오토락 스틸 카라비너 30kN #${i}`,
            asset_type: 'carabiner_lock',
            facility_id: 'outdoor_coaster',
            purchased_at: '2025-05-10',
            first_used_at: '2025-06-01',
            usage_count: 820 + (i * 20),
            last_inspected_at: '2026-09-15',
            defect_count: 0,
            repair_history: [],
            status: 'active',
            retired_at: null
          });
        }
        localStorage.setItem(STORAGE_KEYS.EQUIPMENT_ASSETS, JSON.stringify(list));
      }
    } catch (e) {
      console.warn('Init default equipment error:', e);
    }
  }

  function normalizeEquipmentAsset(a) {
    if (!a) return a;
    let type = a.type;
    if (!type) {
      if (a.asset_id && a.asset_id.startsWith('HARNESS')) type = 'HARNESS';
      else if (a.asset_id && a.asset_id.startsWith('TROLLEY')) type = 'TROLLEY';
      else if (a.asset_id && a.asset_id.startsWith('HELMET')) type = 'HELMET';
      else if (a.asset_id && a.asset_id.startsWith('CARABINER')) type = 'CARABINER';
      else if (a.asset_type && a.asset_type.indexOf('harness') !== -1) type = 'HARNESS';
      else if (a.asset_type && a.asset_type.indexOf('trolley') !== -1) type = 'TROLLEY';
      else if (a.asset_type && a.asset_type.indexOf('helmet') !== -1) type = 'HELMET';
      else type = 'CARABINER';
    }
    const maxSafe = Number(a.max_safe_usage_count) || (
      type === 'TROLLEY' ? 3000 :
      type === 'HARNESS' ? 1500 :
      type === 'HELMET' ? 2000 : 5000
    );
    const usage = Number(a.cumulative_usage_count !== undefined ? a.cumulative_usage_count : (a.usage_count || 0));
    const name = a.name || a.asset_name || a.asset_id;

    a.type = type;
    a.asset_type = a.asset_type || (type.toLowerCase() + '_standard');
    a.asset_name = name;
    a.name = name;
    a.usage_count = usage;
    a.cumulative_usage_count = usage;
    a.max_safe_usage_count = maxSafe;
    // 과거 버전이 인코딩 깨진 문자열로 저장한 위치값을 자동 복구
    // (한글이 UTF-8 → CP949 로 잘못 해석돼 '?쇱쇅 吏싲씪…' 형태로 남아 있던 데이터)
    if (!a.location || /[쇱쇅吳싲튰]|�/.test(a.location)) {
      a.location = '야외 짚라인 어드벤처';
    }
    a.status = a.status || 'active';
    return a;
  }

  function getEquipmentAssets() {
    initDefaultEquipmentAssets();
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.EQUIPMENT_ASSETS) || '[]';
      const list = JSON.parse(raw);
      const normalized = list.map(normalizeEquipmentAsset);
      // 복구된 값을 저장해 두어 다음 조회부터는 정상 표시
      if (raw !== JSON.stringify(normalized)) {
        try { localStorage.setItem(STORAGE_KEYS.EQUIPMENT_ASSETS, JSON.stringify(normalized)); } catch (e) {}
      }
      return normalized;
    } catch (e) { return []; }
  }

  function saveEquipmentAssets(list) {
    try {
      localStorage.setItem(STORAGE_KEYS.EQUIPMENT_ASSETS, JSON.stringify(list));
    } catch (e) { console.warn('Error saving equipment assets:', e); }
  }

  function addEquipmentAsset(newAsset) {
    if (!newAsset || !newAsset.asset_id) {
      throw new Error('asset_id is required');
    }
    const list = getEquipmentAssets();
    const exists = list.some(a => a.asset_id.toUpperCase() === newAsset.asset_id.toUpperCase());
    if (exists) {
      throw new Error('already exists: ' + newAsset.asset_id);
    }

    const item = normalizeEquipmentAsset({
      asset_id: newAsset.asset_id.trim().toUpperCase(),
      asset_name: newAsset.asset_name || newAsset.name || newAsset.asset_id,
      name: newAsset.asset_name || newAsset.name || newAsset.asset_id,
      type: newAsset.type || 'HARNESS',
      asset_type: newAsset.asset_type || (newAsset.type ? newAsset.type.toLowerCase() + '_standard' : 'harness_standard'),
      facility_id: newAsset.facility_id || 'outdoor_coaster',
      purchased_at: newAsset.purchased_at || new Date().toISOString().slice(0, 10),
      first_used_at: newAsset.first_used_at || new Date().toISOString().slice(0, 10),
      usage_count: Number(newAsset.usage_count || 0),
      cumulative_usage_count: Number(newAsset.usage_count || 0),
      max_safe_usage_count: Number(newAsset.max_safe_usage_count || 1500),
      last_inspected_at: new Date().toISOString().slice(0, 10),
      defect_count: Number(newAsset.defect_count || 0),
      last_defect_note: newAsset.last_defect_note || null,
      repair_history: newAsset.repair_history || [],
      status: newAsset.status || 'active',
      location: newAsset.location || '야외 짚라인 어드벤처',
      retired_at: null
    });

    list.unshift(item);
    saveEquipmentAssets(list);
    if (global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
      global.BongplaySync.upsert('equipment_assets', item);
    }
    return item;
  }

  function updateEquipmentAsset(assetId, updateFields) {
    const list = getEquipmentAssets();
    const idx = list.findIndex(a => a.asset_id === assetId);
    if (idx === -1) return null;

    Object.assign(list[idx], updateFields);
    normalizeEquipmentAsset(list[idx]);
    saveEquipmentAssets(list);
    if (global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
      global.BongplaySync.upsert('equipment_assets', list[idx]);
    }
    return list[idx];
  }

  function deleteEquipmentAsset(assetId) {
    let list = getEquipmentAssets();
    const item = list.find(a => a.asset_id === assetId);
    if (!item) return false;

    list = list.filter(a => a.asset_id !== assetId);
    saveEquipmentAssets(list);
    return true;
  }

  function updateEquipmentUsage(assetId, deltaCount, newStatus, defectNote) {
    deltaCount = Number(deltaCount) || 0;
    const list = getEquipmentAssets();
    const item = list.find(a => a.asset_id === assetId);
    if (item) {
      item.usage_count = Math.max(0, (item.usage_count || 0) + deltaCount);
      item.cumulative_usage_count = item.usage_count;
      if (newStatus) item.status = newStatus;
      if (defectNote !== undefined) item.last_defect_note = defectNote;
      item.last_inspected_at = new Date().toISOString().slice(0, 10);
      saveEquipmentAssets(list);
      if (global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
        global.BongplaySync.upsert('equipment_assets', item);
      }
    }
    return item;
  }

  function incrementFacilityEquipmentUsage(facilityId, count) {
    count = Number(count) || 1;
    const list = getEquipmentAssets();
    let updated = 0;
    list.forEach(a => {
      if ((a.facility_id === facilityId || facilityId === 'silver_coaster') && a.status === 'active') {
        a.usage_count = (a.usage_count || 0) + count;
        updated++;
      }
    });
    if (updated > 0) saveEquipmentAssets(list);
    return updated;
  }

  function getPredictiveMaintenanceAlerts() {
    const list = getEquipmentAssets();
    const alerts = [];

    list.forEach(a => {
      // Trolley rule: > 2500 runs or defect >= 2
      if (a.asset_type === 'trolley_coaster') {
        if (a.usage_count >= 2500 || a.defect_count >= 2) {
          alerts.push({
            asset_id: a.asset_id,
            asset_name: a.asset_name,
            severity: a.usage_count >= 2800 ? 'danger' : 'warning',
            title: `선제 교체 권고 (누적 ${a.usage_count.toLocaleString()}회 주행)`,
            message: `${a.asset_id}는 누적 ${a.usage_count.toLocaleString()}회 사용되었으며, 최근 점검에서 소음/진동 주의가 발생했습니다. 선제 교체를 권장합니다.`,
            recommended_action: '롤러 베어링 세트 교체 및 주행 저항 테스트'
          });
        }
      }
      // Harness rule: > 1300 uses or defect >= 1
      if (a.asset_type && a.asset_type.startsWith('harness')) {
        if (a.usage_count >= 1300 || a.defect_count >= 1) {
          alerts.push({
            asset_id: a.asset_id,
            asset_name: a.asset_name,
            severity: 'warning',
            title: `웨빙 피로도 주의 (누적 ${a.usage_count.toLocaleString()}회)`,
            message: `${a.asset_id}는 권장 수명(1,500회)의 85%를 초과했습니다. 버클 및 봉제선 정밀 검사를 진행하세요.`,
            recommended_action: '웨빙 마모도 전수 육안검사 및 세척/소독'
          });
        }
      }
    });

    return alerts;
  }

  /* ---------- 4-8. 시설 가동·중단 시간 구간 (P0-8 Facility Operating Intervals) ---------- */
  function changeFacilityOperatingStatus(params) {
    params = params || {};
    const facilityId = params.facility_id || 'outdoor_coaster';
    const newStatus = params.status || 'OPEN';
    const now = new Date().toISOString();

    let intervals = [];
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.FACILITY_INTERVALS) || '[]';
      intervals = JSON.parse(raw);
    } catch (e) { intervals = []; }

    // Close previous interval for this facility if still open
    const openInterval = intervals.slice().reverse().find(i => i.facility_id === facilityId && !i.ended_at);
    if (openInterval) {
      openInterval.ended_at = now;
      const startMs = new Date(openInterval.started_at).getTime();
      const endMs = new Date(now).getTime();
      openInterval.duration_minutes = Math.max(1, Math.round((endMs - startMs) / 60000));
      if (global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
        global.BongplaySync.upsert('facility_operating_intervals', openInterval);
      }
    }

    const intervalId = 'int_' + now.slice(0, 10).replace(/-/g, '') + '_' + Math.random().toString(36).slice(2, 7);
    const newInterval = {
      id: intervalId,
      interval_id: intervalId,
      site_id: SITE_ID,
      facility_id: facilityId,
      status: newStatus,
      started_at: now,
      ended_at: null,
      duration_minutes: null,
      reason_code: params.reason_code || 'routine_operation',
      weather_snapshot_id: params.weather_snapshot_id || null,
      approved_by: params.approved_by || '현장안전책임자',
      created_at: now
    };

    intervals.unshift(newInterval);
    try {
      localStorage.setItem(STORAGE_KEYS.FACILITY_INTERVALS, JSON.stringify(intervals));
    } catch (e) { console.warn('Interval save error:', e); }

    if (global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
      global.BongplaySync.upsert('facility_operating_intervals', newInterval);
    }

    return newInterval;
  }

  function getCurrentFacilityOperatingStatus(facilityId) {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.FACILITY_INTERVALS) || '[]';
      const intervals = JSON.parse(raw);
      const open = intervals.find(i => i.facility_id === facilityId && !i.ended_at);
      return open ? open.status : 'OPEN';
    } catch (e) { return 'OPEN'; }
  }

  function getFacilityOperatingMetrics(dateStr) {
    const today = dateStr || new Date().toISOString().slice(0, 10);
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.FACILITY_INTERVALS) || '[]';
      const intervals = JSON.parse(raw).filter(i => (i.started_at || '').slice(0, 10) === today);

      const PARK_OPEN_MINUTES = 510; // 09:30 ~ 18:00
      let weatherPauseMinutes = 0;
      let maintenancePauseMinutes = 0;
      let safetyPauseMinutes = 0;
      let openMinutes = 0;

      intervals.forEach(i => {
        const dur = i.duration_minutes || (i.started_at ? Math.max(1, Math.round((Date.now() - new Date(i.started_at).getTime()) / 60000)) : 0);
        if (i.status === 'OPEN') openMinutes += dur;
        else if (i.status === 'PAUSED_WEATHER') weatherPauseMinutes += dur;
        else if (i.status === 'PAUSED_MAINTENANCE') maintenancePauseMinutes += dur;
        else if (i.status === 'PAUSED_SAFETY') safetyPauseMinutes += dur;
      });

      const totalPauseMinutes = weatherPauseMinutes + maintenancePauseMinutes + safetyPauseMinutes;
      const uptimeRate = totalPauseMinutes === 0 ? 100.0 : Math.max(0, Number(((PARK_OPEN_MINUTES - totalPauseMinutes) / PARK_OPEN_MINUTES * 100).toFixed(1)));
      const estimatedLostRevenue = totalPauseMinutes * 3500;

      return {
        total_pause_minutes: totalPauseMinutes,
        weather_pause_minutes: weatherPauseMinutes,
        maintenance_pause_minutes: maintenancePauseMinutes,
        safety_pause_minutes: safetyPauseMinutes,
        uptime_rate: uptimeRate,
        estimated_lost_revenue: estimatedLostRevenue
      };
    } catch (e) {
      return { total_pause_minutes: 0, weather_pause_minutes: 0, maintenance_pause_minutes: 0, safety_pause_minutes: 0, uptime_rate: 100, estimated_lost_revenue: 0 };
    }
  }

  /* ---------- 4-4. P1-1: 마케팅 캠페인 단위 원장 (Marketing Campaigns & CAC) ---------- */
  const DEFAULT_CAMPAIGNS = [
    {
      campaign_id: 'CMP-MOM-01',
      campaign_name: '영주/안동 맘카페 입소문 체험단',
      channel: 'mom_cafe',
      started_at: '2026-08-01',
      ended_at: '2026-10-31',
      cost: 350000,
      target_region: '영주시, 안동시',
      target_segment: '5~9세 유아/초등 부모',
      coupon_code: 'MOMFREE',
      landing_source: 'cafe.naver.com/yeongjumom'
    },
    {
      campaign_id: 'CMP-BUS-01',
      campaign_name: '경북 북부 교육청 스쿨버스 임차료 지원',
      channel: 'school_board',
      started_at: '2026-09-01',
      ended_at: '2026-11-30',
      cost: 1200000,
      target_region: '봉화군, 영주시, 울진군, 안동시',
      target_segment: '초등학교 및 유치원·어린이집 단체',
      coupon_code: 'SCHBUS26',
      landing_source: 'gbe.kr/edu_notice'
    },
    {
      campaign_id: 'CMP-INSTA-01',
      campaign_name: '주말 숲속 짚라인 릴스 영상 광고',
      channel: 'meta_instagram',
      started_at: '2026-08-15',
      ended_at: '2026-09-30',
      cost: 500000,
      target_region: '대구광역시, 구미시, 안동시',
      target_segment: '20~40대 가족 나들이객',
      coupon_code: 'INSTA10',
      landing_source: 'instagram.com/reel/bongplay_zip'
    },
    {
      campaign_id: 'CMP-FEST-01',
      campaign_name: '봉화 은어·송이축제 행사장 연계 쿠폰',
      channel: 'local_festival',
      started_at: '2026-07-25',
      ended_at: '2026-10-15',
      cost: 200000,
      target_region: '봉화 체육공원 축제장 방문객',
      target_segment: '축제 방문 가족',
      coupon_code: 'FEST5000',
      landing_source: 'festival_paper_flyer'
    },
    {
      campaign_id: 'CMP-REVISIT-01',
      campaign_name: '재방문 고객 감사 20% 카톡 알림톡',
      channel: 'kakao_revisit',
      started_at: '2026-09-01',
      ended_at: '2026-12-31',
      cost: 60000,
      target_region: '기존 방문 고객 전체',
      target_segment: '최근 60일 내 방문 가구',
      coupon_code: 'RECOME20',
      landing_source: 'kakao_alimtalk'
    }
  ];

  function getMarketingCampaigns() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CAMPAIGNS);
      if (!raw) {
        localStorage.setItem(STORAGE_KEYS.CAMPAIGNS, JSON.stringify(DEFAULT_CAMPAIGNS));
        return DEFAULT_CAMPAIGNS;
      }
      return JSON.parse(raw);
    } catch (e) {
      return DEFAULT_CAMPAIGNS;
    }
  }

  function saveMarketingCampaigns(campaigns) {
    try {
      localStorage.setItem(STORAGE_KEYS.CAMPAIGNS, JSON.stringify(campaigns));
    } catch (e) {
      console.warn('saveMarketingCampaigns error:', e);
    }
  }

  function recordMarketingCampaign(camp) {
    const list = getMarketingCampaigns();
    const idx = list.findIndex(c => c.campaign_id === camp.campaign_id);
    if (idx >= 0) {
      list[idx] = Object.assign({}, list[idx], camp, { updated_at: new Date().toISOString() });
    } else {
      list.push(Object.assign({}, camp, { created_at: new Date().toISOString() }));
    }
    saveMarketingCampaigns(list);
    if (global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
      global.BongplaySync.upsert('marketing_campaigns', camp);
    }
    return camp;
  }

  function getCampaignAttribution(campaignId) {
    const campaigns = getMarketingCampaigns();
    const camp = campaigns.find(c => c.campaign_id === campaignId) || campaigns[0];
    if (!camp) return null;

    let consents = [];
    let orders = [];
    try {
      const rawC = localStorage.getItem(STORAGE_KEYS.CONSENTS) || localStorage.getItem(STORAGE_KEYS.LEGACY_CONSENTS);
      if (rawC) consents = JSON.parse(rawC);
      const rawO = localStorage.getItem(STORAGE_KEYS.ORDER_ITEMS);
      if (rawO) orders = JSON.parse(rawO);
    } catch (e) {}

    const matchedVisits = consents.filter(c => c.campaign_id === camp.campaign_id || (c.coupon_code && c.coupon_code === camp.coupon_code));
    const matchedVisitIds = new Set(matchedVisits.map(v => v.visit_id || v.id));
    const matchedOrders = orders.filter(o => matchedVisitIds.has(o.visit_id));
    const revenue = matchedOrders.reduce((sum, o) => sum + (o.paid_amount || 0), 0);
    const visitors = matchedVisits.length;
    const cac = visitors > 0 ? Math.round(camp.cost / visitors) : camp.cost;
    const avgBasket = visitors > 0 ? Math.round(revenue / visitors) : 0;

    return {
      campaign: camp,
      total_visitors: visitors,
      total_revenue: revenue,
      cac: cac,
      avg_basket: avgBasket,
      roi_pct: camp.cost > 0 ? Number(((revenue - camp.cost) / camp.cost * 100).toFixed(1)) : 0
    };
  }

  /* ---------- 4-5. P1-2: 단체예약 10단계 영업 퍼널 관리 (B2B Booking Sales Funnel) ---------- */
  const FUNNEL_STAGES = [
    { id: 'inquiry', label: '문의 접수', color: 'bg-slate-700 text-slate-200' },
    { id: 'consulted', label: '상담 완료', color: 'bg-blue-900/60 text-blue-300' },
    { id: 'quote_sent', label: '견적 발송', color: 'bg-indigo-900/60 text-indigo-300' },
    { id: 'tentative', label: '일정 가예약', color: 'bg-cyan-900/60 text-cyan-300' },
    { id: 'contract_confirmed', label: '계약 확정', color: 'bg-emerald-900/60 text-emerald-300' },
    { id: 'deposit_paid', label: '계약금 결제', color: 'bg-emerald-800 text-emerald-200' },
    { id: 'visit_completed', label: '방문 완료', color: 'bg-purple-900/60 text-purple-300' },
    { id: 'cancelled', label: '취소', color: 'bg-rose-900/60 text-rose-300' },
    { id: 'no_show', label: '노쇼', color: 'bg-rose-950 text-rose-400' },
    { id: 're_proposal', label: '재예약 제안', color: 'bg-amber-900/60 text-amber-300' }
  ];

  function updateBookingFunnel(bookingId, stageId, updates) {
    updates = updates || {};
    let bookings = [];
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.GROUP_BOOKINGS);
      if (raw) bookings = JSON.parse(raw);
    } catch (e) {}

    const nowIso = new Date().toISOString();
    const idx = bookings.findIndex(b => (b.booking_id === bookingId || b.id === bookingId));
    if (idx === -1) return null;

    const b = bookings[idx];
    b.funnel_stage = stageId;
    const stageObj = FUNNEL_STAGES.find(s => s.id === stageId);
    b.status = stageObj ? stageObj.label : stageId;

    if (stageId === 'quote_sent' && !b.quote_sent_at) b.quote_sent_at = nowIso;
    if (stageId === 'contract_confirmed' && !b.confirmed_at) b.confirmed_at = nowIso;
    if (stageId === 'cancelled' && !b.cancelled_at) b.cancelled_at = nowIso;

    Object.assign(b, updates);
    b.updated_at = nowIso;

    try {
      localStorage.setItem(STORAGE_KEYS.GROUP_BOOKINGS, JSON.stringify(bookings));
    } catch (e) {}

    if (global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
      global.BongplaySync.upsert('group_bookings', {
        id: b.id,
        booking_id: b.booking_id || b.id,
        funnel_stage: b.funnel_stage,
        status: b.status,
        quoted_amount: b.quoted_amount || 0,
        paid_amount: b.paid_amount || 0,
        sales_owner: b.sales_owner || siteStaffLabel('manager'),
        next_action_at: b.next_action_at || null,
        cancel_reason: b.cancel_reason || null,
        quote_sent_at: b.quote_sent_at || null,
        confirmed_at: b.confirmed_at || null,
        cancelled_at: b.cancelled_at || null
      });
    }

    return b;
  }

  /* ---------- 4-6. P1-3: 가족 단위 재방문 CRM 프로필 (Household CRM) ---------- */
  function getHouseholdCrmProfile(householdId) {
    if (!householdId) return null;
    let consents = [];
    let orders = [];
    try {
      const rawC = localStorage.getItem(STORAGE_KEYS.CONSENTS) || localStorage.getItem(STORAGE_KEYS.LEGACY_CONSENTS);
      if (rawC) consents = JSON.parse(rawC);
      const rawO = localStorage.getItem(STORAGE_KEYS.ORDER_ITEMS);
      if (rawO) orders = JSON.parse(rawO);
    } catch (e) {}

    const myVisits = consents.filter(c => c.household_id === householdId);
    if (!myVisits.length) return null;

    myVisits.sort((a, b) => new Date(a.created_at || a.createdDate || 0) - new Date(b.created_at || b.createdDate || 0));
    const firstVisit = myVisits[0];
    const lastVisit = myVisits[myVisits.length - 1];
    const visitIds = new Set(myVisits.map(v => v.visit_id || v.id));
    const myOrders = orders.filter(o => visitIds.has(o.visit_id));
    const totalSpend = myOrders.reduce((sum, o) => sum + (o.paid_amount || 0), 0);

    const totalParty = myVisits.reduce((sum, v) => sum + getPartyComposition(v).total, 0);
    const avgParty = Number((totalParty / myVisits.length).toFixed(1));

    const totalStay = myVisits.reduce((sum, v) => sum + (v.stay_duration_minutes || 115), 0);
    const avgStay = Math.round(totalStay / myVisits.length);

    return {
      household_id: householdId,
      total_visits: myVisits.length,
      first_visited_at: firstVisit.created_at || firstVisit.createdDate || null,
      last_visited_at: lastVisit.created_at || lastVisit.createdDate || null,
      avg_family_size: avgParty,
      cumulative_spend: totalSpend,
      avg_stay_minutes: avgStay,
      consent_marketing: lastVisit.consent_marketing === true,
      visits: myVisits
    };
  }

  /* ---------- 4-7. P1-4: 10초 퇴장 설문 원장 (Customer Experience Surveys & NPS) ---------- */
  // 손님 폰(consent.html)·퇴장 태블릿(gate.html)·데모 시드가 모두 이 함수로 기록한다.
  // 응답하지 않은 항목은 null 로 둔다 (예전엔 추천 9점·대기 4점 등을 임의로 채워 NPS 가 부풀려졌음).
  function recordCustomerSurvey(params, options = {}) {
    const toScore = (v) => {
      const n = parseInt(v, 10);
      return Number.isFinite(n) ? n : null;
    };
    const nowIso = new Date().toISOString();
    const satisfaction = toScore(params.satisfaction_score != null ? params.satisfaction_score : params.satisfaction_rating);
    const recommendation = toScore(params.recommendation_score != null ? params.recommendation_score : params.nps_score);
    const notes = params.notes || params.comment || '';
    const survey = {
      id: 'SRV_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      site_id: 'bongplay_bonghwa',
      visit_id: params.visit_id || null,
      household_id: params.household_id || null,
      consent_id: params.consent_id || null,
      pass_code: params.pass_code || null,
      survey_channel: params.survey_channel || params.channel || null,   // exit_tablet / mobile
      submitted_at: nowIso,
      created_at: nowIso,
      satisfaction_score: satisfaction,
      recommendation_score: recommendation,
      wait_satisfaction: toScore(params.wait_satisfaction),
      favorite_facility: params.favorite_facility || params.preferred_facility || null,
      improvement_reason: params.improvement_reason || null,
      revisit_intent: params.revisit_intent || null,
      staff_friendly_score: toScore(params.staff_friendly_score),
      notes: notes,
      // 기본 스키마 컬럼(score/comment)에도 같은 값을 남겨 SQL 조회를 단순하게 한다
      score: satisfaction,
      comment: notes
    };

    let list = [];
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SURVEYS);
      if (raw) list = JSON.parse(raw);
    } catch (e) {}

    list.unshift(survey);
    if (list.length > 500) list = list.slice(0, 500);

    try {
      localStorage.setItem(STORAGE_KEYS.SURVEYS, JSON.stringify(list));
    } catch (e) {
      console.warn('recordCustomerSurvey error:', e);
    }

    if (!options.deferSync && global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
      global.BongplaySync.upsert('customer_experience_surveys', survey);
    }

    return survey;
  }

  function getCustomerSurveys() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SURVEYS);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function getNpsSummary() {
    const surveys = getCustomerSurveys();
    if (!surveys.length) {
      return { total: 0, nps: 0, avg_satisfaction: 0, avg_wait: 0, promoters_pct: 0, detractors_pct: 0 };
    }

    let promoters = 0;
    let passives = 0;
    let detractors = 0;
    let sumSat = 0, cntSat = 0;
    let sumWait = 0, cntWait = 0;

    surveys.forEach(s => {
      const sat = s.satisfaction_score != null ? s.satisfaction_score : s.score;
      // 추천 점수(0~10)가 없으면 5점 만족도로 환산: 5점=추천, 4점=중립, 3점 이하=비추천
      if (s.recommendation_score != null) {
        if (s.recommendation_score >= 9) promoters++;
        else if (s.recommendation_score >= 7) passives++;
        else detractors++;
      } else if (sat != null) {
        if (sat >= 5) promoters++;
        else if (sat === 4) passives++;
        else detractors++;
      }
      if (sat != null) { sumSat += sat; cntSat++; }
      if (s.wait_satisfaction != null) { sumWait += s.wait_satisfaction; cntWait++; }
    });

    const total = surveys.length;
    const rated = promoters + passives + detractors;
    const pPct = rated ? (promoters / rated) * 100 : 0;
    const dPct = rated ? (detractors / rated) * 100 : 0;
    const nps = Math.round(pPct - dPct);
    const avgWait = cntWait ? Number((sumWait / cntWait).toFixed(1)) : 0;

    return {
      total: total,
      nps: nps,
      promoters_pct: Number(pPct.toFixed(1)),
      detractors_pct: Number(dPct.toFixed(1)),
      avg_satisfaction: cntSat ? Number((sumSat / cntSat).toFixed(1)) : 0,
      avg_wait: avgWait,
      avg_wait_satisfaction: avgWait
    };
  }

  /* ---------- 4-8. P1-5: 직원 근무 교대 및 실시간 구역 재배치 (Staff Shifts & Assignment Events) ---------- */

  // 근무 교대 기본표: 기준정보 인력 명단으로 당일 근무표를 만든다.
  // (예전에는 특정 날짜·이름이 박힌 예시 3건이 항상 생성되었음)
  function buildDefaultShifts() {
    const list = (global.BongplaySite && global.BongplaySite.staff) ? global.BongplaySite.staff() : [];
    if (!list.length) return [];
    const hours = (global.BongplaySite ? global.BongplaySite.get('hours') : {}) || {};
    const ymd = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return list.map(function (s, i) {
      return {
        shift_id: 'SHF-' + ymd + '-' + String(i + 1).padStart(2, '0'),
        staff_id: s.id,
        staff_name: s.name,
        role: s.role || '',
        assigned_zone: 'all_facilities',
        scheduled_start: hours.open || '10:00',
        scheduled_end: hours.close || '18:00',
        actual_check_in: null,
        actual_check_out: null,
        break_minutes: 60,
        status: 'scheduled'
      };
    });
  }

  function getStaffShifts() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.STAFF_SHIFTS);
      if (!raw) {
        const built = buildDefaultShifts();
        localStorage.setItem(STORAGE_KEYS.STAFF_SHIFTS, JSON.stringify(built));
        return built;
      }
      return JSON.parse(raw);
    } catch (e) {
      return buildDefaultShifts();
    }
  }

  function saveStaffShifts(shifts) {
    try {
      localStorage.setItem(STORAGE_KEYS.STAFF_SHIFTS, JSON.stringify(shifts));
    } catch (e) {}
  }

  function recordStaffAssignmentEvent(params) {
    const event = {
      id: 'ASG_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      staff_id: params.staff_id,
      from_zone: params.from_zone || 'indoor_office',
      to_zone: params.to_zone,
      started_at: params.started_at || new Date().toISOString(),
      ended_at: params.ended_at || null,
      reason: params.reason || '대기열 혼잡 해소 및 안전 보강',
      dispatched_by: params.dispatched_by || siteStaffLabel('manager')
    };

    // Update active shift zone
    const shifts = getStaffShifts();
    const sh = shifts.find(s => s.staff_id === params.staff_id);
    if (sh) {
      sh.assigned_zone = params.to_zone;
      saveStaffShifts(shifts);
    }

    let list = [];
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.STAFF_ASSIGNMENTS);
      if (raw) list = JSON.parse(raw);
    } catch (e) {}
    list.unshift(event);
    if (list.length > 200) list = list.slice(0, 200);

    try {
      localStorage.setItem(STORAGE_KEYS.STAFF_ASSIGNMENTS, JSON.stringify(list));
    } catch (e) {}

    if (global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
      global.BongplaySync.upsert('staff_assignment_events', event);
    }

    return event;
  }

  function getStaffAssignmentEvents() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.STAFF_ASSIGNMENTS);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  /* ---------- 4-9. P1-6: 직원 업무 완료 소요시간 측정 원장 (Staff Task Duration Logs) ---------- */
  function recordStaffTaskLog(params) {
    const started = params.started_at || new Date(Date.now() - 15 * 60000).toISOString();
    const completed = params.completed_at || new Date().toISOString();
    let duration = params.duration_minutes;
    if (duration == null) {
      duration = Math.max(1, Math.round((new Date(completed).getTime() - new Date(started).getTime()) / 60000));
    }

    const taskLog = {
      id: 'TSK_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      task_type: params.task_type || 'safety_sanitization',
      facility_id: params.facility_id || 'outdoor_coaster',
      staff_id: params.staff_id || 'stf_park',
      started_at: started,
      completed_at: completed,
      duration_minutes: duration,
      result: params.result || 'pass',
      rework_required: params.rework_required === true,
      notes: params.notes || ''
    };

    let list = [];
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.STAFF_TASKS);
      if (raw) list = JSON.parse(raw);
    } catch (e) {}
    list.unshift(taskLog);
    if (list.length > 200) list = list.slice(0, 200);

    try {
      localStorage.setItem(STORAGE_KEYS.STAFF_TASKS, JSON.stringify(list));
    } catch (e) {}

    if (global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
      global.BongplaySync.upsert('staff_task_logs', taskLog);
    }

    return taskLog;
  }

  function getStaffTaskLogs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.STAFF_TASKS);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  /* ---------- 4-6. 기상·환경 세밀 텔레메트리 파이프라인 (Section 6) ---------- */
  function recordWeatherTelemetry(data) {
    const d = data || {};
    const record = {
      id: 'wtr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      observed_at: d.observed_at || new Date().toISOString(),
      temperature: Number(d.temperature !== undefined ? d.temperature : 21.5),
      humidity: Math.round(Number(d.humidity !== undefined ? d.humidity : 55)),
      rainfall: Number(d.rainfall !== undefined ? d.rainfall : 0.0),
      // 풍속은 안전 인터록 입력값이므로 누락 시 기본값을 지어내지 않고 null(미확인 → 잠금)
      wind_speed: (d.wind_speed != null && d.wind_speed !== '' && isFinite(Number(d.wind_speed))) ? Number(d.wind_speed) : null,
      wind_gust: (d.wind_gust != null && d.wind_gust !== '' && isFinite(Number(d.wind_gust))) ? Number(d.wind_gust) : null,
      source: d.source || 'manual_anemometer',
      wind_direction: d.wind_direction || 'NW',
      visibility: Number(d.visibility !== undefined ? d.visibility : 15000),
      snow_depth: Number(d.snow_depth !== undefined ? d.snow_depth : 0.0),
      weather_warning: d.weather_warning || 'none',
      indoor_temperature: Number(d.indoor_temperature !== undefined ? d.indoor_temperature : 22.8),
      indoor_humidity: Math.round(Number(d.indoor_humidity !== undefined ? d.indoor_humidity : 48)),
      created_at: new Date().toISOString()
    };

    try {
      const raw = localStorage.getItem(STORAGE_KEYS.WEATHER_TELEMETRY) || '[]';
      const list = JSON.parse(raw);
      list.unshift(record);
      if (list.length > 288) list.length = 288;
      localStorage.setItem(STORAGE_KEYS.WEATHER_TELEMETRY, JSON.stringify(list));
    } catch (e) {
      console.warn('Weather telemetry save error:', e);
    }

    if (global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
      global.BongplaySync.upsert('weather_environment_telemetry', record);
    }

    return record;
  }

  function getWeatherTelemetry(limit) {
    const lim = limit || 24;
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.WEATHER_TELEMETRY);
      if (raw) {
        const list = JSON.parse(raw);
        if (Array.isArray(list) && list.length > 0) return list.slice(0, lim);
      }
    } catch (e) {}

    // 실측 데이터가 아직 로컬에 없을 때 빈 배열 반환 (가짜 난수 생성 금지)
    return [];
  }

  // 기상 데이터 유효시간: Open-Meteo 현재값은 15분 간격 갱신 → 30분이 지나면 신뢰하지 않음
  // (수동 입력값도 동일 적용: API 장애 시 현장 풍속계 값을 30분마다 다시 입력해야 발권 유지)
  const WEATHER_MAX_AGE_MS = 30 * 60 * 1000;
  const WEATHER_POLL_MS = 10 * 60 * 1000;

  // 봉화 현장 Open-Meteo 기상 연동 (위도 36.893, 경도 128.732)
  //   · current_weather(구형 응답)에는 순간풍속(gust)이 없어 추정값을 쓰게 되므로,
  //     current=wind_gusts_10m 으로 순간최대풍속을 직접 받습니다.
  //   · 격자 기상모델 값입니다. 현장 풍속계 실측을 대체하지 않으며, 값이 없으면
  //     추정하지 않고 null 로 두어 인터록이 "미확인 = 잠금"으로 판단하게 합니다.
  async function fetchLiveWeather() {
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=36.893&longitude=128.732' +
      '&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m' +
      '&wind_speed_unit=ms&timezone=Asia%2FSeoul';
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error('http_' + res.status);
      const data = await res.json();
      const cur = data.current || {};
      const num = (v) => (typeof v === 'number' && isFinite(v)) ? Math.round(v * 10) / 10 : null;

      const windSpeed = num(cur.wind_speed_10m);
      const gust = num(cur.wind_gusts_10m);
      const code = Number(cur.weather_code || 0);
      const isRain = (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;
      const hasWind = windSpeed !== null && gust !== null;

      const rec = {
        id: 'wtr_live_' + Date.now(),
        observed_at: new Date().toISOString(),
        model_time: cur.time || null,
        temperature: num(cur.temperature_2m),
        humidity: num(cur.relative_humidity_2m),
        rainfall: num(cur.precipitation),
        wind_speed: windSpeed,
        wind_gust: gust,
        wind_direction: cur.wind_direction_10m !== undefined ? cur.wind_direction_10m : null,
        weather_warning: !hasWind ? 'UNKNOWN_WEATHER'
          : ((gust >= 12.0 || windSpeed >= 12.0) ? 'strong_wind_watch' : (isRain ? 'rain_watch' : 'none')),
        source: 'open_meteo_bonghwa',
        status: hasWind ? 'LIVE' : 'UNKNOWN'
      };

      const existing = getWeatherTelemetry(29);
      existing.unshift(rec);
      localStorage.setItem(STORAGE_KEYS.WEATHER_TELEMETRY, JSON.stringify(existing));
      return rec;
    } catch (e) {
      console.warn('[BongplayID] Live weather fetch failed:', e);
      return null;
    }
  }

  // 페이지가 열려 있는 동안 10분마다 기상 갱신. onUpdate(rec) 로 화면 재렌더링.
  let weatherPollTimer = null;
  function startLiveWeatherPolling(onUpdate) {
    const tick = async () => {
      const rec = await fetchLiveWeather();
      if (typeof onUpdate === 'function') {
        try { onUpdate(rec); } catch (e) { console.warn('[BongplayID] weather onUpdate error:', e); }
      }
    };
    if (weatherPollTimer) clearInterval(weatherPollTimer);
    tick();
    weatherPollTimer = setInterval(tick, WEATHER_POLL_MS);
    return function stop() { clearInterval(weatherPollTimer); weatherPollTimer = null; };
  }

  function getLatestWeather() {
    // 과거 버전이 localStorage 에 남긴 가짜 시드값(wtr_seed_*)은 무시
    const list = getWeatherTelemetry(30).filter(w => !String(w.id || '').startsWith('wtr_seed_'));
    if (list.length > 0) {
      const latest = list[0];
      const diffMs = Date.now() - new Date(latest.observed_at || 0).getTime();
      if (diffMs >= 0 && diffMs < WEATHER_MAX_AGE_MS) {
        return latest;
      }
    }

    // 실측 데이터가 없거나 유효시간 초과 시 안전을 위해 'UNKNOWN' 상태 반환 (임의의 안전값 조작 금지)
    return {
      observed_at: new Date().toISOString(),
      temperature: null,
      wind_speed: null,
      wind_gust: null,
      rainfall: null,
      weather_warning: 'UNKNOWN_WEATHER',
      status: 'UNKNOWN'
    };
  }

  function evaluateCoasterWeatherIntervention(weather) {
    const w = weather || getLatestWeather();
    
    // 기상 정보 미확인(UNKNOWN) 상태: 안전 최우선 원칙에 따라 짚코스터 발권 잠금 및 수동 점검 요구
    // (== null 은 null 과 undefined 를 모두 잡습니다. 숫자가 아니면 "미확인"으로 간주)
    const isNum = (v) => v != null && v !== '' && isFinite(Number(v));
    if (w.status === 'UNKNOWN' || !isNum(w.wind_speed) || !isNum(w.wind_gust) || w.weather_warning === 'UNKNOWN_WEATHER') {
      return {
        canOperate: false,
        alertLevel: 'warning',
        reason: '기상 관측 데이터 미수신 (현장 풍속 수동 확인 필요)',
        suggestedAction: '현장 풍속계로 직접 계측 후 관제 화면에 수동 입력할 때까지 짚코스터 발권을 대기합니다.',
        actionStatus: 'PAUSED_MANUAL_CHECK'
      };
    }

    const gust = Number(w.wind_gust);
    const wind = Number(w.wind_speed);
    const rain = Number(w.rainfall || 0);
    const warning = String(w.weather_warning || 'none');

    if (gust >= 12.0 || wind >= 12.0) {
      return {
        canOperate: false,
        alertLevel: 'critical',
        reason: `순간최대풍속 ${gust} m/s · 평균풍속 ${wind} m/s (안전 임계치 12.0 m/s 이상)`,
        suggestedAction: '짚코스터 운행 즉시 일시중단(weather_pause) 및 대기열 안내',
        actionStatus: 'PAUSED_WEATHER'
      };
    }
    if (rain >= 5.0 || warning.indexOf('rain') !== -1) {
      return {
        canOperate: false,
        alertLevel: 'critical',
        reason: `강수량 ${rain} mm/hr (우천 안전 기준 5.0 mm 초과)`,
        suggestedAction: '야외 시설 전체 중단 및 실내 놀이동 전환 유도',
        actionStatus: 'PAUSED_WEATHER'
      };
    }
    if (gust >= 8.5) {
      return {
        canOperate: true,
        alertLevel: 'warning',
        reason: `돌풍 주의 (순간최대풍속 ${gust} m/s, 주의 구간 8.5~11.9 m/s)`,
        suggestedAction: '배차 간격 1.5배 연장 및 안전요원 추가 감시 배치',
        actionStatus: 'OPEN'
      };
    }
    return {
      canOperate: true,
      alertLevel: 'normal',
      reason: `기상 양호 (풍속 ${w.wind_speed} m/s, 돌풍 ${gust} m/s)`,
      suggestedAction: '정상 운행 유지',
      actionStatus: 'OPEN'
    };
  }

  // POS·발권 화면이 공통으로 쓰는 짚코스터 판매 잠금 판정 (단일 기준)
  //   locked=true 인 경우: 강풍·우천·데이터 미확인(30분 경과/미수신) 모두 포함 → 실패 시 잠금(fail-closed)
  function getCoasterWeatherLock() {
    // 2026-11-27 대표 요청: 교육 사유 임시 잠금 해제. 기존 기상 판정 유지.
    const weather = getLatestWeather();
    const evaluation = evaluateCoasterWeatherIntervention(weather);
    return { locked: !evaluation.canOperate, reason: evaluation.reason, weather: weather, evaluation: evaluation };
  }

  /* ---------- 4-2-2. 매표 요금 산출 엔진 (BP-008) ----------
     한 곳에서만 금액을 계산합니다: 매표 데스크 결제 모달 · 운영 POS · 마감 집계 공통.
     · 할인은 입장권 계열(discountable:true)에만, 중복 없이 가장 유리한 1건만 적용
     · 계산 결과는 그대로 order_items(결제 원장)에 저장되는 형태로 반환
  */
  // 매표 데스크 주문(desk_ticketing) 허용 품목 판정 (2026-11-03 대표 결정 · 계약 ab59b9f2)
  // - ticket: 이용권 5종 (발권·입장·체류 인원 생성)
  // - addon: 기존 체험 추가권 4종 (인원 미포함)
  // - socks: 트램펄린 논슬립 양말 1종 (켤레당 3,000원, 기본 0켤레, 할인 없음, 인원 미포함, 영수증 별도 표시)
  const DESK_ALLOWED_TICKET_IDS = ['tkt_basic', 'tkt_allday', 'tkt_guardian', 'tkt_infant_free', 'tkt_teacher_free'];
  const DESK_ALLOWED_ADDON_IDS = ['ride_coaster_single', 'addon_coaster_extra', 'addon_net_challenge', 'addon_sled_slope'];
  const DESK_ALLOWED_SOCKS_ID = 'md_safety_socks';
  const SOCKS_UNIT_PRICE = 3000;

  function visitDeskItemKind(productId, category) {
    const pid = String(productId || '').trim();
    const cat = String(category || (PRODUCTS[pid] && PRODUCTS[pid].category) || '').trim();
    if (cat === 'ticket' && DESK_ALLOWED_TICKET_IDS.indexOf(pid) !== -1) return 'ticket';
    if (cat === 'addon_attraction' && DESK_ALLOWED_ADDON_IDS.indexOf(pid) !== -1) return 'addon';
    if (cat === 'merchandise' && pid === DESK_ALLOWED_SOCKS_ID) return 'socks';
    return null;
  }

  function getDeskTicketingAddonProducts() {
    const allowedIds = DESK_ALLOWED_ADDON_IDS.concat([DESK_ALLOWED_SOCKS_ID]);
    return allowedIds
      .map(function (id) { return PRODUCTS[id] || PRODUCT_CATALOG.find(function (p) { return p.id === id; }); })
      .filter(Boolean)
      .sort(function (a, b) { return (a.sort || 999) - (b.sort || 999); });
  }

  function getProductsList(opts) {
    opts = opts || {};
    let list = PRODUCT_CATALOG.slice();
    if (opts.deskTicketingOnly) {
      list = list.filter(function (p) { return visitDeskItemKind(p.id, p.category) !== null; });
    }
    if (opts.category && opts.category !== 'all') {
      list = list.filter(function (p) { return p.category === opts.category; });
    }
    if (opts.excludeFree) {
      list = list.filter(function (p) { return Number(p.list_price) > 0; });
    }
    return list.sort(function (a, b) { return (a.sort || 999) - (b.sort || 999); });
  }

  function getPosCategories() {
    return POS_CATEGORIES.slice();
  }

  // 아동 나이(개월) 추정: birth('2023-05-01' 또는 '2023') 또는 age(년) 입력 모두 허용
  function monthsOldFromChild(child) {
    if (!child || typeof child === 'string') return null;
    if (child.birth) {
      // 서약 화면은 생년월일을 8자리(20180501)로 받는다. new Date('20180501') 은 Invalid Date 라
      // 영유아(36개월 미만) 무료가 자동 적용되지 않던 문제를 막기 위해 형식을 맞춘다 (CLAUDE-014).
      // 서버는 생년을 4자리로 가려 보내므로(mask_children) 4자리는 그해 1월 1일로 본다.
      const raw = String(child.birth).trim();
      const digits = raw.replace(/[^0-9]/g, '');
      const iso = digits.length === 8 ? digits.slice(0, 4) + '-' + digits.slice(4, 6) + '-' + digits.slice(6, 8)
        : (digits.length === 4 ? digits + '-01-01' : raw);
      const b = new Date(iso);
      if (!isNaN(b.getTime())) {
        const now = new Date();
        return (now.getFullYear() - b.getFullYear()) * 12 + (now.getMonth() - b.getMonth());
      }
    }
    if (child.age !== undefined && child.age !== null && child.age !== '') {
      const a = Number(child.age);
      if (isFinite(a)) return Math.round(a * 12);
    }
    return null;
  }

  function isInfant(child) {
    const m = monthsOldFromChild(child);
    return m !== null && m < 36;   // 36개월 미만 무료
  }

  function isResidentDiscount(residence) {
    const r = String(residence || '');
    return r.indexOf('군민') !== -1 || r.indexOf('관내') !== -1;
  }

  // cart: [{ product_id, quantity }], ctx: { residence, groupSize, forceRuleId }
  function isSoftOpenActive(at) {
    const event=global.BongplaySite && global.BongplaySite.get('soft_open');
    if(!event || event.enabled!==true)return false;
    const date=new Date(at || Date.now());if(!Number.isFinite(date.getTime()))return false;
    const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul'}).format(date);
    return day>=event.starts_on && (!event.ends_on || day<=event.ends_on);
  }

  function computeCartPricing(cart, ctx) {
    ctx = ctx || {};
    const lines = (cart || [])
      .map(function (c) {
        const prod = PRODUCTS[c.product_id];
        const qty = Math.max(0, Number(c.quantity) || 0);
        if (!prod || qty === 0) return null;
        return { prod: prod, quantity: qty };
      })
      .filter(Boolean);

    // 인원수 = 입장권 계열 수량 합계 (무료 대상 포함)
    const headcount = lines.reduce(function (sum, l) {
      return sum + (l.prod.category === 'ticket' ? l.quantity * (l.prod.headcount || 1) : 0);
    }, 0);

    // 적용 가능한 할인 판정
    const candidates = [];
    if ((Number(ctx.groupSize) || headcount) >= GROUP_MIN_HEADCOUNT) {
      candidates.push(DISCOUNT_RULES.find(function (r) { return r.id === 'group20'; }));
    }
    if (isResidentDiscount(ctx.residence)) {
      candidates.push(DISCOUNT_RULES.find(function (r) { return r.id === 'resident'; }));
    }
    let rule = null;
    if (ctx.forceRuleId === 'none') {
      rule = null;
    } else if (ctx.forceRuleId) {
      rule = DISCOUNT_RULES.find(function (r) { return r.id === ctx.forceRuleId; }) || null;
    } else {
      // 중복 적용 금지: 가장 할인율이 큰 1건만
      rule = candidates.sort(function (a, b) { return b.rate - a.rate; })[0] || null;
    }

    // 매점 방문고객 할인: 방문 가족을 연동(ctx.memberLinked)한 경우 식음료·굿즈 품목에만 적용.
    // 입장권 할인(군민·단체)과는 적용 품목이 달라 한 품목에 두 할인이 겹치지 않는다.
    const store = getStoreMemberDiscount();
    const storeActive = !!ctx.memberLinked && store.rate > 0;

    const items = lines.map(function (l) {
      const listTotal = l.prod.list_price * l.quantity;
      const applies = !!rule && l.prod.discountable === true && listTotal > 0;
      const storeApplies = !applies && storeActive && listTotal > 0 && l.prod.id !== DESK_ALLOWED_SOCKS_ID && store.categories.indexOf(l.prod.category) !== -1;
      const discount = applies ? Math.round(listTotal * rule.rate)
        : storeApplies ? Math.round(listTotal * store.rate) : 0;
      return {
        product_id: l.prod.id,
        product_name: l.prod.name,
        product_category: l.prod.category,
        quantity: l.quantity,
        list_price: l.prod.list_price,
        discount_amount: discount,
        paid_amount: listTotal - discount,
        discount_rule: applies ? rule.id : (storeApplies ? store.id : null)
      };
    });

    // 행사 설정과 직원 선택을 함께 확인. 기존 할인 원장 식별자는 유지한다.
    const softOpen = ctx.softOpen === true && isSoftOpenActive(ctx.at);
    const guardian = items.find(i => i.product_id === 'tkt_guardian');
    if (softOpen && guardian && guardian.quantity >= 1) {
      const one = Math.round(guardian.paid_amount / guardian.quantity);
      guardian.discount_amount += one;
      guardian.paid_amount -= one;
      guardian.discount_rule = 'softopen_20261127_guardian1_free_240m';
    }
    const subtotal = items.reduce(function (s, i) { return s + i.list_price * i.quantity; }, 0);
    const discountTotal = items.reduce(function (s, i) { return s + i.discount_amount; }, 0);
    const storeDiscount = items.reduce(function (s, i) { return s + (i.discount_rule === store.id ? i.discount_amount : 0); }, 0);
    const labels = [];
    if (rule && items.some(function (i) { return i.discount_rule === rule.id; })) labels.push(rule.label);
    if (softOpen && guardian) labels.push('가오픈 · 보호자 1명 무료 / 4시간');
    if (storeDiscount > 0) labels.push(store.label + ' ' + Math.round(store.rate * 100) + '%');

    return {
      items: items,
      summary: {
        headcount: headcount,
        subtotal: subtotal,
        discount: discountTotal,
        total: subtotal - discountTotal,
        rule_id: rule ? rule.id : null,
        rule_label: labels.length ? labels.join(' + ') : '할인 없음',
        store_discount: storeDiscount,
        available_rules: candidates.filter(Boolean).map(function (r) { return r.id; })
      }
    };
  }

  // 매점 방문고객 할인 설정 (기준정보 bongplay-site.js 의 store 항목)
  function getStoreMemberDiscount() {
    const site = global.BongplaySite;
    const rate = Number(site && site.get('store.member_discount_rate'));
    const cats = site && site.get('store.member_discount_categories');
    return {
      id: 'store_member',
      rate: Number.isFinite(rate) && rate > 0 && rate < 1 ? rate : 0,
      label: (site && site.get('store.member_discount_label')) || '방문고객 매점 할인',
      categories: Array.isArray(cats) && cats.length ? cats : ['fnb', 'merchandise']
    };
  }

  // 아동 기본 권종: 12시 이전 입장은 조조권(18,000) 자동 추천, 이후는 종합권(24,000)
  // 기상 잠금(강풍·센서 미수신 등) 시 짚코스터 포함 권종은 발권 불가하므로 기본이용권(실내+네트)을 안전 기본값으로 추천
  const CHILD_TICKET_IDS = ['tkt_allday', 'tkt_basic'];
  function defaultChildTicketId(at) {
    try {
      if (typeof getCoasterWeatherLock === 'function' && getCoasterWeatherLock().locked) {
        return 'tkt_basic';
      }
    } catch (_) {}
    const d = at ? new Date(at) : new Date();
    return 'tkt_allday';
  }

  // 서약서 1건 → 기본 권종 자동 추천 (36개월 미만 무료, 보호자 1명)
  function recommendCartForConsent(consent, opts) {
    opts = opts || {};
    const children = (consent && Array.isArray(consent.children)) ? consent.children : [];
    let paidChildren = 0;
    let infants = 0;
    children.forEach(function (ch) { if (isInfant(ch)) infants++; else paidChildren++; });

    const childProductId = opts.childProductId || defaultChildTicketId(opts.at);
    const cart = [];
    if (paidChildren > 0) cart.push({ product_id: childProductId, quantity: paidChildren });
    if (infants > 0) cart.push({ product_id: 'tkt_infant_free', quantity: infants });
    // 보호자 표 = 서약에서 고객이 고른 어른 수 (CLAUDE-014). 예전 서약은 어른 수가 없어 1.
    cart.push({ product_id: 'tkt_guardian', quantity: Number(opts.guardianCount) || getPartyComposition(consent).adults });

    return {
      cart: cart,
      residence: (consent && (consent.residence || consent.residence_region)) || '',
      paidChildren: paidChildren,
      infants: infants,
      childProductId: childProductId,
      isMorningPreset: false
    };
  }

  /* ---------- 4-6-1. 방문 인원 구성 SSOT (CLAUDE-014) ----------
     화면마다 '아이 수 + 1' 을 직접 계산하지 않는다. 데스크·게이트·비상·현황 화면은 모두 이 함수를 쓴다.
     · 발권 전 : 서약의 adult_count(고객이 고른 어른 수) + children(36개월 미만은 영유아)
     · 발권 후 : 발권 확정·부분취소 때 서약에 되써넣은 실제 발권 인원(adult_count · child_count · party_size)
                 — 유효 발권 수(ticket_ids)·party_size·어른+아이가 모두 맞을 때만 확정값으로 인정
     · 이전 버전 서약은 인원 열을 보내지 않아 DB 기본값(1/0/1)이 들어 있다 → 어른 1 + 아이 목록으로 추정(source: 'legacy')
  */
  function getPartyComposition(rec) {
    rec = rec || {};
    const kidsList = Array.isArray(rec.children) ? rec.children : [];
    let infantsDeclared = 0;
    kidsList.forEach(function (ch) { if (ch && typeof ch === 'object' && isInfant(ch)) infantsDeclared++; });
    const toInt = function (v) {
      if (v === null || v === undefined || v === '') return null;
      const n = Math.round(Number(v));
      return isFinite(n) && n >= 0 ? n : null;
    };
    const pa = toInt(rec.party_size);
    const ad = toInt(rec.adult_count != null ? rec.adult_count : rec.adultCount);
    const kc = toInt(rec.child_count);
    const issued = !!(rec.is_issued || rec.isIssued) && rec.status !== 'cancelled';
    const ticketCount = Array.isArray(rec.ticket_ids) ? rec.ticket_ids.length : 0;
    if (issued && ticketCount > 0 && pa === ticketCount && ad !== null && ad >= 1 && kc !== null && ad + kc === pa) {
      const inf = Math.min(infantsDeclared, kc);
      return { adults: ad, kids: kc, children: kc - inf, infants: inf, total: pa, source: 'issued' };
    }
    const adults = ad !== null && ad >= 1 ? ad : 1;
    const declared = ad !== null && ad >= 1 && pa !== null && pa === adults + kidsList.length;
    return { adults: adults, kids: kidsList.length, children: kidsList.length - infantsDeclared, infants: infantsDeclared,
      total: adults + kidsList.length, source: declared ? 'declared' : 'legacy' };
  }

  /* ---------- 4-6-2. 서약 팀별 체류·반납 인원 및 일일 출입 집계 SSOT (BEN-ENTRY-01) ----------
     발권 성공과 동시에 입장으로 표시되며(entry_at 기록), 팔찌 반납 시 일부 반납 또는 전체 퇴장을 추적한다.
     · 발권 전(미확정·실패 포함) : issuedVis 0, insideVis 0, returnedVis 0
     · 발권 성공(예: 보호자1+아이2) : issuedVis 3, enteredVis 3, insideVis 3, returnedVis 0
     · 1명 일부 반납 후            : issuedVis 3, enteredVis 3, insideVis 2, returnedVis 1
     · 전원 반납(퇴장 완료) 후      : issuedVis 3, enteredVis 3, insideVis 0, returnedVis 3
     · 매점 단독 결제              : safety_consents/입장권 변동 없으므로 누적·체류 인원 변동 0
  */
  // RPC 조회 응답에는 consent_id가 없을 수 있다. 전화번호가 아닌 실제 연결키만 사용한다.
  function findContractEntryForConsent(c, entries) {
    if(!c) return null;
    var qt=findQueueTicketForConsent(c);
    var tids=Array.isArray(c.ticket_ids)?c.ticket_ids:[];
    var links=readJsonList(STORAGE_KEYS.VISIT_ENTRY_TICKETS);
    return (entries||[]).find(function(e){
      if(!e||e.status==='cancelled')return false;
      return (c.id&&e.consent_id===c.id)||(c.entry_id&&e.entry_id===c.entry_id)||
        (e.queue_id&&((c.queue_id&&e.queue_id===c.queue_id)||(qt&&e.queue_id===qt.id)))||
        (tids.length>0&&links.some(function(t){return t.entry_id===e.entry_id&&tids.indexOf(t.ticket_id)>=0;}));
    })||null;
  }

  function getConsentInsideState(c, allTickets) {
    c = c || {};
    var comp = getPartyComposition(c);
    var total = comp.total;

    // 0) 계약 원장(visit_entries)이 존재하면 계약 원장을 최우선 SSOT로 반영 (BEN-ENTRY-01 다중 단말 동기화 포함)
    try {
      var vEntries = loadStore(STORAGE_KEYS.VISIT_ENTRIES, []);
      var ve = findContractEntryForConsent(c, vEntries);
      if (ve) {
        var vTotal = Number(ve.ticket_count) || total;
        var vInside = Math.max(0, Number(ve.inside_count) || 0);
        var vRet = Math.max(0, Number(ve.returned_count) || 0);
        return {
          issued: true,
          isIssued: true,
          entered: true,
          entry_id: ve.entry_id,
          partyTotal: vTotal,
          issuedTotal: vTotal,
          insideCount: vInside,
          returnedCount: vRet,
          isExited: ve.status === 'exited' || vInside === 0,
          status: ve.status === 'exited' || vInside === 0 ? 'exited' : (ve.status === 'partial' || vRet > 0 ? 'partial_exit' : 'inside')
        };
      }
    } catch (e) {}

    // 서버 확인 대기(pending_server_confirmation) 상태이면 로컬에서 절대 입장 완료로 표시하지 않는다
    var isPendingConfirm = c.ticketing_status === 'pending_server_confirmation';
    if (!isPendingConfirm && c.id && !(c.isIssued || c.is_issued)) {
      try {
        var rawPO = localStorage.getItem('bongplay_pending_order_' + c.id);
        if (rawPO) {
          var po = JSON.parse(rawPO);
          if (po && (po.pending_server_confirmation || po.payment_approved)) {
            isPendingConfirm = true;
          }
        }
      } catch (e) {}
    }
    if (isPendingConfirm) {
      return {
        issued: false,
        isIssued: false,
        entered: false,
        pendingServerConfirmation: true,
        partyTotal: total,
        issuedTotal: total,
        insideCount: 0,
        returnedCount: 0,
        isExited: false,
        status: 'pending_server_confirmation'
      };
    }

    var issued = !!(c.isIssued || c.is_issued) && c.status !== 'cancelled' && c.status !== 'refunded';
    if (!issued) {
      return {
        issued: false,
        isIssued: false,
        entered: false,
        partyTotal: total,
        issuedTotal: total,
        insideCount: 0,
        returnedCount: 0,
        isExited: false,
        status: c.ticketing_status === 'unconfirmed_offline' ? 'unconfirmed' : 'waiting'
      };
    }

    // 발권과 동시에 입장 처리됨 (과거 데이터 호환: isIssued 이면 ticket_issued_at 또는 entry_at 기준으로 입장 인정)
    var entered = !!(c.entry_at || c.ticket_issued_at || issued);

    // 1) exit_at 이 찍혀 있으면 전원 퇴장 완료
    if (c.exit_at) {
      return {
        issued: true,
        isIssued: true,
        entered: true,
        partyTotal: total,
        issuedTotal: total,
        insideCount: 0,
        returnedCount: total,
        isExited: true,
        status: 'exited'
      };
    }

    // 2) 티켓 원장(ticket_ledger)에서 개별 팔찌 반납 상태 확인
    var tickets = Array.isArray(allTickets)
      ? allTickets.filter(function (t) { return t && t.consent_id === c.id && t.status !== 'cancelled'; })
      : [];

    if (tickets.length === total && total > 0) {
      var retFromTickets = tickets.filter(function (t) {
        return t.return_status === 'returned' || !!t.exited_at;
      }).length;
      if (retFromTickets > 0 || typeof c.returned_count === 'number' || typeof c.inside_count === 'number') {
        var retCount = retFromTickets;
        if (typeof c.returned_count === 'number' && isFinite(c.returned_count)) {
          retCount = Math.max(retFromTickets, Math.min(total, Math.max(0, Math.round(c.returned_count))));
        }
        var inCount = Math.max(0, total - retCount);
        return {
          issued: true,
          isIssued: true,
          entered: true,
          partyTotal: total,
          issuedTotal: total,
          insideCount: inCount,
          returnedCount: retCount,
          isExited: inCount === 0,
          status: inCount === 0 ? 'exited' : (retCount > 0 ? 'partial_exit' : 'inside')
        };
      }
    }

    // 3) 서약 레코드의 inside_count / returned_count 필드 확인
    if (typeof c.returned_count === 'number' && isFinite(c.returned_count) && c.returned_count > 0) {
      var rc = Math.min(total, Math.max(0, Math.round(c.returned_count)));
      var ic = Math.max(0, total - rc);
      return {
        issued: true,
        isIssued: true,
        entered: true,
        partyTotal: total,
        issuedTotal: total,
        insideCount: ic,
        returnedCount: rc,
        isExited: ic === 0,
        status: ic === 0 ? 'exited' : 'partial_exit'
      };
    }
    if (typeof c.inside_count === 'number' && isFinite(c.inside_count)) {
      var ic2 = Math.min(total, Math.max(0, Math.round(c.inside_count)));
      var rc2 = Math.max(0, total - ic2);
      return {
        issued: true,
        isIssued: true,
        entered: true,
        partyTotal: total,
        issuedTotal: total,
        insideCount: ic2,
        returnedCount: rc2,
        isExited: ic2 === 0,
        status: ic2 === 0 ? 'exited' : (rc2 > 0 ? 'partial_exit' : 'inside')
      };
    }

    // 4) 기본: 발권 완료 후 전원 체류 중
    return {
      issued: true,
      isIssued: true,
      entered: entered,
      partyTotal: total,
      issuedTotal: total,
      insideCount: entered ? total : 0,
      returnedCount: 0,
      isExited: false,
      status: entered ? 'inside' : 'issued'
    };
  }

  // '총 3명 (어른 2 · 아이 1)' / short: '어른 2 · 아이 1'
  // One KST day / one active consent / one count, shared by all desks & dashboards.
  function getDailyAttendance(dateStr, records) {
    if (!dateStr) {
      var nowD = new Date();
      dateStr = new Date(nowD.getTime() + 9 * 3600000).toISOString().slice(0, 10);
    }
    if (!records) records = readJsonList('bongplay_safety_consents');
    var allTickets = readJsonList(STORAGE_KEYS.TICKETS);
    var result = {
      teams: 0,
      totalAdults: 0,
      totalKids: 0,
      issuedVis: 0,
      issuedAdults: 0,
      issuedKids: 0,
      issuedTeams: 0,
      enteredVis: 0,
      enteredTeams: 0,
      insideVis: 0,
      insideTeams: 0,
      returnedVis: 0,
      exitedTeams: 0,
      partialExitTeams: 0,
      waitingVis: 0,
      waitingTeams: 0,
      totalVis: 0,
      totalTeams: 0
    };
    var seen = {};
    var countedEntryIds = {};
    (records || []).forEach(function (c) {
      if (!c || c.status === 'cancelled' || c.status === 'refunded') return;
      if (isSimulatedVisit(c.visit_id) || isSimulatedVisit(c.id)) return;
      var key = c.id || c.visit_id;
      if (key && seen[key]) return;
      if (c.site_id && c.site_id !== SITE_ID) return;
      var day = c.created_date || c.createdDate;
      if (!day) {
        var d = new Date(c.arrival_at || c.created_at || c.timestamp);
        if (!isNaN(d.getTime())) day = new Date(d.getTime() + 9 * 3600000).toISOString().slice(0, 10);
      }
      if (dateStr && day !== dateStr) return;
      if (key) seen[key] = true;

      var comp = getPartyComposition(c);
      var st = getConsentInsideState(c, allTickets);
      result.totalVis += st.partyTotal;
      result.totalAdults += comp.adults;
      result.totalKids += comp.kids;
      result.totalTeams++;
      result.teams++;

      if (st.issued) {
        if (st.entry_id) countedEntryIds[st.entry_id] = true;
        result.issuedVis += st.partyTotal;
        result.issuedAdults += comp.adults;
        result.issuedKids += comp.kids;
        result.issuedTeams++;
        if (st.entered) {
          result.enteredVis += st.partyTotal;
          result.enteredTeams++;
        }
        result.insideVis += st.insideCount;
        result.returnedVis += st.returnedCount;
        if (st.insideCount > 0) {
          result.insideTeams++;
          if (st.returnedCount > 0) result.partialExitTeams++;
        } else if (st.entered) {
          result.exitedTeams++;
        }
      } else {
        result.waitingVis += st.partyTotal;
        result.waitingTeams++;
      }
    });

    // 다른 단말에서 입장 확정되어 search_visit_entries / get_visit_entry 로 동기화된 visit_entries 반영
    try {
      var vEntriesAll = loadStore(STORAGE_KEYS.VISIT_ENTRIES, []);
      vEntriesAll.forEach(function (ve) {
        if (!ve || ve.status === 'cancelled') return;
        if (dateStr && ve.business_date !== dateStr) return;
        if (ve.entry_id && countedEntryIds[ve.entry_id]) return;
        if (ve.consent_id && seen[ve.consent_id]) return;
        if (ve.entry_id) countedEntryIds[ve.entry_id] = true;
        var tCnt = Number(ve.ticket_count) || 0;
        var iCnt = Math.max(0, Number(ve.inside_count) || 0);
        var rCnt = Math.max(0, Number(ve.returned_count) || 0);
        result.issuedVis += tCnt;
        result.enteredVis += tCnt;
        result.insideVis += iCnt;
        result.returnedVis += rCnt;
        result.issuedTeams++;
        result.enteredTeams++;
        if (result.teams < result.issuedTeams + result.waitingTeams) {
          result.teams = result.issuedTeams + result.waitingTeams;
          result.totalTeams = result.teams;
          result.totalVis = Math.max(result.totalVis, result.issuedVis + result.waitingVis);
        }
        if (iCnt > 0) {
          result.insideTeams++;
          if (rCnt > 0) result.partialExitTeams++;
        } else {
          result.exitedTeams++;
        }
      });
    } catch (e) {}

    return result;
  }

  /* ---------- 4-6-3. 목요일 정기휴무 및 안전점검 인터록 (BEN-ENTRY-01) ---------- */
  // 2026-11-26: Thursday private bookings and rehearsals are allowed.
  // Safety audit interlock remains enforced independently.
  function isThursdayClosed(dateStr) { return false; }

  function checkOperatingInterlock(dateStr, safetyPassed) {
    if (isThursdayClosed(dateStr)) {
      return {
        allowed: false,
        blockedReason: 'THURSDAY_CLOSED',
        title: '목요일 정기휴무 인터록 작동',
        message: '목요일은 봉플레이 정기 휴무일입니다. 매표 호출 및 입장권 발권·입장 처리가 차단됩니다.'
      };
    }
    if (safetyPassed === false) {
      return {
        allowed: false,
        blockedReason: 'SAFETY_NOT_PASSED',
        title: '일일 안전점검 미완료 인터록 작동',
        message: '금일 개장 전 일일 안전점검이 완료되지 않았거나 적합(PASS) 승인을 받지 못했습니다. 안전점검 완료 전에는 발권 및 입장이 차단됩니다.'
      };
    }
    return { allowed: true, blockedReason: null, title: '정상 운영 가능', message: '' };
  }

  /* ---------- 4-6-4. 클로이 DB·RPC 계약 어댑터 (협업 경계 준수 · BEN-ENTRY-01) ----------
     · 계약 브랜치: claude/BEN-ENTRY-01-gateless-entry
     · 구현 커밋 SHA: ab59b9f2ca0040cd387d3497c5a42c95771f7739
     · 계약 문서 SHA: 52b92c3137a5b1c5464fe5a062443289c8db13dd
     · 11개 직원 RPC:
       E2: verify_visit_guardian_last4
       E3: confirm_visit_entry
       E4: search_visit_entries
       E5: get_visit_entry
       E6: return_visit_wristbands
       E7: get_visit_occupancy
       E8: get_visit_followups / resolve_visit_followup
       E9: record_emergency_evacuation / get_visit_evacuation
       E10: get_queue_call_notifications
  */
  var EntryExitContractAdapter = {
    mode: 'contract_rpc_connected',
    contractSha: 'ab59b9f2ca0040cd387d3497c5a42c95771f7739',
    contractDocSha: '52b92c3137a5b1c5464fe5a062443289c8db13dd',
    branch: 'claude/BEN-ENTRY-01-gateless-entry',
    rpcNames: {
      verifyLast4: 'verify_visit_guardian_last4',
      confirmEntry: 'confirm_visit_entry',
      searchEntries: 'search_visit_entries',
      getEntry: 'get_visit_entry',
      returnWristbands: 'return_visit_wristbands',
      getOccupancy: 'get_visit_occupancy',
      getCallNotifications: 'get_queue_call_notifications',
      getFollowups: 'get_visit_followups',
      resolveFollowup: 'resolve_visit_followup',
      recordEvacuation: 'record_emergency_evacuation',
      getEvacuation: 'get_visit_evacuation',
      issueAndEnter: 'confirm_visit_entry'
    },
    configure: function (cfg) {
      cfg = cfg || {};
      if (cfg.contractSha) this.contractSha = cfg.contractSha;
      if (cfg.contractDocSha) this.contractDocSha = cfg.contractDocSha;
      if (cfg.branch) this.branch = cfg.branch;
      if (cfg.mode) this.mode = cfg.mode;
      if (cfg.rpcNames) Object.assign(this.rpcNames, cfg.rpcNames);
      return this.getStatus();
    },
    getStatus: function () {
      return {
        mode: this.mode,
        contractSha: this.contractSha,
        contractDocSha: this.contractDocSha,
        branch: this.branch,
        rpcNames: Object.assign({}, this.rpcNames),
        rpcReady: Boolean(
          this.contractSha &&
          this.rpcNames.verifyLast4 &&
          this.rpcNames.confirmEntry &&
          this.rpcNames.searchEntries &&
          this.rpcNames.getEntry &&
          this.rpcNames.returnWristbands &&
          this.rpcNames.getOccupancy &&
          this.rpcNames.getCallNotifications &&
          this.rpcNames.getFollowups &&
          this.rpcNames.resolveFollowup &&
          this.rpcNames.recordEvacuation &&
          this.rpcNames.getEvacuation
        )
      };
    }
  };

  /* ---------- 4-6-4b. 게이트 없는 입장·반납 계약(3fb59c9c) 11대 직원 RPC 클라이언트 & 로컬 계약 엔진 ---------- */
  function getActiveKstDateStr(dateInput) {
    if (dateInput && typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
      return dateInput;
    }
    if (typeof global !== 'undefined' && global.__BONGPLAY_SIMULATED_DATE__) {
      return String(global.__BONGPLAY_SIMULATED_DATE__).slice(0, 10);
    }
    if (typeof global !== 'undefined' && global.__BONGPLAY_TEST_DATE__) {
      return String(global.__BONGPLAY_TEST_DATE__).slice(0, 10);
    }
    var d = dateInput ? new Date(dateInput) : new Date();
    var utc = d.getTime() + (d.getTimezoneOffset() * 60000);
    var kst = new Date(utc + (9 * 3600000));
    var y = kst.getFullYear();
    var m = String(kst.getMonth() + 1).padStart(2, '0');
    var day = String(kst.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function generateRequestId(prefix) {
    var pfx = String(prefix || 'req').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'req';
    var ymd = getActiveKstDateStr().replace(/-/g, '');
    var rand = '';
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      var arr = new Uint8Array(6);
      crypto.getRandomValues(arr);
      rand = Array.from(arr).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    } else {
      rand = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
    }
    var id = pfx + '_' + ymd + '_' + rand;
    return id.slice(0, 64);
  }

  function _getContractStaffAccessCode(opts) {
    if (opts && opts.accessCode !== undefined) return opts.accessCode;
    if (opts && opts.p_access_code !== undefined) return opts.p_access_code;
    if (typeof global !== 'undefined' && global.BongplayAuth && typeof global.BongplayAuth.getAccessCode === 'function') {
      var code = global.BongplayAuth.getAccessCode();
      if (code) return code;
    }
    return 'local_staff_session';
  }

  function _isStaffAuthorizedLocal(opts) {
    if (typeof global !== 'undefined' && global.__BONGPLAY_FORCE_UNAUTHORIZED_STAFF__ === true) {
      return false;
    }
    var code = _getContractStaffAccessCode(opts);
    if (!code || String(code).trim() === '' || code === 'INVALID_STAFF_CODE' || code === 'UNAUTHORIZED') {
      return false;
    }
    return true;
  }

  function _isContractOffline() {
    if (typeof global !== 'undefined' && global.__BONGPLAY_NET_DISCONNECTED__ === true) return true;
    if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean' && !navigator.onLine) return true;
    if (typeof global !== 'undefined' && global.BongplaySync && typeof global.BongplaySync.isOnline === 'function' && !global.BongplaySync.isOnline()) return true;
    return false;
  }

  // 명시적 시험 모드 판정: 로컬 계약 엔진은 명시적 시험 모드(__BONGPLAY_MOCK_MODE__ === true 등)에서만 허용한다.
  function _isExplicitTestMode(opts) {
    if (opts && (opts.useLocalStore === true || opts.mock === true || opts.testMode === true)) return true;
    if (typeof global !== 'undefined' && (global.__BONGPLAY_MOCK_MODE__ === true || global.__BONGPLAY_LOCAL_CONTRACT_TEST__ === true)) return true;
    return false;
  }

  function _isRemoteContractRpcActive(opts) {
    return !_isExplicitTestMode(opts);
  }

  // 계약 4절: 일시 오류(네트워크 끊김, 시간 초과, HTTP 5xx, SQL 40001/40P01/57014) 판정
  var NON_RETRYABLE_CONTRACT_ERRORS = {
    UNAUTHORIZED_STAFF: true,
    SAFETY_INTERLOCK_BLOCKED: true,
    LAST4_NOT_VERIFIED: true,
    LAST4_LOCKED: true,
    LAST4_FORMAT: true,
    LAST4_UNAVAILABLE: true,
    PAYMENT_NOT_CONFIRMED: true,
    PARTIAL_PAYMENT_REJECTED: true,
    PAYMENT_TOTAL_MISMATCH: true,
    ORDER_CHANNEL_NOT_DESK: true,
    ORDER_PRODUCT_NOT_ALLOWED: true,
    ORDER_LINE_AMOUNT_MISMATCH: true,
    SOCKS_PRICE_MISMATCH: true,
    TICKET_LEDGER_INCOMPLETE: true,
    REQUEST_ID_CONFLICT: true,
    REQUEST_ID_REQUIRED: true,
    TICKET_ALREADY_RETURNED: true,
    TICKET_ALREADY_ENTERED: true,
    TICKET_NOT_IN_ENTRY: true,
    ENTRY_EXISTS_OTHER_ORDER: true,
    ALREADY_ISSUED_OTHER_ORDER: true,
    RETURN_TARGET_REQUIRED: true,
    RETURN_TARGET_AMBIGUOUS: true,
    RETURN_TARGET_EMPTY: true,
    DUPLICATE_TICKET_IDS: true,
    ORDER_ITEMS_EMPTY: true,
    ORDER_TICKET_ITEMS_EMPTY: true,
    ORDER_CONSENT_MISMATCH: true,
    TICKET_CONSENT_MISMATCH: true,
    TICKET_QUANTITY_MISMATCH: true,
    CONSENT_INVALID: true,
    CONSENT_CANCELLED: true,
    INVALID_STATUS: true,
    QUEUE_STATUS_INVALID: true,
    PAST_QUEUE_DATE: true,
    ENTRY_CANCELLED: true,
    UNSETTLED_TICKET_ORDER: true,
    FOLLOWUP_LEDGER_NOT_SETTLED: true,
    FOLLOWUP_ALREADY_RESOLVED: true,
    REASON_REQUIRED: true,
    OCCURRED_AT_OUT_OF_RANGE: true,
    not_found: true
  };

  function _isTransientRpcFailure(res) {
    if (!res) return true;
    if (res.ok === true) return false;
    var errCode = String(res.error || res.code || '');
    if (NON_RETRYABLE_CONTRACT_ERRORS[errCode]) return false;
    if (errCode === '40001' || errCode === '40P01' || errCode === '57014' || errCode === 'network_error' || errCode === 'timeout' || errCode === 'RESPONSE_LOST') {
      return true;
    }
    if (typeof res.status === 'number' && (res.status >= 500 || res.status === 0)) {
      return true;
    }
    return Boolean(res.retryable);
  }

  // 서버 RPC에서 확정 응답(ok: true)을 받았을 때 로컬 읽기 캐시를 동기화 (다중 단말 상태 공유)
  function _syncRemoteContractResponseToCache(fnName, payload, norm) {
    if (!norm || norm.ok !== true) return;
    try {
      var entries = readJsonList(STORAGE_KEYS.VISIT_ENTRIES);
      var allEntryTickets = readJsonList(STORAGE_KEYS.VISIT_ENTRY_TICKETS);
      var changedEntries = false;
      var changedTickets = false;

      var upsertEntryFromServer = function (srvE) {
        if (!srvE || !srvE.entry_id) return;
        var idx = entries.findIndex(function (e) { return e && e.entry_id === srvE.entry_id; });
        var qRow = srvE.queue_id ? _findQueueRowById(srvE.queue_id) : null;
        var existing = idx >= 0 ? entries[idx] : {};
        var merged = Object.assign({}, existing, {
          entry_id: srvE.entry_id,
          site_id: srvE.site_id || (payload && payload.p_site_id) || SITE_ID,
          business_date: srvE.business_date || existing.business_date || getActiveKstDateStr(),
          queue_id: srvE.queue_id || existing.queue_id || null,
          consent_id: srvE.consent_id || existing.consent_id || (payload && payload.p_consent_id) || (qRow && qRow.consent_id) || null,
          order_id: srvE.order_id || existing.order_id || null,
          queue_number: srvE.queue_number != null ? srvE.queue_number : (existing.queue_number != null ? existing.queue_number : (qRow && qRow.queue_number)),
          formatted_number: srvE.formatted_number || existing.formatted_number || (qRow && qRow.formatted_number) || null,
          guardian_masked: srvE.guardian_masked || existing.guardian_masked || (qRow && maskGuardianName(qRow.guardian_name)) || '고객',
          guardian_phone_last4: srvE.last4 || srvE.guardian_phone_last4 || existing.guardian_phone_last4 || (qRow && extractPhoneLast4(qRow.guardian_phone)) || '',
          ticket_count: srvE.ticket_count != null ? Number(srvE.ticket_count) : Number(existing.ticket_count || 0),
          inside_count: srvE.inside_count != null ? Number(srvE.inside_count) : Number(existing.inside_count || 0),
          returned_count: srvE.returned_count != null ? Number(srvE.returned_count) : Number(existing.returned_count || 0),
          status: srvE.status || existing.status || 'inside',
          entered_at: srvE.entered_at || existing.entered_at || new Date().toISOString(),
          exited_at: srvE.exited_at !== undefined ? srvE.exited_at : (existing.exited_at || null),
          settlement: srvE.settlement !== undefined ? srvE.settlement : (existing.settlement || null),
          updated_at: new Date().toISOString()
        });
        if (idx >= 0) entries[idx] = merged;
        else entries.unshift(merged);
        changedEntries = true;

        if (Array.isArray(srvE.tickets)) {
          srvE.tickets.forEach(function (st) {
            if (!st || !st.ticket_id) return;
            var tIdx = allEntryTickets.findIndex(function (x) { return x && x.ticket_id === st.ticket_id; });
            var tRow = {
              ticket_id: st.ticket_id,
              entry_id: srvE.entry_id,
              site_id: merged.site_id,
              business_date: merged.business_date,
              product_name: st.product_name || '입장권',
              status: st.returned ? 'returned' : 'inside',
              entered_at: merged.entered_at,
              returned_at: st.returned_at || null,
              return_kind: st.return_kind || (st.returned ? 'normal' : null),
              updated_at: new Date().toISOString()
            };
            if (tIdx >= 0) allEntryTickets[tIdx] = Object.assign({}, allEntryTickets[tIdx], tRow);
            else allEntryTickets.push(tRow);
            changedTickets = true;
          });
        }
      };

      if (fnName === EntryExitContractAdapter.rpcNames.confirmEntry && norm.entry_id) {
        // 서버는 대기표당 유효 입장을 하나만 허용한다. 재발권 성공 시 이전 캐시도 제외한다.
        var confirmedQueue = norm.queue_id || (payload && payload.p_queue_id);
        allEntries.forEach(function (entry) {
          if (confirmedQueue && entry.queue_id === confirmedQueue && entry.entry_id !== norm.entry_id && entry.status !== 'cancelled') {
            entry.status = 'cancelled'; entry.inside_count = 0; changedEntries = true;
          }
        });
        upsertEntryFromServer(norm);
        if (payload && Array.isArray(payload.p_ticket_ids)) {
          payload.p_ticket_ids.forEach(function (tid) {
            var tIdx = allEntryTickets.findIndex(function (x) { return x && x.ticket_id === tid; });
            if (tIdx < 0) {
              allEntryTickets.push({
                ticket_id: tid,
                entry_id: norm.entry_id,
                site_id: (payload && payload.p_site_id) || SITE_ID,
                business_date: norm.business_date || getActiveKstDateStr(),
                product_name: '입장권',
                status: 'inside',
                entered_at: norm.entered_at || new Date().toISOString(),
                returned_at: null,
                return_kind: null,
                updated_at: new Date().toISOString()
              });
              changedTickets = true;
            }
          });
        }
      } else if (fnName === EntryExitContractAdapter.rpcNames.searchEntries && Array.isArray(norm.entries)) {
        norm.items = norm.entries;
        norm.entries.forEach(upsertEntryFromServer);
      } else if (fnName === EntryExitContractAdapter.rpcNames.getEntry && norm.entry) {
        upsertEntryFromServer(norm.entry);
      } else if (fnName === EntryExitContractAdapter.rpcNames.returnWristbands && norm.entry_id) {
        upsertEntryFromServer(norm);
        var retSet = {};
        if (Array.isArray(norm.returned_now)) {
          norm.returned_now.forEach(function (tid) { retSet[tid] = true; });
        } else if (payload && Array.isArray(payload.p_ticket_ids)) {
          payload.p_ticket_ids.forEach(function (tid) { retSet[tid] = true; });
        }
        var isAllRet = Boolean((payload && payload.p_return_all) || norm.inside_count === 0);
        allEntryTickets.forEach(function (t) {
          if (t && t.entry_id === norm.entry_id && (isAllRet || retSet[t.ticket_id])) {
            t.status = 'returned';
            t.returned_at = t.returned_at || norm.exited_at || new Date().toISOString();
            t.return_kind = t.return_kind || 'normal';
            changedTickets = true;
          }
        });
        if (Array.isArray(norm.refund_followups) && norm.refund_followups.length > 0) {
          var fList0 = readJsonList(STORAGE_KEYS.VISIT_FOLLOWUPS);
          norm.refund_followups.forEach(function (rf) {
            if (!rf || !rf.followup_id) return;
            var fIdx = fList0.findIndex(function (x) { return x && (x.id === rf.followup_id || x.followup_id === rf.followup_id); });
            var fRow = {
              id: rf.followup_id,
              followup_id: rf.followup_id,
              site_id: (payload && payload.p_site_id) || SITE_ID,
              entry_id: norm.entry_id,
              order_id: rf.order_id,
              kind: rf.kind || 'refund_due',
              source: rf.source || 'return',
              amount_at_detection: Number(rf.amount || rf.amount_at_detection || 0),
              attribution: rf.attribution || 'ticket',
              status: 'open',
              detected_at: new Date().toISOString()
            };
            if (fIdx >= 0) fList0[fIdx] = Object.assign({}, fList0[fIdx], fRow);
            else fList0.push(fRow);
          });
          try { localStorage.setItem(STORAGE_KEYS.VISIT_FOLLOWUPS, JSON.stringify(fList0)); } catch (e) {}
        }
      } else if (fnName === EntryExitContractAdapter.rpcNames.getOccupancy) {
        try { localStorage.setItem('bongplay_server_occupancy_cache_v1', JSON.stringify(norm)); } catch (e) {}
      } else if (fnName === EntryExitContractAdapter.rpcNames.getFollowups && Array.isArray(norm.items)) {
        var fList = readJsonList(STORAGE_KEYS.VISIT_FOLLOWUPS);
        norm.items.forEach(function (it) {
          if (!it || !it.followup_id) return;
          var idx = fList.findIndex(function (x) { return x && (x.id === it.followup_id || x.followup_id === it.followup_id); });
          var rec = Object.assign({}, idx >= 0 ? fList[idx] : {}, it, { id: it.followup_id });
          if (idx >= 0) fList[idx] = rec;
          else fList.push(rec);
        });
        try { localStorage.setItem(STORAGE_KEYS.VISIT_FOLLOWUPS, JSON.stringify(fList)); } catch (e) {}
      } else if (fnName === EntryExitContractAdapter.rpcNames.resolveFollowup && norm.followup_id) {
        var fList2 = readJsonList(STORAGE_KEYS.VISIT_FOLLOWUPS);
        var idx2 = fList2.findIndex(function (x) { return x && (x.id === norm.followup_id || x.followup_id === norm.followup_id); });
        if (idx2 >= 0) {
          fList2[idx2].status = 'resolved';
          fList2[idx2].resolved_at = norm.resolved_at || new Date().toISOString();
          fList2[idx2].current_balance = 0;
          try { localStorage.setItem(STORAGE_KEYS.VISIT_FOLLOWUPS, JSON.stringify(fList2)); } catch (e) {}
        }
      } else if (fnName === EntryExitContractAdapter.rpcNames.recordEvacuation && norm.evacuation_id) {
        var evList = readJsonList(STORAGE_KEYS.VISIT_EVACUATIONS);
        var evIdx = evList.findIndex(function (x) { return x && (x.id === norm.evacuation_id || x.evacuation_id === norm.evacuation_id); });
        var evRec = Object.assign({}, evIdx >= 0 ? evList[evIdx] : {}, norm, { id: norm.evacuation_id });
        if (evIdx >= 0) evList[evIdx] = evRec;
        else evList.unshift(evRec);
        try { localStorage.setItem(STORAGE_KEYS.VISIT_EVACUATIONS, JSON.stringify(evList)); } catch (e) {}
      }

      if (changedEntries) {
        try { localStorage.setItem(STORAGE_KEYS.VISIT_ENTRIES, JSON.stringify(entries)); } catch (e) {}
      }
      if (changedTickets) {
        try { localStorage.setItem(STORAGE_KEYS.VISIT_ENTRY_TICKETS, JSON.stringify(allEntryTickets)); } catch (e) {}
      }
    } catch (e) {}
  }

  async function _invokeRemoteContractRpc(fnName, payload, opts) {
    opts = opts || {};
    var reqId = (payload && payload.p_request_id) ? payload.p_request_id : null;

    if (_isContractOffline() || typeof global === 'undefined' || !global.BongplaySync || typeof global.BongplaySync.rpc !== 'function') {
      return {
        ok: false,
        pending_server_confirmation: true,
        retryable: true,
        offline: true,
        status_label: '서버 확인 대기',
        error: 'NETWORK_DISCONNECTED',
        request_id: reqId,
        message: '⏳ [서버 확인 대기] 통신 끊김으로 서버 결과를 확인할 수 없습니다. 로컬 임의 성공 처리나 재결제 없이 연결 복구 후 기존 요청 ID로 서버 결과를 확인해 주세요.'
      };
    }

    var maxRetries = typeof opts.maxRetries === 'number' ? opts.maxRetries : 0;
    var attempt = 0;
    while (true) {
      attempt++;
      try {
        var rawRes = await global.BongplaySync.rpc(fnName, payload);

        // 1) HTTP 성공(200)이고 서버 SQL 함수가 JSON 객체를 반환한 경우
        if (rawRes && rawRes.ok === true && rawRes.data && typeof rawRes.data === 'object') {
          var norm = rawRes.data;
          if (norm.ok === true) {
            _syncRemoteContractResponseToCache(fnName, payload, norm);
            return norm;
          }
          // 비즈니스 규칙에 의한 명시적 서버 거부 (예: LAST4_LOCKED, TICKET_ALREADY_RETURNED, REQUEST_ID_CONFLICT 등)
          if (norm.error && NON_RETRYABLE_CONTRACT_ERRORS[norm.error]) {
            return norm;
          }
          if (attempt <= maxRetries && opts.autoRetry === true && _isTransientRpcFailure(norm)) {
            await new Promise(function (r) { setTimeout(r, attempt * 200); });
            continue;
          }
          return Object.assign({}, norm, {
            pending_server_confirmation: true,
            retryable: true,
            status_label: '서버 확인 대기',
            request_id: reqId
          });
        }

        // 2) HTTP 오류, RPC 미설치(PGRST202/404/42883), 통신 끊김, 응답 유실(response_lost)
        var errStr = String((rawRes && (rawRes.error || rawRes.reason || rawRes.message)) || '');
        var statusNum = rawRes && typeof rawRes.status === 'number' ? rawRes.status : 0;
        var isRpcNotInstalled = !/42883/.test(errStr) && ((statusNum === 404) || /PGRST202|Could not find the function|rpc_not_installed/i.test(errStr));
        var isResponseLost = Boolean(rawRes && rawRes.response_lost) || /response_lost|Failed to fetch|NetworkError|aborted|socket hang up|timeout/i.test(errStr);

        if (isRpcNotInstalled) {
          return {
            ok: false,
            pending_server_confirmation: true,
            retryable: true,
            rpc_not_installed: true,
            status_label: '서버 확인 대기',
            error: 'RPC_NOT_INSTALLED',
            request_id: reqId,
            message: '⏳ [서버 확인 대기] 운영 DB에 계약 RPC(' + fnName + ')가 아직 설치되지 않았습니다. 로컬 임의 입장/반납 처리를 하지 않으며, 서버 반영 후 기존 요청 ID로 결과를 확인해 주세요.'
          };
        }

        if (attempt <= maxRetries && opts.autoRetry === true) {
          await new Promise(function (r) { setTimeout(r, attempt * 200); });
          continue;
        }

        return {
          ok: false,
          pending_server_confirmation: true,
          retryable: true,
          offline: _isContractOffline() || errStr === 'offline_or_unconfigured',
          response_lost: isResponseLost,
          status_label: '서버 확인 대기',
          error: isResponseLost ? 'RESPONSE_LOST' : 'SERVER_CONFIRMATION_PENDING',
          request_id: reqId,
          message: isResponseLost
            ? '⏳ [서버 확인 대기] 서버 응답이 유실되었습니다. 서버에서 이미 처리되었을 수 있으므로 로컬 임의 처리나 재결제를 하지 않으며, 기존 요청 ID로 서버 결과를 확인해 주세요.'
            : '⏳ [서버 확인 대기] 서버 통신 실패로 결과를 확정할 수 없습니다. 로컬 성공으로 표시하지 않으며, 연결 복구 후 기존 요청 ID로 서버 결과를 확인해 주세요.'
        };
      } catch (e) {
        var exMsg = e && e.message ? e.message : String(e);
        if (attempt <= maxRetries && opts.autoRetry === true) {
          await new Promise(function (r) { setTimeout(r, attempt * 200); });
          continue;
        }
        return {
          ok: false,
          pending_server_confirmation: true,
          retryable: true,
          response_lost: true,
          status_label: '서버 확인 대기',
          error: 'RESPONSE_LOST',
          request_id: reqId,
          message: '⏳ [서버 확인 대기] 응답 수신 중 연결이 끊겼습니다(' + exMsg + '). 로컬 성공으로 표시하지 않으며, 기존 요청 ID로 서버 결과를 확인해 주세요.'
        };
      }
    }
  }

  function _findQueueRowById(queueId) {
    if (!queueId) return null;
    if (typeof global !== 'undefined' && global.BongplayQueue && global.BongplayQueue.store) {
      var mem = global.BongplayQueue.store.getEntryById(queueId);
      if (mem) return mem;
    }
    var list = readJsonList('bongplay_queue_tickets_v1');
    return list.find(function (q) { return q && q.id === queueId; }) || null;
  }

  function _saveQueueRowUpdate(updatedRow) {
    if (!updatedRow || !updatedRow.id) return;
    if (typeof global !== 'undefined' && global.BongplayQueue && global.BongplayQueue.store) {
      var mem = global.BongplayQueue.store.getEntryById(updatedRow.id);
      if (mem) Object.assign(mem, updatedRow);
      else global.BongplayQueue.store.entries.push(Object.assign({}, updatedRow));
      if (updatedRow.status === 'issued' && updatedRow.desk_no && global.BongplayQueue.store.desks && global.BongplayQueue.store.desks[updatedRow.desk_no]) {
        if (global.BongplayQueue.store.desks[updatedRow.desk_no].current_queue_id === updatedRow.id) {
          global.BongplayQueue.store.desks[updatedRow.desk_no].current_queue_id = null;
        }
      }
      if (typeof global.BongplayQueue.saveToLocal === 'function') {
        global.BongplayQueue.saveToLocal();
      }
    }
    var list = readJsonList('bongplay_queue_tickets_v1');
    var idx = list.findIndex(function (q) { return q && q.id === updatedRow.id; });
    if (idx >= 0) list[idx] = Object.assign({}, list[idx], updatedRow);
    else list.push(Object.assign({}, updatedRow));
    try { localStorage.setItem('bongplay_queue_tickets_v1', JSON.stringify(list)); } catch (e) {}
  }

  function _checkSafetyPassForDate(dateStr) {
    if (isThursdayClosed(dateStr)) return false;
    var audits = readJsonList('bongplay_safety_audits');
    var dayAudits = audits.filter(function (a) {
      if (!a) return false;
      var ad = a.audit_date || (a.date ? String(a.date).slice(0, 10) : '');
      return ad === dateStr && (!a.site_id || a.site_id === SITE_ID);
    });
    if (dayAudits.length === 0) return false;
    var hasNonPass = dayAudits.some(function (a) { return a.decision !== 'pass'; });
    if (hasNonPass) return false;
    dayAudits.sort(function (a, b) {
      var ta = new Date(a.audit_at || a.updated_at || a.created_at || 0).getTime();
      var tb = new Date(b.audit_at || b.updated_at || b.created_at || 0).getTime();
      return tb - ta;
    });
    return Boolean(dayAudits[0] && dayAudits[0].decision === 'pass');
  }

  function _isTicketCategoryOrderItem(oi) {
    if (!oi) return false;
    var cat = String(oi.category || oi.product_category || '').toLowerCase();
    var pid = String(oi.product_id || '');
    if (cat.indexOf('ticket') === 0) return true;
    if (pid.indexOf('tkt_') === 0 || pid.indexOf('PROD_CHILD_') === 0 || pid.indexOf('PROD_ADULT_') === 0 || pid.indexOf('PROD_GROUP_') === 0) {
      return true;
    }
    return false;
  }

  /**
   * E2: verify_visit_guardian_last4(p_access_code, p_queue_id, p_last4, p_staff_id, p_site_id)
   * - 호출된 queue_id 에 대해서만 휴대전화 뒤 4자리를 대조한다.
   * - 일치 시 visit_identity_checks 에 matched=true 만 기록하며, 아무 원장(visit_entries, ticket_queue, safety_consents)도 바꾸지 않는다.
   */
  async function verifyVisitGuardianLast4(queueIdOrParams, last4Arg, opts) {
    var params = {};
    if (queueIdOrParams && typeof queueIdOrParams === 'object') {
      params = queueIdOrParams;
      opts = last4Arg || {};
    } else {
      params = {
        queue_id: queueIdOrParams,
        last4: last4Arg
      };
      opts = opts || {};
    }

    if (_isContractOffline()) {
      return { ok: false, offline: true, retryable: true, pending_server_confirmation: true, status_label: '서버 확인 대기', error: 'network_error', message: '⏳ [서버 확인 대기] 네트워크 연결이 끊어졌습니다. 연결 복구 후 다시 시도해 주세요.' };
    }

    var accessCode = params.access_code || _getContractStaffAccessCode(opts);
    var queueId = String(params.queue_id || '').trim();
    var last4 = String(params.last4 != null ? params.last4 : '').trim();
    var staffId = params.staff_id || opts.staffId || 'desk_staff';
    var siteId = params.site_id || opts.siteId || SITE_ID;

    if (_isRemoteContractRpcActive(opts)) {
      if (!_isStaffAuthorizedLocal(opts)) {
        return { ok: false, error: 'UNAUTHORIZED_STAFF', message: '직원 인증이 필요합니다.' };
      }
      return await _invokeRemoteContractRpc(EntryExitContractAdapter.rpcNames.verifyLast4, {
        p_access_code: accessCode,
        p_queue_id: queueId,
        p_last4: last4,
        p_staff_id: staffId,
        p_site_id: siteId
      }, opts);
    }

    // 로컬 계약 엔진 (PROPOSED_MIGRATION_visit_entry.sql 1:1 대조)
    if (!_isStaffAuthorizedLocal(opts)) {
      return { ok: false, error: 'UNAUTHORIZED_STAFF', message: '직원 인증이 필요합니다.' };
    }

    if (!/^[0-9]{4}$/.test(last4)) {
      return { ok: false, error: 'LAST4_FORMAT', message: '휴대전화 뒤 4자리는 숫자 4자리여야 합니다.' };
    }

    var v_today = getActiveKstDateStr(opts.now);
    var v_q = _findQueueRowById(queueId);
    if (!v_q || (v_q.site_id && v_q.site_id !== siteId)) {
      return { ok: false, error: 'not_found', message: '대기표를 찾을 수 없습니다.' };
    }
    if (v_q.queue_date !== v_today) {
      return { ok: false, error: 'PAST_QUEUE_DATE', message: '당일 대기표만 확인할 수 있습니다.' };
    }
    if (v_q.status !== 'called' && v_q.status !== 'processing') {
      return { ok: false, error: 'INVALID_STATUS', message: '호출 또는 처리 중인 팀만 뒷번호를 확인할 수 있습니다.' };
    }

    var nowDate = opts.now ? new Date(opts.now) : new Date();
    var nowMs = nowDate.getTime();
    var nowIso = nowDate.toISOString();
    var checks = readJsonList(STORAGE_KEYS.VISIT_IDENTITY_CHECKS);

    var lastOkMs = 0;
    checks.forEach(function (chk) {
      if (chk && chk.site_id === siteId && chk.queue_id === queueId && chk.matched === true) {
        var t = new Date(chk.checked_at || 0).getTime();
        if (t > lastOkMs) lastOkMs = t;
      }
    });

    var recentFails = [];
    var lastFailMs = 0;
    checks.forEach(function (chk) {
      if (chk && chk.site_id === siteId && chk.queue_id === queueId && chk.matched === false) {
        var t = new Date(chk.checked_at || 0).getTime();
        if (t > (nowMs - 10 * 60 * 1000) && (lastOkMs === 0 || t > lastOkMs)) {
          recentFails.push(chk);
          if (t > lastFailMs) lastFailMs = t;
        }
      }
    });

    if (recentFails.length >= 5) {
      return {
        ok: false,
        error: 'LAST4_LOCKED',
        locked_until: new Date(lastFailMs + 10 * 60 * 1000).toISOString(),
        message: '뒷번호가 5회 연속 일치하지 않아 잠시 잠겼습니다. 직원이 신분증 또는 접수 화면을 직접 확인해 주세요.'
      };
    }

    var phoneRaw = String(v_q.guardian_phone || '').replace(/[^0-9]/g, '');
    if (phoneRaw.length < 4 && v_q.consent_id) {
      var consents = readJsonList(STORAGE_KEYS.CONSENTS);
      var cst = consents.find(function (c) { return c && c.id === v_q.consent_id; });
      if (cst) {
        phoneRaw = String(cst.guardian_phone || cst.guardianPhone || cst.phone || '').replace(/[^0-9]/g, '');
      }
    }
    var expectedLast4 = phoneRaw.length >= 4 ? phoneRaw.slice(-4) : '';
    if (expectedLast4.length !== 4) {
      return { ok: false, error: 'LAST4_UNAVAILABLE', message: '접수 전화번호 뒤 4자리를 확인할 수 없습니다.' };
    }

    var matched = (expectedLast4 === last4);
    checks.push({
      id: checks.length + 1,
      site_id: siteId,
      queue_id: v_q.id,
      consent_id: v_q.consent_id || null,
      desk_no: v_q.desk_no || null,
      staff_id: staffId,
      matched: matched,
      checked_at: nowIso
    });
    try { localStorage.setItem(STORAGE_KEYS.VISIT_IDENTITY_CHECKS, JSON.stringify(checks)); } catch (e) {}

    if (matched) {
      return {
        ok: true,
        matched: true,
        queue_id: v_q.id,
        verified_at: nowIso
      };
    }
    return {
      ok: true,
      matched: false,
      queue_id: v_q.id,
      attempts_left: Math.max(0, 4 - recentFails.length)
    };
  }

  /**
   * E3: confirm_visit_entry(p_access_code, p_queue_id, p_order_id, p_ticket_ids, p_request_id, p_staff_id, p_site_id)
   * - 발권 확정 = 입장 원장(visit_entries + visit_entry_tickets) 원자적 기록.
   * - 뒷번호 확인(LAST4_NOT_VERIFIED), 안전점검(SAFETY_INTERLOCK_BLOCKED), 결제·티켓 원장 대사 통과 필수.
   * - 동일 request_id 재전송 시 replayed: true, 다른 request_id 동일 주문/티켓 재전송 시 already_entered: true.
   */
  async function confirmVisitEntry(params, opts) {
    params = params || {};
    opts = opts || {};

    var reqId = String(params.request_id || '').trim();
    if (_isContractOffline()) {
      return { ok: false, offline: true, retryable: true, pending_server_confirmation: true, status_label: '서버 확인 대기', request_id: reqId || null, error: 'network_error', message: '⏳ [서버 확인 대기] 네트워크 연결이 끊어져 발권·입장을 확정할 수 없습니다. 로컬에서 임의 입장 처리하지 않으며, 연결 복구 후 기존 요청 ID로 서버 결과를 확인해 주세요.' };
    }

    var accessCode = params.access_code || _getContractStaffAccessCode(opts);
    var queueId = String(params.queue_id || '').trim();
    var orderId = String(params.order_id || '').trim();
    var rawTickets = Array.isArray(params.ticket_ids) ? params.ticket_ids : [];
    var staffId = params.staff_id || opts.staffId || 'desk_staff';
    var siteId = params.site_id || opts.siteId || SITE_ID;

    if (_isRemoteContractRpcActive(opts)) {
      if (!_isStaffAuthorizedLocal(opts)) {
        return { ok: false, error: 'UNAUTHORIZED_STAFF', message: '직원 인증이 필요합니다.' };
      }
      var rpcRes = await _invokeRemoteContractRpc(EntryExitContractAdapter.rpcNames.confirmEntry, {
        p_access_code: accessCode,
        p_queue_id: queueId,
        p_order_id: orderId,
        p_ticket_ids: rawTickets,
        p_request_id: reqId,
        p_staff_id: staffId,
        p_site_id: siteId
      }, opts);
      return rpcRes;
    }

    // 1. 직원 인증
    if (!_isStaffAuthorizedLocal(opts)) {
      return { ok: false, error: 'UNAUTHORIZED_STAFF', message: '직원 인증이 필요합니다.' };
    }

    // 2. 기본 입력 검증
    if (reqId.length < 8 || reqId.length > 64) {
      return { ok: false, error: 'REQUEST_ID_REQUIRED', message: '멱등 요청 키(p_request_id, 8~64자)가 필요합니다.' };
    }
    if (!orderId) {
      return { ok: false, error: 'ORDER_ID_REQUIRED', message: '유효한 주문번호가 필요합니다.' };
    }
    if (!Array.isArray(rawTickets) || rawTickets.length === 0) {
      return { ok: false, error: 'TICKETS_REQUIRED', message: '발권된 팔찌 티켓 목록이 필요합니다.' };
    }

    var trimmedTickets = [];
    var ticketSeen = {};
    for (var i = 0; i < rawTickets.length; i++) {
      var tStr = String(rawTickets[i] != null ? rawTickets[i] : '').trim();
      if (!tStr || ticketSeen[tStr]) {
        return { ok: false, error: 'DUPLICATE_TICKET_IDS', message: '중복이거나 비어 있는 티켓 ID가 포함되어 있습니다.' };
      }
      ticketSeen[tStr] = true;
      trimmedTickets.push(tStr);
    }
    var sortedTickets = trimmedTickets.slice().sort();
    var ticketCount = sortedTickets.length;

    // 3. request_id 멱등 재생 확인
    var v_hash = ['confirm_entry', siteId, queueId, orderId, sortedTickets.join(',')].join('|');
    var reqLogs = readJsonList(STORAGE_KEYS.VISIT_ENTRY_REQUESTS);
    var prevReq = reqLogs.find(function (r) { return r && r.request_id === reqId && r.action === 'confirm_entry'; });
    if (prevReq) {
      if (prevReq.request_hash !== v_hash) {
        return { ok: false, error: 'REQUEST_ID_CONFLICT', message: '같은 요청 키가 다른 입장 확정 요청에 이미 사용되었습니다.' };
      }
      return Object.assign({}, prevReq.response, { replayed: true });
    }

    var nowDate = opts.now ? new Date(opts.now) : new Date();
    var nowIso = nowDate.toISOString();
    var v_today = getActiveKstDateStr(opts.now);

    // 4. 대기표 잠금·조회
    var v_q = _findQueueRowById(queueId);
    if (!v_q || (v_q.site_id && v_q.site_id !== siteId)) {
      return { ok: false, error: 'not_found', message: '대기표를 찾을 수 없습니다.' };
    }
    if (v_q.queue_date !== v_today) {
      return { ok: false, error: 'PAST_QUEUE_DATE', message: '당일 대기표만 입장 확정할 수 있습니다.' };
    }

    // 5. 이미 입장 원장이 만들어진 경우 (다른 request_id 재시도 또는 다중 단말)
    var entries = readJsonList(STORAGE_KEYS.VISIT_ENTRIES);
    var entryTickets = readJsonList(STORAGE_KEYS.VISIT_ENTRY_TICKETS);
    var existingEntry = entries.find(function (e) {
      return e && e.site_id === siteId && (e.queue_id === queueId || e.order_id === orderId);
    });
    if (existingEntry) {
      var exTickets = entryTickets
        .filter(function (et) { return et && et.entry_id === existingEntry.entry_id; })
        .map(function (et) { return et.ticket_id; })
        .sort();
      if (existingEntry.queue_id === queueId && existingEntry.order_id === orderId && exTickets.join(',') === sortedTickets.join(',')) {
        var alreadyResp = {
          ok: true,
          entry_id: existingEntry.entry_id,
          queue_id: existingEntry.queue_id,
          order_id: existingEntry.order_id,
          business_date: existingEntry.business_date,
          entered_at: existingEntry.entered_at,
          ticket_count: existingEntry.ticket_count,
          inside_count: existingEntry.inside_count,
          returned_count: existingEntry.returned_count,
          status: existingEntry.status,
          order_summary: _buildVisitOrderSummary(existingEntry.order_id, siteId),
          already_entered: true,
          replayed: false
        };
        reqLogs.push({
          request_id: reqId,
          site_id: siteId,
          action: 'confirm_entry',
          request_hash: v_hash,
          response: alreadyResp,
          created_at: nowIso
        });
        try { localStorage.setItem(STORAGE_KEYS.VISIT_ENTRY_REQUESTS, JSON.stringify(reqLogs)); } catch (e) {}
        return alreadyResp;
      }
      return { ok: false, error: 'ENTRY_EXISTS_OTHER_ORDER', message: '이미 다른 주문 또는 다른 티켓 목록으로 입장 기록이 존재합니다.' };
    }

    // 6. 대기열 상태 확인
    if (v_q.status === 'issued') {
      if (v_q.order_id !== orderId) {
        return { ok: false, error: 'ALREADY_ISSUED_OTHER_ORDER', message: '이미 다른 주문번호로 발권 완료된 대기표입니다.' };
      }
    } else if (v_q.status !== 'processing') {
      return { ok: false, error: 'INVALID_STATUS', message: '처리 중(processing) 상태인 팀만 발권·입장 확정할 수 있습니다.' };
    }

    // 7. 서약서 확인
    var consents = readJsonList(STORAGE_KEYS.CONSENTS);
    var v_consent = v_q.consent_id
      ? consents.find(function (c) { return c && c.id === v_q.consent_id && (!c.site_id || c.site_id === siteId); })
      : null;
    if (!v_q.consent_id || !v_consent) {
      return { ok: false, error: 'CONSENT_INVALID', message: '유효한 서약서 원장이 확인되지 않습니다.' };
    }
    if (v_consent.cancelled_at || v_consent.status === 'cancelled') {
      return { ok: false, error: 'CONSENT_CANCELLED', message: '취소된 서약서로는 입장할 수 없습니다.' };
    }

    // 8. 뒷번호 본인 확인 기록 검증 (당일 해당 대기표의 matched=true 필수)
    var checks = readJsonList(STORAGE_KEYS.VISIT_IDENTITY_CHECKS);
    var hasVerified = checks.some(function (chk) {
      if (!chk || chk.site_id !== siteId || chk.queue_id !== v_q.id || chk.matched !== true) return false;
      var chkDay = getActiveKstDateStr(chk.checked_at);
      return chkDay === v_today;
    });
    if (!hasVerified) {
      return { ok: false, error: 'LAST4_NOT_VERIFIED', message: '휴대전화 뒤 4자리 본인 확인이 완료되지 않았습니다.' };
    }

    // 9. 개장 전 안전점검 적합(PASS) 인터록 확인
    if (!_checkSafetyPassForDate(v_today)) {
      return { ok: false, error: 'SAFETY_INTERLOCK_BLOCKED', message: '오늘 개장 전 안전점검 적합(PASS) 기록이 없어 발권·입장이 차단됩니다.' };
    }

    // 10. 주문 품목·결제·티켓 원장 대사 (계약 ab59b9f2: 판매경로 desk_ticketing, 허용 품목, 줄 금액, 양말 3,000원·할인0, 결제 합계 정확 일치)
    var allOrderItems = readJsonList(STORAGE_KEYS.ORDER_ITEMS);
    var activeOrderItems = allOrderItems.filter(function (oi) {
      return oi && (!oi.site_id || oi.site_id === siteId) && oi.order_id === orderId && !oi.cancelled_at && oi.status !== 'cancelled';
    });
    if (activeOrderItems.length === 0) {
      return { ok: false, error: 'ORDER_ITEMS_EMPTY', message: '주문 품목 원장이 없습니다.' };
    }
    var hasItemConsentMismatch = activeOrderItems.some(function (oi) {
      return (oi.consent_id || '') !== v_q.consent_id;
    });
    if (hasItemConsentMismatch) {
      return { ok: false, error: 'ORDER_CONSENT_MISMATCH', message: '주문 품목의 서약서가 대기열 서약서와 일치하지 않습니다.' };
    }

    var allPayments = readJsonList(STORAGE_KEYS.ORDER_PAYMENTS);
    var orderPayments = allPayments.filter(function (op) {
      return op && (!op.site_id || op.site_id === siteId) && op.order_id === orderId;
    });
    var hasPayConsentMismatch = orderPayments.some(function (op) {
      return (op.consent_id || '') !== v_q.consent_id;
    });
    if (hasPayConsentMismatch) {
      return { ok: false, error: 'ORDER_CONSENT_MISMATCH', message: '결제 원장의 서약서가 대기열 서약서와 일치하지 않습니다.' };
    }

    var badChannels = [];
    var badProducts = [];
    var badLineAmounts = [];
    var badSocksPrices = [];
    var ticketItemQty = 0;
    var orderTotal = 0;

    activeOrderItems.forEach(function (oi) {
      var ch = oi.sales_channel != null ? String(oi.sales_channel) : '(없음)';
      if (ch !== 'desk_ticketing' && badChannels.indexOf(ch) === -1) {
        badChannels.push(ch);
      }
      var cat = String(oi.product_category || oi.category || '');
      var kind = visitDeskItemKind(oi.product_id, cat);
      if (kind === null) {
        var pTag = (oi.product_id || '(없음)') + ':' + (cat || '(없음)');
        if (badProducts.indexOf(pTag) === -1) badProducts.push(pTag);
      }
      var qty = Number(oi.quantity != null ? oi.quantity : 0);
      var unitP = Number(oi.unit_price != null ? oi.unit_price : (oi.list_price != null ? oi.list_price : 0));
      var discAmt = Number(oi.discount_amount != null ? oi.discount_amount : 0);
      var lineTotal = (Number(oi.paid_amount || 0) > 0) ? Number(oi.paid_amount) : Number(oi.total_price || 0);
      var itemId = String(oi.item_id || oi.id || '');
      if (qty < 1 || discAmt < 0 || lineTotal !== (unitP * qty - discAmt)) {
        badLineAmounts.push(itemId);
      }
      if (kind === 'socks' && (unitP !== SOCKS_UNIT_PRICE || discAmt !== 0)) {
        badSocksPrices.push(itemId);
      }
      if (kind === 'ticket') {
        ticketItemQty += Math.max(1, qty);
      }
      orderTotal += lineTotal;
    });

    if (badChannels.length > 0) {
      return {
        ok: false,
        error: 'ORDER_CHANNEL_NOT_DESK',
        sales_channels: badChannels,
        message: '매표 판매 경로(desk_ticketing) 주문만 입장을 확정할 수 있습니다. 키오스크 주문은 입장·반납 정산에 쓰지 않습니다.'
      };
    }
    if (badProducts.length > 0) {
      return {
        ok: false,
        error: 'ORDER_PRODUCT_NOT_ALLOWED',
        products: badProducts,
        message: '매표 주문에는 이용권·기존 체험 추가권·논슬립 양말만 담을 수 있습니다.'
      };
    }
    if (badLineAmounts.length > 0) {
      return {
        ok: false,
        error: 'ORDER_LINE_AMOUNT_MISMATCH',
        item_ids: badLineAmounts.sort(),
        message: '품목 줄 금액이 단가 × 수량 − 할인과 맞지 않습니다.'
      };
    }
    if (badSocksPrices.length > 0) {
      return {
        ok: false,
        error: 'SOCKS_PRICE_MISMATCH',
        item_ids: badSocksPrices.sort(),
        expected_unit_price: SOCKS_UNIT_PRICE,
        message: '논슬립 양말은 켤레당 ' + SOCKS_UNIT_PRICE + '원, 할인 없이 판매합니다.'
      };
    }

    if (ticketItemQty <= 0) {
      return { ok: false, error: 'ORDER_TICKET_ITEMS_EMPTY', message: '주문에 입장권 품목이 없습니다. (매점 단독 주문은 입장 기록을 만들지 않습니다)' };
    }
    if (ticketCount !== ticketItemQty) {
      return {
        ok: false,
        error: 'TICKET_QUANTITY_MISMATCH',
        message: '티켓 수(' + ticketCount + ')가 입장권 주문 수량(' + ticketItemQty + ')과 일치하지 않습니다.'
      };
    }

    var paidRows = orderPayments.filter(function (op) {
      return op.status === 'paid' && !op.cancelled_at && Number(op.amount) >= 0;
    });
    if (paidRows.length === 0) {
      return { ok: false, error: 'PAYMENT_NOT_CONFIRMED', message: '결제가 확정되지 않았거나 유효한 결제 내역이 없습니다.' };
    }
    var paidTotal = paidRows.reduce(function (s, op) { return s + (Number(op.amount) || 0); }, 0);
    if (orderTotal > 0 && paidTotal < orderTotal) {
      return {
        ok: false,
        error: 'PARTIAL_PAYMENT_REJECTED',
        message: '결제 수납 금액(' + paidTotal + '원)이 주문 금액(' + orderTotal + '원)에 미달합니다.'
      };
    }
    if (paidTotal > orderTotal) {
      return {
        ok: false,
        error: 'PAYMENT_TOTAL_MISMATCH',
        item_total: orderTotal,
        paid_total: paidTotal,
        message: '결제 합계(' + paidTotal + '원)가 주문 금액(' + orderTotal + '원)과 다릅니다.'
      };
    }

    var allLedgerTickets = readJsonList(STORAGE_KEYS.TICKETS);
    var hasTicketConsentMismatch = allLedgerTickets.some(function (tl) {
      return tl && (!tl.site_id || tl.site_id === siteId) && ticketSeen[tl.ticket_id] && (tl.consent_id || '') !== v_q.consent_id;
    });
    if (hasTicketConsentMismatch) {
      return { ok: false, error: 'TICKET_CONSENT_MISMATCH', message: '다른 팀/서약서의 티켓이 포함되어 있습니다.' };
    }

    var validLedgerMap = {};
    allLedgerTickets.forEach(function (tl) {
      if (tl && (!tl.site_id || tl.site_id === siteId) && ticketSeen[tl.ticket_id] && tl.order_id === orderId && !tl.cancelled_at && tl.status !== 'cancelled') {
        validLedgerMap[tl.ticket_id] = tl;
      }
    });
    var matchedTicketCount = Object.keys(validLedgerMap).length;
    if (matchedTicketCount !== ticketCount) {
      return {
        ok: false,
        error: 'TICKET_LEDGER_INCOMPLETE',
        message: '티켓 원장에 등록되지 않았거나 취소된 티켓이 포함되어 있습니다. (유효: ' + matchedTicketCount + '/' + ticketCount + ')'
      };
    }

    // 11. 다른 입장 원장에 이미 쓰인 티켓인지 확인
    var alreadyUsedInOtherEntry = entryTickets.some(function (et) {
      return et && ticketSeen[et.ticket_id];
    });
    if (alreadyUsedInOtherEntry) {
      return { ok: false, error: 'TICKET_ALREADY_ENTERED', message: '이미 다른 입장 원장에 등록된 티켓이 포함되어 있습니다.' };
    }

    // 12. 대기열 완료 + 입장 원장 + 티켓별 반납 원장 + 호환 거울 원자적 기록
    var startTime = v_q.processing_started_at || v_q.called_at || v_q.enqueued_at;
    var durationSec = 60;
    if (startTime) {
      var diffSec = Math.round((nowDate.getTime() - new Date(startTime).getTime()) / 1000);
      if (diffSec > 0) durationSec = diffSec;
    }

    var updatedQ = Object.assign({}, v_q, {
      status: 'issued',
      issued_at: v_q.issued_at || nowIso,
      duration_seconds: v_q.duration_seconds || durationSec,
      order_id: orderId,
      ticket_ids: sortedTickets,
      staff_id: staffId || v_q.staff_id,
      version: (Number(v_q.version) || 1) + 1,
      updated_at: nowIso
    });
    _saveQueueRowUpdate(updatedQ);

    var phoneDigits = String(v_q.guardian_phone || v_consent.guardian_phone || v_consent.guardianPhone || '').replace(/[^0-9]/g, '');
    var last4Val = phoneDigits.length >= 4 ? phoneDigits.slice(-4) : '0000';
    var entryId = 've_' + v_today.replace(/-/g, '') + '_' + String(v_q.queue_number || 0).padStart(4, '0') + '_' + fnv1a(v_q.id + ':' + orderId).slice(0, 6);
    var formattedQNum = v_q.formatted_number || ('#' + String(v_q.queue_number || 0).padStart(3, '0'));
    var maskedName = maskGuardianName(v_q.guardian_name || v_consent.guardian_name || v_consent.guardianName || '고객');

    var newEntryRow = {
      entry_id: entryId,
      site_id: siteId,
      business_date: v_today,
      queue_id: v_q.id,
      consent_id: v_q.consent_id,
      visit_id: v_consent.visit_id || v_q.visit_id || null,
      order_id: orderId,
      queue_number: v_q.queue_number,
      formatted_number: formattedQNum,
      guardian_masked: maskedName,
      guardian_phone_last4: last4Val,
      ticket_count: ticketCount,
      inside_count: ticketCount,
      returned_count: 0,
      status: 'inside',
      entered_at: nowIso,
      exited_at: null,
      desk_no: v_q.desk_no || 1,
      issued_by: staffId,
      created_at: nowIso,
      updated_at: nowIso
    };
    entries.push(newEntryRow);
    try { localStorage.setItem(STORAGE_KEYS.VISIT_ENTRIES, JSON.stringify(entries)); } catch (e) {}

    sortedTickets.forEach(function (tid) {
      var lRow = validLedgerMap[tid] || {};
      entryTickets.push({
        ticket_id: tid,
        entry_id: entryId,
        site_id: siteId,
        order_id: orderId,
        consent_id: v_q.consent_id,
        product_id: lRow.product_id || null,
        product_name: lRow.product_name || null,
        status: 'inside',
        entered_at: nowIso,
        returned_at: null,
        returned_by: null,
        created_at: nowIso,
        updated_at: nowIso
      });
    });
    try { localStorage.setItem(STORAGE_KEYS.VISIT_ENTRY_TICKETS, JSON.stringify(entryTickets)); } catch (e) {}

    // 호환 거울 1: ticket_ledger.checked_in_at
    allLedgerTickets.forEach(function (tl) {
      if (tl && ticketSeen[tl.ticket_id] && tl.order_id === orderId) {
        tl.checked_in_at = tl.checked_in_at || nowIso;
        tl.checked_in_gate = tl.checked_in_gate || 'desk_issue';
        tl.return_status = tl.return_status || 'inside';
      }
    });
    try { localStorage.setItem(STORAGE_KEYS.TICKETS, JSON.stringify(allLedgerTickets)); } catch (e) {}

    // 호환 거울 2: safety_consents (당일 접수분이고 빈 칸일 때만 entry_at 거울 기록 + 상태 동기화)
    var cIdx = consents.findIndex(function (c) { return c && c.id === v_q.consent_id; });
    if (cIdx >= 0) {
      var cRec = consents[cIdx];
      cRec.is_issued = true;
      cRec.isIssued = true;
      cRec.ticket_issued_at = cRec.ticket_issued_at || nowIso;
      if ((cRec.created_date || cRec.createdDate || v_today) === v_today) {
        cRec.entry_at = cRec.entry_at || nowIso;
      }
      cRec.gate_status = 'entered';
      cRec.inside_count = ticketCount;
      cRec.returned_count = 0;
      cRec.ticket_ids = sortedTickets;
      cRec.entry_id = entryId;
      cRec.updated_at = nowIso;
      consents[cIdx] = cRec;
      try { localStorage.setItem(STORAGE_KEYS.CONSENTS, JSON.stringify(consents)); } catch (e) {}
    }

    var orderSummary = _buildVisitOrderSummary(orderId, siteId);

    var resp = {
      ok: true,
      entry_id: entryId,
      queue_id: v_q.id,
      order_id: orderId,
      business_date: v_today,
      entered_at: nowIso,
      ticket_count: ticketCount,
      inside_count: ticketCount,
      returned_count: 0,
      status: 'inside',
      order_summary: orderSummary,
      already_entered: false,
      replayed: false
    };

    reqLogs.push({
      request_id: reqId,
      site_id: siteId,
      action: 'confirm_entry',
      request_hash: v_hash,
      response: resp,
      created_at: nowIso
    });
    try { localStorage.setItem(STORAGE_KEYS.VISIT_ENTRY_REQUESTS, JSON.stringify(reqLogs)); } catch (e) {}

    return resp;
  }

  // 주문 품목 줄 요약 (영수증용, 서버 원장 기준, private.visit_order_summary 1:1 대조)
  function _buildVisitOrderSummary(orderId, siteId) {
    if (!orderId) return { item_total: 0, paid_total: 0, visitor_count: 0, lines: [] };
    siteId = siteId || SITE_ID;
    var allOrderItems = readJsonList(STORAGE_KEYS.ORDER_ITEMS);
    var allPayments = readJsonList(STORAGE_KEYS.ORDER_PAYMENTS);

    var activeItems = allOrderItems.filter(function (i) {
      return i && (!i.site_id || i.site_id === siteId) && String(i.order_id) === String(orderId) && (i.status || 'paid') !== 'cancelled' && !i.cancelled_at;
    });

    var kindOrder = { ticket: 1, addon: 2, socks: 3 };
    var lines = activeItems.map(function (i) {
      var cat = String(i.product_category || i.category || '');
      var kind = visitDeskItemKind(i.product_id, cat);
      var qty = Number(i.quantity) || 1;
      var unitPrice = Number(i.unit_price != null ? i.unit_price : (i.list_price != null ? i.list_price : 0));
      var discountAmount = Number(i.discount_amount || 0);
      var amount = (Number(i.paid_amount || 0) > 0) ? Number(i.paid_amount) : Number(i.total_price || 0);
      return {
        _item_id: String(i.item_id || i.id || ''),
        product_id: i.product_id,
        product_name: i.product_name || (PRODUCTS[i.product_id] && PRODUCTS[i.product_id].name) || i.product_id,
        kind: kind,
        quantity: qty,
        unit_price: unitPrice,
        discount_amount: discountAmount,
        amount: amount,
        creates_visitors: (kind === 'ticket')
      };
    }).sort(function (a, b) {
      var ka = kindOrder[a.kind] || 4;
      var kb = kindOrder[b.kind] || 4;
      if (ka !== kb) return ka - kb;
      var pCmp = String(a.product_id || '').localeCompare(String(b.product_id || ''));
      if (pCmp !== 0) return pCmp;
      return String(a._item_id).localeCompare(String(b._item_id));
    }).map(function (l) {
      return {
        product_id: l.product_id,
        product_name: l.product_name,
        kind: l.kind,
        quantity: l.quantity,
        unit_price: l.unit_price,
        discount_amount: l.discount_amount,
        amount: l.amount,
        creates_visitors: l.creates_visitors
      };
    });

    var itemTotal = lines.reduce(function (s, l) { return s + (Number(l.amount) || 0); }, 0);
    var visitorCount = lines.reduce(function (s, l) { return s + (l.kind === 'ticket' ? (Number(l.quantity) || 0) : 0); }, 0);
    var paidTotal = allPayments
      .filter(function (p) {
        return p && (!p.site_id || p.site_id === siteId) && String(p.order_id) === String(orderId) && p.status === 'paid' && !p.cancelled_at;
      })
      .reduce(function (s, p) { return s + (Number(p.amount) || 0); }, 0);

    return {
      item_total: itemTotal,
      paid_total: paidTotal,
      visitor_count: visitorCount,
      lines: lines
    };
  }

  // 방문 입장권 주문의 차액 (반납 판정 근거, 읽기 전용). 차액이 0 이 아닌 주문만 돌려준다.
  // 입장권 주문 = 이 방문에 연결된 주문(consent_id 가 서약서, 또는 visit_id 가 서약서 visit_id·서약서 id) 중
  //   입장권 품목(product_category 또는 category = 'ticket', 취소 포함)이 하나라도 있고,
  //   키오스크 주문(품목 중 하나라도 sales_channel === 'pos_kiosk')이 아닌 주문.
  //   입장권 품목이 없는 매점·기타 단독 주문과 키오스크 주문은 방문 ID 가 연결돼 있어도 제외한다.
  // 귀속(임의 배분 없음): ticket = 활성 품목이 모두 매표 허용 품목(이용권·체험 추가권·양말) / other = 매표 허용 품목 없음 / undeterminable = 둘 다 활성
  function _computeVisitTicketOrderBalances(consentId, siteId) {
    if (!consentId) return [];
    siteId = siteId || SITE_ID;
    var consents = readJsonList(STORAGE_KEYS.CONSENTS);
    var cRec = consents.find(function (c) { return c && c.id === consentId && (!c.site_id || c.site_id === siteId); });
    var keys = {};
    keys[String(consentId)] = true;
    if (cRec && cRec.visit_id) {
      keys[String(cRec.visit_id)] = true;
    }

    var allOrderItems = readJsonList(STORAGE_KEYS.ORDER_ITEMS);
    var allPayments = readJsonList(STORAGE_KEYS.ORDER_PAYMENTS);

    var linkedOrderIds = {};
    allOrderItems.forEach(function (i) {
      if (!i || !i.order_id || (i.site_id && i.site_id !== siteId)) return;
      if (i.consent_id === consentId || (i.visit_id && keys[String(i.visit_id)])) {
        linkedOrderIds[String(i.order_id)] = true;
      }
    });
    allPayments.forEach(function (p) {
      if (!p || !p.order_id || (p.site_id && p.site_id !== siteId)) return;
      if (p.consent_id === consentId || (p.visit_id && keys[String(p.visit_id)])) {
        linkedOrderIds[String(p.order_id)] = true;
      }
    });

    // 입장권 품목(취소 포함)이 하나라도 있고, 키오스크 주문(sales_channel === 'pos_kiosk')이 아닌 주문만 선별
    var ticketOrderIdList = Object.keys(linkedOrderIds).filter(function (oid) {
      var orderRows = allOrderItems.filter(function (i) {
        return i && String(i.order_id) === oid && (!i.site_id || i.site_id === siteId);
      });
      var hasKioskItem = orderRows.some(function (i) { return i.sales_channel === 'pos_kiosk'; });
      if (hasKioskItem) return false;
      return orderRows.some(function (i) {
        var cat = String(i.product_category || i.category || '');
        return cat === 'ticket' || _isTicketCategoryOrderItem(i);
      });
    }).sort();

    var results = [];
    ticketOrderIdList.forEach(function (oid) {
      var ticketTotal = 0;
      var otherTotal = 0;
      var activeTicketItems = 0;
      var activeOtherItems = 0;

      allOrderItems.forEach(function (i) {
        if (!i || String(i.order_id) !== oid || (i.site_id && i.site_id !== siteId)) return;
        if ((i.status || 'paid') === 'cancelled' || i.cancelled_at) return;
        var amt = (Number(i.paid_amount || 0) > 0) ? Number(i.paid_amount) : Number(i.total_price || 0);
        var cat = String(i.product_category || i.category || '');
        var isDeskAllowed = (visitDeskItemKind(i.product_id, cat) !== null) || (cat === 'ticket' || _isTicketCategoryOrderItem(i));
        if (isDeskAllowed) {
          ticketTotal += amt;
          activeTicketItems++;
        } else {
          otherTotal += amt;
          activeOtherItems++;
        }
      });

      var paidTotal = 0;
      allPayments.forEach(function (p) {
        if (!p || String(p.order_id) !== oid || (p.site_id && p.site_id !== siteId)) return;
        if (p.status === 'paid' && !p.cancelled_at) {
          paidTotal += (Number(p.amount) || 0);
        }
      });

      var itemTotal = ticketTotal + otherTotal;
      var balance = itemTotal - paidTotal;
      if (balance !== 0) {
        var attribution = (activeOtherItems === 0)
          ? 'ticket'
          : (activeTicketItems === 0 ? 'other' : 'undeterminable');
        results.push({
          order_id: oid,
          ticket_total: ticketTotal,
          other_total: otherTotal,
          item_total: itemTotal,
          paid_total: paidTotal,
          balance: balance,
          attribution: attribution
        });
      }
    });

    return results;
  }

  function _filterVisitBalanceClass(balances, cls) {
    var list = Array.isArray(balances) ? balances : [];
    return list.filter(function (x) {
      if (!x) return false;
      var bal = Number(x.balance) || 0;
      if (cls === 'blocking') return bal > 0 && (x.attribution === 'ticket' || x.attribution === 'undeterminable');
      if (cls === 'refund') return bal < 0;
      if (cls === 'other') return bal > 0 && x.attribution === 'other';
      return false;
    });
  }

  function _computeVisitSettlementSummary(consentId, entryId, siteId) {
    siteId = siteId || SITE_ID;
    var balances = _computeVisitTicketOrderBalances(consentId, siteId);
    var blockingOrders = _filterVisitBalanceClass(balances, 'blocking');
    var refundDue = _filterVisitBalanceClass(balances, 'refund');
    var otherDue = _filterVisitBalanceClass(balances, 'other');
    var followups = readJsonList(STORAGE_KEYS.VISIT_FOLLOWUPS);
    var openCount = entryId
      ? followups.filter(function (f) { return f && f.entry_id === entryId && f.status === 'open'; }).length
      : followups.filter(function (f) { return f && f.consent_id === consentId && f.status === 'open'; }).length;
    return {
      return_blocked: blockingOrders.length > 0,
      blocking_orders: blockingOrders,
      refund_due: refundDue,
      other_due: otherDue,
      open_followups: openCount
    };
  }

  function _openVisitFollowups(siteId, entryId, consentId, source, balances, withPaymentDue, staffId, requestId, evacuationId, nowIso) {
    siteId = siteId || SITE_ID;
    nowIso = nowIso || new Date().toISOString();
    var refundList = _filterVisitBalanceClass(balances, 'refund');
    var blockingList = withPaymentDue ? _filterVisitBalanceClass(balances, 'blocking') : [];
    var targets = refundList.concat(blockingList);
    if (targets.length === 0) return [];

    var followups = readJsonList(STORAGE_KEYS.VISIT_FOLLOWUPS);
    var out = [];
    var changed = false;

    targets.forEach(function (x) {
      var kind = Number(x.balance) < 0 ? 'refund_due' : 'payment_due';
      var existing = followups.find(function (f) {
        return f && f.entry_id === entryId && f.order_id === x.order_id && f.kind === kind && f.status === 'open';
      });
      if (!existing) {
        var newId = 'vf_' + fnv1a(entryId + ':' + x.order_id + ':' + kind + ':' + nowIso) + '_' + Math.random().toString(36).slice(2, 8);
        existing = {
          id: newId,
          followup_id: newId,
          site_id: siteId,
          entry_id: entryId,
          consent_id: consentId,
          order_id: x.order_id,
          kind: kind,
          source: source,
          amount_at_detection: Math.abs(Number(x.balance) || 0),
          attribution: x.attribution,
          status: 'open',
          detected_at: nowIso,
          detected_by: staffId || 'desk_staff',
          detect_request_id: requestId || null,
          evacuation_id: evacuationId || null,
          resolved_at: null,
          resolved_by: null,
          resolution_note: null,
          resolve_request_id: null
        };
        followups.push(existing);
        changed = true;
      }
      out.push({
        followup_id: existing.id || existing.followup_id,
        kind: existing.kind,
        source: existing.source,
        order_id: existing.order_id,
        amount: existing.amount_at_detection,
        attribution: existing.attribution
      });
    });

    if (changed) {
      try { localStorage.setItem(STORAGE_KEYS.VISIT_FOLLOWUPS, JSON.stringify(followups)); } catch (e) {}
    }
    return out;
  }

  function _formatContractEntryObject(e, allEntryTickets, v_today) {
    var tRows = (allEntryTickets || [])
      .filter(function (t) { return t && t.entry_id === e.entry_id && t.status !== 'cancelled'; })
      .sort(function (a, b) { return String(a.ticket_id).localeCompare(String(b.ticket_id)); })
      .map(function (t) {
        var isRet = (t.status === 'returned' || Boolean(t.returned_at));
        return {
          ticket_id: t.ticket_id,
          product_name: t.product_name,
          returned: isRet,
          returned_at: t.returned_at || null,
          return_kind: t.return_kind || (isRet ? 'normal' : null)
        };
      });
    var settlementObj = e.consent_id
      ? _computeVisitSettlementSummary(e.consent_id, e.entry_id, e.site_id || SITE_ID)
      : (e.settlement || {
          return_blocked: false,
          blocking_orders: [],
          refund_due: [],
          other_due: [],
          open_followups: 0
        });
    return {
      entry_id: e.entry_id,
      queue_id: e.queue_id,
      formatted_number: e.formatted_number,
      guardian_masked: e.guardian_masked,
      last4: e.guardian_phone_last4,
      business_date: e.business_date,
      past_business_date: (e.business_date < v_today),
      entered_at: e.entered_at,
      exited_at: e.exited_at || null,
      status: e.status,
      ticket_count: e.ticket_count,
      inside_count: e.inside_count,
      returned_count: e.returned_count,
      tickets: tRows,
      settlement: settlementObj
    };
  }

  /**
   * E4: search_visit_entries(p_access_code, p_last4, p_include_exited, p_include_past_unreturned, p_site_id)
   * - 전화번호 전체·실명·자녀 정보·consent_id 를 반환하지 않고 guardian_masked 와 last4, entry_id, settlement 만 반환한다.
   */
  async function searchVisitEntries(params, opts) {
    params = params || {};
    opts = opts || {};
    if (typeof params === 'string') {
      params = { last4: params };
    }

    var accessCode = params.access_code || _getContractStaffAccessCode(opts);
    var last4 = String(params.last4 != null ? params.last4 : (params.p_last4 != null ? params.p_last4 : '')).trim();
    var includeExited = Boolean(params.include_exited != null ? params.include_exited : params.p_include_exited);
    var includePastUnreturned = params.include_past_unreturned !== undefined
      ? Boolean(params.include_past_unreturned)
      : (params.p_include_past_unreturned !== undefined ? Boolean(params.p_include_past_unreturned) : true);
    var siteId = params.site_id || opts.siteId || SITE_ID;

    if (_isRemoteContractRpcActive(opts)) {
      if (!_isStaffAuthorizedLocal(opts)) {
        return { ok: false, error: 'UNAUTHORIZED_STAFF', message: '직원 인증이 필요합니다.' };
      }
      return await _invokeRemoteContractRpc(EntryExitContractAdapter.rpcNames.searchEntries, {
        p_access_code: accessCode,
        p_last4: last4 || null,
        p_include_exited: includeExited,
        p_include_past_unreturned: includePastUnreturned,
        p_site_id: siteId
      }, opts);
    }

    if (!_isStaffAuthorizedLocal(opts)) {
      return { ok: false, error: 'UNAUTHORIZED_STAFF', message: '직원 인증이 필요합니다.' };
    }

    if (last4 !== '' && !/^[0-9]{4}$/.test(last4)) {
      return { ok: false, error: 'LAST4_FORMAT', message: '휴대전화 뒤 4자리는 숫자 4자리여야 합니다.' };
    }

    var v_today = getActiveKstDateStr(opts.now || params.business_date);
    var entries = readJsonList(STORAGE_KEYS.VISIT_ENTRIES);
    var allEntryTickets = readJsonList(STORAGE_KEYS.VISIT_ENTRY_TICKETS);

    var filtered = entries.filter(function (e) {
      if (!e || (e.site_id && e.site_id !== siteId)) return false;
      if (e.status === 'cancelled') return false;
      if (last4 !== '' && e.guardian_phone_last4 !== last4) return false;
      var isTodayMatch = (e.business_date === v_today) && (includeExited || e.status === 'inside' || e.status === 'partial');
      var isPastUnretMatch = includePastUnreturned && (e.business_date < v_today) && (e.status === 'inside' || e.status === 'partial');
      return isTodayMatch || isPastUnretMatch;
    });

    filtered.sort(function (a, b) {
      var aToday = a.business_date === v_today ? 0 : 1;
      var bToday = b.business_date === v_today ? 0 : 1;
      if (aToday !== bToday) return aToday - bToday;
      var aEx = a.status === 'exited' ? 1 : 0;
      var bEx = b.status === 'exited' ? 1 : 0;
      if (aEx !== bEx) return aEx - bEx;
      var tDiff = new Date(b.entered_at || 0).getTime() - new Date(a.entered_at || 0).getTime();
      if (tDiff !== 0) return tDiff;
      return (Number(a.queue_number) || 0) - (Number(b.queue_number) || 0);
    });

    var formattedList = filtered.map(function (e) {
      return _formatContractEntryObject(e, allEntryTickets, v_today);
    });

    return {
      ok: true,
      business_date: v_today,
      entries: formattedList,
      items: formattedList
    };
  }

  /**
   * E5: get_visit_entry(p_access_code, p_entry_id, p_site_id)
   */
  async function getVisitEntry(entryId, opts) {
    opts = opts || {};
    var cleanId = String(entryId || '').trim();
    var accessCode = _getContractStaffAccessCode(opts);
    var siteId = opts.siteId || SITE_ID;

    if (_isRemoteContractRpcActive(opts)) {
      if (!_isStaffAuthorizedLocal(opts)) {
        return { ok: false, error: 'UNAUTHORIZED_STAFF', message: '직원 인증이 필요합니다.' };
      }
      return await _invokeRemoteContractRpc(EntryExitContractAdapter.rpcNames.getEntry, {
        p_access_code: accessCode,
        p_entry_id: cleanId,
        p_site_id: siteId
      }, opts);
    }

    if (!_isStaffAuthorizedLocal(opts)) {
      return { ok: false, error: 'UNAUTHORIZED_STAFF', message: '직원 인증이 필요합니다.' };
    }

    var v_today = getActiveKstDateStr(opts.now);
    var entries = readJsonList(STORAGE_KEYS.VISIT_ENTRIES);
    var found = entries.find(function (e) { return e && e.entry_id === cleanId && (!e.site_id || e.site_id === siteId); });
    if (!found) {
      return { ok: false, error: 'not_found', message: '입장 기록을 찾을 수 없습니다.' };
    }
    var allEntryTickets = readJsonList(STORAGE_KEYS.VISIT_ENTRY_TICKETS);
    return {
      ok: true,
      entry: _formatContractEntryObject(found, allEntryTickets, v_today)
    };
  }

  /**
   * E6: return_visit_wristbands(p_access_code, p_entry_id, p_ticket_ids, p_return_all, p_request_id, p_staff_id, p_site_id)
   * - 일부 반납(p_ticket_ids) 또는 전체 반납(p_return_all=true) 중 하나만 지정.
   * - 이미 반납된 티켓이 하나라도 포함되면 TICKET_ALREADY_RETURNED 로 거부하고 하나도 차감하지 않는다.
   * - 대표 결정(2026-11-03): 이 방문의 입장권 주문 미수금(blocking_orders)만 반납을 차단(UNSETTLED_TICKET_ORDER)하며,
   *   매점 단독 주문은 차단 대상에서 제외한다. 돌려줄 돈(balance < 0)이 있으면 반납·퇴장을 허용하고 refund_followups 및 refund_completed: false 를 반환한다.
   */
  async function returnVisitWristbands(params, opts) {
    params = params || {};
    opts = opts || {};

    var reqId = String(params.request_id || params.p_request_id || '').trim();
    if (_isContractOffline()) {
      return { ok: false, offline: true, retryable: true, pending_server_confirmation: true, status_label: '서버 확인 대기', request_id: reqId || null, error: 'network_error', message: '⏳ [서버 확인 대기] 네트워크 연결이 끊어져 팔찌 반납을 확정할 수 없습니다. 로컬에서 임의 차감하지 않으며, 연결 복구 후 기존 요청 ID로 서버 결과를 확인해 주세요.' };
    }

    var accessCode = params.access_code || _getContractStaffAccessCode(opts);
    var entryId = String(params.entry_id || params.p_entry_id || '').trim();
    var rawTickets = params.ticket_ids !== undefined ? params.ticket_ids : params.p_ticket_ids;
    var returnAll = Boolean(params.return_all != null ? params.return_all : params.p_return_all);
    var staffId = params.staff_id || opts.staffId || 'desk_staff';
    var siteId = params.site_id || opts.siteId || SITE_ID;

    if (_isRemoteContractRpcActive(opts)) {
      if (!_isStaffAuthorizedLocal(opts)) {
        return { ok: false, error: 'UNAUTHORIZED_STAFF', message: '직원 인증이 필요합니다.' };
      }
      return await _invokeRemoteContractRpc(EntryExitContractAdapter.rpcNames.returnWristbands, {
        p_access_code: accessCode,
        p_entry_id: entryId,
        p_ticket_ids: Array.isArray(rawTickets) ? rawTickets : null,
        p_return_all: returnAll,
        p_request_id: reqId,
        p_staff_id: staffId,
        p_site_id: siteId
      }, opts);
    }

    if (!_isStaffAuthorizedLocal(opts)) {
      return { ok: false, error: 'UNAUTHORIZED_STAFF', message: '직원 인증이 필요합니다.' };
    }

    if (reqId.length < 8 || reqId.length > 64) {
      return { ok: false, error: 'REQUEST_ID_REQUIRED', message: '멱등 요청 키(p_request_id, 8~64자)가 필요합니다.' };
    }
    if (!entryId) {
      return { ok: false, error: 'ENTRY_ID_REQUIRED', message: '입장 기록 ID(p_entry_id)가 필요합니다.' };
    }

    var hasTicketList = Array.isArray(rawTickets) && rawTickets.length > 0;
    var sortedTickets = [];
    if (hasTicketList) {
      var seen = {};
      for (var i = 0; i < rawTickets.length; i++) {
        var tStr = String(rawTickets[i] != null ? rawTickets[i] : '').trim();
        if (!tStr || seen[tStr]) {
          return { ok: false, error: 'DUPLICATE_TICKET_IDS', message: '중복이거나 비어 있는 티켓 ID가 포함되어 있습니다.' };
        }
        seen[tStr] = true;
        sortedTickets.push(tStr);
      }
      sortedTickets.sort();
    }

    if (returnAll && hasTicketList) {
      return { ok: false, error: 'RETURN_TARGET_AMBIGUOUS', message: '전체 반납(p_return_all=true)과 개별 티켓 목록(p_ticket_ids)은 동시에 지정할 수 없습니다.' };
    }
    if (!returnAll && !hasTicketList) {
      return { ok: false, error: 'RETURN_TARGET_REQUIRED', message: '반납할 티켓 목록(p_ticket_ids) 또는 전체 반납(p_return_all=true) 중 하나를 지정해야 합니다.' };
    }

    var v_hash = ['return_wristband', siteId, entryId, returnAll ? 'ALL' : sortedTickets.join(',')].join('|');
    var reqLogs = readJsonList(STORAGE_KEYS.VISIT_ENTRY_REQUESTS);
    var prevReq = reqLogs.find(function (r) { return r && r.request_id === reqId && r.action === 'return_wristband'; });
    if (prevReq) {
      if (prevReq.request_hash !== v_hash) {
        return { ok: false, error: 'REQUEST_ID_CONFLICT', message: '같은 요청 키가 다른 반납 요청에 이미 사용되었습니다.' };
      }
      return Object.assign({}, prevReq.response, { replayed: true });
    }

    var nowDate = opts.now ? new Date(opts.now) : new Date();
    var nowIso = nowDate.toISOString();
    var v_today = getActiveKstDateStr(opts.now);

    var entries = readJsonList(STORAGE_KEYS.VISIT_ENTRIES);
    var eIdx = entries.findIndex(function (e) { return e && e.entry_id === entryId && (!e.site_id || e.site_id === siteId); });
    if (eIdx < 0) {
      return { ok: false, error: 'not_found', message: '입장 기록을 찾을 수 없습니다.' };
    }
    var v_entry = entries[eIdx];
    if (v_entry.status === 'cancelled') {
      return { ok: false, error: 'ENTRY_CANCELLED', message: '취소된 입장 기록은 반납 처리할 수 없습니다.' };
    }

    var allEntryTickets = readJsonList(STORAGE_KEYS.VISIT_ENTRY_TICKETS);
    var entryTicketRows = allEntryTickets.filter(function (t) { return t && t.entry_id === entryId; });

    var targetTickets = [];
    if (!returnAll) {
      var entryTicketMap = {};
      entryTicketRows.forEach(function (t) { entryTicketMap[t.ticket_id] = t; });

      for (var k = 0; k < sortedTickets.length; k++) {
        if (!entryTicketMap[sortedTickets[k]]) {
          return { ok: false, error: 'TICKET_NOT_IN_ENTRY', ticket_ids: [sortedTickets[k]], message: '이 입장 기록에 속하지 않는 티켓이 포함되어 있습니다.' };
        }
      }

      var alreadyReturned = sortedTickets.filter(function (tid) {
        return entryTicketMap[tid].status !== 'inside';
      });
      if (alreadyReturned.length > 0) {
        return {
          ok: false,
          error: 'TICKET_ALREADY_RETURNED',
          message: '이미 반납 또는 취소된 팔찌가 포함되어 있어 다시 차감하지 않습니다.',
          already_returned: alreadyReturned,
          entry: _formatContractEntryObject(v_entry, allEntryTickets, v_today)
        };
      }
      targetTickets = sortedTickets.slice();
    } else {
      targetTickets = entryTicketRows
        .filter(function (t) { return t.status === 'inside'; })
        .map(function (t) { return t.ticket_id; })
        .sort();
    }

    // 반납할 팔찌가 있을 때만 입장권 주문 미수금(blocking) 검사 수행
    var v_balances = [];
    if (targetTickets.length > 0) {
      v_balances = _computeVisitTicketOrderBalances(v_entry.consent_id, siteId);
      var v_block = _filterVisitBalanceClass(v_balances, 'blocking');
      if (v_block.length > 0) {
        return {
          ok: false,
          error: 'UNSETTLED_TICKET_ORDER',
          entry_id: entryId,
          blocking_orders: v_block,
          attribution_undeterminable: v_block.some(function (b) { return b && b.attribution === 'undeterminable'; }),
          message: '이 방문의 입장권 주문에 받을 돈이 남아 반납을 반영하지 않았습니다. 결제를 원장에 기록한 뒤 다시 시도해 주세요.'
        };
      }
    }

    if (targetTickets.length === 0) {
      return {
        ok: true,
        entry_id: v_entry.entry_id,
        returned_now: [],
        ticket_count: v_entry.ticket_count,
        inside_count: 0,
        returned_count: v_entry.ticket_count,
        status: v_entry.status,
        exited_at: v_entry.exited_at || null,
        past_business_date: (v_entry.business_date < v_today),
        already_exited: true,
        replayed: false
      };
    }

    var targetMap = {};
    targetTickets.forEach(function (tid) { targetMap[tid] = true; });

    allEntryTickets.forEach(function (t) {
      if (t && t.entry_id === entryId && targetMap[t.ticket_id] && t.status === 'inside') {
        t.status = 'returned';
        t.returned_at = nowIso;
        t.returned_by = staffId;
        t.return_request_id = reqId;
        t.return_kind = 'normal';
        t.updated_at = nowIso;
      }
    });
    try { localStorage.setItem(STORAGE_KEYS.VISIT_ENTRY_TICKETS, JSON.stringify(allEntryTickets)); } catch (e) {}

    // 돌려줄 돈(balance < 0)은 반납을 막지 않으며, 환불 완료로 처리하지 않고 후속 확인(refund_due)을 같은 트랜잭션에서 생성한다.
    var v_followups = _openVisitFollowups(siteId, entryId, v_entry.consent_id, 'return', v_balances, false, staffId, reqId, null, nowIso);

    // 호환 거울 1: ticket_ledger.exited_at
    var allLedger = readJsonList(STORAGE_KEYS.TICKETS);
    allLedger.forEach(function (tl) {
      if (tl && targetMap[tl.ticket_id]) {
        tl.exited_at = tl.exited_at || nowIso;
        tl.return_status = 'returned';
      }
    });
    try { localStorage.setItem(STORAGE_KEYS.TICKETS, JSON.stringify(allLedger)); } catch (e) {}

    var updatedRows = allEntryTickets.filter(function (t) { return t && t.entry_id === entryId; });
    var v_inside = updatedRows.filter(function (t) { return t.status === 'inside'; }).length;
    var v_returned = updatedRows.filter(function (t) { return t.status === 'returned'; }).length;
    var v_total = updatedRows.filter(function (t) { return t.status !== 'cancelled'; }).length;
    var v_new_status = v_total === 0 ? 'cancelled' : (v_inside === 0 ? 'exited' : (v_returned > 0 ? 'partial' : 'inside'));
    var v_exited_at = v_inside === 0 ? (v_entry.exited_at || nowIso) : null;

    v_entry.ticket_count = v_total;
    v_entry.inside_count = v_inside;
    v_entry.returned_count = v_returned;
    v_entry.status = v_new_status;
    v_entry.exited_at = v_exited_at;
    v_entry.updated_at = nowIso;
    entries[eIdx] = v_entry;
    try { localStorage.setItem(STORAGE_KEYS.VISIT_ENTRIES, JSON.stringify(entries)); } catch (e) {}

    // 호환 거울 2: safety_consents
    if (v_entry.consent_id) {
      var consents = readJsonList(STORAGE_KEYS.CONSENTS);
      var cIdx = consents.findIndex(function (c) { return c && c.id === v_entry.consent_id; });
      if (cIdx >= 0) {
        var cRec = consents[cIdx];
        cRec.inside_count = v_inside;
        cRec.returned_count = v_returned;
        cRec.last_return_at = nowIso;
        if (v_inside === 0 && v_entry.business_date === v_today) {
          cRec.exit_at = cRec.exit_at || v_exited_at;
          cRec.gate_status = 'exited';
          var stayMin = Math.max(0, Math.round((new Date(v_exited_at).getTime() - new Date(v_entry.entered_at).getTime()) / 60000));
          cRec.stay_duration_minutes = cRec.stay_duration_minutes != null ? cRec.stay_duration_minutes : stayMin;
        } else if (v_inside > 0) {
          cRec.exit_at = null;
          cRec.gate_status = 'partial_exit';
        }
        consents[cIdx] = cRec;
        try { localStorage.setItem(STORAGE_KEYS.CONSENTS, JSON.stringify(consents)); } catch (e) {}
      }
    }

    var resp = {
      ok: true,
      entry_id: v_entry.entry_id,
      returned_now: targetTickets,
      ticket_count: v_total,
      inside_count: v_inside,
      returned_count: v_returned,
      status: v_new_status,
      exited_at: v_exited_at,
      past_business_date: (v_entry.business_date < v_today),
      already_exited: false,
      replayed: false,
      refund_followups: v_followups,
      refund_completed: v_followups.length > 0 ? false : null
    };

    reqLogs.push({
      request_id: reqId,
      site_id: siteId,
      action: 'return_wristband',
      request_hash: v_hash,
      response: resp,
      created_at: nowIso
    });
    try { localStorage.setItem(STORAGE_KEYS.VISIT_ENTRY_REQUESTS, JSON.stringify(reqLogs)); } catch (e) {}

    return resp;
  }

  /**
   * E7: get_visit_occupancy(p_access_code, p_business_date, p_site_id)
   * - 누적 방문(cumulative_visitors), 반납 퇴장(exited_visitors), 현재 체류(current_inside),
   *   일부 반납 팀(partial_teams), 입장 후 환불 인원(refunded_after_entry_visitors),
   *   대피 퇴장 인원(evacuated_visitors), 미해결 정산 후속 확인(open_followups), 전일 미반납 인원(past_unreturned_visitors) 집계.
   */
  async function getVisitOccupancy(businessDate, opts) {
    opts = opts || {};
    var accessCode = _getContractStaffAccessCode(opts);
    var v_date = businessDate ? String(businessDate).slice(0, 10) : getActiveKstDateStr(opts.now);
    var siteId = opts.siteId || SITE_ID;

    if (_isRemoteContractRpcActive(opts)) {
      if (!_isStaffAuthorizedLocal(opts)) {
        return { ok: false, error: 'UNAUTHORIZED_STAFF', message: '직원 인증이 필요합니다.' };
      }
      return await _invokeRemoteContractRpc(EntryExitContractAdapter.rpcNames.getOccupancy, {
        p_access_code: accessCode,
        p_business_date: v_date,
        p_site_id: siteId
      }, opts);
    }

    if (!_isStaffAuthorizedLocal(opts)) {
      return { ok: false, error: 'UNAUTHORIZED_STAFF', message: '직원 인증이 필요합니다.' };
    }

    var entries = readJsonList(STORAGE_KEYS.VISIT_ENTRIES);
    var allEntryTickets = readJsonList(STORAGE_KEYS.VISIT_ENTRY_TICKETS);
    var followups = readJsonList(STORAGE_KEYS.VISIT_FOLLOWUPS);

    var enteredTeams = 0;
    var partialTeams = 0;
    var exitedTeams = 0;
    var cumulativeVisitors = 0;
    var exitedVisitors = 0;
    var currentInside = 0;
    var pastUnreturnedVisitors = 0;
    var todayEntryIdMap = {};

    entries.forEach(function (e) {
      if (!e || (e.site_id && e.site_id !== siteId)) return;
      if (e.business_date === v_date && e.status !== 'cancelled') {
        enteredTeams++;
        if (e.status === 'partial') partialTeams++;
        if (e.status === 'exited') exitedTeams++;
        cumulativeVisitors += (Number(e.ticket_count) || 0);
        exitedVisitors += (Number(e.returned_count) || 0);
        currentInside += (Number(e.inside_count) || 0);
        todayEntryIdMap[e.entry_id] = true;
      } else if (e.business_date < v_date && (e.status === 'inside' || e.status === 'partial')) {
        pastUnreturnedVisitors += (Number(e.inside_count) || 0);
      }
    });

    var refundedAfterEntry = 0;
    var evacuatedVisitors = 0;
    allEntryTickets.forEach(function (t) {
      if (!t || !todayEntryIdMap[t.entry_id]) return;
      if (t.status === 'cancelled') {
        refundedAfterEntry++;
      }
      if (t.return_kind === 'evacuation') {
        evacuatedVisitors++;
      }
    });

    var openFollowups = followups.filter(function (f) {
      return f && (!f.site_id || f.site_id === siteId) && f.status === 'open';
    }).length;

    return {
      ok: true,
      business_date: v_date,
      entered_teams: enteredTeams,
      partial_teams: partialTeams,
      exited_teams: exitedTeams,
      cumulative_visitors: cumulativeVisitors,
      exited_visitors: exitedVisitors,
      current_inside: currentInside,
      refunded_after_entry_visitors: refundedAfterEntry,
      evacuated_visitors: evacuatedVisitors,
      open_followups: openFollowups,
      past_unreturned_visitors: pastUnreturnedVisitors
    };
  }

  /**
   * E8: get_visit_followups(p_access_code, p_status, p_site_id)
   */
  async function getVisitFollowups(statusOrParams, opts) {
    opts = opts || {};
    var params = {};
    if (statusOrParams && typeof statusOrParams === 'object') {
      params = statusOrParams;
    } else {
      params = { status: statusOrParams !== undefined ? statusOrParams : 'open' };
    }
    var accessCode = params.access_code || _getContractStaffAccessCode(opts);
    var pStatus = params.status !== undefined ? params.status : (params.p_status !== undefined ? params.p_status : 'open');
    var siteId = params.site_id || opts.siteId || SITE_ID;

    if (_isRemoteContractRpcActive(opts)) {
      if (!_isStaffAuthorizedLocal(opts)) {
        return { ok: false, error: 'UNAUTHORIZED_STAFF', message: '직원 인증이 필요합니다.' };
      }
      return await _invokeRemoteContractRpc(EntryExitContractAdapter.rpcNames.getFollowups, {
        p_access_code: accessCode,
        p_status: pStatus,
        p_site_id: siteId
      }, opts);
    }

    if (!_isStaffAuthorizedLocal(opts)) {
      return { ok: false, error: 'UNAUTHORIZED_STAFF', message: '직원 인증이 필요합니다.' };
    }
    if (pStatus !== null && pStatus !== 'open' && pStatus !== 'resolved') {
      return { ok: false, error: 'INVALID_STATUS', message: 'p_status 는 open, resolved 또는 null(전체)입니다.' };
    }

    var followups = readJsonList(STORAGE_KEYS.VISIT_FOLLOWUPS);
    var entries = readJsonList(STORAGE_KEYS.VISIT_ENTRIES);
    var entryMap = {};
    entries.forEach(function (e) { if (e && e.entry_id) entryMap[e.entry_id] = e; });

    var items = followups
      .filter(function (f) {
        if (!f || (f.site_id && f.site_id !== siteId)) return false;
        if (pStatus !== null && f.status !== pStatus) return false;
        if (params.kind && f.kind !== params.kind) return false;
        if (params.source && f.source !== params.source) return false;
        return true;
      })
      .sort(function (a, b) {
        var tDiff = new Date(a.detected_at || 0).getTime() - new Date(b.detected_at || 0).getTime();
        if (tDiff !== 0) return tDiff;
        return String(a.id || a.followup_id || '').localeCompare(String(b.id || b.followup_id || ''));
      })
      .map(function (f) {
        var eRow = entryMap[f.entry_id] || null;
        var qRow = (eRow && eRow.queue_id) ? _findQueueRowById(eRow.queue_id) : null;
        var fmtNum = (eRow && eRow.formatted_number) || (qRow && qRow.formatted_number) || f.formatted_number || null;
        var consentId = f.consent_id || (eRow && eRow.consent_id) || null;
        var curBalances = consentId ? _computeVisitTicketOrderBalances(consentId, siteId) : [];
        var matchedBal = curBalances.find(function (b) { return b && b.order_id === f.order_id; });
        var currentBalance = matchedBal ? Number(matchedBal.balance) : 0;
        return {
          followup_id: f.id || f.followup_id,
          kind: f.kind,
          source: f.source,
          entry_id: f.entry_id,
          formatted_number: fmtNum,
          order_id: f.order_id,
          amount: Number(f.amount_at_detection || 0),
          amount_at_detection: Number(f.amount_at_detection || 0),
          current_balance: currentBalance,
          attribution: f.attribution || 'ticket',
          detected_at: f.detected_at,
          evacuation_id: f.evacuation_id || null,
          status: f.status,
          resolved_at: f.resolved_at || null,
          resolution_note: f.resolution_note || null
        };
      });

    return {
      ok: true,
      items: items
    };
  }

  /**
   * E8: resolve_visit_followup(p_access_code, p_followup_id, p_note, p_request_id, p_staff_id, p_site_id)
   * - 원장(order_items vs order_payments)에서 해당 주문의 balance === 0 일 때만 resolved 로 전환한다.
   */
  async function resolveVisitFollowup(params, opts) {
    params = params || {};
    opts = opts || {};

    var reqId = String(params.request_id || params.p_request_id || '').trim();
    if (_isContractOffline()) {
      return { ok: false, offline: true, retryable: true, pending_server_confirmation: true, status_label: '서버 확인 대기', request_id: reqId || null, error: 'network_error', message: '⏳ [서버 확인 대기] 네트워크 연결이 끊어져 정산 후속 확인 처리를 확정할 수 없습니다.' };
    }

    var accessCode = params.access_code || _getContractStaffAccessCode(opts);
    var followupId = String(params.followup_id || params.p_followup_id || '').trim();
    var note = params.note != null ? String(params.note) : (params.p_note != null ? String(params.p_note) : null);
    var staffId = params.staff_id || opts.staffId || 'desk_staff';
    var siteId = params.site_id || opts.siteId || SITE_ID;

    if (_isRemoteContractRpcActive(opts)) {
      if (!_isStaffAuthorizedLocal(opts)) {
        return { ok: false, error: 'UNAUTHORIZED_STAFF', message: '직원 인증이 필요합니다.' };
      }
      return await _invokeRemoteContractRpc(EntryExitContractAdapter.rpcNames.resolveFollowup, {
        p_access_code: accessCode,
        p_followup_id: followupId,
        p_note: note,
        p_request_id: reqId,
        p_staff_id: staffId,
        p_site_id: siteId
      }, opts);
    }

    if (!_isStaffAuthorizedLocal(opts)) {
      return { ok: false, error: 'UNAUTHORIZED_STAFF', message: '직원 인증이 필요합니다.' };
    }
    if (reqId.length < 8 || reqId.length > 64) {
      return { ok: false, error: 'REQUEST_ID_REQUIRED', message: '요청 번호(request_id, 8~64자)가 필요합니다.' };
    }

    var v_hash = ['resolve_visit_followup', siteId, followupId].join('|');
    var reqLogs = readJsonList(STORAGE_KEYS.VISIT_ENTRY_REQUESTS);
    var prevReq = reqLogs.find(function (r) { return r && r.request_id === reqId && r.action === 'resolve_visit_followup'; });
    if (prevReq) {
      if (prevReq.request_hash !== v_hash) {
        return { ok: false, error: 'REQUEST_ID_CONFLICT', message: '같은 요청 번호가 다른 동작이나 다른 입력에 이미 쓰였습니다.' };
      }
      return Object.assign({}, prevReq.response, { replayed: true });
    }

    var followups = readJsonList(STORAGE_KEYS.VISIT_FOLLOWUPS);
    var fIdx = followups.findIndex(function (f) {
      return f && (f.id === followupId || f.followup_id === followupId) && (!f.site_id || f.site_id === siteId);
    });
    if (fIdx < 0) {
      return { ok: false, error: 'not_found', message: '후속 확인 건을 찾을 수 없습니다.' };
    }
    var v_f = followups[fIdx];
    if (v_f.status === 'resolved') {
      return { ok: false, error: 'FOLLOWUP_ALREADY_RESOLVED', resolved_at: v_f.resolved_at };
    }

    var entries = readJsonList(STORAGE_KEYS.VISIT_ENTRIES);
    var eRow = entries.find(function (e) { return e && e.entry_id === v_f.entry_id; });
    var consentId = v_f.consent_id || (eRow && eRow.consent_id) || null;
    var curBalances = consentId ? _computeVisitTicketOrderBalances(consentId, siteId) : [];
    var matchedBal = curBalances.find(function (b) { return b && b.order_id === v_f.order_id; });
    var v_balance = matchedBal ? Number(matchedBal.balance) : 0;

    if (v_balance !== 0) {
      return {
        ok: false,
        error: 'FOLLOWUP_LEDGER_NOT_SETTLED',
        current_balance: v_balance,
        message: '원장의 품목 금액과 결제가 아직 맞지 않습니다. 환불·결제를 원장에 기록한 뒤 처리해 주세요.'
      };
    }

    var nowIso = (opts.now ? new Date(opts.now) : new Date()).toISOString();
    v_f.status = 'resolved';
    v_f.resolved_at = nowIso;
    v_f.resolved_by = staffId;
    v_f.resolution_note = note ? String(note).slice(0, 500) : null;
    v_f.resolve_request_id = reqId;
    followups[fIdx] = v_f;
    try { localStorage.setItem(STORAGE_KEYS.VISIT_FOLLOWUPS, JSON.stringify(followups)); } catch (e) {}

    var resp = {
      ok: true,
      followup_id: followupId,
      status: 'resolved',
      resolved_at: nowIso,
      current_balance: 0,
      replayed: false
    };
    reqLogs.push({
      request_id: reqId,
      site_id: siteId,
      action: 'resolve_visit_followup',
      request_hash: v_hash,
      response: resp,
      created_at: nowIso
    });
    try { localStorage.setItem(STORAGE_KEYS.VISIT_ENTRY_REQUESTS, JSON.stringify(reqLogs)); } catch (e) {}
    return resp;
  }

  /**
   * E9: record_emergency_evacuation(p_access_code, p_occurred_at, p_reason, p_request_id, p_staff_id, p_site_id)
   * - 비상시에는 입력·정산·팔찌 확인 없이 즉시 대피하고, 안전 확보 후 직원이 사후 기록 및 인원 대조를 수행한다.
   * - 정산·안전점검 인터록과 독립이다.
   */
  async function recordEmergencyEvacuation(params, opts) {
    params = params || {};
    opts = opts || {};

    var reqId = String(params.request_id || params.p_request_id || '').trim();
    if (_isContractOffline()) {
      return { ok: false, offline: true, retryable: true, pending_server_confirmation: true, status_label: '서버 확인 대기', request_id: reqId || null, error: 'network_error', message: '⏳ [서버 확인 대기] 네트워크 연결이 끊어져 비상 대피 사후 기록을 확정할 수 없습니다.' };
    }

    var accessCode = params.access_code || _getContractStaffAccessCode(opts);
    var occurredAtRaw = params.occurred_at || params.p_occurred_at || null;
    var reason = params.reason != null ? String(params.reason).trim() : (params.p_reason != null ? String(params.p_reason).trim() : '');
    var staffId = params.staff_id || opts.staffId || 'desk_staff';
    var siteId = params.site_id || opts.siteId || SITE_ID;

    if (_isRemoteContractRpcActive(opts)) {
      if (!_isStaffAuthorizedLocal(opts)) {
        return { ok: false, error: 'UNAUTHORIZED_STAFF', message: '직원 인증이 필요합니다.' };
      }
      return await _invokeRemoteContractRpc(EntryExitContractAdapter.rpcNames.recordEvacuation, {
        p_access_code: accessCode,
        p_occurred_at: occurredAtRaw,
        p_reason: reason,
        p_request_id: reqId,
        p_staff_id: staffId,
        p_site_id: siteId
      }, opts);
    }

    if (!_isStaffAuthorizedLocal(opts)) {
      return { ok: false, error: 'UNAUTHORIZED_STAFF', message: '직원 인증이 필요합니다.' };
    }
    if (reqId.length < 8 || reqId.length > 64) {
      return { ok: false, error: 'REQUEST_ID_REQUIRED', message: '요청 번호(request_id, 8~64자)가 필요합니다.' };
    }
    if (!reason) {
      return { ok: false, error: 'REASON_REQUIRED', message: '대피 사유를 입력해 주세요.' };
    }

    var nowDate = opts.now ? new Date(opts.now) : new Date();
    var nowMs = nowDate.getTime();
    var nowIso = nowDate.toISOString();
    var v_today = getActiveKstDateStr(opts.now);

    var occDate = occurredAtRaw ? new Date(occurredAtRaw) : null;
    if (!occDate || isNaN(occDate.getTime()) || occDate.getTime() > (nowMs + 60 * 1000) || occDate.getTime() < (nowMs - 24 * 3600 * 1000)) {
      return { ok: false, error: 'OCCURRED_AT_OUT_OF_RANGE', message: '대피 시각은 지난 24시간 안이어야 합니다.' };
    }
    var occurredIso = occDate.toISOString();
    var occMs = occDate.getTime();

    var v_hash = ['record_emergency_evacuation', siteId, occurredIso, reason].join('|');
    var reqLogs = readJsonList(STORAGE_KEYS.VISIT_ENTRY_REQUESTS);
    var prevReq = reqLogs.find(function (r) { return r && r.request_id === reqId && r.action === 'record_emergency_evacuation'; });
    if (prevReq) {
      if (prevReq.request_hash !== v_hash) {
        return { ok: false, error: 'REQUEST_ID_CONFLICT', message: '같은 요청 번호가 다른 동작이나 다른 입력에 이미 쓰였습니다.' };
      }
      return Object.assign({}, prevReq.response, { replayed: true });
    }

    var evacuations = readJsonList(STORAGE_KEYS.VISIT_EVACUATIONS);
    var existingEv = evacuations.find(function (ev) {
      return ev && (!ev.site_id || ev.site_id === siteId) && new Date(ev.occurred_at).getTime() === occMs;
    });
    if (existingEv) {
      return {
        ok: true,
        evacuation_id: existingEv.id || existingEv.evacuation_id,
        occurred_at: existingEv.occurred_at,
        recorded_at: existingEv.recorded_at,
        inside_at_event: {
          teams: Number(existingEv.inside_teams || (existingEv.inside_at_event && existingEv.inside_at_event.teams) || 0),
          visitors: Number(existingEv.inside_visitors || (existingEv.inside_at_event && existingEv.inside_at_event.visitors) || 0)
        },
        closed_now_visitors: 0,
        returned_after_event_visitors: Number(existingEv.returned_after_event_visitors || 0),
        followups: existingEv.followups || [],
        already_recorded: true,
        replayed: false
      };
    }

    var entries = readJsonList(STORAGE_KEYS.VISIT_ENTRIES);
    var allEntryTickets = readJsonList(STORAGE_KEYS.VISIT_ENTRY_TICKETS);
    var entryMap = {};
    entries.forEach(function (e) { if (e && e.entry_id) entryMap[e.entry_id] = e; });

    // 대피 시점 체류 명단 스냅숏: entered_at <= occurred_at 이고 (미반납이거나 returned_at > occurred_at)
    var snapshotByEntry = {};
    var returnedAfterCount = 0;
    allEntryTickets.forEach(function (t) {
      if (!t || (t.site_id && t.site_id !== siteId) || t.status === 'cancelled') return;
      var eRow = entryMap[t.entry_id];
      if (!eRow || eRow.status === 'cancelled') return;
      var entMs = new Date(t.entered_at || eRow.entered_at || 0).getTime();
      if (entMs > occMs) return;
      var retMs = t.returned_at ? new Date(t.returned_at).getTime() : null;
      if (retMs === null || retMs > occMs) {
        if (!snapshotByEntry[t.entry_id]) {
          snapshotByEntry[t.entry_id] = {
            entry_id: t.entry_id,
            formatted_number: eRow.formatted_number || ('#' + String(eRow.queue_number || 0).padStart(3, '0')),
            business_date: eRow.business_date,
            inside_at_event: 0
          };
        }
        snapshotByEntry[t.entry_id].inside_at_event++;
        if (retMs !== null && retMs > occMs) {
          returnedAfterCount++;
        }
      }
    });

    var snapshotList = Object.keys(snapshotByEntry).sort().map(function (eid) { return snapshotByEntry[eid]; });
    var v_teams = snapshotList.length;
    var v_visitors = snapshotList.reduce(function (s, x) { return s + x.inside_at_event; }, 0);
    var v_id = 'vx_' + fnv1a(siteId + ':' + occurredIso) + '_' + Math.random().toString(36).slice(2, 8);

    // 아직 닫히지 않은 티켓(returned_at IS NULL && entered_at <= occurred_at)을 return_kind='evacuation' 으로 닫는다
    var affectedEntries = {};
    var closedTicketMap = {};
    allEntryTickets.forEach(function (t) {
      if (!t || (t.site_id && t.site_id !== siteId) || t.status === 'cancelled') return;
      var eRow = entryMap[t.entry_id];
      if (!eRow || eRow.status === 'cancelled') return;
      var entMs = new Date(t.entered_at || eRow.entered_at || 0).getTime();
      if (!t.returned_at && t.status === 'inside' && entMs <= occMs) {
        t.status = 'returned';
        t.returned_at = occurredIso;
        t.return_kind = 'evacuation';
        t.evacuation_id = v_id;
        t.returned_by = staffId;
        t.return_request_id = reqId;
        t.updated_at = nowIso;
        affectedEntries[t.entry_id] = (affectedEntries[t.entry_id] || 0) + 1;
        closedTicketMap[t.ticket_id] = true;
      }
    });
    try { localStorage.setItem(STORAGE_KEYS.VISIT_ENTRY_TICKETS, JSON.stringify(allEntryTickets)); } catch (e) {}

    // 호환 거울: ticket_ledger
    if (Object.keys(closedTicketMap).length > 0) {
      var allLedger = readJsonList(STORAGE_KEYS.TICKETS);
      allLedger.forEach(function (tl) {
        if (tl && closedTicketMap[tl.ticket_id]) {
          tl.exited_at = tl.exited_at || occurredIso;
          tl.return_status = 'returned';
        }
      });
      try { localStorage.setItem(STORAGE_KEYS.TICKETS, JSON.stringify(allLedger)); } catch (e) {}
    }

    var consents = readJsonList(STORAGE_KEYS.CONSENTS);
    var v_closed = 0;
    var v_followups = [];

    Object.keys(affectedEntries).sort().forEach(function (eid) {
      v_closed += affectedEntries[eid];
      var eIdx = entries.findIndex(function (e) { return e && e.entry_id === eid; });
      if (eIdx < 0) return;
      var v_entry = entries[eIdx];
      var eTickets = allEntryTickets.filter(function (t) { return t && t.entry_id === eid && t.status !== 'cancelled'; });
      var remInside = eTickets.filter(function (t) { return !t.returned_at && t.status === 'inside'; }).length;
      var retCount = eTickets.filter(function (t) { return Boolean(t.returned_at) || t.status === 'returned'; }).length;
      var maxRetIso = occurredIso;
      eTickets.forEach(function (t) {
        if (t.returned_at && new Date(t.returned_at).getTime() > new Date(maxRetIso).getTime()) {
          maxRetIso = t.returned_at;
        }
      });
      v_entry.inside_count = remInside;
      v_entry.returned_count = retCount;
      v_entry.status = remInside === 0 ? 'exited' : 'partial';
      v_entry.exited_at = remInside === 0 ? maxRetIso : null;
      v_entry.updated_at = nowIso;
      entries[eIdx] = v_entry;

      if (v_entry.consent_id) {
        var cIdx = consents.findIndex(function (c) { return c && c.id === v_entry.consent_id; });
        if (cIdx >= 0) {
          var cRec = consents[cIdx];
          cRec.inside_count = remInside;
          cRec.returned_count = retCount;
          if (remInside === 0 && !cRec.exit_at && (cRec.created_date || cRec.createdDate || v_today) === v_today) {
            cRec.exit_at = occurredIso;
            cRec.gate_status = 'exited';
            var stayMin = Math.max(0, Math.round((occMs - new Date(v_entry.entered_at).getTime()) / 60000));
            cRec.stay_duration_minutes = stayMin;
          }
          consents[cIdx] = cRec;
        }
        // 정산과 독립: 받을 돈·돌려줄 돈 모두 막지 않고 후속 확인으로 남긴다
        var bals = _computeVisitTicketOrderBalances(v_entry.consent_id, siteId);
        var fCreated = _openVisitFollowups(siteId, eid, v_entry.consent_id, 'evacuation', bals, true, staffId, reqId, v_id, nowIso);
        v_followups = v_followups.concat(fCreated);
      }
    });

    try { localStorage.setItem(STORAGE_KEYS.VISIT_ENTRIES, JSON.stringify(entries)); } catch (e) {}
    try { localStorage.setItem(STORAGE_KEYS.CONSENTS, JSON.stringify(consents)); } catch (e) {}

    var newEvRow = {
      id: v_id,
      evacuation_id: v_id,
      site_id: siteId,
      occurred_at: occurredIso,
      recorded_at: nowIso,
      reason: reason,
      recorded_by: staffId,
      request_id: reqId,
      inside_teams: v_teams,
      inside_visitors: v_visitors,
      closed_visitors: v_closed,
      returned_after_event_visitors: returnedAfterCount,
      snapshot: snapshotList,
      followups: v_followups
    };
    evacuations.unshift(newEvRow);
    try { localStorage.setItem(STORAGE_KEYS.VISIT_EVACUATIONS, JSON.stringify(evacuations)); } catch (e) {}

    var resp = {
      ok: true,
      evacuation_id: v_id,
      occurred_at: occurredIso,
      recorded_at: nowIso,
      inside_at_event: { teams: v_teams, visitors: v_visitors },
      closed_now_visitors: v_closed,
      returned_after_event_visitors: returnedAfterCount,
      followups: v_followups,
      already_recorded: false,
      replayed: false
    };

    reqLogs.push({
      request_id: reqId,
      site_id: siteId,
      action: 'record_emergency_evacuation',
      request_hash: v_hash,
      response: resp,
      created_at: nowIso
    });
    try { localStorage.setItem(STORAGE_KEYS.VISIT_ENTRY_REQUESTS, JSON.stringify(reqLogs)); } catch (e) {}
    return resp;
  }

  /**
   * E9: get_visit_evacuation(p_access_code, p_evacuation_id, p_site_id)
   */
  async function getVisitEvacuation(evacuationId, opts) {
    opts = opts || {};
    var cleanId = String(evacuationId || '').trim();
    var accessCode = _getContractStaffAccessCode(opts);
    var siteId = opts.siteId || SITE_ID;

    if (_isRemoteContractRpcActive(opts)) {
      if (!_isStaffAuthorizedLocal(opts)) {
        return { ok: false, error: 'UNAUTHORIZED_STAFF', message: '직원 인증이 필요합니다.' };
      }
      return await _invokeRemoteContractRpc(EntryExitContractAdapter.rpcNames.getEvacuation, {
        p_access_code: accessCode,
        p_evacuation_id: cleanId,
        p_site_id: siteId
      }, opts);
    }

    if (!_isStaffAuthorizedLocal(opts)) {
      return { ok: false, error: 'UNAUTHORIZED_STAFF', message: '직원 인증이 필요합니다.' };
    }

    var evacuations = readJsonList(STORAGE_KEYS.VISIT_EVACUATIONS);
    var v = evacuations.find(function (ev) {
      return ev && (ev.id === cleanId || ev.evacuation_id === cleanId) && (!ev.site_id || ev.site_id === siteId);
    });
    if (!v) {
      return { ok: false, error: 'not_found' };
    }
    return {
      ok: true,
      evacuation_id: v.id || v.evacuation_id,
      occurred_at: v.occurred_at,
      recorded_at: v.recorded_at,
      reason: v.reason,
      recorded_by: v.recorded_by,
      inside_at_event: {
        teams: Number(v.inside_teams || (v.inside_at_event && v.inside_at_event.teams) || 0),
        visitors: Number(v.inside_visitors || (v.inside_at_event && v.inside_at_event.visitors) || 0)
      },
      closed_visitors: Number(v.closed_visitors != null ? v.closed_visitors : v.closed_now_visitors || 0),
      returned_after_event_visitors: Number(v.returned_after_event_visitors || 0),
      snapshot: v.snapshot || [],
      followups: v.followups || []
    };
  }

  /**
   * E10: get_queue_call_notifications(p_access_code, p_queue_id, p_site_id)
   */
  async function getQueueCallNotifications(queueId, opts) {
    opts = opts || {};
    var accessCode = _getContractStaffAccessCode(opts);
    var cleanQId = String(queueId || '').trim();
    var siteId = opts.siteId || SITE_ID;

    if (_isRemoteContractRpcActive(opts)) {
      if (!_isStaffAuthorizedLocal(opts)) {
        return { ok: false, error: 'UNAUTHORIZED_STAFF', message: '직원 인증이 필요합니다.' };
      }
      return await _invokeRemoteContractRpc(EntryExitContractAdapter.rpcNames.getCallNotifications, {
        p_access_code: accessCode,
        p_queue_id: cleanQId,
        p_site_id: siteId
      }, opts);
    }

    if (!_isStaffAuthorizedLocal(opts)) {
      return { ok: false, error: 'UNAUTHORIZED_STAFF', message: '직원 인증이 필요합니다.' };
    }

    var allNotifs = readJsonList(STORAGE_KEYS.QUEUE_CALL_NOTIFICATIONS);
    var items = allNotifs
      .filter(function (n) { return n && (!n.site_id || n.site_id === siteId) && n.queue_id === cleanQId; })
      .sort(function (a, b) { return new Date(b.called_at || 0).getTime() - new Date(a.called_at || 0).getTime(); })
      .slice(0, 10)
      .map(function (n) {
        return {
          notification_id: n.notification_id,
          called_at: n.called_at,
          status: n.status,
          suppress_reason: n.suppress_reason || null,
          attempts: Number(n.attempts) || 0,
          updated_at: n.updated_at || n.called_at,
          last_error_code: n.last_error_code || null
        };
      });

    return {
      ok: true,
      items: items
    };
  }

  /* ---------- 4-6-5. 고객 뒷번호 4자리 확인 및 팔찌 반납·퇴장 엔진 (BEN-ENTRY-01) ---------- */
  function extractPhoneLast4(phoneStr) {
    var digits = String(phoneStr || '').replace(/[^0-9]/g, '');
    return digits.length >= 4 ? digits.slice(-4) : digits;
  }

  function findQueueTicketForConsent(consent, dateStr) {
    if (!consent) return null;
    try {
      var qList = readJsonList('bongplay_queue_tickets_v1');
      var day = dateStr || consent.created_date || consent.createdDate || '';
      var found = qList.find(function (q) {
        if (!q) return false;
        if (consent.queue_id && q.id === consent.queue_id) return true;
        if (consent.id && q.consent_id === consent.id) return true;
        if (consent.passCode && q.pass_code === consent.passCode && (!day || q.queue_date === day)) return true;
        return false;
      });
      return found || null;
    } catch (e) {
      return null;
    }
  }

  function formatQueueBadge(consent, dateStr) {
    if (!consent) return '-';
    if (consent.queue_number && Number(consent.queue_number) > 0) {
      return '#' + String(consent.queue_number).padStart(3, '0');
    }
    var qt = findQueueTicketForConsent(consent, dateStr);
    if (qt && qt.queue_number) {
      return '#' + String(qt.queue_number).padStart(3, '0');
    }
    return consent.passCode || consent.pass_code || '-';
  }

  // 매표소 고객용 키패드: 뒷번호 4자리로 대기/호출 중인 팀 검색 (동번호 중복 팀 구분 지원)
  function findWaitingTeamsByPhoneLast4(last4, dateStr, preferredConsentId) {
    var clean4 = String(last4 || '').replace(/[^0-9]/g, '');
    if (clean4.length !== 4) {
      return { ok: false, error: 'INVALID_PIN', message: '휴대전화 뒤 4자리를 정확히 입력해 주세요.', candidates: [] };
    }
    if (!dateStr) {
      var now = new Date();
      dateStr = new Date(now.getTime() + 9 * 3600000).toISOString().slice(0, 10);
    }
    var consents = readJsonList('bongplay_safety_consents');
    var matches = consents.filter(function (c) {
      if (!c || c.status === 'cancelled' || c.status === 'refunded') return false;
      if (c.isIssued || c.is_issued) return false;
      var day = c.created_date || c.createdDate || (c.arrival_at || '').slice(0, 10);
      if (day !== dateStr) return false;
      var p4 = extractPhoneLast4(c.guardianPhone || c.guardian_phone || c.phone);
      return p4 === clean4;
    });

    var candidates = matches.map(function (c) {
      var qt = findQueueTicketForConsent(c, dateStr);
      var qNum = (c.queue_number && Number(c.queue_number)) || (qt && Number(qt.queue_number)) || 9999;
      var qLabel = qNum < 9999 ? ('#' + String(qNum).padStart(3, '0')) : (c.passCode || c.pass_code || '대기');
      var comp = getPartyComposition(c);
      var isCalled = Boolean((qt && qt.status === 'called') || (preferredConsentId && c.id === preferredConsentId));
      return {
        consent_id: c.id,
        visit_id: c.visit_id || c.id,
        pass_code: c.passCode || c.pass_code || '',
        queue_number: qNum < 9999 ? qNum : null,
        queue_label: qLabel,
        formatted_queue_number: qLabel,
        counter_name: (qt && qt.counter_name) || '1번 창구',
        is_called: isCalled,
        guardian_name: c.guardianName || c.guardian_name || '고객',
        guardian_masked: maskGuardianName(c.guardianName || c.guardian_name || '고객'),
        phone_last4: clean4,
        party_total: comp.total,
        party_adults: comp.adults,
        party_kids: comp.kids,
        party_label: formatParty(comp, true),
        party_text: formatParty(comp, true),
        arrival_time: localHm(c.arrival_at || c.created_at) || '-',
        residence: c.residence || '',
        raw: c
      };
    });

    candidates.sort(function (a, b) {
      if (preferredConsentId) {
        if (a.consent_id === preferredConsentId && b.consent_id !== preferredConsentId) return -1;
        if (b.consent_id === preferredConsentId && a.consent_id !== preferredConsentId) return 1;
      }
      if (a.is_called !== b.is_called) return a.is_called ? -1 : 1;
      var qa = a.queue_number != null ? a.queue_number : 9999;
      var qb = b.queue_number != null ? b.queue_number : 9999;
      if (qa !== qb) return qa - qb;
      return String(a.arrival_time).localeCompare(String(b.arrival_time));
    });

    return {
      ok: candidates.length > 0,
      isDuplicate: candidates.length > 1,
      candidates: candidates,
      matches: candidates,
      message: candidates.length === 0
        ? '입력하신 뒷번호(' + clean4 + ')로 접수된 대기 팀이 없습니다.'
        : (candidates.length > 1
            ? '동일한 뒷번호(' + clean4 + ') 대기 팀이 ' + candidates.length + '팀 있습니다. 대기번호를 선택해 주세요.'
            : '접수 확인이 완료되었습니다.')
    };
  }

  function maskGuardianName(name) {
    var s = String(name || '').trim();
    if (!s) return '고객';
    if (s.length <= 1) return s;
    if (s.length === 2) return s[0] + '*';
    return s[0] + '*' + s.slice(2);
  }

  // 팀별 팔찌(티켓) 목록 구성 — 계약 원장(visit_entry_tickets) 최우선, 이어서 ticket_ledger, 폴백 슬롯 순
  function getConsentWristbandTickets(consent) {
    if (!consent) return [];
    var cId = consent.id || consent.consent_id || null;
    var eId = consent.entry_id || (String(cId || '').indexOf('ve_') === 0 ? cId : null);

    var allEntries = readJsonList(STORAGE_KEYS.VISIT_ENTRIES);
    var matchedVe = allEntries.find(function (ve) {
      if (!ve || ve.status === 'cancelled') return false;
      if (eId && ve.entry_id === eId) return true;
      if (cId && (ve.consent_id === cId || ve.entry_id === cId)) return true;
      return false;
    });

    if (matchedVe) {
      var allVeTickets = readJsonList(STORAGE_KEYS.VISIT_ENTRY_TICKETS);
      var veLinked = allVeTickets.filter(function (vt) {
        return vt && vt.entry_id === matchedVe.entry_id && vt.status !== 'cancelled';
      }).sort(function (a, b) {
        return String(a.ticket_id || '').localeCompare(String(b.ticket_id || ''));
      });

      if (veLinked.length > 0) {
        return veLinked.map(function (vt, idx) {
          var returned = vt.status === 'returned' || Boolean(vt.returned_at) || matchedVe.status === 'exited';
          var pId = String(vt.product_id || '');
          var pName = String(vt.product_name || '');
          var tType = (pId === 'tkt_guardian' || pName.indexOf('보호자') !== -1 || pName.indexOf('성인') !== -1)
            ? 'adult'
            : ((pId === 'tkt_infant_free' || pName.indexOf('영유아') !== -1) ? 'infant' : 'child');
          var roleLabel = tType === 'adult' ? '보호자' : (tType === 'infant' ? '영유아' : '어린이');
          return {
            ticket_id: vt.ticket_id,
            entry_id: matchedVe.entry_id,
            consent_id: cId || matchedVe.consent_id || matchedVe.entry_id,
            role: tType,
            ticket_type: tType,
            product_id: pId || (tType === 'adult' ? 'tkt_guardian' : 'tkt_allday'),
            product_name: pName || (roleLabel + ' 입장권'),
            label: (roleLabel + ' #' + (idx + 1)) + (pName ? ' · ' + pName : ''),
            return_status: returned ? 'returned' : 'inside',
            checked_in_at: vt.entered_at || matchedVe.entered_at || consent.entry_at || null,
            exited_at: vt.returned_at || (returned ? (matchedVe.exited_at || consent.exit_at || null) : null)
          };
        });
      }
    }

    if (!cId) return [];
    var allTickets = readJsonList(STORAGE_KEYS.TICKETS);
    var linked = allTickets.filter(function (t) {
      return t && t.consent_id === cId && t.status !== 'cancelled';
    });
    var comp = getPartyComposition(consent);
    if (linked.length === comp.total && comp.total > 0) {
      return linked.map(function (t, idx) {
        var returned = t.return_status === 'returned' || !!t.exited_at || !!consent.exit_at;
        var roleLabel = t.ticket_type === 'adult' ? '보호자' : (t.ticket_type === 'infant' ? '영유아' : '어린이');
        return {
          ticket_id: t.ticket_id || (cId + '_tkt_' + (idx + 1)),
          consent_id: cId,
          role: t.ticket_type || 'child',
          ticket_type: t.ticket_type || 'child',
          product_id: t.product_id || '',
          product_name: t.product_name || (roleLabel + ' 입장권'),
          label: (t.holder_label || (roleLabel + ' #' + (idx + 1))) + (t.product_name ? ' · ' + t.product_name : ''),
          return_status: returned ? 'returned' : 'inside',
          checked_in_at: t.checked_in_at || consent.entry_at || consent.ticket_issued_at || null,
          exited_at: t.exited_at || (returned ? consent.exit_at : null)
        };
      });
    }

    // 폴백: 인원 구성 기준으로 슬롯 구성
    var slots = [];
    var st = getConsentInsideState(consent, allTickets);
    var alreadyRet = st.returnedCount;
    var idxCounter = 0;
    for (var k = 0; k < comp.kids; k++) {
      idxCounter++;
      var isRetK = idxCounter <= alreadyRet || !!consent.exit_at;
      slots.push({
        ticket_id: cId + '_slot_' + idxCounter,
        consent_id: cId,
        role: 'child',
        ticket_type: 'child',
        product_id: 'tkt_child',
        product_name: '어린이 #' + (k + 1),
        label: '어린이 #' + (k + 1),
        return_status: isRetK ? 'returned' : 'inside',
        checked_in_at: consent.entry_at || consent.ticket_issued_at || null,
        exited_at: isRetK ? (consent.last_return_at || consent.exit_at || null) : null
      });
    }
    for (var a = 0; a < comp.adults; a++) {
      idxCounter++;
      var isRetA = idxCounter <= alreadyRet || !!consent.exit_at;
      slots.push({
        ticket_id: cId + '_slot_' + idxCounter,
        consent_id: cId,
        role: 'adult',
        ticket_type: 'adult',
        product_id: 'tkt_guardian',
        product_name: '보호자 #' + (a + 1),
        label: '보호자 #' + (a + 1),
        return_status: isRetA ? 'returned' : 'inside',
        checked_in_at: consent.entry_at || consent.ticket_issued_at || null,
        exited_at: isRetA ? (consent.last_return_at || consent.exit_at || null) : null
      });
    }
    return slots;
  }

  // 미정산 내역 조회 및 관리 (반납 시 입장권 미수금 확인 및 환불 잔액 구분용 — 대표 최종 결정 반영)
  // 1) 일반 반납에서 차단하는 것은 해당 방문의 입장권 주문 미수금(blocking_orders) 및 수동 입장권 미정산으로 한정한다.
  // 2) 매점 단독 주문(입장권 품목이 없는 주문)은 설령 방문 ID(consent_id/visit_id)가 연결돼 있어도 반납 차단에서 제외한다.
  // 3) 환불 잔액(balance < 0, refund_due)은 반납을 차단하지 않으며 퇴장 후 정산 후속 확인(refund_due)으로 남긴다.
  var UNSETTLED_KEY = 'bongplay_unsettled_charges_v1';
  function getUnsettledForConsent(consent) {
    if (!consent) {
      return {
        hasUnsettled: false,
        amount: 0,
        manualAmount: 0,
        note: '',
        items: [],
        settlement: { return_blocked: false, blocking_orders: [], refund_due: [], open_followups: [] },
        blocking_orders: [],
        refund_due: [],
        hasRefundDue: false,
        refundAmount: 0,
        open_followups: [],
        message: '미정산 없음 (0원)'
      };
    }
    var cId = consent.id || consent.consent_id;
    var vId = consent.visit_id || cId;
    var eId = consent.entry_id || null;
    var items = [];
    var totalUnsettled = 0;
    var manualUnsettled = 0;

    if (Number(consent.unsettled_amount) > 0) {
      var amt0 = Number(consent.unsettled_amount);
      totalUnsettled += amt0;
      manualUnsettled += amt0;
      items.push({ id: 'consent_unsettled', label: consent.unsettled_memo || '현장 입장권 미정산 요금', amount: amt0, kind: 'manual' });
    }

    try {
      var list = readJsonList(UNSETTLED_KEY);
      list.forEach(function (u) {
        if (!u || u.status === 'settled' || u.status === 'cancelled') return;
        if (u.consent_id === cId || (vId && u.visit_id === vId)) {
          var a = Number(u.amount) || 0;
          if (a > 0) {
            totalUnsettled += a;
            manualUnsettled += a;
            items.push({ id: u.id, label: u.memo || '현장 추가 정산 확인', amount: a, kind: 'manual' });
          }
        }
      });
    } catch (e) {}

    var settlement = _computeVisitSettlementSummary(cId, eId, SITE_ID);
    var blockingOrders = Array.isArray(settlement.blocking_orders) ? settlement.blocking_orders : [];
    var refundDue = Array.isArray(settlement.refund_due) ? settlement.refund_due : [];
    var allFollowups = readJsonList(STORAGE_KEYS.VISIT_FOLLOWUPS);
    var openFollowups = allFollowups.filter(function (f) {
      return f && f.status === 'open' && ((eId && f.entry_id === eId) || (cId && f.consent_id === cId));
    }).map(function (f) {
      return {
        followup_id: f.id || f.followup_id,
        kind: f.kind,
        source: f.source,
        order_id: f.order_id,
        amount: Number(f.amount_at_detection || f.amount || 0),
        attribution: f.attribution
      };
    });
    var countedOrderMap = {};

    blockingOrders.forEach(function (bo) {
      var bal = Math.max(0, Number(bo.balance) || 0);
      if (bal > 0) {
        countedOrderMap[bo.order_id] = true;
        totalUnsettled += bal;
        items.push({
          id: bo.order_id,
          order_id: bo.order_id,
          label: '입장권 주문 미수금 (' + bo.order_id + ')',
          amount: bal,
          attribution: bo.attribution,
          kind: 'ticket_order'
        });
      }
    });

    try {
      var orders = readJsonList(STORAGE_KEYS.ORDER_ITEMS);
      orders.forEach(function (o) {
        if (!o || countedOrderMap[o.order_id] || o.sales_channel === 'pos_kiosk') return;
        var cat = String(o.product_category || o.category || '');
        if (cat !== 'ticket') return; // 매점·식음료·키오스크 등 비입장권 품목은 반납 차단에서 제외
        if ((o.consent_id === cId || (vId && o.visit_id === vId)) && (o.status === 'unpaid' || o.status === 'pending_payment')) {
          var a2 = Number(o.paid_amount != null ? o.paid_amount : o.total_price) || 0;
          if (a2 > 0) {
            totalUnsettled += a2;
            items.push({ id: o.id || o.item_id, order_id: o.order_id, label: (o.product_name || '미결제 입장권') + '×' + (o.quantity || 1), amount: a2, kind: 'ticket_item' });
          }
        }
      });
    } catch (e) {}

    var refundAmount = refundDue.reduce(function (sum, r) {
      return sum + Math.abs(Number(r.balance) || 0);
    }, 0);

    var noteText = items.map(function (it) { return it.label; }).join(', ');
    var msgText = '미정산 내역 없음 (0원)';
    if (totalUnsettled > 0) {
      msgText = '입장권 미수금 ' + totalUnsettled.toLocaleString() + '원 (' + items.length + '건) 확인 필요';
    } else if (refundAmount > 0) {
      msgText = '입장권 미수금 없음 · 환불 잔액 ' + refundAmount.toLocaleString() + '원 (' + refundDue.length + '건, 반납·퇴장 가능 후 환불 후속 확인)';
    }

    return {
      hasUnsettled: totalUnsettled > 0,
      amount: totalUnsettled,
      manualAmount: manualUnsettled,
      note: noteText,
      items: items,
      settlement: settlement,
      blocking_orders: blockingOrders,
      refund_due: refundDue,
      hasRefundDue: refundDue.length > 0,
      refundAmount: refundAmount,
      open_followups: openFollowups,
      message: msgText
    };
  }

  function setUnsettledCharge(consentId, amount, memo) {
    if (!consentId) return null;
    if (amount && typeof amount === 'object') {
      memo = amount.reason || amount.memo || memo;
      amount = amount.amount;
    }
    var list = readJsonList(UNSETTLED_KEY).filter(function (x) { return x && x.consent_id !== consentId; });
    var num = Math.max(0, Math.round(Number(amount) || 0));
    if (num > 0) {
      var item = {
        id: 'uns_' + consentId,
        consent_id: consentId,
        amount: num,
        memo: memo || '추가 정산 필요',
        status: 'unsettled',
        created_at: new Date().toISOString()
      };
      list.unshift(item);
    }
    try { localStorage.setItem(UNSETTLED_KEY, JSON.stringify(list)); } catch (e) {}
    return getUnsettledForConsent({ id: consentId });
  }

  function clearUnsettledCharge(consentId) {
    if (!consentId) return false;
    var list = readJsonList(UNSETTLED_KEY).map(function (x) {
      if (x && x.consent_id === consentId) {
        return Object.assign({}, x, { status: 'settled', settled_at: new Date().toISOString() });
      }
      return x;
    });
    try { localStorage.setItem(UNSETTLED_KEY, JSON.stringify(list)); } catch (e) {}
    var consents = readJsonList('bongplay_safety_consents');
    var idx = consents.findIndex(function (c) { return c && c.id === consentId; });
    if (idx >= 0 && consents[idx].unsettled_amount) {
      consents[idx].unsettled_amount = 0;
      try { localStorage.setItem('bongplay_safety_consents', JSON.stringify(consents)); } catch (e) {}
    }
    return true;
  }

  // 반납 요청 서버 확인 대기(pending_server_confirmation) 상태 관리 (기존 요청 ID로 재시도 보장)
  var PENDING_RETURN_PREFIX = 'bongplay_pending_return_v1_';

  function getPendingReturnRequest(targetId) {
    if (!targetId) return null;
    try {
      var raw = localStorage.getItem(PENDING_RETURN_PREFIX + String(targetId));
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.request_id) return parsed;
      }
    } catch (e) {}
    return null;
  }

  function savePendingReturnRequest(pendingObj) {
    if (!pendingObj || !pendingObj.request_id) return;
    try {
      var str = JSON.stringify(pendingObj);
      if (pendingObj.entry_id) {
        localStorage.setItem(PENDING_RETURN_PREFIX + String(pendingObj.entry_id), str);
      }
      if (pendingObj.consent_id) {
        localStorage.setItem(PENDING_RETURN_PREFIX + String(pendingObj.consent_id), str);
      }
    } catch (e) {}
  }

  function clearPendingReturnRequest(entryId, consentId) {
    try {
      if (entryId) localStorage.removeItem(PENDING_RETURN_PREFIX + String(entryId));
      if (consentId) localStorage.removeItem(PENDING_RETURN_PREFIX + String(consentId));
    } catch (e) {}
  }

  // 팔찌 반납 데스크: 뒷번호 4자리로 오늘 체류 중인 팀 검색 (동번호 중복 시 대기번호·entry_id 등으로 구분)
  // 제2단말(단말 2)에서 search_visit_entries 로 동기화된 visit_entries 원장 단독 항목도 함께 지원한다.
  function findStayTeamsByPhoneLast4(last4, dateStr, includeExited) {
    var clean = String(last4 || '').replace(/[^0-9]/g, '');
    if (!dateStr) {
      dateStr = getActiveKstDateStr();
    }
    var consents = readJsonList('bongplay_safety_consents');
    var allTickets = readJsonList(STORAGE_KEYS.TICKETS);
    var allEntries = readJsonList(STORAGE_KEYS.VISIT_ENTRIES);
    var allEntryTickets = readJsonList(STORAGE_KEYS.VISIT_ENTRY_TICKETS);

    var entryByConsent = {};
    var matchedEntryIds = {};
    allEntries.forEach(function (ve) {
      if (ve && ve.consent_id && ve.status !== 'cancelled') {
        entryByConsent[ve.consent_id] = ve;
      }
    });

    var filtered = consents.filter(function (c) {
      if (!c || c.status === 'cancelled' || c.status === 'refunded') return false;
      var ve = findContractEntryForConsent(c, allEntries);
      if (!ve && c.ticketing_status === 'pending_server_confirmation') return false;
      if (!ve && !(c.isIssued || c.is_issued)) return false;
      var day = c.created_date || c.createdDate || (c.arrival_at || '').slice(0, 10);
      var bDate = (ve && ve.business_date) || day;
      var isPastUnret = Boolean(ve && ve.business_date < dateStr && Number(ve.inside_count) > 0);
      if (bDate !== dateStr && !isPastUnret) return false;
      var st = getConsentInsideState(c, allTickets);
      var inCount = ve ? Number(ve.inside_count) : st.insideCount;
      if (!includeExited && inCount <= 0) return false;
      if (clean.length > 0) {
        var p4 = (ve && ve.guardian_phone_last4) || extractPhoneLast4(c.guardianPhone || c.guardian_phone || c.phone);
        if (clean.length === 4 ? (p4 !== clean) : (p4.indexOf(clean) === -1)) return false;
      }
      return true;
    });

    var seenTeams={};
    filtered=filtered.filter(function(c){var e=findContractEntryForConsent(c,allEntries);var key=e?'entry:'+e.entry_id:'consent:'+c.id;if(seenTeams[key])return false;seenTeams[key]=true;return true;});
    var teams = filtered.map(function (c) {
      var st = getConsentInsideState(c, allTickets);
      var qt = findQueueTicketForConsent(c, dateStr);
      var ve = findContractEntryForConsent(c, allEntries) || null;
      if (ve && ve.entry_id) matchedEntryIds[ve.entry_id] = true;
      var qNum = (ve && ve.queue_number != null ? Number(ve.queue_number) : null) ||
        (c.queue_number && Number(c.queue_number)) ||
        (qt && Number(qt.queue_number)) || null;
      var qLabel = (ve && ve.formatted_number) || formatQueueBadge(c, dateStr);
      var comp = getPartyComposition(c);
      var unsettled = getUnsettledForConsent(c);
      var wristbands = getConsentWristbandTickets(c);
      var insideCnt = ve ? Number(ve.inside_count) : st.insideCount;
      var returnedCnt = ve ? Number(ve.returned_count) : st.returnedCount;
      var totalCnt = ve ? Number(ve.ticket_count) : st.partyTotal;
      var p4 = (ve && ve.guardian_phone_last4) || extractPhoneLast4(c.guardianPhone || c.guardian_phone || '');
      var gName = c.guardianName || c.guardian_name || (ve && ve.guardian_masked) || '방문객';
      var gMasked = (ve && ve.guardian_masked) || maskGuardianName(gName);
      var entAt = (ve && ve.entered_at) || c.entry_at || c.ticket_issued_at || null;
      var exAt = (ve && ve.exited_at) || c.exit_at || null;
      var contractTickets = ve
        ? _formatContractEntryObject(ve, allEntryTickets, dateStr).tickets
        : wristbands.map(function (w) {
            return {
              ticket_id: w.ticket_id,
              product_name: w.product_name,
              returned: w.return_status === 'returned',
              returned_at: w.exited_at || null
            };
          });
      var eId = (ve && ve.entry_id) || c.entry_id || null;
      var pendingRet = getPendingReturnRequest(eId) || getPendingReturnRequest(c.id);

      return {
        entry_id: eId,
        queue_id: (ve && ve.queue_id) || (qt && qt.id) || c.queue_id || null,
        consent_id: c.id,
        visit_id: c.visit_id || c.id,
        pass_code: c.passCode || c.pass_code || '',
        queue_number: qNum,
        queue_label: qLabel,
        formatted_number: qLabel,
        formatted_queue_number: qLabel,
        guardian_name: gName,
        guardian_masked: gMasked,
        guardian_phone: c.guardianPhone || c.guardian_phone || '',
        phone_last4: p4,
        last4: p4,
        business_date: (ve && ve.business_date) || dateStr,
        past_business_date: Boolean(ve && ve.business_date < dateStr),
        entered_at: entAt,
        entry_at: entAt,
        entry_time: localHm(entAt) || '-',
        exited_at: exAt,
        exit_at: exAt,
        exit_time: localHm(exAt) || '-',
        ticket_count: totalCnt,
        party_total: totalCnt,
        issued_total: totalCnt,
        party_adults: comp.adults,
        party_kids: comp.kids,
        party_label: formatParty(comp, false),
        party_text: formatParty(comp, true),
        inside_count: insideCnt,
        returned_count: returnedCnt,
        is_exited: insideCnt <= 0,
        status: ve ? ve.status : st.status,
        pending_return: pendingRet,
        unsettled: unsettled,
        settlement: unsettled.settlement || _computeVisitSettlementSummary(c.id, eId, SITE_ID),
        wristbands: wristbands,
        tickets: contractTickets,
        raw: c
      };
    });

    // 제2단말(단말 2) 등 로컬 safety_consents 가 없거나 미동기화된 상태에서 search_visit_entries 로 동기화된 visit_entries 추가
    allEntries.forEach(function (ve) {
      if (!ve || ve.status === 'cancelled' || matchedEntryIds[ve.entry_id]) return;
      var bDate = ve.business_date || (ve.entered_at || '').slice(0, 10);
      var isPastUnret = Boolean(bDate < dateStr && Number(ve.inside_count) > 0);
      if (bDate !== dateStr && !isPastUnret) return;
      var insideCnt = Math.max(0, Number(ve.inside_count) || 0);
      if (!includeExited && insideCnt <= 0) return;
      var p4 = String(ve.guardian_phone_last4 || '');
      if (clean.length > 0) {
        if (clean.length === 4 ? (p4 !== clean) : (p4.indexOf(clean) === -1)) return;
      }

      var totalCnt = Math.max(insideCnt, Number(ve.ticket_count) || 0);
      var returnedCnt = Math.max(0, Number(ve.returned_count != null ? ve.returned_count : (totalCnt - insideCnt)));
      var wristbands = getConsentWristbandTickets(ve);
      var adultsCnt = wristbands.filter(function (w) { return w.ticket_type === 'adult'; }).length || (totalCnt > 0 ? 1 : 0);
      var kidsCnt = Math.max(0, totalCnt - adultsCnt);
      var comp = { adults: adultsCnt, kids: kidsCnt, children: kidsCnt, infants: 0, total: totalCnt, source: 'visit_entry' };
      var qLabel = ve.formatted_number || (ve.queue_number != null ? ('#' + String(ve.queue_number).padStart(3, '0')) : '#---');
      var contractTickets = _formatContractEntryObject(ve, allEntryTickets, dateStr).tickets;
      var teamKey = ve.consent_id || ve.entry_id;
      var pendingRet = getPendingReturnRequest(ve.entry_id) || getPendingReturnRequest(teamKey);
      var uns2 = getUnsettledForConsent({ id: teamKey, entry_id: ve.entry_id });

      teams.push({
        entry_id: ve.entry_id,
        queue_id: ve.queue_id || null,
        consent_id: teamKey,
        visit_id: ve.visit_id || teamKey,
        pass_code: '',
        queue_number: ve.queue_number != null ? Number(ve.queue_number) : null,
        queue_label: qLabel,
        formatted_number: qLabel,
        formatted_queue_number: qLabel,
        guardian_name: ve.guardian_masked || '고객',
        guardian_masked: ve.guardian_masked || '고*',
        guardian_phone: p4 ? ('***-****-' + p4) : '',
        phone_last4: p4,
        last4: p4,
        business_date: bDate,
        past_business_date: isPastUnret,
        entered_at: ve.entered_at || null,
        entry_at: ve.entered_at || null,
        entry_time: localHm(ve.entered_at) || '-',
        exited_at: ve.exited_at || null,
        exit_at: ve.exited_at || null,
        exit_time: localHm(ve.exited_at) || '-',
        ticket_count: totalCnt,
        party_total: totalCnt,
        issued_total: totalCnt,
        party_adults: adultsCnt,
        party_kids: kidsCnt,
        party_label: formatParty(comp, false),
        party_text: formatParty(comp, true),
        inside_count: insideCnt,
        returned_count: returnedCnt,
        is_exited: insideCnt <= 0,
        status: ve.status || (insideCnt <= 0 ? 'exited' : (returnedCnt > 0 ? 'partial' : 'inside')),
        pending_return: pendingRet,
        unsettled: uns2,
        settlement: ve.settlement || uns2.settlement || _computeVisitSettlementSummary(teamKey, ve.entry_id, SITE_ID),
        wristbands: wristbands,
        tickets: contractTickets,
        raw: ve
      });
    });

    teams.sort(function (a, b) {
      // 체류 중인 팀 우선, 그 다음 대기번호 오름차순, 입장시각 오름차순
      if ((a.inside_count > 0) !== (b.inside_count > 0)) return a.inside_count > 0 ? -1 : 1;
      var qa = a.queue_number != null ? a.queue_number : 9999;
      var qb = b.queue_number != null ? b.queue_number : 9999;
      if (qa !== qb) return qa - qb;
      return new Date(a.entry_at || 0) - new Date(b.entry_at || 0);
    });

    var activeMatches = teams.filter(function (t) { return t.inside_count > 0; });
    return {
      ok: teams.length > 0,
      isDuplicate: teams.length > 1,
      activeDuplicate: activeMatches.length > 1,
      teams: teams,
      matches: teams,
      activeMatches: activeMatches,
      entries: teams
    };
  }

  // 팔찌 반납(일부 퇴장 / 전체 퇴장) 원자적 처리 — 중복 클릭 및 기반납 인원 재차감 원천 차단
  // targetId 는 entry_id('ve_...') 또는 consent_id 모두 지원한다.
  // 운영 모드(!_isExplicitTestMode(opts))에서는 반드시 서버 RPC(return_visit_wristbands) 확정 응답만 따르며,
  // RPC 미설치·통신 끊김·응답 유실 시 로컬에서 체류 인원을 차감하지 않고 '서버 확인 대기'(pending_server_confirmation)로 남긴다.
  var _returnLockMap = {};
  var _processedReturnKeys = {};

  async function processWristbandReturn(targetId, opts) {
    opts = opts || {};
    if (!targetId) {
      return { ok: false, error: 'NO_CONSENT_ID', message: '반납할 팀을 선택해 주세요.' };
    }

    var allEntries = readJsonList(STORAGE_KEYS.VISIT_ENTRIES);
    var matchedEntry = allEntries.find(function (e) {
      return e && (e.entry_id === targetId || e.consent_id === targetId) && e.status !== 'cancelled';
    });
    var consents = readJsonList('bongplay_safety_consents');
    var cIdx = consents.findIndex(function (c) {
      return c && (
        c.id === targetId ||
        c.visit_id === targetId ||
        c.entry_id === targetId ||
        (matchedEntry && c.id === matchedEntry.consent_id)
      );
    });
    var rec = cIdx >= 0 ? consents[cIdx] : null;
    if (!matchedEntry && rec && rec.entry_id) {
      matchedEntry = allEntries.find(function (e) { return e && e.entry_id === rec.entry_id && e.status !== 'cancelled'; });
    }

    var consentId = rec ? rec.id : (matchedEntry ? (matchedEntry.consent_id || matchedEntry.entry_id) : targetId);
    var entryId = (matchedEntry && matchedEntry.entry_id) || (rec && rec.entry_id) || (String(targetId).indexOf('ve_') === 0 ? String(targetId) : null);
    var lockKey = entryId || consentId;

    if (_returnLockMap[lockKey]) {
      return { ok: false, error: 'RETURN_IN_PROGRESS', message: '반납 처리가 진행 중입니다. 잠시만 기다려 주세요.' };
    }

    _returnLockMap[lockKey] = true;
    try {
      if (!rec && !matchedEntry) {
        return { ok: false, error: 'CONSENT_NOT_FOUND', message: '해당 방문 팀 정보를 찾을 수 없습니다.' };
      }

      if (rec && !matchedEntry && (!(rec.isIssued || rec.is_issued) || rec.status === 'cancelled' || rec.ticketing_status === 'pending_server_confirmation')) {
        return { ok: false, error: 'NOT_ISSUED', message: '아직 발권·입장이 서버에서 확정되지 않은 팀입니다.' };
      }

      // 미정산 확인 인터록 (입장권 미수금 UNSETTLED_TICKET_ORDER 및 수동 미정산 UNSETTLED_BALANCE_EXISTS 확인)
      // - 매점 단독 주문은 반납 차단에서 제외된다.
      // - 환불 잔액(balance < 0, refund_due)은 반납을 차단하지 않으며 반납 완료 후 refund_followups로 기록된다.
      var unsettled = getUnsettledForConsent(rec || { id: consentId, entry_id: entryId });
      var settleConfirmed = Boolean(opts.settleConfirmed || opts.confirmUnsettled);
      var isRemoteRpc = _isRemoteContractRpcActive(opts);

      if (!isRemoteRpc && Array.isArray(unsettled.blocking_orders) && unsettled.blocking_orders.length > 0 && !settleConfirmed) {
        return {
          ok: false,
          error: 'UNSETTLED_TICKET_ORDER',
          unsettled_orders: unsettled.blocking_orders,
          unsettled: unsettled,
          message: '입장권 주문 미수금(' + unsettled.amount.toLocaleString() + '원)이 남아 있어 팔찌 반납을 완료할 수 없습니다. 정산 후 다시 시도해 주세요.'
        };
      }
      if (unsettled.manualAmount > 0 && !settleConfirmed) {
        return {
          ok: false,
          error: 'UNSETTLED_BALANCE_EXISTS',
          message: '미정산 금액(' + unsettled.amount.toLocaleString() + '원)이 있습니다. 정산 확인 후 반납을 진행해 주세요.',
          unsettled: unsettled
        };
      }
      if (unsettled.manualAmount > 0 && settleConfirmed) {
        clearUnsettledCharge(consentId);
        if (rec) rec.unsettled_amount = 0;
      }

      var existingPending = getPendingReturnRequest(entryId) || getPendingReturnRequest(consentId) || getPendingReturnRequest(targetId);
      var allTickets = readJsonList(STORAGE_KEYS.TICKETS);
      var currentState = rec
        ? getConsentInsideState(rec, allTickets)
        : {
            partyTotal: Number(matchedEntry.ticket_count) || 0,
            insideCount: Number(matchedEntry.inside_count) || 0,
            returnedCount: Number(matchedEntry.returned_count) || 0
          };

      var wristbands = getConsentWristbandTickets(rec || matchedEntry);
      var insideSlots = wristbands.filter(function (w) { return w.return_status === 'inside'; });

      var isReturnAll = false;
      var returnedIds = [];
      var newlyReturnedCount = 0;
      var reqKey = opts.requestId || opts.request_id || opts.idempotencyKey;

      if (opts.retryPending && existingPending) {
        reqKey = existingPending.request_id;
        isReturnAll = Boolean(existingPending.return_all);
        returnedIds = Array.isArray(existingPending.ticket_ids) ? existingPending.ticket_ids.slice() : [];
        newlyReturnedCount = isReturnAll ? insideSlots.length : returnedIds.length;
        if (!entryId && existingPending.entry_id) entryId = existingPending.entry_id;
      } else {
        if (currentState.insideCount <= 0 || insideSlots.length <= 0) {
          return {
            ok: false,
            error: 'ALREADY_EXITED',
            message: '이미 전원 반납(퇴장 완료)된 팀입니다. 이미 반납한 인원은 다시 차감되지 않습니다.',
            entry_id: entryId,
            partyTotal: currentState.partyTotal,
            issued_total: currentState.partyTotal,
            insideCount: 0,
            inside_count: 0,
            returnedCount: currentState.partyTotal,
            returned_total: currentState.partyTotal
          };
        }

        var targetSlots = [];
        if (opts.mode === 'all' || opts.mode === 'full' || opts.returnAll === true) {
          isReturnAll = true;
          targetSlots = insideSlots.slice();
        } else if (Array.isArray(opts.ticketIds) && opts.ticketIds.length > 0) {
          var reqSet = {};
          opts.ticketIds.forEach(function (tid) { reqSet[String(tid)] = true; });
          var alreadyRetSlots = wristbands.filter(function (w) { return !!reqSet[String(w.ticket_id)] && w.return_status !== 'inside'; });
          if (alreadyRetSlots.length > 0) {
            return {
              ok: false,
              error: 'TICKET_ALREADY_RETURNED',
              already_returned: alreadyRetSlots.map(function (w) { return w.ticket_id; }),
              message: '선택하신 인원(팔찌) 중 이미 반납 처리된 팔찌가 포함되어 있어 다시 차감하지 않습니다.',
              entry_id: entryId,
              partyTotal: currentState.partyTotal,
              issued_total: currentState.partyTotal,
              insideCount: currentState.insideCount,
              inside_count: currentState.insideCount,
              returnedCount: currentState.returnedCount,
              returned_total: currentState.returnedCount
            };
          }
          targetSlots = insideSlots.filter(function (w) { return !!reqSet[String(w.ticket_id)]; });
          if (targetSlots.length === 0) {
            return {
              ok: false,
              error: 'ALREADY_RETURNED_TICKET',
              message: '선택하신 인원(팔찌)은 이미 반납 처리되었습니다. 다시 차감하지 않습니다.',
              entry_id: entryId,
              partyTotal: currentState.partyTotal,
              issued_total: currentState.partyTotal,
              insideCount: currentState.insideCount,
              inside_count: currentState.insideCount,
              returnedCount: currentState.returnedCount,
              returned_total: currentState.returnedCount
            };
          }
        } else {
          var reqCount = Math.round(Number(opts.count || opts.returnCount || 0));
          if (!isFinite(reqCount) || reqCount <= 0) {
            return { ok: false, error: 'INVALID_COUNT', message: '반납할 인원 수를 1명 이상 선택해 주세요.' };
          }
          if (reqCount > insideSlots.length) {
            return {
              ok: false,
              error: 'EXCEEDS_INSIDE_COUNT',
              message: '현재 체류 중인 인원(' + insideSlots.length + '명)보다 많은 인원(' + reqCount + '명)을 반납할 수 없습니다.',
              entry_id: entryId,
              partyTotal: currentState.partyTotal,
              issued_total: currentState.partyTotal,
              insideCount: insideSlots.length,
              inside_count: insideSlots.length,
              returnedCount: currentState.returnedCount,
              returned_total: currentState.returnedCount
            };
          }
          targetSlots = insideSlots.slice(0, reqCount);
        }

        newlyReturnedCount = targetSlots.length;
        returnedIds = targetSlots.map(function (s) { return s.ticket_id; });

        // 기존에 동일 대상으로 서버 확인 대기 중인 반납 요청이 있으면 같은 request_id를 자동 재사용한다.
        if (existingPending && existingPending.request_id) {
          var sameMode = Boolean(existingPending.return_all) === Boolean(isReturnAll);
          var sameTickets = isReturnAll || (JSON.stringify((existingPending.ticket_ids || []).slice().sort()) === JSON.stringify(returnedIds.slice().sort()));
          if (sameMode && sameTickets) {
            reqKey = existingPending.request_id;
          }
        }
      }

      if (!reqKey) {
        reqKey = generateRequestId('ret');
      }

      // =========================================================================
      // [운영 모드] 원격 계약 RPC(return_visit_wristbands) 호출 — 로컬 임의 차감 금지
      // =========================================================================
      if (_isRemoteContractRpcActive(opts)) {
        var pendingPayload = {
          entry_id: entryId || targetId,
          consent_id: consentId,
          ticket_ids: isReturnAll ? null : returnedIds,
          return_all: isReturnAll,
          request_id: reqKey,
          staff_id: opts.staffId || 'desk_staff',
          status: 'pending_server_confirmation',
          updated_at: new Date().toISOString()
        };
        savePendingReturnRequest(pendingPayload);

        var rpcRes = await returnVisitWristbands({
          entry_id: entryId || targetId,
          ticket_ids: isReturnAll ? null : returnedIds,
          return_all: isReturnAll,
          request_id: reqKey,
          staff_id: opts.staffId || 'desk_staff'
        }, opts);

        if (!rpcRes || !rpcRes.ok) {
          if (rpcRes && (rpcRes.pending_server_confirmation || rpcRes.offline)) {
            return {
              ok: false,
              pending_server_confirmation: true,
              retryable: true,
              status_label: '서버 확인 대기',
              request_id: reqKey,
              entry_id: entryId || targetId,
              consent_id: consentId,
              ticket_ids: isReturnAll ? null : returnedIds,
              return_all: isReturnAll,
              inside_count: currentState.insideCount,
              returned_count: currentState.returnedCount,
              issued_total: currentState.partyTotal,
              error: rpcRes.error || 'SERVER_CONFIRMATION_PENDING',
              message: rpcRes.message || '⏳ [서버 확인 대기] 반납 요청의 서버 응답을 확인하지 못했습니다. 로컬에서 임의 차감하지 않으며, 기존 요청 ID로 서버 결과를 확인해 주세요.'
            };
          }
          clearPendingReturnRequest(entryId, consentId);
          return Object.assign({}, rpcRes, {
            entry_id: entryId,
            consent_id: consentId,
            inside_count: currentState.insideCount,
            returned_count: currentState.returnedCount,
            issued_total: currentState.partyTotal
          });
        }

        // 서버 확정 완료 -> 대기 요청 해제 및 로컬 호환 캐시 동기화
        clearPendingReturnRequest(rpcRes.entry_id || entryId, consentId);

        if (!opts.retryPending && rpcRes.already_exited === true && !rpcRes.replayed) {
          return {
            ok: false,
            error: 'ALREADY_EXITED',
            already_exited: true,
            message: '이미 전원 반납(퇴장 완료)된 팀입니다. 이미 반납한 인원은 다시 차감되지 않습니다.',
            entry_id: rpcRes.entry_id || entryId,
            partyTotal: Number(rpcRes.ticket_count != null ? rpcRes.ticket_count : currentState.partyTotal),
            issued_total: Number(rpcRes.ticket_count != null ? rpcRes.ticket_count : currentState.partyTotal),
            insideCount: 0,
            inside_count: 0,
            returnedCount: Number(rpcRes.returned_count != null ? rpcRes.returned_count : currentState.partyTotal),
            returned_total: Number(rpcRes.returned_count != null ? rpcRes.returned_count : currentState.partyTotal)
          };
        }

        var srvNow = rpcRes.exited_at || new Date().toISOString();
        var srvTotal = Number(rpcRes.ticket_count != null ? rpcRes.ticket_count : currentState.partyTotal);
        var srvInside = Number(rpcRes.inside_count != null ? rpcRes.inside_count : Math.max(0, currentState.insideCount - newlyReturnedCount));
        var srvReturned = Number(rpcRes.returned_count != null ? rpcRes.returned_count : Math.max(0, srvTotal - srvInside));
        var srvFullExit = (srvInside === 0 || rpcRes.status === 'exited');
        var srvReturnedNowIds = Array.isArray(rpcRes.returned_now) ? rpcRes.returned_now : returnedIds;
        var srvRetMap = {};
        srvReturnedNowIds.forEach(function (id) { srvRetMap[id] = true; });

        if (rec && cIdx >= 0) {
          allTickets.forEach(function (t) {
            if (t && t.consent_id === rec.id && t.status !== 'cancelled' && (srvFullExit || srvRetMap[t.ticket_id])) {
              t.return_status = 'returned';
              t.exited_at = t.exited_at || srvNow;
            }
          });
          try { localStorage.setItem(STORAGE_KEYS.TICKETS, JSON.stringify(allTickets)); } catch (e) {}

          rec.entry_id = rpcRes.entry_id || rec.entry_id;
          rec.returned_count = srvReturned;
          rec.inside_count = srvInside;
          rec.last_return_at = srvNow;
          rec.exit_at = srvFullExit ? (rpcRes.exited_at || srvNow) : null;
          rec.gate_status = srvFullExit ? 'exited' : 'partial_exit';
          consents[cIdx] = rec;
          try { localStorage.setItem('bongplay_safety_consents', JSON.stringify(consents)); } catch (e) {}
        }

        var dayStr0 = (rec && (rec.created_date || rec.createdDate)) || (matchedEntry && matchedEntry.business_date) || getActiveKstDateStr();
        var srvRefundFollowups = Array.isArray(rpcRes.refund_followups) ? rpcRes.refund_followups : [];
        var srvRefundCompleted = rpcRes.refund_completed !== undefined ? Boolean(rpcRes.refund_completed) : (srvRefundFollowups.length === 0);
        return {
          ok: true,
          replayed: Boolean(rpcRes.replayed),
          already_exited: Boolean(rpcRes.already_exited),
          request_id: reqKey,
          entry_id: rpcRes.entry_id || entryId,
          consent_id: consentId,
          guardian_name: (rec && (rec.guardianName || rec.guardian_name)) || (matchedEntry && matchedEntry.guardian_masked) || '방문객',
          guardian_masked: (matchedEntry && matchedEntry.guardian_masked) || (rec ? maskGuardianName(rec.guardianName || rec.guardian_name || '방문객') : '고*'),
          queue_label: (matchedEntry && matchedEntry.formatted_number) || (rec ? formatQueueBadge(rec, dayStr0) : '#---'),
          newlyReturned: srvReturnedNowIds.length || newlyReturnedCount,
          returned_now: srvReturnedNowIds,
          ticket_count: srvTotal,
          partyTotal: srvTotal,
          issued_total: srvTotal,
          insideCount: srvInside,
          inside_count: srvInside,
          returnedCount: srvReturned,
          returned_count: srvReturned,
          returned_total: srvReturned,
          status: rpcRes.status || (srvFullExit ? 'exited' : (srvReturned > 0 ? 'partial' : 'inside')),
          isFullExit: srvFullExit,
          returnedTicketIds: srvReturnedNowIds,
          exited_at: rpcRes.exited_at || null,
          exit_at: rpcRes.exited_at || null,
          refund_followups: srvRefundFollowups,
          refund_completed: srvRefundCompleted,
          attendance: getDailyAttendance(dayStr0, consents),
          message: srvFullExit
            ? ('전원 팔찌 반납 완료 (' + srvTotal + '명 모두 퇴장 · 현재 팀 체류 0명)' + (!srvRefundCompleted ? ' · ⚠️ 환불 잔액 후속 확인 필요' : '') + (rpcRes.replayed ? ' [기존 요청 ID 서버 결과 확인 완료]' : ''))
            : ('팔찌 ' + (srvReturnedNowIds.length || newlyReturnedCount) + '명 일부 반납 완료 (누적 반납 ' + srvReturned + '명 · 잔여 체류 ' + srvInside + '명)' + (!srvRefundCompleted ? ' · ⚠️ 환불 잔액 후속 확인 필요' : '') + (rpcRes.replayed ? ' [기존 요청 ID 서버 결과 확인 완료]' : ''))
        };
      }

      // =========================================================================
      // [명시적 시험 모드 전용] 로컬 계약 엔진 처리
      // =========================================================================
      if (reqKey && _processedReturnKeys[reqKey]) {
        return { ok: false, error: 'DUPLICATE_REQUEST', message: '이미 처리된 반납 요청입니다. 다시 차감되지 않습니다.' };
      }

      var now = new Date().toISOString();
      var returnedIdMap = {};
      returnedIds.forEach(function (id) { returnedIdMap[id] = true; });

      // 1) ticket_ledger 업데이트
      var updatedTicketRows = [];
      if (rec) {
        allTickets.forEach(function (t) {
          if (t && t.consent_id === rec.id && t.status !== 'cancelled' && returnedIdMap[t.ticket_id]) {
            t.return_status = 'returned';
            t.exited_at = now;
            updatedTicketRows.push(t);
          }
        });
        try { localStorage.setItem(STORAGE_KEYS.TICKETS, JSON.stringify(allTickets)); } catch (e) {}
      }

      // 2) 새 체류/반납 인원 산출
      var newReturnedCount = Math.min(currentState.partyTotal, currentState.returnedCount + newlyReturnedCount);
      var newInsideCount = Math.max(0, currentState.partyTotal - newReturnedCount);
      var isFullExit = (newInsideCount === 0);

      // 2-1) 계약 원장(visit_entries / visit_entry_tickets) 동기화
      if (matchedEntry) {
        var veTickets = readJsonList(STORAGE_KEYS.VISIT_ENTRY_TICKETS);
        veTickets.forEach(function (vt) {
          if (vt && vt.entry_id === matchedEntry.entry_id && returnedIdMap[vt.ticket_id] && vt.status === 'inside') {
            vt.status = 'returned';
            vt.returned_at = now;
            vt.returned_by = opts.staffId || 'desk_staff';
            vt.updated_at = now;
          }
        });
        try { localStorage.setItem(STORAGE_KEYS.VISIT_ENTRY_TICKETS, JSON.stringify(veTickets)); } catch (e) {}

        var eIdx = allEntries.findIndex(function (e) { return e && e.entry_id === matchedEntry.entry_id; });
        if (eIdx >= 0) {
          allEntries[eIdx].inside_count = newInsideCount;
          allEntries[eIdx].returned_count = newReturnedCount;
          allEntries[eIdx].status = isFullExit ? 'exited' : (newReturnedCount > 0 ? 'partial' : 'inside');
          allEntries[eIdx].exited_at = isFullExit ? (allEntries[eIdx].exited_at || now) : null;
          allEntries[eIdx].updated_at = now;
          try { localStorage.setItem(STORAGE_KEYS.VISIT_ENTRIES, JSON.stringify(allEntries)); } catch (e) {}
        }
      }

      if (rec && cIdx >= 0) {
        rec.returned_count = newReturnedCount;
        rec.inside_count = newInsideCount;
        rec.last_return_at = now;
        if (!Array.isArray(rec.return_history)) rec.return_history = [];
        rec.return_history.push({
          at: now,
          returned_count: newlyReturnedCount,
          remaining_inside: newInsideCount,
          ticket_ids: returnedIds
        });

        if (isFullExit) {
          rec.exit_at = now;
          rec.gate_status = 'exited';
          var entryBase = rec.entry_at || rec.ticket_issued_at || now;
          var stayMins = Math.max(0, Math.round((new Date(now) - new Date(entryBase)) / 60000));
          rec.stay_duration_minutes = isFinite(stayMins) ? stayMins : 0;
        } else {
          rec.exit_at = null;
          rec.gate_status = 'partial_exit';
        }

        consents[cIdx] = rec;
        try { localStorage.setItem('bongplay_safety_consents', JSON.stringify(consents)); } catch (e) {}
      }

      if (reqKey) {
        _processedReturnKeys[reqKey] = now;
      }

      // 2-2) 환불 잔액(balance < 0, refund_due) 확인 및 정산 후속 확인(visit_settlement_followups) 생성
      var v_balances_local = _computeVisitTicketOrderBalances(consentId, SITE_ID);
      var refundFollowups = _openVisitFollowups(SITE_ID, entryId, consentId, 'return', v_balances_local, false, opts.staffId || 'desk_staff', reqKey, null, now);
      var refundCompleted = refundFollowups.length === 0;

      // 3) 동기화 반영
      if (rec && global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
        updatedTicketRows.forEach(function (tr) {
          global.BongplaySync.upsert('ticket_ledger', {
            ticket_id: tr.ticket_id,
            exited_at: now
          });
        });
        var consentPatch = {
          id: rec.id,
          inside_count: newInsideCount,
          returned_count: newReturnedCount,
          exit_at: rec.exit_at,
          stay_duration_minutes: rec.stay_duration_minutes != null ? rec.stay_duration_minutes : null
        };
        global.BongplaySync.upsert('safety_consents', consentPatch);
      }

      var dayStr = (rec && (rec.created_date || rec.createdDate || (rec.arrival_at || '').slice(0, 10))) || (matchedEntry && matchedEntry.business_date) || getActiveKstDateStr();
      var attendance = getDailyAttendance(dayStr, consents);

      return {
        ok: true,
        request_id: reqKey,
        entry_id: entryId,
        consent_id: consentId,
        guardian_name: (rec && (rec.guardianName || rec.guardian_name)) || (matchedEntry && matchedEntry.guardian_masked) || '방문객',
        guardian_masked: matchedEntry ? matchedEntry.guardian_masked : maskGuardianName((rec && (rec.guardianName || rec.guardian_name)) || '방문객'),
        queue_label: (matchedEntry && matchedEntry.formatted_number) || (rec ? formatQueueBadge(rec, dayStr) : '#---'),
        newlyReturned: newlyReturnedCount,
        returned_now: returnedIds,
        ticket_count: currentState.partyTotal,
        partyTotal: currentState.partyTotal,
        issued_total: currentState.partyTotal,
        insideCount: newInsideCount,
        inside_count: newInsideCount,
        returnedCount: newReturnedCount,
        returned_count: newReturnedCount,
        returned_total: newReturnedCount,
        status: isFullExit ? 'exited' : (newReturnedCount > 0 ? 'partial' : 'inside'),
        isFullExit: isFullExit,
        returnedTicketIds: returnedIds,
        exited_at: rec ? rec.exit_at : (isFullExit ? now : null),
        exit_at: rec ? rec.exit_at : (isFullExit ? now : null),
        refund_followups: refundFollowups,
        refund_completed: refundCompleted,
        attendance: attendance,
        message: isFullExit
          ? ('전원 팔찌 반납 완료 (' + currentState.partyTotal + '명 모두 퇴장 · 현재 팀 체류 0명)' + (!refundCompleted ? ' · ⚠️ 환불 잔액 후속 확인 필요' : ''))
          : ('팔찌 ' + newlyReturnedCount + '명 일부 반납 완료 (누적 반납 ' + newReturnedCount + '명 · 잔여 체류 ' + newInsideCount + '명)' + (!refundCompleted ? ' · ⚠️ 환불 잔액 후속 확인 필요' : ''))
      };
    } finally {
      _returnLockMap[lockKey] = false;
    }
  }

  function formatParty(comp, short) {
    if (!comp) return '-';
    const base = '어른 ' + comp.adults + ' · 아이 ' + comp.kids;
    if (short) return base;
    return '총 ' + comp.total + '명 (' + base + (comp.infants ? ', 영유아 ' + comp.infants + ' 포함' : '') + ')';
  }

  // 장바구니·주문 품목 → 입장 인원 (입장권만 센다. 체험·짚코스터 단품은 입장 인원이 아님)
  function partyFromCart(lines) {
    const out = { adults: 0, kids: 0, children: 0, infants: 0, total: 0, source: 'cart' };
    (lines || []).forEach(function (l) {
      if (!l) return;
      const p = PRODUCT_CATALOG.find(function (x) { return x.id === l.product_id; }) || getProduct(l.product_id) || {};
      const cat = String(l.product_category || p.category || '');
      if (cat.indexOf('ticket') !== 0) return;
      const q = Math.max(0, Math.round(Number(l.quantity) || 0));
      let who = p.customer;
      if (!who) who = (l.product_id === 'tkt_guardian' || cat === 'ticket_adult') ? 'adult' : (l.product_id === 'tkt_infant_free' ? 'infant' : 'child');
      if (who === 'adult') out.adults += q;
      else if (who === 'infant') { out.kids += q; out.infants += q; }
      else { out.kids += q; out.children += q; }
    });
    out.total = out.adults + out.kids;
    return out;
  }

  // 유효 발권(ticket_ledger) → 입장 인원
  function partyFromTickets(tickets) {
    const out = { adults: 0, kids: 0, children: 0, infants: 0, total: 0, source: 'tickets' };
    (tickets || []).forEach(function (t) {
      if (!t || t.status === 'cancelled') return;
      if (t.ticket_type === 'adult') out.adults++;
      else if (t.ticket_type === 'infant') { out.kids++; out.infants++; }
      else { out.kids++; out.children++; }
    });
    out.total = out.adults + out.kids;
    return out;
  }

  // 매표 결제창 대사: 서약에서 신고한 인원 ↔ 장바구니 입장권
  function comparePartyWithCart(consent, cartLines) {
    const declared = getPartyComposition(Object.assign({}, consent || {}, { is_issued: false, isIssued: false }));
    const cart = partyFromCart(cartLines);
    const adultsDiff = cart.adults - declared.adults;
    const kidsDiff = cart.kids - declared.kids;
    return { declared: declared, cart: cart, adultsDiff: adultsDiff, kidsDiff: kidsDiff, mismatch: adultsDiff !== 0 || kidsDiff !== 0 };
  }

  const PARTY_ADJUST_REASONS = [
    { id: 'onsite_extra_guardian', label: '현장에서 동반 보호자 추가' },
    { id: 'onsite_fewer', label: '신청 인원 중 일부 미입장' },
    { id: 'customer_input_error', label: '고객 입력 오류 정정' },
    { id: 'other', label: '기타' }
  ];

  // 인원 조정 사유 기록 — operator_action_logs 의 실제 DB 열(id·site_id·operator_id·action_type·details·timestamp)만 쓴다.
  // (recordOperatorAction 은 DB 에 없는 열을 보내 400 이 나므로 쓰지 않는다)
  function recordPartyAdjustment(params) {
    params = params || {};
    const reason = PARTY_ADJUST_REASONS.find(function (r) { return r.id === params.reason; });
    const record = {
      id: 'act_party_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      site_id: SITE_ID,
      operator_id: params.staff_id || null,
      action_type: 'party_adjust',
      details: {
        consent_id: params.consent_id || null,
        order_id: params.order_id || null,
        reason: params.reason || 'other',
        reason_label: reason ? reason.label : (params.reason || ''),
        declared: params.declared || null,
        issued: params.issued || null,
        note: params.note || ''
      },
      timestamp: new Date().toISOString()
    };
    if (global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
      global.BongplaySync.upsert('operator_action_logs', record);
    }
    return record;
  }

  function readJsonList(key) {
    try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; }
    catch (e) { return []; }
  }
  function upsertJsonList(key, pk, rows) {
    try {
      const list = readJsonList(key);
      rows.forEach(function (row) {
        const k = row[pk] || row.id;
        const i = list.findIndex(function (x) { return (x[pk] || x.id) === k; });
        if (i >= 0) list[i] = Object.assign({}, list[i], row); else list.unshift(row);
      });
      localStorage.setItem(key, JSON.stringify(list));
    } catch (e) {}
  }
  async function fetchServerRows(table, query) {
    try {
      const sync = global.BongplaySync;
      if (!sync || typeof sync.select !== 'function' || (typeof sync.isConfigured === 'function' && !sync.isConfigured())) return [];
      const r = await sync.select(table, query);
      return (r && r.ok && Array.isArray(r.data) && !r.from_local_cache) ? r.data : [];
    } catch (e) { return []; }
  }
  function mergeRowsBy(a, b, pk) {
    const m = {};
    a.concat(b).forEach(function (x) { const k = x && (x[pk] || x.id); if (k) m[k] = Object.assign({}, m[k] || {}, x); });
    return Object.keys(m).map(function (k) { return m[k]; });
  }

  // 서약 1건의 발권 이용권 (이 기기 기록 + 서버 기록 병합)
  async function loadConsentTickets(consent) {
    if (!consent || !consent.id) return [];
    const local = readJsonList(STORAGE_KEYS.TICKETS).filter(function (t) { return t.consent_id === consent.id; });
    const server = await fetchServerRows('ticket_ledger', '?consent_id=eq.' + encodeURIComponent(consent.id) + '&select=*');
    return mergeRowsBy(local, server, 'ticket_id').sort(function (x, y) { return String(x.ticket_id).localeCompare(String(y.ticket_id)); });
  }

  // 이용권 1장만 취소 (CLAUDE-014). 원장은 지우지 않고 상태만 바꾸며, 환불은 음수 수납(status 'refunded')으로 남긴다.
  //   · 품목: 수량 2 이상이면 1장을 '취소된 품목'으로 분리, 1이면 그 품목을 취소
  //   · 수납: 해당 금액만큼 음수 기록 (카드는 결제단말에서 부분취소를 직원이 별도로 진행)
  //   · 서약: 남은 유효 이용권 기준으로 인원·ticket_ids 갱신 → 게이트·비상·현황이 바로 반영
  //   · 마지막 1장은 이 함수로 취소하지 않는다 (기존 [발권취소] 사용)
  async function cancelSingleTicket(consent, ticketId, reason, opts) {
    return { ok: false, error: 'ATOMIC_REFUND_REQUIRED',
      message: '부분 취소는 원장 불일치 방지를 위해 일시 중지했습니다. 관리자에게 요청해 주세요. 아직 환불하거나 단말기를 취소하지 마세요.' };

    opts = opts || {};
    reason = String(reason || '').trim() || '현장 부분취소';
    if (!consent || !consent.id) return { ok: false, error: 'NO_CONSENT', message: '서약 정보를 찾지 못했습니다.' };
    const sync = global.BongplaySync;
    const now = new Date().toISOString();
    const tickets = await loadConsentTickets(consent);
    const t = tickets.find(function (x) { return x.ticket_id === ticketId; });
    if (!t) return { ok: false, error: 'TICKET_NOT_FOUND', message: '해당 이용권을 찾지 못했습니다.' };
    if (t.status === 'cancelled') return { ok: false, error: 'ALREADY_CANCELLED', message: '이미 취소된 이용권입니다.' };
    const active = tickets.filter(function (x) { return x.status !== 'cancelled'; });
    if (active.length <= 1) return { ok: false, error: 'LAST_TICKET', message: '마지막 1장은 [발권취소](전체 취소)로 처리하세요.' };

    // 1) 품목 원장
    const localItems = readJsonList(STORAGE_KEYS.ORDER_ITEMS).filter(function (i) { return i.order_id === t.order_id; });
    const serverItems = t.order_id ? await fetchServerRows('order_items', '?order_id=eq.' + encodeURIComponent(t.order_id) + '&select=*') : [];
    const items = mergeRowsBy(localItems, serverItems, 'id');
    const line = items.find(function (i) { return i.product_id === t.product_id && i.status !== 'cancelled' && (Number(i.quantity) || 1) >= 1; });
    if (!line) return { ok: false, error: 'ORDER_LINE_NOT_FOUND', message: '이 이용권의 주문 품목을 찾지 못했습니다.' };
    const unit = Math.max(0, Math.round(Number(t.price_paid) || 0));
    const qty = Number(line.quantity) || 1;
    const lineKey = line.id || line.item_id;
    const cancelPatch = { status: 'cancelled', cancelled_at: now, cancel_reason: reason };
    if (qty > 1) {
      const listUnit = Math.round(Number(line.list_price) || unit);
      const discUnit = Math.max(0, listUnit - unit);
      const keep = {
        quantity: qty - 1,
        paid_amount: Math.max(0, Math.round(Number(line.paid_amount) || 0) - unit),
        total_price: Math.max(0, Math.round(Number(line.paid_amount) || 0) - unit),
        discount_amount: Math.max(0, Math.round(Number(line.discount_amount) || 0) - discUnit)
      };
      const splitId = lineKey + '_x' + String(ticketId).slice(-6);
      const split = Object.assign({}, line, { id: splitId, item_id: splitId, quantity: 1, paid_amount: unit, total_price: unit, discount_amount: discUnit }, cancelPatch);
      delete split.updated_at;
      if (sync) { await sync.patch('order_items', lineKey, keep); await sync.upsert('order_items', split); }
      upsertJsonList(STORAGE_KEYS.ORDER_ITEMS, 'id', [Object.assign({}, line, keep), split]);
    } else {
      if (sync) await sync.patch('order_items', lineKey, cancelPatch);
      upsertJsonList(STORAGE_KEYS.ORDER_ITEMS, 'id', [Object.assign({}, line, cancelPatch)]);
    }

    // 2) 환불 수납 (무료 이용권은 없음)
    let refund = null;
    if (unit > 0) {
      const localPays = readJsonList(STORAGE_KEYS.ORDER_PAYMENTS).filter(function (p) { return p.order_id === t.order_id; });
      const serverPays = await fetchServerRows('order_payments', '?order_id=eq.' + encodeURIComponent(t.order_id) + '&select=*');
      const pays = mergeRowsBy(localPays, serverPays, 'id').filter(function (p) { return p.status !== 'cancelled' && Number(p.amount) > 0; });
      const main = opts.method ? { method: opts.method } : (pays.slice().sort(function (a, b) { return Number(b.amount) - Number(a.amount); })[0] || { method: t.payment_method || 'card' });
      refund = {
        id: t.order_id + '_refund_' + String(ticketId).slice(-6),
        order_id: t.order_id, site_id: SITE_ID, consent_id: consent.id, visit_id: t.visit_id || consent.visit_id || null,
        method: main.method, amount: -unit, approval_no: opts.approval_no || null, paid_at: now,
        status: 'refunded', cancel_reason: reason, staff_id: opts.staff_id || null
      };
      if (sync) await sync.upsert('order_payments', refund);
      upsertJsonList(STORAGE_KEYS.ORDER_PAYMENTS, 'id', [refund]);
    }

    // 3) 발권 원장
    if (sync) await sync.patch('ticket_ledger', t.ticket_id, { status: 'cancelled', cancelled_at: now }, 'ticket_id');
    upsertJsonList(STORAGE_KEYS.TICKETS, 'ticket_id', [Object.assign({}, t, { status: 'cancelled', cancelled_at: now })]);

    // 4) 서약 인원 갱신 (남은 유효 이용권 기준)
    const remaining = tickets.filter(function (x) { return x.status !== 'cancelled' && x.ticket_id !== ticketId; });
    const party = partyFromTickets(remaining);
    const consentPatch = { ticket_ids: remaining.map(function (x) { return x.ticket_id; }), adult_count: party.adults, child_count: party.kids, party_size: party.total };
    if (sync) await sync.patch('safety_consents', consent.id, consentPatch);
    return { ok: true, ticket_id: ticketId, refund_amount: unit, refund_method: refund ? refund.method : null, consentPatch: consentPatch, party: party };
  }

  // 짚코스터 탑승이 포함된 상품인지 (종합권·조조권도 짚코스터 1회 포함 → 강풍 시 함께 판매 중지)
  function isCoasterProduct(item) {
    if (!item) return false;
    const id = String(item.product_id || item.id || '');
    const known = PRODUCTS[id];
    if (known && known.coaster === true) return true;
    if (item.coaster === true) return true;
    const name = String(item.product_name || item.name || '');
    return id.includes('coaster') || name.includes('짚코스터');
  }

  /* ---------- 4-7. 기준정보 SSOT 조회 및 BEP 계산 (Section 7) ---------- */
  function getProduct(productId) {
    return MASTER_PRODUCTS[productId] || PRODUCTS[productId] || null;
  }

  function getFacilityMaster(facilityId) {
    return MASTER_FACILITIES[facilityId] || FACILITIES[facilityId] || null;
  }

  function getTarget(targetId) {
    return MASTER_TARGETS[targetId] || null;
  }

  function calculateBepStatus(actualVisitors, actualRevenue, dayType) {
    const annual = MASTER_TARGETS.annual_bep;
    const baseDaily = MASTER_TARGETS.daily_baseline_bep;
    const targetType = dayType === 'weekend' ? MASTER_TARGETS.weekend_target : (dayType === 'festival' ? MASTER_TARGETS.festival_target : MASTER_TARGETS.weekday_target);

    const visitors = Number(actualVisitors || 0);
    const revenue = Number(actualRevenue || 0);

    const targetV = targetType ? targetType.target_visitors : baseDaily.target_visitors;
    const targetR = targetType ? targetType.target_revenue : baseDaily.target_revenue;

    const visitorAchieveRate = targetV > 0 ? Math.round((visitors / targetV) * 100) : 0;
    const revenueAchieveRate = targetR > 0 ? Math.round((revenue / targetR) * 100) : 0;
    const isAboveDailyBep = revenue >= baseDaily.target_revenue;

    return {
      actualVisitors: visitors,
      actualRevenue: revenue,
      targetVisitors: targetV,
      targetRevenue: targetR,
      visitorAchieveRate: visitorAchieveRate,
      revenueAchieveRate: revenueAchieveRate,
      isAboveDailyBep: isAboveDailyBep,
      dailyBaselineBepRevenue: baseDaily.target_revenue,
      annualBepVisitors: annual.target_visitors,
      annualBepRevenue: annual.target_revenue,
      version: annual.assumption_version
    };
  }

  /* ---------- 4-8. 디지털 트윈 공간 텔레메트리 연동 (Section 8) ---------- */
  function recordSpatialZoneTelemetry(zoneId, telemetryData) {
    const d = telemetryData || {};
    const record = {
      id: 'spz_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      zone_id: zoneId,
      timestamp: d.timestamp || new Date().toISOString(),
      occupancy_count: Math.max(0, Number(d.occupancy_count || 0)),
      entry_count: Math.max(0, Number(d.entry_count || 0)),
      exit_count: Math.max(0, Number(d.exit_count || 0)),
      average_dwell_time: Math.max(0, Number(d.average_dwell_time || 0)),
      queue_count: Math.max(0, Number(d.queue_count || 0)),
      staff_count: Math.max(0, Number(d.staff_count || 0)),
      facility_status: d.facility_status || 'operating',
      sensor_status: d.sensor_status || 'online',
      created_at: new Date().toISOString()
    };

    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SPATIAL_ZONE_TELEMETRY) || '[]';
      const list = JSON.parse(raw);
      list.unshift(record);
      if (list.length > 500) list.length = 500;
      localStorage.setItem(STORAGE_KEYS.SPATIAL_ZONE_TELEMETRY, JSON.stringify(list));
    } catch (e) {
      console.warn('Spatial zone telemetry save error:', e);
    }

    if (global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
      global.BongplaySync.upsert('spatial_zone_telemetry', record);
    }

    return record;
  }

  function getSpatialZoneTelemetry(zoneId, limit) {
    const lim = limit || 20;
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SPATIAL_ZONE_TELEMETRY);
      if (raw) {
        const list = JSON.parse(raw);
        if (zoneId) return list.filter(r => r.zone_id === zoneId).slice(0, lim);
        return list.slice(0, lim);
      }
    } catch (e) {}
    return [];
  }

  function getLatestSpatialState() {
    const result = {};
    SPATIAL_ZONES.forEach(z => {
      result[z.id] = {
        zone_id: z.id,
        name: z.name,
        space: z.space,
        maxCap: z.maxCap,
        occupancy_count: 0,
        entry_count: 0,
        exit_count: 0,
        average_dwell_time: z.targetDwell,
        queue_count: 0,
        staff_count: 1,
        facility_status: 'operating',
        sensor_status: 'online',
        density_pct: 0
      };
    });

    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SPATIAL_ZONE_TELEMETRY);
      if (raw) {
        const list = JSON.parse(raw);
        for (let i = 0; i < list.length; i++) {
          const r = list[i];
          if (result[r.zone_id] && !result[r.zone_id]._populated) {
            Object.assign(result[r.zone_id], r, { _populated: true });
          }
        }
      }
    } catch (e) {}

    const weather = getLatestWeather();
    const coasterStatus = getCurrentFacilityOperatingStatus('silver_coaster') || (weather.wind_gust >= 12.0 ? 'PAUSED_WEATHER' : 'OPEN');
    const isCoasterPaused = coasterStatus.indexOf('PAUSE') !== -1;

    const seedOccupancy = {
      parking: 22,
      plaza: 14,
      indoor_ticket: 6,
      indoor_cafe: 18,
      indoor_counter: 9,
      indoor_trampoline: 24,
      central_net: 16,
      coaster_queue: isCoasterPaused ? 0 : 8,
      silver_coaster: isCoasterPaused ? 0 : 6,
      coaster_landing: isCoasterPaused ? 0 : 4,
      indoor_firstaid: 1
    };

    SPATIAL_ZONES.forEach(z => {
      const s = result[z.id];
      if (!s._populated) {
        s.occupancy_count = seedOccupancy[z.id] !== undefined ? seedOccupancy[z.id] : 5;
        s.entry_count = Math.round(s.occupancy_count * 0.3);
        s.exit_count = Math.round(s.occupancy_count * 0.2);
        s.queue_count = z.id === 'coaster_queue' ? (isCoasterPaused ? 0 : 8) : (z.id === 'indoor_ticket' ? 3 : 0);
        s.data_source = 'simulated';
        s.is_simulated = true;
        s.data_source_label = '시뮬레이션 가상추정치';
        s.sensor_status = 'simulated';
      } else {
        s.data_source = 'live_sensor';
        s.is_simulated = false;
        s.data_source_label = '실측 IoT 센서';
        s.sensor_status = 'online';
      }
      if (z.id.indexOf('coaster') !== -1 && isCoasterPaused) {
        s.facility_status = 'weather_pause';
      }
      s.density_pct = Math.min(100, Math.round((s.occupancy_count / s.maxCap) * 100));
    });

    return result;
  }

  /* ---------- 4-9. Section 10 핵심 데이터 모델 (Core Data Model) & 1회 방문 여정 엔진 ---------- */
  function recordQueueSnapshot(data) {
    const d = data || {};
    const snapshot = {
      id: 'qs_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      site_id: SITE_ID,
      visit_id: d.visit_id || null,
      facility_id: d.facility_id || 'outdoor_net',
      wait_minutes: Number(d.wait_minutes !== undefined ? d.wait_minutes : 0),
      queue_count: Number(d.queue_count !== undefined ? d.queue_count : 0),
      measured_at: d.measured_at || new Date().toISOString()
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.QUEUE_SNAPSHOTS) || '[]';
      const list = JSON.parse(raw);
      list.unshift(snapshot);
      if (list.length > 500) list.length = 500;
      localStorage.setItem(STORAGE_KEYS.QUEUE_SNAPSHOTS, JSON.stringify(list));
    } catch (e) {}

    if (global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
      global.BongplaySync.upsert('queue_snapshots', snapshot);
    }
    return snapshot;
  }

  function getQueueSnapshots(visitId, facilityId) {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.QUEUE_SNAPSHOTS);
      const list = raw ? JSON.parse(raw) : [];
      return list.filter(item => {
        if (visitId && item.visit_id !== visitId) return false;
        if (facilityId && item.facility_id !== facilityId) return false;
        return true;
      });
    } catch (e) {
      return [];
    }
  }

  function recordSensorReading(data) {
    const d = data || {};
    const reading = {
      id: 'sns_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      site_id: SITE_ID,
      facility_id: d.facility_id || 'outdoor_coaster',
      asset_id: d.asset_id || 'zip_wire_main',
      sensor_type: d.sensor_type || 'tension',
      value: Number(d.value !== undefined ? d.value : 0),
      unit: d.unit || 'kN',
      status: d.status || 'normal',
      measured_at: d.measured_at || new Date().toISOString()
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SENSOR_READINGS) || '[]';
      const list = JSON.parse(raw);
      list.unshift(reading);
      if (list.length > 500) list.length = 500;
      localStorage.setItem(STORAGE_KEYS.SENSOR_READINGS, JSON.stringify(list));
    } catch (e) {}

    if (global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
      global.BongplaySync.upsert('sensor_readings', reading);
    }
    return reading;
  }

  function getSensorReadings(assetId, limit) {
    const lim = limit || 50;
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SENSOR_READINGS);
      const list = raw ? JSON.parse(raw) : [];
      const filtered = assetId ? list.filter(s => s.asset_id === assetId) : list;
      return filtered.slice(0, lim);
    } catch (e) {
      return [];
    }
  }

  function recordAssetMaintenance(data) {
    const d = data || {};
    const record = {
      id: 'mnt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      site_id: SITE_ID,
      asset_id: d.asset_id || 'zip_trolley_01',
      maintenance_type: d.maintenance_type || 'lubrication',
      cost: Number(d.cost || 0),
      technician: d.technician || siteStaffLabel('inspector'),
      description: d.description || '정기 윤활 및 점검',
      performed_at: d.performed_at || new Date().toISOString(),
      next_due_date: d.next_due_date || null
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.MAINTENANCE_LOGS) || '[]';
      const list = JSON.parse(raw);
      list.unshift(record);
      if (list.length > 300) list.length = 300;
      localStorage.setItem(STORAGE_KEYS.MAINTENANCE_LOGS, JSON.stringify(list));
    } catch (e) {}

    if (global.BongplaySync && typeof global.BongplaySync.upsert === 'function') {
      global.BongplaySync.upsert('asset_maintenance_logs', record);
    }
    return record;
  }

  function getAssetMaintenanceLogs(assetId) {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.MAINTENANCE_LOGS);
      const list = raw ? JSON.parse(raw) : [];
      return assetId ? list.filter(m => m.asset_id === assetId) : list;
    } catch (e) {
      return [];
    }
  }

  function incrementAssetUsage(assetId, count) {
    const delta = Number(count || 1);
    updateEquipmentUsage(assetId, delta);
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.USAGE_COUNTERS) || '{}';
      const map = JSON.parse(raw);
      map[assetId] = (map[assetId] || 0) + delta;
      localStorage.setItem(STORAGE_KEYS.USAGE_COUNTERS, JSON.stringify(map));
      return map[assetId];
    } catch (e) {
      return delta;
    }
  }

  function getAssetUsageCounter(assetId) {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.USAGE_COUNTERS) || '{}';
      const map = JSON.parse(raw);
      return map[assetId] || 0;
    } catch (e) {
      return 0;
    }
  }

  /* 방문객 1회 전주기 여정 (Visit 360°) — 실제 기록만으로 복원
     ------------------------------------------------------------
     원천: 서약서(도착·발권·입장·퇴장·체류) · 주문 원장(구매) · 설문 · 시설 이용 · 사고/민원
     (예전 구현은 기록이 없으면 체류 150분·도착 10:00·NPS 9점 등을 임의로 채워 넣었고,
      "1회 여정 시뮬레이션 생성" 버튼이 가짜 서약·주문·설문을 실제 DB 에 올렸다 → 전면 제거) */
  function readLocalList(key) {
    try { return JSON.parse(localStorage.getItem(key) || '[]') || []; } catch (e) { return []; }
  }

  function isSimulatedVisit(id) {
    return /^vst_sim_/.test(String(id || ''));
  }

  function localHm(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function consentVisitId(c) {
    return c.visit_id || c.id || ('vst_legacy_' + (c.passCode || c.pass_code || ''));
  }

  function stayInfo(c) {
    if (c.stay_duration_minutes != null && c.stay_duration_minutes >= 0) {
      return { minutes: Number(c.stay_duration_minutes), label: c.stay_duration_minutes + '분', live: false };
    }
    if (c.entry_at && c.exit_at) {
      const m = Math.round((new Date(c.exit_at) - new Date(c.entry_at)) / 60000);
      if (m >= 0) return { minutes: m, label: m + '분', live: false };
    }
    if (c.entry_at && !c.exit_at) {
      const m = Math.max(0, Math.round((Date.now() - new Date(c.entry_at)) / 60000));
      return { minutes: m, label: '이용 중 ' + m + '분', live: true };
    }
    return { minutes: null, label: '-', live: false };
  }

  function getVisitFullJourney(query) {
    const allConsents = getStoredConsents()
      .filter(c => !isSimulatedVisit(c.visit_id) && !isSimulatedVisit(c.id))
      .sort((a, b) => new Date(b.arrival_at || b.created_at || 0) - new Date(a.arrival_at || a.created_at || 0));

    let consent = null;
    if (query) {
      const q = String(query).trim().toLowerCase();
      const qNum = q.replace(/[^0-9]/g, '');
      consent = allConsents.find(c => {
        const vId = String(c.visit_id || '').toLowerCase();
        const id = String(c.id || '').toLowerCase();
        const code = String(c.passCode || c.pass_code || '').toLowerCase();
        const gName = String(c.guardianName || c.guardian_name || '').toLowerCase();
        const phone = String(c.guardianPhone || c.guardian_phone || c.phone || '').replace(/[^0-9]/g, '');
        return vId === q || id === q || code === q
          || (qNum.length >= 4 && phone && phone.endsWith(qNum))
          || (q.length >= 2 && gName.includes(q));
      });
      if (!consent) return { success: false, reason: 'not_found' };
    } else {
      consent = allConsents[0];
      if (!consent) return { success: false, reason: 'empty' };
    }

    const c = consent;
    const vId = consentVisitId(c);
    const pass = c.passCode || c.pass_code || '';
    const hhId = c.household_id || generateHouseholdId(c.guardianPhone || c.guardian_phone || c.phone);
    const linked = (row) => row && (row.visit_id === vId || (row.consent_id && row.consent_id === c.id));

    const orders = readLocalList(STORAGE_KEYS.ORDER_ITEMS)
      .filter(o => linked(o) && (o.status || 'paid') !== 'cancelled');
    const facilityEvents = readLocalList(STORAGE_KEYS.FACILITY_EVENTS).filter(linked);
    const queueSnapshots = readLocalList(STORAGE_KEYS.QUEUE_SNAPSHOTS).filter(linked);
    const surveys = readLocalList(STORAGE_KEYS.SURVEYS)
      .filter(s => linked(s) || (pass && s.pass_code === pass));
    const incidents = readLocalList(STORAGE_KEYS.INCIDENTS).filter(linked);
    const complaints = readLocalList(STORAGE_KEYS.COMPLAINTS).filter(linked);
    const booking = readLocalList(STORAGE_KEYS.GROUP_BOOKINGS)
      .find(b => (c.booking_id && b.booking_id === c.booking_id) || b.visit_id === vId) || null;

    const paidOf = (o) => Number(o.paid_amount != null ? o.paid_amount : (o.total_price || 0)) || 0;
    const catOf = (o) => o.product_category || o.category || '';
    const ticketSpend = orders.filter(o => catOf(o) === 'ticket').reduce((s, o) => s + paidOf(o), 0);
    const extraSpend = orders.filter(o => catOf(o) !== 'ticket').reduce((s, o) => s + paidOf(o), 0);
    const partyComp = getPartyComposition(c);   // 인원 SSOT (CLAUDE-014)
    const childCount = partyComp.kids;
    const adultCount = partyComp.adults;
    const stay = stayInfo(c);
    const survey = surveys[0] || null;
    const waitMinutes = queueSnapshots.reduce((s, q) => s + (Number(q.wait_minutes || q.estimated_wait_minutes) || 0), 0);

    // 타임라인: 실제 시각이 있는 사건만
    const nodes = [];
    const add = (ts, stage, title, desc, badge, color, icon) => {
      if (!ts) return;
      nodes.push({ timestamp: ts, time_label: localHm(ts), stage_label: stage, title, description: desc || '', badge, badge_color: color, icon });
    };
    if (booking) add(booking.created_at || booking.booking_date, '예약', '사전 단체예약', booking.group_name || booking.org_name || '', '예약', 'blue', 'calendar-check');
    add(c.arrival_at || c.created_at, '서약', '안전서약 및 대기번호 접수', `보호자 ${adultCount}명 · 아이 ${childCount}명 · ${c.residence || '거주지 미입력'}`, pass || '서약', 'cyan', 'file-signature');
    add(c.ticket_issued_at, '발권', '매표소 발권 및 즉시 입장', ticketSpend ? `입장권 ${ticketSpend.toLocaleString()}원` : '', '발권·입장', 'emerald', 'ticket');
    if (c.entry_at && c.entry_at !== c.ticket_issued_at) {
      add(c.entry_at, '입장', '원내 입장 완료', '', '입장', 'emerald', 'log-in');
    }
    if (Array.isArray(c.return_history)) {
      c.return_history.forEach(rh => {
        if (rh && rh.at && rh.remaining_inside > 0) {
          add(rh.at, '일부반납', `팔찌 ${rh.returned_count}명 일부 반납`, `잔여 체류 ${rh.remaining_inside}명`, '일부반납', 'amber', 'rotate-ccw');
        }
      });
    }
    orders.filter(o => catOf(o) !== 'ticket').forEach(o => {
      add(o.purchased_at || o.created_at, '구매', o.product_name || '매점 구매',
        `${(o.quantity || 1)}개 · ${paidOf(o).toLocaleString()}원${o.discount_rule === 'store_member' ? ' (방문고객 할인)' : ''}`, '구매', 'amber', 'shopping-bag');
    });
    facilityEvents.forEach(e => add(e.started_at || e.entered_at, '이용', e.facility_name || e.facility_id || '시설 이용', e.result || '', '이용', 'purple', 'activity'));
    incidents.forEach(i => add(i.created_at || i.incident_at || i.reported_at, '사고', i.title || i.incident_type || '사고 보고', i.description || '', '사고', 'rose', 'alert-triangle'));
    complaints.forEach(m => add(m.created_at || m.datetime, '민원', m.title || m.category || '민원 접수', m.content || m.description || '', '민원', 'rose', 'message-square-warning'));
    add(c.exit_at, '퇴장', '팔찌 반납 · 전원 퇴장 완료', stay.minutes != null && !stay.live ? `체류 ${stay.label}` : '', '퇴장', 'purple', 'log-out');
    if (survey) {
      const sat = survey.satisfaction_score != null ? survey.satisfaction_score : survey.score;
      add(survey.submitted_at || survey.created_at, '설문', `만족도 ${sat != null ? sat + '/5' : '-'}`, survey.notes || survey.comment || '', survey.survey_channel === 'exit_tablet' ? '태블릿' : '모바일', 'blue', 'star');
    }
    nodes.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

    const satisfaction = survey ? (survey.satisfaction_score != null ? survey.satisfaction_score : (survey.score != null ? survey.score : null)) : null;
    const summary = {
      visit_id: vId,
      consent_id: c.id,
      pass_code: pass,
      household_id: hhId,
      guardian_name: c.guardianName || c.guardian_name || '익명',
      residence: c.residence || c.residence_region || '-',
      party_size: childCount + adultCount,
      child_count: childCount,
      adult_count: adultCount,
      date: c.created_date || c.createdDate || (c.arrival_at || '').slice(0, 10),
      arrival_at: c.arrival_at || c.created_at || null,
      entry_at: c.entry_at || null,
      exit_at: c.exit_at || null,
      arrival_time: localHm(c.arrival_at || c.created_at),
      exit_time: localHm(c.exit_at),
      stay_duration_minutes: stay.minutes,
      stay_label: stay.label,
      total_spend: ticketSpend + extraSpend,
      ticket_spend: ticketSpend,
      fnb_spend: extraSpend,
      order_count: orders.length,
      total_rides: facilityEvents.length,
      total_wait_minutes: waitMinutes,
      satisfaction_score: satisfaction,
      nps_score: survey && survey.recommendation_score != null ? survey.recommendation_score : null,
      had_incident: incidents.length > 0,
      had_complaint: complaints.length > 0,
      status: c.exit_at ? '퇴장 완료' : (c.entry_at ? '이용 중' : ((c.isIssued || c.is_issued) ? '발권 완료' : '서약만 완료')),
      pillar_linkage: {
        booking: !!booking,
        order: orders.length > 0,
        order_items_count: orders.length,
        facility_usage: facilityEvents.length > 0,
        facility_events_count: facilityEvents.length,
        queue_snapshot: queueSnapshots.length > 0,
        feedback: !!survey
      }
    };

    // AI 학습용 에피소드 (State → Action → Outcome) — 실제 값만
    const episode = {
      visit_id: vId,
      date: summary.date,
      state: { residence: summary.residence, party_size: summary.party_size, child_count: childCount, arrival_time: summary.arrival_time, booking: !!booking },
      actions: orders.map(o => ({ at: localHm(o.purchased_at || o.created_at), product: o.product_id, category: catOf(o), paid: paidOf(o), discount_rule: o.discount_rule || null })),
      outcome: { stay_minutes: stay.live ? null : stay.minutes, total_spend: summary.total_spend, extra_spend: extraSpend, satisfaction: satisfaction, incident: summary.had_incident }
    };

    return { success: true, summary, timeline: nodes, episode };
  }

  /* 전체 방문 세션 요약 목록 (실제 기록만, 최근 도착순) */
  function getAllVisitsSummary(limit) {
    const lim = limit || 50;
    const orders = readLocalList(STORAGE_KEYS.ORDER_ITEMS).filter(o => (o.status || 'paid') !== 'cancelled');
    const surveys = readLocalList(STORAGE_KEYS.SURVEYS);
    const incs = readLocalList(STORAGE_KEYS.INCIDENTS);

    return getStoredConsents()
      .filter(c => !isSimulatedVisit(c.visit_id) && !isSimulatedVisit(c.id))
      .sort((a, b) => new Date(b.arrival_at || b.created_at || 0) - new Date(a.arrival_at || a.created_at || 0))
      .slice(0, lim)
      .map(c => {
        const vId = consentVisitId(c);
        const pass = c.passCode || c.pass_code || '';
        const linked = (row) => row.visit_id === vId || (row.consent_id && row.consent_id === c.id);
        const vOrders = orders.filter(linked);
        const vSurvey = surveys.find(s => linked(s) || (pass && s.pass_code === pass));
        const stay = stayInfo(c);
        return {
          visit_id: vId,
          consent_id: c.id,
          pass_code: pass,
          household_id: c.household_id || generateHouseholdId(c.guardianPhone || c.guardian_phone || c.phone),
          guardian_name: c.guardianName || c.guardian_name || '익명',
          phone_masked: String(c.guardianPhone || c.guardian_phone || '').replace(/(\d{3})-?\d{3,4}-?(\d{4})/, '$1-****-$2'),
          residence: c.residence || c.residence_region || '-',
          party_size: getPartyComposition(c).total,
          date: c.created_date || c.createdDate || (c.arrival_at || '').slice(0, 10),
          arrival_time: localHm(c.arrival_at || c.created_at) || '-',
          exit_time: localHm(c.exit_at) || '-',
          stay_minutes: stay.minutes,
          stay_label: stay.label,
          total_spend: vOrders.reduce((s, o) => s + (Number(o.paid_amount != null ? o.paid_amount : o.total_price) || 0), 0),
          rides_count: 0,
          satisfaction_score: vSurvey ? (vSurvey.satisfaction_score != null ? vSurvey.satisfaction_score : vSurvey.score) : null,
          nps_score: vSurvey && vSurvey.recommendation_score != null ? vSurvey.recommendation_score : null,
          had_incident: incs.some(i => linked(i)),
          status: c.exit_at ? '퇴장 완료' : (c.entry_at ? '이용 중' : ((c.isIssued || c.is_issued) ? '발권 완료' : '서약만 완료'))
        };
      });
  }

  /* 여정 시뮬레이션 생성 기능은 폐지 (가짜 서약·주문·설문이 실제 DB 에 쌓였음).
     기존 화면 코드가 호출해도 아무것도 만들지 않는다. */
  function createSimulatedFullJourney() {
    console.warn('createSimulatedFullJourney: 폐지된 기능입니다 (실데이터 오염 방지).');
    return null;
  }

  // 이 기기에 남아 있는 예전 시뮬레이션 기록(vst_sim_*)을 1회 정리
  (function purgeSimulatedJourneysOnce() {
    try {
      if (typeof localStorage === 'undefined' || localStorage.getItem('bongplay_sim_purged_v1') === '1') return;
      [STORAGE_KEYS.CONSENTS, STORAGE_KEYS.ORDER_ITEMS, STORAGE_KEYS.FACILITY_EVENTS, STORAGE_KEYS.SURVEYS, STORAGE_KEYS.QUEUE_SNAPSHOTS].forEach(key => {
        const list = readLocalList(key);
        const kept = list.filter(r => !(r && (isSimulatedVisit(r.visit_id) || isSimulatedVisit(r.id))));
        if (kept.length !== list.length) localStorage.setItem(key, JSON.stringify(kept));
      });
      // 서버 저장에 실패해 미전송 목록(outbox)에 남은 시뮬레이션 건도 재전송하지 않도록 제거
      const OUTBOX_KEY = 'bongplay_outbox_queue_v2';
      const outbox = readLocalList(OUTBOX_KEY);
      const keptOut = outbox.filter(o => {
        const p = (o && o.payload) || {};
        return !(isSimulatedVisit(p.visit_id) || isSimulatedVisit(p.id) || isSimulatedVisit(o && o.id));
      });
      if (keptOut.length !== outbox.length) localStorage.setItem(OUTBOX_KEY, JSON.stringify(keptOut));
      localStorage.setItem('bongplay_sim_purged_v1', '1');
    } catch (e) {}
  })();

  /* ---------- 5. AI 인과 학습 통합 데이터셋 (Full Causal Graph JSON) ---------- */
  function exportAiCausalDataset() {
    try {
      const consentsRaw = localStorage.getItem(STORAGE_KEYS.CONSENTS) || localStorage.getItem(STORAGE_KEYS.LEGACY_CONSENTS);
      const salesRaw = localStorage.getItem('bongtteurak_actual_records_v4');
      const incidentsRaw = localStorage.getItem(STORAGE_KEYS.INCIDENTS);
      const complaintsRaw = localStorage.getItem(STORAGE_KEYS.COMPLAINTS);
      const auditsRaw = localStorage.getItem('bongplay_safety_audit_logs');
      const bookingsRaw = localStorage.getItem('bongtteurak_group_bookings_v1');
      const orderItemsRaw = localStorage.getItem(STORAGE_KEYS.ORDER_ITEMS);
      const facilityEventsRaw = localStorage.getItem(STORAGE_KEYS.FACILITY_EVENTS);
      const telemetryRaw = localStorage.getItem(STORAGE_KEYS.TELEMETRY);
      const actionLogsRaw = localStorage.getItem(STORAGE_KEYS.ACTION_LOGS);
      const measurementsRaw = localStorage.getItem(STORAGE_KEYS.ASSET_MEASUREMENTS);
      const equipmentRaw = localStorage.getItem(STORAGE_KEYS.EQUIPMENT_ASSETS);
      const intervalsRaw = localStorage.getItem(STORAGE_KEYS.FACILITY_INTERVALS);
      const campaignsRaw = localStorage.getItem(STORAGE_KEYS.CAMPAIGNS);
      const surveysRaw = localStorage.getItem(STORAGE_KEYS.SURVEYS);
      const staffShiftsRaw = localStorage.getItem(STORAGE_KEYS.STAFF_SHIFTS);
      const staffAssignmentsRaw = localStorage.getItem(STORAGE_KEYS.STAFF_ASSIGNMENTS);
      const staffTasksRaw = localStorage.getItem(STORAGE_KEYS.STAFF_TASKS);
      const weatherRaw = localStorage.getItem(STORAGE_KEYS.WEATHER_TELEMETRY);
      const spatialRaw = localStorage.getItem(STORAGE_KEYS.SPATIAL_ZONE_TELEMETRY);
      const queueSnapshotsRaw = localStorage.getItem(STORAGE_KEYS.QUEUE_SNAPSHOTS);
      const sensorReadingsRaw = localStorage.getItem(STORAGE_KEYS.SENSOR_READINGS);
      const maintenanceLogsRaw = localStorage.getItem(STORAGE_KEYS.MAINTENANCE_LOGS);
      const usageCountersRaw = localStorage.getItem(STORAGE_KEYS.USAGE_COUNTERS);

      const consents = consentsRaw ? JSON.parse(consentsRaw) : [];
      const sales = salesRaw ? JSON.parse(salesRaw) : [];
      const incidents = incidentsRaw ? JSON.parse(incidentsRaw) : [];
      const complaints = complaintsRaw ? JSON.parse(complaintsRaw) : [];
      const audits = auditsRaw ? JSON.parse(auditsRaw) : [];
      const bookings = bookingsRaw ? JSON.parse(bookingsRaw) : [];
      const orderItems = orderItemsRaw ? JSON.parse(orderItemsRaw) : [];
      const facilityEvents = facilityEventsRaw ? JSON.parse(facilityEventsRaw) : [];
      const telemetry = telemetryRaw ? JSON.parse(telemetryRaw) : [];
      const actionLogs = actionLogsRaw ? JSON.parse(actionLogsRaw) : [];
      const measurements = measurementsRaw ? JSON.parse(measurementsRaw) : [];
      const equipment = equipmentRaw ? JSON.parse(equipmentRaw) : getEquipmentAssets();
      const intervals = intervalsRaw ? JSON.parse(intervalsRaw) : [];
      const campaigns = campaignsRaw ? JSON.parse(campaignsRaw) : getMarketingCampaigns();
      const surveys = surveysRaw ? JSON.parse(surveysRaw) : [];
      const staffShifts = staffShiftsRaw ? JSON.parse(staffShiftsRaw) : getStaffShifts();
      const staffAssignments = staffAssignmentsRaw ? JSON.parse(staffAssignmentsRaw) : [];
      const staffTasks = staffTasksRaw ? JSON.parse(staffTasksRaw) : [];
      const weatherTelemetry = weatherRaw ? JSON.parse(weatherRaw) : getWeatherTelemetry(24);
      const spatialTelemetry = spatialRaw ? JSON.parse(spatialRaw) : [];
      const queueSnapshots = queueSnapshotsRaw ? JSON.parse(queueSnapshotsRaw) : [];
      const sensorReadings = sensorReadingsRaw ? JSON.parse(sensorReadingsRaw) : [];
      const maintenanceLogs = maintenanceLogsRaw ? JSON.parse(maintenanceLogsRaw) : [];
      const usageCounters = usageCountersRaw ? JSON.parse(usageCountersRaw) : {};

      // 1. Visit 단위 트랜잭션 맵 구축 (P0-2 Lifecycle 포함)
      const visitMap = {};
      consents.forEach(c => {
        const vId = c.visit_id || c.id || ('vst_legacy_' + c.passCode);
        const hhId = c.household_id || generateHouseholdId(c.guardianPhone || c.phone);
        visitMap[vId] = {
          visit_id: vId,
          household_id: hhId,
          booking_id: c.booking_id || null,
          campaign_id: c.campaign_id || 'cmp_walkin',
          date: c.createdDate || (c.created_at ? c.created_at.slice(0, 10) : '2026-09-15'),
          lifecycle: {
            arrival_at: c.arrival_at || c.created_at || null,
            ticket_issued_at: c.ticket_issued_at || null,
            entry_at: c.entry_at || null,
            exit_at: c.exit_at || null,
            stay_duration_minutes: c.stay_duration_minutes || null
          },
          demographics: {
            residence_region: c.residence_region || c.residence || '관외(영주/안동)',
            party_size: getPartyComposition(c).total,
            child_count: getPartyComposition(c).kids,
            adult_count: getPartyComposition(c).adults,
            visit_type: c.visit_type || (c.booking_id ? 'group_booking' : 'walkin'),
            first_or_repeat: c.first_or_repeat || 'first',
            consent_marketing: c.consent_marketing === true
          },
          order_items: [],
          facility_events: [],
          queue_snapshots: [],
          incidents: [],
          complaints: [],
          surveys: []
        };
      });

      // 2. 주문·상품(P0-1) 매핑
      orderItems.forEach(oi => {
        if (oi.visit_id && visitMap[oi.visit_id]) {
          visitMap[oi.visit_id].order_items.push(oi);
        }
      });

      // 3. 시설 이용 이벤트(P0-3) 매핑
      facilityEvents.forEach(fe => {
        if (fe.visit_id && visitMap[fe.visit_id]) {
          visitMap[fe.visit_id].facility_events.push(fe);
        }
      });

      // 3-1. 대기열 스냅샷(Queue Snapshots) 매핑
      queueSnapshots.forEach(qs => {
        if (qs.visit_id && visitMap[qs.visit_id]) {
          visitMap[qs.visit_id].queue_snapshots.push(qs);
        }
      });

      // 4. 사고(Incidents) 매핑
      incidents.forEach(inc => {
        const target = inc.visit_id ? visitMap[inc.visit_id] : null;
        const incItem = {
          incident_id: inc.id,
          occurred_at: inc.datetime || inc.occurred_at,
          facility_id: inc.facility_id || inc.location || 'outdoor_coaster',
          asset_id: inc.asset_id || 'zip_trolley_01',
          severity: inc.severity || 'minor',
          description: inc.description || inc.cause
        };
        if (target) target.incidents.push(incItem);
      });

      // 5. 민원(Complaints) 매핑
      complaints.forEach(cmp => {
        const target = cmp.visit_id ? visitMap[cmp.visit_id] : null;
        const cmpItem = {
          complaint_id: cmp.id,
          received_at: cmp.datetime || cmp.received_at,
          facility_id: cmp.facility_id || 'indoor_ticket',
          complaint_type: cmp.type || cmp.complaint_type || '대기·혼잡',
          severity: cmp.severity || 'normal',
          content: cmp.content
        };
        if (target) target.complaints.push(cmpItem);
      });

      // 6. 10초 설문(Surveys, P1-4) 매핑
      surveys.forEach(srv => {
        if (srv.visit_id && visitMap[srv.visit_id]) {
          visitMap[srv.visit_id].surveys.push(srv);
        }
      });

      // 7. Causal Episodes (State -> Action -> Outcome)
      const episodes = Object.values(visitMap).map(v => {
        const totalSpend = v.order_items.reduce((s, it) => s + (it.paid_amount || 0), 0);
        return {
          meta: {
            site_id: SITE_ID,
            visit_id: v.visit_id,
            household_id: v.household_id,
            booking_id: v.booking_id,
            campaign_id: v.campaign_id,
            date: v.date
          },
          demographics: v.demographics,
          // 1. 상태 (State: 고객 도착 정보 & 가구 이력)
          state: {
            visit_type: v.demographics.visit_type,
            first_or_repeat: v.demographics.first_or_repeat,
            party_size: v.demographics.party_size,
            arrival_at: v.lifecycle.arrival_at
          },
          // 2. 운영 결정 (Action: 세부 발권, 체류 게이트, F&B 주문)
          action: {
            ticket_issued_at: v.lifecycle.ticket_issued_at,
            entry_at: v.lifecycle.entry_at,
            order_count: v.order_items.length,
            ordered_products: v.order_items.map(o => o.product_name),
            facility_uses: v.facility_events.map(e => ({ facility: e.facility_id, result: e.result }))
          },
          // 3. 결과 (Outcome: 체류시간, 총지출액, 사고, 민원, 설문)
          outcome: {
            exit_at: v.lifecycle.exit_at,
            stay_duration_minutes: v.lifecycle.stay_duration_minutes,
            total_spend: totalSpend,
            had_incident: v.incidents.length > 0,
            incident_count: v.incidents.length,
            had_complaint: v.complaints.length > 0,
            complaint_count: v.complaints.length,
            surveys: v.surveys
          }
        };
      });

      return {
        success: true,
        site_id: SITE_ID,
        exported_at: new Date().toISOString(),
        total_sessions: episodes.length,
        summary: {
          total_sessions: episodes.length,
          total_orders: orderItems.length,
          total_facility_events: facilityEvents.length,
          total_telemetry_snapshots: telemetry.length,
          total_operator_actions: actionLogs.length,
          total_asset_measurements: measurements.length,
          total_equipment_assets: equipment.length,
          total_facility_intervals: intervals.length,
          total_marketing_campaigns: campaigns.length,
          total_customer_surveys: surveys.length,
          total_staff_shifts: staffShifts.length,
          total_staff_assignments: staffAssignments.length,
          total_staff_tasks: staffTasks.length,
          total_weather_telemetry: weatherTelemetry.length,
          total_spatial_telemetry: spatialTelemetry.length,
          total_queue_snapshots: queueSnapshots.length,
          total_sensor_readings: sensorReadings.length,
          total_asset_maintenance_logs: maintenanceLogs.length,
          master_products_count: Object.keys(MASTER_PRODUCTS).length,
          master_facilities_count: Object.keys(MASTER_FACILITIES).length,
          master_targets_count: Object.keys(MASTER_TARGETS).length
        },
        data: {
          episodes: episodes,
          order_items: orderItems,
          facility_usage_events: facilityEvents,
          queue_snapshots: queueSnapshots,
          congestion_telemetry: telemetry,
          operator_action_logs: actionLogs,
          asset_measurements: measurements,
          sensor_readings: sensorReadings,
          equipment_assets: equipment,
          asset_maintenance_logs: maintenanceLogs,
          asset_usage_counters: usageCounters,
          facility_operating_intervals: intervals,
          marketing_campaigns: campaigns,
          customer_experience_surveys: surveys,
          staff_shifts: staffShifts,
          staff_assignment_events: staffAssignments,
          staff_task_logs: staffTasks,
          weather_environment_telemetry: weatherTelemetry,
          spatial_zone_telemetry: spatialTelemetry,
          master_reference: {
            products: MASTER_PRODUCTS,
            facilities: MASTER_FACILITIES,
            targets: MASTER_TARGETS
          }
        }
      };
    } catch (e) {
      console.error('AI Dataset export error:', e);
      return { success: false, error: String(e) };
    }
  }

  function downloadAiCausalJson() {
    const dataset = exportAiCausalDataset();
    const jsonStr = JSON.stringify(dataset, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bongplay_causal_ai_dataset_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  /* ---------- 5-3. AI 백엔드 (FastAPI 3-Layer) 연동 브릿지 ---------- */
  async function requestAiActionRecommendation(apiBaseUrl) {
    const url = (apiBaseUrl || 'http://localhost:8000').replace(/\/$/, '') + '/predict';
    const now = new Date();
    const weather = typeof getLatestWeather === 'function' ? getLatestWeather() : { temperature: 25, wind_speed: 2.0, wind_gust: 3.0, rainfall: 0, humidity: 55, weather_warning: 'none' };
    const queueZip = (function() {
      try {
        const q = JSON.parse(localStorage.getItem(STORAGE_KEYS.QUEUE_SNAPSHOTS) || '[]');
        const latest = q.find(x => x.facility_id === 'outdoor_coaster');
        return latest ? (latest.queue_count || 12) : 12;
      } catch(e) { return 12; }
    })();

    const payload = {
      timestamp: now.toISOString(),
      day_of_week: now.getDay(),
      hour: now.getHours(),
      month: now.getMonth() + 1,
      is_weekend: [0, 6].includes(now.getDay()),
      is_festival: false,
      temp_c: Number(weather.temperature || 25),
      wind_speed: Number(weather.wind_speed || 2.0),
      wind_gust: Number(weather.wind_gust || 3.0),
      precipitation: Number(weather.rainfall || 0.0),
      humidity: Number(weather.humidity || 55),
      sky: weather.weather_condition || 'clear',
      zip_queue: queueZip,
      net_queue: 6,
      cafe_queue: 4,
      zip_open: true,
      net_open: true,
      staff_zip: 2,
      staff_net: 2,
      staff_cafe: 2,
      cumulative_visitors: 120,
      remaining_operating_minutes: Math.max(0, 18 * 60 - (now.getHours() * 60 + now.getMinutes())),
      lighting_ok: true
    };

    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const action = await resp.json();
      return { success: true, is_live_server: true, action: action };
    } catch(err) {
      // Local Heuristic Fallback
      return {
        success: true,
        is_live_server: false,
        note: 'AI 서버 오프라인 (로컬 안전 휴리스틱 적용)',
        action: {
          open_zip: (payload.wind_speed > 12 || payload.wind_gust > 15) ? 0 : 1,
          open_net: 1,
          add_staff_zip: payload.zip_queue > 12 ? 1 : 0,
          add_staff_cafe: 0,
          issue_coupon: 0,
          price_adjustment: 0.0,
          coupon_discount_rate: 0.0,
          target_throughput_zip: 1.0,
          safety_applied: true
        }
      };
    }
  }

  /* ---------- 6. 전역 노출 ---------- */
  global.BongplayID = {
    SITE_ID: SITE_ID,
    FACILITIES: FACILITIES,
    ASSETS: ASSETS,
    STAFF: STAFF,
    PRODUCTS: PRODUCTS,
    STORAGE_KEYS: STORAGE_KEYS,
    MASTER_PRODUCTS: MASTER_PRODUCTS,
    MASTER_FACILITIES: MASTER_FACILITIES,
    MASTER_TARGETS: MASTER_TARGETS,
    SPATIAL_ZONES: SPATIAL_ZONES,
    fnv1a: fnv1a,
    normalizePhone: normalizePhone,
    generateHouseholdId: generateHouseholdId,
    generateVisitId: generateVisitId,
    generateVisitorId: generateVisitorId,
    generateBookingId: generateBookingId,
    generateOrderId: generateOrderId,
    generateTicketId: generateTicketId,
    detectCampaignId: detectCampaignId,
    createVisitSession: createVisitSession,
    markVisitIssued: markVisitIssued,
    markVisitEntry: markVisitEntry,
    markVisitExit: markVisitExit,
    createOrder: createOrder,
    createOrderAsync: createOrderAsync,
    isDeprecatedProduct: isDeprecatedProduct,
    recordFacilityEvent: recordFacilityEvent,
    recordCongestionTelemetry: recordCongestionTelemetry,
    recordOperatorAction: recordOperatorAction,
    recordAssetMeasurement: recordAssetMeasurement,
    getEquipmentAssets: getEquipmentAssets,
    addEquipmentAsset: addEquipmentAsset,
    updateEquipmentAsset: updateEquipmentAsset,
    deleteEquipmentAsset: deleteEquipmentAsset,
    updateEquipmentUsage: updateEquipmentUsage,
    incrementFacilityEquipmentUsage: incrementFacilityEquipmentUsage,
    getPredictiveMaintenanceAlerts: getPredictiveMaintenanceAlerts,
    changeFacilityOperatingStatus: changeFacilityOperatingStatus,
    getCurrentFacilityOperatingStatus: getCurrentFacilityOperatingStatus,
    getFacilityOperatingMetrics: getFacilityOperatingMetrics,
    getMarketingCampaigns: getMarketingCampaigns,
    saveMarketingCampaigns: saveMarketingCampaigns,
    recordMarketingCampaign: recordMarketingCampaign,
    getCampaignAttribution: getCampaignAttribution,
    FUNNEL_STAGES: FUNNEL_STAGES,
    updateBookingFunnel: updateBookingFunnel,
    getHouseholdCrmProfile: getHouseholdCrmProfile,
    recordCustomerSurvey: recordCustomerSurvey,
    getCustomerSurveys: getCustomerSurveys,
    getNpsSummary: getNpsSummary,
    getStaffShifts: getStaffShifts,
    saveStaffShifts: saveStaffShifts,
    recordStaffAssignmentEvent: recordStaffAssignmentEvent,
    getStaffAssignmentEvents: getStaffAssignmentEvents,
    recordStaffTaskLog: recordStaffTaskLog,
    getStaffTaskLogs: getStaffTaskLogs,
    recordWeatherTelemetry: recordWeatherTelemetry,
    getWeatherTelemetry: getWeatherTelemetry,
    getLatestWeather: getLatestWeather,
    fetchLiveWeather: fetchLiveWeather,
    startLiveWeatherPolling: startLiveWeatherPolling,
    evaluateCoasterWeatherIntervention: evaluateCoasterWeatherIntervention,
    getCoasterWeatherLock: getCoasterWeatherLock,
    isCoasterProduct: isCoasterProduct,
    // 매표 요금 산출 (BP-008)
    PRODUCT_CATALOG: PRODUCT_CATALOG,
    POS_CATEGORIES: POS_CATEGORIES,
    DISCOUNT_RULES: DISCOUNT_RULES,
    DESK_ALLOWED_TICKET_IDS: DESK_ALLOWED_TICKET_IDS,
    DESK_ALLOWED_ADDON_IDS: DESK_ALLOWED_ADDON_IDS,
    DESK_ALLOWED_SOCKS_ID: DESK_ALLOWED_SOCKS_ID,
    SOCKS_UNIT_PRICE: SOCKS_UNIT_PRICE,
    visitDeskItemKind: visitDeskItemKind,
    getDeskTicketingAddonProducts: getDeskTicketingAddonProducts,
    buildVisitOrderSummary: _buildVisitOrderSummary,
    getProductsList: getProductsList,
    getPosCategories: getPosCategories,
    computeCartPricing: computeCartPricing,
    isSoftOpenActive: isSoftOpenActive,
    recommendCartForConsent: recommendCartForConsent,
    getPartyComposition: getPartyComposition,
    getConsentInsideState: getConsentInsideState,
    getDailyAttendance: getDailyAttendance,
    isThursdayClosed: isThursdayClosed,
    checkOperatingInterlock: checkOperatingInterlock,
    EntryExitContractAdapter: EntryExitContractAdapter,
    isExplicitTestMode: _isExplicitTestMode,
    generateRequestId: generateRequestId,
    verifyVisitGuardianLast4: verifyVisitGuardianLast4,
    confirmVisitEntry: confirmVisitEntry,
    searchVisitEntries: searchVisitEntries,
    getVisitEntry: getVisitEntry,
    returnVisitWristbands: returnVisitWristbands,
    getVisitOccupancy: getVisitOccupancy,
    getVisitFollowups: getVisitFollowups,
    resolveVisitFollowup: resolveVisitFollowup,
    recordEmergencyEvacuation: recordEmergencyEvacuation,
    getVisitEvacuation: getVisitEvacuation,
    computeVisitTicketOrderBalances: _computeVisitTicketOrderBalances,
    computeVisitSettlementSummary: _computeVisitSettlementSummary,
    getQueueCallNotifications: getQueueCallNotifications,
    getPendingReturnRequest: getPendingReturnRequest,
    savePendingReturnRequest: savePendingReturnRequest,
    clearPendingReturnRequest: clearPendingReturnRequest,
    maskGuardianName: maskGuardianName,
    extractPhoneLast4: extractPhoneLast4,
    formatQueueBadge: formatQueueBadge,
    findWaitingTeamsByPhoneLast4: findWaitingTeamsByPhoneLast4,
    getConsentWristbandTickets: getConsentWristbandTickets,
    getUnsettledForConsent: getUnsettledForConsent,
    setUnsettledCharge: setUnsettledCharge,
    clearUnsettledCharge: clearUnsettledCharge,
    findStayTeamsByPhoneLast4: findStayTeamsByPhoneLast4,
    processWristbandReturn: processWristbandReturn,
    formatParty: formatParty,
    partyFromCart: partyFromCart,
    partyFromTickets: partyFromTickets,
    comparePartyWithCart: comparePartyWithCart,
    PARTY_ADJUST_REASONS: PARTY_ADJUST_REASONS,
    recordPartyAdjustment: recordPartyAdjustment,
    loadConsentTickets: loadConsentTickets,
    cancelSingleTicket: cancelSingleTicket,
    defaultChildTicketId: defaultChildTicketId,
    CHILD_TICKET_IDS: CHILD_TICKET_IDS,
    isInfant: isInfant,
    isResidentDiscount: isResidentDiscount,
    getOrdersByDate: getOrdersByDate,
    getPaymentsByDate: getPaymentsByDate,
    getPaymentTotalsByDate: getPaymentTotalsByDate,
    PAYMENT_METHODS: PAYMENT_METHODS,
    getPaymentMethods: getPaymentMethods,
    getPaymentMethod: getPaymentMethod,
    getPaymentBucket: getPaymentBucket,
    buildPayments: buildPayments,
    cancelOrdersByConsent: cancelOrdersByConsent,
    getProduct: getProduct,
    getFacilityMaster: getFacilityMaster,
    getTarget: getTarget,
    calculateBepStatus: calculateBepStatus,
    recordSpatialZoneTelemetry: recordSpatialZoneTelemetry,
    getSpatialZoneTelemetry: getSpatialZoneTelemetry,
    getLatestSpatialState: getLatestSpatialState,
    recordQueueSnapshot: recordQueueSnapshot,
    getQueueSnapshots: getQueueSnapshots,
    recordSensorReading: recordSensorReading,
    getSensorReadings: getSensorReadings,
    recordAssetMaintenance: recordAssetMaintenance,
    getAssetMaintenanceLogs: getAssetMaintenanceLogs,
    incrementAssetUsage: incrementAssetUsage,
    getAssetUsageCounter: getAssetUsageCounter,
    getVisitFullJourney: getVisitFullJourney,
    getAllVisitsSummary: getAllVisitsSummary,
    createSimulatedFullJourney: createSimulatedFullJourney,
    exportAiCausalDataset: exportAiCausalDataset,
    exportAiTrainingEpisodes: exportAiCausalDataset,
    downloadAiCausalJson: downloadAiCausalJson,
    requestAiActionRecommendation: requestAiActionRecommendation,
    VERSION: '2.0.0',
    MODULES: ['id-core', 'telemetry', 'equipment', 'analytics']
  };

})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));

