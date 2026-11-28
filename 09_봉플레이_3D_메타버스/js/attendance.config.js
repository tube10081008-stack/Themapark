// 출근 도장 저장소 설정.
// - 비워 두면 '시범판'(이 기기 localStorage)으로 동작합니다.
// - 운영 DB에 att_* 서버 함수를 설치한 뒤 아래처럼 바꾸면 운영판이 됩니다(공개 키만 넣으세요. 비밀 키 금지).
// window.BONGPLAY_ATT_CONFIG = { mode: 'server', url: 'https://<project>.supabase.co', key: '<publishable key>' };
window.BONGPLAY_ATT_CONFIG = window.BONGPLAY_ATT_CONFIG || { mode: 'demo' };
