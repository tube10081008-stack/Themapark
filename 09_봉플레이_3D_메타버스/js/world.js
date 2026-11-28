// BongPlay Miniature 3D Metaverse World Builder (Three.js — Classic Universal Script)
// Faithfully modeled on architectural site plans A00-101, A01-102, A02-101B and real site photos.

(function () {
  function setSRGB(tex) {
    if ('sRGBEncoding' in THREE) {
      tex.encoding = THREE.sRGBEncoding;
    } else if ('SRGBColorSpace' in THREE) {
      tex['colorSpace'] = THREE.SRGBColorSpace;
    }
  }

  const ZONES = [
  {
    id: 'overview',
    name: '전체 조감도',
    short: '전체 보기',
    icon: '🗺️',
    area: 'outdoor',
    photoKey: 'photoAerial',
    badge: '대지 6,223㎡ · 연면적 1,222㎡',
    title: '리틀포레스트 봉플레이 (유록길 22)',
    specs: [
      ['소재지', '경북 봉화군 봉화읍 유록길 22 (석평리 1214-21·22)'],
      ['대지 규모', '총 6,223㎡ (약 1,882평) · 계획관리지역'],
      ['주요 건축물', '팔각 매표·휴게동(298㎡) + 실내놀이동(924㎡)'],
      ['야외 어트랙션', '짚코스터(6억) · 네트챌린지(2.65억) · 경관조명']
    ],
    desc: '6회 유찰되었던 봉화군 공공 어린이 놀이시설을 리플레이스(RE:PLAYCE)가 운영재생하는 실증 현장입니다. 실내외 대형 어드벤처와 맞은편 카페 인하원 등 지역 상권이 함께 어우러집니다.',
    camPos: [48, 44, 58],
    camTarget: [-2, 2, 2],
    pinPos: null
  },
  {
    id: 'pavilion',
    name: '팔각 매표·휴게동',
    short: '팔각 매표동',
    icon: '🎪',
    area: 'outdoor',
    photoKey: 'photoPavWindow',
    badge: '18.9m × 18.9m · 297.99㎡',
    title: '팔각 매표·휴게동 (사무동 · 석평리 1214-21)',
    specs: [
      ['건축 형태', '정팔각형 철근콘크리트 · 12면 무지개 원뿔지붕'],
      ['규모 / 높이', '연면적 297.99㎡ · 지상 1층 · 최고높이 8.97m'],
      ['내부 구성', '매표 데스크 · 알파카 중앙 포토존 · 상부 채광창 · 휴게 라운지'],
      ['외부 데크', '목재 옥외휴게데크 43.2㎡ · 맞은편 카페 인하원 제휴 안내']
    ],
    desc: '봉플레이의 상징인 무지개 지붕 팔각 매표·휴게동입니다. 서약 접수·대기 호출·발권 및 팔찌 반납을 진행하며, 아래 버튼을 눌러 매표동 3D 내부로 직접 들어가 보실 수 있습니다!',
    camPos: [38, 17, 25],
    camTarget: [21, 4, 6],
    pinPos: [21, 11.2, 6],
    walkSpot: [21, 16.5],
    canEnterArea: 'pavilion'
  },
  {
    id: 'zipcoaster',
    name: '야외 짚코스터',
    short: '짚코스터',
    icon: '🎢',
    area: 'outdoor',
    photoKey: 'photoZip',
    badge: '4층 발사타워 · 설치비 6억',
    title: '구름협곡 야외 짚코스터',
    specs: [
      ['시설 구성', '4층 그린 철골 발사타워 + 곡선 스카이 레일 트랙'],
      ['안전 설계', '오렌지 충격흡수 지주 · 하부 안전망 · 기상(강풍) 연동 통제'],
      ['설치 규모', '야외 대형 놀이시설 (조성비 600,000,000원)'],
      ['캐릭터 스토리', '봉랑이가 별빛 구슬을 찾아 활강하는 구름협곡 짚코스터']
    ],
    desc: '초록빛 4층 타워에서 출발해 숲속 나무 사이를 곡선 스카이 레일로 시원하게 활강하는 대표 야외 어트랙션입니다. 실시간 기상 풍속 확인 후 안전하게 발권·운영됩니다.',
    camPos: [14, 17, 20],
    camTarget: [-2, 6.5, -2],
    pinPos: [-4, 14.5, -6],
    walkSpot: [1, 1]
  },
  {
    id: 'netchallenge',
    name: '야외 네트챌린지',
    short: '네트챌린지',
    icon: '🕸️',
    area: 'outdoor',
    photoKey: 'photoNet',
    badge: '다층 그물 어드벤처 · 2.65억',
    title: '네트챌린지 숲 어드벤처',
    specs: [
      ['구조 특징', '목재톤 강관 프레임 + 다층 블랙 바운스 네트'],
      ['안전·시각 요소', '핑크·블루·그린 컬러 안전망 + 대형 레드 튜브 슬라이드'],
      ['설치 규모', '야외 대형 놀이시설 (조성비 265,000,000원)'],
      ['캐릭터 스토리', '용감한 두랑이가 슈퍼 점프로 별빛을 모으는 네트 숲']
    ],
    desc: '아이들이 그물 위에서 마음껏 뛰고 오르내리며 대형 레드 튜브 슬라이드로 내려오는 야외 네트 어드벤처입니다. 잔디밭과 어우러져 사계절 숲 체험을 즐길 수 있습니다.',
    camPos: [18, 13, 27],
    camTarget: [5, 4.5, 11],
    pinPos: [5, 10.8, 11],
    walkSpot: [10, 17]
  },
  {
    id: 'indoor',
    name: '실내 놀이동',
    short: '실내 놀이동',
    icon: '🏠',
    area: 'outdoor',
    photoKey: 'photoIndoor',
    badge: '42m × 22m · 924㎡',
    title: '실내 놀이동 (운동시설 · 석평리 1214-22)',
    specs: [
      ['규모 / 높이', '42m × 22m · 연면적 924.0㎡ · 높이 6.55m'],
      ['실내 놀이장', '전용 657.8㎡ — 소프트플레이 · 닌자코스 · 대형 트램펄린'],
      ['편의 시설', '옥외데크(119.9㎡) · 카운터 · 락커룸 · 수유실 · 남녀화장실'],
      ['지붕 디자인', '하늘·무지개·열기구 벽화 지붕 + 오렌지 파사드 포인트']
    ],
    desc: '날씨와 계절에 상관없이 사계절 안전하게 뛰어놀 수 있는 924㎡ 규모 대형 실내 놀이동입니다. 아래 버튼을 눌러 실내 3D 공간 안으로 직접 들어가 보실 수 있습니다!',
    camPos: [-6, 18, 28],
    camTarget: [-24, 4, -1],
    pinPos: [-24, 11.2, -1],
    walkSpot: [-8, 6],
    canEnterArea: 'indoor'
  },
  {
    id: 'plaza',
    name: '진입 광장 · 주차장',
    short: '광장·주차장',
    icon: '🚗',
    area: 'outdoor',
    photoKey: 'photoAerial',
    badge: '4m 순환도로 · 유록길 22',
    title: '진입 광장 · 주차장 · 이웃 상권 연결',
    specs: [
      ['접근 도로', '북측·서측 4m 도로(유록길 22) · 보행자/차량 분리 동선'],
      ['주차 공간', '북측 전용 주차 구획 + 단체 대형버스 회차·하차 지원'],
      ['진입 광장', '원형 패턴 웰컴 광장 · 안내 사인 · 야간 경관조명'],
      ['이웃 상생', '맞은편 카페 인하원(정원·룸 보유) 제휴 안내 연결']
    ],
    desc: '차량과 보행자 동선이 안전하게 분리된 진입 광장과 주차장입니다. 맞은편 카페 인하원과 협력해 아이들이 노는 동안 보호자가 편안히 쉬는 지역 상생 동선을 운영합니다.',
    camPos: [44, 24, 34],
    camTarget: [25, 1.5, 18],
    pinPos: [30, 6.2, 22],
    walkSpot: [27, 21]
  }
];

  const PAVILION_ZONES = [
    {
      id: 'pav_overview',
      name: '매표동 전체 보기',
      short: '매표동 전체',
      icon: '🎪',
      area: 'pavilion',
      photoKey: 'photoPavMain',
      badge: '팔각 매표·휴게동 297.99㎡',
      title: '팔각 매표·휴게동 내부 3D',
      specs: [
        ['중앙 포토존', '주황·터키블루 2단 원형 쿠션 + 알파카 인형 스툴'],
        ['상부 채광창', '정사각형 유리 피라미드 스카이라이트 자연 채광'],
        ['매표·발권', 'POS 매표 데스크 · 입장 팔찌 보관함 · 셀프 서약 키오스크'],
        ['휴게·매점', '생수·어린이 음료 냉장고 · 간식 진열대 · 창가 대리석 테이블']
      ],
      desc: '실제 현장 사진과 평면도(A01-102)를 그대로 옮겨온 팔각 매표·휴게동 내부 3D입니다. 천창 아래 알파카 포토존과 매표 데스크, 통유리 창가 휴게공간을 둘러보세요!',
      camPos: [0, 21, 21],
      camTarget: [0, 1.4, -0.5],
      pinPos: null
    },
    {
      id: 'pav_alpaca',
      name: '중앙 알파카 포토존',
      short: '알파카 포토존',
      icon: '🦙',
      area: 'pavilion',
      photoKey: 'photoPavSkylight',
      badge: '상부 채광창 · 중앙 라운지',
      title: '중앙 알파카 포토존 & 유리 천창',
      specs: [
        ['스카이라이트', '천장 중앙 4면 피라미드 유리 채광창 + 매립 다운라이트'],
        ['시그니처 오브제', '2단 주황·민트 원형 쿠션 소파 + 화이트·그린 알파카 스툴']
      ],
      desc: '파란 하늘이 그대로 내려다보이는 천창 아래 자리한 봉플레이의 첫 포토존입니다. 아이들이 주황·하늘색 쿠션에 앉아 알파카와 기념사진을 남기는 인기 공간입니다.',
      camPos: [6, 9, 10],
      camTarget: [0, 1.8, 0],
      pinPos: [0, 4.4, 0],
      walkSpot: [0, 4.5]
    },
    {
      id: 'pav_desk',
      name: '매표·발권 데스크',
      short: '매표 데스크',
      icon: '🎟️',
      area: 'pavilion',
      photoKey: 'photoPavDesk',
      badge: '접수 · 발권 · 팔찌 반납',
      title: '매표·안내 데스크 (게이트 없는 빠른 입장)',
      specs: [
        ['운영 흐름', '호출 확인 → 보호자 뒷번호 4자리 → 결제·발권 즉시 입장'],
        ['현장 비품', 'POS 단말기 · 컬러 손목밴드 보관함 · 논슬립 양말 안내'],
        ['퇴장 관리', '체류 인원 실시간 관리 및 팔찌 반납 정산 데스크']
      ],
      desc: '대기번호 호출 후 보호자 휴대폰 뒷번호 4자리로 간편하게 발권·입장하고, 퇴장 시 손목밴드를 반납하는 봉플레이 핵심 운영 데스크입니다.',
      camPos: [2, 8.5, 9],
      camTarget: [6.8, 1.5, -1.8],
      pinPos: [7.0, 4.0, -2.0],
      walkSpot: [4.2, -1.2]
    },
    {
      id: 'pav_snack',
      name: '음료·간식 & 휴게 존',
      short: '음료·휴게 존',
      icon: '🧃',
      area: 'pavilion',
      photoKey: 'photoPavWindow',
      badge: '어린이 음료 · 창가 테이블',
      title: '생수·어린이 음료 코너 & 창가 휴게 라운지',
      specs: [
        ['판매 품목', '아이들을 위한 생수 · 어린이 음료 · 간단한 간식'],
        ['지역 상생 원칙', '커피·제조 음료는 판매하지 않고 맞은편 카페 인하원 안내'],
        ['편의 시설', '셀프 서약 키오스크 · 창가 대리석 테이블 · 남녀 화장실']
      ],
      desc: '통유리 너머 야외 네트챌린지가 한눈에 보이는 밝은 창가 휴게공간입니다. 아이들 간식·음료와 셀프 키오스크가 마련되어 있습니다.',
      camPos: [-2, 9.5, 11],
      camTarget: [-6.5, 1.6, -2.2],
      pinPos: [-6.6, 4.1, -2.4],
      walkSpot: [-4.2, -0.5]
    }
  ];

  const INDOOR_ZONES = [
  {
    id: 'in_overview',
    name: '실내 전체 보기',
    short: '실내 전체',
    icon: '🏠',
    area: 'indoor',
    photoKey: 'photoIndoor',
    badge: '실내놀이장 657.8㎡',
    title: '실내 놀이동 내부 3D (42m × 22m)',
    specs: [
      ['바닥 마감', '회색·흰색 체크무늬 충격흡수 안전매트'],
      ['좌측 존', '컬러풀 다층 소프트플레이 정글짐 + 볼풀·슬라이드'],
      ['중앙 존', '블랙 프레임 닌자코스 + 원형 쿠션 스툴(노랑·하늘·주황)'],
      ['우측 존', '대형 트램펄린 파크 + 안전망 + 보호자 쿠션 벤치']
    ],
    desc: '실제 도면(A02-101B)과 실내 사진을 바탕으로 재현한 미니어처 실내 3D 공간입니다. 탐험 모드에서 오른쪽 트램펄린 위에 올라가면 캐릭터가 높게 점프합니다!',
    camPos: [0, 26, 28],
    camTarget: [0, 1.5, 0],
    pinPos: null
  },
  {
    id: 'in_trampoline',
    name: '대형 트램펄린 존',
    short: '트램펄린',
    icon: '🤸',
    area: 'indoor',
    photoKey: 'photoIndoor',
    badge: '노랑·보라 점프 데크',
    title: '실내 대형 트램펄린 파크',
    specs: [
      ['구성', '노랑·보라 안전 패딩 트램펄린 멀티 존'],
      ['안전 설비', '전면 메시 안전망 · 오렌지 상단 프레임 · 외곽 쿠션 벤치'],
      ['필수 안내', '안전한 이용을 위해 논슬립 양말 착용 권장']
    ],
    desc: '아이들이 가장 좋아하는 대형 트램펄린 존입니다. 탐험 모드에서 직접 걸어 들어가 점프해 보세요!',
    camPos: [14, 12, 16],
    camTarget: [11, 1.5, 0],
    pinPos: [11, 5.8, 0]
  },
  {
    id: 'in_ninja',
    name: '중앙 닌자코스',
    short: '닌자코스',
    icon: '🧗',
    area: 'indoor',
    photoKey: 'photoIndoor',
    badge: '밸런스·매달리기 챌린지',
    title: '블랙 프레임 닌자 어드벤처 코스',
    specs: [
      ['구성', '링 매달리기 · 징검다리 밸런스 · 원형 튜브 통과 코스'],
      ['휴게 포인트', '전면 노랑·하늘·주황 대형 원형 쿠션 스툴 3종']
    ],
    desc: '균형감각과 도전정신을 키우는 중앙 닌자 코스입니다. 앞쪽 컬러 쿠션 스툴에서 보호자와 아이들이 잠시 쉬어갈 수 있습니다.',
    camPos: [2, 11, 16],
    camTarget: [0, 2.2, -1],
    pinPos: [0, 5.5, -1]
  },
  {
    id: 'in_softplay',
    name: '소프트플레이 정글짐',
    short: '소프트플레이',
    icon: '🌈',
    area: 'indoor',
    photoKey: 'photoIndoor',
    badge: '유아·어린이 복합 정글짐',
    title: '컬러풀 소프트플레이 & 볼풀존',
    specs: [
      ['구성', '화이트 안전 패딩 2~3층 정글짐 · 슬라이드 · 볼풀'],
      ['편의 동선', '수유실 · 락커룸 · 남녀 화장실 인접 배치']
    ],
    desc: '어린 유아부터 초등학생까지 안전하게 오르고 미끄러지는 대형 소프트플레이 존입니다.',
    camPos: [-12, 12, 16],
    camTarget: [-10, 2.2, -1],
    pinPos: [-10, 5.8, -1]
  }
];

// ----- Procedural Canvas Textures -----
function makeGrassTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#6BC450';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(139, 219, 98, 0.35)' : 'rgba(68, 158, 56, 0.25)';
    ctx.beginPath();
    ctx.arc(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 9, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  setSRGB(tex);
  return tex;
}

function makeIndoorRoofMuralTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const ctx = c.getContext('2d');
  // Sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#4FC3F7');
  sky.addColorStop(0.65, '#B3E5FC');
  sky.addColorStop(1, '#E1F5FE');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 512);

  // Sweeping Rainbow Arch (signature from aerial rendering!)
  const colors = ['#FF5252', '#FF9800', '#FFEB3B', '#66BB6A', '#29B6F6', '#7E57C2'];
  colors.forEach((col, i) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(540, 520, 410 - i * 21, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
  });

  // Fluffy clouds
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  [[190, 120, 42], [235, 118, 34], [155, 128, 30], [820, 110, 45], [868, 115, 34], [780, 122, 30]].forEach(([x, y, r]) => {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  });

  // Cute Hot-Air Balloon
  ctx.fillStyle = '#FF7043';
  ctx.beginPath(); ctx.arc(240, 210, 44, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#FFD54F';
  ctx.beginPath(); ctx.ellipse(240, 210, 20, 44, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6D4C41';
  ctx.fillRect(228, 260, 24, 16);

  // Green hills along roof eaves
  ctx.fillStyle = '#8BC34A';
  ctx.beginPath();
  ctx.moveTo(0, 512);
  ctx.quadraticCurveTo(260, 350, 560, 425);
  ctx.quadraticCurveTo(820, 360, 1024, 430);
  ctx.lineTo(1024, 512);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#558B2F';
  for (let x = 80; x < 980; x += 110) {
    ctx.beginPath();
    ctx.moveTo(x, 455);
    ctx.lineTo(x - 22, 505);
    ctx.lineTo(x + 22, 505);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  setSRGB(tex);
  return tex;
}

function makeCheckerMatTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ECEFF1';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#90A4AE';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillRect(128, 128, 128, 128);
  ctx.strokeStyle = 'rgba(0,0,0,0.08)';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.strokeRect(128, 128, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 8);
  setSRGB(tex);
  return tex;
}

function makeBrickTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#C98A63';
  ctx.fillRect(0, 0, 256, 128);
  const rows = 8;
  const rh = 128 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * 24;
    for (let x = -24; x < 256; x += 48) {
      ctx.fillStyle = (r + x) % 3 === 0 ? '#A95C3D' : '#BC6C47';
      ctx.fillRect(x + offset + 2, r * rh + 2, 44, rh - 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.5);
  setSRGB(tex);
  return tex;
}

function makeAvatarTokenTexture(dataUri, ringHex = '#FFD54F', label = '') {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  setSRGB(tex);

  function draw(img) {
    ctx.clearRect(0, 0, 256, 256);
    // Outer ring
    ctx.beginPath();
    ctx.arc(128, 128, 118, 0, Math.PI * 2);
    ctx.fillStyle = ringHex;
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(128, 128, 104, 0, Math.PI * 2);
    ctx.clip();
    if (img) {
      ctx.drawImage(img, 24, 24, 208, 208);
    } else {
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(0, 0, 256, 256);
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(128, 128, 104, 0, Math.PI * 2);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 6;
    ctx.stroke();
    if (label) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.beginPath();
      ctx.roundRect(58, 204, 140, 38, 19);
      ctx.fill();
      ctx.font = 'bold 24px "Jua", "Pretendard", sans-serif';
      ctx.fillStyle = '#FFF59D';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 128, 224);
    }
    tex.needsUpdate = true;
  }

  draw(null);
  if (dataUri) {
    const img = new Image();
    img.onload = () => draw(img);
    img.src = dataUri;
  }
  return tex;
}

// ----- Stylized Miniature Helper Builders -----
function createMiniatureTree(type = 'pine', scale = 1) {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x795548, roughness: 0.9 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * scale, 0.36 * scale, 1.8 * scale, 7), trunkMat);
  trunk.position.y = 0.9 * scale;
  trunk.castShadow = true;
  g.add(trunk);

  if (type === 'pine') {
    const colors = [0x2E7D32, 0x388E3C, 0x43A047];
    for (let i = 0; i < 3; i++) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry((1.85 - i * 0.42) * scale, (2.3 - i * 0.25) * scale, 8),
        new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.82 })
      );
      cone.position.y = (2.1 + i * 1.15) * scale;
      cone.castShadow = true;
      cone.receiveShadow = true;
      g.add(cone);
    }
  } else {
    const crownColors = [0x66BB6A, 0x81C784, 0x4CAF50];
    const mat = new THREE.MeshStandardMaterial({
      color: crownColors[Math.floor(Math.random() * crownColors.length)],
      roughness: 0.8
    });
    const puff1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45 * scale, 1), mat);
    puff1.position.y = 2.6 * scale;
    puff1.castShadow = true;
    g.add(puff1);
    const puff2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0 * scale, 1), mat);
    puff2.position.set(0.75 * scale, 2.2 * scale, 0.35 * scale);
    puff2.castShadow = true;
    g.add(puff2);
  }
  return g;
}

