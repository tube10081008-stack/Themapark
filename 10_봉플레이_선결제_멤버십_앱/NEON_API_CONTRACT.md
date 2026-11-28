# 리틀포레스트 봉플레이 선결제 멤버십 — Neon PostgreSQL 연동 계약서

> **목적**: 이 문서는 UI/UX 초안(`10_봉플레이_선결제_멤버십_앱`)과 **Neon PostgreSQL 백엔드(Netlify Functions / API 서버)**를 연결할 다음 에이전트를 위한 인터페이스 계약서입니다.
> UI 레이어(`index.html`, `js/app.js`, `styles.css`)는 오직 **`js/api-adapter.js`(`window.MembershipAPI`)**만 호출하므로, Neon 연결 시 **`js/api-adapter.js` 내부의 `fetch()` 구현만 교체**하면 전체 앱이 실DB로 전환됩니다.

---

## 1. 권장 Neon PostgreSQL 테이블 스키마 (초안)

핵심 설계 원칙:
1. **원금(`principal_balance`)과 무상 보너스(`bonus_balance`) 분리 저장** — 선불 환불 정책(원금 기준 환불, 무상 보너스 환불 제외)과 회계 정산을 정확히 구분합니다.
2. **원장(`prepaid_ledger`) 불변성 + 멱등키(`idempotency_key`)** — 연타·네트워크 재시도 시 이중 충전/이중 차감을 DB `UNIQUE` 제약으로 차단합니다.
3. **1회용 현장 확인코드(`one_time_codes`)** — 게이트 QR 없이 매표소에서 `휴대폰 뒤 4자리 + 4자리 1회용 코드(3분 만료)`로 안전하게 차감합니다.

```sql
-- 1. 회원 (보호자 대표)
CREATE TABLE members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,           -- 숫자만 저장 예: '01059314144'
  phone_last4 CHAR(4) NOT NULL,         -- 매표소 검색용 뒤 4자리
  is_bonghwa_resident BOOLEAN NOT NULL DEFAULT FALSE,
  tier TEXT NOT NULL DEFAULT 'sprout',  -- 'sprout' | 'explorer' | 'starlight'
  stamp_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_members_phone_last4 ON members (phone_last4);

-- 2. 등록 자녀 & 공동 사용 가족
CREATE TABLE member_children (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  birth_year INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE member_family_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  shared_name TEXT NOT NULL,
  shared_phone TEXT NOT NULL,
  relation TEXT NOT NULL,               -- '배우자' | '조부모' | '기타'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. 선결제 지갑 (1회원 1지갑)
CREATE TABLE prepaid_wallets (
  member_id UUID PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  principal_balance INT NOT NULL DEFAULT 0 CHECK (principal_balance >= 0),
  bonus_balance INT NOT NULL DEFAULT 0 CHECK (bonus_balance >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. 선결제 거래 원장 (충전 / 사용 / 환불 / 보너스)
CREATE TABLE prepaid_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES members(id),
  tx_type TEXT NOT NULL CHECK (tx_type IN ('topup', 'deduct', 'refund', 'bonus', 'pass_buy', 'pass_use')),
  principal_delta INT NOT NULL DEFAULT 0,
  bonus_delta INT NOT NULL DEFAULT 0,
  total_amount INT NOT NULL,            -- 절대값 또는 변동액
  balance_after INT NOT NULL,
  title TEXT NOT NULL,
  payment_method TEXT,                  -- 'desk_card' | 'easy_pay' | 'bank_transfer' | 'prepaid_wallet'
  status TEXT NOT NULL DEFAULT 'completed', -- 'completed' | 'pending_deposit' | 'cancelled'
  items_json JSONB,                     -- 예: [{name:'어린이 기본권', qty:2, unitPrice:15000}, ...]
  staff_name TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_ledger_member_created ON prepaid_ledger (member_id, created_at DESC);

-- 5. 다회권 패스 보유 현황
CREATE TABLE pass_holdings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  pass_code TEXT NOT NULL,              -- 'pass_child_5' | 'pass_child_10'
  pass_name TEXT NOT NULL,
  total_uses INT NOT NULL,
  remaining_uses INT NOT NULL CHECK (remaining_uses >= 0),
  expires_at DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. 매표소 1회용 안심 차감 코드 (3분 TTL)
CREATE TABLE one_time_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  code CHAR(4) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. 쿠폰함
CREATE TABLE member_coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  badge TEXT NOT NULL,
  expires_at DATE NOT NULL,
  used_at TIMESTAMPTZ
);
```

---

## 2. `js/api-adapter.js` 메서드 ↔ API 엔드포인트 매핑표

| 어댑터 메서드 (`window.MembershipAPI`) | 권장 API 엔드포인트 | 주요 요청 / 응답 필드 |
|---|---|---|
| `getSession()` | `GET /api/membership/me` | `{ member, wallet, children, familyLinks, passes, coupons, ledger }` |
| `loginOrRegister({ name, phone, isResident })` | `POST /api/membership/auth` | 휴대폰 인증 후 회원 생성/조회 및 세션 반환 |
| `requestTopup({ amount, bonusAmount, method, idempotencyKey })` | `POST /api/membership/topup` | 트랜잭션으로 `prepaid_wallets` 가산 + `prepaid_ledger` 기록 |
| `buyPass({ passCode, passName, uses, price, validDays, method, idempotencyKey })` | `POST /api/membership/pass-buy` | `pass_holdings` 행 추가 + `prepaid_ledger` 기록 |
| `issueOneTimeCode()` | `POST /api/membership/otp` | `{ code: '4829', expiresAt }` (3분 유효) |
| `addChild({ name, birthYear })` | `POST /api/membership/children` | 등록 자녀 추가 |
| `addFamilyLink({ sharedName, sharedPhone, relation })` | `POST /api/membership/family` | 공동 사용 가족 추가 |
| `staffLookupByLast4(last4)` | `GET /api/staff/members?last4=5931` | 뒤 4자리 일치 회원·잔액·보유패스 목록 |
| `staffDeduct({ memberId, otpCode, items, totalAmount, usePassId, staffName, idempotencyKey })` | `POST /api/staff/deduct` | OTP 검증 → 원금 우선(또는 정책순) 차감 → 스탬프 +1 → 원장 기록 |
| `staffApproveTopup({ memberId, amount, bonusAmount, method, staffName, idempotencyKey })` | `POST /api/staff/topup` | 매표소 현장 결제 후 즉시 충전 반영 |
| `approvePendingTopup(txId, staffName)` | `POST /api/staff/topup/:txId/approve` | 무통장 계좌이체 입금 대기(`pending_deposit`) 건 확인 후 잔액 반영 |
| `requestRefund({ reason })` | `POST /api/membership/refund-request` | 환불 가능 원금 계산 및 접수 |

---

## 3. 전환 방법

1. `js/api-adapter.js` 상단의 `CONFIG.mode`를 `'mock'`에서 `'api'`로 변경하고 `CONFIG.apiBaseUrl`을 설정합니다.
2. 각 메서드의 `if (CONFIG.mode === 'api')` 분기에 `fetch()` 호출을 연결하면 UI 코드 수정 없이 Neon PostgreSQL과 완전히 연동됩니다.
