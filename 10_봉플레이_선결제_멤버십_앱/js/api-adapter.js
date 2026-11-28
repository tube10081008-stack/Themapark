// BongPlay Prepaid Membership API Adapter
// Currently runs on an interactive localStorage Mock DB for UI/UX prototyping.
// 운영 DB(Supabase) 연결: 서버 함수(RPC) 설치 후 CONFIG.mode = 'api'로 바꾸고 각 메서드의 api 분기를 구현한다. (SUPABASE_연동검토.md)

(function () {
  const CONFIG = {
    mode: 'mock', // 'mock' | 'api'
    apiBaseUrl: '/api/membership',
    storageKey: 'bongplay_prepaid_membership_mock_v2'
  };

  function uid(prefix = 'tx') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function formatDateISO(offsetDays = 0) {
    const d = new Date(Date.now() + offsetDays * 86400000);
    return d.toISOString().slice(0, 10);
  }

  function createDefaultSeed() {
    const now = Date.now();
    return {
      loggedIn: true,
      member: {
        id: 'mem_demo_001',
        name: '김민지',
        phone: '01000000000',
        phoneLast4: '0000',
        isBonghwaResident: true,
        tier: 'red', // 'basic' | 'red' | 'emerald' | 'platinum' | 'diamond' | 'trinity'
        stampCount: 3,
        stampGoal: 5,
        joinedAt: '2026-10-12'
      },
      wallet: {
        principalBalance: 178600,
        bonusBalance: 30000
      },
      children: [
        { id: 'ch_1', name: '김하준', birthYear: 2019 },
        { id: 'ch_2', name: '김서연', birthYear: 2021 }
      ],
      familyLinks: [
        { id: 'fam_1', sharedName: '김도현', sharedPhone: '010-0000-0001', relation: '배우자' }
      ],
      passes: [],
      coupons: [
        {
          id: 'cpn_1',
          title: '논슬립 양말 1켤레 무료 교환권',
          subtitle: '매표 데스크에서 제시 시 즉시 증정',
          badge: '멤버십 웰컴',
          expiresAt: formatDateISO(45),
          usedAt: null
        },
        {
          id: 'cpn_2',
          title: '맞은편 카페 인하원 보호자 제휴 혜택',
          subtitle: '당일 봉플레이 입장 손목밴드 제시 시 적용',
          badge: '이웃 상생 제휴',
          expiresAt: formatDateISO(30),
          usedAt: null
        }
      ],
      activeOtp: null,
      ledger: [
        {
          id: 'tx_seed_3',
          txType: 'deduct',
          principalDelta: -21400,
          bonusDelta: 0,
          totalAmount: -21400,
          balanceAfter: 208600,
          title: '매표소 입장 결제 (어린이 1 · 보호자 1 · 양말 1)',
          paymentMethod: 'prepaid_wallet',
          status: 'completed',
          staffName: '매표 담당',
          idempotencyKey: 'idem_seed_003',
          items: [
            { name: '기본이용권 (봉화군민 20%)', qty: 1, unitPrice: 14400 },
            { name: '보호자 입장권 (봉화군민 20%)', qty: 1, unitPrice: 4000 },
            { name: '트램펄린 논슬립 양말', qty: 1, unitPrice: 3000 }
          ],
          createdAt: new Date(now - 3 * 86400000).toISOString()
        },
        {
          id: 'tx_seed_2',
          txType: 'bonus',
          principalDelta: 0,
          bonusDelta: 30000,
          totalAmount: 30000,
          balanceAfter: 230000,
          title: '레드 충전 보너스 적립 (+15%)',
          paymentMethod: 'bonus_reward',
          status: 'completed',
          staffName: '시스템 자동',
          idempotencyKey: 'idem_seed_002',
          items: [{ name: '선결제 보너스 (환불 제외)', qty: 1, unitPrice: 30000 }],
          createdAt: new Date(now - 10 * 86400000).toISOString()
        },
        {
          id: 'tx_seed_1',
          txType: 'topup',
          principalDelta: 200000,
          bonusDelta: 0,
          totalAmount: 200000,
          balanceAfter: 200000,
          title: '레드 멤버십 충전 (200,000원)',
          paymentMethod: 'desk_card',
          status: 'completed',
          staffName: '매표 담당',
          idempotencyKey: 'idem_seed_001',
          items: [{ name: '선결제 원금 충전', qty: 1, unitPrice: 200000 }],
          createdAt: new Date(now - 10 * 86400000 - 1000).toISOString()
        }
      ]
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(CONFIG.storageKey);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    const seed = createDefaultSeed();
    saveState(seed);
    return seed;
  }

  function saveState(st) {
    try {
      localStorage.setItem(CONFIG.storageKey, JSON.stringify(st));
    } catch (e) {}
    return st;
  }

  function totalBalance(w) {
    return (w.principalBalance || 0) + (w.bonusBalance || 0);
  }

  function computeTier(st) {
    const topups = st.ledger
      .filter((t) => t.txType === 'topup' && t.status === 'completed')
      .reduce((acc, t) => acc + Math.max(0, t.principalDelta), 0);
    if (topups >= 1000000) return 'trinity';
    if (topups >= 800000) return 'diamond';
    if (topups >= 600000) return 'platinum';
    if (topups >= 400000) return 'emerald';
    if (topups >= 200000) return 'red';
    return 'basic';
  }

  // Public Async API Adapter (Ready for Neon PostgreSQL swap)
  const MembershipAPI = {
    config: CONFIG,

    async getSession() {
      return loadState();
    },

    async resetDemo() {
      const seed = createDefaultSeed();
      saveState(seed);
      return seed;
    },

    async loginOrRegister({ name, phone, isBonghwaResident }) {
      const st = loadState();
      const digits = String(phone || '').replace(/\D/g, '');
      if (digits.length < 10) throw new Error('올바른 휴대폰 번호를 입력해 주세요.');
      st.loggedIn = true;
      st.member.name = (name || st.member.name).trim();
      st.member.phone = digits;
      st.member.phoneLast4 = digits.slice(-4);
      st.member.isBonghwaResident = !!isBonghwaResident;
      saveState(st);
      return st;
    },

    async logout() {
      const st = loadState();
      st.loggedIn = false;
      saveState(st);
      return st;
    },

    async issueOneTimeCode() {
      const st = loadState();
      const code = String(Math.floor(1000 + Math.random() * 9000));
      const expiresAt = Date.now() + 180 * 1000; // 3 minutes TTL
      st.activeOtp = { code, expiresAt };
      saveState(st);
      return st.activeOtp;
    },

    async requestTopup({ amount, bonusAmount = 0, method = 'desk_card', staffName = null, idempotencyKey = uid('topup') }) {
      const st = loadState();
      if (st.ledger.some((t) => t.idempotencyKey === idempotencyKey)) return { state: st, duplicate: true };
      const amt = Math.max(0, Number(amount) || 0);
      const bonus = Math.max(0, Number(bonusAmount) || 0);
      if (amt <= 0) throw new Error('충전 금액을 확인해 주세요.');

      // 고객 앱에서 낸 충전 요청은 매표소 결제·입금 확인 전까지 대기. 직원 화면 현장 충전(staffName 있음)만 즉시 반영
      const isPending = method === 'bank_transfer' || (method === 'desk_card' && !staffName);
      if (!isPending) {
        st.wallet.principalBalance += amt;
        st.wallet.bonusBalance += bonus;
      }

      const methodLabels = {
        desk_card: '매표소 현장 결제',
        bank_transfer: '계좌이체 (입금 확인 대기)'
      };

      const tx = {
        id: uid('tx'),
        txType: 'topup',
        principalDelta: isPending ? 0 : amt,
        bonusDelta: isPending ? 0 : bonus,
        totalAmount: amt + bonus,
        balanceAfter: totalBalance(st.wallet),
        title: `선결제 충전 ${amt.toLocaleString()}원${bonus > 0 ? ` (+보너스 ${bonus.toLocaleString()}원)` : ''}`,
        paymentMethod: method,
        status: isPending ? 'pending_deposit' : 'completed',
        staffName: staffName || methodLabels[method] || '온라인 결제',
        idempotencyKey,
        items: [
          { name: '선결제 원금 충전', qty: 1, unitPrice: amt },
          ...(bonus > 0 ? [{ name: '무상 보너스 적립 (환불 제외)', qty: 1, unitPrice: bonus }] : [])
        ],
        createdAt: new Date().toISOString()
      };

      st.ledger.unshift(tx);
      st.member.tier = computeTier(st);
      saveState(st);
      return { state: st, tx };
    },

    async approvePendingTopup(txId, staffName = '매표 담당') {
      const st = loadState();
      const tx = st.ledger.find((t) => t.id === txId && t.status === 'pending_deposit');
      if (!tx) throw new Error('확인 대기 중인 충전 요청을 찾을 수 없습니다.');
      const principalItem = (tx.items || []).find((i) => i.name.includes('원금'));
      const bonusItem = (tx.items || []).find((i) => i.name.includes('보너스'));
      const amt = principalItem ? principalItem.unitPrice : tx.totalAmount;
      const bonus = bonusItem ? bonusItem.unitPrice : 0;

      st.wallet.principalBalance += amt;
      st.wallet.bonusBalance += bonus;
      tx.principalDelta = amt;
      tx.bonusDelta = bonus;
      tx.balanceAfter = totalBalance(st.wallet);
      tx.status = 'completed';
      tx.staffName = `${staffName} (결제 확인)`;
      st.member.tier = computeTier(st);
      saveState(st);
      return { state: st, tx };
    },

    async buyPass({ passCode, passName, uses, price, validDays = 180, method = 'easy_pay', idempotencyKey = uid('pass') }) {
      const st = loadState();
      if (st.ledger.some((t) => t.idempotencyKey === idempotencyKey)) return { state: st, duplicate: true };

      const newPass = {
        id: uid('pass'),
        passCode,
        passName,
        totalUses: uses,
        remainingUses: uses,
        expiresAt: formatDateISO(validDays)
      };
      st.passes.unshift(newPass);

      const tx = {
        id: uid('tx'),
        txType: 'pass_buy',
        principalDelta: 0,
        bonusDelta: 0,
        totalAmount: -price,
        balanceAfter: totalBalance(st.wallet),
        title: `${passName} 구매 (${uses}회권)`,
        paymentMethod: method,
        status: 'completed',
        staffName: method === 'desk_card' ? '매표소 현장' : '온라인 결제',
        idempotencyKey,
        items: [{ name: `${passName} (유효기간 ${validDays}일)`, qty: 1, unitPrice: price }],
        createdAt: new Date().toISOString()
      };
      st.ledger.unshift(tx);
      saveState(st);
      return { state: st, tx, pass: newPass };
    },

    async addChild({ name, birthYear }) {
      const st = loadState();
      if (!name || !name.trim()) throw new Error('자녀 이름을 입력해 주세요.');
      st.children.push({ id: uid('ch'), name: name.trim(), birthYear: Number(birthYear) || 2020 });
      saveState(st);
      return st;
    },

    async removeChild(childId) {
      const st = loadState();
      st.children = st.children.filter((c) => c.id !== childId);
      saveState(st);
      return st;
    },

    async addFamilyLink({ sharedName, sharedPhone, relation }) {
      const st = loadState();
      if (!sharedName || !sharedPhone) throw new Error('이름과 휴대폰 번호를 입력해 주세요.');
      st.familyLinks.push({
        id: uid('fam'),
        sharedName: sharedName.trim(),
        sharedPhone: sharedPhone.trim(),
        relation: relation || '가족'
      });
      saveState(st);
      return st;
    },

    async removeFamilyLink(id) {
      const st = loadState();
      st.familyLinks = st.familyLinks.filter((f) => f.id !== id);
      saveState(st);
      return st;
    },

    async useCoupon(couponId) {
      const st = loadState();
      const c = st.coupons.find((x) => x.id === couponId);
      if (c && !c.usedAt) {
        c.usedAt = new Date().toISOString();
        saveState(st);
      }
      return st;
    },

    // ----- Staff Desk Simulator Endpoints -----
    async staffLookupByLast4(last4) {
      const st = loadState();
      const q = String(last4 || '').trim();
      if (!q || st.member.phoneLast4.includes(q) || st.member.name.includes(q)) {
        return [st];
      }
      return [];
    },

    async staffDeduct({ otpCode, items, totalAmount, usePassId = null, staffName = '매표 담당', idempotencyKey = uid('deduct') }) {
      const st = loadState();
      if (st.ledger.some((t) => t.idempotencyKey === idempotencyKey)) return { state: st, duplicate: true };

      // Verify 1-time code if issued (allow '0000' bypass in demo hint if no OTP generated yet)
      if (st.activeOtp && Date.now() < st.activeOtp.expiresAt) {
        if (String(otpCode || '').trim() !== st.activeOtp.code) {
          throw new Error(`1회용 확인코드가 일치하지 않습니다. (고객 앱 코드: ${st.activeOtp.code})`);
        }
      }

      let passUsedTitle = '';
      if (usePassId) {
        const p = st.passes.find((x) => x.id === usePassId);
        if (!p || p.remainingUses <= 0) throw new Error('사용 가능한 횟수권이 부족합니다.');
        p.remainingUses -= 1;
        passUsedTitle = `${p.passName} 1회 차감`;
      }

      const amt = Math.max(0, Number(totalAmount) || 0);
      const avail = totalBalance(st.wallet);
      if (amt > avail) {
        throw new Error(`선결제 잔액이 부족합니다. (보유 ${avail.toLocaleString()}원 / 필요 ${amt.toLocaleString()}원)`);
      }

      // Deduct principal first, then bonus (transparent policy!)
      let principalDelta = 0;
      let bonusDelta = 0;
      if (amt > 0) {
        const fromPrincipal = Math.min(st.wallet.principalBalance, amt);
        const fromBonus = amt - fromPrincipal;
        st.wallet.principalBalance -= fromPrincipal;
        st.wallet.bonusBalance -= fromBonus;
        principalDelta = -fromPrincipal;
        bonusDelta = -fromBonus;
      }

      // Award visit stamp!
      st.member.stampCount += 1;
      let stampRewarded = false;
      if (st.member.stampCount >= st.member.stampGoal) {
        st.member.stampCount = 0;
        stampRewarded = true;
        st.coupons.unshift({
          id: uid('cpn'),
          title: '5회 방문 달성! 논슬립 양말 무료 쿠폰',
          subtitle: '숲속 스탬프 5개 적립 완료 축하 선물',
          badge: '스탬프 보상',
          expiresAt: formatDateISO(60),
          usedAt: null
        });
      }

      // Invalidate used OTP
      st.activeOtp = null;

      const summaryParts = [];
      if (passUsedTitle) summaryParts.push(passUsedTitle);
      if (amt > 0) summaryParts.push(`잔액 ${amt.toLocaleString()}원 차감`);

      const tx = {
        id: uid('tx'),
        txType: usePassId && amt === 0 ? 'pass_use' : 'deduct',
        principalDelta,
        bonusDelta,
        totalAmount: -amt,
        balanceAfter: totalBalance(st.wallet),
        title: `매표소 현장 사용 (${summaryParts.join(' + ') || '이용 완료'})`,
        paymentMethod: 'prepaid_wallet',
        status: 'completed',
        staffName,
        idempotencyKey,
        items: items && items.length ? items : [{ name: passUsedTitle || '현장 입장 차감', qty: 1, unitPrice: amt }],
        createdAt: new Date().toISOString()
      };

      st.ledger.unshift(tx);
      saveState(st);
      return { state: st, tx, stampRewarded };
    },

    async requestRefund({ reason }) {
      const st = loadState();
      if (st.wallet.principalBalance <= 0) throw new Error('환불 가능한 충전 원금 잔액이 없습니다.');
      const refundAmt = st.wallet.principalBalance;
      const forfeitedBonus = st.wallet.bonusBalance;
      st.wallet.principalBalance = 0;
      st.wallet.bonusBalance = 0;

      const tx = {
        id: uid('tx'),
        txType: 'refund',
        principalDelta: -refundAmt,
        bonusDelta: -forfeitedBonus,
        totalAmount: -refundAmt,
        balanceAfter: 0,
        title: `선결제 잔액 환불 접수 (원금 ${refundAmt.toLocaleString()}원)`,
        paymentMethod: 'refund_bank',
        status: 'completed',
        staffName: '환불 신청',
        idempotencyKey: uid('refund'),
        items: [
          { name: `충전 원금 환불 (${reason || '고객 요청'})`, qty: 1, unitPrice: refundAmt },
          ...(forfeitedBonus > 0 ? [{ name: '무상 보너스 포인트 소멸', qty: 1, unitPrice: 0 }] : [])
        ],
        createdAt: new Date().toISOString()
      };
      st.ledger.unshift(tx);
      saveState(st);
      return { state: st, tx };
    }
  };

  window.MembershipAPI = MembershipAPI;
})();