function createMiniatureCar(colorHex) {
  const car = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.95, 4.1),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35, metalness: 0.15 })
  );
  body.position.y = 0.72;
  body.castShadow = true;
  car.add(body);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.72, 2.15),
    new THREE.MeshStandardMaterial({ color: 0xE0F2FE, roughness: 0.2, metalness: 0.2 })
  );
  cabin.position.set(0, 1.45, -0.15);
  cabin.castShadow = true;
  car.add(cabin);

  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1E293B, roughness: 0.9 });
  [[-1.02, 0.36, 1.2], [1.02, 0.36, 1.2], [-1.02, 0.36, -1.2], [1.02, 0.36, -1.2]].forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.28, 10), wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, wy, wz);
    car.add(w);
  });
  return car;
}

function createStarShardMesh() {
  const g = new THREE.Group();
  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.95, 0),
    new THREE.MeshStandardMaterial({
      color: 0xFFD54F,
      emissive: 0xFFB300,
      emissiveIntensity: 0.75,
      roughness: 0.2,
      metalness: 0.35
    })
  );
  gem.scale.set(1, 1.35, 1);
  g.add(gem);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.35, 0.08, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0x80D8FF, transparent: true, opacity: 0.75 })
  );
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  return g;
}

  function makePavilionFloorTex() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#736A61';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(40, 34, 28, 0.25)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    setSRGB(tex);
    return tex;
  }

  function createAlpacaPlush(scale = 1, lying = false) {
    const g = new THREE.Group();
    const greenFur = new THREE.MeshStandardMaterial({ color: 0xB8C782, roughness: 0.92 });
    const whiteFur = new THREE.MeshStandardMaterial({ color: 0xF7F4EC, roughness: 0.92 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x262626 });

    // Fuzzy sage-green body
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.62, 6, 12), greenFur);
    body.rotation.z = Math.PI / 2;
    body.position.set(0, lying ? 0.32 : 0.66, 0);
    body.castShadow = true;
    g.add(body);

    // 4 cute stubby white legs
    [[-0.28, -0.16], [0.28, -0.16], [-0.28, 0.16], [0.28, 0.16]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.075, lying ? 0.22 : 0.56, 8), whiteFur);
      leg.position.set(lx, lying ? 0.12 : 0.28, lz);
      g.add(leg);
    });

    // Tall signature fluffy white alpaca neck!
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 0.88, 12), whiteFur);
    neck.position.set(0.36, lying ? 0.72 : 1.15, 0);
    neck.rotation.z = lying ? -0.45 : -0.1;
    neck.castShadow = true;
    g.add(neck);

    // Cute rounded alpaca head + ears + eyes
    const head = new THREE.Group();
    head.position.set(lying ? 0.58 : 0.44, lying ? 1.06 : 1.62, 0);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), whiteFur);
    skull.scale.set(1.18, 0.95, 0.92);
    head.add(skull);
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 6), whiteFur);
      ear.position.set(-0.04, 0.24, side * 0.11);
      ear.rotation.x = side * 0.25;
      head.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
      eye.position.set(0.2, 0.04, side * 0.12);
      head.add(eye);
    });
    g.add(head);

    g.scale.setScalar(scale);
    return g;
  }

  // ----- Main World Builder -----
