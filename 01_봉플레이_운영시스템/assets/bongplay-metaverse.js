
    /* ================================================================
       봉뜨락 복셀 메타버스 (시험판)
       ----------------------------------------------------------------
       · 야외 맵: 조감도 기준 (무지개 벽화 지붕 놀이동, 원형 무지개 파빌리온, 보라 짚코스터,
                  파란 네트챌린지, 북쪽 주차장, 남·동쪽 순환 도로, 숲)
       · 실내 맵: 놀이동 입구로 걸어 들어가면 전환 (체크 매트, 흰 소프트플레이 3층, 닌자 코스, 트램펄린)
       · 렌더링 기법은 Dramatic Shape Voxel Mod 를 벤치마킹 (코드 미사용 — 라이선스 없음)
         ① 도트 타일을 면에 1:1  ② 꼭짓점 AO  ③ 면 방향별 명암  ④ 선명한 그림자 + 틸트시프트
       · 모든 타일 그림은 이 파일 안에서 직접 그림. 분석: docs/metaverse_voxel_benchmark.md
       ================================================================ */
    import * as THREE from 'three';
    import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
    import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
    import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
    import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
    import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

    /* ================= 0. 유틸 ================= */
    function rng(seed) {
      let a = seed >>> 0;
      return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    }
    const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];
    const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * f)))); return '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''); };

    /* ================= 1. 도트 타일 아틀라스 ================= */
    const TS = 16, COLS = 16, ATLAS = TS * COLS;
    const atlasCanvas = document.createElement('canvas'); atlasCanvas.width = atlasCanvas.height = ATLAS;
    const actx = atlasCanvas.getContext('2d');
    function tile(index, painter) {
      const ox = (index % COLS) * TS, oy = Math.floor(index / COLS) * TS;
      const r = rng(index * 104729 + 17);
      const p = (x, y, c) => { if (x < 0 || y < 0 || x >= TS || y >= TS) return; actx.fillStyle = c; actx.fillRect(ox + x, oy + y, 1, 1); };
      const fill = (c) => { actx.fillStyle = c; actx.fillRect(ox, oy, TS, TS); };
      const rect = (x, y, w, h, c) => { actx.fillStyle = c; actx.fillRect(ox + x, oy + y, w, h); };
      const speck = (cols, d) => { for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) if (r() < d) p(x, y, pick(r, cols)); };
      painter({ p, fill, rect, speck, r });
    }
    const T = {}; let tIdx = 0;
    const def = (name, painter) => { T[name] = tIdx; tile(tIdx, painter); tIdx++; };
    const GRASS = ['#6cbf4a', '#79c955', '#5eae40', '#86d15f'], DIRT = ['#8a5a3b', '#7b4f33', '#9a6746', '#6f4730'];

    def('grass', ({ fill, speck, p, r }) => { fill('#6cbf4a'); speck(['#79c955', '#5eae40', '#86d15f'], .32); for (let i = 0; i < 9; i++) { const x = Math.floor(r() * 16), y = Math.floor(r() * 15); p(x, y, '#4f9a35'); p(x, y + 1, '#58a63c'); } for (let i = 0; i < 5; i++) p(Math.floor(r() * 16), Math.floor(r() * 16), '#a6e07a'); });
    def('grassSide', ({ fill, speck, p, r }) => { fill('#8a5a3b'); speck(DIRT, .35); for (let i = 0; i < 4; i++) { const x = Math.floor(r() * 15), y = 7 + Math.floor(r() * 8); p(x, y, '#a8a29e'); p(x + 1, y, '#78716c'); } for (let x = 0; x < 16; x++) { const d = 3 + (r() < .45 ? 1 : 0) + (r() < .2 ? 1 : 0); for (let y = 0; y < d; y++) p(x, y, pick(r, GRASS)); p(x, d, '#4f8a33'); } });
    def('dirt', ({ fill, speck, p, r }) => { fill('#8a5a3b'); speck(DIRT, .4); for (let i = 0; i < 5; i++) { const x = Math.floor(r() * 15), y = Math.floor(r() * 16); p(x, y, '#a8a29e'); p(x + 1, y, '#78716c'); } });
    def('path', ({ fill, speck, p, r }) => { fill('#d9c7a4'); speck(['#cbb893', '#e6d6b5', '#c2ad86'], .36); for (let i = 0; i < 4; i++) { const x = Math.floor(r() * 14), y = Math.floor(r() * 14); p(x, y, '#b3a288'); p(x + 1, y + 1, '#9c8c74'); } });
    def('deck', ({ rect, p, r }) => { for (let k = 0; k < 4; k++) { const base = pick(r, ['#b67d47', '#a8703d', '#bf8753', '#b0773f']); rect(0, k * 4, 16, 4, base); rect(0, k * 4 + 3, 16, 1, '#6b4526'); for (let i = 0; i < 4; i++) rect(Math.floor(r() * 12), k * 4 + 1 + Math.floor(r() * 2), 2 + Math.floor(r() * 3), 1, '#94613a'); const seam = (k % 2 ? 11 : 4); rect(seam, k * 4, 1, 3, '#6b4526'); p(seam - 2, k * 4 + 1, '#5a3a20'); rect(0, k * 4, 16, 1, '#c8935f'); } });
    def('plaster', ({ fill, speck, rect }) => { fill('#f3eee2'); speck(['#ebe4d3', '#faf7ef'], .25); rect(0, 15, 16, 1, '#ddd4bf'); });
    def('window', ({ fill, rect, p }) => { fill('#f3eee2'); rect(2, 2, 12, 12, '#475569'); rect(3, 3, 10, 10, '#6fb2d6'); rect(3, 3, 10, 4, '#8fcbe8'); rect(8, 3, 1, 10, '#475569'); rect(3, 8, 10, 1, '#475569'); p(4, 4, '#e8f7ff'); p(5, 4, '#e8f7ff'); p(4, 5, '#e8f7ff'); rect(1, 13, 14, 1, '#ffffff'); });
    def('door', ({ fill, rect, p }) => { fill('#f3eee2'); rect(2, 1, 12, 15, '#475569'); rect(3, 2, 10, 14, '#7c8a9c'); rect(4, 3, 8, 6, '#8fcbe8'); p(11, 10, '#f2c14e'); });
    def('wood', ({ rect, p, r }) => { for (let x = 0; x < 16; x += 4) { rect(x, 0, 4, 16, pick(r, ['#9c6a3e', '#a8744a', '#8f5f37'])); rect(x + 3, 0, 1, 16, '#6b4526'); rect(x, 0, 1, 16, '#b8845a'); for (let i = 0; i < 3; i++) p(x + 1 + Math.floor(r() * 2), Math.floor(r() * 16), '#7d5130'); } });
    def('stone', ({ fill, rect, p, r }) => { fill('#6b7280'); for (let row = 0; row < 4; row++) { const off = row % 2 ? 4 : 0; for (let x = -off; x < 16; x += 8) { rect(x + 1, row * 4 + 1, 7, 3, pick(r, ['#9ca3af', '#a3aab4', '#8f969f'])); rect(x + 1, row * 4 + 1, 7, 1, '#c3c9d1'); } } for (let i = 0; i < 4; i++) p(Math.floor(r() * 16), Math.floor(r() * 16), '#7c838d'); });
    def('pine', ({ fill, speck, p, r }) => { fill('#2f6b3a'); speck(['#3c8547', '#245430', '#357a42', '#1f4a2a'], .5); for (let i = 0; i < 6; i++) { const x = Math.floor(r() * 15), y = Math.floor(r() * 15); p(x, y, '#4f9a58'); p(x + 1, y, '#4f9a58'); } });
    def('leaf', ({ fill, speck, p, r }) => { fill('#4f9a3c'); speck(['#62b04a', '#3d7d2e', '#58a642', '#35702a'], .5); for (let i = 0; i < 5; i++) p(Math.floor(r() * 16), Math.floor(r() * 16), '#8fd46f'); });
    def('apple', ({ fill, speck, p, r }) => { fill('#4f9a3c'); speck(['#62b04a', '#3d7d2e', '#58a642'], .5); for (let i = 0; i < 3; i++) { const x = 1 + Math.floor(r() * 13), y = 1 + Math.floor(r() * 13); p(x, y, '#d93b3b'); p(x + 1, y, '#c02f2f'); p(x, y + 1, '#c02f2f'); p(x + 1, y + 1, '#a82424'); p(x, y, '#ff8a80'); } });
    def('trunk', ({ fill, rect, p, r }) => { fill('#7a4e2d'); for (let x = 0; x < 16; x += 3) rect(x, 0, 1, 16, '#5e3a20'); for (let i = 0; i < 10; i++) p(Math.floor(r() * 16), Math.floor(r() * 16), '#946038'); });
    def('asphalt', ({ fill, speck }) => { fill('#4a4f57'); speck(['#545962', '#3f444b', '#5e636c'], .45); });
    def('line', ({ fill, speck, rect }) => { fill('#4a4f57'); speck(['#545962', '#3f444b'], .45); rect(7, 0, 2, 16, '#eceef1'); });
    def('roadLine', ({ fill, speck, rect }) => { fill('#4a4f57'); speck(['#545962', '#3f444b'], .45); rect(7, 2, 2, 12, '#f6c744'); });
    def('sign', ({ fill, rect, p }) => { fill('#e2e8f0'); rect(1, 1, 14, 14, '#16a34a'); rect(1, 1, 14, 1, '#22c55e'); rect(7, 9, 2, 4, '#fff'); rect(5, 7, 6, 2, '#fff'); rect(6, 5, 4, 2, '#fff'); rect(7, 3, 2, 2, '#fff'); p(11, 4, '#fde047'); p(12, 3, '#fde047'); });
    def('flower', ({ fill, speck, p, r }) => { fill('#6cbf4a'); speck(['#79c955', '#5eae40', '#86d15f'], .3); for (let i = 0; i < 4; i++) { const x = 2 + Math.floor(r() * 12), y = 2 + Math.floor(r() * 12), c = pick(r, ['#ff7aa8', '#ffd84d', '#ffffff', '#b98cff']); p(x, y - 1, c); p(x - 1, y, c); p(x + 1, y, c); p(x, y + 1, c); p(x, y, '#f7b733'); } });
    def('bench', ({ fill, rect }) => { fill('#5a3a20'); for (let y = 0; y < 16; y += 4) { rect(0, y, 16, 3, '#b07a47'); rect(0, y, 16, 1, '#c99463'); } });
    def('pole', ({ fill, rect, p, r }) => { fill('#9a6a3e'); rect(0, 0, 3, 16, '#b8845a'); rect(12, 0, 4, 16, '#7a5230'); for (let i = 0; i < 6; i++) p(4 + Math.floor(r() * 7), Math.floor(r() * 16), '#855a33'); });
    def('poleBlue', ({ fill, rect }) => { fill('#2f7fd6'); rect(0, 0, 3, 16, '#63a8f0'); rect(12, 0, 4, 16, '#1f5fa8'); for (let y = 3; y < 16; y += 6) rect(0, y, 16, 1, '#1a4f8c'); });
    def('glassWall', ({ fill, rect, p }) => { fill('#56606e'); rect(1, 0, 14, 16, '#7fc0e0'); rect(1, 0, 14, 6, '#a3d6ee'); rect(0, 0, 1, 16, '#3f4752'); rect(15, 0, 1, 16, '#3f4752'); rect(1, 15, 14, 1, '#3f4752'); p(3, 2, '#f0faff'); p(4, 2, '#f0faff'); p(3, 3, '#f0faff'); });
    // 놀이동 외벽: 흰 패널 + 초록 띠 (조감도)
    def('panelWall', ({ fill, rect, speck }) => { fill('#f7f7f2'); speck(['#efefe8', '#fcfcf8'], .25); rect(15, 0, 1, 16, '#e0e0d8'); rect(0, 11, 16, 5, '#3f9f55'); rect(0, 11, 16, 1, '#6cc27f'); rect(0, 15, 16, 1, '#2d7a40'); });
    def('panelTop', ({ fill, speck, rect }) => { fill('#f7f7f2'); speck(['#efefe8', '#fcfcf8'], .25); rect(15, 0, 1, 16, '#e0e0d8'); });
    def('panelWin', ({ fill, rect, p }) => { fill('#f7f7f2'); rect(1, 2, 14, 11, '#3f4752'); rect(2, 3, 12, 9, '#7fc0e0'); rect(2, 3, 12, 3, '#a3d6ee'); rect(7, 3, 1, 9, '#3f4752'); p(3, 4, '#f0faff'); p(4, 4, '#f0faff'); rect(0, 14, 16, 2, '#e0e0d8'); });
    def('panelBand', ({ fill, rect }) => { fill('#3f9f55'); rect(0, 0, 16, 2, '#6cc27f'); rect(0, 14, 16, 2, '#2d7a40'); });
    // 벽화 지붕 물감 (금속 지붕 이음새 + 붓자국)
    const paint = (name, color, seams = true) => def(name, ({ fill, speck, rect }) => { fill(color); speck([shade(color, 1.06), shade(color, .95)], .22); if (seams) { rect(0, 0, 1, 16, shade(color, .88)); rect(8, 0, 1, 16, shade(color, .92)); } });
    paint('skyD', '#4aa3e6'); paint('skyM', '#7cc4f1'); paint('skyL', '#b3e2f8'); paint('cloud', '#ffffff');
    ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#8b5cf6'].forEach((c, i) => paint('rb' + i, c));
    paint('treeP', '#2e8b57'); paint('roofDk', '#4b5563'); paint('pink', '#f472b6', false);
    ['carR:#e11d48', 'carB:#2563eb', 'carW:#f1f5f9', 'carS:#94a3b8', 'carY:#facc15'].forEach(s => { const [n, c] = s.split(':'); paint(n, c, false); });
    def('carGlass', ({ fill, rect }) => { fill('#334155'); rect(1, 1, 14, 6, '#64748b'); rect(2, 2, 4, 2, '#cbd5e1'); });
    // 탄성 바닥 (EPDM)
    const rubber = (name, c) => def(name, ({ fill, speck }) => { fill(c); speck([shade(c, 1.08), shade(c, .92)], .3); speck(['#ffffff', '#fde047', '#1f2937'], .04); });
    rubber('rubP', '#a855f7'); rubber('rubB', '#3b82f6'); rubber('rubC', '#22d3ee'); rubber('rubM', '#ec4899'); rubber('rubR', '#d9564a');
    // 실내: 퍼즐 매트 · 쿠션 · 흰 프레임 · 사물함
    const foam = (name, c) => def(name, ({ fill, speck, rect, p }) => { fill(c); speck([shade(c, 1.03), shade(c, .97)], .2); rect(6, 0, 4, 1, shade(c, .8)); rect(6, 15, 4, 1, shade(c, .8)); rect(0, 6, 1, 4, shade(c, .8)); rect(15, 6, 1, 4, shade(c, .8)); p(7, 1, shade(c, .85)); p(8, 1, shade(c, .85)); });
    foam('foamL', '#eceef1'); foam('foamD', '#aab1bc');
    const pad = (name, c) => def(name, ({ fill, rect, p }) => { fill(c); rect(0, 0, 16, 1, shade(c, 1.2)); rect(0, 15, 16, 1, shade(c, .75)); rect(15, 0, 1, 16, shade(c, .8)); for (let x = 2; x < 15; x += 3) p(x, 2, shade(c, .85)); for (let x = 2; x < 15; x += 3) p(x, 13, shade(c, .85)); rect(2, 7, 12, 1, shade(c, .9)); });
    pad('padG', '#4cae4f'); pad('padO', '#f28c28'); pad('padB', '#3b82f6'); pad('padY', '#facc15'); pad('padR', '#ef4444');
    def('wframe', ({ fill, rect }) => { fill('#f3f4f6'); rect(0, 0, 3, 16, '#ffffff'); rect(12, 0, 4, 16, '#d1d5db'); rect(0, 7, 16, 1, '#e5e7eb'); });
    def('locker', ({ fill, rect, p }) => { fill('#2f7fd6'); rect(0, 0, 16, 1, '#63a8f0'); rect(7, 0, 2, 16, '#1f5fa8'); for (let y = 3; y < 7; y += 2) { rect(2, y, 4, 1, '#1a4f8c'); rect(10, y, 4, 1, '#1a4f8c'); } p(5, 10, '#e5e7eb'); p(10, 10, '#e5e7eb'); });
    def('whiteWall', ({ fill, speck, rect }) => { fill('#f4f6f8'); speck(['#eef1f4', '#fafbfc'], .2); rect(0, 15, 16, 1, '#dde2e8'); });
    def('whiteWin', ({ fill, rect, p }) => { fill('#f4f6f8'); rect(1, 3, 14, 9, '#475569'); rect(2, 4, 12, 7, '#9fd4ef'); rect(2, 4, 12, 2, '#c6e8f8'); p(3, 5, '#ffffff'); p(4, 5, '#ffffff'); });
    def('ceilLight', ({ fill, rect }) => { fill('#f8fafc'); rect(0, 6, 16, 4, '#ffffff'); });

    const atlasTex = new THREE.CanvasTexture(atlasCanvas);
    atlasTex.magFilter = THREE.NearestFilter; atlasTex.minFilter = THREE.NearestFilter; atlasTex.generateMipmaps = false; atlasTex.colorSpace = THREE.SRGBColorSpace;

    function netTexture(rope, shadowCol) {
      const c = document.createElement('canvas'); c.width = c.height = TS; const g = c.getContext('2d');
      const p = (x, y, col) => { g.fillStyle = col; g.fillRect(((x % TS) + TS) % TS, ((y % TS) + TS) % TS, 1, 1); };
      for (let i = 0; i < TS; i++) { p(i, i, rope); p(i, TS - 1 - i, rope); p(i + 1, i, shadowCol); p(i + 1, TS - 1 - i, shadowCol); p(i, 8 + i, rope); p(i, 7 - i, rope); }
      const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
      return t;
    }
    const netOrange = netTexture('#f59e4a', '#b8641f'), netWhite = netTexture('#ffffff', '#cbd5e1');

    /* ================= 2. 재질 ================= */
    const M = {}; const MAT = [null];
    const mat = (name, top, side, bottom) => { M[name] = MAT.length; MAT.push({ top: T[top], side: T[side ?? top], bottom: T[bottom ?? side ?? top] }); };
    mat('GRASS', 'grass', 'grassSide', 'dirt'); mat('DIRT', 'dirt'); mat('PATH', 'path', 'dirt'); mat('DECK', 'deck');
    mat('PLASTER', 'plaster'); mat('WINDOW', 'plaster', 'window', 'plaster'); mat('DOOR', 'plaster', 'door', 'plaster'); mat('WOOD', 'wood');
    mat('STONE', 'stone'); mat('PINE', 'pine'); mat('LEAF', 'leaf'); mat('APPLE', 'apple'); mat('TRUNK', 'trunk');
    mat('ASPHALT', 'asphalt', 'dirt'); mat('LINE', 'line', 'dirt'); mat('ROADLINE', 'roadLine', 'dirt'); mat('SIGN', 'panelTop', 'sign', 'panelTop');
    mat('FLOWER', 'flower', 'grassSide', 'dirt'); mat('BENCH', 'bench'); mat('POLE', 'pole'); mat('POLEB', 'poleBlue');
    mat('GLASS', 'panelTop', 'glassWall', 'panelTop'); mat('PANEL', 'panelTop', 'panelWall', 'panelTop'); mat('PANELTOP', 'panelTop'); mat('PANELWIN', 'panelTop', 'panelWin', 'panelTop'); mat('PANELBAND', 'panelBand');
    ['skyD', 'skyM', 'skyL', 'cloud', 'rb0', 'rb1', 'rb2', 'rb3', 'rb4', 'rb5', 'treeP', 'roofDk', 'pink', 'carR', 'carB', 'carW', 'carS', 'carY', 'carGlass'].forEach(n => mat(n.toUpperCase(), n));
    ['rubP', 'rubB', 'rubC', 'rubM', 'rubR'].forEach(n => mat(n.toUpperCase(), n, 'dirt'));
    ['foamL', 'foamD', 'padG', 'padO', 'padB', 'padY', 'padR', 'wframe', 'whiteWall', 'ceilLight'].forEach(n => mat(n.toUpperCase(), n));
    mat('LOCKER', 'padB', 'locker', 'padB'); mat('WHITEWIN', 'whiteWall', 'whiteWin', 'whiteWall');
    const RB = [M.RB0, M.RB1, M.RB2, M.RB3, M.RB4, M.RB5];

    /* ================= 3. 복셀 맵 ================= */
    class VoxMap {
      constructor(name, W, D, H, G) { Object.assign(this, { name, W, D, H, G }); this.vox = new Uint8Array(W * D * H); this.group = new THREE.Group(); this.labels = []; this.npcs = []; this.doors = []; this.updaters = []; this.bouncers = []; }
      I(x, y, z) { return x + this.W * (z + this.D * y); }
      inB(x, y, z) { return x >= 0 && y >= 0 && z >= 0 && x < this.W && y < this.H && z < this.D; }
      get(x, y, z) { return this.inB(x, y, z) ? this.vox[this.I(x, y, z)] : 0; }
      set(x, y, z, m) { if (this.inB(x, y, z)) this.vox[this.I(x, y, z)] = m; }
      box(x0, y0, z0, x1, y1, z1, m) { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.set(x, y, z, m); }
      solid(x, y, z) { return this.get(x, y, z) !== 0; }
      groundY(x, z) { const xi = Math.floor(x), zi = Math.floor(z); for (let y = this.H - 1; y >= 0; y--) if (this.solid(xi, y, zi)) return y + 1; return 0; }
      // 설 수 있는 높이: 현재 높이 기준 한 칸 위 ~ 네 칸 아래에서, 머리 위 두 칸이 비어 있는 바닥
      standY(x, z, cur) {
        const xi = Math.floor(x), zi = Math.floor(z);
        if (!this.inB(xi, 0, zi)) return null;
        for (let y = Math.min(this.H - 3, Math.floor(cur + 0.01)); y >= Math.max(0, Math.floor(cur) - 5); y--) {
          if (this.solid(xi, y, zi) && !this.solid(xi, y + 1, zi) && !this.solid(xi, y + 2, zi)) return y + 1;
        }
        return null;
      }
    }

    /* ================= 4. 메셔 (노출 면 + 면 명암 + 꼭짓점 AO) ================= */
    const FACES = [
      { n: [1, 0, 0], kind: 'side', shade: 0.86, c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
      { n: [-1, 0, 0], kind: 'side', shade: 0.76, c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
      { n: [0, 1, 0], kind: 'top', shade: 1.0, c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
      { n: [0, -1, 0], kind: 'bottom', shade: 0.55, c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
      { n: [0, 0, 1], kind: 'side', shade: 0.95, c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
      { n: [0, 0, -1], kind: 'side', shade: 0.70, c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] }
    ];
    const UVQ = [[0, 0], [1, 0], [1, 1], [0, 1]], AO_LEVEL = [0.46, 0.64, 0.82, 1.0], INSET = 0.05 / ATLAS;
    function buildMesh(map) {
      const pos = [], nor = [], uv = [], col = [], idx = [];
      const { W, D, H } = map; const sol = (x, y, z) => map.solid(x, y, z);
      for (let y = 0; y < H; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
        const m = map.vox[map.I(x, y, z)]; if (!m) continue; const md = MAT[m];
        for (const f of FACES) {
          const [nx, ny, nz] = f.n, ox = x + nx, oy = y + ny, oz = z + nz;
          if (oy < 0 || sol(ox, oy, oz)) continue;
          const t = f.kind === 'top' ? md.top : f.kind === 'bottom' ? md.bottom : md.side;
          const tu = (t % COLS) / COLS, tv = Math.floor(t / COLS) / COLS, ts = 1 / COLS;
          const axes = [0, 1, 2].filter(a => f.n[a] === 0), ao = [], base = pos.length / 3;
          f.c.forEach((c, i) => {
            pos.push(x + c[0], y + c[1], z + c[2]); nor.push(nx, ny, nz);
            uv.push(tu + INSET + UVQ[i][0] * (ts - 2 * INSET), 1 - (tv + ts - INSET) + UVQ[i][1] * (ts - 2 * INSET));
            const o = [ox, oy, oz], s1 = c[axes[0]] ? 1 : -1, s2 = c[axes[1]] ? 1 : -1;
            const a1 = [...o]; a1[axes[0]] += s1; const a2 = [...o]; a2[axes[1]] += s2; const a3 = [...o]; a3[axes[0]] += s1; a3[axes[1]] += s2;
            const b1 = sol(...a1) ? 1 : 0, b2 = sol(...a2) ? 1 : 0, b3 = sol(...a3) ? 1 : 0;
            const lvl = (b1 && b2) ? 0 : 3 - (b1 + b2 + b3); ao.push(lvl);
            const s = f.shade * AO_LEVEL[lvl]; col.push(s, s, s);
          });
          if (ao[0] + ao[2] < ao[1] + ao[3]) idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
          else idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
      const mesh = new THREE.Mesh(g, worldMat); mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    }

    /* ================= 5. 렌더러·공용 재질 ================= */
    const stage = document.getElementById('stage');
    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'default' });
    renderer.domElement.addEventListener('webglcontextlost', event => { event.preventDefault(); window.BongplayMetaverseBoot.fail('화면을 그리는 기능이 중단됐어요. 다른 앱이나 탭을 닫고 다시 시도해 주세요.'); });
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    stage.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 1200);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.dampingFactor = 0.1; controls.enablePan = false;
    controls.minDistance = 16; controls.maxDistance = 170;
    controls.minPolarAngle = THREE.MathUtils.degToRad(15); controls.maxPolarAngle = THREE.MathUtils.degToRad(62);

    const curveU = { value: 0 }, focusU = { value: new THREE.Vector2() };
    function withCurve(material) {
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uCurve = curveU; shader.uniforms.uFocus = focusU;
        shader.vertexShader = 'uniform float uCurve; uniform vec2 uFocus;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
          { vec4 cw = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              cw = instanceMatrix * cw;
            #endif
            cw = modelMatrix * cw; vec2 dd = cw.xz - uFocus;
            mvPosition.xyz -= (viewMatrix * vec4(0.0, uCurve * dot(dd, dd), 0.0, 0.0)).xyz; gl_Position = projectionMatrix * mvPosition; }`);
      };
      return material;
    }
    const worldMat = withCurve(new THREE.MeshLambertMaterial({ map: atlasTex, vertexColors: true }));
    const lam = (color, extra = {}) => withCurve(new THREE.MeshLambertMaterial({ color, ...extra }));

    function addNets(map, tex, planes) {
      const netMat = withCurve(new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }));
      const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.4 });
      planes.forEach(({ w, h, pos, rot }) => {
        const g = new THREE.PlaneGeometry(w, h); const a = g.attributes.uv;
        for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * w, a.getY(i) * h);
        const m = new THREE.Mesh(g, netMat); m.position.set(...pos); m.rotation.set(...rot); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = depth; map.group.add(m);
      });
    }
    // 가로(x) 그물판 / 세로 그물판 도우미
    const netH = (x0, x1, z0, z1, y) => ({ w: x1 - x0, h: z1 - z0, pos: [(x0 + x1) / 2, y, (z0 + z1) / 2], rot: [-Math.PI / 2, 0, 0] });
    const netZ = (x0, x1, z, y0, y1) => ({ w: x1 - x0, h: y1 - y0, pos: [(x0 + x1) / 2, (y0 + y1) / 2, z], rot: [0, 0, 0] });
    const netX = (z0, z1, x, y0, y1) => ({ w: z1 - z0, h: y1 - y0, pos: [x, (y0 + y1) / 2, (z0 + z1) / 2], rot: [0, Math.PI / 2, 0] });

    /* ================= 6. 야외 맵 (조감도 기준) ================= */
    function buildOutdoor() {
      const W = 84, D = 80, H = 28, G = 2;
      const m = new VoxMap('야외', W, D, H, G); const R = rng(2026);
      // 지면 + 가장자리 숲 언덕
      for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
        m.set(x, 0, z, M.DIRT); m.set(x, 1, z, M.GRASS);
        const e = Math.min(x, z, W - 1 - x, D - 1 - z);
        if (e < 7) { const h = Math.max(0, Math.min(3, Math.floor((7 - e) * 0.42 + R() * 1.1))); if (h) { m.set(x, 1, z, M.DIRT); for (let y = 2; y < G + h - 1; y++) m.set(x, y, z, M.DIRT); m.set(x, G + h - 1, z, M.GRASS); } }
      }
      const flat = (x, z) => m.groundY(x, z) === G && m.get(x, 1, z) === M.GRASS;
      // 순환 도로 (남·동쪽을 감아 주차장으로)
      const road = new THREE.CatmullRomCurve3([[-3, 70], [18, 75], [42, 77], [64, 72], [77, 61], [80, 42], [78, 24], [70, 11], [60, 8]].map(([x, z]) => new THREE.Vector3(x, 0, z)));
      const rl = road.getLength();
      road.getSpacedPoints(1400).forEach((pt, i, arr) => {
        const s = (i / (arr.length - 1)) * rl;
        for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
          const x = Math.round(pt.x + dx), z = Math.round(pt.z + dz); if (!m.inB(x, 1, z)) continue;
          const d = Math.hypot(pt.x - x, pt.z - z); if (d > 2.4) continue;
          for (let y = 2; y < H; y++) m.set(x, y, z, 0);
          const cur = m.get(x, 1, z);
          if (d < 0.55 && Math.floor(s / 2) % 2 === 0) m.set(x, 1, z, M.ROADLINE); else if (cur !== M.ROADLINE) m.set(x, 1, z, M.ASPHALT);
        }
      });
      // 북쪽 주차장 + 차량
      for (let z = 2; z <= 15; z++) for (let x = 32; x <= 60; x++) { for (let y = 2; y < H; y++) m.set(x, y, z, 0); const stall = (z <= 6 || z >= 11); m.set(x, 1, z, stall && (x - 32) % 3 === 0 ? M.LINE : M.ASPHALT); }
      const carCols = [M.CARR, M.CARB, M.CARW, M.CARS, M.CARY, M.CARW];
      for (let sx = 33; sx <= 58; sx += 3) [[2, 5], [11, 14]].forEach(([z0, z1]) => { if (R() < .62) { const c = pick(R, carCols); m.box(sx, G, z0 + 1, sx + 1, G, z1 - 1, c); m.box(sx, G + 1, z0 + 2, sx + 1, G + 1, z1 - 2, M.CARGLASS); } });
      // 길
      const path = (x0, z0, x1, z1, mt = M.PATH) => { for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (flat(x, z) || m.get(x, 1, z) === M.PATH) m.set(x, 1, z, mt); };
      path(45, 15, 47, 23); path(24, 39, 28, 43); path(28, 41, 44, 43); path(58, 58, 62, 61); path(20, 43, 23, 58); path(62, 44, 64, 58);
      // 광장 탄성 바닥 (보라 바탕 + 파랑·하늘·분홍 무늬)
      const blobs = [[48, 30, 4, M.RUBB], [56, 38, 3.5, M.RUBC], [50, 50, 4.5, M.RUBM], [58, 55, 3, M.RUBB], [46, 42, 3, M.RUBC], [54, 26, 2.5, M.RUBM]];
      for (let z = 23; z <= 60; z++) for (let x = 44; x <= 62; x++) {
        if (!flat(x, z) && m.get(x, 1, z) !== M.PATH) continue;
        let mt = M.RUBP; for (const [bx, bz, br, bm] of blobs) if (Math.hypot(x - bx, z - bz) < br) mt = bm;
        m.set(x, 1, z, mt);
      }

      // ── 놀이동 외관 (흰 패널·초록 띠·무지개 벽화 지붕) ──
      const P = { x0: 8, z0: 20, x1: 44, z1: 38 }, wallTop = G + 6;
      m.box(P.x0, G, P.z0, P.x1, G, P.z1, M.STONE);
      m.box(P.x0 + 1, G + 1, P.z0 + 1, P.x1 - 1, wallTop, P.z1 - 1, M.PANELTOP);
      for (let y = G + 1; y <= wallTop; y++) {
        const ring = (x, z) => m.set(x, y, z, y === G + 1 ? M.PANELBAND : M.PANEL);
        for (let x = P.x0; x <= P.x1; x++) { ring(x, P.z0); ring(x, P.z1); }
        for (let z = P.z0; z <= P.z1; z++) { ring(P.x0, z); ring(P.x1, z); }
      }
      for (let x = P.x0 + 2; x < P.x1 - 1; x += 3) [G + 3, G + 4].forEach(y => { m.set(x, y, P.z0, M.PANELWIN); m.set(x, y, P.z1, M.PANELWIN); });
      for (let z = P.z0 + 2; z < P.z1 - 1; z += 3) [G + 3, G + 4].forEach(y => { m.set(P.x0, y, z, M.PANELWIN); m.set(P.x1, y, z, M.PANELWIN); });
      const DOOR = { x0: 25, x1: 27, z: P.z1 };
      for (let x = 22; x <= 30; x++) for (let y = G + 1; y <= G + 4; y++) m.set(x, y, P.z1, M.GLASS);
      for (let x = DOOR.x0; x <= DOOR.x1; x++) for (let y = G + 1; y <= G + 3; y++) m.set(x, y, P.z1, 0);   // 출입구 (걸어 들어감)
      for (let x = DOOR.x0; x <= DOOR.x1; x++) m.set(x, G, P.z1 + 1, M.DECK);
      for (let x = 21; x <= 31; x++) m.set(x, G + 5, P.z1, M.SIGN);
      // 벽화 지붕 (완만한 박공): 하늘 그라데이션 + 무지개 + 구름 + 나무
      const rcx = (P.x0 + P.x1) / 2 + 3, rcz = P.z1 + 12;
      const clouds = [[P.x0 + 5, P.z0 + 4, 2.6], [P.x0 + 19, P.z0 + 3, 2.2], [P.x1 - 6, P.z0 + 5, 2.8], [P.x0 + 11, P.z0 + 8, 1.8]];
      const mural = (x, z) => {
        for (const [cx, cz, cr] of clouds) if (Math.hypot((x - cx) * 0.7, z - cz) < cr) return M.CLOUD;
        for (let tx = P.x0 + 2; tx <= P.x1; tx += 5) { const dx = Math.abs(x - tx), row = (P.z1 + 1) - z; if (row >= 0 && row <= 4 && dx <= Math.max(0, 2 - Math.floor(row / 2))) return M.TREEP; }
        const r = Math.hypot(x - rcx, (z - rcz) * 1.15), band = Math.floor((r - 13) / 1.35);
        if (z < rcz && band >= 0 && band < 6) return RB[band];
        const v = (z - (P.z0 - 1)) / (P.z1 - P.z0 + 2);
        return v < 0.38 ? M.SKYD : v < 0.7 ? M.SKYM : M.SKYL;
      };
      for (let k = 0; ; k++) {
        const zlo = P.z0 - 1 + 3 * k, zhi = P.z1 + 1 - 3 * k; if (zlo > zhi) break;
        for (let z = zlo; z <= zhi; z++) for (let x = P.x0 - 1; x <= P.x1 + 1; x++) {
          const edge = z < zlo + 3 || z > zhi - 3, gable = (x === P.x0 - 1 || x === P.x1 + 1) && !edge;
          m.set(x, wallTop + 1 + k, z, gable ? M.PANEL : mural(x, z));
        }
      }
      m.doors.push({ x0: DOOR.x0, x1: DOOR.x1 + 1, z0: P.z1, z1: P.z1 + 0.6, to: 'hall', msg: '놀이동 실내로 들어갑니다' });
      m.hallExit = { x: 26.5, z: P.z1 + 2.5 };

      // ── 원형 무지개 파빌리온 (카페·휴게) ──
      const pc = { x: 70, z: 34, r: 6 };
      for (let z = pc.z - 9; z <= pc.z + 9; z++) for (let x = pc.x - 9; x <= pc.x + 9; x++) {
        const d = Math.hypot(x - pc.x, z - pc.z), ang = Math.atan2(z - pc.z, x - pc.x);
        if (d <= pc.r + 0.5) { m.set(x, 1, z, M.DECK); for (let y = 2; y < H; y++) m.set(x, y, z, 0); m.set(x, G, z, M.STONE); }
        if (d > pc.r - 0.5 && d <= pc.r + 0.5) for (let y = G + 1; y <= G + 4; y++) m.set(x, y, z, Math.abs(ang - Math.PI) < 0.35 && y <= G + 3 ? 0 : M.GLASS);
        for (let k = 0; k <= 7; k++) { const rr = pc.r + 1.5 - k; if (d <= rr) m.set(x, G + 5 + k, z, k === 7 ? M.CLOUD : RB[(Math.floor(((ang + Math.PI) / (2 * Math.PI)) * 12)) % 6]); }
      }
      // ── 사무동·매표소 (흰 소형 건물) ──
      const O = { x0: 64, z0: 58, x1: 72, z1: 64 };
      m.box(O.x0, G, O.z0, O.x1, G, O.z1, M.STONE); m.box(O.x0, G + 1, O.z0, O.x1, G + 4, O.z1, M.PLASTER);
      for (let x = O.x0 + 1; x < O.x1; x += 2) [G + 2, G + 3].forEach(y => m.set(x, y, O.z0, M.WINDOW));
      for (let y = G + 1; y <= G + 3; y++) m.set(O.x0 + 4, y, O.z0, M.DOOR);
      for (let k = 0; k < 4; k++) m.box(O.x0 - 1, G + 5 + k, O.z0 - 1 + k, O.x1 + 1, G + 5 + k, O.z1 + 1 - k, M.ROOFDK);
      // ── 원형 쉼터 (계단식 좌석) ──
      const ac = { x: 52, z: 67 };
      for (let z = ac.z - 7; z <= ac.z + 7; z++) for (let x = ac.x - 7; x <= ac.x + 7; x++) {
        const d = Math.hypot(x - ac.x, z - ac.z); if (d > 6.5) continue;
        for (let y = 2; y < H; y++) m.set(x, y, z, 0); m.set(x, 1, z, d < 2.6 ? M.DECK : M.PATH);
        if (z >= ac.z && d >= 3) for (let y = G; y < G + Math.floor(d - 2.5); y++) m.set(x, y, z, y === G + Math.floor(d - 2.5) - 1 ? M.WOOD : M.STONE);
      }

      // ── 네트챌린지 (파란 기둥 · 주황 그물, 숲속) ──
      const NX = [24, 30, 36], NZ = [46, 51, 56], NY = [G + 5.15, G + 8.6];
      for (let z = 45; z <= 57; z++) for (let x = 23; x <= 37; x++) { for (let y = 2; y < H; y++) m.set(x, y, z, 0); m.set(x, 1, z, M.RUBB); }
      NX.forEach(x => NZ.forEach(z => { m.box(x, G, z, x, G + 9, z, M.POLEB); m.box(x - 1, G + 4, z - 1, x + 1, G + 4, z + 1, M.DECK); m.set(x, G + 4, z, M.POLEB); }));
      m.box(23, G, 51, 23, G + 3, 51, M.WOOD);
      const nx0 = NX[0] + .5, nx1 = NX[2] + .5, nz0 = NZ[0] + .5, nz1 = NZ[2] + .5;
      addNets(m, netOrange, [netH(nx0, nx1, nz0, nz1, NY[0]), netH(nx0, nx1, nz0, nz1, NY[1]), netZ(nx0, nx1, nz0, G, G + 9.5), netZ(nx0, nx1, nz1, G, G + 9.5), netX(nz0, nz1, nx0, G, G + 9.5), netX(nz0, nz1, nx1, G, G + 9.5)]);

      // ── 짚코스터 (분홍 타워 → 보라 레일) ──
      const TW = { x0: 50, z0: 19, x1: 54, z1: 23, top: G + 8 };
      m.box(TW.x0, TW.top, TW.z0, TW.x1, TW.top, TW.z1, M.DECK);
      [[TW.x0, TW.z0], [TW.x1, TW.z0], [TW.x0, TW.z1], [TW.x1, TW.z1]].forEach(([x, z]) => { m.box(x, G, z, x, TW.top - 1, z, M.PINK); m.box(x, TW.top + 1, z, x, TW.top + 3, z, M.PINK); });
      for (let k = 0; k < 3; k++) m.box(TW.x0 - 1 + k, TW.top + 4 + k, TW.z0 - 1 + k, TW.x1 + 1 - k, TW.top + 4 + k, TW.z1 + 1 - k, RB[(k * 2) % 6]);
      for (let s = 0; s < 6; s++) m.box(TW.x0 - 1, G + s, TW.z1 + 1 + (5 - s), TW.x0, G + s, TW.z1 + 1 + (5 - s), M.DECK);   // 계단
      const railPts = [[52.5, TW.top + 1.2, 23.5], [58, TW.top + 0.6, 28.5], [60, TW.top - 0.4, 40.5], [55, G + 5.8, 47.5], [47.5, G + 4.9, 44.5], [44.8, G + 4.0, 51.5], [50, G + 3.2, 57.5], [57.5, G + 2.8, 59.5]].map(([x, y, z]) => new THREE.Vector3(x, y, z));
      const railCurve = new THREE.CatmullRomCurve3(railPts, false, 'catmullrom', 0.5);
      m.box(56, G, 57, 60, G, 61, M.DECK);
      {
        const up = new THREE.Vector3(0, 1, 0), N = 700, pts = railCurve.getSpacedPoints(N);
        const side = (i) => new THREE.Vector3().crossVectors(railCurve.getTangentAt(i / N), up).normalize();
        const off = (d) => new THREE.CatmullRomCurve3(pts.map((p, i) => p.clone().addScaledVector(side(i), d)));
        [-0.32, 0.32].forEach(d => { const t = new THREE.Mesh(new THREE.TubeGeometry(off(d), 900, 0.085, 6, false), lam('#c084fc')); t.castShadow = true; m.group.add(t); });
        const spine = new THREE.Mesh(new THREE.TubeGeometry(off(0), 900, 0.13, 6, false), lam('#7e22ce')); spine.position.y = -0.22; spine.castShadow = true; m.group.add(spine);
        const q = new THREE.Quaternion(), mtx = new THREE.Matrix4(), look = new THREE.Matrix4();
        const tieN = Math.floor(railCurve.getLength() / 0.7), ties = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.07, 0.16), lam('#581c87'), tieN);
        for (let i = 0; i < tieN; i++) { const u = (i + .5) / tieN, p = railCurve.getPointAt(u); look.lookAt(new THREE.Vector3(), railCurve.getTangentAt(u), up); q.setFromRotationMatrix(look); mtx.compose(p.clone().add(new THREE.Vector3(0, -.1, 0)), q, new THREE.Vector3(1, 1, 1)); ties.setMatrixAt(i, mtx); }
        const poleN = Math.floor(railCurve.getLength() / 3.5), pg = new THREE.BoxGeometry(0.36, 1, 0.36); pg.translate(0, .5, 0);
        const poles = new THREE.InstancedMesh(pg, lam('#f472b6'), poleN), caps = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 0.16, 0.3), lam('#db2777'), poleN);
        for (let i = 0; i < poleN; i++) { const u = (i + .5) / poleN, p = railCurve.getPointAt(u), g = m.groundY(p.x, p.z) > p.y ? G : m.groundY(p.x, p.z); mtx.compose(new THREE.Vector3(p.x, g, p.z), new THREE.Quaternion(), new THREE.Vector3(1, Math.max(.2, p.y - .3 - g), 1)); poles.setMatrixAt(i, mtx); look.lookAt(new THREE.Vector3(), railCurve.getTangentAt(u), up); q.setFromRotationMatrix(look); mtx.compose(new THREE.Vector3(p.x, p.y - .3, p.z), q, new THREE.Vector3(1, 1, 1)); caps.setMatrixAt(i, mtx); }
        ties.castShadow = poles.castShadow = caps.castShadow = true; m.group.add(ties, poles, caps);
        const cart = new THREE.Group();
        const box = (w, h, d, c, y, z = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(c)); b.position.set(0, y, z); b.castShadow = true; cart.add(b); };
        box(.9, .35, 1.3, '#facc15', .35); box(.8, .5, .25, '#ffffff', .75, -.5); box(.95, .12, 1.35, '#374151', .12);
        m.group.add(cart);
        let ct = 0, dir = 1;
        m.updaters.push((dt) => { ct += dt * .045 * dir; if (ct > 1) { ct = 1; dir = -1; } if (ct < 0) { ct = 0; dir = 1; } const p = railCurve.getPointAt(ct), t = railCurve.getTangentAt(ct); cart.position.set(p.x, p.y + .05, p.z); cart.lookAt(p.x + t.x, p.y + .05 + t.y, p.z + t.z); });
      }

      // ── 숲 ──
      const nearRoad = (x, z) => { for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { const v = m.get(x + dx, 1, z + dz); if (v === M.ASPHALT || v === M.ROADLINE || v === M.LINE) return true; } return false; };
      const free = (x, z) => { if (!m.inB(x, 1, z) || nearRoad(x, z)) return false; const g = m.groundY(x, z); return m.get(x, g - 1, z) === M.GRASS && !m.solid(x, g, z); };
      const pine = (x, z) => { if (!free(x, z)) return; const g = m.groundY(x, z), hh = 6 + Math.floor(R() * 3); m.box(x, g, z, x, g + 1, z, M.TRUNK); for (let k = 0; k < hh - 2; k++) { const y = g + 2 + k, rad = Math.max(0, 2.5 - k * .55); for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) if (dx * dx + dz * dz <= rad * rad + .3 && !m.solid(x + dx, y, z + dz)) m.set(x + dx, y, z + dz, M.PINE); } m.set(x, g + hh, z, M.PINE); };
      const round = (x, z, leaf = M.LEAF) => { if (!free(x, z)) return; const g = m.groundY(x, z); m.box(x, g, z, x, g + 2, z, M.TRUNK); for (let dy = -2; dy <= 2; dy++) for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) { if (dx * dx + dz * dz + dy * dy * 1.6 <= 6 + R() * 1.6 && !m.solid(x + dx, g + 4 + dy, z + dz)) m.set(x + dx, g + 4 + dy, z + dz, leaf); } };
      for (let i = 0; i < 1400; i++) { const x = Math.floor(R() * W), z = Math.floor(R() * D), e = Math.min(x, z, W - 1 - x, D - 1 - z); if (e < 6 && R() < .5) (R() < .55 ? pine : round)(x, z); }
      [[18, 44], [38, 47], [18, 58], [40, 57], [14, 50], [30, 62], [6, 30], [4, 16], [12, 12], [26, 14], [64, 18], [76, 48], [62, 48], [40, 64], [72, 70]].forEach(([x, z], i) => (i % 3 === 0 ? pine : round)(x, z, i % 4 === 0 ? M.APPLE : M.LEAF));
      for (let i = 0; i < 380; i++) { const x = Math.floor(R() * W), z = Math.floor(R() * D); if (flat(x, z) && !m.solid(x, G, z)) m.set(x, 1, z, M.FLOWER); }
      [[48, 60], [44, 36], [60, 46]].forEach(([x, z]) => m.set(x, G, z, M.BENCH));

      m.group.add(buildMesh(m));
      m.spawn = { x: 46.5, z: 17.5 };
      m.labels = [['놀이동 · 실내놀이시설', 26, G + 17, 29], ['▶ 입구 (들어가기)', 26.5, G + 5, P.z1 + 1, 'door'], ['카페 · 휴게 파빌리온', pc.x, G + 15, pc.z], ['짚코스터', 52, TW.top + 9, 21], ['네트챌린지', 30, G + 12, 51], ['사무동 · 매표소', 68, G + 11, 61], ['주차장', 46, 5, 8], ['원형 쉼터', ac.x, 7, ac.z]];
      m.npcRoutes = [
        { y: G, route: [[46, 18], [46, 26], [52, 32], [50, 42], [46, 34]], look: 0 },
        { y: G, route: [[26, 41], [42, 42], [47, 46], [42, 42]], look: 1 },
        { y: G, route: [[48, 52], [57, 54], [58, 46], [50, 47]], look: 2 },
        { y: G, route: [[60, 57], [63, 50], [58, 55]], look: 3 },
        { y: G, route: [[35, 8], [57, 8], [57, 9], [35, 9]], look: 4 },
        { y: G, route: [[28, 48], [34, 48], [34, 54], [28, 54]], look: 5 }
      ];
      m.light = null;
      return m;
    }

    /* ================= 7. 실내 맵: 놀이동 (실내 사진 기준) ================= */
    function buildHall() {
      const W = 38, D = 24, H = 12, G = 1;
      const m = new VoxMap('놀이동 실내', W, D, H, G);
      // 체크 퍼즐 매트 바닥 (2칸 단위 체크)
      for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) m.set(x, 0, z, ((Math.floor(x / 2) + Math.floor(z / 2)) % 2) ? M.FOAMD : M.FOAML);
      // 벽: 북·동·서는 전체 높이 (높은 창), 남쪽은 카메라 쪽이라 한 칸만 (들여다보이게)
      for (let y = 1; y <= 7; y++) {
        for (let x = 0; x < W; x++) m.set(x, y, 0, (y === 5 || y === 6) && x % 4 === 2 ? M.WHITEWIN : M.WHITEWALL);
        for (let z = 0; z < D; z++) { m.set(0, y, z, (y === 5 || y === 6) && z % 4 === 2 ? M.WHITEWIN : M.WHITEWALL); m.set(W - 1, y, z, (y === 5 || y === 6) && z % 4 === 2 ? M.WHITEWIN : M.WHITEWALL); }
      }
      for (let x = 0; x < W; x++) m.set(x, 1, D - 1, M.PANELBAND);
      for (let x = 0; x < W; x++) m.set(x, 1, 0, M.PANELBAND);
      const EXIT = { x0: 18, x1: 20 };
      for (let x = EXIT.x0; x <= EXIT.x1; x++) m.set(x, 1, D - 1, 0);
      m.doors.push({ x0: EXIT.x0, x1: EXIT.x1 + 1, z0: D - 1, z1: D, to: 'outdoor', msg: '야외로 나갑니다' });
      m.spawn = { x: 19.5, z: D - 3.2 };

      // ── 소프트플레이 (흰 프레임 · 흰 그물 · 3층 쿠션) ──
      const SP = { x0: 1, z0: 1, x1: 13, z1: 12 };
      m.box(SP.x0, 1, SP.z0 + 8, SP.x0 + 3, 1, SP.z1 - 1, M.PADG);                               // 1층 쿠션
      m.box(SP.x0, 3, SP.z0, SP.x1, 3, SP.z0 + 7, M.PADO);                                       // 2층 발판 (서 있는 높이 4)
      m.box(SP.x0, 5, SP.z0, SP.x0 + 5, 5, SP.z0 + 3, M.PADB);                                   // 3층 발판 (높이 6)
      for (let dz = 0; dz < 3; dz++) m.box(10, 1, SP.z0 + 10 - dz, 11, 1 + dz, SP.z0 + 10 - dz, M.PADG);   // 1→2층 계단
      m.box(SP.x0 + 6, 4, SP.z0 + 1, SP.x0 + 6, 4, SP.z0 + 2, M.PADY);                            // 2→3층 디딤
      for (const x of [SP.x0, 5, 9, SP.x1]) for (const z of [SP.z0, 5, 8, SP.z1]) m.box(x, 1, z, x, 7, z, M.WFRAME);
      for (let x = SP.x0; x <= SP.x1; x++) { m.set(x, 7, SP.z0, M.WFRAME); m.set(x, 7, SP.z1, M.WFRAME); }
      for (let z = SP.z0; z <= SP.z1; z++) { m.set(SP.x0, 7, z, M.WFRAME); m.set(SP.x1, 7, z, M.WFRAME); }
      m.set(10, 1, SP.z1, 0); m.set(11, 1, SP.z1, 0); m.set(10, 2, SP.z1, 0); m.set(11, 2, SP.z1, 0);   // 입구
      addNets(m, netWhite, [
        netZ(SP.x0 + .02, 9.9, SP.z1 + .98, 1, 7.5), netZ(12.1, SP.x1 + .98, SP.z1 + .98, 1, 7.5),
        netX(SP.z0 + .02, SP.z1 + .98, SP.x1 + .98, 1, 7.5), netZ(SP.x0 + .02, SP.x1 + .98, SP.z0 + 8.98, 4, 7.5),
        netH(SP.x0 + .02, SP.x1 + .98, SP.z0 + .02, SP.z1 + .98, 7.6)
      ]);
      // 미끄럼틀 (3층 → 바닥, 장식)
      { const s = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.18, 7.6), lam('#facc15')); s.position.set(14.2, 3.5, 3); s.rotation.x = 0; s.rotation.z = 0; s.rotation.y = 0; s.geometry.rotateX(-0.72); s.castShadow = true; m.group.add(s);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 7.6), lam('#f59e0b')); rail.geometry.rotateX(-0.72); rail.position.set(14.85, 3.75, 3); m.group.add(rail); const rail2 = rail.clone(); rail2.position.x = 13.55; m.group.add(rail2); }

      // ── 닌자 코스 (검은 철골 · 링 · 그네 의자) ──
      {
        const k = lam('#1f2937'), q = new THREE.Quaternion(), mtx = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
        const posts = [[20, 3], [26, 3], [32, 3], [20, 9], [26, 9], [32, 9]];
        const pg = new THREE.BoxGeometry(0.22, 4.2, 0.22); pg.translate(0, 2.1, 0);
        const pm = new THREE.InstancedMesh(pg, k, posts.length);
        posts.forEach(([x, z], i) => { mtx.compose(new THREE.Vector3(x, 1, z), q, one); pm.setMatrixAt(i, mtx); });
        const beams = [[26, 3, 12.2, 0], [26, 9, 12.2, 0], [20, 6, 6.2, Math.PI / 2], [26, 6, 6.2, Math.PI / 2], [32, 6, 6.2, Math.PI / 2]];
        const bm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.22, 0.22), k, beams.length);
        beams.forEach(([x, z, len, ry], i) => { mtx.compose(new THREE.Vector3(x, 5.2, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(len, 1, 1)); bm.setMatrixAt(i, mtx); });
        const rings = [], ringGeo = new THREE.TorusGeometry(0.34, 0.06, 6, 16);
        for (let x = 21; x <= 31; x += 1.5) rings.push([x, 3]);
        for (let z = 4.5; z <= 8; z += 1.5) rings.push([26, z]);
        const rm = new THREE.InstancedMesh(ringGeo, lam('#111827'), rings.length);
        const rope = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.025, 0.025, 1.2, 4), lam('#374151'), rings.length);
        rings.forEach(([x, z], i) => { mtx.compose(new THREE.Vector3(x, 3.95, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2 * (i % 2), 0)), one); rm.setMatrixAt(i, mtx); mtx.compose(new THREE.Vector3(x, 4.6, z), q, one); rope.setMatrixAt(i, mtx); });
        // 원형 디딤 의자 (그네)
        const seats = []; for (let x = 21.5; x <= 31; x += 2) seats.push([x, 9]);
        const sm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.42, 0.42, 0.16, 16), lam('#9ca3af'), seats.length);
        seats.forEach(([x, z], i) => { mtx.compose(new THREE.Vector3(x, 1.9, z), q, one); sm.setMatrixAt(i, mtx); });
        [pm, bm, rm, sm].forEach(o => { o.castShadow = true; o.receiveShadow = true; m.group.add(o); }); m.group.add(rope);
        // 바닥 디딤돌
        const stools = []; for (let i = 0; i < 7; i++) stools.push([19 + i * 2.1, 11.6 + (i % 2) * 0.8]);
        const st = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.45, 0.5, 0.45, 14), lam('#6b7280'), stools.length);
        stools.forEach(([x, z], i) => { mtx.compose(new THREE.Vector3(x, 1.22, z), q, one); st.setMatrixAt(i, mtx); }); st.castShadow = true; m.group.add(st);
      }
      // ── 원형 트램펄린 (노랑·파랑·주황·하늘) ──
      [[18, 17, '#facc15'], [23, 18.5, '#3b82f6'], [28, 17, '#f59e0b'], [33, 18.5, '#22d3ee']].forEach(([x, z, c]) => {
        const d = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.18, 28), lam(c)); d.position.set(x, 1.09, z); d.receiveShadow = true; m.group.add(d);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.1, 6, 28), lam('#e5e7eb')); rim.rotation.x = Math.PI / 2; rim.position.set(x, 1.18, z); m.group.add(rim);
        m.bouncers.push({ x, z, r: 1.6 });
      });
      // ── 입구 카운터 · 사물함 · 보호자 벤치 · 쿠션 블록 ──
      m.box(24, 1, 20, 28, 2, 20, M.WOOD); m.box(24, 3, 20, 28, 3, 20, M.DECK);
      m.box(W - 2, 1, 14, W - 2, 3, 21, M.LOCKER);
      m.box(2, 1, D - 3, 9, 1, D - 3, M.BENCH); m.box(28, 1, D - 3, 34, 1, D - 3, M.BENCH);
      m.box(14, 1, 11, 15, 1, 12, M.PADG); m.box(14, 1, 13, 14, 2, 13, M.PADR); m.box(35, 1, 2, 36, 1, 4, M.PADO);

      m.group.add(buildMesh(m));
      m.labels = [['소프트플레이', 7, 9.5, 6.5], ['닌자 코스', 26, 6.8, 6], ['트램펄린', 25.5, 3.4, 17.5], ['◀ 출구 (야외로)', 19.5, 3, D - 0.5, 'door'], ['안내 카운터', 26, 4.8, 20]];
      m.npcRoutes = [
        { y: 1, route: [[16, 16], [34, 16], [34, 20], [16, 20]], look: 6 },
        { y: 1, route: [[19, 11], [33, 11], [33, 12], [19, 12]], look: 7 },
        { y: 4, route: [[7, 6], [12, 6], [12, 7], [7, 7]], look: 8 },
        { y: 1, route: [[4, 15], [12, 15], [12, 17], [4, 17]], look: 9 }
      ];
      m.light = { sky: '#e9eef5', sun: '#ffffff', si: 1.8, hs: '#ffffff', hg: '#cbd5e1', hi: 1.9, dir: [0.25, 1, 0.35] };
      return m;
    }

    /* ================= 8. 사람 (도트 캐릭터) =================
       참고한 느낌: 게임보이 1세대 오버월드 캐릭터
         · 머리가 몸보다 큰 2등신 (16px 중 머리 8px)
         · 앞·뒤·옆 그림이 따로 있어 위로 걸으면 뒤통수가 보인다
         · 굵은 1px 외곽선 + 색 블록 3~4개 (모자·머리·얼굴·옷·바지·신발)
       도안 문자: C 모자 / D 모자챙 / H 머리 / S 피부 / E 눈 / T 상의 / P 바지 / O 신발 / . 투명 */
    const SPRITE = {
      down: [
        '................',
        '.....CCCCCC.....',
        '....CCCCCCCC....',
        '....DDDDDDDD....',
        '....HSSSSSSH....',
        '....HSESSESH....',
        '....HSSSSSSH....',
        '.....SSSSSS.....',
        '...TTTTTTTTTT...',
        '..STTTTTTTTTTS..',
        '..STTTTTTTTTTS..',
        '...UUUUUUUUUU...',
        '....PPP..PPP....',
        '....PPP..PPP....',
        '....PPP..PPP....',
        '....OOO..OOO....'
      ],
      up: [
        '................',
        '.....CCCCCC.....',
        '....CCCCCCCC....',
        '....CCCCCCCC....',
        '....HHHHHHHH....',
        '....HHHHHHHH....',
        '....HHHHHHHH....',
        '.....HHHHHH.....',
        '...TTTTTTTTTT...',
        '..STTTTTTTTTTS..',
        '..STTTTTTTTTTS..',
        '...UUUUUUUUUU...',
        '....PPP..PPP....',
        '....PPP..PPP....',
        '....PPP..PPP....',
        '....OOO..OOO....'
      ],
      side: [
        '................',
        '.....CCCCCC.....',
        '....CCCCCCCCD...',
        '....HCCCCCCDD...',
        '....HSSSSSSS....',
        '....HSSSSESS....',
        '....HSSSSSSS....',
        '.....SSSSSS.....',
        '....TTTTTTTT....',
        '....TTTTTTTTS...',
        '....TTTTTTTTS...',
        '....UUUUUUUU....',
        '.....PPPPPP.....',
        '.....PPPPPP.....',
        '.....PPPPPP.....',
        '.....OOOOO......'
      ]
    };
    // 두 번째 걸음(다리 벌림) — 해당 행만 갈아끼움
    const SPRITE_STEP = {
      down: { 13: '...PPP....PPP...', 14: '...PPP....PPP...', 15: '...OOO....OOO...' },
      up: { 13: '...PPP....PPP...', 14: '...PPP....PPP...', 15: '...OOO....OOO...' },
      side: { 12: '....PPPPPP......', 13: '...PPP..PPP.....', 14: '..PPP....PPP....', 15: '..OOO.....OOO...' }
    };
    const FRAME_ORDER = ['down', 'down', 'up', 'up', 'side', 'side'];   // 0,1 앞 / 2,3 뒤 / 4,5 옆
    const DIR_BASE = { down: 0, up: 2, side: 4 };
    const FRAMES = FRAME_ORDER.length;

    function personTexture(sp) {
      const cap = sp.cap || sp.hair;
      const dark = (hex, f = 0.62) => { const n = parseInt(hex.slice(1), 16); const v = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(c => Math.round(c * f)); return '#' + v.map(c => c.toString(16).padStart(2, '0')).join(''); };
      const COLORS = { C: cap, D: dark(cap), H: sp.hair, S: sp.skin, E: '#1b1f2a', T: sp.shirt, U: dark(sp.shirt, 0.72), P: sp.pants, O: '#151a24' };
      const c = document.createElement('canvas'); c.width = 16 * FRAMES; c.height = 16;
      const g = c.getContext('2d');

      FRAME_ORDER.forEach((dir, i) => {
        const rows = SPRITE[dir].slice();
        if (i % 2 === 1) Object.entries(SPRITE_STEP[dir]).forEach(([y, row]) => { rows[Number(y)] = row; });
        const ox = i * 16;
        rows.forEach((row, y) => {
          for (let x = 0; x < 16; x++) {
            const ch = row[x]; if (!ch || ch === '.') continue;
            g.fillStyle = COLORS[ch] || '#ffffff'; g.fillRect(ox + x, y, 1, 1);
          }
        });
      });

      // 1px 외곽선 (배경에서 또렷하게 — 프레임 경계는 넘지 않음)
      const W = c.width, img = g.getImageData(0, 0, W, 16), d = img.data, out = new Uint8ClampedArray(d);
      for (let y = 0; y < 16; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4; if (d[i + 3]) continue;
        const touch = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
          const xx = x + dx, yy = y + dy;
          return xx >= 0 && yy >= 0 && xx < W && yy < 16 && ((xx / 16) | 0) === ((x / 16) | 0) && d[(yy * W + xx) * 4 + 3];
        });
        if (touch) { out[i] = 16; out[i + 1] = 20; out[i + 2] = 28; out[i + 3] = 255; }
      }
      g.putImageData(new ImageData(out, W, 16), 0, 0);

      const t = new THREE.CanvasTexture(c);
      t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
      t.repeat.set(1 / FRAMES, 1);
      return t;
    }
    const LOOKS = [
      { skin: '#f6cba4', hair: '#3b2a20', shirt: '#e2574c', pants: '#374a7a', cap: '#e11d48' },
      { skin: '#f6cba4', hair: '#1f2430', shirt: '#f2c14e', pants: '#3b82f6', kid: true },
      { skin: '#ecbb92', hair: '#6b4226', shirt: '#22c55e', pants: '#1f2937', kid: true, cap: '#facc15' },
      { skin: '#f6cba4', hair: '#2a1f18', shirt: '#8b5cf6', pants: '#4b5563' },
      { skin: '#f0c39a', hair: '#c68642', shirt: '#0ea5e9', pants: '#334155', cap: '#0284c7' },
      { skin: '#ecbb92', hair: '#1f2430', shirt: '#f97316', pants: '#1e3a8a', kid: true },
      { skin: '#f6cba4', hair: '#3b2a20', shirt: '#ec4899', pants: '#374151', kid: true, cap: '#f472b6' },
      { skin: '#f0c39a', hair: '#6b4226', shirt: '#14b8a6', pants: '#1f2937', kid: true },
      { skin: '#ecbb92', hair: '#1f2430', shirt: '#facc15', pants: '#7c3aed', kid: true, cap: '#a855f7' },
      { skin: '#f6cba4', hair: '#2a1f18', shirt: '#ffffff', pants: '#1d4ed8' }
    ];
    function makePerson(sp) {
      const tex = personTexture(sp), geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0);
      const mesh = new THREE.Mesh(geo, withCurve(new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide })));
      mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
      mesh.castShadow = true;
      const s = sp.kid ? 1.35 : 1.75;
      mesh.scale.set(s, s, 1); mesh.rotation.order = 'YXZ';
      return { mesh, tex, size: s, dir: 'down', flip: 1 };
    }
    /* 카메라를 향해 세우고(발이 축), 이동 방향에 맞는 앞·뒤·옆 그림을 고른다.
       카메라가 돌아가도 "화면 기준"으로 판단하므로 어느 각도에서나 자연스럽다. */
    const faceCamera = (p, moveX, moveZ, sph, camFwd, camRight, now, moving) => {
      p.mesh.rotation.set(-(Math.PI / 2 - sph.phi), sph.theta, 0);
      if (moving) {
        const away = moveX * camFwd.x + moveZ * camFwd.z;     // + : 카메라에서 멀어짐 → 뒤통수
        const side = moveX * camRight.x + moveZ * camRight.z; // + : 화면 오른쪽
        if (Math.abs(away) >= Math.abs(side)) p.dir = away > 0 ? 'up' : 'down';
        else { p.dir = 'side'; p.flip = side < 0 ? -1 : 1; }
      }
      p.mesh.scale.x = p.size * (p.dir === 'side' ? p.flip : 1);
      const step = moving ? (Math.floor(now * 6) % 2) : 0;
      p.tex.offset.x = (DIR_BASE[p.dir] + step) / FRAMES;
    };

    /* ================= 9. 조명·후처리 ================= */
    const hemi = new THREE.HemisphereLight('#d8ecff', '#6f8f52', 1.15), sun = new THREE.DirectionalLight('#fff4de', 2.5);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 260 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; scene.add(hemi, sun, sun.target);
    const TIMES = {
      day: { sky: '#bfe3ff', fog: '#cfe9ff', sun: '#fff4de', si: 2.5, hs: '#d8ecff', hg: '#6f8f52', hi: 1.15, dir: [0.55, 0.72, 0.42] },
      dusk: { sky: '#f7c9a3', fog: '#f3cfae', sun: '#ffb27a', si: 2.2, hs: '#ffd9b8', hg: '#6b5a4a', hi: 0.95, dir: [0.8, 0.32, 0.5] }
    };
    let timeKey = 'day';
    function applyLight(t) {
      scene.background = new THREE.Color(t.sky); scene.fog = t.fog ? new THREE.Fog(t.fog, 220, 520) : null;
      sun.color.set(t.sun); sun.intensity = t.si; hemi.color.set(t.hs); hemi.groundColor.set(t.hg); hemi.intensity = t.hi;
      sun.userData.dir = new THREE.Vector3(...t.dir).normalize();
    }
    const TiltShader = {
      uniforms: { tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uDir: { value: new THREE.Vector2(1, 0) }, uBand: { value: .14 }, uRamp: { value: .3 }, uSpread: { value: 0 }, uSat: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uRes; uniform vec2 uDir; uniform float uBand, uRamp, uSpread, uSat; varying vec2 vUv;
        void main(){ float f = smoothstep(uBand, uBand + uRamp, abs(vUv.y - 0.5)); vec2 o = uDir * f * uSpread / uRes;
          vec4 c = texture2D(tDiffuse, vUv) * 0.2270270;
          c += (texture2D(tDiffuse, vUv + o * 1.3846154) + texture2D(tDiffuse, vUv - o * 1.3846154)) * 0.3162162;
          c += (texture2D(tDiffuse, vUv + o * 3.2307692) + texture2D(tDiffuse, vUv - o * 3.2307692)) * 0.0702703;
          if (uSat > 0.0) { float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)); c.rgb = mix(vec3(l), c.rgb, 1.0 + uSat); }
          gl_FragColor = c; }`
    };
    const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
    const tiltH = new ShaderPass(TiltShader), tiltV = new ShaderPass(TiltShader); tiltV.uniforms.uDir.value.set(0, 1);
    composer.addPass(tiltH); composer.addPass(tiltV); composer.addPass(new OutputPass());
    const TILT = [null, { band: .16, ramp: .32, spread: 2.4 }, { band: .10, ramp: .3, spread: 4 }];
    function setTilt(l) { const t = TILT[l]; [tiltH, tiltV].forEach(p => { p.enabled = !!t; if (t) Object.assign(p.uniforms.uBand, { value: t.band }), Object.assign(p.uniforms.uRamp, { value: t.ramp }), Object.assign(p.uniforms.uSpread, { value: t.spread }); }); tiltV.uniforms.uSat.value = t ? .18 : 0; }
    setTilt(1);
    let aaScale = 1;
    function resize() {
      const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, 2) * aaScale;
      renderer.setPixelRatio(pr); renderer.setSize(w, h); composer.setPixelRatio(pr); composer.setSize(w, h);
      camera.aspect = w / h; camera.updateProjectionMatrix(); [tiltH, tiltV].forEach(p => p.uniforms.uRes.value.set(w * pr, h * pr));
    }
    addEventListener('resize', resize);
    function setPitch(deg) {
      const off = camera.position.clone().sub(controls.target), sph = new THREE.Spherical().setFromVector3(off);
      sph.phi = THREE.MathUtils.clamp(THREE.MathUtils.degToRad(90 - deg), controls.minPolarAngle, controls.maxPolarAngle);
      camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(sph));
    }

    /* ================= 10. 맵 전환·플레이어 ================= */
    const MAPS = { outdoor: buildOutdoor(), hall: buildHall() };
    Object.values(MAPS).forEach(mp => {
      mp.npcs = mp.npcRoutes.map((nr, i) => { const p = makePerson(LOOKS[nr.look % LOOKS.length]); mp.group.add(p.mesh); return { ...p, route: nr.route, y: nr.y, seg: 0, t: 0, phase: i * .37 }; });
    });
    const player = makePerson({ skin: '#f3c9a0', hair: '#2a1f18', shirt: '#2563eb', pants: '#1f2937', cap: '#e11d48', kid: false });
    player.pos = new THREE.Vector3(); player.y = 2; player.drawY = 2;
    let cur = null;
    const labelsBox = document.getElementById('labels'); let labelEls = [], showLabels = true;
    const meLabel = document.createElement('div'); meLabel.className = 'label me'; meLabel.textContent = '나';

    function enterMap(key, at) {
      if (cur) scene.remove(cur.group);
      cur = MAPS[key]; scene.add(cur.group); cur.group.add(player.mesh);
      const s = at || cur.spawn; player.pos.set(s.x, 0, s.z); player.y = cur.standY(s.x, s.z, cur.H - 3) ?? cur.G; player.drawY = player.y;
      applyLight(cur.light || TIMES[timeKey]);
      document.getElementById('placeName').textContent = cur.name;
      labelsBox.innerHTML = ''; labelEls = cur.labels.map(([text, x, y, z, cls]) => { const el = document.createElement('div'); el.className = 'label' + (cls ? ' ' + cls : ''); el.textContent = text; labelsBox.appendChild(el); return { el, p: new THREE.Vector3(x, y, z) }; });
      labelsBox.appendChild(meLabel);
      controls.target.set(player.pos.x, player.y + 0.8, player.pos.z);
      const dist = key === 'hall' ? 34 : 58;
      camera.position.copy(controls.target).add(new THREE.Vector3(0, 0, dist)); setPitch(key === 'hall' ? 55 : 50);
      document.querySelectorAll('#gPitch button').forEach(b => b.classList.toggle('on', Number(b.dataset.v) === (key === 'hall' ? 50 : 50)));
      controls.update();
    }
    let switching = false;
    function travel(door) {
      if (switching) return; switching = true;
      const fade = document.getElementById('fade'); fade.style.opacity = 1;
      setTimeout(() => {
        if (door.to === 'hall') enterMap('hall');
        else enterMap('outdoor', MAPS.outdoor.hallExit);
        toast(door.to === 'hall' ? '놀이동 실내에 들어왔어요 · 소프트플레이 계단으로 2·3층에 올라가 보세요' : '야외로 나왔어요');
        fade.style.opacity = 0; setTimeout(() => { switching = false; }, 400);
      }, 300);
    }
    function toast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.style.opacity = 1; clearTimeout(t._h); t._h = setTimeout(() => { t.style.opacity = 0; }, 2600); }

    /* ---- 입력: 키보드 + 조이스틱 ---- */
    const keys = new Set();
    addEventListener('keydown', e => { if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault(); keys.add(e.key.toLowerCase()); });
    addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
    const joy = document.getElementById('joy'), knob = joy.querySelector('i'); const joyV = { x: 0, y: 0 };
    if (matchMedia('(pointer: coarse)').matches) joy.style.display = 'block';
    let joyId = null;
    const joyMove = (e) => { const r = joy.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let dx = e.clientX - cx, dy = e.clientY - cy; const L = Math.hypot(dx, dy), max = r.width / 2 - 20; if (L > max) { dx *= max / L; dy *= max / L; } knob.style.transform = `translate(${dx}px, ${dy}px)`; joyV.x = dx / max; joyV.y = dy / max; };
    joy.addEventListener('pointerdown', e => { joyId = e.pointerId; joy.setPointerCapture(joyId); joyMove(e); });
    joy.addEventListener('pointermove', e => { if (e.pointerId === joyId) joyMove(e); });
    const joyEnd = e => { if (e.pointerId !== joyId) return; joyId = null; joyV.x = joyV.y = 0; knob.style.transform = ''; };
    joy.addEventListener('pointerup', joyEnd); joy.addEventListener('pointercancel', joyEnd);

    function tryMove(nx, nz) {
      // 몸 반지름만큼 앞쪽도 확인 (벽에 파묻히지 않게)
      const y = cur.standY(nx, nz, player.y);
      if (y === null || y - player.y > 1.01) return false;
      player.pos.x = nx; player.pos.z = nz; player.y = y; return true;
    }

    /* ================= 11. 루프 ================= */
    const clock = new THREE.Clock();
    let simTime = 0;
    function frame(stepDt) {
      const dt = stepDt ?? Math.min(clock.getDelta(), 0.05); simTime += dt; const now = simTime;
      // 이동 방향 (카메라 기준)
      let ix = 0, iz = 0;
      if (keys.has('w') || keys.has('arrowup')) iz -= 1; if (keys.has('s') || keys.has('arrowdown')) iz += 1;
      if (keys.has('a') || keys.has('arrowleft')) ix -= 1; if (keys.has('d') || keys.has('arrowright')) ix += 1;
      ix += joyV.x; iz += joyV.y;
      const fwd = controls.target.clone().sub(camera.position); fwd.y = 0; fwd.normalize();
      const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
      let mx = right.x * ix - fwd.x * iz, mz = right.z * ix - fwd.z * iz; const ml = Math.hypot(mx, mz);
      const moving = ml > 0.1 && !switching;
      if (moving) {
        mx /= Math.max(1, ml); mz /= Math.max(1, ml);
        const sp = (cur === MAPS.hall ? 4.2 : 6.0) * dt, pr = 0.3;
        const px = player.pos.x, pz = player.pos.z;
        const okX = cur.standY(px + mx * sp + Math.sign(mx) * pr, pz, player.y); if (okX !== null && okX - player.y <= 1.01) tryMove(px + mx * sp, pz);
        const okZ = cur.standY(player.pos.x, pz + mz * sp + Math.sign(mz) * pr, player.y); if (okZ !== null && okZ - player.y <= 1.01) tryMove(player.pos.x, pz + mz * sp);
        for (const d of cur.doors) if (player.pos.x >= d.x0 && player.pos.x < d.x1 && player.pos.z >= d.z0 && player.pos.z < d.z1) travel(d);
      }
      player.drawY += (player.y - player.drawY) * Math.min(1, dt * 14);
      let bounce = 0; for (const b of cur.bouncers) if (Math.hypot(player.pos.x - b.x, player.pos.z - b.z) < b.r) bounce = Math.abs(Math.sin(now * 6.5)) * 1.3;
      player.mesh.position.set(player.pos.x, player.drawY + 0.02 + bounce + (bounce ? 0.18 : 0), player.pos.z);
      // 카메라가 플레이어를 부드럽게 따라감
      const want = new THREE.Vector3(player.pos.x, player.drawY + 0.8, player.pos.z), delta = want.sub(controls.target).multiplyScalar(Math.min(1, dt * 6));
      controls.target.add(delta); camera.position.add(delta);
      controls.update();
      sun.target.position.copy(controls.target); sun.position.copy(controls.target).addScaledVector(sun.userData.dir, 120);
      const dist = camera.position.distanceTo(controls.target), vh = 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      curveU.value = cur === MAPS.hall ? 0 : 0.045 / vh; focusU.value.set(controls.target.x, controls.target.z);
      cur.updaters.forEach(fn => fn(dt, now));
      const sph = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)), camRight = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      faceCamera(player, mx, mz, sph, fwd, camRight, now, moving);
      cur.npcs.forEach(n => {
        const a = n.route[n.seg], b = n.route[(n.seg + 1) % n.route.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        n.t += dt * 1.3 / len; if (n.t >= 1) { n.t = 0; n.seg = (n.seg + 1) % n.route.length; }
        const x = a[0] + (b[0] - a[0]) * n.t + .5, z = a[1] + (b[1] - a[1]) * n.t + .5, y = cur.standY(x, z, n.y) ?? n.y; n.y = y;
        let nb = 0; for (const bb of cur.bouncers) if (Math.hypot(x - bb.x, z - bb.z) < bb.r) nb = Math.abs(Math.sin(now * 6 + n.phase * 9)) * 1.1;
        n.mesh.position.set(x, y + .02 + nb, z); faceCamera(n, b[0] - a[0], b[1] - a[1], sph, fwd, camRight, now + n.phase, true);
      });
      composer.render();
      // 이름표
      const w = innerWidth, h = innerHeight;
      const place = (el, p) => { const v = p.clone().project(camera), vis = showLabels && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1; el.style.display = vis ? 'block' : 'none'; if (vis) el.style.transform = `translate(${(v.x * .5 + .5) * w}px, ${(-v.y * .5 + .5) * h}px) translate(-50%, -100%)`; };
      labelEls.forEach(({ el, p }) => place(el, p));
      place(meLabel, new THREE.Vector3(player.pos.x, player.drawY + player.size + 0.4 + bounce, player.pos.z));
    }
    function tick() { frame(); requestAnimationFrame(tick); }

    /* ================= 12. 버튼 ================= */
    const bind = (id, fn) => document.querySelectorAll(`#${id} button`).forEach(b => b.addEventListener('click', () => { if (id !== 'gMisc') document.querySelectorAll(`#${id} button`).forEach(x => x.classList.toggle('on', x === b)); fn(b.dataset.v, b); b.blur(); }));
    bind('gPitch', v => setPitch(Number(v)));
    bind('gTilt', v => setTilt(Number(v)));
    bind('gTime', v => { timeKey = v; if (!cur.light) applyLight(TIMES[v]); });
    bind('gMisc', (v, b) => { b.classList.toggle('on'); const on = b.classList.contains('on'); if (v === 'labels') showLabels = on; if (v === 'aa') { aaScale = on ? 1.6 : 1; resize(); } });

    resize();
    enterMap('outdoor');
    
    toast('놀이동 초록 입구 ▶ 로 걸어가면 실내로 들어가요');
    window.__bongtteurak = { camera, controls, scene, MAPS, player, enterMap, get cur() { return cur; }, teleport(x, z) { player.pos.set(x, 0, z); player.y = cur.standY(x, z, cur.H - 3) ?? cur.G; player.drawY = player.y; },
      step(n = 1, dt = 1 / 30) { for (let i = 0; i < n; i++) frame(dt); } };
    tick();
    window.BongplayMetaverseBoot.ready();
