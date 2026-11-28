/* ==========================================================================
   리틀포레스트 봉플레이 선결제 멤버십 UI/UX Controller
   Uses ONLY window.MembershipAPI (js/api-adapter.js) so Neon PostgreSQL
   integration requires zero UI refactoring.
   ========================================================================== */

(function () {
  const TIERS = {
    sprout: { label: '새싹 회원', icon: '🌱', desc: '선결제 가입 기본 등급' },
    explorer: { label: '숲속 탐험가', icon: '🌲', desc: '누적 충전 10만원 이상' },
    starlight: { label: '별빛 VIP', icon: '✨', desc: '누적 충전 20만원 이상' }
  };

  const TOPUP_PLANS = [
    { id: 'plan_50k', amount: 50000, bonus: 2500, rate: '5%', badge: '가볍게 시작', badgeType: 'basic', desc: '어린이 3~4회 방문 추천' },
    { id: 'plan_100k', amount: 100000, bonus: 10000, rate: '10%', badge: 'BEST 인기', badgeType: 'best', desc: '가족 주말 나들이 베스트' },
    { id: 'plan_200k', amount: 200000, bonus: 30000, rate: '15%', badge: '별빛 VIP 승급', badgeType: 'vip', desc: '단골 가족·다자녀 최고 혜택' }
  ];

  const PASS_PLANS = [
    {
      code: 'pass_child_5',
      name: '어린이 기본권 5회 패스',
      uses: 5,
      normalPrice: 75000,
      price: 68000,
      validDays: 180,
      badge: '회당 13,600원',
      badgeType: 'basic',
      desc: '실내 놀이동 + 야외 네트 2시간 · 유효기간 6개월'
    },
    {
      code: 'pass_child_10',
      name: '어린이 기본권 10회 패스',
      uses: 10,
      normalPrice: 150000,
      price: 130000,
      validDays: 365,
      badge: 'BEST · 회당 13,000원',
      badgeType: 'best',
      desc: '가족 공유 가능 · 유효기간 12개월'
    },
    {
      code: 'pass_combo_5',
      name: '종합 이용권 5회 패스 (짚코스터 포함)',
      uses: 5,
      normalPrice: 105000,
      price: 92000,
      validDays: 180,
      badge: '짚코스터 포함',
      badgeType: 'vip',
      desc: '기본 이용 + 짚코스터 1회 · 유효기간 6개월'
    }
  ];

  const POS_CATALOG = [
    { id: 'child_basic', name: '어린이 기본권 (실내+네트 2시간)', unitPrice: 15000, discountable: true },
    { id: 'child_combo', name: '종합 이용권 (기본+짚코스터 1회)', unitPrice: 21000, discountable: true },
    { id: 'guardian', name: '보호자 입장권', unitPrice: 5000, discountable: true },
    { id: 'socks', name: '논슬립 안전 양말 (별도 품목)', unitPrice: 3000, discountable: false }
  ];

  const STAFF_MEMBERS = ['김나연', '홍성현', '김주성', '임주형'];

  // Local UI State
  const ui = {
    mode: 'customer', // 'customer' | 'staff'
    tab: 'home',
    state: null,
    topupSegment: 'cash', // 'cash' | 'pass'
    selectedPlanId: 'plan_100k',
    customAmount: '',
    selectedPaymentMethod: 'easy_pay',
    historyFilter: 'all',
    couponTab: 'available', // 'available' | 'used'
    otpTimerId: null,
    staff: {
      query: '4144',
      staffName: '김나연',
      applyResidentDiscount: true,
      quantities: { child_basic: 1, child_combo: 0, guardian: 1, socks: 0 },
      usePassId: '',
      otpInput: '',
      lastResultMsg: null
    }
  };

  // Helpers
  const $ = (sel, root = document) => root.querySelector(sel);
  const won = (n) => `${Math.round(Number(n) || 0).toLocaleString('ko-KR')}원`;

  function formatPhone(raw) {
    const d = String(raw || '').replace(/\D/g, '');
    if (d.length === 11) return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
    if (d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
    return raw || '-';
  }

  function formatDateTime(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    const pad = (x) => String(x).padStart(2, '0');
    return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function calcKoreanAge(birthYear) {
    const nowYear = new Date().getFullYear();
    return Math.max(1, nowYear - Number(birthYear) + 1);
  }

  function totalBal(w) {
    return (w.principalBalance || 0) + (w.bonusBalance || 0);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2700);
  }

  // Modal / Bottom Sheet helpers
  function openSheet(html) {
    const backdrop = $('#modal-backdrop');
    const sheet = $('#modal-sheet');
    sheet.innerHTML = `<div class="sheet-handle"></div>${html}`;
    backdrop.classList.add('open');
    backdrop.setAttribute('aria-hidden', 'false');
  }

  function closeSheet() {
    if (ui.otpTimerId) {
      clearInterval(ui.otpTimerId);
      ui.otpTimerId = null;
    }
    const backdrop = $('#modal-backdrop');
    backdrop.classList.remove('open');
    backdrop.setAttribute('aria-hidden', 'true');
  }

  // Sync state from window.MembershipAPI
  async function refreshState() {
    ui.state = await window.MembershipAPI.getSession();
    ui.staff.applyResidentDiscount = !!ui.state.member.isBonghwaResident;
    renderAll();
  }

  function renderAll() {
    const st = ui.state;
    if (!st) return;

    // Header resident chip & coupon badge
    const chip = $('#header-resident-chip');
    if (st.loggedIn && st.member.isBonghwaResident) {
      chip.style.display = 'inline-flex';
    } else {
      chip.style.display = 'none';
    }

    const availCoupons = st.coupons.filter((c) => !c.usedAt).length;
    const badge = $('#nav-coupon-badge');
    if (st.loggedIn && availCoupons > 0) {
      badge.textContent = String(availCoupons);
      badge.style.display = 'grid';
    } else {
      badge.style.display = 'none';
    }

    renderHome();
    renderTopup();
    renderHistory();
    renderBenefits();
    renderMy();
    renderStaff();
  }

  // =========================================================================
  // TAB 1: HOME
  // =========================================================================
  function renderHome() {
    const root = $('#tab-home');
    const st = ui.state;

    if (!st.loggedIn) {
      root.innerHTML = `
        <div class="logged-out-banner">
          <div style="font-size:38px;">🌲</div>
          <h2>작은 발걸음, 커다란 모험</h2>
          <p>휴대폰 번호만으로 봉플레이 선결제 잔액과<br/>방문 스탬프·가족 공유 패스를 관리해 보세요.</p>
          <button type="button" class="btn-gold" id="btn-home-login">휴대폰 번호로 10초 시작하기</button>
        </div>
        <div class="partner-banner">
          <div>
            <span class="partner-tag">봉플레이 선결제 혜택 (초안)</span>
            <h4>충전 시 최대 +15% 보너스 적립</h4>
            <p>게이트 없이 매표소에서 뒤 4자리 + 안심코드로 바로 입장!</p>
          </div>
          <div class="partner-icon-box">💳</div>
        </div>
      `;
      $('#btn-home-login', root).addEventListener('click', openLoginSheet);
      return;
    }

    const m = st.member;
    const w = st.wallet;
    const tot = totalBal(w);
    const tier = TIERS[m.tier] || TIERS.sprout;
    const principalPct = tot > 0 ? Math.round((w.principalBalance / tot) * 100) : 100;
    const bonusPct = tot > 0 ? 100 - principalPct : 0;

    const pendingDeposits = st.ledger.filter((t) => t.status === 'pending_deposit');
    const activePasses = st.passes.filter((p) => p.remainingUses > 0);
    const recentTx = st.ledger.slice(0, 3);

    const pendingHtml = pendingDeposits.length
      ? `<div class="pending-alert">
          <div>
            <strong>⏳ 계좌이체 입금 대기 ${pendingDeposits.length}건</strong><br/>
            <span>${won(pendingDeposits[0].totalAmount)} · 매표소 확인 후 자동 반영</span>
          </div>
          <button type="button" data-action="go-staff-approve">직원 승인 체험</button>
        </div>`
      : '';

    const stampSlotsHtml = Array.from({ length: m.stampGoal }, (_, idx) => {
      const filled = idx < m.stampCount;
      const isReward = idx === m.stampGoal - 1;
      return `
        <div class="stamp-slot ${filled ? 'filled' : ''} ${isReward ? 'reward' : ''}">
          <span class="stamp-icon">${filled ? '🌲' : isReward ? '🧦' : idx + 1}</span>
          <span>${filled ? '완료' : isReward ? '양말 무료' : `${idx + 1}회`}</span>
        </div>
      `;
    }).join('');

    const passesHtml = activePasses.length
      ? activePasses
          .map((p) => {
            const pips = Array.from({ length: Math.min(p.totalUses, 10) }, (_, i) => {
              const filled = i < p.remainingUses;
              return `<span class="pass-pip ${filled ? 'left' : ''}"></span>`;
            }).join('');
            return `
              <div class="pass-mini">
                <div>
                  <div class="pass-name">${escapeHtml(p.passName)}</div>
                  <div class="pass-sub">유효기간 ~${p.expiresAt} · 가족 공유 가능</div>
                  <div class="pass-pips">${pips}</div>
                </div>
                <div class="pass-count-badge">
                  <strong class="num">${p.remainingUses}<span style="font-size:13px;color:var(--ink-500);">/${p.totalUses}회</span></strong>
                  <span>남은 횟수</span>
                </div>
              </div>
            `;
          })
          .join('')
      : `<div class="empty-state" style="padding:14px 6px;">보유 중인 횟수 패스가 없습니다.<br/><button type="button" class="card-link" style="margin-top:6px;" data-goto-tab="topup" data-segment="pass">다회권 패키지 보러가기 →</button></div>`;

    root.innerHTML = `
      ${pendingHtml}

      <!-- 디지털 선결제 멤버십 카드 -->
      <section class="member-card" aria-label="내 선결제 멤버십 카드">
        <div class="member-card-inner">
          <div class="mc-top">
            <span class="tier-pill">${tier.icon} ${tier.label}</span>
            <span class="mc-phone-tag num">뒤 4자리 #${escapeHtml(m.phoneLast4)}</span>
          </div>

          <div class="mc-owner">
            <span><strong>${escapeHtml(m.name)}</strong> 보호자님</span>
            ${m.isBonghwaResident ? '<span style="color:var(--gold-300);font-weight:700;">· 봉화군민</span>' : ''}
          </div>

          <div class="mc-balance-row">
            <div class="mc-balance num">${tot.toLocaleString('ko-KR')}<small>원</small></div>
          </div>

          <div class="mc-split-box">
            <div class="mc-split-labels num">
              <span>충전 원금 <strong>${won(w.principalBalance)}</strong></span>
              <span class="bonus-txt">보너스 <strong>${won(w.bonusBalance)}</strong></span>
            </div>
            <div class="mc-ratio-bar" aria-label="원금과 보너스 비율">
              <div class="mc-ratio-principal" style="width:${principalPct}%"></div>
              <div class="mc-ratio-bonus" style="width:${bonusPct}%"></div>
            </div>
          </div>

          <div class="mc-children">
            ${st.children
              .map((c) => `<span class="child-chip">👶 ${escapeHtml(c.name)} (${calcKoreanAge(c.birthYear)}세)</span>`)
              .join('')}
            <button type="button" class="child-chip-add" id="btn-home-add-child">+ 자녀 등록</button>
          </div>

          <div class="mc-cta-grid">
            <button type="button" class="mc-btn-topup" id="btn-card-topup">💳 충전하기</button>
            <button type="button" class="mc-btn-use" id="btn-card-use">🎟️ 매표소 사용하기</button>
          </div>
        </div>
      </section>

      <!-- 숲속 방문 스탬프 카드 -->
      <section class="card">
        <div class="card-head">
          <h3 class="card-title">🌲 숲속 방문 스탬프</h3>
          <span class="card-link num">${m.stampCount} / ${m.stampGoal}회</span>
        </div>
        <div class="stamp-row">${stampSlotsHtml}</div>
        <p class="stamp-caption">앞으로 <strong>${m.stampGoal - m.stampCount}회</strong> 더 방문하시면 <strong>논슬립 안전 양말 무료 쿠폰</strong>이 자동 지급돼요!</p>
      </section>

      <!-- 보유 다회권 패스 -->
      <section class="card">
        <div class="card-head">
          <h3 class="card-title">🎫 보유 다회권 패스</h3>
          <button type="button" class="card-link" data-goto-tab="topup" data-segment="pass">패스 추가 →</button>
        </div>
        ${passesHtml}
      </section>

      <!-- 이웃 상생 제휴 배너 -->
      <section class="partner-banner">
        <div>
          <span class="partner-tag">이웃 상생 제휴 · 바로 맞은편</span>
          <h4>☕ 카페 인하원 보호자 제휴 혜택</h4>
          <p>당일 봉플레이 입장 손목밴드 제시 시 카페 인하원 제휴 혜택이 적용됩니다.</p>
        </div>
        <div class="partner-icon-box" aria-hidden="true">☕</div>
      </section>

      <!-- 최근 거래 내역 -->
      <section class="card">
        <div class="card-head">
          <h3 class="card-title">🧾 최근 거래 내역</h3>
          <button type="button" class="card-link" data-goto-tab="history">전체보기 →</button>
        </div>
        <div class="tx-list">
          ${recentTx.map(renderTxRowHtml).join('')}
        </div>
      </section>
    `;

    $('#btn-card-topup', root).addEventListener('click', () => switchTab('topup'));
    $('#btn-card-use', root).addEventListener('click', openCheckinSheet);
    $('#btn-home-add-child', root).addEventListener('click', openAddChildSheet);

    const approveBtn = $('[data-action="go-staff-approve"]', root);
    if (approveBtn) {
      approveBtn.addEventListener('click', () => switchMode('staff'));
    }

    root.querySelectorAll('[data-goto-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.segment) ui.topupSegment = btn.dataset.segment;
        switchTab(btn.dataset.gotoTab);
      });
    });

    bindTxRowClicks(root);
  }

  // =========================================================================
  // TAB 2: TOPUP & PASSES
  // =========================================================================
  function renderTopup() {
    const root = $('#tab-topup');
    const st = ui.state;
    const curBal = totalBal(st.wallet);

    let bodyHtml = '';
    if (ui.topupSegment === 'cash') {
      const selectedPlan = TOPUP_PLANS.find((p) => p.id === ui.selectedPlanId);
      const customVal = Math.max(0, Number(String(ui.customAmount).replace(/\D/g, '')) || 0);
      const isCustom = ui.selectedPlanId === 'custom';
      const payAmount = isCustom ? customVal : selectedPlan.amount;
      const bonusAmount = isCustom
        ? payAmount >= 200000
          ? Math.round(payAmount * 0.15)
          : payAmount >= 100000
          ? Math.round(payAmount * 0.1)
          : payAmount >= 50000
          ? Math.round(payAmount * 0.05)
          : 0
        : selectedPlan.bonus;

      bodyHtml = `
        <div class="plan-stack">
          ${TOPUP_PLANS.map(
            (p) => `
            <button type="button" class="plan-card ${ui.selectedPlanId === p.id ? 'selected' : ''}" data-plan="${p.id}">
              <div>
                <span class="plan-badge ${p.badgeType}">${p.badge}</span>
                <div class="plan-price num">${won(p.amount)}</div>
                <div class="plan-sub">${p.desc}</div>
              </div>
              <div class="plan-bonus-pill num">
                <strong>+${won(p.bonus)} (${p.rate})</strong>
                <span>총 ${won(p.amount + p.bonus)} 적립</span>
              </div>
            </button>
          `
          ).join('')}
        </div>

        <div class="custom-amount-box">
          <label for="input-custom-amt">또는 원하는 금액 직접 입력 (10,000원 이상)</label>
          <div class="custom-input-row">
            <input type="number" step="10000" min="10000" id="input-custom-amt" class="text-input num"
              placeholder="예: 150000" value="${escapeHtml(ui.customAmount)}" />
            <span style="font-weight:800;color:var(--ink-700);">원</span>
          </div>
        </div>

        <div class="summary-box">
          <div class="summary-line">
            <span>충전 원금 (환불 가능)</span>
            <span class="num">${won(payAmount)}</span>
          </div>
          <div class="summary-line">
            <span>무상 보너스 적립 (환불 제외)</span>
            <span class="num gold">+${won(bonusAmount)}</span>
          </div>
          <div class="summary-line total">
            <span>충전 후 예상 총 잔액</span>
            <span class="num gold">${won(curBal + payAmount + bonusAmount)}</span>
          </div>
        </div>

        <button type="button" class="btn-primary" id="btn-open-checkout" ${payAmount < 10000 ? 'disabled' : ''}>
          💳 ${payAmount >= 10000 ? `${won(payAmount)} 결제 수단 선택` : '10,000원 이상 입력해 주세요'}
        </button>
      `;
    } else {
      bodyHtml = `
        <div class="plan-stack">
          ${PASS_PLANS.map(
            (p) => `
            <div class="card" style="margin-bottom:0;padding:15px;">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:10px;">
                <div>
                  <span class="plan-badge ${p.badgeType}">${p.badge}</span>
                  <div style="font-size:15.5px;font-weight:800;color:var(--ink-900);">${escapeHtml(p.name)}</div>
                  <div class="plan-sub">${p.desc}</div>
                </div>
                <div style="text-align:right;flex-shrink:0;">
                  <div style="font-size:11.5px;color:var(--ink-400);text-decoration:line-through;" class="num">${won(p.normalPrice)}</div>
                  <div style="font-size:18px;font-weight:900;color:var(--forest-800);" class="num">${won(p.price)}</div>
                </div>
              </div>
              <button type="button" class="btn-primary" style="height:44px;font-size:14px;" data-buy-pass="${p.code}">
                🎫 ${p.uses}회 패스 구매하기
              </button>
            </div>
          `
          ).join('')}
        </div>
      `;
    }

    root.innerHTML = `
      <div class="draft-notice">
        <span>💡</span>
        <span><strong>UI/UX 시뮬레이션 초안</strong> — 아래 충전 보너스율과 다회권 가격은 체험용 예시이며, 실제 운영 정책 확정 후 Neon DB와 연동됩니다.</span>
      </div>

      <div class="segment-bar" role="tablist">
        <button type="button" class="segment-btn ${ui.topupSegment === 'cash' ? 'active' : ''}" data-seg="cash">💰 금액 선결제 충전</button>
        <button type="button" class="segment-btn ${ui.topupSegment === 'pass' ? 'active' : ''}" data-seg="pass">🎫 횟수 패스 구매</button>
      </div>

      ${bodyHtml}
    `;

    root.querySelectorAll('[data-seg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.topupSegment = btn.dataset.seg;
        renderTopup();
      });
    });

    root.querySelectorAll('[data-plan]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.selectedPlanId = btn.dataset.plan;
        ui.customAmount = '';
        renderTopup();
      });
    });

    const customInput = $('#input-custom-amt', root);
    if (customInput) {
      customInput.addEventListener('input', (e) => {
        ui.customAmount = e.target.value;
        ui.selectedPlanId = e.target.value ? 'custom' : 'plan_100k';
        renderTopup();
        const fresh = $('#input-custom-amt', root);
        if (fresh) {
          fresh.focus();
          fresh.setSelectionRange(fresh.value.length, fresh.value.length);
        }
      });
    }

    const checkoutBtn = $('#btn-open-checkout', root);
    if (checkoutBtn) {
      checkoutBtn.addEventListener('click', () => {
        const selectedPlan = TOPUP_PLANS.find((p) => p.id === ui.selectedPlanId);
        const isCustom = ui.selectedPlanId === 'custom';
        const amount = isCustom ? Number(ui.customAmount) || 0 : selectedPlan.amount;
        const bonus = isCustom
          ? amount >= 200000
            ? Math.round(amount * 0.15)
            : amount >= 100000
            ? Math.round(amount * 0.1)
            : amount >= 50000
            ? Math.round(amount * 0.05)
            : 0
          : selectedPlan.bonus;
        openCheckoutSheet({ kind: 'topup', title: `선결제 ${won(amount)} 충전`, amount, bonus });
      });
    }

    root.querySelectorAll('[data-buy-pass]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pass = PASS_PLANS.find((p) => p.code === btn.dataset.buyPass);
        if (pass) {
          openCheckoutSheet({ kind: 'pass', title: pass.name, amount: pass.price, bonus: 0, pass });
        }
      });
    });
  }

  // =========================================================================
  // TAB 3: HISTORY / LEDGER
  // =========================================================================
  function renderTxRowHtml(tx) {
    const iconMap = {
      topup: '💳',
      bonus: '✨',
      deduct: '🌲',
      pass_use: '🎫',
      pass_buy: '🎟️',
      refund: '↩️'
    };
    const isPending = tx.status === 'pending_deposit';
    const isPositive = tx.txType === 'topup' || tx.txType === 'bonus';
    const amtText =
      tx.txType === 'pass_use' && tx.totalAmount === 0
        ? '패스 1회'
        : `${isPositive ? '+' : ''}${won(tx.totalAmount)}`;
    const amtClass = isPending ? 'pending' : isPositive ? 'plus' : 'minus';

    return `
      <button type="button" class="tx-row" data-tx-id="${escapeHtml(tx.id)}">
        <div class="tx-left">
          <div class="tx-ico ${escapeHtml(tx.txType)}">${iconMap[tx.txType] || '🧾'}</div>
          <div class="tx-info">
            <div class="tx-title">${escapeHtml(tx.title)}</div>
            <div class="tx-meta">
              <span>${formatDateTime(tx.createdAt)}</span>
              ${isPending ? '<span class="status-badge pending">입금 확인 대기</span>' : `<span>· ${escapeHtml(tx.staffName || '매표소')}</span>`}
            </div>
          </div>
        </div>
        <div class="tx-right num">
          <div class="tx-amt ${amtClass}">${amtText}</div>
          <div class="tx-bal">잔액 ${won(tx.balanceAfter)}</div>
        </div>
      </button>
    `;
  }

  function bindTxRowClicks(root) {
    root.querySelectorAll('[data-tx-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tx = ui.state.ledger.find((t) => t.id === btn.dataset.txId);
        if (tx) openReceiptSheet(tx);
      });
    });
  }

  function renderHistory() {
    const root = $('#tab-history');
    const st = ui.state;
    const ledger = st.ledger || [];

    const totalTopup = ledger
      .filter((t) => t.txType === 'topup' && t.status === 'completed')
      .reduce((acc, t) => acc + Math.max(0, t.principalDelta), 0);
    const totalUsed = ledger
      .filter((t) => t.txType === 'deduct')
      .reduce((acc, t) => acc + Math.abs(t.totalAmount), 0);

    const filters = [
      { id: 'all', label: '전체' },
      { id: 'topup', label: '충전' },
      { id: 'deduct', label: '사용' },
      { id: 'bonus', label: '보너스' },
      { id: 'pass', label: '패스' },
      { id: 'refund', label: '환불' }
    ];

    const filtered = ledger.filter((t) => {
      if (ui.historyFilter === 'all') return true;
      if (ui.historyFilter === 'pass') return t.txType === 'pass_buy' || t.txType === 'pass_use';
      if (ui.historyFilter === 'deduct') return t.txType === 'deduct' || t.txType === 'pass_use';
      return t.txType === ui.historyFilter;
    });

    root.innerHTML = `
      <div class="stats-strip num">
        <div class="stat-tile">
          <span>누적 충전 원금</span>
          <strong style="color:var(--success);">${won(totalTopup)}</strong>
        </div>
        <div class="stat-tile">
          <span>누적 이용 금액</span>
          <strong>${won(totalUsed)}</strong>
        </div>
        <div class="stat-tile">
          <span>현재 총 잔액</span>
          <strong style="color:var(--forest-800);">${won(totalBal(st.wallet))}</strong>
        </div>
      </div>

      <div class="chip-bar">
        ${filters
          .map(
            (f) => `
          <button type="button" class="filter-chip ${ui.historyFilter === f.id ? 'active' : ''}" data-filter="${f.id}">
            ${f.label}
          </button>
        `
          )
          .join('')}
      </div>

      <section class="card" style="padding:10px 14px;">
        <div style="font-size:11.5px;color:var(--ink-500);padding:4px 4px 8px;">항목을 누르면 상세 전자영수증(원금/보너스 차감 · 거래ID)을 확인할 수 있어요.</div>
        <div class="tx-list">
          ${filtered.length ? filtered.map(renderTxRowHtml).join('') : '<div class="empty-state">해당 조건의 거래 내역이 없습니다.</div>'}
        </div>
      </section>
    `;

    root.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.historyFilter = btn.dataset.filter;
        renderHistory();
      });
    });

    bindTxRowClicks(root);
  }

  // =========================================================================
  // TAB 4: BENEFITS (COUPONS + PASSES + FAMILY SHARE)
  // =========================================================================
  function renderBenefits() {
    const root = $('#tab-benefits');
    const st = ui.state;
    const availCoupons = st.coupons.filter((c) => !c.usedAt);
    const usedCoupons = st.coupons.filter((c) => !!c.usedAt);
    const showList = ui.couponTab === 'available' ? availCoupons : usedCoupons;

    root.innerHTML = `
      <!-- 보유 쿠폰함 -->
      <section class="card">
        <div class="card-head">
          <h3 class="card-title">🎁 내 쿠폰함</h3>
          <span class="card-link num">사용 가능 ${availCoupons.length}장</span>
        </div>

        <div class="segment-bar" style="margin-bottom:12px;">
          <button type="button" class="segment-btn ${ui.couponTab === 'available' ? 'active' : ''}" data-ctab="available">
            사용 가능 (${availCoupons.length})
          </button>
          <button type="button" class="segment-btn ${ui.couponTab === 'used' ? 'active' : ''}" data-ctab="used">
            사용 완료 (${usedCoupons.length})
          </button>
        </div>

        ${
          showList.length
            ? showList
                .map(
                  (c) => `
              <div class="coupon-card ${c.usedAt ? 'used' : ''}">
                <div>
                  <span class="coupon-badge">${escapeHtml(c.badge)}</span>
                  <div class="coupon-title">${escapeHtml(c.title)}</div>
                  <div class="coupon-sub">${escapeHtml(c.subtitle)}</div>
                  <div class="coupon-sub" style="margin-top:3px;">${c.usedAt ? `사용 완료 (${formatDateTime(c.usedAt)})` : `유효기간 ~${c.expiresAt}`}</div>
                </div>
                <button type="button" class="coupon-btn" data-use-coupon="${c.id}" ${c.usedAt ? 'disabled' : ''}>
                  ${c.usedAt ? '사용됨' : '사용하기'}
                </button>
              </div>
            `
                )
                .join('')
            : '<div class="empty-state">표시할 쿠폰이 없습니다.</div>'
        }
      </section>

      <!-- 가족 공동 사용 등록 -->
      <section class="card">
        <div class="card-head">
          <h3 class="card-title">👨‍👩‍👧‍👦 가족 공동 사용 지갑</h3>
          <button type="button" class="card-link" id="btn-add-family">+ 가족 추가</button>
        </div>
        <p style="margin:0 0 10px;font-size:12.5px;color:var(--ink-500);">
          배우자나 조부모님 번호를 등록하면 함께 선결제 잔액과 다회권을 사용할 수 있어요.
        </p>

        ${
          st.familyLinks.length
            ? st.familyLinks
                .map(
                  (f) => `
              <div class="list-item-row">
                <div>
                  <div style="font-size:14px;font-weight:800;">${escapeHtml(f.sharedName)} <span style="font-size:11.5px;color:var(--forest-700);font-weight:700;">(${escapeHtml(f.relation)})</span></div>
                  <div style="font-size:12px;color:var(--ink-500);" class="num">${escapeHtml(f.sharedPhone)}</div>
                </div>
                <button type="button" class="mini-del-btn" data-del-family="${f.id}">해제</button>
              </div>
            `
                )
                .join('')
            : '<div class="empty-state" style="padding:14px;">등록된 공동 사용 가족이 없습니다.</div>'
        }
      </section>

      <!-- 이웃 상생 제휴 -->
      <section class="partner-banner">
        <div>
          <span class="partner-tag">이웃 상생 프로그램</span>
          <h4>☕ 맞은편 카페 인하원 제휴</h4>
          <p>아이들이 신나게 노는 동안 보호자님은 맞은편 카페 인하원에서 여유롭게 쉬어 가세요. 당일 손목밴드 제시 시 제휴 혜택 제공!</p>
        </div>
        <div class="partner-icon-box">🌿</div>
      </section>
    `;

    root.querySelectorAll('[data-ctab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.couponTab = btn.dataset.ctab;
        renderBenefits();
      });
    });

    root.querySelectorAll('[data-use-coupon]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cpn = st.coupons.find((c) => c.id === btn.dataset.useCoupon);
        if (cpn) openCouponConfirmSheet(cpn);
      });
    });

    $('#btn-add-family', root).addEventListener('click', openAddFamilySheet);

    root.querySelectorAll('[data-del-family]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await window.MembershipAPI.removeFamilyLink(btn.dataset.delFamily);
        showToast('가족 공유 연결이 해제되었습니다.');
        await refreshState();
      });
    });
  }

  // =========================================================================
  // TAB 5: MY PAGE
  // =========================================================================
  function renderMy() {
    const root = $('#tab-my');
    const st = ui.state;
    const m = st.member;
    const tier = TIERS[m.tier] || TIERS.sprout;

    root.innerHTML = `
      <section class="card">
        <div class="profile-hero">
          <div class="avatar-circle">${escapeHtml(m.name.slice(0, 1))}</div>
          <div style="flex:1;min-width:0;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <strong style="font-size:17px;">${escapeHtml(m.name)} 님</strong>
              <span class="resident-chip">${tier.icon} ${tier.label}</span>
            </div>
            <div style="font-size:13px;color:var(--ink-500);margin-top:2px;" class="num">${formatPhone(m.phone)}</div>
            <div style="font-size:11.5px;color:var(--forest-700);margin-top:2px;">가입일 ${m.joinedAt} · ${m.isBonghwaResident ? '봉화군민 20% 우대 적용' : '일반 회원'}</div>
          </div>
        </div>
        <div style="margin-top:14px;display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button type="button" class="btn-outline" id="btn-my-edit-auth">정보 수정 / 로그인</button>
          <button type="button" class="btn-outline" id="btn-my-logout">${st.loggedIn ? '로그아웃 체험' : '다시 로그인'}</button>
        </div>
      </section>

      <!-- 등록 자녀 관리 -->
      <section class="card">
        <div class="card-head">
          <h3 class="card-title">👶 등록 자녀 관리</h3>
          <button type="button" class="card-link" id="btn-my-add-child">+ 자녀 추가</button>
        </div>
        ${
          st.children.length
            ? st.children
                .map(
                  (c) => `
              <div class="list-item-row">
                <div>
                  <div style="font-size:14px;font-weight:800;">${escapeHtml(c.name)}</div>
                  <div style="font-size:12px;color:var(--ink-500);">${c.birthYear}년생 (${calcKoreanAge(c.birthYear)}세)</div>
                </div>
                <button type="button" class="mini-del-btn" data-del-child="${c.id}">삭제</button>
              </div>
            `
                )
                .join('')
            : '<div class="empty-state" style="padding:12px;">등록된 자녀가 없습니다.</div>'
        }
      </section>

      <!-- 선결제 정책 및 관리 -->
      <section class="card" style="padding:8px 16px;">
        <div class="menu-list">
          <button type="button" class="menu-btn" id="btn-open-refund">
            <span>💸 선결제 잔액 환불 신청</span>
            <span class="hint num">환불 가능 원금 ${won(st.wallet.principalBalance)} →</span>
          </button>
          <button type="button" class="menu-btn" id="btn-open-neon-info">
            <span>🔌 Neon PostgreSQL 연동 상태</span>
            <span class="hint">Mock 어댑터 대기 →</span>
          </button>
          <button type="button" class="menu-btn" id="btn-my-reset">
            <span>🔄 데모 데이터 초기화</span>
            <span class="hint">초기 상태 복원 →</span>
          </button>
        </div>
      </section>

      <div style="text-align:center;font-size:11.5px;color:var(--ink-400);padding:6px 0 8px;">
        리틀포레스트 봉플레이 · 경상북도 봉화군 봉화읍 유록길 22<br/>
        선결제 멤버십 UI/UX 초안 (v1.0)
      </div>
    `;

    $('#btn-my-edit-auth', root).addEventListener('click', openLoginSheet);
    $('#btn-my-logout', root).addEventListener('click', async () => {
      if (st.loggedIn) {
        await window.MembershipAPI.logout();
        showToast('로그아웃되었습니다. 홈에서 로그인 흐름을 체험해 보세요.');
        await refreshState();
        switchTab('home');
      } else {
        openLoginSheet();
      }
    });

    $('#btn-my-add-child', root).addEventListener('click', openAddChildSheet);
    root.querySelectorAll('[data-del-child]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await window.MembershipAPI.removeChild(btn.dataset.delChild);
        showToast('자녀 정보가 삭제되었습니다.');
        await refreshState();
      });
    });

    $('#btn-open-refund', root).addEventListener('click', openRefundSheet);
    $('#btn-open-neon-info', root).addEventListener('click', openNeonInfoSheet);
    $('#btn-my-reset', root).addEventListener('click', handleResetDemo);
  }

  // =========================================================================
  // SHEETS & MODALS
  // =========================================================================

  // 1) Gate-Free Safe Check-In Sheet (Last 4 Digits + 3-Min OTP)
  async function openCheckinSheet() {
    const st = ui.state;
    if (!st.loggedIn) {
      openLoginSheet();
      return;
    }

    let otp = st.activeOtp;
    if (!otp || Date.now() >= otp.expiresAt - 5000) {
      otp = await window.MembershipAPI.issueOneTimeCode();
      ui.state = await window.MembershipAPI.getSession();
    }

    const last4 = ui.state.member.phoneLast4.padStart(4, '0').split('');
    const otpDigits = otp.code.split('');
    const activePass = ui.state.passes.find((p) => p.remainingUses > 0);

    openSheet(`
      <div class="sheet-header">
        <h3 class="sheet-title">🎟️ 매표소에서 사용하기</h3>
        <button type="button" class="sheet-close" id="btn-close-sheet" aria-label="닫기">×</button>
      </div>

      <p style="margin:0 0 12px;font-size:13px;color:var(--ink-500);">
        게이트 QR 스캔 없이, 매표소 직원에게 <strong>휴대폰 뒤 4자리</strong>와 <strong>1회용 안심코드</strong>를 보여 주세요.
      </p>

      <div class="code-stage">
        <div class="code-label">1단계 · 보호자 휴대폰 뒤 4자리</div>
        <div class="digits-row num">
          ${last4.map((d) => `<div class="digit-box">${escapeHtml(d)}</div>`).join('')}
        </div>
        <div style="font-size:12px;color:var(--forest-700);font-weight:700;">
          ${escapeHtml(ui.state.member.name)} 님 · 잔액 ${won(totalBal(ui.state.wallet))}
        </div>
      </div>

      <div class="code-stage" style="background:var(--gold-50);border-color:rgba(229,165,36,0.4);">
        <div class="code-label">2단계 · 1회용 안심 차감코드 (3분 유효)</div>
        <div class="digits-row num" id="otp-digits-wrap">
          ${otpDigits.map((d) => `<div class="digit-box otp">${escapeHtml(d)}</div>`).join('')}
        </div>
        <div class="otp-timer-row">
          <span id="otp-countdown" class="num">⏱ 03:00 남음</span>
          <button type="button" class="otp-refresh-btn" id="btn-otp-refresh">🔄 새 코드 발급</button>
        </div>
      </div>

      ${
        activePass
          ? `<div style="background:var(--sage-surface);border-radius:12px;padding:10px 12px;font-size:12.5px;color:var(--forest-900);margin-bottom:12px;">
              🎫 <strong>${escapeHtml(activePass.passName)}</strong> (${activePass.remainingUses}회 남음) 함께 차감 가능
            </div>`
          : ''
      }

      <button type="button" class="btn-primary" id="btn-jump-staff-test">
        🧑‍💼 직원 차감 화면에서 바로 테스트 →
      </button>
    `);

    $('#btn-close-sheet').addEventListener('click', closeSheet);

    function updateCountdown() {
      const el = $('#otp-countdown');
      if (!el || !ui.state.activeOtp) return;
      const remain = Math.max(0, Math.floor((ui.state.activeOtp.expiresAt - Date.now()) / 1000));
      const mm = String(Math.floor(remain / 60)).padStart(2, '0');
      const ss = String(remain % 60).padStart(2, '0');
      el.textContent = remain > 0 ? `⏱ ${mm}:${ss} 남음` : '만료됨 · 새 코드를 발급해 주세요';
    }
    updateCountdown();
    clearInterval(ui.otpTimerId);
    ui.otpTimerId = setInterval(updateCountdown, 1000);

    $('#btn-otp-refresh').addEventListener('click', async () => {
      const fresh = await window.MembershipAPI.issueOneTimeCode();
      ui.state = await window.MembershipAPI.getSession();
      $('#otp-digits-wrap').innerHTML = fresh.code
        .split('')
        .map((d) => `<div class="digit-box otp">${escapeHtml(d)}</div>`)
        .join('');
      updateCountdown();
      showToast('새 1회용 안심코드가 발급되었습니다.');
    });

    $('#btn-jump-staff-test').addEventListener('click', () => {
      ui.staff.query = ui.state.member.phoneLast4;
      ui.staff.otpInput = ui.state.activeOtp ? ui.state.activeOtp.code : '';
      closeSheet();
      switchMode('staff');
      showToast('직원 매표 데스크로 전환했습니다. 차감 버튼을 눌러 체험해 보세요!');
    });
  }

  // 2) Checkout Bottom Sheet (Topup / Pass)
  function openCheckoutSheet({ kind, title, amount, bonus, pass }) {
    if (kind === 'pass' && ui.selectedPaymentMethod === 'bank_transfer') {
      ui.selectedPaymentMethod = 'easy_pay';
    }
    const methods = [
      { id: 'easy_pay', icon: '⚡', label: '간편결제 (카카오 · 네이버 · 토스)', sub: '결제 즉시 선결제 지갑에 반영됩니다.' },
      { id: 'desk_card', icon: '🏪', label: '매표소 현장 결제 (카드 · 현금)', sub: '매표 데스크 결제와 동시에 적립됩니다.' },
      { id: 'bank_transfer', icon: '🏦', label: '무통장 계좌이체 (입금 확인 대기)', sub: '입금 대기 등록 후 직원 확인 시 잔액 반영' }
    ];

    function drawSheet() {
      openSheet(`
        <div class="sheet-header">
          <h3 class="sheet-title">💳 결제 수단 선택</h3>
          <button type="button" class="sheet-close" id="btn-close-sheet">×</button>
        </div>

        <div class="receipt-paper" style="margin-bottom:12px;">
          <div class="receipt-row"><span class="k">상품명</span><span class="v">${escapeHtml(title)}</span></div>
          <div class="receipt-row"><span class="k">결제 금액</span><span class="v num">${won(amount)}</span></div>
          ${bonus > 0 ? `<div class="receipt-row"><span class="k">무상 보너스</span><span class="v num" style="color:var(--orange-600);">+${won(bonus)}</span></div>` : ''}
        </div>

        ${methods
          .filter((m) => !(kind === 'pass' && m.id === 'bank_transfer'))
          .map(
            (m) => `
          <button type="button" class="pay-option ${ui.selectedPaymentMethod === m.id ? 'selected' : ''}" data-pay="${m.id}">
            <div>
              <div style="font-size:14px;font-weight:800;">${m.icon} ${m.label}</div>
              <div style="font-size:11.5px;color:var(--ink-500);margin-top:2px;">${m.sub}</div>
            </div>
            <span style="font-size:16px;">${ui.selectedPaymentMethod === m.id ? '🟢' : '⚪'}</span>
          </button>
        `
          )
          .join('')}

        <label class="checkbox-row">
          <input type="checkbox" id="chk-terms" checked />
          <span>선결제 <strong>충전 원금</strong>은 언제든 잔액 환불 가능하며, <strong>무상 보너스</strong>는 환불 대상에서 제외됨을 확인했습니다.</span>
        </label>

        <button type="button" class="btn-primary" id="btn-confirm-pay">
          ${won(amount)} 결제 진행하기
        </button>
      `);

      $('#btn-close-sheet').addEventListener('click', closeSheet);
      $('#modal-sheet')
        .querySelectorAll('[data-pay]')
        .forEach((btn) => {
          btn.addEventListener('click', () => {
            ui.selectedPaymentMethod = btn.dataset.pay;
            drawSheet();
          });
        });

      $('#btn-confirm-pay').addEventListener('click', async () => {
        if (!$('#chk-terms').checked) {
          showToast('선결제 환불 안내에 동의해 주세요.');
          return;
        }
        try {
          if (kind === 'topup') {
            const res = await window.MembershipAPI.requestTopup({
              amount,
              bonusAmount: bonus,
              method: ui.selectedPaymentMethod
            });
            closeSheet();
            await refreshState();
            if (res.tx.status === 'pending_deposit') {
              showToast('계좌이체 입금 대기 건이 등록되었습니다! 직원 화면에서 승인해 보세요.');
            } else {
              showToast(`🎉 ${won(amount + bonus)} 충전 완료! (원금 ${won(amount)} + 보너스 ${won(bonus)})`);
            }
            switchTab('home');
          } else {
            await window.MembershipAPI.buyPass({
              passCode: pass.code,
              passName: pass.name,
              uses: pass.uses,
              price: pass.price,
              validDays: pass.validDays,
              method: ui.selectedPaymentMethod
            });
            closeSheet();
            await refreshState();
            showToast(`🎫 ${pass.name} 구매가 완료되었습니다!`);
            switchTab('home');
          }
        } catch (err) {
          showToast(err.message || '처리 중 오류가 발생했습니다.');
        }
      });
    }

    drawSheet();
  }

  // 3) Digital Receipt Modal
  function openReceiptSheet(tx) {
    const itemsHtml = (tx.items || [])
      .map(
        (it) => `
      <div class="receipt-row">
        <span class="k">${escapeHtml(it.name)} × ${it.qty}</span>
        <span class="v num">${won(it.unitPrice * it.qty)}</span>
      </div>
    `
      )
      .join('');

    openSheet(`
      <div class="sheet-header">
        <h3 class="sheet-title">🧾 전자영수증 상세</h3>
        <button type="button" class="sheet-close" id="btn-close-sheet">×</button>
      </div>

      <div class="receipt-paper">
        <div style="text-align:center;margin-bottom:12px;">
          <div style="font-size:11px;font-weight:800;color:var(--forest-700);letter-spacing:0.06em;">LITTLE FOREST · BONGPLAY</div>
          <div style="font-size:16px;font-weight:900;margin-top:3px;">${escapeHtml(tx.title)}</div>
          <div style="font-size:12px;color:var(--ink-500);margin-top:2px;">${formatDateTime(tx.createdAt)}</div>
        </div>

        <div class="receipt-divider"></div>
        ${itemsHtml}
        <div class="receipt-divider"></div>

        <div class="receipt-row">
          <span class="k">원금 변동</span>
          <span class="v num">${tx.principalDelta >= 0 ? '+' : ''}${won(tx.principalDelta)}</span>
        </div>
        <div class="receipt-row">
          <span class="k">보너스 변동</span>
          <span class="v num" style="color:var(--orange-600);">${tx.bonusDelta >= 0 ? '+' : ''}${won(tx.bonusDelta)}</span>
        </div>
        <div class="receipt-row">
          <span class="k">거래 후 총 잔액</span>
          <span class="v num" style="color:var(--forest-800);font-size:15px;">${won(tx.balanceAfter)}</span>
        </div>

        <div class="receipt-divider"></div>
        <div class="receipt-row"><span class="k">처리 상태</span><span class="v">${tx.status === 'pending_deposit' ? '⏳ 입금 확인 대기' : '✅ 정상 처리'}</span></div>
        <div class="receipt-row"><span class="k">담당 / 결제수단</span><span class="v">${escapeHtml(tx.staffName || '-')}</span></div>
        <div class="receipt-row" style="align-items:center;">
          <span class="k">중복방지 키 (DB)</span>
          <span class="idem-code">${escapeHtml(tx.idempotencyKey)}</span>
        </div>
      </div>

      <button type="button" class="btn-primary" id="btn-receipt-ok">확인</button>
    `);

    $('#btn-close-sheet').addEventListener('click', closeSheet);
    $('#btn-receipt-ok').addEventListener('click', closeSheet);
  }

  // 4) Coupon Redemption Confirmation
  function openCouponConfirmSheet(cpn) {
    openSheet(`
      <div class="sheet-header">
        <h3 class="sheet-title">🎁 쿠폰 현장 사용 확인</h3>
        <button type="button" class="sheet-close" id="btn-close-sheet">×</button>
      </div>
      <div class="receipt-paper" style="text-align:center;">
        <span class="coupon-badge">${escapeHtml(cpn.badge)}</span>
        <div style="font-size:16px;font-weight:900;margin:6px 0 4px;">${escapeHtml(cpn.title)}</div>
        <div style="font-size:12.5px;color:var(--ink-500);">${escapeHtml(cpn.subtitle)}</div>
      </div>
      <p style="font-size:12.5px;color:var(--danger);text-align:center;margin:0 0 14px;">
        매표소 직원 확인 후 아래 버튼을 눌러 주세요. 사용 처리 후에는 복구할 수 없습니다.
      </p>
      <button type="button" class="btn-primary" id="btn-confirm-coupon">직원 확인 완료 · 쿠폰 사용하기</button>
    `);
    $('#btn-close-sheet').addEventListener('click', closeSheet);
    $('#btn-confirm-coupon').addEventListener('click', async () => {
      await window.MembershipAPI.useCoupon(cpn.id);
      closeSheet();
      showToast('쿠폰이 정상적으로 사용 처리되었습니다!');
      await refreshState();
    });
  }

  // 5) Login / Edit Profile Sheet
  function openLoginSheet() {
    const m = ui.state.member;
    openSheet(`
      <div class="sheet-header">
        <h3 class="sheet-title">📱 휴대폰 번호로 간편 로그인</h3>
        <button type="button" class="sheet-close" id="btn-close-sheet">×</button>
      </div>
      <div class="field-group">
        <label for="inp-name">보호자 성함</label>
        <input id="inp-name" class="text-input" value="${escapeHtml(m.name)}" placeholder="예: 김민지" />
      </div>
      <div class="field-group">
        <label for="inp-phone">휴대폰 번호</label>
        <div style="display:flex;gap:8px;">
          <input id="inp-phone" class="text-input num" value="${escapeHtml(formatPhone(m.phone))}" placeholder="010-0000-0000" />
          <button type="button" class="btn-outline" style="width:110px;flex-shrink:0;" id="btn-send-sms">인증번호</button>
        </div>
      </div>
      <div class="field-group">
        <label for="inp-sms">문자 인증번호 6자리 (시뮬레이션 자동 입력)</label>
        <input id="inp-sms" class="text-input num" value="482910" maxlength="6" />
      </div>
      <label class="toggle-pill" style="margin:6px 0 16px;">
        <input type="checkbox" id="inp-resident" ${m.isBonghwaResident ? 'checked' : ''} />
        <span>봉화군민 20% 우대 적용 대상입니다 (신분증 확인)</span>
      </label>
      <button type="button" class="btn-primary" id="btn-submit-login">인증 완료 및 시작하기</button>
    `);

    $('#btn-close-sheet').addEventListener('click', closeSheet);
    $('#btn-send-sms').addEventListener('click', () => {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      $('#inp-sms').value = code;
      showToast(`[데모 문자] 인증번호 ${code}가 자동 입력되었습니다.`);
    });
    $('#btn-submit-login').addEventListener('click', async () => {
      try {
        await window.MembershipAPI.loginOrRegister({
          name: $('#inp-name').value,
          phone: $('#inp-phone').value,
          isBonghwaResident: $('#inp-resident').checked
        });
        closeSheet();
        showToast('회원 정보가 저장되었습니다!');
        await refreshState();
      } catch (err) {
        showToast(err.message);
      }
    });
  }

  // 6) Add Child Sheet
  function openAddChildSheet() {
    openSheet(`
      <div class="sheet-header">
        <h3 class="sheet-title">👶 자녀 등록</h3>
        <button type="button" class="sheet-close" id="btn-close-sheet">×</button>
      </div>
      <div class="field-group">
        <label for="inp-child-name">자녀 이름</label>
        <input id="inp-child-name" class="text-input" placeholder="예: 김도윤" />
      </div>
      <div class="field-group">
        <label for="inp-child-year">출생 연도</label>
        <input id="inp-child-year" type="number" class="text-input num" value="2020" min="2012" max="2026" />
      </div>
      <button type="button" class="btn-primary" id="btn-save-child">자녀 등록하기</button>
    `);
    $('#btn-close-sheet').addEventListener('click', closeSheet);
    $('#btn-save-child').addEventListener('click', async () => {
      try {
        await window.MembershipAPI.addChild({
          name: $('#inp-child-name').value,
          birthYear: $('#inp-child-year').value
        });
        closeSheet();
        showToast('자녀가 등록되었습니다!');
        await refreshState();
      } catch (err) {
        showToast(err.message);
      }
    });
  }

  // 7) Add Family Link Sheet
  function openAddFamilySheet() {
    openSheet(`
      <div class="sheet-header">
        <h3 class="sheet-title">👨‍👩‍👧‍👦 가족 공동 사용 추가</h3>
        <button type="button" class="sheet-close" id="btn-close-sheet">×</button>
      </div>
      <div class="field-group">
        <label for="inp-fam-name">가족 성함</label>
        <input id="inp-fam-name" class="text-input" placeholder="예: 박영희" />
      </div>
      <div class="field-group">
        <label for="inp-fam-phone">휴대폰 번호</label>
        <input id="inp-fam-phone" class="text-input num" placeholder="010-1234-5678" />
      </div>
      <div class="field-group">
        <label for="inp-fam-rel">관계</label>
        <select id="inp-fam-rel" class="text-input">
          <option value="배우자">배우자</option>
          <option value="조부모">조부모 (할머니/할아버지)</option>
          <option value="기타 가족">기타 가족</option>
        </select>
      </div>
      <button type="button" class="btn-primary" id="btn-save-fam">공동 사용 등록</button>
    `);
    $('#btn-close-sheet').addEventListener('click', closeSheet);
    $('#btn-save-fam').addEventListener('click', async () => {
      try {
        await window.MembershipAPI.addFamilyLink({
          sharedName: $('#inp-fam-name').value,
          sharedPhone: $('#inp-fam-phone').value,
          relation: $('#inp-fam-rel').value
        });
        closeSheet();
        showToast('공동 사용 가족이 등록되었습니다!');
        await refreshState();
      } catch (err) {
        showToast(err.message);
      }
    });
  }

  // 8) Refund Request Sheet (Principal vs Bonus Transparent Policy)
  function openRefundSheet() {
    const w = ui.state.wallet;
    openSheet(`
      <div class="sheet-header">
        <h3 class="sheet-title">💸 선결제 잔액 환불 신청</h3>
        <button type="button" class="sheet-close" id="btn-close-sheet">×</button>
      </div>

      <div class="receipt-paper">
        <div class="receipt-row">
          <span class="k">환불 가능 원금 잔액</span>
          <span class="v num" style="color:var(--forest-800);font-size:16px;">${won(w.principalBalance)}</span>
        </div>
        <div class="receipt-row">
          <span class="k">소멸 예정 무상 보너스</span>
          <span class="v num" style="color:var(--danger);">${won(w.bonusBalance)}</span>
        </div>
      </div>

      <p style="font-size:12.5px;color:var(--ink-500);margin:0 0 12px;">
        선결제 충전 시 무상으로 지급된 보너스 포인트는 환불 대상에서 제외되며, 잔액 환불 시 자동 소멸됩니다.
      </p>

      <div class="field-group">
        <label for="inp-refund-reason">환불 사유</label>
        <select id="inp-refund-reason" class="text-input">
          <option value="타 지역 이사">타 지역 이사</option>
          <option value="이용 빈도 감소">이용 빈도 감소</option>
          <option value="단순 변심">단순 변심</option>
        </select>
      </div>

      <button type="button" class="btn-danger-soft" id="btn-submit-refund" ${w.principalBalance <= 0 ? 'disabled' : ''}>
        ${w.principalBalance > 0 ? `${won(w.principalBalance)} 환불 접수하기` : '환불 가능한 원금 잔액이 없습니다'}
      </button>
    `);

    $('#btn-close-sheet').addEventListener('click', closeSheet);
    $('#btn-submit-refund').addEventListener('click', async () => {
      try {
        await window.MembershipAPI.requestRefund({ reason: $('#inp-refund-reason').value });
        closeSheet();
        showToast('선결제 원금 환불 신청이 접수되었습니다.');
        await refreshState();
      } catch (err) {
        showToast(err.message);
      }
    });
  }

  // 9) Neon Integration Info Sheet
  function openNeonInfoSheet() {
    openSheet(`
      <div class="sheet-header">
        <h3 class="sheet-title">🔌 Neon PostgreSQL 연동 준비 현황</h3>
        <button type="button" class="sheet-close" id="btn-close-sheet">×</button>
      </div>
      <div class="receipt-paper">
        <div class="receipt-row"><span class="k">현재 어댑터 모드</span><span class="v">Mock (localStorage)</span></div>
        <div class="receipt-row"><span class="k">교체 대상 파일</span><span class="v">js/api-adapter.js</span></div>
        <div class="receipt-row"><span class="k">DDL & API 계약서</span><span class="v">NEON_API_CONTRACT.md</span></div>
        <div class="receipt-row"><span class="k">원금/보너스 분리</span><span class="v">✅ 스키마 반영</span></div>
        <div class="receipt-row"><span class="k">이중차감 방지 멱등키</span><span class="v">✅ idempotencyKey</span></div>
      </div>
      <p style="font-size:12.5px;color:var(--ink-500);margin:0 0 14px;">
        UI 코드(index.html, js/app.js)는 DB 로직과 완전히 분리되어 있습니다. 백엔드 담당 에이전트가 <strong>js/api-adapter.js</strong>만 Neon API 엔드포인트로 연결하면 즉시 실서비스로 전환됩니다.
      </p>
      <button type="button" class="btn-primary" id="btn-neon-ok">확인</button>
    `);
    $('#btn-close-sheet').addEventListener('click', closeSheet);
    $('#btn-neon-ok').addEventListener('click', closeSheet);
  }

  // =========================================================================
  // VIEW 2: STAFF DESK POS SIMULATOR
  // =========================================================================
  function renderStaff() {
    const root = $('#staff-root');
    const st = ui.state;
    if (!st) return;

    const m = st.member;
    const w = st.wallet;
    const tot = totalBal(w);
    const activePasses = st.passes.filter((p) => p.remainingUses > 0);
    const pendingDeposits = st.ledger.filter((t) => t.status === 'pending_deposit');
    const hasActiveOtp = st.activeOtp && Date.now() < st.activeOtp.expiresAt;

    // Calculate cart totals
    let cartTotal = 0;
    const selectedItems = [];
    POS_CATALOG.forEach((item) => {
      const qty = ui.staff.quantities[item.id] || 0;
      const unit = item.discountable && ui.staff.applyResidentDiscount ? Math.round(item.unitPrice * 0.8) : item.unitPrice;
      if (qty > 0) {
        cartTotal += unit * qty;
        selectedItems.push({
          name: item.discountable && ui.staff.applyResidentDiscount ? `${item.name} (봉화군민 20%)` : item.name,
          qty,
          unitPrice: unit
        });
      }
    });

    const fromPrincipal = Math.min(w.principalBalance, cartTotal);
    const fromBonus = Math.max(0, cartTotal - fromPrincipal);
    const canAfford = cartTotal <= tot;
    const hasSelection = cartTotal > 0 || !!ui.staff.usePassId;

    root.innerHTML = `
      <div class="staff-header">
        <div>
          <h2>🧑‍💼 봉플레이 팔각 매표동 · 직원 차감 시뮬레이터</h2>
          <p>고객 앱과 실시간 상태를 공유합니다. 뒤 4자리 조회 → 품목 선택 → 1회용 코드 입력으로 바로 차감해 보세요.</p>
        </div>
        <div class="staff-select-pill">
          <span>담당 직원:</span>
          <select id="staff-name-select" aria-label="담당 직원 선택">
            ${STAFF_MEMBERS.map((n) => `<option value="${n}" ${ui.staff.staffName === n ? 'selected' : ''}>${n}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="staff-grid">
        <!-- 좌측: 회원 조회 · 잔액 · 입금 승인 · 현장 충전 -->
        <div class="staff-col">
          <div class="card" style="margin-bottom:0;">
            <div class="card-head" style="margin-bottom:8px;">
              <h3 class="card-title">🔍 회원 조회 (뒤 4자리 / 이름)</h3>
            </div>
            <div class="search-row">
              <input id="staff-search-input" class="text-input num" value="${escapeHtml(ui.staff.query)}" placeholder="뒤 4자리 예: 4144" />
              <button type="button" class="btn-search" id="btn-staff-search">조회</button>
            </div>
          </div>

          <div class="staff-member-box">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span style="font-size:15px;font-weight:800;">${escapeHtml(m.name)} 님 (${formatPhone(m.phone)})</span>
              ${m.isBonghwaResident ? '<span class="tier-pill" style="padding:3px 8px;">봉화군민 20%</span>' : ''}
            </div>
            <div class="bal num">${won(tot)}</div>
            <div style="font-size:12.5px;color:rgba(255,255,255,0.85);" class="num">
              충전 원금 ${won(w.principalBalance)} · 보너스 ${won(w.bonusBalance)}
            </div>
            <div class="staff-member-meta">
              <span class="staff-meta-chip">🌲 스탬프 ${m.stampCount}/${m.stampGoal}</span>
              <span class="staff-meta-chip">👶 자녀 ${st.children.map((c) => c.name).join('·') || '미등록'}</span>
              <span class="staff-meta-chip">🎫 보유 패스 ${activePasses.reduce((a, p) => a + p.remainingUses, 0)}회</span>
            </div>
          </div>

          ${
            pendingDeposits.length
              ? `<div class="card" style="margin-bottom:0;background:var(--gold-50);border-color:rgba(229,165,36,0.45);">
                  <div class="card-head" style="margin-bottom:8px;">
                    <h3 class="card-title">⏳ 계좌이체 입금 확인 대기 (${pendingDeposits.length}건)</h3>
                  </div>
                  ${pendingDeposits
                    .map(
                      (p) => `
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;">
                      <div style="font-size:12.5px;">
                        <strong>${escapeHtml(p.title)}</strong><br/>
                        <span style="color:var(--ink-500);">${formatDateTime(p.createdAt)}</span>
                      </div>
                      <button type="button" class="coupon-btn" data-approve-tx="${p.id}">입금 승인</button>
                    </div>
                  `
                    )
                    .join('')}
                </div>`
              : ''
          }

          <div class="card" style="margin-bottom:0;">
            <div class="card-head" style="margin-bottom:10px;">
              <h3 class="card-title">⚡ 매표소 현장 즉시 충전</h3>
            </div>
            <div class="quick-topup-grid">
              <button type="button" class="quick-topup-btn num" data-quick-topup="50000" data-quick-bonus="2500">
                50,000원<small>+2,500원</small>
              </button>
              <button type="button" class="quick-topup-btn num" data-quick-topup="100000" data-quick-bonus="10000">
                100,000원<small>+10,000원</small>
              </button>
              <button type="button" class="quick-topup-btn num" data-quick-topup="200000" data-quick-bonus="30000">
                200,000원<small>+30,000원</small>
              </button>
            </div>
          </div>
        </div>

        <!-- 우측: 입장 품목 계산기 · 1회용 코드 · 차감 실행 -->
        <div class="staff-col">
          <div class="card" style="margin-bottom:0;">
            <div class="card-head">
              <h3 class="card-title">🎫 입장 품목 선택 (공식 기준 요금)</h3>
              <label class="toggle-pill" style="font-size:12px;">
                <input type="checkbox" id="staff-resident-toggle" ${ui.staff.applyResidentDiscount ? 'checked' : ''} />
                <span>봉화군민 20%</span>
              </label>
            </div>

            ${POS_CATALOG.map((item) => {
              const unit = item.discountable && ui.staff.applyResidentDiscount ? Math.round(item.unitPrice * 0.8) : item.unitPrice;
              const qty = ui.staff.quantities[item.id] || 0;
              return `
                <div class="pos-item-row">
                  <div>
                    <div style="font-size:13.5px;font-weight:700;">${escapeHtml(item.name)}</div>
                    <div style="font-size:12px;color:var(--ink-500);" class="num">
                      ${
                        unit !== item.unitPrice
                          ? `<span style="text-decoration:line-through;color:var(--ink-400);margin-right:4px;">${won(item.unitPrice)}</span><strong style="color:var(--forest-800);">${won(unit)}</strong>`
                          : won(unit)
                      }
                    </div>
                  </div>
                  <div class="qty-control">
                    <button type="button" class="qty-btn" data-qty-id="${item.id}" data-delta="-1">−</button>
                    <span class="qty-val num">${qty}</span>
                    <button type="button" class="qty-btn" data-qty-id="${item.id}" data-delta="1">+</button>
                  </div>
                </div>
              `;
            }).join('')}

            ${
              activePasses.length
                ? `<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line-soft);">
                    <label for="staff-pass-select" style="display:block;font-size:12px;font-weight:700;color:var(--ink-700);margin-bottom:5px;">
                      보유 다회권 함께 차감 (선택)
                    </label>
                    <select id="staff-pass-select" class="text-input" style="height:40px;font-size:13px;">
                      <option value="">다회권 미사용 (금액 잔액만 차감)</option>
                      ${activePasses
                        .map(
                          (p) =>
                            `<option value="${p.id}" ${ui.staff.usePassId === p.id ? 'selected' : ''}>${escapeHtml(p.passName)} (잔여 ${p.remainingUses}회) — 1회 차감</option>`
                        )
                        .join('')}
                    </select>
                  </div>`
                : ''
            }
          </div>

          <div class="card" style="margin-bottom:0;">
            <div class="card-head" style="margin-bottom:8px;">
              <h3 class="card-title">🔐 고객 1회용 안심코드 확인</h3>
            </div>

            ${
              hasActiveOtp
                ? `<div class="otp-hint-bar">
                    <span>📱 현재 고객 앱 코드: <strong class="num" style="font-size:14px;">${st.activeOtp.code}</strong></span>
                    <button type="button" id="btn-autofill-otp">자동 채우기</button>
                  </div>`
                : `<div class="otp-hint-bar" style="background:var(--forest-50);border-color:var(--line-soft);color:var(--ink-500);">
                    <span>고객 앱에서 코드를 발급하지 않은 상태입니다 (테스트 바로 차감 가능).</span>
                  </div>`
            }

            <input id="staff-otp-input" class="text-input num" maxlength="4"
              placeholder="고객 화면의 4자리 코드 입력" value="${escapeHtml(ui.staff.otpInput)}" style="margin-bottom:12px;letter-spacing:0.25em;font-size:17px;text-align:center;" />

            <div class="summary-box" style="margin-bottom:12px;">
              <div class="summary-line">
                <span>차감 합계 ${ui.staff.usePassId ? '+ 패스 1회' : ''}</span>
                <span class="num gold" style="font-size:16px;">${won(cartTotal)}</span>
              </div>
              <div class="summary-line">
                <span>차감 순서 (원금 우선 → 보너스)</span>
                <span class="num">원금 ${won(fromPrincipal)} / 보너스 ${won(fromBonus)}</span>
              </div>
              <div class="summary-line total">
                <span>차감 후 예상 잔액</span>
                <span class="num ${canAfford ? 'gold' : ''}" style="${canAfford ? '' : 'color:#ff9b9b;'}">
                  ${canAfford ? won(tot - cartTotal) : '잔액 부족'}
                </span>
              </div>
            </div>

            <button type="button" class="btn-primary" id="btn-staff-deduct" ${!hasSelection || !canAfford ? 'disabled' : ''}>
              ✅ 선결제 차감 및 스탬프 +1 적립
            </button>

            ${
              ui.staff.lastResultMsg
                ? `<div style="margin-top:10px;padding:10px 12px;border-radius:12px;background:var(--success-bg);color:var(--success);font-size:12.5px;font-weight:700;display:flex;justify-content:space-between;align-items:center;gap:8px;">
                    <span>${escapeHtml(ui.staff.lastResultMsg)}</span>
                    <button type="button" id="btn-back-customer" style="background:var(--forest-800);color:#fff;padding:5px 10px;border-radius:99px;font-size:11.5px;flex-shrink:0;">고객 앱 확인 →</button>
                  </div>`
                : ''
            }
          </div>
        </div>
      </div>
    `;

    $('#staff-name-select', root).addEventListener('change', (e) => {
      ui.staff.staffName = e.target.value;
    });

    $('#btn-staff-search', root).addEventListener('click', async () => {
      ui.staff.query = $('#staff-search-input', root).value.trim();
      const found = await window.MembershipAPI.staffLookupByLast4(ui.staff.query);
      if (found.length) {
        showToast(`${found[0].member.name} 회원님을 조회했습니다.`);
      } else {
        showToast(`'${ui.staff.query}' 일치 회원이 없습니다. (데모 뒤 4자리: ${m.phoneLast4})`);
      }
    });

    $('#staff-resident-toggle', root).addEventListener('change', (e) => {
      ui.staff.applyResidentDiscount = e.target.checked;
      renderStaff();
    });

    root.querySelectorAll('[data-qty-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.qtyId;
        const delta = Number(btn.dataset.delta);
        ui.staff.quantities[id] = Math.max(0, (ui.staff.quantities[id] || 0) + delta);
        renderStaff();
      });
    });

    const passSel = $('#staff-pass-select', root);
    if (passSel) {
      passSel.addEventListener('change', (e) => {
        ui.staff.usePassId = e.target.value;
        renderStaff();
      });
    }

    const autofillBtn = $('#btn-autofill-otp', root);
    if (autofillBtn) {
      autofillBtn.addEventListener('click', () => {
        ui.staff.otpInput = st.activeOtp.code;
        $('#staff-otp-input', root).value = st.activeOtp.code;
      });
    }

    $('#staff-otp-input', root).addEventListener('input', (e) => {
      ui.staff.otpInput = e.target.value.replace(/\D/g, '').slice(0, 4);
      e.target.value = ui.staff.otpInput;
    });

    root.querySelectorAll('[data-approve-tx]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const res = await window.MembershipAPI.approvePendingTopup(btn.dataset.approveTx, ui.staff.staffName);
          showToast(`✅ 계좌이체 승인 완료! 총 잔액 ${won(res.tx.balanceAfter)}`);
          await refreshState();
        } catch (err) {
          showToast(err.message);
        }
      });
    });

    root.querySelectorAll('[data-quick-topup]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const amt = Number(btn.dataset.quickTopup);
        const bonus = Number(btn.dataset.quickBonus);
        await window.MembershipAPI.requestTopup({
          amount: amt,
          bonusAmount: bonus,
          method: 'desk_card',
          staffName: `${ui.staff.staffName} (현장 충전)`
        });
        showToast(`💳 현장 충전 완료: ${won(amt)} (+보너스 ${won(bonus)})`);
        await refreshState();
      });
    });

    $('#btn-staff-deduct', root).addEventListener('click', async () => {
      try {
        const res = await window.MembershipAPI.staffDeduct({
          otpCode: ui.staff.otpInput,
          items: selectedItems,
          totalAmount: cartTotal,
          usePassId: ui.staff.usePassId || null,
          staffName: ui.staff.staffName
        });
        ui.staff.otpInput = '';
        ui.staff.usePassId = '';
        ui.staff.lastResultMsg = res.stampRewarded
          ? '🎉 차감 완료 + 스탬프 5회 달성! 무료 양말 쿠폰이 자동 지급됐어요!'
          : `✅ ${won(cartTotal)} 차감 및 방문 스탬프 +1 적립 완료!`;
        showToast(ui.staff.lastResultMsg);
        await refreshState();
      } catch (err) {
        showToast(err.message);
      }
    });

    const backBtn = $('#btn-back-customer', root);
    if (backBtn) {
      backBtn.addEventListener('click', () => {
        switchMode('customer');
        switchTab('home');
      });
    }
  }

  // =========================================================================
  // Navigation & Global Event Binding
  // =========================================================================
  function switchMode(mode) {
    ui.mode = mode;
    $('#view-customer').classList.toggle('active', mode === 'customer');
    $('#view-staff').classList.toggle('active', mode === 'staff');
    $('#mode-customer-btn').classList.toggle('active', mode === 'customer');
    $('#mode-staff-btn').classList.toggle('active', mode === 'staff');
    $('#mode-customer-btn').setAttribute('aria-selected', String(mode === 'customer'));
    $('#mode-staff-btn').setAttribute('aria-selected', String(mode === 'staff'));
    renderAll();
  }

  function switchTab(tab) {
    ui.tab = tab;
    document.querySelectorAll('.tab-screen').forEach((el) => el.classList.remove('active'));
    const target = $(`#tab-${tab}`);
    if (target) target.classList.add('active');
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    const body = $('#app-body');
    if (body) body.scrollTop = 0;
    renderAll();
  }

  async function handleResetDemo() {
    ui.staff.lastResultMsg = null;
    ui.staff.otpInput = '';
    ui.staff.usePassId = '';
    await window.MembershipAPI.resetDemo();
    showToast('초기 시뮬레이션 데이터로 복원되었습니다.');
    await refreshState();
  }

  function init() {
    // Mode switch
    document.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => switchMode(btn.dataset.mode));
    });

    // Bottom navigation tabs
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Quick checkin button in header
    $('#btn-quick-checkin').addEventListener('click', openCheckinSheet);

    // Global demo reset
    $('#btn-global-reset').addEventListener('click', handleResetDemo);

    // Backdrop close
    $('#modal-backdrop').addEventListener('click', (e) => {
      if (e.target === $('#modal-backdrop')) closeSheet();
    });

    // ESC key closes sheet
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeSheet();
    });

    refreshState();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
