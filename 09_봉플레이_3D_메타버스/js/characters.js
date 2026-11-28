// Articulated Chibi 3D Miniature Characters for BongPlay 3D Metaverse
// Sculpted Nintendo/Pixar toy-figurine style: Durangi, Bongrangi, Yurogi, Taibong!

(function () {
  function setSRGB(tex) {
    if ('sRGBEncoding' in THREE) tex.encoding = THREE.sRGBEncoding;
    else if ('SRGBColorSpace' in THREE) tex['colorSpace'] = THREE.SRGBColorSpace;
  }

  // Painted striped fur texture for tiger head/body/tail
  function makeTigerFurTex(baseHex = '#F59E2D', stripeHex = '#3E2723', creamFace = true) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle soft fur highlight top
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(255,255,255,0.14)');
    g.addColorStop(1, 'rgba(120,50,0,0.12)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);

    // Classic tiger stripes wrapping around UV sphere (front face is around u=0.25 or 0.5)
    ctx.fillStyle = stripeHex;
    // Forehead stripes (centered around x=128 in equirectangular front)
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.ellipse(128 + i * 14, 58 + Math.abs(i) * 5, 4.5, 16, i * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
    // Side cheek & back stripes
    [28, 52, 74, 182, 204, 228].forEach((sx, idx) => {
      ctx.beginPath();
      ctx.ellipse(sx, 118 + (idx % 2) * 20, 14, 5, (idx < 3 ? 0.25 : -0.25), 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(sx, 148 + (idx % 2) * 14, 12, 4.5, (idx < 3 ? 0.15 : -0.15), 0, Math.PI * 2);
      ctx.fill();
    });

    if (creamFace) {
      // Soft cream lower cheeks & chin on front (+Z maps to x=128 when rotated)
      const cg = ctx.createRadialGradient(128, 152, 12, 128, 152, 54);
      cg.addColorStop(0, '#FFF8E7');
      cg.addColorStop(0.75, '#FFF3D6');
      cg.addColorStop(1, 'rgba(255,243,214,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(128, 152, 54, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    setSRGB(tex);
    return tex;
  }

  function makeDeerFurTex() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#D9944A';
    ctx.fillRect(0, 0, 256, 256);

    // Cream muzzle/belly patch
    const cg = ctx.createRadialGradient(128, 158, 10, 128, 158, 52);
    cg.addColorStop(0, '#FFF6E5');
    cg.addColorStop(0.8, '#FFEBD0');
    cg.addColorStop(1, 'rgba(255,235,208,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(128, 158, 52, 0, Math.PI * 2);
    ctx.fill();

    // Glowing starry constellation freckles on forehead & flanks!
    ctx.fillStyle = '#FFF9C4';
    [[128, 72, 3.5], [116, 82, 2.5], [140, 82, 2.5], [128, 90, 2], [58, 120, 3], [70, 134, 2.5], [190, 124, 3], [202, 138, 2.5]].forEach(([x, y, r]) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    });

    const tex = new THREE.CanvasTexture(c);
    setSRGB(tex);
    return tex;
  }

  function makeTailStripeTex(baseHex = '#F59E2D') {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 64, 128);
    ctx.fillStyle = '#3E2723';
    for (let y = 14; y < 120; y += 22) {
      ctx.fillRect(0, y, 64, 9);
    }
    const tex = new THREE.CanvasTexture(c);
    setSRGB(tex);
    return tex;
  }

  function makeNameTagSprite(name, bgHex = '#0F172A', borderHex = '#FFD54F') {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 72;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bgHex;
    ctx.beginPath();
    ctx.roundRect(14, 10, 228, 52, 26);
    ctx.fill();
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.font = 'bold 30px "Jua", "Noto Sans KR", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, 128, 37);
    const tex = new THREE.CanvasTexture(c);
    setSRGB(tex);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.scale.set(2.3, 0.65, 1);
    return sp;
  }

  // Reusable cute 3D facial features mounted on front (+Z) of head
  function addCuteFace(headGroup, opts = {}) {
    const {
      eyeY = 0.04,
      eyeSep = 0.28,
      eyeScale = 1,
      noseColor = 0xF06292,
      lashes = false,
      fierceBrows = false,
      blush = true,
      muzzleZ = 0.62,
      eyeColor = 0x3E1F13
    } = opts;

    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.15 });
    const irisMat = new THREE.MeshStandardMaterial({ color: eyeColor, roughness: 0.1, metalness: 0.1 });
    const shineMat = new THREE.MeshBasicMaterial({ color: 0xFFFFFF });
    const browMat = new THREE.MeshStandardMaterial({ color: 0x3E2723, roughness: 0.8 });

    [-1, 1].forEach((side) => {
      const eyeG = new THREE.Group();
      eyeG.position.set(side * eyeSep, eyeY, 0.54);
      eyeG.scale.setScalar(eyeScale);

      // Sclera white
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 12), whiteMat);
      sclera.scale.set(1, 1.08, 0.65);
      eyeG.add(sclera);

      // Glossy dark iris
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 12), irisMat);
      iris.position.set(-side * 0.015, -0.01, 0.06);
      iris.scale.set(1, 1.08, 0.65);
      eyeG.add(iris);

      // Sparkling Pixar catchlights!
      const gl1 = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), shineMat);
      gl1.position.set(0.035, 0.045, 0.125);
      eyeG.add(gl1);
      const gl2 = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), shineMat);
      gl2.position.set(-0.035, -0.035, 0.125);
      eyeG.add(gl2);

      // Cute eyelashes for Bongrangi
      if (lashes) {
        const lash = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.026, 0.03), browMat);
        lash.position.set(side * 0.14, 0.08, 0.04);
        lash.rotation.z = side * 0.45;
        eyeG.add(lash);
      }

      headGroup.add(eyeG);

      // Eyebrows
      const brow = new THREE.Mesh(
        new THREE.CapsuleGeometry(fierceBrows ? 0.042 : 0.028, fierceBrows ? 0.22 : 0.14, 4, 8),
        browMat
      );
      brow.position.set(side * eyeSep, eyeY + (fierceBrows ? 0.22 : 0.24), 0.56);
      brow.rotation.z = Math.PI / 2 + (fierceBrows ? side * 0.34 : -side * 0.16);
      headGroup.add(brow);

      // Rosy blush cheeks
      if (blush) {
        const blushMesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 10, 8),
          new THREE.MeshBasicMaterial({ color: 0xFF8A80, transparent: true, opacity: 0.48 })
        );
        blushMesh.scale.set(1.25, 0.65, 0.35);
        blushMesh.position.set(side * 0.42, eyeY - 0.16, 0.48);
        headGroup.add(blushMesh);
      }
    });

    // Cute 3D Snout / Muzzle
    const muzzleMat = new THREE.MeshStandardMaterial({ color: 0xFFF8E7, roughness: 0.85 });
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), muzzleMat);
    muzzle.scale.set(1.28, 0.85, 0.82);
    muzzle.position.set(0, eyeY - 0.18, muzzleZ);
    headGroup.add(muzzle);

    // Nose
    const nose = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 12, 10),
      new THREE.MeshStandardMaterial({ color: noseColor, roughness: 0.35 })
    );
    nose.scale.set(1.25, 0.85, 0.85);
    nose.position.set(0, eyeY - 0.09, muzzleZ + 0.17);
    headGroup.add(nose);

    // Happy smile (or playful smirk for Taibong!)
    const mouthCurve = new THREE.TorusGeometry(0.11, 0.022, 6, 16, Math.PI * 0.78);
    const mouth = new THREE.Mesh(mouthCurve, new THREE.MeshBasicMaterial({ color: 0x4E1F1F }));
    mouth.position.set(0, eyeY - 0.22, muzzleZ + 0.14);
    mouth.rotation.z = Math.PI * 1.11;
    headGroup.add(mouth);
  }

  function addTigerEars(headGroup, furColor = 0xF59E2D) {
    const earMat = new THREE.MeshStandardMaterial({ color: furColor, roughness: 0.8 });
    const innerMat = new THREE.MeshStandardMaterial({ color: 0xFFCCBC, roughness: 0.85 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x3E2723, roughness: 0.85 });
    [-1, 1].forEach((side) => {
      const ear = new THREE.Group();
      ear.position.set(side * 0.52, 0.56, 0.02);
      ear.rotation.z = -side * 0.35;
      const outer = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), earMat);
      outer.scale.set(1, 1, 0.55);
      outer.castShadow = true;
      ear.add(outer);
      const backRim = new THREE.Mesh(new THREE.SphereGeometry(0.245, 10, 8), rimMat);
      backRim.scale.set(0.96, 0.96, 0.4);
      backRim.position.z = -0.05;
      ear.add(backRim);
      const inner = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), innerMat);
      inner.scale.set(1, 1, 0.45);
      inner.position.z = 0.08;
      ear.add(inner);
      headGroup.add(ear);
    });
  }

  function createCurvedTail(baseHex, isDeer = false) {
    const tailG = new THREE.Group();
    if (isDeer) {
      const tuft = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0xFFF8E7, roughness: 0.9 })
      );
      tuft.scale.set(0.85, 1.15, 0.85);
      tuft.position.set(0, 0.14, -0.16);
      tailG.add(tuft);
      return tailG;
    }
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.1, -0.45),
      new THREE.Vector3(0, 0.18, -0.82),
      new THREE.Vector3(0, 0.58, -0.92)
    ]);
    const tailTex = makeTailStripeTex(baseHex);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 16, 0.11, 8, false),
      new THREE.MeshStandardMaterial({ map: tailTex, roughness: 0.78 })
    );
    tube.castShadow = true;
    tailG.add(tube);
    const tip = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x3E2723, roughness: 0.8 })
    );
    tip.position.set(0, 0.58, -0.92);
    tailG.add(tip);
    return tailG;
  }

  // =========================================================================
  // MAIN CHARACTER FACTORY: 'durangi' | 'bongrangi' | 'yurogi' | 'taibong'
  // =========================================================================
  // Exact Yellow Windbreaker Jacket Texture (Front: Zipper + Left-Chest BONG PLAY + White Side Piping | Back: SANTA FORÊT RESORT | BONG PLAY)
  let _cachedJacketTex = null;
  function makeBongPlayJacketTex() {
    if (_cachedJacketTex) return _cachedJacketTex;
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 512;
    const ctx = c.getContext('2d');

    // Signature golden-yellow windbreaker color sampled from uploaded jacket
    ctx.fillStyle = '#FAD32C';
    ctx.fillRect(0, 0, 1024, 512);

    // Subtle fabric shading
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, 'rgba(255,255,255,0.12)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(180,120,0,0.12)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);

    // Note: CylinderGeometry UV mapping:
    // u = 0.0 / 1.0 -> +Z (Front) if cylinder rotated by Math.PI? Actually in Three.js CylinderGeometry:
    // theta=0 is +Z (u=0) -> +X (u=0.25) -> -Z (u=0.5, BACK!) -> -X (u=0.75) -> +Z (u=1.0).
    // Let's rotate torso cylinder by Math.PI so u=0.5 is FRONT (+Z) and u=0.0/1.0 is BACK (-Z)?
    // NO! Even simpler: keep torso rotation.y = 0, then:
    //   u = 0.0 / 1.0 is FRONT (+Z) -> wait: splitting front across seam u=0/1 is awkward!
    //   If we set torso.rotation.y = Math.PI, then:
    //     u = 0.5 (x = 512) is FRONT (+Z)!
    //     u = 0.25 (x = 256) is LEFT flank (-X, wearer's right)!
    //     u = 0.75 (x = 768) is RIGHT flank (+X, wearer's left)!
    //     u = 0.0 & 1.0 (x = 0 & 1024) -> WAIT, then BACK would split across 0/1!
    //   BEST SOLUTION: Put FRONT at x = 256 (u=0.25) and BACK at x = 768 (u=0.75), and set torso.rotation.y = -Math.PI / 2!
    //   Let's verify: When rotation.y = -Math.PI/2, local +X (u=0.25) rotates to world +Z (FRONT!), and local -X (u=0.75) rotates to world -Z (BACK!), while sides sit cleanly at x=0/1024 and x=512! ZERO seam across either front or back logos!!

    // White vertical side-seam piping lines (x=20, x=512, x=1004)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.fillRect(6, 95, 10, 410);
    ctx.fillRect(507, 95, 10, 410);
    ctx.fillRect(1008, 95, 10, 410);

    // Subtle horizontal chest/back vent seam line
    ctx.strokeStyle = 'rgba(180, 130, 10, 0.38)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 225); ctx.lineTo(1024, 225);
    ctx.stroke();

    // ----- FRONT (centered at x = 256) -----
    // Metallic center zipper
    ctx.fillStyle = '#C99E18';
    ctx.fillRect(252, 0, 8, 512);
    ctx.fillStyle = '#E0E0E0';
    ctx.fillRect(253, 8, 6, 30); // zipper pull at collar

    // Front subtle vertical pocket welts
    ctx.strokeStyle = 'rgba(175, 125, 10, 0.45)';
    ctx.lineWidth = 5;
    ctx.strokeRect(138, 300, 18, 130);
    ctx.strokeRect(356, 300, 18, 130);

    // Helper: Draw crisp BONG PLAY framed logo
    function drawBongPlayLogo(cx, cy, scale = 1) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      // Outer grey-black bracket frame
      ctx.strokeStyle = '#37474F';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(-48, 22);
      ctx.lineTo(-48, -28);
      ctx.lineTo(44, -34);
      ctx.lineTo(44, -4);
      ctx.stroke();
      ctx.fillStyle = '#111111';
      ctx.font = '900 28px "Arial Black", "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BONG', -2, -12);
      ctx.font = '900 31px "Arial Black", "Noto Sans KR", sans-serif';
      ctx.fillText('PLAY', 4, 18);
      // Underline accent
      ctx.fillStyle = '#37474F';
      ctx.fillRect(4, 32, 34, 5);
      ctx.restore();
    }

    // Front Left Chest BONG PLAY logo (viewer's right = wearer's left = x ~ 332!)
    drawBongPlayLogo(338, 135, 0.92);

    // ----- BACK (centered at x = 768): "SANTA FORÊT RESORT | BONG PLAY" -----
    ctx.save();
    // Horizontal back yoke flap seam
    ctx.strokeStyle = 'rgba(170, 120, 8, 0.45)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(575, 228); ctx.lineTo(960, 228);
    ctx.stroke();

    // SANTA FORÊT RESORT text (left half of back)
    ctx.fillStyle = '#151515';
    ctx.font = 'bold 28px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SANTA   FORÊT', 686, 136);
    // Tiny tree emblem between SANTA & FORÊT
    ctx.beginPath();
    ctx.moveTo(682, 114);
    ctx.lineTo(673, 146);
    ctx.lineTo(691, 146);
    ctx.closePath();
    ctx.fill();
    ctx.font = 'bold 13px Georgia, serif';
    ctx.fillText('R E S O R T', 686, 164);

    // Vertical divider bar
    ctx.fillStyle = '#444444';
    ctx.fillRect(796, 110, 3, 56);

    // BONG PLAY logo (right half of back)
    drawBongPlayLogo(868, 138, 1.05);
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    setSRGB(tex);
    _cachedJacketTex = tex;
    return tex;
  }

  // Human Character Presets wearing the exact Yellow BONG PLAY Windbreaker!
  const HUMAN_PROFILES = {
    kim_juseong: {
      name: '김주성',
      tag: '👨 김주성',
      gender: 'male',
      isKid: false,
      hairStyle: 'short_spiky',
      hairColor: 0x262322,
      skinColor: 0xF7C9A2,
      pantsColor: 0x1E293B,
      shoeColor: 0xECEFF1,
      ringColor: 0x4FC3F7,
      glasses: false
    },
    lim_juhyeong: {
      name: '임주형',
      tag: '👨 임주형',
      gender: 'male',
      isKid: false,
      hairStyle: 'side_part',
      hairColor: 0x332721,
      skinColor: 0xFBD2AE,
      pantsColor: 0x334155,
      shoeColor: 0x37474F,
      ringColor: 0x69F0AE,
      glasses: true
    },
    hong_seonghyeon: {
      name: '홍성현',
      tag: '👨 홍성현',
      gender: 'male',
      isKid: false,
      hairStyle: 'swept_leader',
      hairColor: 0x1F1E1E,
      skinColor: 0xF5C79E,
      pantsColor: 0x1B263B,
      shoeColor: 0xFFFFFF,
      ringColor: 0xFFD54F,
      glasses: false
    },
    kim_nayeon: {
      name: '김나연',
      tag: '👩 김나연',
      gender: 'female',
      isKid: false,
      hairStyle: 'long_wave',
      hairColor: 0x4A2E20,
      skinColor: 0xFFE0C8,
      pantsColor: 0x263248,
      shoeColor: 0xFFFFFF,
      ringColor: 0xFF80AB,
      glasses: false
    },
    choi_seonghun: {
      name: '최성훈',
      tag: '👦 최성훈',
      gender: 'boy',
      isKid: true,
      hairStyle: 'kid_bowl',
      hairColor: 0x2B211C,
      skinColor: 0xFFE0C2,
      pantsColor: 0x2C5282,
      shoeColor: 0xEF5350,
      ringColor: 0xFFAB40,
      glasses: false
    }
  };

  function createHumanCharacter3D(profileKey, options = {}) {
    const p = HUMAN_PROFILES[profileKey] || HUMAN_PROFILES.hong_seonghyeon;
    const root = new THREE.Group();
    const rig = new THREE.Group();
    root.add(rig);

    const scaleMult = p.isKid ? 0.78 : 1.0;
    rig.scale.setScalar(scaleMult);

    // Ground shadow & aura ring
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.8 * scaleMult, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22 })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.04;
    root.add(shadowDisc);

    if (options.showAura !== false) {
      const aura = new THREE.Mesh(
        new THREE.RingGeometry(0.76 * scaleMult, 0.96 * scaleMult, 24),
        new THREE.MeshBasicMaterial({ color: p.ringColor, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
      );
      aura.rotation.x = -Math.PI / 2;
      aura.position.y = 0.06;
      root.add(aura);
    }

    const jacketTex = makeBongPlayJacketTex();
    const jacketBodyMat = new THREE.MeshStandardMaterial({ map: jacketTex, roughness: 0.52 });
    const jacketYellowMat = new THREE.MeshStandardMaterial({ color: 0xFAD32C, roughness: 0.52 });
    const skinMat = new THREE.MeshStandardMaterial({ color: p.skinColor, roughness: 0.72 });
    const hairMat = new THREE.MeshStandardMaterial({ color: p.hairColor, roughness: 0.76 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: p.pantsColor, roughness: 0.78 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: p.shoeColor, roughness: 0.55 });
    const soleMat = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.6 });

    const parts = {
      head: new THREE.Group(),
      armL: new THREE.Group(),
      armR: new THREE.Group(),
      legL: new THREE.Group(),
      legR: new THREE.Group(),
      tail: null,
      cape: null,
      orb: null
    };

    // ----- TORSO: Exact Yellow BONG PLAY Windbreaker Jacket (with Front & Back logos!) -----
    const topR = p.gender === 'female' ? 0.41 : 0.47;
    const botR = p.gender === 'female' ? 0.48 : 0.52;
    const torsoH = 0.98;
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(topR, botR, torsoH, 22), jacketBodyMat);
    torso.position.y = 1.24;
    torso.rotation.y = -Math.PI / 2; // u=0.25 -> +Z Front (Zipper + Left Chest Logo), u=0.75 -> -Z Back (SANTA FORÊT | BONG PLAY)!
    torso.castShadow = true;
    rig.add(torso);

    // High Stand-up Windbreaker Collar (from front/back jacket photos!)
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.24, 16), jacketYellowMat);
    collar.position.y = 1.78;
    collar.castShadow = true;
    rig.add(collar);

    // Neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.24, 12), skinMat);
    neck.position.y = 1.88;
    rig.add(neck);

    // Pelvis / Shorts or Pants or Skirt
    if (p.gender === 'female') {
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.56, 0.48, 16), pantsMat);
      skirt.position.y = 0.58;
      skirt.castShadow = true;
      rig.add(skirt);
    } else {
      const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.45, 0.34, 14), pantsMat);
      pelvis.position.y = 0.66;
      rig.add(pelvis);
    }

    // Legs & Sneakers
    [-1, 1].forEach((side) => {
      const leg = side < 0 ? parts.legL : parts.legR;
      leg.position.set(side * 0.22, 0.68, 0);
      if (p.isKid) {
        // Boy shorts + legs + red sneakers
        const shortCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.17, 0.28, 10), pantsMat);
        shortCuff.position.y = -0.14;
        leg.add(shortCuff);
        const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.3, 10), skinMat);
        shin.position.y = -0.38;
        leg.add(shin);
      } else {
        const legMat = p.gender === 'female' ? skinMat : pantsMat;
        const pantLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.56, 10), legMat);
        pantLeg.position.y = -0.28;
        pantLeg.castShadow = true;
        leg.add(pantLeg);
      }
      // Cute stylized sneaker
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.20, 0.44), shoeMat);
      shoe.position.set(0, -0.58, 0.08);
      shoe.castShadow = true;
      leg.add(shoe);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.06, 0.46), soleMat);
      sole.position.set(0, -0.66, 0.08);
      leg.add(sole);
      rig.add(leg);
    });

    // Arms (Yellow Windbreaker Sleeves + Hands)
    [-1, 1].forEach((side) => {
      const arm = side < 0 ? parts.armL : parts.armR;
      arm.position.set(side * (topR + 0.1), 1.62, 0);
      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.46, 6, 10), jacketYellowMat);
      sleeve.position.set(side * 0.05, -0.28, 0);
      sleeve.rotation.z = side * 0.16;
      sleeve.castShadow = true;
      arm.add(sleeve);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), skinMat);
      hand.position.set(side * 0.1, -0.58, 0.02);
      arm.add(hand);
      rig.add(arm);
    });

    // ----- HEAD + DISTINCTIVE HAIR + EXPRESSIVE CHIBI HUMAN FACE -----
    parts.head.position.set(0, 2.38, 0);
    const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.58, 22, 18), skinMat);
    headSphere.scale.set(1.02, 0.96, 0.96);
    headSphere.castShadow = true;
    parts.head.add(headSphere);

    // Cute human ears
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), skinMat);
      ear.scale.set(0.55, 1, 0.75);
      ear.position.set(side * 0.56, -0.02, 0);
      parts.head.add(ear);
    });

    // Glossy Chibi Eyes + Catchlights + Rosy Cheeks + Smile
    const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.15 });
    const eyeDark = new THREE.MeshStandardMaterial({ color: 0x231815, roughness: 0.1 });
    const shineMat = new THREE.MeshBasicMaterial({ color: 0xFFFFFF });
    const browMat = new THREE.MeshStandardMaterial({ color: p.hairColor, roughness: 0.8 });

    [-1, 1].forEach((side) => {
      const eg = new THREE.Group();
      eg.position.set(side * 0.22, 0.02, 0.49);
      const sc = p.isKid || p.gender === 'female' ? 1.08 : 0.92;
      eg.scale.setScalar(sc);

      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), eyeWhite);
      sclera.scale.set(1, 1.08, 0.55);
      eg.add(sclera);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.092, 12, 10), eyeDark);
      iris.position.set(0, -0.005, 0.045);
      iris.scale.set(1, 1.08, 0.55);
      eg.add(iris);
      const gl = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), shineMat);
      gl.position.set(0.028, 0.035, 0.095);
      eg.add(gl);

      if (p.gender === 'female') {
        const lash = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.022, 0.025), eyeDark);
        lash.position.set(side * 0.11, 0.06, 0.03);
        lash.rotation.z = side * 0.42;
        eg.add(lash);
      }
      parts.head.add(eg);

      // Eyebrow
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.038, 0.03), browMat);
      brow.position.set(side * 0.22, 0.19, 0.51);
      brow.rotation.z = -side * 0.08;
      parts.head.add(brow);

      // Soft warm blush
      const bl = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xFF8A80, transparent: true, opacity: p.gender === 'female' || p.isKid ? 0.45 : 0.24 })
      );
      bl.scale.set(1.2, 0.6, 0.3);
      bl.position.set(side * 0.34, -0.11, 0.44);
      parts.head.add(bl);
    });

    // Cute small nose + cheerful smile
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skinMat);
    nose.position.set(0, -0.05, 0.57);
    parts.head.add(nose);

    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.095, 0.02, 6, 14, Math.PI * 0.78),
      new THREE.MeshBasicMaterial({ color: 0xA94442 })
    );
    smile.position.set(0, -0.16, 0.53);
    smile.rotation.z = Math.PI * 1.11;
    parts.head.add(smile);

    // Optional stylish glasses (임주형)
    if (p.glasses) {
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x1E293B, metalness: 0.6, roughness: 0.3 });
      [-1, 1].forEach((side) => {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.022, 8, 20), frameMat);
        rim.position.set(side * 0.22, 0.02, 0.58);
        parts.head.add(rim);
      });
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.025), frameMat);
      bridge.position.set(0, 0.04, 0.58);
      parts.head.add(bridge);
    }

    // Distinct Hairstyles!
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
      hairMat
    );
    hairCap.position.y = 0.11;
    hairCap.rotation.x = -0.32;
    hairCap.castShadow = true;
    parts.head.add(hairCap);

    if (p.hairStyle === 'long_wave') {
      // Female (김나연): Clean back-flowing long hair behind neck + side locks + side-swept bangs + golden hairpin!
      const backHair = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.64, 1.08, 16), hairMat);
      backHair.scale.set(1.06, 1.0, 0.42);
      backHair.position.set(0, -0.36, -0.38);
      backHair.castShadow = true;
      parts.head.add(backHair);
      [-1, 1].forEach((side) => {
        const sideLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.52, 6, 10), hairMat);
        sideLock.position.set(side * 0.55, -0.22, -0.02);
        sideLock.rotation.z = side * 0.08;
        parts.head.add(sideLock);
      });
      // Soft side-swept bangs cleanly above brows
      const bangs = new THREE.Mesh(new THREE.SphereGeometry(0.30, 12, 10), hairMat);
      bangs.scale.set(1.62, 0.42, 0.62);
      bangs.position.set(-0.08, 0.40, 0.38);
      bangs.rotation.z = 0.16;
      parts.head.add(bangs);
      // Cute golden hair clip!
      const clip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.06), new THREE.MeshStandardMaterial({ color: 0xFFD54F, emissive: 0xFFB300, emissiveIntensity: 0.35 }));
      clip.position.set(0.36, 0.38, 0.42);
      clip.rotation.z = -0.28;
      parts.head.add(clip);
    } else if (p.hairStyle === 'swept_leader') {
      // 홍성현: Neat swept-up charismatic leader hair
      const quiff = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), hairMat);
      quiff.scale.set(1.45, 0.65, 0.85);
      quiff.position.set(0.06, 0.50, 0.25);
      quiff.rotation.z = -0.16;
      parts.head.add(quiff);
    } else if (p.hairStyle === 'side_part') {
      // 임주형: Clean parted dandy hair
      const bangsL = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), hairMat);
      bangsL.scale.set(1.38, 0.42, 0.68);
      bangsL.position.set(-0.18, 0.42, 0.36);
      bangsL.rotation.z = 0.24;
      parts.head.add(bangsL);
      const bangsR = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), hairMat);
      bangsR.scale.set(1.18, 0.40, 0.62);
      bangsR.position.set(0.26, 0.43, 0.34);
      bangsR.rotation.z = -0.24;
      parts.head.add(bangsR);
    } else if (p.hairStyle === 'kid_bowl') {
      // 최성훈 (Boy): Adorable rounded bangs cleanly above eyebrows + playful cowlick tuft on top!
      const bangs = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.18, 18, 1, false, -Math.PI * 0.40, Math.PI * 0.80), hairMat);
      bangs.position.set(0, 0.38, 0.04);
      parts.head.add(bangs);
      const ahoge = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 8), hairMat);
      ahoge.position.set(0.06, 0.74, 0.02);
      ahoge.rotation.z = -0.35;
      parts.head.add(ahoge);
    } else {
      // 김주성: Sporty textured short hair
      [-0.22, 0, 0.22].forEach((bx, idx) => {
        const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.28, 7), hairMat);
        tuft.position.set(bx, 0.48 + (idx === 1 ? 0.08 : 0), 0.34);
        tuft.rotation.x = 0.48;
        tuft.rotation.z = -bx * 0.8;
        parts.head.add(tuft);
      });
    }

    rig.add(parts.head);

    // Floating Name Tag above head
    if (options.label || p.tag) {
      const hexStr = '#' + p.ringColor.toString(16).padStart(6, '0');
      const tag = makeNameTagSprite(options.label || p.tag, '#0F172A', hexStr);
      tag.position.set(0, (p.isKid ? 3.1 : 3.65), 0);
      root.add(tag);
    }

    function animate(t, isMoving = false, isJumping = false) {
      if (isJumping) {
        parts.armL.rotation.x = -2.2;
        parts.armR.rotation.x = -2.2;
        parts.legL.rotation.x = 0.42;
        parts.legR.rotation.x = -0.35;
        parts.head.rotation.x = -0.1;
        rig.position.y = 0;
      } else if (isMoving) {
        const stride = Math.sin(t * 14);
        parts.legL.rotation.x = stride * 0.68;
        parts.legR.rotation.x = -stride * 0.68;
        parts.armL.rotation.x = -stride * 0.6;
        parts.armR.rotation.x = stride * 0.6;
        parts.head.rotation.z = stride * 0.04;
        parts.head.rotation.x = 0;
        rig.position.y = Math.abs(Math.cos(t * 14)) * 0.14;
      } else {
        const breath = Math.sin(t * 2.8);
        parts.legL.rotation.x *= 0.82;
        parts.legR.rotation.x *= 0.82;
        parts.armL.rotation.x = breath * 0.06;
        parts.armR.rotation.x = -breath * 0.06;
        parts.head.rotation.y = Math.sin(t * 1.3 + p.name.length) * 0.14;
        parts.head.rotation.z = Math.sin(t * 1.9) * 0.03;
        parts.head.rotation.x = 0;
        rig.position.y = Math.abs(breath) * 0.04;
      }
    }

    return { root, rig, parts, animate, profile: p };
  }

  function createCharacter3D(type = 'durangi', options = {}) {
    if (HUMAN_PROFILES[type]) {
      return createHumanCharacter3D(type, options);
    }
    const root = new THREE.Group();
    const rig = new THREE.Group(); // animated bounce/lean wrapper
    root.add(rig);

    // Soft grounded shadow / glow ring underneath feet
    const ringColors = { durangi: 0xFFD54F, bongrangi: 0xFF80AB, yurogi: 0x80D8FF, taibong: 0xCE93D8 };
    const ringHex = ringColors[type] || 0xFFD54F;
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.85, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22 })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.04;
    root.add(shadowDisc);

    if (options.showAura !== false) {
      const aura = new THREE.Mesh(
        new THREE.RingGeometry(0.82, 1.02, 24),
        new THREE.MeshBasicMaterial({ color: ringHex, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
      );
      aura.rotation.x = -Math.PI / 2;
      aura.position.y = 0.06;
      root.add(aura);
    }

    const furOrange = 0xF59E2D;
    const furMat = new THREE.MeshStandardMaterial({ color: furOrange, roughness: 0.8 });
    const pawCreamMat = new THREE.MeshStandardMaterial({ color: 0xFFF3D6, roughness: 0.85 });

    // Articulated limb references for smooth walking/jumping animation
    const parts = {
      head: new THREE.Group(),
      armL: new THREE.Group(),
      armR: new THREE.Group(),
      legL: new THREE.Group(),
      legR: new THREE.Group(),
      tail: null,
      cape: null,
      orb: null
    };

    if (type === 'durangi') {
      // ----- 🐯 DURANGI: Yellow Zip-Up Hoodie + Blue Shorts + Tiger Cub -----
      const hoodieMat = new THREE.MeshStandardMaterial({ color: 0xFFD600, roughness: 0.68 });
      const shortsMat = new THREE.MeshStandardMaterial({ color: 0x37474F, roughness: 0.78 });
      const zipMat = new THREE.MeshStandardMaterial({ color: 0xECEFF1, metalness: 0.5, roughness: 0.3 });

      // Torso (Yellow Hoodie)
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.88, 14), hoodieMat);
      torso.position.y = 1.12;
      torso.castShadow = true;
      rig.add(torso);

      // Hoodie collar + zipper line + front kangaroo pocket
      const hoodCollar = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.13, 8, 16), hoodieMat);
      hoodCollar.rotation.x = Math.PI / 2;
      hoodCollar.position.y = 1.56;
      rig.add(hoodCollar);

      const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.82, 0.08), zipMat);
      zipper.position.set(0, 1.12, 0.51);
      rig.add(zipper);

      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.12), new THREE.MeshStandardMaterial({ color: 0xFFC107, roughness: 0.7 }));
      pocket.position.set(0, 0.88, 0.5);
      rig.add(pocket);

      // Dark blue shorts pelvis
      const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.52, 0.34, 14), shortsMat);
      pelvis.position.y = 0.66;
      pelvis.castShadow = true;
      rig.add(pelvis);

      // Legs (shorts cuffs + tiger feet)
      [-1, 1].forEach((side) => {
        const leg = side < 0 ? parts.legL : parts.legR;
        leg.position.set(side * 0.25, 0.62, 0);
        const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.18, 0.32, 10), shortsMat);
        thigh.position.y = -0.15;
        leg.add(thigh);
        const foot = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), furMat);
        foot.scale.set(0.95, 0.72, 1.25);
        foot.position.set(0, -0.45, 0.06);
        foot.castShadow = true;
        leg.add(foot);
        const toes = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), pawCreamMat);
        toes.scale.set(1, 0.65, 0.8);
        toes.position.set(0, -0.47, 0.22);
        leg.add(toes);
        rig.add(leg);
      });

      // Arms (yellow hoodie sleeves + cute cream paws)
      [-1, 1].forEach((side) => {
        const arm = side < 0 ? parts.armL : parts.armR;
        arm.position.set(side * 0.54, 1.44, 0);
        const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.36, 6, 10), hoodieMat);
        sleeve.position.set(side * 0.06, -0.22, 0);
        sleeve.rotation.z = side * 0.22;
        sleeve.castShadow = true;
        arm.add(sleeve);
        const paw = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), pawCreamMat);
        paw.position.set(side * 0.12, -0.48, 0.04);
        arm.add(paw);
        rig.add(arm);
      });

      // Head
      parts.head.position.set(0, 2.15, 0);
      const headSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.68, 22, 18),
        new THREE.MeshStandardMaterial({ map: makeTigerFurTex('#F59E2D', '#3E2723', true), roughness: 0.78 })
      );
      headSphere.rotation.y = -Math.PI / 2; // align canvas x=128 to +Z front!
      headSphere.scale.set(1.06, 0.96, 0.98);
      headSphere.castShadow = true;
      parts.head.add(headSphere);
      addTigerEars(parts.head, furOrange);
      addCuteFace(parts.head, { noseColor: 0xF06292, eyeScale: 1.05 });
      rig.add(parts.head);

      // Striped Tiger Tail
      parts.tail = createCurvedTail('#F59E2D', false);
      parts.tail.position.set(0, 0.68, -0.45);
      rig.add(parts.tail);

    } else if (type === 'bongrangi') {
      // ----- 🐯 BONGRANGI: Pink Dress + Yellow Bow + Star Headband -----
      const dressMat = new THREE.MeshStandardMaterial({ color: 0xF06292, roughness: 0.62 });
      const collarMat = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.7 });
      const bowMat = new THREE.MeshStandardMaterial({ color: 0xFFD54F, roughness: 0.45 });

      // Flared Pink Dress Skirt & Bodice
      const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.76, 1.05, 18), dressMat);
      skirt.position.y = 0.95;
      skirt.castShadow = true;
      rig.add(skirt);

      const bodice = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 0.56, 14), dressMat);
      bodice.position.y = 1.32;
      bodice.castShadow = true;
      rig.add(bodice);

      // White collar + Signature Yellow Bow Tie!
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.08, 8, 16), collarMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 1.56;
      rig.add(collar);

      const bowCenter = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), bowMat);
      bowCenter.position.set(0, 1.44, 0.43);
      rig.add(bowCenter);
      [-1, 1].forEach((side) => {
        const wing = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.22, 6), bowMat);
        wing.rotation.z = side * Math.PI / 2;
        wing.position.set(side * 0.14, 1.44, 0.42);
        rig.add(wing);
      });

      // Legs
      [-1, 1].forEach((side) => {
        const leg = side < 0 ? parts.legL : parts.legR;
        leg.position.set(side * 0.22, 0.54, 0);
        const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.13, 0.34, 10), furMat);
        calf.position.y = -0.18;
        leg.add(calf);
        const foot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), pawCreamMat);
        foot.scale.set(0.95, 0.7, 1.25);
        foot.position.set(0, -0.4, 0.06);
        leg.add(foot);
        rig.add(leg);
      });

      // Arms (pink puff sleeves + tiger arms)
      [-1, 1].forEach((side) => {
        const arm = side < 0 ? parts.armL : parts.armR;
        arm.position.set(side * 0.48, 1.44, 0);
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), dressMat);
        arm.add(puff);
        const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.34, 6, 10), furMat);
        fore.position.set(side * 0.08, -0.24, 0);
        fore.rotation.z = side * 0.26;
        arm.add(fore);
        const paw = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), pawCreamMat);
        paw.position.set(side * 0.14, -0.46, 0.04);
        arm.add(paw);
        rig.add(arm);
      });

      // Head + Pink Star Headband!
      parts.head.position.set(0, 2.12, 0);
      const headSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.66, 22, 18),
        new THREE.MeshStandardMaterial({ map: makeTigerFurTex('#F7A73B', '#4E2C1E', true), roughness: 0.78 })
      );
      headSphere.rotation.y = -Math.PI / 2;
      headSphere.scale.set(1.04, 0.96, 0.98);
      headSphere.castShadow = true;
      parts.head.add(headSphere);
      addTigerEars(parts.head, 0xF7A73B);
      addCuteFace(parts.head, { noseColor: 0xF06292, lashes: true, eyeScale: 1.08 });

      // Pink headband arch + glowing golden star!
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.065, 8, 24, Math.PI), dressMat);
      band.position.set(0, 0.08, 0.06);
      band.rotation.x = -0.18;
      parts.head.add(band);

      const starBadge = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.17, 0),
        new THREE.MeshStandardMaterial({ color: 0xFFD54F, emissive: 0xFFB300, emissiveIntensity: 0.55, roughness: 0.2 })
      );
      starBadge.position.set(0.32, 0.64, 0.22);
      parts.head.add(starBadge);
      rig.add(parts.head);

      parts.tail = createCurvedTail('#F7A73B', false);
      parts.tail.position.set(0, 0.65, -0.5);
      rig.add(parts.tail);

    } else if (type === 'yurogi') {
      // ----- 🦌 YUROGI: Starlight Constellation Deer + Green Star Scarf + Glowing Antlers + Crescent Moon -----
      const deerMat = new THREE.MeshStandardMaterial({ color: 0xD9944A, roughness: 0.78 });
      const bellyMat = new THREE.MeshStandardMaterial({ color: 0xFFF3DC, roughness: 0.85 });
      const scarfMat = new THREE.MeshStandardMaterial({ color: 0x1B6B46, roughness: 0.85 });
      const hoofMat = new THREE.MeshStandardMaterial({ color: 0x3E2723, roughness: 0.6 });

      // Torso (Chibi upright deer body with cream chest + glowing constellation freckles!)
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.50, 0.92, 14), deerMat);
      torso.position.y = 1.06;
      torso.castShadow = true;
      rig.add(torso);

      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), bellyMat);
      belly.scale.set(0.95, 1.15, 0.55);
      belly.position.set(0, 1.04, 0.30);
      rig.add(belly);

      // Cozy Forest-Green Knitted Scarf + Fluttering Scarf Tail!
      const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.15, 10, 18), scarfMat);
      scarfRing.rotation.x = Math.PI / 2;
      scarfRing.position.y = 1.54;
      scarfRing.castShadow = true;
      rig.add(scarfRing);

      const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.58, 0.09), scarfMat);
      scarfTail.position.set(0.22, 1.24, 0.46);
      scarfTail.rotation.z = 0.18;
      rig.add(scarfTail);

      // Tiny golden stars on scarf
      const goldStarMat = new THREE.MeshBasicMaterial({ color: 0xFFD54F });
      [[0.22, 1.12, 0.52], [0.25, 1.32, 0.52], [-0.24, 1.54, 0.52]].forEach(([sx, sy, sz]) => {
        const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), goldStarMat);
        st.position.set(sx, sy, sz);
        rig.add(st);
      });

      // Slender Deer Legs with cute dark hooves
      [-1, 1].forEach((side) => {
        const leg = side < 0 ? parts.legL : parts.legR;
        leg.position.set(side * 0.22, 0.62, 0);
        const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.44, 10), deerMat);
        shin.position.y = -0.22;
        shin.castShadow = true;
        leg.add(shin);
        const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.18, 10), hoofMat);
        hoof.position.y = -0.5;
        leg.add(hoof);
        rig.add(leg);
      });

      // Arms with hooves
      [-1, 1].forEach((side) => {
        const arm = side < 0 ? parts.armL : parts.armR;
        arm.position.set(side * 0.46, 1.42, 0);
        const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.34, 6, 10), deerMat);
        fore.position.set(side * 0.06, -0.22, 0);
        fore.rotation.z = side * 0.22;
        arm.add(fore);
        const hoof = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), hoofMat);
        hoof.position.set(side * 0.12, -0.45, 0.02);
        arm.add(hoof);
        rig.add(arm);
      });

      // Head + Big Pointed Deer Ears + Glowing Translucent Antlers + Floating Crescent Moon!
      parts.head.position.set(0, 2.12, 0);
      const headSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.62, 22, 18),
        new THREE.MeshStandardMaterial({ map: makeDeerFurTex(), roughness: 0.78 })
      );
      headSphere.rotation.y = -Math.PI / 2;
      headSphere.scale.set(1.02, 0.98, 1.04);
      headSphere.castShadow = true;
      parts.head.add(headSphere);
      addCuteFace(parts.head, { noseColor: 0x3E2723, eyeColor: 0x7A4900, lashes: true, eyeScale: 1.1 });

      // Deer ears (leaf-shaped)
      [-1, 1].forEach((side) => {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), deerMat);
        ear.scale.set(1.35, 0.65, 0.35);
        ear.position.set(side * 0.64, 0.32, -0.02);
        ear.rotation.z = side * 0.42;
        parts.head.add(ear);
      });

      // Translucent Glowing Starlight Antlers!
      const antlerMat = new THREE.MeshStandardMaterial({
        color: 0xE1F5FE,
        emissive: 0x80D8FF,
        emissiveIntensity: 0.85,
        roughness: 0.2
      });
      [-1, 1].forEach((side) => {
        const ant = new THREE.Group();
        ant.position.set(side * 0.28, 0.56, 0);
        const mainStem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 0.82, 8), antlerMat);
        mainStem.position.set(side * 0.18, 0.36, 0);
        mainStem.rotation.z = -side * 0.42;
        ant.add(mainStem);
        const tine1 = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.44, 8), antlerMat);
        tine1.position.set(side * 0.42, 0.46, 0.04);
        tine1.rotation.z = -side * 0.95;
        ant.add(tine1);
        const tine2 = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.045, 0.36, 8), antlerMat);
        tine2.position.set(side * 0.22, 0.62, -0.04);
        tine2.rotation.z = side * 0.25;
        ant.add(tine2);
        parts.head.add(ant);
      });

      // Floating Glowing Golden Crescent Moon between antlers!
      const moon = new THREE.Mesh(
        new THREE.TorusGeometry(0.2, 0.06, 8, 18, Math.PI * 1.25),
        new THREE.MeshStandardMaterial({ color: 0xFFF59D, emissive: 0xFFD54F, emissiveIntensity: 1.0 })
      );
      moon.position.set(0, 1.08, 0);
      moon.rotation.z = 2.2;
      parts.head.add(moon);
      rig.add(parts.head);

      parts.tail = createCurvedTail('#D9944A', true);
      parts.tail.position.set(0, 0.72, -0.42);
      rig.add(parts.tail);

    } else {
      // ----- 👑 TAIBONG (TIGER BOSS): Royal Purple/Gold Armor + Crimson-Lined Cape + Spiked Pauldrons + Glowing Crystal Orb -----
      const purpleMat = new THREE.MeshStandardMaterial({ color: 0x4A148C, roughness: 0.5 });
      const burgundyMat = new THREE.MeshStandardMaterial({ color: 0x7B1FA2, roughness: 0.45 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xFFD54F, metalness: 0.7, roughness: 0.25 });
      const steelMat = new THREE.MeshStandardMaterial({ color: 0x546E7A, metalness: 0.65, roughness: 0.35 });
      const leatherMat = new THREE.MeshStandardMaterial({ color: 0x4E342E, roughness: 0.8 });

      // Broad Heroic Royal Tunic Torso
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.54, 1.18, 14), purpleMat);
      torso.position.y = 1.28;
      torso.castShadow = true;
      rig.add(torso);

      // Gold embroidered chest trim
      const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.88, 0.14), burgundyMat);
      chestPlate.position.set(0, 1.32, 0.52);
      rig.add(chestPlate);
      const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.88, 0.18), goldMat);
      goldTrim.position.set(0, 1.32, 0.52);
      rig.add(goldTrim);

      // Belt & Gold Tiger Buckle
      const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.57, 0.57, 0.24, 14), leatherMat);
      belt.position.y = 0.82;
      rig.add(belt);
      const buckle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 12), goldMat);
      buckle.rotation.x = Math.PI / 2;
      buckle.position.set(0, 0.82, 0.57);
      rig.add(buckle);

      // Dramatic High Upturned Cape Collar + Flowing Royal Cape!
      const capeGroup = new THREE.Group();
      const capeMesh = new THREE.Mesh(
        new THREE.ConeGeometry(1.15, 1.95, 12, 1, true, Math.PI * 0.65, Math.PI * 0.7),
        new THREE.MeshStandardMaterial({ color: 0x38006B, side: THREE.DoubleSide, roughness: 0.6 })
      );
      capeMesh.position.set(0, 1.12, -0.1);
      capeMesh.castShadow = true;
      capeGroup.add(capeMesh);

      const highCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.86, 0.55, 0.68, 12, 1, true, Math.PI * 0.6, Math.PI * 0.8),
        new THREE.MeshStandardMaterial({ color: 0xAD1457, side: THREE.DoubleSide, roughness: 0.5 })
      );
      highCollar.position.set(0, 2.08, -0.05);
      capeGroup.add(highCollar);
      parts.cape = capeGroup;
      rig.add(capeGroup);

      // Spiked Metallic Shoulder Pauldrons!
      [-1, 1].forEach((side) => {
        const paul = new THREE.Group();
        paul.position.set(side * 0.72, 1.74, 0);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), steelMat);
        dome.rotation.z = -side * 0.35;
        dome.castShadow = true;
        paul.add(dome);
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 6), steelMat);
        spike.position.set(side * 0.14, 0.26, 0);
        spike.rotation.z = -side * 0.45;
        paul.add(spike);
        const medal = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 10), goldMat);
        medal.rotation.x = Math.PI / 2;
        medal.position.set(-side * 0.2, -0.02, 0.34);
        paul.add(medal);
        rig.add(paul);
      });

      // Sturdy Tiger Legs
      [-1, 1].forEach((side) => {
        const leg = side < 0 ? parts.legL : parts.legR;
        leg.position.set(side * 0.30, 0.72, 0);
        const legCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.52, 10), furMat);
        legCyl.position.y = -0.24;
        legCyl.castShadow = true;
        leg.add(legCyl);
        const foot = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), pawCreamMat);
        foot.scale.set(1.0, 0.72, 1.3);
        foot.position.set(0, -0.54, 0.08);
        leg.add(foot);
        rig.add(leg);
      });

      // Muscular Tiger Arms with leather bracers + Floating Starlight Crystal Orb in left paw!
      [-1, 1].forEach((side) => {
        const arm = side < 0 ? parts.armL : parts.armR;
        arm.position.set(side * 0.68, 1.56, 0);
        const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.42, 6, 10), furMat);
        upper.position.set(side * 0.1, -0.22, side > 0 ? 0.12 : 0);
        upper.rotation.z = side * (side > 0 ? 0.55 : 0.28);
        if (side > 0) upper.rotation.x = -0.7; // raised hand holding crystal orb!
        upper.castShadow = true;
        arm.add(upper);
        const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.26, 10), leatherMat);
        bracer.position.set(side * 0.22, side > 0 ? -0.18 : -0.4, side > 0 ? 0.32 : 0.04);
        arm.add(bracer);
        rig.add(arm);
      });

      // Glowing Crystal Starlight Gem Orb hovering above Taibong's raised left palm!
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 16, 14),
        new THREE.MeshStandardMaterial({
          color: 0x80D8FF,
          emissive: 0x26C6DA,
          emissiveIntensity: 0.9,
          transparent: true,
          opacity: 0.88,
          roughness: 0.1
        })
      );
      orb.position.set(1.08, 1.98, 0.48);
      parts.orb = orb;
      rig.add(orb);

      // Head (Bold Tiger Boss with playful fierce V-eyebrows!)
      parts.head.position.set(0, 2.38, 0);
      const headSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.68, 22, 18),
        new THREE.MeshStandardMaterial({ map: makeTigerFurTex('#F57C00', '#212121', true), roughness: 0.75 })
      );
      headSphere.rotation.y = -Math.PI / 2;
      headSphere.scale.set(1.06, 0.98, 1.02);
      headSphere.castShadow = true;
      parts.head.add(headSphere);
      addTigerEars(parts.head, 0xF57C00);
      addCuteFace(parts.head, { noseColor: 0xE57373, fierceBrows: true, blush: false, eyeColor: 0x8D4900, eyeScale: 1.02 });
      rig.add(parts.head);

      parts.tail = createCurvedTail('#F57C00', false);
      parts.tail.position.set(0, 0.82, -0.52);
      rig.add(parts.tail);
    }

    // Floating crisp name tag cleanly above character head
    if (options.label) {
      const tagColors = {
        durangi: ['#1B264F', '#FFD54F'],
        bongrangi: ['#4A154B', '#FF80AB'],
        yurogi: ['#0B2C4A', '#80D8FF'],
        taibong: ['#311457', '#CE93D8']
      };
      const [bg, bd] = tagColors[type] || ['#0F172A', '#FFD54F'];
      const tag = makeNameTagSprite(options.label, bg, bd);
      tag.position.set(0, type === 'yurogi' ? 3.95 : type === 'taibong' ? 3.85 : 3.5, 0);
      root.add(tag);
    }

    // Articulated Animation Updater
    function animate(t, isMoving = false, isJumping = false) {
      if (isJumping) {
        // Joyful "Yay!" jump pose
        parts.armL.rotation.x = -2.2;
        parts.armR.rotation.x = -2.2;
        parts.legL.rotation.x = 0.45;
        parts.legR.rotation.x = -0.35;
        parts.head.rotation.x = -0.12;
        rig.position.y = 0;
      } else if (isMoving) {
        const stride = Math.sin(t * 14);
        parts.legL.rotation.x = stride * 0.72;
        parts.legR.rotation.x = -stride * 0.72;
        parts.armL.rotation.x = -stride * 0.65;
        parts.armR.rotation.x = stride * 0.65;
        parts.head.rotation.z = stride * 0.06;
        parts.head.rotation.x = 0;
        rig.position.y = Math.abs(Math.cos(t * 14)) * 0.16;
      } else {
        // Cozy breathing & lively idle sway
        const breath = Math.sin(t * 3.0);
        parts.legL.rotation.x *= 0.82;
        parts.legR.rotation.x *= 0.82;
        parts.armL.rotation.x = breath * 0.08;
        parts.armR.rotation.x = -breath * 0.08;
        parts.head.rotation.y = Math.sin(t * 1.4) * 0.14;
        parts.head.rotation.z = Math.sin(t * 2.1) * 0.04;
        parts.head.rotation.x = 0;
        rig.position.y = Math.abs(breath) * 0.05;
      }

      if (parts.tail) {
        parts.tail.rotation.y = Math.sin(t * (isMoving ? 10 : 4.2)) * 0.35;
      }
      if (parts.orb) {
        parts.orb.position.y = 1.98 + Math.sin(t * 3.5) * 0.14;
        parts.orb.rotation.y = t * 1.8;
      }
    }

    return { root, rig, parts, animate };
  }

  window.BONGPLAY_CHARS = { createCharacter3D, HUMAN_PROFILES };
})();
