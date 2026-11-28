// Dual-Mode 3D Metaverse Controller (Briefing Tour Mode <-> Kids Explore Mode)
// Classic universal script — works on Netlify, iPad Safari, Android Chrome, and PC file://!

(function () {
  const { buildBongPlayWorld, ZONES, PAVILION_ZONES, INDOOR_ZONES } = window.BONGPLAY_WORLD;
  const OrbitControls = THREE.OrbitControls;

class BongPlayMetaverseApp {
  constructor() {
    this.mode = 'briefing'; // 'briefing' | 'explore'
    this.area = 'outdoor';  // 'outdoor' | 'indoor'
    this.timeOfDay = 'day'; // 'day' | 'sunset' | 'night'
    this.heroId = 'durangi';
    this.labelsVisible = true;
    this.selectedZoneId = 'overview';

    // Hero physics state
    this.heroPos = new THREE.Vector3(19, 0, 17);
    this.heroVelY = 0;
    this.heroOnGround = true;
    this.walkTarget = null;
    this.joyVec = { x: 0, y: 0 };
    this.keys = {};
    this.doorCooldown = 0;
    this.taibongTalkCooldown = 0;

    // Camera flight interpolation
    this.flight = null;

    this.cacheDom();
    this.initThree();
    this.world = buildBongPlayWorld(this.scene);
    this.bindUI();
    this.bindPointerAndKeys();
    this.renderTourBar();
    this.rebuildPins();
    this.applyModeUI();
    this.updateStarHUD();
    this.openBriefingDrawer('overview', false);

    // Hide loading veil
    const ld = document.getElementById('loading');
    if (ld) ld.style.display = 'none';

    this.clock = new THREE.Clock();
    this.animate();
  }

  cacheDom() {
    this.el = {
      canvasWrap: document.getElementById('stage'),
      pinsWrap: document.getElementById('pins-layer'),
      btnModeBriefing: document.getElementById('btn-mode-briefing'),
      btnModeExplore: document.getElementById('btn-mode-explore'),
      btnAreaOutdoor: document.getElementById('btn-area-outdoor'),
      btnAreaPavilion: document.getElementById('btn-area-pavilion'),
      btnAreaIndoor: document.getElementById('btn-area-indoor'),
      btnTimeDay: document.getElementById('btn-time-day'),
      btnTimeSunset: document.getElementById('btn-time-sunset'),
      btnTimeNight: document.getElementById('btn-time-night'),
      btnLabels: document.getElementById('btn-toggle-labels'),
      btnMute: document.getElementById('btn-mute'),
      // Briefing UI
      tourBar: document.getElementById('tour-bar'),
      briefDrawer: document.getElementById('brief-drawer'),
      briefClose: document.getElementById('btn-brief-close'),
      briefPhoto: document.getElementById('brief-photo'),
      briefBadge: document.getElementById('brief-badge'),
      briefTitle: document.getElementById('brief-title'),
      briefDesc: document.getElementById('brief-desc'),
      briefSpecs: document.getElementById('brief-specs'),
      briefActionPrimary: document.getElementById('btn-brief-primary'),
      briefActionExplore: document.getElementById('btn-brief-explore'),
      // Explore UI
      exploreHud: document.getElementById('explore-hud'),
      starCountText: document.getElementById('star-count-text'),
      heroPickers: document.querySelectorAll('.hero-pick-btn'),
      joyZone: document.getElementById('joy-zone'),
      joyKnob: document.getElementById('joy-knob'),
      jumpBtn: document.getElementById('btn-jump'),
      portalPrompt: document.getElementById('portal-prompt'),
      portalPromptBtn: document.getElementById('btn-portal-go'),
      toast: document.getElementById('toast'),
      fadeVeil: document.getElementById('fade-veil')
    };
  }

  initThree() {
    this.scene = new THREE.Scene();
    const w = window.innerWidth;
    const h = window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.5, 320);
    this.camera.position.set(48, 44, 58);

    if (THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if ('sRGBEncoding' in THREE) this.renderer.outputEncoding = THREE.sRGBEncoding;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.el.canvasWrap.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.maxPolarAngle = Math.PI * 0.465;
    this.controls.minPolarAngle = 0.25;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 105;
    this.controls.target.set(-2, 2, 2);
    this.controls.update();

    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();

    window.addEventListener('resize', () => {
      const nw = window.innerWidth;
      const nh = window.innerHeight;
      this.camera.aspect = nw / nh;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(nw, nh);
    });
  }

  showToast(msg, duration = 2600) {
    clearTimeout(this._toastTimer);
    this.el.toast.textContent = msg;
    this.el.toast.classList.add('show');
    this._toastTimer = setTimeout(() => this.el.toast.classList.remove('show'), duration);
  }

  // ----- Mode, Area, Time Switchers -----
  setMode(nextMode, customSpawn = null) {
    if (this.mode === nextMode && !customSpawn) return;
    this.mode = nextMode;
    window.MV_SFX && window.MV_SFX.click();
    this.applyModeUI();

    if (this.mode === 'explore') {
      this.closeBriefingDrawer();
      this.world.heroGroup.visible = true;
      this.world.syncTeamNpcVisibility && this.world.syncTeamNpcVisibility();
      if (customSpawn) {
        this.heroPos.set(customSpawn[0], 0, customSpawn[1]);
      } else if (this.area === 'indoor') {
        this.heroPos.set(-8, 0, 6);
      } else if (this.area === 'pavilion') {
        this.heroPos.set(0, 0, 6.5);
      } else if (this.heroPos.length() > 42) {
        this.heroPos.set(19, 0, 17);
      }
      this.world.heroGroup.position.copy(this.heroPos);
      this.walkTarget = null;
      this.world.walkRing.visible = false;
      this.flyTo(
        [this.heroPos.x + 12, 15, this.heroPos.z + 16],
        [this.heroPos.x, 2, this.heroPos.z],
        0.65
      );
      this.showToast('🐯 탐험 모드! 바닥을 터치하거나 조이스틱으로 걸어보세요!');
    } else {
      this.world.heroGroup.visible = false;
      this.world.syncTeamNpcVisibility && this.world.syncTeamNpcVisibility();
      this.walkTarget = null;
      this.world.walkRing.visible = false;
      this.el.portalPrompt.classList.remove('show');
      const defZone = this.area === 'outdoor' ? 'overview' : this.area === 'pavilion' ? 'pav_overview' : 'in_overview';
      this.selectZone(defZone, true);
      this.showToast('🏛️ 브리핑 모드! 시설을 클릭해 상세 정보를 확인하세요.');
    }
  }

  setArea(nextArea, viaDoor = false) {
    if (this.area === nextArea) return;
    const prevArea = this.area;
    window.MV_SFX && window.MV_SFX.door();
    this.el.fadeVeil.classList.add('active');

    setTimeout(() => {
      this.area = nextArea;
      this.world.outdoorGroup.visible = nextArea === 'outdoor';
      this.world.pavilionGroup.visible = nextArea === 'pavilion';
      this.world.indoorGroup.visible = nextArea === 'indoor';
      this.walkTarget = null;
      this.world.walkRing.visible = false;
      this.el.portalPrompt.classList.remove('show');
      this.doorCooldown = 2.0;

      this.el.btnAreaOutdoor.classList.toggle('active', nextArea === 'outdoor');
      this.el.btnAreaPavilion.classList.toggle('active', nextArea === 'pavilion');
      this.el.btnAreaIndoor.classList.toggle('active', nextArea === 'indoor');

      if (nextArea === 'indoor') {
        this.heroPos.set(-10, 0, 6.5);
        this.world.heroGroup.position.copy(this.heroPos);
        if (this.mode === 'explore') {
          this.flyTo([-10, 18, 22], [-4, 1.5, 2], 0.5);
          this.showToast('🏠 실내 놀이동에 입장했어요! 오른쪽 트램펄린에서 뛰어보세요!');
        } else {
          this.selectZone('in_overview', true);
        }
      } else if (nextArea === 'pavilion') {
        this.heroPos.set(0, 0, 6.8);
        this.world.heroGroup.position.copy(this.heroPos);
        if (this.mode === 'explore') {
          this.flyTo([0, 14, 19], [0, 1.8, 1], 0.5);
          this.showToast('🎪 팔각 매표·휴게동에 입장했어요! 알파카 포토존과 매표 데스크를 구경해보세요!');
        } else {
          this.selectZone('pav_overview', true);
        }
      } else {
        if (prevArea === 'pavilion') {
          this.heroPos.set(21, 0, 18.5);
        } else {
          this.heroPos.set(-4, 0, 8);
        }
        this.world.heroGroup.position.copy(this.heroPos);
        if (this.mode === 'explore') {
          this.flyTo([this.heroPos.x + 12, 17, this.heroPos.z + 16], [this.heroPos.x, 2, this.heroPos.z], 0.5);
          this.showToast('🌳 야외 어드벤처 파크로 나왔어요!');
        } else {
          this.selectZone('overview', true);
        }
      }

      this.renderTourBar();
      this.rebuildPins();
      this.el.fadeVeil.classList.remove('active');
    }, viaDoor ? 240 : 180);
  }

  setTimeOfDay(tod) {
    this.timeOfDay = tod;
    this.world.setTimeOfDay(tod);
    this.el.btnTimeDay.classList.toggle('active', tod === 'day');
    this.el.btnTimeSunset.classList.toggle('active', tod === 'sunset');
    this.el.btnTimeNight.classList.toggle('active', tod === 'night');
    window.MV_SFX && window.MV_SFX.click();
    const labels = {
      day: '☀️ 맑은 봉화 낮 햇살 모드',
      sunset: '🌅 황금빛 노을 모드 (경관조명 점등)',
      night: '🌌 별빛 밤 모드 (은하수 · 반딧불 · 경관조명)'
    };
    this.showToast(labels[tod], 2000);
  }

  applyModeUI() {
    const isBrief = this.mode === 'briefing';
    this.el.btnModeBriefing.classList.toggle('active', isBrief);
    this.el.btnModeExplore.classList.toggle('active', !isBrief);
    this.el.tourBar.style.display = isBrief ? 'flex' : 'none';
    this.el.exploreHud.style.display = isBrief ? 'none' : 'flex';
    this.el.joyZone.style.display = isBrief ? 'none' : 'block';
    this.el.jumpBtn.style.display = isBrief ? 'none' : 'flex';
  }

  // ----- Camera Flight & Zones -----
  getCurrentZones() {
    if (this.area === 'outdoor') return ZONES;
    if (this.area === 'pavilion') return PAVILION_ZONES;
    return INDOOR_ZONES;
  }

  getActiveRoot() {
    if (this.area === 'outdoor') return this.world.outdoorGroup;
    if (this.area === 'pavilion') return this.world.pavilionGroup;
    return this.world.indoorGroup;
  }

  flyTo(posArr, targetArr, duration = 0.85) {
    this.flight = {
      t: 0,
      duration,
      startPos: this.camera.position.clone(),
      endPos: new THREE.Vector3(...posArr),
      startTarget: this.controls.target.clone(),
      endTarget: new THREE.Vector3(...targetArr)
    };
  }

  selectZone(zoneId, openCard = true) {
    const list = this.getCurrentZones();
    const z = list.find((item) => item.id === zoneId) || list[0];
    this.selectedZoneId = z.id;
    window.MV_SFX && window.MV_SFX.fly();
    this.flyTo(z.camPos, z.camTarget, 0.85);

    this.el.tourBar.querySelectorAll('.tour-chip').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.zone === z.id);
    });

    if (openCard && this.mode === 'briefing') {
      this.openBriefingDrawer(z.id, true);
    }
  }

  renderTourBar() {
    const list = this.getCurrentZones();
    this.el.tourBar.innerHTML = list
      .map(
        (z) =>
          `<button type="button" class="tour-chip ${z.id === this.selectedZoneId ? 'active' : ''}" data-zone="${z.id}">${z.icon} ${z.short}</button>`
      )
      .join('');
    this.el.tourBar.querySelectorAll('.tour-chip').forEach((btn) => {
      btn.addEventListener('click', () => this.selectZone(btn.dataset.zone, true));
    });
  }

  openBriefingDrawer(zoneId, animate = true) {
    const z = this.getCurrentZones().find((item) => item.id === zoneId) || this.getCurrentZones()[0];
    const media = window.METAVERSE_MEDIA || {};
    this.el.briefPhoto.src = media[z.photoKey] || '';
    this.el.briefBadge.textContent = z.badge;
    this.el.briefTitle.textContent = `${z.icon} ${z.title}`;
    this.el.briefDesc.textContent = z.desc;
    this.el.briefSpecs.innerHTML = z.specs
      .map(([k, v]) => `<div class="spec-row"><span class="spec-k">${k}</span><span class="spec-v">${v}</span></div>`)
      .join('');

    if (z.canEnterArea === 'indoor') {
      this.el.briefActionPrimary.style.display = 'inline-flex';
      this.el.briefActionPrimary.textContent = '🚪 놀이동 3D 내부 보기';
      this.el.briefActionPrimary.onclick = () => this.setArea('indoor');
    } else if (z.canEnterArea === 'pavilion') {
      this.el.briefActionPrimary.style.display = 'inline-flex';
      this.el.briefActionPrimary.textContent = '🎪 매표동 3D 내부 보기';
      this.el.briefActionPrimary.onclick = () => this.setArea('pavilion');
    } else if (this.area !== 'outdoor') {
      this.el.briefActionPrimary.style.display = 'inline-flex';
      this.el.briefActionPrimary.textContent = '🌳 야외로 나가기';
      this.el.briefActionPrimary.onclick = () => this.setArea('outdoor');
    } else {
      this.el.briefActionPrimary.style.display = 'none';
    }

    this.el.briefActionExplore.onclick = () => {
      this.setMode('explore', z.walkSpot || null);
    };

    if (animate) this.el.briefDrawer.classList.add('open');
  }

  closeBriefingDrawer() {
    this.el.briefDrawer.classList.remove('open');
  }

  // ----- Floating 3D-to-2D Zone Pins -----
  rebuildPins() {
    this.el.pinsWrap.innerHTML = '';
    this.pinItems = [];
    this.getCurrentZones().forEach((z) => {
      if (!z.pinPos) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pin-3d';
      btn.innerHTML = `<span class="pin-icon">${z.icon}</span><span class="pin-name">${z.short}</span>`;
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (this.mode === 'briefing') {
          this.selectZone(z.id, true);
        } else if (z.walkSpot) {
          this.walkTarget = new THREE.Vector3(z.walkSpot[0], 0, z.walkSpot[1]);
          this.world.walkRing.position.set(z.walkSpot[0], 0.24, z.walkSpot[1]);
          this.world.walkRing.visible = true;
          window.MV_SFX && window.MV_SFX.click();
          this.showToast(`🐯 ${z.short}(으)로 이동합니다!`);
        }
      });
      this.el.pinsWrap.appendChild(btn);
      this.pinItems.push({ el: btn, pos: new THREE.Vector3(...z.pinPos) });
    });
  }

  updatePins() {
    if (!this.labelsVisible) {
      this.el.pinsWrap.style.display = 'none';
      return;
    }
    this.el.pinsWrap.style.display = 'block';
    const w = window.innerWidth;
    const h = window.innerHeight;
    const tmp = new THREE.Vector3();
    this.pinItems.forEach((p) => {
      tmp.copy(p.pos).project(this.camera);
      const visible = tmp.z < 1 && tmp.x > -1.15 && tmp.x < 1.15 && tmp.y > -1.15 && tmp.y < 1.15;
      if (!visible) {
        p.el.style.display = 'none';
      } else {
        p.el.style.display = 'inline-flex';
        const sx = (tmp.x * 0.5 + 0.5) * w;
        const sy = (-tmp.y * 0.5 + 0.5) * h;
        p.el.style.transform = `translate(-50%, -100%) translate(${sx}px, ${sy}px)`;
      }
    });
  }

  // ----- Star Quest HUD -----
  updateStarHUD() {
    const got = this.world.stars.filter((s) => s.collected).length;
    const total = this.world.stars.length;
    this.el.starCountText.textContent = `⭐ 별빛 조각 ${got} / ${total}`;
  }

  // ----- UI & Controls Binding -----
  bindUI() {
    this.el.btnModeBriefing.addEventListener('click', () => this.setMode('briefing'));
    this.el.btnModeExplore.addEventListener('click', () => this.setMode('explore'));
    this.el.btnAreaOutdoor.addEventListener('click', () => this.setArea('outdoor'));
    this.el.btnAreaPavilion.addEventListener('click', () => this.setArea('pavilion'));
    this.el.btnAreaIndoor.addEventListener('click', () => this.setArea('indoor'));
    this.el.btnTimeDay.addEventListener('click', () => this.setTimeOfDay('day'));
    this.el.btnTimeSunset.addEventListener('click', () => this.setTimeOfDay('sunset'));
    this.el.btnTimeNight.addEventListener('click', () => this.setTimeOfDay('night'));
    this.el.briefClose.addEventListener('click', () => this.closeBriefingDrawer());

    this.el.btnLabels.addEventListener('click', () => {
      this.labelsVisible = !this.labelsVisible;
      this.el.btnLabels.classList.toggle('active', this.labelsVisible);
      window.MV_SFX && window.MV_SFX.click();
    });

    this.el.btnMute.addEventListener('click', () => {
      const m = window.MV_SFX.toggleMute();
      this.el.btnMute.textContent = m ? '🔇' : '🔊';
    });

    // Character switcher in Explore Mode (Mascots + 5 BongPlay Uniform Characters!)
    const media = window.METAVERSE_MEDIA || {};
    this.el.heroPickers.forEach((btn) => {
      const hid = btn.dataset.hero;
      const img = btn.querySelector('img');
      if (img) {
        const key = hid === 'durangi' ? 'avatarDurangi' : hid === 'bongrangi' ? 'avatarBongrangi' : 'avatarYurogi';
        img.src = media[key] || '';
      }
      btn.addEventListener('click', () => {
        this.heroId = hid;
        this.world.setHeroCharacter(hid);
        this.el.heroPickers.forEach((b) => b.classList.toggle('active', b === btn));
        window.MV_SFX && window.MV_SFX.click();
        const names = {
          durangi: '🐯 두랑이 출동!',
          bongrangi: '🐯 봉랑이 출동!',
          yurogi: '🦌 유록이 출동!',
          kim_juseong: '👨 김주성(봉플레이 유니폼) 출동!',
          lim_juhyeong: '👨 임주형(봉플레이 유니폼) 출동!',
          hong_seonghyeon: '👨 홍성현(봉플레이 유니폼) 출동!',
          kim_nayeon: '👩 김나연(봉플레이 유니폼) 출동!',
          choi_seonghun: '👦 최성훈(봉플레이 키즈 유니폼) 출동!'
        };
        this.showToast(names[hid] || '출동!', 1800);
      });
    });

    // Jump Button
    this.el.jumpBtn.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      this.triggerJump();
    });

    // Portal prompt button
    this.pendingPortalTarget = 'indoor';
    this.el.portalPromptBtn.addEventListener('click', () => {
      this.setArea(this.pendingPortalTarget || 'outdoor', true);
    });

    // Virtual Joystick (touch-friendly for tablets)
    let joyPointerId = null;
    const maxR = 44;
    const updateJoy = (clientX, clientY) => {
      const rect = this.el.joyZone.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      this.el.joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.joyVec.x = dx / maxR;
      this.joyVec.y = dy / maxR;
      if (dist > 6) {
        this.walkTarget = null;
        this.world.walkRing.visible = false;
      }
    };

    this.el.joyZone.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      joyPointerId = ev.pointerId;
      this.el.joyZone.setPointerCapture(joyPointerId);
      updateJoy(ev.clientX, ev.clientY);
    });
    this.el.joyZone.addEventListener('pointermove', (ev) => {
      if (ev.pointerId !== joyPointerId) return;
      updateJoy(ev.clientX, ev.clientY);
    });
    const resetJoy = (ev) => {
      if (ev.pointerId !== joyPointerId) return;
      joyPointerId = null;
      this.joyVec.x = 0;
      this.joyVec.y = 0;
      this.el.joyKnob.style.transform = 'translate(0px, 0px)';
    };
    this.el.joyZone.addEventListener('pointerup', resetJoy);
    this.el.joyZone.addEventListener('pointercancel', resetJoy);
  }

  bindPointerAndKeys() {
    // Distinguish short tap from camera drag
    let downPos = null;
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', (ev) => {
      this.flight = null; // user takes camera control immediately
      downPos = { x: ev.clientX, y: ev.clientY, time: performance.now() };
    });

    dom.addEventListener('pointerup', (ev) => {
      if (!downPos) return;
      const moved = Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y);
      const elapsed = performance.now() - downPos.time;
      downPos = null;
      if (moved > 10 || elapsed > 380) return; // was a drag

      const rect = dom.getBoundingClientRect();
      this.ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      this.ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.ndc, this.camera);

      if (this.mode === 'briefing') {
        const activeRoot = this.getActiveRoot();
        const hits = this.raycaster.intersectObjects(activeRoot.children, true);
        for (const h of hits) {
          if (h.object.userData && h.object.userData.zoneId) {
            this.selectZone(h.object.userData.zoneId, true);
            break;
          }
        }
      } else {
        // Explore mode: Tap anywhere on ground to Tap-to-Walk!
        const activeRoot = this.getActiveRoot();
        const hits = this.raycaster.intersectObjects(activeRoot.children, true);
        const groundHit = hits.find((h) => h.object.userData && h.object.userData.walkable === this.area);
        if (groundHit) {
          this.walkTarget = groundHit.point.clone();
          this.walkTarget.y = 0;
          this.world.walkRing.position.set(this.walkTarget.x, 0.24, this.walkTarget.z);
          this.world.walkRing.visible = true;
          window.MV_SFX && window.MV_SFX.click();
        }
      }
    });

    window.addEventListener('keydown', (ev) => {
      this.keys[ev.code] = true;
      if (ev.code === 'Space' && this.mode === 'explore') {
        ev.preventDefault();
        this.triggerJump();
      }
    });
    window.addEventListener('keyup', (ev) => {
      this.keys[ev.code] = false;
    });
  }

  triggerJump(superBounce = false) {
    if (!this.heroOnGround && !superBounce) return;
    this.heroVelY = superBounce ? 0.44 : 0.26;
    this.heroOnGround = false;
    window.MV_SFX && window.MV_SFX.jump(superBounce);
    if (superBounce) {
      this.world.spawnBurst(this.heroPos.clone().add(new THREE.Vector3(0, 0.5, 0)), 0xFFD54F, 12);
    }
  }

  updateExplore(dt) {
    if (this.mode !== 'explore') return;

    if (this.doorCooldown > 0) this.doorCooldown -= dt;
    if (this.taibongTalkCooldown > 0) this.taibongTalkCooldown -= dt;

    // Camera-relative movement direction
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 0.001) forward.set(0, 0, -1);
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

    let moveX = this.joyVec.x;
    let moveY = this.joyVec.y;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) moveY -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) moveY += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) moveX -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) moveX += 1;

    const moveDelta = new THREE.Vector3();
    const speed = 13.5 * dt;

    if (Math.hypot(moveX, moveY) > 0.08) {
      this.walkTarget = null;
      this.world.walkRing.visible = false;
      moveDelta.addScaledVector(right, moveX);
      moveDelta.addScaledVector(forward, -moveY);
      if (moveDelta.length() > 1) moveDelta.normalize();
      moveDelta.multiplyScalar(speed);
    } else if (this.walkTarget) {
      const toTarget = this.walkTarget.clone().sub(this.heroPos);
      toTarget.y = 0;
      const d = toTarget.length();
      if (d < 0.65) {
        this.walkTarget = null;
        this.world.walkRing.visible = false;
      } else {
        toTarget.normalize().multiplyScalar(Math.min(d, speed));
        moveDelta.copy(toTarget);
      }
    }

    const prevX = this.heroPos.x;
    const prevZ = this.heroPos.z;
    this.heroPos.x += moveDelta.x;
    this.heroPos.z += moveDelta.z;

    // Soft island / pavilion octagon / indoor room bounds
    if (this.area === 'outdoor') {
      this.heroPos.x = THREE.MathUtils.clamp(this.heroPos.x, -42, 42);
      this.heroPos.z = THREE.MathUtils.clamp(this.heroPos.z, -29, 31);
    } else if (this.area === 'pavilion') {
      const r = Math.hypot(this.heroPos.x, this.heroPos.z);
      if (r > 9.4) {
        this.heroPos.x = (this.heroPos.x / r) * 9.4;
        this.heroPos.z = (this.heroPos.z / r) * 9.4;
      }
    } else {
      this.heroPos.x = THREE.MathUtils.clamp(this.heroPos.x, -16.5, 16.5);
      this.heroPos.z = THREE.MathUtils.clamp(this.heroPos.z, -8.5, 8.8);
    }

    // Jump & gravity + Indoor Trampoline Super-Bounce!
    this.heroVelY -= 0.72 * dt;
    this.heroPos.y += this.heroVelY;

    let floorY = 0;
    let onTrampoline = false;
    if (this.area === 'indoor') {
      const tb = this.world.trampolineBounds;
      if (this.heroPos.x >= tb.minX && this.heroPos.x <= tb.maxX && this.heroPos.z >= tb.minZ && this.heroPos.z <= tb.maxZ) {
        floorY = 0.95;
        onTrampoline = true;
      }
    }

    if (this.heroPos.y <= floorY) {
      this.heroPos.y = floorY;
      this.heroVelY = 0;
      this.heroOnGround = true;
      if (onTrampoline) {
        this.triggerJump(true);
      }
    }

    // Smooth facing rotation & articulated walking/jumping animation!
    const movedDist = Math.hypot(this.heroPos.x - prevX, this.heroPos.z - prevZ);
    if (movedDist > 0.004) {
      const targetYaw = Math.atan2(this.heroPos.x - prevX, this.heroPos.z - prevZ);
      let diff = targetYaw - this.world.heroGroup.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.world.heroGroup.rotation.y += diff * Math.min(1, dt * 14);
    }

    this.world.heroGroup.position.set(this.heroPos.x, this.heroPos.y, this.heroPos.z);
    if (this.world.animateHero) {
      this.world.animateHero(this.clock.elapsedTime, movedDist > 0.005, !this.heroOnGround);
    }

    // Follow hero smoothly with camera & orbit target
    if (!this.flight && movedDist > 0.001) {
      const dx = this.heroPos.x - prevX;
      const dz = this.heroPos.z - prevZ;
      this.camera.position.x += dx;
      this.camera.position.z += dz;
      this.controls.target.x += dx;
      this.controls.target.z += dz;
    }

    // Check collectible Starlight Shards
    this.world.stars.forEach((s) => {
      if (s.collected || s.area !== this.area) return;
      const dist = Math.hypot(this.heroPos.x - s.pos[0], this.heroPos.z - s.pos[2]);
      if (dist < 2.6) {
        s.collected = true;
        s.mesh.visible = false;
        const got = this.world.stars.filter((item) => item.collected).length;
        window.MV_SFX && (got === this.world.stars.length ? window.MV_SFX.fanfare() : window.MV_SFX.star(got));
        this.world.spawnBurst(new THREE.Vector3(...s.pos), 0xFFD54F, 22);
        this.updateStarHUD();
        if (got === this.world.stars.length) {
          this.showToast(`🎉 와아! 봉플레이의 모든 별빛 조각(${got}/${this.world.stars.length})을 찾았어요!`, 4200);
        } else {
          this.showToast(`⭐ ${s.label} 획득! (${got}/${this.world.stars.length})`, 2200);
        }
      }
    });

    // Check playful Taibong NPC proximity
    if (this.area === 'outdoor' && this.taibongTalkCooldown <= 0) {
      const tbPos = this.world.taibongNpc.position;
      if (Math.hypot(this.heroPos.x - tbPos.x, this.heroPos.z - tbPos.z) < 4.5) {
        this.taibongTalkCooldown = 7.0;
        const quotes = [
          '👑 타이봉: "크크! 짚코스터 위에서 내려다보는 봉플레이 정말 멋지지?"',
          '👑 타이봉: "팔각 매표동 안에 들어가 봤어? 귀여운 알파카가 있다구!"',
          '👑 타이봉: "실내 놀이동 트램펄린에서 점프해 봤어? 엄청 높이 뛴다구!"',
          '👑 타이봉: "별빛 조각 10개 다 찾으면 내가 인정해 줄게! 하하하!"'
        ];
        window.MV_SFX && window.MV_SFX.click();
        this.showToast(quotes[Math.floor(Math.random() * quotes.length)], 3200);
      }
    }

    // Check Team NPCs friendly greeting proximity!
    if (this.world.teamNpcs) {
      this.world.teamNpcs.forEach((npc) => {
        if (npc.talkCooldown > 0) npc.talkCooldown -= dt;
        if (!npc.model.root.visible || npc.area !== this.area || npc.talkCooldown > 0) return;
        const dist = Math.hypot(this.heroPos.x - npc.pos[0], this.heroPos.z - npc.pos[2]);
        if (dist < 4.0) {
          npc.talkCooldown = 8.0;
          window.MV_SFX && window.MV_SFX.click();
          this.showToast(npc.quote, 3200);
        }
      });
    }

    // Check Indoor/Pavilion/Outdoor Door Proximity Prompt
    if (this.doorCooldown <= 0) {
      if (this.area === 'outdoor') {
        const dIn = Math.hypot(this.heroPos.x - this.world.outdoorDoorWorldPos.x, this.heroPos.z - this.world.outdoorDoorWorldPos.z);
        const dPav = Math.hypot(this.heroPos.x - this.world.outdoorPavilionDoorPos.x, this.heroPos.z - this.world.outdoorPavilionDoorPos.z);
        if (dPav < 5.0) {
          this.pendingPortalTarget = 'pavilion';
          this.el.portalPromptBtn.textContent = '🎪 팔각 매표동 들어가기!';
          this.el.portalPrompt.classList.add('show');
        } else if (dIn < 5.0) {
          this.pendingPortalTarget = 'indoor';
          this.el.portalPromptBtn.textContent = '🏠 실내 놀이동 들어가기!';
          this.el.portalPrompt.classList.add('show');
        } else {
          this.el.portalPrompt.classList.remove('show');
        }
      } else {
        const exitPos = this.area === 'pavilion' ? this.world.pavilionExitWorldPos : this.world.indoorExitWorldPos;
        const dOut = Math.hypot(this.heroPos.x - exitPos.x, this.heroPos.z - exitPos.z);
        if (dOut < 4.6) {
          this.pendingPortalTarget = 'outdoor';
          this.el.portalPromptBtn.textContent = '🌳 야외 파크로 나가기!';
          this.el.portalPrompt.classList.add('show');
        } else {
          this.el.portalPrompt.classList.remove('show');
        }
      }
    }
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    // Smooth camera flight
    if (this.flight) {
      this.flight.t += dt / this.flight.duration;
      const raw = Math.min(1, this.flight.t);
      const ease = 1 - Math.pow(1 - raw, 3);
      this.camera.position.lerpVectors(this.flight.startPos, this.flight.endPos, ease);
      this.controls.target.lerpVectors(this.flight.startTarget, this.flight.endTarget, ease);
      if (raw >= 1) this.flight = null;
    }

    this.world.updateWorld(elapsed);
    this.updateExplore(dt);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.updatePins();
  }
}

function bootMetaverse() {
  if (window.MetaverseApp) return;
  try {
    window.MetaverseApp = new BongPlayMetaverseApp();
  } catch (err) {
    console.error(err);
    const ld = document.getElementById('loading');
    if (ld) {
      ld.style.display = 'flex';
      ld.textContent = '⚠️ 3D 초기화 오류: ' + (err && err.message ? err.message : String(err));
    }
  }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootMetaverse);
} else {
  bootMetaverse();
}
})();