function buildBongPlayWorld(scene) {
  const outdoorGroup = new THREE.Group();
  const indoorGroup = new THREE.Group();
  const pavilionGroup = new THREE.Group();
  indoorGroup.visible = false;
  pavilionGroup.visible = false;
  scene.add(outdoorGroup);
  scene.add(indoorGroup);
  scene.add(pavilionGroup);

  const clickableObjects = [];
  const lampBulbs = [];
  const windowEmissives = [];
  const swayingTrees = [];
  const clouds = [];

  function tagClickable(obj, zoneId) {
    obj.traverse((child) => {
      if (child.isMesh) child.userData.zoneId = zoneId;
    });
    clickableObjects.push(obj);
  }

  // =========================================================================
  // 1. OUTDOOR FLOATING MINIATURE DIORAMA BASE (Site 6,223㎡)
  // =========================================================================
  const grassTex = makeGrassTexture();
  const islandShape = new THREE.Shape();
  // Organic rounded hilltop parcel matching A00-101 teardrop outline
  islandShape.moveTo(-46, -16);
  islandShape.bezierCurveTo(-48, -32, -16, -38, 18, -34);
  islandShape.bezierCurveTo(46, -30, 52, -4, 46, 22);
  islandShape.bezierCurveTo(40, 38, 8, 38, -22, 32);
  islandShape.bezierCurveTo(-46, 26, -50, 4, -46, -16);

  // Top grass plateau (offset by -bevelThickness so flat top lawn sits cleanly at y = 0!)
  const topGeo = new THREE.ExtrudeGeometry(islandShape, { depth: 1.4, bevelEnabled: true, bevelThickness: 0.6, bevelSize: 0.8, bevelSegments: 3 });
  topGeo.rotateX(Math.PI / 2);
  const topMesh = new THREE.Mesh(topGeo, new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.88 }));
  topMesh.position.y = -0.6;
  topMesh.receiveShadow = true;
  topMesh.userData.walkable = 'outdoor';
  outdoorGroup.add(topMesh);

  // Diorama layered soil & stone skirt beneath grass (gives adorable miniature toy-island look!)
  const soilGeo = new THREE.ExtrudeGeometry(islandShape, { depth: 4.5, bevelEnabled: true, bevelThickness: 0.5, bevelSize: 0.4, bevelSegments: 2 });
  soilGeo.rotateX(Math.PI / 2);
  const soilMesh = new THREE.Mesh(soilGeo, new THREE.MeshStandardMaterial({ color: 0x8D6E63, roughness: 0.95 }));
  soilMesh.position.y = -2.3;
  outdoorGroup.add(soilMesh);

  const rockGeo = new THREE.ExtrudeGeometry(islandShape, { depth: 3.5, bevelEnabled: false });
  rockGeo.rotateX(Math.PI / 2);
  const rockMesh = new THREE.Mesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0x546E7A, roughness: 0.96 }));
  rockMesh.position.y = -6.8;
  rockMesh.scale.set(0.95, 1, 0.95);
  outdoorGroup.add(rockMesh);

  // Perimeter 4m Road (유록길) wrapping front-south & west
  const roadCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-42, 0.14, 10),
    new THREE.Vector3(-25, 0.14, 24),
    new THREE.Vector3(6, 0.14, 30),
    new THREE.Vector3(34, 0.14, 28),
    new THREE.Vector3(44, 0.14, 8),
    new THREE.Vector3(38, 0.14, -18),
    new THREE.Vector3(10, 0.14, -30),
    new THREE.Vector3(-26, 0.14, -26)
  ]);
  const roadRibbon = new THREE.Mesh(
    new THREE.TubeGeometry(roadCurve, 80, 2.35, 6, false),
    new THREE.MeshStandardMaterial({ color: 0x455A64, roughness: 0.92 })
  );
  roadRibbon.scale.set(1, 0.08, 1);
  roadRibbon.position.y = 0.06;
  roadRibbon.receiveShadow = true;
  outdoorGroup.add(roadRibbon);

  // Warm Sandy-Beige Park Footpaths connecting Plaza -> Pavilion -> Net -> Zip -> Indoor Hall
  const pathMat = new THREE.MeshStandardMaterial({ color: 0xE6D5B8, roughness: 0.9 });
  const parkPathCurve1 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(30, 0.14, 22),
    new THREE.Vector3(21, 0.14, 17),
    new THREE.Vector3(8, 0.14, 17),
    new THREE.Vector3(-4, 0.14, 10),
    new THREE.Vector3(-9, 0.14, 3)
  ]);
  const path1 = new THREE.Mesh(new THREE.TubeGeometry(parkPathCurve1, 48, 2.1, 6, false), pathMat);
  path1.scale.set(1, 0.06, 1);
  path1.position.y = 0.08;
  path1.receiveShadow = true;
  outdoorGroup.add(path1);

  const parkPathCurve2 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(14, 0.14, -18),
    new THREE.Vector3(12, 0.14, -6),
    new THREE.Vector3(10, 0.14, 8),
    new THREE.Vector3(20, 0.14, 16)
  ]);
  const path2 = new THREE.Mesh(new THREE.TubeGeometry(parkPathCurve2, 32, 1.75, 6, false), pathMat);
  path2.scale.set(1, 0.06, 1);
  path2.position.y = 0.08;
  path2.receiveShadow = true;
  outdoorGroup.add(path2);

  // =========================================================================
  // 2. OCTAGONAL RAINBOW-ROOF PAVILION (팔각 매표·휴게동 · A01-102/A01-201)
  // =========================================================================
  const pavilion = new THREE.Group();
  pavilion.position.set(21, 0, 6);

  // Stone podium
  const pavBase = new THREE.Mesh(
    new THREE.CylinderGeometry(9.6, 10.1, 0.65, 8),
    new THREE.MeshStandardMaterial({ color: 0xCFD8DC, roughness: 0.85 })
  );
  pavBase.position.y = 0.32;
  pavBase.receiveShadow = true;
  pavilion.add(pavBase);

  // Octagonal brick lower wall
  const brickTex = makeBrickTexture();
  const pavBrick = new THREE.Mesh(
    new THREE.CylinderGeometry(8.9, 8.9, 1.5, 8),
    new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.88 })
  );
  pavBrick.position.y = 1.4;
  pavBrick.castShadow = true;
  pavBrick.receiveShadow = true;
  pavilion.add(pavBrick);

  // Octagonal glass upper gallery (glows warmly at dusk/night!)
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xB3E5FC,
    emissive: 0xFFE082,
    emissiveIntensity: 0.08,
    roughness: 0.15,
    metalness: 0.25
  });
  windowEmissives.push(glassMat);
  const pavGlass = new THREE.Mesh(new THREE.CylinderGeometry(8.65, 8.65, 2.35, 8), glassMat);
  pavGlass.position.y = 3.3;
  pavilion.add(pavGlass);

  // 8 corner white structural mullions
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 3.9, 6),
      new THREE.MeshStandardMaterial({ color: 0xECEFF1, roughness: 0.5 })
    );
    col.position.set(Math.cos(a) * 8.85, 2.6, Math.sin(a) * 8.85);
    col.castShadow = true;
    pavilion.add(col);
  }

  // Signature 12-Color Rainbow Conical Roof (matching aerial rendering!)
  const rainbowRoofColors = [
    0xFF5252, 0xFF7043, 0xFFA726, 0xFFD54F, 0xAED581, 0x4DB6AC,
    0x29B6F6, 0x5C6BC0, 0x7E57C2, 0xAB47BC, 0xEC407A, 0xEF5350
  ];
  const segCount = rainbowRoofColors.length;
  for (let i = 0; i < segCount; i++) {
    const thetaStart = (i / segCount) * Math.PI * 2;
    const thetaLen = (1 / segCount) * Math.PI * 2 + 0.01;
    const slice = new THREE.Mesh(
      new THREE.ConeGeometry(10.5, 3.7, 2, 1, false, thetaStart, thetaLen),
      new THREE.MeshStandardMaterial({ color: rainbowRoofColors[i], roughness: 0.52 })
    );
    slice.position.y = 6.3;
    slice.castShadow = true;
    slice.receiveShadow = true;
    pavilion.add(slice);
  }

  // Top Octagonal Skylight Lantern (상부 채광창 · height 8.97m)
  const skylightBase = new THREE.Mesh(
    new THREE.CylinderGeometry(2.1, 2.3, 0.75, 8),
    new THREE.MeshStandardMaterial({ color: 0xFFFFFF, emissive: 0xFFF59D, emissiveIntensity: 0.25, roughness: 0.2 })
  );
  skylightBase.position.y = 8.1;
  windowEmissives.push(skylightBase.material);
  pavilion.add(skylightBase);

  const skylightCap = new THREE.Mesh(
    new THREE.ConeGeometry(2.4, 1.0, 8),
    new THREE.MeshStandardMaterial({ color: 0xE0F7FA, roughness: 0.2 })
  );
  skylightCap.position.y = 8.95;
  pavilion.add(skylightCap);

  // Wooden Outdoor Deck (옥외휴게데크 43.2㎡) facing plaza + Glowing Pavilion Entrance Portal
  const pavDeck = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 0.55, 4.2),
    new THREE.MeshStandardMaterial({ color: 0xBC8F61, roughness: 0.88 })
  );
  pavDeck.position.set(0, 0.3, 9.2);
  pavDeck.receiveShadow = true;
  pavilion.add(pavDeck);

  const pavDoorGlow = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 2.9, 0.38),
    new THREE.MeshStandardMaterial({ color: 0x69F0AE, emissive: 0x00E676, emissiveIntensity: 0.52, roughness: 0.2 })
  );
  pavDoorGlow.position.set(0, 1.85, 8.75);
  pavilion.add(pavDoorGlow);

  tagClickable(pavilion, 'pavilion');
  outdoorGroup.add(pavilion);

  const outdoorPavilionDoorPos = new THREE.Vector3(21, 0, 16.2);

  // =========================================================================
  // 3. INDOOR PLAY HALL (실내놀이동 · 42m×22m · A02-101B + Aerial Mural Roof)
  // =========================================================================
  const indoorHall = new THREE.Group();
  indoorHall.position.set(-24, 0, -1);
  indoorHall.rotation.y = 0.24;

  // Main building charcoal body (34m x 18m miniature scale)
  const hallW = 34;
  const hallD = 18.5;
  const hallH = 5.4;
  const hallBody = new THREE.Mesh(
    new THREE.BoxGeometry(hallW, hallH, hallD),
    new THREE.MeshStandardMaterial({ color: 0x455A64, roughness: 0.72 })
  );
  hallBody.position.y = hallH / 2 + 0.15;
  hallBody.castShadow = true;
  hallBody.receiveShadow = true;
  indoorHall.add(hallBody);

  // Signature bright orange roof fascia trim (from real photo!)
  const orangeTrim = new THREE.Mesh(
    new THREE.BoxGeometry(hallW + 0.5, 0.65, hallD + 0.5),
    new THREE.MeshStandardMaterial({ color: 0xFF7043, roughness: 0.45 })
  );
  orangeTrim.position.y = hallH + 0.2;
  indoorHall.add(orangeTrim);

  // Pitched Rainbow-Sky Mural Roof
  const muralTex = makeIndoorRoofMuralTexture();
  const roofMat = new THREE.MeshStandardMaterial({ map: muralTex, roughness: 0.55 });
  const roofSlopeW = hallD * 0.56;
  const roofL = new THREE.Mesh(new THREE.BoxGeometry(hallW + 1.2, 0.38, roofSlopeW), roofMat);
  roofL.position.set(0, hallH + 1.65, -hallD * 0.25);
  roofL.rotation.x = -0.26;
  roofL.castShadow = true;
  indoorHall.add(roofL);

  const roofR = new THREE.Mesh(new THREE.BoxGeometry(hallW + 1.2, 0.38, roofSlopeW), roofMat);
  roofR.position.set(0, hallH + 1.65, hallD * 0.25);
  roofR.rotation.x = 0.26;
  roofR.castShadow = true;
  indoorHall.add(roofR);

  // Side windows along front/back walls (matching A02-401 & photo)
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xE1F5FE,
    emissive: 0xFFF59D,
    emissiveIntensity: 0.12,
    roughness: 0.2
  });
  windowEmissives.push(winMat);
  for (let i = -3; i <= 3; i++) {
    const wx = i * 4.1;
    const wf = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.9), winMat);
    wf.position.set(wx, 2.7, hallD / 2 + 0.05);
    indoorHall.add(wf);
    const wb = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.9), winMat);
    wb.position.set(wx, 2.7, -hallD / 2 - 0.05);
    wb.rotation.y = Math.PI;
    indoorHall.add(wb);
  }

  // East Entry Deck (옥외휴게데크 119.9㎡) + Glowing Entrance Portal
  const hallDeck = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 0.45, 12.5),
    new THREE.MeshStandardMaterial({ color: 0xBC8F61, roughness: 0.88 })
  );
  hallDeck.position.set(hallW / 2 + 2.0, 0.25, 0);
  hallDeck.receiveShadow = true;
  indoorHall.add(hallDeck);

  const doorGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 3.2, 4.4),
    new THREE.MeshStandardMaterial({ color: 0x69F0AE, emissive: 0x00E676, emissiveIntensity: 0.55, roughness: 0.2 })
  );
  doorGlow.position.set(hallW / 2 + 0.05, 1.9, 1.2);
  indoorHall.add(doorGlow);

  tagClickable(indoorHall, 'indoor');
  outdoorGroup.add(indoorHall);

  // World-space door trigger for walking into Indoor Play Hall
  const outdoorDoorWorldPos = new THREE.Vector3(-6.2, 0, 2.5);

  // =========================================================================
  // 4. OUTDOOR ZIPCOASTER (야외 짚코스터 · 4-Story Green Tower + Curved Rail)
  // =========================================================================
  const zipGroup = new THREE.Group();
  const towerPos = new THREE.Vector3(-4, 0, -6);
  const greenSteel = new THREE.MeshStandardMaterial({ color: 0x0F8A5F, roughness: 0.45, metalness: 0.3 });

  // 4-Story Launch Tower
  const tW = 4.6, tD = 4.6, tH = 11.4;
  [[-tW / 2, -tD / 2], [tW / 2, -tD / 2], [-tW / 2, tD / 2], [tW / 2, tD / 2]].forEach(([px, pz]) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.38, tH, 0.38), greenSteel);
    col.position.set(towerPos.x + px, tH / 2, towerPos.z + pz);
    col.castShadow = true;
    zipGroup.add(col);
  });

  // 4 floor landings inside launch tower
  for (let fl = 1; fl <= 4; fl++) {
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(tW + 0.2, 0.24, tD + 0.2),
      new THREE.MeshStandardMaterial({ color: 0x1B9C6E, roughness: 0.6 })
    );
    deck.position.set(towerPos.x, fl * 2.55, towerPos.z);
    deck.castShadow = true;
    zipGroup.add(deck);
  }

  // Translucent Mint-Green Canopy Roof on Tower (matching real photo!)
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(tW + 1.2, 0.22, tD + 1.2),
    new THREE.MeshStandardMaterial({ color: 0xB9F6CA, transparent: true, opacity: 0.85, roughness: 0.25 })
  );
  canopy.position.set(towerPos.x, tH + 0.3, towerPos.z);
  canopy.rotation.z = 0.14;
  zipGroup.add(canopy);

  // Sweeping Elevated Curved Metallic Zipcoaster Track (CatmullRomCurve3!)
  const zipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-4, 9.6, -4),
    new THREE.Vector3(3, 8.7, -9),
    new THREE.Vector3(10, 7.6, -4),
    new THREE.Vector3(9, 6.8, 4),
    new THREE.Vector3(2, 6.2, 6),
    new THREE.Vector3(-4, 6.8, 1),
    new THREE.Vector3(-6, 8.2, -3)
  ], true);

  const railMat = new THREE.MeshStandardMaterial({
    color: 0xCFD8DC,
    emissive: 0x40C4FF,
    emissiveIntensity: 0.08,
    metalness: 0.72,
    roughness: 0.25
  });
  windowEmissives.push(railMat);
  const railTube = new THREE.Mesh(new THREE.TubeGeometry(zipCurve, 90, 0.22, 8, true), railMat);
  railTube.castShadow = true;
  zipGroup.add(railTube);

  // Tall Silver Support Poles with Signature BRIGHT ORANGE Padded Bases!
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xB0BEC5, metalness: 0.6, roughness: 0.3 });
  const padMat = new THREE.MeshStandardMaterial({ color: 0xFF6D00, roughness: 0.55 });
  for (let i = 0; i < 7; i++) {
    const pt = zipCurve.getPoint(i / 7);
    const poleH = pt.y + 1.6;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, poleH, 10), poleMat);
    pole.position.set(pt.x, poleH / 2, pt.z);
    pole.castShadow = true;
    zipGroup.add(pole);

    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 2.3, 10), padMat);
    pad.position.set(pt.x, 1.15, pt.z);
    zipGroup.add(pad);
  }

  // Animated Zipcoaster Glider carrying real 3D Bongrangi!
  const zipGlider = new THREE.Group();
  const trolley = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.45, 1.25),
    new THREE.MeshStandardMaterial({ color: 0xFF4081, emissive: 0xFF4081, emissiveIntensity: 0.35 })
  );
  zipGlider.add(trolley);
  const harness = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.35, 6), poleMat);
  harness.position.y = -0.7;
  zipGlider.add(harness);
  const gliderRider = window.BONGPLAY_CHARS.createCharacter3D('bongrangi', { showAura: false });
  gliderRider.root.scale.setScalar(0.75);
  gliderRider.root.position.set(0, -2.55, 0);
  zipGlider.add(gliderRider.root);
  zipGroup.add(zipGlider);

  tagClickable(zipGroup, 'zipcoaster');
  outdoorGroup.add(zipGroup);

  // =========================================================================
  // 5. OUTDOOR NET CHALLENGE (야외 네트챌린지 · Brown Pillars + Colorful Nets + Red Slide)
  // =========================================================================
  const netGroup = new THREE.Group();
  netGroup.position.set(5, 0, 11);

  const brownPillarMat = new THREE.MeshStandardMaterial({ color: 0x795548, roughness: 0.65 });
  const silverFootMat = new THREE.MeshStandardMaterial({ color: 0xB0BEC5, metalness: 0.6, roughness: 0.35 });

  // 7 hexagonal-grid brown steel pillars
  const pillarCoords = [
    [-4.8, -3.2], [0, -4.4], [4.8, -3.2],
    [-5.2, 2.6], [0, 0.4], [5.2, 2.6], [0, 4.8]
  ];
  pillarCoords.forEach(([px, pz]) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 7.6, 8), brownPillarMat);
    p.position.set(px, 3.8, pz);
    p.castShadow = true;
    netGroup.add(p);

    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 1.3, 8), silverFootMat);
    foot.position.set(px, 0.65, pz);
    netGroup.add(foot);
  });

  // Top horizontal tie beams
  for (let i = 0; i < pillarCoords.length; i++) {
    const a = pillarCoords[i];
    const b = pillarCoords[(i + 1) % pillarCoords.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 6.8) {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, len, 6), brownPillarMat);
      beam.position.set((a[0] + b[0]) / 2, 7.3, (a[1] + b[1]) / 2);
      beam.rotation.z = Math.PI / 2;
      beam.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
      netGroup.add(beam);
    }
  }

  // Elevated Black Bounce-Net Floors
  const blackNetMat = new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.9, side: THREE.DoubleSide });
  const floor1 = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.4, 0.25, 6), blackNetMat);
  floor1.position.set(0, 3.1, 0.3);
  floor1.castShadow = true;
  netGroup.add(floor1);

  const floor2 = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.1, 0.25, 6), blackNetMat);
  floor2.position.set(-1.5, 5.1, -1.0);
  netGroup.add(floor2);

  // Vibrant Pink, Cyan-Blue, and Emerald-Green Vertical Mesh Walls (exact colors from photo!)
  const wallDefs = [
    { pos: [-2.4, 4.4, 2.2], rotY: 0.42, w: 5.2, col: 0xFF4081 },
    { pos: [2.6, 4.4, 2.2], rotY: -0.42, w: 5.2, col: 0x00E676 },
    { pos: [-2.4, 4.8, -2.8], rotY: -0.35, w: 5.2, col: 0x00B0FF },
    { pos: [2.5, 4.8, -2.8], rotY: 0.35, w: 5.2, col: 0xFF4081 }
  ];
  wallDefs.forEach((wd) => {
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(wd.w, 2.6),
      new THREE.MeshStandardMaterial({ color: wd.col, transparent: true, opacity: 0.62, side: THREE.DoubleSide, roughness: 0.6 })
    );
    wall.position.set(...wd.pos);
    wall.rotation.y = wd.rotY;
    netGroup.add(wall);
  });

  // Signature Curved Bright Red/Pink Tube Slide descending from Net Challenge!
  const slideCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.6, 3.3, 1.5),
    new THREE.Vector3(-4.8, 2.4, 3.2),
    new THREE.Vector3(-6.2, 1.2, 4.5),
    new THREE.Vector3(-7.0, 0.55, 5.2)
  ]);
  const redSlide = new THREE.Mesh(
    new THREE.TubeGeometry(slideCurve, 24, 0.62, 10, false),
    new THREE.MeshStandardMaterial({ color: 0xE91E63, roughness: 0.32 })
  );
  redSlide.castShadow = true;
  netGroup.add(redSlide);

  tagClickable(netGroup, 'netchallenge');
  outdoorGroup.add(netGroup);

  // =========================================================================
  // 6. ENTRANCE PLAZA, PARKING LOT & PARK LAMPS
  // =========================================================================
  const plazaGroup = new THREE.Group();

  // Circular stone entrance plaza
  const plazaDisk = new THREE.Mesh(
    new THREE.CylinderGeometry(5.8, 6.0, 0.16, 24),
    new THREE.MeshStandardMaterial({ color: 0xEFEBE9, roughness: 0.85 })
  );
  plazaDisk.position.set(30, 0.1, 22);
  plazaDisk.receiveShadow = true;
  plazaGroup.add(plazaDisk);

  const plazaRing = new THREE.Mesh(
    new THREE.RingGeometry(2.8, 3.6, 24),
    new THREE.MeshStandardMaterial({ color: 0xF48FB1, side: THREE.DoubleSide, roughness: 0.8 })
  );
  plazaRing.rotation.x = -Math.PI / 2;
  plazaRing.position.set(30, 0.2, 22);
  plazaGroup.add(plazaRing);

  // Iconic Vertical Red Welcome Sign Monument (from aerial rendering!)
  const welcomeSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 4.2, 0.38),
    new THREE.MeshStandardMaterial({ color: 0xD32F2F, roughness: 0.4 })
  );
  welcomeSign.position.set(34.5, 2.1, 23.5);
  welcomeSign.castShadow = true;
  plazaGroup.add(welcomeSign);

  // North Parking Lot with crisp bays & pastel miniature cars
  const parkingPad = new THREE.Mesh(
    new THREE.BoxGeometry(26, 0.18, 12.5),
    new THREE.MeshStandardMaterial({ color: 0x546E7A, roughness: 0.9 })
  );
  parkingPad.position.set(8, 0.1, -22);
  parkingPad.receiveShadow = true;
  plazaGroup.add(parkingPad);

  const carPalette = [0xFF8A65, 0x4FC3F7, 0xFFD54F, 0xAED581, 0xCE93D8, 0xFFFFFF, 0xF06292];
  for (let i = 0; i < 7; i++) {
    const px = -2 + i * 3.3;
    const stripe = new THREE.Mesh(
      new THREE.PlaneGeometry(0.18, 4.6),
      new THREE.MeshBasicMaterial({ color: 0xFFFFFF })
    );
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(px - 1.6, 0.21, -24.5);
    plazaGroup.add(stripe);

    if (i !== 3) {
      const car = createMiniatureCar(carPalette[i % carPalette.length]);
      car.position.set(px, 0.2, -24.5);
      plazaGroup.add(car);
    }
  }

  tagClickable(plazaGroup, 'plaza');
  outdoorGroup.add(plazaGroup);

  // 14 Landscape Park Lamps (경관조명 가로등)
  const lampCoords = [
    [27, 20], [23, 18], [16, 17], [11, 16], [4, 17], [-3, 12], [-7, 6],
    [13, -1], [12, -10], [12, -16], [28, 13], [31, 4], [-14, 14], [-34, 12]
  ];
  const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x37474F, metalness: 0.5, roughness: 0.4 });
  lampCoords.forEach(([lx, lz]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 3.6, 6), lampPoleMat);
    pole.position.set(lx, 1.8, lz);
    pole.castShadow = true;
    outdoorGroup.add(pole);

    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xFFF9C4,
      emissive: 0xFFD54F,
      emissiveIntensity: 0.15
    });
    lampBulbs.push(bulbMat);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), bulbMat);
    bulb.position.set(lx, 3.7, lz);
    outdoorGroup.add(bulb);
  });

  // 65 Baekdudaegan Miniature Pine & Deciduous Trees
  const treeSpots = [
    // Zipcoaster inner grove (seen in real photo!)
    [2, -3], [5, -1], [1, 2], [-1, 1], [6, -6],
    // Perimeter lush forest
    [-40, -14], [-38, -20], [-30, -22], [-22, -22], [-14, -22], [-8, -18],
    [24, -24], [30, -18], [35, -10], [36, -2], [38, 6], [36, 14],
    [-42, -2], [-42, 6], [-36, 16], [-26, 20], [-18, 22], [-10, 22],
    [0, 24], [10, 25], [18, 25], [24, 26], [36, 26],
    [-44, -8], [-20, -28], [-6, -28], [22, -28], [32, -22],
    [-34, -18], [-12, 16], [14, 21], [29, -4], [33, 9],
    [-28, 16], [-2, 19], [16, -12], [22, -14], [28, -12]
  ];
  treeSpots.forEach(([tx, tz], i) => {
    const t = createMiniatureTree(i % 3 === 0 ? 'broad' : 'pine', 0.85 + (i % 4) * 0.16);
    t.position.set(tx, 0, tz);
    t.rotation.y = i * 1.1;
    t.userData.phase = i * 0.7;
    swayingTrees.push(t);
    outdoorGroup.add(t);
  });

  // Floating Miniature Clouds
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.9, transparent: true, opacity: 0.88 });
  for (let i = 0; i < 6; i++) {
    const cg = new THREE.Group();
    [[0, 0, 0, 2.8], [2.4, -0.3, 0.4, 2.1], [-2.3, -0.4, -0.3, 2.0]].forEach(([cx, cy, cz, r]) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 10), cloudMat);
      m.position.set(cx, cy, cz);
      cg.add(m);
    });
    cg.position.set(-45 + i * 20, 22 + (i % 3) * 3.5, -24 + (i % 2) * 34);
    cg.userData.speed = 0.015 + (i % 3) * 0.008;
    clouds.push(cg);
    outdoorGroup.add(cg);
  }

  // =========================================================================
  // 7. INDOOR PLAY HALL 3D DIORAMA (Faithful to photo & A02-101B!)
  // =========================================================================
  const inW = 36, inD = 20;
  const checkerTex = makeCheckerMatTexture();
  const inFloor = new THREE.Mesh(
    new THREE.BoxGeometry(inW, 0.8, inD),
    new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.75 })
  );
  inFloor.position.y = -0.4;
  inFloor.receiveShadow = true;
  inFloor.userData.walkable = 'indoor';
  indoorGroup.add(inFloor);

  // Miniature wood diorama frame around indoor floor
  const inSkirt = new THREE.Mesh(
    new THREE.BoxGeometry(inW + 1.2, 2.2, inD + 1.2),
    new THREE.MeshStandardMaterial({ color: 0x546E7A, roughness: 0.9 })
  );
  inSkirt.position.y = -1.6;
  indoorGroup.add(inSkirt);

  // Cutaway Back & Side Walls (front wall open for miniature diorama viewing!)
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xF8FAFC, roughness: 0.85 });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(inW + 0.6, 5.8, 0.45), wallMat);
  backWall.position.set(0, 2.9, -inD / 2);
  backWall.receiveShadow = true;
  indoorGroup.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.8, inD), wallMat);
  leftWall.position.set(-inW / 2, 2.9, 0);
  indoorGroup.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.8, inD), wallMat);
  rightWall.position.set(inW / 2, 2.9, 0);
  indoorGroup.add(rightWall);

  // Glowing Exit Door back to Outdoor Park!
  const indoorExitPortal = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 3.2, 0.45),
    new THREE.MeshStandardMaterial({ color: 0x69F0AE, emissive: 0x00E676, emissiveIntensity: 0.65 })
  );
  indoorExitPortal.position.set(-13.5, 1.6, inD / 2 - 0.3);
  indoorGroup.add(indoorExitPortal);

  // LEFT ZONE: Colorful Multi-Story Soft-Play Jungle Gym (matching photo!)
  const softPlay = new THREE.Group();
  softPlay.position.set(-10.5, 0, -1.5);
  const frameWhite = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.5 });
  const spColors = [0x29B6F6, 0xFF9800, 0x66BB6A, 0xFFEB3B, 0xEC407A];
  for (let gx = -5; gx <= 5; gx += 2.5) {
    for (let gz = -5; gz <= 5; gz += 5) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 4.4, 8), frameWhite);
      post.position.set(gx, 2.2, gz);
      post.castShadow = true;
      softPlay.add(post);
    }
  }
  // 2 decks + colorful play cubes
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xFFAB40, roughness: 0.6 });
  const spDeck1 = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.3, 10.0), deckMat);
  spDeck1.position.y = 2.1;
  softPlay.add(spDeck1);
  spColors.forEach((col, i) => {
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 1.6, 0.35),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 })
    );
    panel.position.set(-4 + i * 2.0, 1.2 + (i % 2) * 1.8, 5.05);
    panel.castShadow = true;
    softPlay.add(panel);
  });
  // Cyan Ball Pit!
  const ballPit = new THREE.Mesh(
    new THREE.BoxGeometry(5.5, 0.7, 4.2),
    new THREE.MeshStandardMaterial({ color: 0x4FC3F7, roughness: 0.45 })
  );
  ballPit.position.set(2.2, 0.35, -2.5);
  softPlay.add(ballPit);
  tagClickable(softPlay, 'in_softplay');
  indoorGroup.add(softPlay);

  // CENTER ZONE: Black Steel Ninja Course + 3 Iconic Round Cushion Stools (Yellow, Cyan, Orange!)
  const ninjaGroup = new THREE.Group();
  const blackSteel = new THREE.MeshStandardMaterial({ color: 0x1E293B, roughness: 0.4, metalness: 0.4 });
  [[-2.5, -5], [2.5, -5], [-2.5, 1.2], [2.5, 1.2]].forEach(([nx, nz]) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.2, 0.24), blackSteel);
    col.position.set(nx, 2.1, nz);
    col.castShadow = true;
    ninjaGroup.add(col);
  });
  const topBar1 = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.24, 0.24), blackSteel);
  topBar1.position.set(0, 4.1, -5);
  ninjaGroup.add(topBar1);
  const topBar2 = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.24, 0.24), blackSteel);
  topBar2.position.set(0, 4.1, 1.2);
  ninjaGroup.add(topBar2);
  [-1.5, 0, 1.5].forEach((rx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 6.2), blackSteel);
    rail.position.set(rx, 4.1, -1.9);
    ninjaGroup.add(rail);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 8, 16), blackSteel);
    ring.position.set(rx, 2.4, -1.9);
    ninjaGroup.add(ring);
  });

  // 3 Signature Round Cushion Stools from real indoor photo: Yellow, Sky Blue, Orange!
  [[-3.2, 0xFFD600], [0, 0x29B6F6], [3.2, 0xFF6D00]].forEach(([sx, scol]) => {
    const stool = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 0.72, 20),
      new THREE.MeshStandardMaterial({ color: scol, roughness: 0.55 })
    );
    stool.position.set(sx, 0.36, 4.8);
    stool.castShadow = true;
    stool.receiveShadow = true;
    ninjaGroup.add(stool);
  });
  tagClickable(ninjaGroup, 'in_ninja');
  indoorGroup.add(ninjaGroup);

  // RIGHT ZONE: Giant Yellow & Purple Trampoline Park with Orange Trim + Grey Cushioned Benches!
  const trampGroup = new THREE.Group();
  trampGroup.position.set(11.2, 0, 0);

  const trampBase = new THREE.Mesh(
    new THREE.BoxGeometry(11.2, 0.9, 15.6),
    new THREE.MeshStandardMaterial({ color: 0xFFD54F, roughness: 0.6 })
  );
  trampBase.position.y = 0.45;
  trampBase.receiveShadow = true;
  trampGroup.add(trampBase);

  // Black bounce mats with yellow & purple padding stripes
  const bounceMat = new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.85 });
  for (let tx = -3.2; tx <= 3.2; tx += 3.2) {
    for (let tz = -5; tz <= 5; tz += 3.3) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.14, 2.5), bounceMat);
      pad.position.set(tx, 0.94, tz);
      trampGroup.add(pad);
    }
  }
  // Purple inner edge strip
  const purpleEdge = new THREE.Mesh(
    new THREE.BoxGeometry(11.3, 0.25, 1.2),
    new THREE.MeshStandardMaterial({ color: 0xBA68C8, roughness: 0.6 })
  );
  purpleEdge.position.set(0, 0.92, -7.2);
  trampGroup.add(purpleEdge);

  // Orange top fascia + translucent safety mesh enclosure (exact match to indoor photo!)
  const orangeRail = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.5, 16.0),
    new THREE.MeshStandardMaterial({ color: 0xFF7043, roughness: 0.45 })
  );
  orangeRail.position.set(-5.6, 4.1, 0);
  trampGroup.add(orangeRail);

  const meshWall = new THREE.Mesh(
    new THREE.PlaneGeometry(15.6, 3.1),
    new THREE.MeshStandardMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
  );
  meshWall.rotation.y = Math.PI / 2;
  meshWall.position.set(-5.6, 2.4, 0);
  trampGroup.add(meshWall);

  // Grey cushioned perimeter benches along left of trampoline
  for (let bz = -6; bz <= 6; bz += 2.4) {
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.72, 2.0),
      new THREE.MeshStandardMaterial({ color: bz % 4 === 0 ? 0xB0BEC5 : 0xCFD8DC, roughness: 0.8 })
    );
    bench.position.set(-6.3, 0.36, bz);
    bench.castShadow = true;
    trampGroup.add(bench);
  }

  tagClickable(trampGroup, 'in_trampoline');
  indoorGroup.add(trampGroup);

  // =========================================================================
  // 7B. OCTAGONAL TICKET PAVILION INTERIOR 3D DIORAMA (Faithful to 5 real photos + A01-102!)
  // =========================================================================
  const pavFloorTex = makePavilionFloorTex();
  const pavInFloor = new THREE.Mesh(
    new THREE.CylinderGeometry(12.2, 12.2, 0.8, 8),
    new THREE.MeshStandardMaterial({ map: pavFloorTex, roughness: 0.78 })
  );
  pavInFloor.rotation.y = Math.PI / 8;
  pavInFloor.position.y = -0.4;
  pavInFloor.receiveShadow = true;
  pavInFloor.userData.walkable = 'pavilion';
  pavilionGroup.add(pavInFloor);

  // Miniature wood/brick diorama skirt underneath octagonal pavilion floor
  const pavInSkirt = new THREE.Mesh(
    new THREE.CylinderGeometry(12.6, 12.2, 2.2, 8),
    new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.9 })
  );
  pavInSkirt.rotation.y = Math.PI / 8;
  pavInSkirt.position.y = -1.6;
  pavilionGroup.add(pavInSkirt);

  // Octagonal Cutaway White Interior Walls (back 5 sides closed, front 3 sides open for dollhouse view!)
  const pavWallMat = new THREE.MeshStandardMaterial({ color: 0xF7F7F5, roughness: 0.85 });
  const baseBoardMat = new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.7 });
  const woodDoorMat = new THREE.MeshStandardMaterial({ color: 0xA1887F, roughness: 0.72 });
  const sideLen = 2 * 11.4 * Math.sin(Math.PI / 8); // ~8.72m per octagon face
  // Angles for back 5 octagon walls (leaving front +Z open so camera sees straight in!)
  const wallAngles = [Math.PI, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 0.5, Math.PI * 1.5];
  wallAngles.forEach((ang, idx) => {
    const wg = new THREE.Group();
    const rx = Math.sin(ang) * 11.2;
    const rz = Math.cos(ang) * 11.2;
    wg.position.set(rx, 0, rz);
    wg.rotation.y = ang + Math.PI;

    const wall = new THREE.Mesh(new THREE.BoxGeometry(sideLen + 0.5, 5.4, 0.45), pavWallMat);
    wall.position.y = 2.7;
    wall.receiveShadow = true;
    wg.add(wall);

    const baseboard = new THREE.Mesh(new THREE.BoxGeometry(sideLen + 0.52, 0.25, 0.52), baseBoardMat);
    baseboard.position.y = 0.12;
    wg.add(baseboard);

    // Back center wall (idx 0): Double light-wood Exhibition Hall doors + framed posters!
    if (idx === 0) {
      const dblDoor = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.1, 0.18), woodDoorMat);
      dblDoor.position.set(-0.4, 1.55, 0.26);
      wg.add(dblDoor);
      const transom = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 0.55, 0.18),
        new THREE.MeshStandardMaterial({ color: 0x455A64, roughness: 0.3 })
      );
      transom.position.set(-0.4, 3.38, 0.26);
      wg.add(transom);

      // Right single wood door (관리실 / 화장실)
      const sDoor = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.85, 0.18), woodDoorMat);
      sDoor.position.set(2.8, 1.42, 0.26);
      wg.add(sDoor);

      // Cute framed posters on wall
      [[1.45, 2.2, 0x4FC3F7], [4.0, 2.2, 0xFF8A65]].forEach(([px, py, pcol]) => {
        const poster = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.86, 0.08), new THREE.MeshStandardMaterial({ color: pcol }));
        poster.position.set(px, py, 0.26);
        wg.add(poster);
      });
    }

    // Right wall (idx 3): Restroom doorway + Iconic Green Giraffe Height Chart (Photo 5!)
    if (idx === 3) {
      const rrDoor = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.85, 0.18), woodDoorMat);
      rrDoor.position.set(-1.6, 1.42, 0.26);
      wg.add(rrDoor);
      const giraffeChart = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 2.4, 0.08),
        new THREE.MeshStandardMaterial({ color: 0x2E7D32 })
      );
      giraffeChart.position.set(0.3, 1.35, 0.26);
      wg.add(giraffeChart);
    }

    // Back-left wall (idx 2): Glowing green Emergency Exit sign above snack corner
    if (idx === 2) {
      const exitSign = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.36, 0.14),
        new THREE.MeshStandardMaterial({ color: 0x00E676, emissive: 0x00E676, emissiveIntensity: 0.9 })
      );
      exitSign.position.set(0, 4.45, 0.3);
      wg.add(exitSign);
    }

    pavilionGroup.add(wg);
  });

  // Floating Translucent Glass Pyramid Skylight Accent (상부 채광창 — Photo 1!)
  const skylightFrame = new THREE.Group();
  skylightFrame.position.set(0, 6.2, -5.8);
  const skyPane = new THREE.Mesh(
    new THREE.ConeGeometry(2.6, 1.35, 4),
    new THREE.MeshStandardMaterial({
      color: 0x81D4FA,
      emissive: 0x4FC3F7,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.55,
      roughness: 0.1
    })
  );
  skyPane.rotation.y = Math.PI / 4;
  skylightFrame.add(skyPane);
  pavilionGroup.add(skylightFrame);

  // Soft sunbeam highlight pool on floor directly under skylight
  const sunPool = new THREE.Mesh(
    new THREE.CircleGeometry(4.4, 28),
    new THREE.MeshBasicMaterial({ color: 0xFFFDE7, transparent: true, opacity: 0.16 })
  );
  sunPool.rotation.x = -Math.PI / 2;
  sunPool.position.set(0, 0.03, 0);
  pavilionGroup.add(sunPool);

  // ----- CENTERPIECE: 2-Tier Orange & Turquoise Round Cushion Ottomans + ALPACA PLUSH STOOL! -----
  const alpacaZone = new THREE.Group();
  const orangeOttomanMat = new THREE.MeshStandardMaterial({ color: 0xFB8C00, roughness: 0.65 });
  const amberOttomanMat = new THREE.MeshStandardMaterial({ color: 0xFFA726, roughness: 0.65 });
  const cyanOttomanMat = new THREE.MeshStandardMaterial({ color: 0x26C6DA, roughness: 0.65 });

  // Center tall bright orange drum
  const centerDrum = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 1.25, 24), orangeOttomanMat);
  centerDrum.position.set(0, 0.625, 0);
  centerDrum.castShadow = true;
  centerDrum.receiveShadow = true;
  alpacaZone.add(centerDrum);

  // Lower tier surrounding drums (2 Turquoise + 1 Warm Orange, exact match to Photos 2-5!)
  [
    [-1.9, 0.38, 1.25, amberOttomanMat],
    [1.85, 0.38, 1.3, cyanOttomanMat],
    [0.2, 0.38, -2.0, cyanOttomanMat]
  ].forEach(([ox, oy, oz, omat]) => {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(1.72, 1.72, 0.76, 24), omat);
    d.position.set(ox, oy, oz);
    d.castShadow = true;
    d.receiveShadow = true;
    alpacaZone.add(d);
  });

  // Hero White & Sage-Green Alpaca Plush standing right on top of the center orange drum!
  const heroAlpaca = createAlpacaPlush(1.05, false);
  heroAlpaca.position.set(0, 1.25, 0);
  heroAlpaca.rotation.y = 0.65;
  alpacaZone.add(heroAlpaca);

  tagClickable(alpacaZone, 'pav_alpaca');
  pavilionGroup.add(alpacaZone);

  // ----- RIGHT SIDE: 매표·발권 데스크 (POS + Wristband Bins + 2nd Resting Alpaca + Rose Vase!) -----
  const deskZone = new THREE.Group();
  deskZone.position.set(6.8, 0, -2.2);
  deskZone.rotation.y = -0.35;

  const deskWhiteMat = new THREE.MeshStandardMaterial({ color: 0xFAFAFA, roughness: 0.55 });
  const deskWoodMat = new THREE.MeshStandardMaterial({ color: 0xD7B58A, roughness: 0.7 });

  const deskBody = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.15, 4.6), deskWhiteMat);
  deskBody.position.y = 0.575;
  deskBody.castShadow = true;
  deskBody.receiveShadow = true;
  deskZone.add(deskBody);

  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.12, 4.75), deskWoodMat);
  deskTop.position.y = 1.18;
  deskZone.add(deskTop);

  // POS Monitor Screen
  const posStand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.38, 0.16), baseBoardMat);
  posStand.position.set(0.1, 1.4, -0.9);
  deskZone.add(posStand);
  const posScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.58, 0.85),
    new THREE.MeshStandardMaterial({ color: 0x1E293B, emissive: 0x4FC3F7, emissiveIntensity: 0.45 })
  );
  posScreen.position.set(0.05, 1.65, -0.9);
  deskZone.add(posScreen);

  // 2 White Wristband Storage Bins filled with colorful wristbands (Photo 5!)
  [0.25, 1.15].forEach((bz) => {
    const bin = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.72), deskWhiteMat);
    bin.position.set(-0.22, 1.4, bz);
    deskZone.add(bin);
    const bands = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.14, 0.58),
      new THREE.MeshStandardMaterial({ color: bz < 0.7 ? 0x26C6DA : 0x66BB6A })
    );
    bands.position.set(-0.22, 1.54, bz);
    deskZone.add(bands);
  });

  // 2nd Cute Lying Alpaca Plush resting beside the desk (Photos 3 & 5!)
  const deskAlpaca = createAlpacaPlush(0.95, true);
  deskAlpaca.position.set(-1.35, 0, 1.65);
  deskAlpaca.rotation.y = -2.2;
  deskZone.add(deskAlpaca);

  // Small Rose Vase on front counter corner (Photo 2!)
  const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.45, 10), deskWhiteMat);
  vase.position.set(-0.2, 1.45, 2.05);
  deskZone.add(vase);
  const roses = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), new THREE.MeshStandardMaterial({ color: 0xD32F2F, roughness: 0.6 }));
  roses.position.set(-0.2, 1.76, 2.05);
  deskZone.add(roses);

  tagClickable(deskZone, 'pav_desk');
  pavilionGroup.add(deskZone);

  // ----- BACK-LEFT CORNER: 음료 냉장고 + 간식 진열대 + 셀프 키오스크 + 창가 대리석 테이블 3세트 -----
  const snackZone = new THREE.Group();

  // Glass-door Beverage Cooler Fridge (Carrier)
  const fridgeGroup = new THREE.Group();
  fridgeGroup.position.set(-7.6, 0, -4.6);
  fridgeGroup.rotation.y = 0.72;
  const fridgeCase = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.95, 1.15), deskWhiteMat);
  fridgeCase.position.y = 1.48;
  fridgeCase.castShadow = true;
  fridgeGroup.add(fridgeCase);
  const fridgeHeader = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.34, 0.12), new THREE.MeshStandardMaterial({ color: 0x0288D1 }));
  fridgeHeader.position.set(0, 2.74, 0.56);
  fridgeGroup.add(fridgeHeader);
  const fridgeGlow = new THREE.Mesh(
    new THREE.BoxGeometry(1.22, 2.15, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xE1F5FE, emissive: 0x81D4FA, emissiveIntensity: 0.45 })
  );
  fridgeGlow.position.set(0, 1.42, 0.56);
  fridgeGroup.add(fridgeGlow);
  // Colorful drink rows inside fridge
  [0.75, 1.25, 1.75, 2.2].forEach((ry, i) => {
    const row = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 0.22, 0.14),
      new THREE.MeshStandardMaterial({ color: [0x29B6F6, 0xFFCA28, 0x66BB6A, 0xEF5350][i] })
    );
    row.position.set(0, ry, 0.59);
    fridgeGroup.add(row);
  });
  snackZone.add(fridgeGroup);

  // Dark-Frame 3-Tier Snack Rack beside fridge!
  const rackGroup = new THREE.Group();
  rackGroup.position.set(-5.8, 0, -6.2);
  rackGroup.rotation.y = 0.72;
  const rackFrame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.65, 0.8), baseBoardMat);
  rackFrame.position.y = 1.32;
  rackFrame.castShadow = true;
  rackGroup.add(rackFrame);
  [0.65, 1.32, 2.02].forEach((sy, idx) => {
    const snacks = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 0.38, 0.68),
      new THREE.MeshStandardMaterial({ color: [0xFFB300, 0xEF5350, 0x66BB6A][idx] })
    );
    snacks.position.set(0, sy, 0.12);
    rackGroup.add(snacks);
  });
  snackZone.add(rackGroup);

  // White structural round pillar + Black Standing Self-Kiosk beside it (Photos 2 & 3!)
  const roundPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 5.4, 16), pavWallMat);
  roundPillar.position.set(-7.6, 2.7, -0.8);
  roundPillar.castShadow = true;
  snackZone.add(roundPillar);

  const kiosk = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 2.25, 0.48),
    new THREE.MeshStandardMaterial({ color: 0x1E293B, roughness: 0.4 })
  );
  kiosk.position.set(-6.6, 1.12, -1.8);
  kiosk.rotation.y = 0.65;
  kiosk.castShadow = true;
  snackZone.add(kiosk);
  const kioskScr = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.85, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x0F172A, emissive: 0x4FC3F7, emissiveIntensity: 0.6 })
  );
  kioskScr.position.set(-6.4, 1.65, -1.62);
  kioskScr.rotation.y = 0.65;
  snackZone.add(kioskScr);

  // 3 Oval White Marble-Top Tables + White Stools along bright front-left window wall!
  const marbleMat = new THREE.MeshStandardMaterial({ color: 0xF8FAFC, roughness: 0.25 });
  const stoolMat = new THREE.MeshStandardMaterial({ color: 0xECEFF1, roughness: 0.6 });
  [[-6.8, 3.4], [-3.8, 6.2], [5.2, 5.4]].forEach(([tx, tz]) => {
    const tg = new THREE.Group();
    tg.position.set(tx, 0, tz);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.1, 20), marbleMat);
    top.scale.set(1.25, 1, 0.85);
    top.position.y = 1.02;
    top.castShadow = true;
    tg.add(top);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.45, 1.0, 8), baseBoardMat);
    leg.position.y = 0.5;
    tg.add(leg);
    // 3 cute miniature white stools around each table
    [[-1.1, 0.9], [1.1, 0.8], [0, -1.1]].forEach(([sx, sz]) => {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.64, 10), stoolMat);
      st.position.set(sx, 0.32, sz);
      st.castShadow = true;
      tg.add(st);
    });
    snackZone.add(tg);
  });

  tagClickable(snackZone, 'pav_snack');
  pavilionGroup.add(snackZone);

  // Glowing Exit Door back to Outdoor Park along front-center glass entrance!
  const pavExitPortal = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 0.22, 1.4),
    new THREE.MeshStandardMaterial({ color: 0x69F0AE, emissive: 0x00E676, emissiveIntensity: 0.72 })
  );
  pavExitPortal.position.set(0, 0.11, 9.8);
  pavilionGroup.add(pavExitPortal);

  // =========================================================================
  // 8. ARTICULATED 3D HERO CHARACTERS (8 Playable!) & TEAM NPCs + 10 STAR SHARDS
  // =========================================================================
  const heroGroup = new THREE.Group();
  const heroModels = {
    durangi: window.BONGPLAY_CHARS.createCharacter3D('durangi', { label: '🐯 두랑이' }),
    bongrangi: window.BONGPLAY_CHARS.createCharacter3D('bongrangi', { label: '🐯 봉랑이' }),
    yurogi: window.BONGPLAY_CHARS.createCharacter3D('yurogi', { label: '🦌 유록이' }),
    kim_juseong: window.BONGPLAY_CHARS.createCharacter3D('kim_juseong', { label: '👨 김주성' }),
    lim_juhyeong: window.BONGPLAY_CHARS.createCharacter3D('lim_juhyeong', { label: '👨 임주형' }),
    hong_seonghyeon: window.BONGPLAY_CHARS.createCharacter3D('hong_seonghyeon', { label: '👨 홍성현' }),
    kim_nayeon: window.BONGPLAY_CHARS.createCharacter3D('kim_nayeon', { label: '👩 김나연' }),
    choi_seonghun: window.BONGPLAY_CHARS.createCharacter3D('choi_seonghun', { label: '👦 최성훈' })
  };
  let activeHeroId = 'durangi';
  Object.entries(heroModels).forEach(([k, model]) => {
    model.root.scale.setScalar(1.12);
    model.root.visible = k === activeHeroId;
    heroGroup.add(model.root);
  });
  heroGroup.position.set(19, 0, 17);
  heroGroup.visible = false;
  scene.add(heroGroup);

  // Sculpted 3D Taibong NPC standing proudly in the sunny central park walkway!
  const taibongModel = window.BONGPLAY_CHARS.createCharacter3D('taibong', { label: '👑 타이봉' });
  const taibongNpc = taibongModel.root;
  taibongNpc.scale.setScalar(1.22);
  taibongNpc.position.set(11.5, 0, 14.5);
  taibongNpc.rotation.y = 0.55;
  outdoorGroup.add(taibongNpc);

  // 5 Live Team & Kid NPCs stationed across Outdoor Park, Pavilion Ticket Desk & Indoor Hall!
  // (Automatically hidden if the user selects that person as their playable hero!)
  const teamNpcDefs = [
    {
      id: 'hong_seonghyeon',
      area: 'outdoor',
      pos: [24.2, 0, 17.5],
      rotY: -0.35,
      quote: '👨 홍성현: "봉플레이에 오신 걸 환영합니다! 맞은편 카페 인하원도 함께 둘러보세요!"'
    },
    {
      id: 'kim_juseong',
      area: 'outdoor',
      pos: [0.5, 0, 2.5],
      rotY: 0.45,
      quote: '👨 김주성: "오늘 야외 짚코스터 안전점검 PASS 완료! 안심하고 타세요!"'
    },
    {
      id: 'choi_seonghun',
      area: 'outdoor',
      pos: [7.8, 0, 17.6],
      rotY: 0.2,
      quote: '👦 최성훈: "우와~ 네트챌린지 진짜 재밌어! 나랑 같이 별빛 조각 찾자!"'
    },
    {
      id: 'kim_nayeon',
      area: 'pavilion',
      pos: [5.4, 0, -2.0],
      rotY: -1.45,
      quote: '👩 김나연: "어서오세요! 보호자 휴대폰 뒷번호 4자리로 빠르게 입장 도와드릴게요 ✨"'
    },
    {
      id: 'lim_juhyeong',
      area: 'indoor',
      pos: [3.2, 0, 1.5],
      rotY: -0.4,
      quote: '👨 임주형: "논슬립 양말 신고 오른쪽 트램펄린에 올라가면 엄청 높이 점프해요!"'
    }
  ];

  const teamNpcs = teamNpcDefs.map((d) => {
    const model = window.BONGPLAY_CHARS.createCharacter3D(d.id);
    model.root.scale.setScalar(1.12);
    model.root.position.set(...d.pos);
    model.root.rotation.y = d.rotY;
    const parent = d.area === 'outdoor' ? outdoorGroup : d.area === 'pavilion' ? pavilionGroup : indoorGroup;
    parent.add(model.root);
    return { ...d, model, talkCooldown: 0 };
  });

  // 10 Collectible Starlight Shards (5 Outdoor + 2 Pavilion + 3 Indoor)
  const starDefs = [
    { id: 0, area: 'outdoor', pos: [28, 2.0, 20], label: '진입 광장 별빛' },
    { id: 1, area: 'outdoor', pos: [17, 2.0, 14], label: '팔각 매표동 앞 별빛' },
    { id: 2, area: 'outdoor', pos: [5, 2.0, 17], label: '네트챌린지 별빛' },
    { id: 3, area: 'outdoor', pos: [2, 2.0, -2], label: '짚코스터 숲 별빛' },
    { id: 4, area: 'outdoor', pos: [-8, 2.0, 7], label: '실내놀이동 앞 별빛' },
    { id: 5, area: 'pavilion', pos: [-3.8, 2.0, 1.8], label: '알파카 포토존 별빛' },
    { id: 6, area: 'pavilion', pos: [4.2, 2.0, -2.5], label: '매표 데스크 별빛' },
    { id: 7, area: 'indoor', pos: [-6, 2.0, 4], label: '소프트플레이 별빛' },
    { id: 8, area: 'indoor', pos: [0, 2.0, -1], label: '닌자코스 별빛' },
    { id: 9, area: 'indoor', pos: [11, 3.2, 0], label: '트램펄린 점프 별빛' }
  ];

  const stars = starDefs.map((sd) => {
    const mesh = createStarShardMesh();
    mesh.position.set(...sd.pos);
    const parent = sd.area === 'outdoor' ? outdoorGroup : sd.area === 'pavilion' ? pavilionGroup : indoorGroup;
    parent.add(mesh);
    return { ...sd, mesh, collected: false };
  });

  // Tap-to-walk ground target indicator ring
  const walkRing = new THREE.Mesh(
    new THREE.RingGeometry(0.7, 1.15, 24),
    new THREE.MeshBasicMaterial({ color: 0x69F0AE, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
  );
  walkRing.rotation.x = -Math.PI / 2;
  walkRing.position.y = 0.24;
  walkRing.visible = false;
  scene.add(walkRing);

  // Starlight Night Sky Dome + Floating Fireflies
  const starGeo = new THREE.BufferGeometry();
  const starVerts = [];
  for (let i = 0; i < 480; i++) {
    const r = 130 + Math.random() * 40;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.48;
    starVerts.push(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi) + 8, r * Math.sin(phi) * Math.sin(theta));
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starVerts, 3));
  const nightSkyStars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: 0xFFF9C4, size: 1.5, transparent: true, opacity: 0 })
  );
  scene.add(nightSkyStars);

  // Fireflies over park in night mode
  const ffGeo = new THREE.BufferGeometry();
  const ffVerts = [];
  for (let i = 0; i < 65; i++) {
    ffVerts.push((Math.random() - 0.5) * 76, 1.5 + Math.random() * 8, (Math.random() - 0.5) * 54);
  }
  ffGeo.setAttribute('position', new THREE.Float32BufferAttribute(ffVerts, 3));
  const fireflies = new THREE.Points(
    ffGeo,
    new THREE.PointsMaterial({ color: 0xB9F6CA, size: 0.65, transparent: true, opacity: 0 })
  );
  outdoorGroup.add(fireflies);

  // 3D Sparkle Burst Particles
  const burstParticles = [];
  const sparkGeo = new THREE.OctahedronGeometry(0.28, 0);
  function spawnBurst(pos, colorHex = 0xFFD54F, count = 16) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: colorHex }));
      m.position.copy(pos);
      const a = (i / count) * Math.PI * 2;
      const spd = 0.12 + Math.random() * 0.22;
      m.userData = {
        vx: Math.cos(a) * spd,
        vy: 0.15 + Math.random() * 0.25,
        vz: Math.sin(a) * spd,
        life: 1
      };
      scene.add(m);
      burstParticles.push(m);
    }
  }

  // Lighting Setup
  const hemiLight = new THREE.HemisphereLight(0xB3E5FC, 0x4E7C41, 0.95);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xFFFDF0, 1.45);
  sunLight.position.set(42, 58, 34);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -58;
  sunLight.shadow.camera.right = 58;
  sunLight.shadow.camera.top = 58;
  sunLight.shadow.camera.bottom = -58;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 160;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  const nightAccentLight = new THREE.PointLight(0x80D8FF, 0, 85);
  nightAccentLight.position.set(0, 18, 0);
  scene.add(nightAccentLight);

  // Day / Sunset / Starlight Night Controller
  function setTimeOfDay(mode) {
    if (mode === 'day') {
      scene.background = new THREE.Color(0x8CD8FF);
      scene.fog = new THREE.FogExp2(0x9BE0FF, 0.0042);
      hemiLight.color.setHex(0xE1F5FE);
      hemiLight.groundColor.setHex(0x558B2F);
      hemiLight.intensity = 0.98;
      sunLight.color.setHex(0xFFFDF2);
      sunLight.intensity = 1.45;
      sunLight.position.set(42, 58, 34);
      nightAccentLight.intensity = 0;
      nightSkyStars.material.opacity = 0;
      fireflies.material.opacity = 0;
      lampBulbs.forEach((m) => { m.emissiveIntensity = 0.1; });
      windowEmissives.forEach((m) => { m.emissiveIntensity = 0.1; });
    } else if (mode === 'sunset') {
      scene.background = new THREE.Color(0xFF9E7D);
      scene.fog = new THREE.FogExp2(0xF48FB1, 0.0052);
      hemiLight.color.setHex(0xFFE0B2);
      hemiLight.groundColor.setHex(0x5D4037);
      hemiLight.intensity = 0.85;
      sunLight.color.setHex(0xFFAB40);
      sunLight.intensity = 1.5;
      sunLight.position.set(-55, 22, 30);
      nightAccentLight.intensity = 0.4;
      nightSkyStars.material.opacity = 0.28;
      fireflies.material.opacity = 0.4;
      lampBulbs.forEach((m) => { m.emissiveIntensity = 1.1; });
      windowEmissives.forEach((m) => { m.emissiveIntensity = 0.65; });
    } else {
      // Starlight Night!
      scene.background = new THREE.Color(0x091330);
      scene.fog = new THREE.FogExp2(0x0B183B, 0.0058);
      hemiLight.color.setHex(0x3F51B5);
      hemiLight.groundColor.setHex(0x102027);
      hemiLight.intensity = 0.65;
      sunLight.color.setHex(0x80D8FF);
      sunLight.intensity = 0.55;
      sunLight.position.set(30, 48, -25);
      nightAccentLight.intensity = 2.2;
      nightSkyStars.material.opacity = 0.95;
      fireflies.material.opacity = 0.92;
      lampBulbs.forEach((m) => { m.emissiveIntensity = 2.2; });
      windowEmissives.forEach((m) => { m.emissiveIntensity = 1.15; });
    }
  }
  setTimeOfDay('day');

  function setHeroCharacter(heroId) {
    activeHeroId = heroModels[heroId] ? heroId : 'durangi';
    Object.entries(heroModels).forEach(([k, model]) => {
      model.root.visible = k === activeHeroId;
    });
    // Hide matching NPC when user is playing as that team member!
    teamNpcs.forEach((npc) => {
      npc.model.root.visible = !(heroGroup.visible && npc.id === activeHeroId);
    });
  }

  function syncTeamNpcVisibility() {
    teamNpcs.forEach((npc) => {
      npc.model.root.visible = !(heroGroup.visible && npc.id === activeHeroId);
    });
  }

  function animateHero(t, isMoving, isJumping) {
    const model = heroModels[activeHeroId];
    if (model) model.animate(t, isMoving, isJumping);
  }

  function updateWorld(t) {
    // Animate Zipcoaster glider smoothly along the 3D rail!
    const u = (t * 0.085) % 1;
    const pos = zipCurve.getPointAt(u);
    const nextPos = zipCurve.getPointAt((u + 0.01) % 1);
    zipGlider.position.copy(pos);
    zipGlider.lookAt(nextPos);
    gliderRider.animate(t, false, true);

    // Gentle tree sway
    swayingTrees.forEach((tr) => {
      tr.rotation.z = Math.sin(t * 1.4 + tr.userData.phase) * 0.025;
    });

    // Drift miniature clouds
    clouds.forEach((c) => {
      c.position.x += c.userData.speed;
      if (c.position.x > 65) c.position.x = -65;
    });

    // Spin & bob collectible Starlight Shards
    stars.forEach((s) => {
      if (!s.collected) {
        s.mesh.rotation.y = t * 1.9 + s.id;
        s.mesh.position.y = s.pos[1] + Math.sin(t * 2.8 + s.id) * 0.35;
      }
    });

    // Animate playful 3D Taibong & Team NPCs
    taibongModel.animate(t, false, false);
    teamNpcs.forEach((npc) => {
      if (npc.model.root.visible) npc.model.animate(t, false, false);
    });

    // Gentle firefly drift
    fireflies.position.y = Math.sin(t * 1.2) * 0.45;

    // Update burst particles
    for (let i = burstParticles.length - 1; i >= 0; i--) {
      const p = burstParticles[i];
      p.position.x += p.userData.vx;
      p.position.y += p.userData.vy;
      p.position.z += p.userData.vz;
      p.userData.vy -= 0.012;
      p.userData.life -= 0.025;
      p.scale.setScalar(Math.max(0.01, p.userData.life));
      if (p.userData.life <= 0) {
        scene.remove(p);
        burstParticles.splice(i, 1);
      }
    }
  }

  return {
    outdoorGroup,
    indoorGroup,
    pavilionGroup,
    clickableObjects,
    heroGroup,
    walkRing,
    stars,
    taibongNpc,
    teamNpcs,
    outdoorDoorWorldPos,
    outdoorPavilionDoorPos,
    pavilionExitWorldPos: new THREE.Vector3(0, 0, 9.2),
    indoorExitWorldPos: new THREE.Vector3(-13.5, 0, 8.8),
    trampolineBounds: { minX: 5.5, maxX: 16.5, minZ: -7.5, maxZ: 7.5 },
    setTimeOfDay,
    setHeroCharacter,
    syncTeamNpcVisibility,
    animateHero,
    spawnBurst,
    updateWorld
  };
}

  window.BONGPLAY_WORLD = {
    ZONES,
    PAVILION_ZONES,
    INDOOR_ZONES,
    buildBongPlayWorld
  };
})();
