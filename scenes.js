/* =====================================================================
   All 3D scenes. One WebGL canvas, fixed behind the page; each 3D
   "stage" element on the page gets its own scene rendered into that
   element's rectangle (scissor), so the 3D scrolls with the content.
   ===================================================================== */
(function () {
  const CFG = window.BIRTHDAY;
  const TAU = Math.PI * 2;
  const coarse = matchMedia("(pointer: coarse)").matches;
  const low = coarse || Math.min(innerWidth, innerHeight) < 700;
  const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const V3 = THREE.Vector3;

  const canvas = document.getElementById("gl");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  // pixel ratio: capped, and lowered automatically if the device can't keep up (see frame())
  let PR = Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(PR);
  const uPRu = { value: PR }; // shared by every point shader
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  const resize = () => renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  resize();
  addEventListener("resize", resize);

  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  addEventListener("pointermove", (e) => {
    mouse.x = (e.clientX / innerWidth) * 2 - 1;
    mouse.y = (e.clientY / innerHeight) * 2 - 1;
  }, { passive: true });

  /* ---------------- helpers ---------------- */
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  function canvasTex(w, h, draw) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = maxAniso;
    return t;
  }
  // textures that use web fonts are drawn again once fonts are ready (Scenes.start)
  const late = [];
  function lateTex(w, h, draw) {
    const t = canvasTex(w, h, draw);
    late.push(() => {
      const g = t.image.getContext("2d");
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
      g.shadowBlur = 0; g.shadowColor = "rgba(0,0,0,0)";
      draw(g, w, h); t.needsUpdate = true;
    });
    return t;
  }
  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function heartPath(g, x, y, s) {
    g.beginPath();
    g.moveTo(x, y + 0.45 * s);
    g.bezierCurveTo(x - 0.1 * s, y + 0.3 * s, x - 0.5 * s, y + 0.1 * s, x - 0.5 * s, y - 0.15 * s);
    g.bezierCurveTo(x - 0.5 * s, y - 0.45 * s, x - 0.1 * s, y - 0.5 * s, x, y - 0.25 * s);
    g.bezierCurveTo(x + 0.1 * s, y - 0.5 * s, x + 0.5 * s, y - 0.45 * s, x + 0.5 * s, y - 0.15 * s);
    g.bezierCurveTo(x + 0.5 * s, y + 0.1 * s, x + 0.1 * s, y + 0.3 * s, x, y + 0.45 * s);
    g.closePath();
  }
  function drawCover(g, img, x, y, w, h, fy = 0.35) {
    const iw = img.naturalWidth, ih = img.naturalHeight, ir = iw / ih, r = w / h;
    let sw, sh, sx, sy;
    if (ir > r) { sh = ih; sw = sh * r; sx = (iw - sw) / 2; sy = 0; }
    else { sw = iw; sh = sw / r; sx = 0; sy = (ih - sh) * fy; }
    g.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  }
  function tainted(g) { try { g.getImageData(0, 0, 1, 1); return false; } catch (e) { return true; } }

  const glowTex = canvasTex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.22, "rgba(255,255,255,.55)");
    gr.addColorStop(0.55, "rgba(255,255,255,.12)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const heartTex = canvasTex(128, 128, (g) => {
    g.shadowColor = "#fff"; g.shadowBlur = 16;
    g.fillStyle = "#fff"; heartPath(g, 64, 66, 96); g.fill();
  });
  const flameTex = canvasTex(64, 128, (g) => {
    g.translate(32, 86); g.scale(1, 2.1);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 30);
    gr.addColorStop(0, "rgba(255,255,245,1)");
    gr.addColorStop(0.25, "rgba(255,236,160,.95)");
    gr.addColorStop(0.55, "rgba(255,160,50,.6)");
    gr.addColorStop(1, "rgba(255,90,0,0)");
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 30, 0, TAU); g.fill();
  });

  const PALETTE = [0xff5c8a, 0xff8fb1, 0xffc8d9, 0xf6d28b, 0xffffff, 0xff6fa3, 0xffd9a0];
  function paletteColor() { return new THREE.Color(PALETTE[(Math.random() * PALETTE.length) | 0]); }

  // generic twinkling points material
  function sparkleMat(size, opacity = 1, map = null) {
    return new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uSize: { value: size }, uPR: uPRu, uOpacity: { value: opacity }, uMap: { value: map } },
      vertexShader: `
        attribute float aRand; attribute vec3 aColor;
        uniform float uTime, uSize, uPR;
        varying vec3 vC; varying float vA;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float tw = 0.5 + 0.5 * sin(uTime * (0.8 + aRand * 2.5) + aRand * 40.0);
          gl_PointSize = uSize * uPR * (0.45 + aRand) * (300.0 / -mv.z);
          vC = aColor; vA = 0.25 + 0.75 * tw;
        }`,
      fragmentShader: map ? `
        uniform sampler2D uMap; uniform float uOpacity; varying vec3 vC; varying float vA;
        void main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(vC, t.a * vA * uOpacity); }` : `
        uniform float uOpacity; varying vec3 vC; varying float vA;
        void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); a *= a; gl_FragColor = vec4(vC, a * vA * uOpacity); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
  }
  function makePoints(count, posFn, size, opacity, map, colorFn) {
    const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), rr = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const p = posFn(i); pos.set(p, i * 3);
      const c = colorFn ? colorFn(i) : paletteColor(); col.set([c.r, c.g, c.b], i * 3);
      rr[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
    g.setAttribute("aRand", new THREE.BufferAttribute(rr, 1));
    const pts = new THREE.Points(g, sparkleMat(size, opacity, map));
    pts.frustumCulled = false;
    return pts;
  }
  function fitDistance(camera, w, h, aspect, fw = 0.9, fh = 0.8) {
    const t = Math.tan((camera.fov * Math.PI) / 360);
    return Math.max(h / fh / 2 / t, w / fw / 2 / t / aspect);
  }

  /* ---------------- view manager ---------------- */
  const views = [];
  function addView(el, scene, camera, update, onAspect) {
    const v = { el, scene, camera, update, onAspect, aspect: 0, visible: false };
    views.push(v);
    return v;
  }
  function pickNDC(el, e) {
    const r = el.getBoundingClientRect();
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }
  const raycaster = new THREE.Raycaster();

  /* ======================================================================
     BACKGROUND — deep starfield, nebula glow, shooting stars
     ====================================================================== */
  const bg = (() => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 1, 1, 3000);
    scene.add(camera);
    const stars = makePoints(low ? 1800 : 3600, () => {
      const r = rnd(500, 1400), th = rnd(0, TAU), ph = Math.acos(rnd(-1, 1));
      return [r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)];
    }, 9, 0.9, null, () => new THREE.Color().setHSL(rnd(0.85, 1.05) % 1, rnd(0.2, 0.7), rnd(0.75, 0.95)));
    scene.add(stars);
    const neb = [[0xff3d7f, -500, 120, -900, 900], [0x7a3dff, 600, -200, -1000, 1100], [0xffb36b, 200, 400, -1100, 700], [0xff5ca8, -300, -400, 900, 1000], [0x5a3dff, 700, 200, 800, 900]];
    neb.forEach(([c, x, y, z, s]) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false }));
      sp.position.set(x, y, z); sp.scale.set(s, s, 1); scene.add(sp);
    });
    // shooting stars live in camera space
    const streakTex = canvasTex(256, 8, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.85, "rgba(255,220,235,.8)"); gr.addColorStop(1, "rgba(255,255,255,1)");
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    const shooters = [0, 1].map(() => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: streakTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.scale.set(120, 1.6, 1); camera.add(m);
      return { m, life: 0, next: rnd(2, 6), vx: 0, vy: 0 };
    });
    function update(dt, t, W, H) {
      if (camera.aspect !== W / H) { camera.aspect = W / H; camera.updateProjectionMatrix(); }
      mouse.sx += (mouse.x - mouse.sx) * 0.04; mouse.sy += (mouse.y - mouse.sy) * 0.04;
      const sc = scrollY / Math.max(1, H);
      camera.rotation.set(-sc * 0.06 - mouse.sy * 0.03, t * 0.008 + sc * 0.05 - mouse.sx * 0.04, 0, "YXZ");
      stars.material.uniforms.uTime.value = t;
      shooters.forEach((s) => {
        if (s.life <= 0) {
          s.next -= dt;
          if (s.next <= 0) {
            s.life = 1; s.next = rnd(4, 9);
            const a = rnd(-0.9, -0.4) + (Math.random() < 0.5 ? 0 : Math.PI);
            s.m.position.set(rnd(-300, 300), rnd(50, 260), -500);
            s.m.rotation.z = a; s.vx = Math.cos(a) * 520; s.vy = Math.sin(a) * 520;
          }
          s.m.material.opacity = 0;
        } else {
          s.life -= dt * 0.9;
          s.m.position.x += s.vx * dt; s.m.position.y += s.vy * dt;
          s.m.material.opacity = Math.sin(Math.max(0, s.life) * Math.PI) * 0.9;
        }
      });
    }
    return { scene, camera, update };
  })();

  /* ======================================================================
     HERO — 3D particle face reconstruction from her portrait.
     The portrait is read locally (never uploaded). Every particle is
     placed from the photo's own light and edges, so the face is hers.
     ====================================================================== */
  const hero = (() => {
    const el = document.querySelector('[data-scene="hero"]');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
    const group = new THREE.Group(); scene.add(group);
    const N = low ? 12000 : 18000;
    const scatter = new Float32Array(N * 3), face = new Float32Array(N * 3), text = new Float32Array(N * 3);
    const col = new Float32Array(N * 3), rr = new Float32Array(N), lum = new Float32Array(N);
    let FACE_H = 6, FACE_W = 4.8;
    const MASK_CX = 0.5, MASK_CY = 0.4, MASK_RX = 0.43, MASK_RY = 0.47, ORIGIN_CY = 0.37, CONTENT = 0.66;

    const GOLD = [[0.36, 0.16, 0.04], [0.98, 0.64, 0.22], [1.0, 0.88, 0.58]];
    const gold = (t) => {
      const [a, b, k] = t < 0.55 ? [GOLD[0], GOLD[1], t / 0.55] : [GOLD[1], GOLD[2], (t - 0.55) / 0.45];
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    };

    for (let i = 0; i < N; i++) {
      const r = rnd(5, 20), th = rnd(0, TAU), ph = Math.acos(rnd(-1, 1));
      scatter.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.7, r * Math.sin(ph) * Math.sin(th) - 3], i * 3);
      // fallback shape (only used if the portrait cannot be read): a soft oval
      const a = rnd(0, TAU), k = Math.sqrt(Math.random());
      face.set([Math.cos(a) * k * 2.3, Math.sin(a) * k * 3, rnd(-0.3, 0.3)], i * 3);
      rr[i] = Math.random(); lum[i] = 0.6;
      col.set(gold(rnd(0.3, 1)), i * 3);
    }
    text.set(face);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(scatter, 3));
    geo.setAttribute("aFace", new THREE.BufferAttribute(face, 3));
    geo.setAttribute("aText", new THREE.BufferAttribute(text, 3));
    geo.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
    geo.setAttribute("aRand", new THREE.BufferAttribute(rr, 1));
    geo.setAttribute("aLum", new THREE.BufferAttribute(lum, 1));
    const U = {
      uTime: { value: 0 }, uAppear: { value: 0 }, uForm: { value: 0 }, uMorph: { value: 0 },
      uDepth: { value: 0 }, uSweep: { value: -99 }, uSize: { value: low ? 0.078 : 0.058 }, uPR: uPRu, uAlpha: { value: low ? 0.8 : 0.85 }
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: U,
      vertexShader: `
        attribute vec3 aFace; attribute vec3 aText; attribute vec3 aColor; attribute float aRand; attribute float aLum;
        uniform float uTime, uAppear, uForm, uMorph, uDepth, uSweep, uSize, uPR, uAlpha;
        varying vec3 vC; varying float vA;
        void main(){
          float f = clamp(uForm * 1.7 - aRand * 0.7, 0.0, 1.0); f = f * f * (3.0 - 2.0 * f);
          float m = clamp(uMorph * 1.6 - aRand * 0.6, 0.0, 1.0); m = m * m * (3.0 - 2.0 * m);
          vec3 fc = vec3(aFace.xy, aFace.z * uDepth);
          vec3 target = mix(fc, aText, m);
          target += normalize(position + vec3(0.001)) * sin(m * 3.14159) * 1.4 * aRand;
          vec3 p = mix(position, target, f);
          // particles spiral in instead of flying straight
          float ang = f * (1.0 - f) * 4.0 * (aRand - 0.5) * 2.4;
          p.xy = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * p.xy;
          float wob = 0.01 + (1.0 - f) * 0.55;
          p += vec3(sin(uTime * 0.9 + aRand * 31.0), cos(uTime * 0.7 + aRand * 17.0), sin(uTime * 0.6 + aRand * 11.0)) * wob;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float faceK = f * (1.0 - m);
          float sweep = exp(-pow((target.x + target.y * 0.35 - uSweep) * 1.5, 2.0)) * faceK;
          float tw = 0.78 + 0.22 * sin(uTime * 2.6 + aRand * 50.0);
          float sizeK = mix(2.2, mix(1.2 + aLum * 0.9, 1.05, m), f);
          gl_PointSize = uSize * uPR * mix(0.6 + aRand * 0.6, 0.9 + aRand * 0.2, faceK) * sizeK * (1.0 + sweep * 0.8) * (300.0 / -mv.z);
          vC = aColor * (1.0 + sweep * 1.4);
          vA = uAppear * mix(tw, 1.0, faceK) * mix(1.25, (0.06 + 0.94 * aLum) * uAlpha, faceK) * (0.5 + 0.5 * f);
        }`,
      fragmentShader: `
        varying vec3 vC; varying float vA;
        void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); a = pow(a, 1.7);
          gl_FragColor = vec4(vC, a * vA); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; group.add(pts);
    // soft golden glow behind the face (cheap stand-in for a bloom pass)
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffa94d, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(13, 13, 1); halo.position.z = -2.5; group.add(halo);

    /* ---- read the portrait and turn it into particle targets ---- */
    // Photo -> particles like a halftone print: one particle per pixel of a grid,
    // brightness straight from the (sharpened) photo, so eyes / brows / lips read clearly.
    function sampleFace(img) {
      const ar = img.naturalHeight / img.naturalWidth;
      function grid(sw) {
        const sh = Math.round(sw * ar);
        const c = document.createElement("canvas"); c.width = sw; c.height = sh;
        const g = c.getContext("2d");
        g.drawImage(img, 0, 0, sw, sh);
        const data = g.getImageData(0, 0, sw, sh).data; // throws on file://
        const P = sw * sh, L = new Float32Array(P), M = new Float32Array(P), W = new Float32Array(P);
        for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
          const p = y * sw + x, o = p * 4, r = data[o], gg = data[o + 1], b = data[o + 2];
          L[p] = (0.299 * r + 0.587 * gg + 0.114 * b) / 255;
          const nx = (x / sw - MASK_CX) / MASK_RX, ny = (y / sh - MASK_CY) / MASK_RY;
          const dd = Math.sqrt(nx * nx + ny * ny);
          const t = clamp((1.02 - dd) / 0.2, 0, 1); M[p] = t * t * (3 - 2 * t);
          // the grey wall behind her (bright but colourless) is pushed down - only near the edge,
          // never in the middle of the face (the whites of the eyes are colourless too)
          W[p] = dd > 0.72 && Math.max(r, gg, b) - Math.min(r, gg, b) < 24 && L[p] > 0.3 ? 0.3 : 1;
        }
        // unsharp mask: makes eyes, brows, nose and lips stand out
        const B = new Float32Array(P), T = new Float32Array(P);
        for (let pass = 0; pass < 2; pass++) {
          const src = pass ? B : L;
          for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
            let s = 0, n = 0;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
              const xx = x + dx, yy = y + dy;
              if (xx >= 0 && yy >= 0 && xx < sw && yy < sh) { s += src[yy * sw + xx]; n++; }
            }
            T[y * sw + x] = s / n;
          }
          B.set(T);
        }
        const S = new Float32Array(P);
        for (let p = 0; p < P; p++) S[p] = L[p] + (L[p] - B[p]) * 0.9;
        // levels measured inside the face oval
        const vals = [];
        for (let p = 0; p < P; p += 2) if (M[p] > 0.6) vals.push(S[p] * W[p]);
        vals.sort((a, b) => a - b);
        const q = (k) => vals[Math.min(vals.length - 1, Math.floor(vals.length * k))] || 0;
        const lo = q(0.06), hi = Math.max(lo + 0.05, q(0.985));
        const pts = [];
        for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
          const p = y * sw + x;
          const tone = Math.pow(clamp((S[p] * W[p] - lo) / (hi - lo), 0, 1), 1.1) * M[p];
          if (tone > 0.04) pts.push(p, tone);
        }
        return { sw, sh, data, pts, B };
      }
      let G;
      try {
        G = grid(140);
        G = grid(Math.round(140 * Math.sqrt(N / Math.max(1, G.pts.length / 2))));
      } catch (e) { return false; } // file:// — keep fallback
      const { sw, sh, data, pts, B } = G, cnt = pts.length / 2;
      if (!cnt) return false;
      FACE_H = 6; FACE_W = (FACE_H * sw) / sh;
      const px = FACE_W / sw;
      // every grid pixel gets a particle; any spare particles double up on random pixels
      const order = [];
      for (let i = 0; i < cnt; i++) order.push(i);
      for (let i = order.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [order[i], order[j]] = [order[j], order[i]]; }
      for (let i = 0; i < N; i++) {
        const k = i < cnt ? order[i] : (Math.random() * cnt) | 0;
        const a = pts[k * 2], l = pts[k * 2 + 1];
        const x = a % sw, y = (a / sw) | 0;
        const nx = (x / sw - MASK_CX) / MASK_RX, ny = (y / sh - MASK_CY) / MASK_RY;
        const dome = Math.sqrt(Math.max(0, 1 - (nx * nx + ny * ny) * 0.85));
        const j = i < cnt ? 0.25 : 0.8;
        face[i * 3] = (x + 0.5 + rnd(-j, j) - sw / 2) * px;
        face[i * 3 + 1] = -(y + 0.5 + rnd(-j, j) - sh * ORIGIN_CY) * px;
        face[i * 3 + 2] = dome * 1.0 + (l - 0.5) * 0.3 + rnd(-0.02, 0.02);
        lum[i] = l;
        const gc = gold(l), o = a * 4, mix = 0.22;
        col[i * 3] = gc[0] * (1 - mix) + (data[o] / 255) * mix;
        col[i * 3 + 1] = gc[1] * (1 - mix) + (data[o + 1] / 255) * mix;
        col[i * 3 + 2] = gc[2] * (1 - mix) + (data[o + 2] / 255) * mix;
      }
      // catch-lights: find each pupil (darkest spot in the eye bands) and put a tiny spark in it,
      // so both eyes look alive - a few dozen pixels of a photo get lost in the dots otherwise
      const spark = (x0, x1, y0 = Math.round(sh * 0.28), y1 = Math.round(sh * 0.35)) => {
        let best = 9, bx = 0, by = 0;
        for (let y = y0; y <= y1; y++)
          for (let x = Math.round(sw * x0); x <= Math.round(sw * x1); x++) {
            const v = B[y * sw + x]; if (v < best) { best = v; bx = x; by = y; }
          }
        return [bx, by];
      };
      const e1 = spark(0.33, 0.48), dy = Math.round(sh * 0.025);
      const eyes = [e1, spark(0.53, 0.66, e1[1] - dy, e1[1] + dy)];
      const SP = 22, r0 = sw / 140;
      eyes.forEach(([ex, ey], e) => {
        for (let s = 0; s < SP; s++) {
          const i = N - 1 - e * SP - s;
          const ang = Math.random() * TAU, rad = Math.sqrt(Math.random()) * 0.45 * r0;
          face[i * 3] = (ex + 0.5 - 0.7 * r0 + Math.cos(ang) * rad - sw / 2) * px;
          face[i * 3 + 1] = -(ey + 0.5 - 0.8 * r0 + Math.sin(ang) * rad - sh * ORIGIN_CY) * px;
          face[i * 3 + 2] = 1.05;
          lum[i] = 0.9;
          col.set([1.0, 0.95, 0.85], i * 3);
        }
      });
      geo.attributes.aFace.needsUpdate = true;
      geo.attributes.aLum.needsUpdate = true;
      geo.attributes.aColor.needsUpdate = true;
      return true;
    }
    const ready = new Promise((res) => {
      const img = new Image();
      img.onload = () => res(sampleFace(img));
      img.onerror = () => res(false);
      img.src = CFG.portrait || "public/images/arjoo-portrait.jpg";
    });

    /* ---- "Happy Birthday <name>" particle text (tap the face to morph) ---- */
    let textKey = "";
    function buildText(stacked, maxW, maxH) {
      const name = CFG.name || "";
      const W = 1600, H = stacked ? 1500 : 900;
      const c = document.createElement("canvas"); c.width = W; c.height = H;
      const g = c.getContext("2d");
      g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
      const fit = (font, size, str, mw) => {
        g.font = font.replace("SIZE", size + "px");
        const w = g.measureText(str).width;
        if (w > mw) g.font = font.replace("SIZE", Math.floor((size * mw) / w) + "px");
      };
      const serif = 'italic 500 SIZE "Playfair Display", Georgia, serif';
      const script = '400 SIZE "Great Vibes", "Brush Script MT", cursive';
      if (stacked) {
        fit(serif, 230, "Happy", W * 0.9); g.fillText("Happy", W / 2, 230);
        fit(serif, 230, "Birthday", W * 0.92); g.fillText("Birthday", W / 2, 500);
        fit(script, 460, name, W * 0.94); g.fillText(name, W / 2, 1020);
      } else {
        fit(serif, 170, "Happy Birthday", W * 0.9); g.fillText("Happy Birthday", W / 2, 190);
        fit(script, 400, name, W * 0.9); g.fillText(name, W / 2, 570);
      }
      const data = g.getImageData(0, 0, W, H).data, px = [];
      let minX = W, maxX = 0, minY = H, maxY = 0;
      for (let y = 0; y < H; y += 3) for (let x = 0; x < W; x += 3) {
        if (data[(y * W + x) * 4 + 3] > 130) {
          px.push(x, y);
          if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
      if (!px.length) return;
      const s = Math.min(maxW / (maxX - minX), maxH / (maxY - minY));
      const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, n = px.length / 2;
      for (let i = 0; i < N; i++) {
        const j = ((Math.random() * n) | 0) * 2;
        text[i * 3] = (px[j] - cx) * s + rnd(-0.015, 0.015);
        text[i * 3 + 1] = -(px[j + 1] - cy) * s + rnd(-0.015, 0.015);
        text[i * 3 + 2] = rnd(-0.12, 0.12);
      }
      geo.attributes.aText.needsUpdate = true;
    }

    function onAspect(a) {
      const t = Math.tan((camera.fov * Math.PI) / 360);
      const portrait = a < 0.85, wide = a > 1.25;
      // wide screens: big face on the left, title on the right (see .hero-reveal CSS)
      // narrow screens: face between the countdown (top) and the title (bottom)
      const frac = wide ? 0.6 : portrait ? 0.44 : 0.42;  // face height as share of the view
      const fx = wide ? 0.34 : 0.5, fy = wide ? 0.53 : 0.435; // face centre on screen (0..1)
      const maxWfrac = wide ? 0.5 : 0.82;
      const d = Math.max((FACE_H * CONTENT) / frac / 2 / t, (FACE_W * 0.9) / maxWfrac / 2 / t / a);
      const Hv = 2 * d * t, Wv = Hv * a;
      const cx = (0.5 - fx) * Wv, cy = (fy - 0.5) * Hv;
      camera.position.set(cx, cy, d);
      camera.lookAt(cx, cy, 0);
      const key = (portrait ? "s" : "w") + Math.round(a * 10);
      if (key !== textKey) { textKey = key; buildText(portrait, Wv * (wide ? 0.58 : 0.86), FACE_H * CONTENT * 1.15); }
    }

    // parallax: mouse everywhere + drag/touch on the hero
    const drag = { on: false, x: 0, y: 0, sx: 0, sy: 0, moved: 0 };
    el.addEventListener("pointerdown", (e) => { drag.on = true; drag.sx = e.clientX; drag.sy = e.clientY; drag.moved = 0; });
    addEventListener("pointermove", (e) => {
      if (!drag.on) return;
      const w = el.clientWidth || innerWidth;
      drag.moved = Math.max(drag.moved, Math.abs(e.clientX - drag.sx));
      drag.x = clamp(((e.clientX - drag.sx) / w) * 2.2, -0.9, 0.9);
      drag.y = clamp(((e.clientY - drag.sy) / w) * 1.2, -0.4, 0.4);
    });
    const endDrag = () => { drag.on = false; };
    addEventListener("pointerup", endDrag); addEventListener("pointercancel", endDrag);

    let revealed = false, sweeping = false, morphed = false, tl = null, sweepT = 0;
    function update(dt, t) {
      U.uTime.value = t;
      if (!drag.on) { drag.x *= 0.94; drag.y *= 0.94; }
      const ry = mouse.sx * 0.45 + drag.x + Math.sin(t * 0.25) * 0.07;
      const rx = mouse.sy * 0.22 + drag.y;
      group.rotation.y += (ry - group.rotation.y) * 0.06;
      group.rotation.x += (rx - group.rotation.x) * 0.06;
      group.position.y = Math.sin(t * 0.7) * 0.05;
      halo.material.opacity = 0.05 + U.uForm.value * 0.13 * (1 - U.uMorph.value * 0.4);
      if (sweeping) { sweepT += dt; U.uSweep.value = -FACE_W * 1.3 + ((sweepT % 6.5) / 2.6) * FACE_W * 2.6; }
      else U.uSweep.value = -99;
    }

    function toggle(to) {
      morphed = to === undefined ? !morphed : to;
      gsap.to(U.uMorph, { value: morphed ? 1 : 0, duration: 2.6, ease: "power2.inOut" });
      api.onMorph && api.onMorph(morphed);
    }
    el.addEventListener("click", () => {
      if (!revealed || drag.moved > 8) return;
      toggle(); window.Sound && Sound.chime(morphed ? 1 : 0.75);
    });

    const api = {
      view: addView(el, scene, camera, update, onAspect),
      ready,
      onRevealed: null, onReplay: null,
      // before the gate: golden particles drift in from the dark
      form() { gsap.to(U.uAppear, { value: 1, duration: 2.8, ease: "power2.out", delay: 0.2 }); },
      // after the gate: particles travel in and assemble her face, then gain depth
      reveal() {
        if (tl) tl.kill();
        revealed = false; sweeping = false; sweepT = 0;
        tl = gsap.timeline();
        tl.to(U.uAppear, { value: 1, duration: 0.6 })
          .to(U.uForm, { value: 1, duration: 5.2, ease: "power2.inOut" })
          .to(U.uDepth, { value: 1, duration: 1.8, ease: "power2.out" }, "-=1.4")
          .call(() => { revealed = true; sweeping = true; api.onRevealed && api.onRevealed(); });
      },
      replay() {
        if (tl) tl.kill();
        revealed = false; sweeping = false; morphed = false;
        api.onReplay && api.onReplay();
        tl = gsap.timeline();
        tl.to(U.uMorph, { value: 0, duration: 0.8 })
          .to(U.uDepth, { value: 0, duration: 0.6 }, "<")
          .to(U.uForm, { value: 0, duration: 1.6, ease: "power2.in" }, "<0.2")
          .call(() => api.reveal());
      }
    };
    return api;
  })();

  /* ======================================================================
     GALLERY — 3D ring of her photos
     ====================================================================== */
  const gallery = (() => {
    const el = document.querySelector('[data-scene="gallery"]');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    const ring = new THREE.Group(); scene.add(ring);
    const cw = 1.5, ch = 1.9, cards = [];
    let R = 4, n = 0, step = 1;
    let rot = 0, target = 0, vel = 0, dragging = false, lastX = 0, downX = 0, downT = 0, idle = 0, front = -1;
    const api = { onFront: null, onPick: null };

    const alphaGrad = canvasTex(4, 128, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, "#000"); gr.addColorStop(0.55, "#000"); gr.addColorStop(1, "#fff");
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    const backTex = lateTex(512, 648, (g, w, h) => {
      roundRect(g, 0, 0, w, h, 22); g.fillStyle = "#f7e6ea"; g.fill();
      g.strokeStyle = "rgba(200,120,150,.35)"; g.lineWidth = 3; roundRect(g, 22, 22, w - 44, h - 44, 14); g.stroke();
      g.fillStyle = "#ff5c8a"; heartPath(g, w / 2, h / 2 - 30, 120); g.fill();
      g.fillStyle = "#9b4a6b"; g.textAlign = "center"; g.font = '64px "Great Vibes", cursive'; g.fillText(CFG.name || "you", w / 2, h / 2 + 110);
    });

    function cardTexture(img, i) {
      return canvasTex(512, 648, (g, w, h) => {
        g.shadowColor = "rgba(0,0,0,0)";
        roundRect(g, 0, 0, w, h, 22); g.fillStyle = "#fff8f0"; g.fill();
        g.save(); roundRect(g, 24, 24, w - 48, h - 136, 10); g.clip();
        g.fillStyle = "#d9b8c4"; g.fillRect(24, 24, w - 48, h - 136);
        try { drawCover(g, img, 24, 24, w - 48, h - 136, 0.3); } catch (e) {}
        const sh = g.createLinearGradient(0, 24, 0, h - 112);
        sh.addColorStop(0.75, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(60,10,30,.18)");
        g.fillStyle = sh; g.fillRect(24, 24, w - 48, h - 136);
        g.restore();
        if (tainted(g)) { // opened from file:// — draw a pretty placeholder instead
          g.clearRect(0, 0, w, h);
          roundRect(g, 0, 0, w, h, 22); g.fillStyle = "#fff8f0"; g.fill();
          const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, "#ff8fb1"); gr.addColorStop(1, "#f6d28b");
          g.fillStyle = gr; roundRect(g, 24, 24, w - 48, h - 136, 10); g.fill();
          g.fillStyle = "#fff"; heartPath(g, w / 2, (h - 112) / 2, 140); g.fill();
        }
        g.fillStyle = "#b0234f"; g.font = 'italic 500 38px "Playfair Display", Georgia, serif'; g.textAlign = "left";
        g.fillText(String(i + 1).padStart(2, "0"), 36, h - 50);
        g.fillStyle = "#6b3450"; g.font = '700 40px "Caveat", cursive'; g.textAlign = "right";
        g.fillText((CFG.nickname || "you") + " ", w - 76, h - 48);
        g.fillStyle = "#ff5c8a"; heartPath(g, w - 50, h - 62, 36); g.fill();
      });
    }

    const floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTex, color: 0xff4f86, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    floorGlow.rotation.x = -Math.PI / 2; scene.add(floorGlow);
    let floorRing = null, dust = null;

    function build(images) {
      n = images.length; if (!n) return;
      step = TAU / n;
      R = Math.max(3.2, (n * (cw + 0.38)) / TAU);
      const geo = new THREE.PlaneGeometry(cw, ch);
      images.forEach((img, i) => {
        const tex = cardTexture(img, i);
        const g = new THREE.Group();
        const front = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
        const back = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: backTex, transparent: true, color: 0xbbaab0 }));
        back.rotation.y = Math.PI;
        const refl = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, alphaMap: alphaGrad, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
        refl.scale.y = -1; refl.position.y = -ch - 0.05;
        g.add(front, back, refl);
        const a = i * step;
        g.position.set(Math.sin(a) * R, 0, Math.cos(a) * R);
        g.rotation.y = a;
        g.userData = { i, a, front, refl };
        front.userData.index = i;
        ring.add(g); cards.push(g);
      });
      floorGlow.scale.set(R * 3.2, R * 3.2, 1); floorGlow.position.y = -ch / 2 - 0.02;
      floorRing = makePoints(low ? 500 : 900, () => {
        const a = rnd(0, TAU), r = R + rnd(-0.3, 0.9);
        return [Math.cos(a) * r, -ch / 2 - 0.05 + rnd(-0.03, 0.03), Math.sin(a) * r];
      }, 0.06, 0.9, null, () => new THREE.Color(Math.random() < 0.6 ? 0xf6d28b : 0xff8fb1));
      scene.add(floorRing);
      dust = makePoints(low ? 160 : 300, () => [rnd(-R * 1.6, R * 1.6), rnd(-1, 3.2), rnd(-R * 1.6, R * 1.6)], 0.07, 0.8);
      scene.add(dust);
      if (api.view) api.view.aspect = 0; // ring radius changed: re-frame the camera
    }

    function onAspect(a) {
      const t = Math.tan((camera.fov * Math.PI) / 360);
      const d = Math.max((ch / 0.5) / 2 / t, (cw / 0.6) / 2 / t / a);
      if (a < 1) { // portrait phones: centre the front card
        camera.position.set(0, 0.35, R + d);
        camera.lookAt(0, -0.35, R);
      } else {
        camera.position.set(0, 0.55, R + d);
        camera.lookAt(0, -0.1, R * 0.35);
      }
    }

    function update(dt, t) {
      if (!n) return;
      if (!dragging) {
        idle += dt;
        target += vel; vel *= 0.92;
        if (idle > 3.5) target -= dt * 0.16;
      }
      rot += (target - rot) * Math.min(1, dt * 7);
      ring.rotation.y = rot;
      cards.forEach((g) => {
        const wa = g.userData.a + rot;
        const facing = Math.cos(wa);
        const f = clamp((facing + 0.2) / 1.2, 0, 1);
        const s = 1 + Math.pow(Math.max(0, facing), 8) * 0.1;
        g.scale.setScalar(s);
        g.position.y = Math.sin(t * 1.1 + g.userData.i) * 0.06 + Math.pow(Math.max(0, facing), 8) * 0.08;
        g.userData.front.material.color.setScalar(0.32 + 0.68 * f);
        g.userData.refl.material.opacity = 0.05 + 0.2 * f;
      });
      const fi = ((Math.round(-rot / step) % n) + n) % n;
      if (fi !== front) { front = fi; api.onFront && api.onFront(fi); }
      if (floorRing) { floorRing.rotation.y = -t * 0.05; floorRing.material.uniforms.uTime.value = t; }
      if (dust) { dust.rotation.y = t * 0.02; dust.material.uniforms.uTime.value = t; }
    }

    el.addEventListener("pointerdown", (e) => {
      dragging = true; lastX = downX = e.clientX; downT = performance.now(); vel = 0; idle = 0;
    });
    addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const w = el.clientWidth || innerWidth;
      const dx = e.clientX - lastX; lastX = e.clientX;
      const d = (dx / w) * Math.PI * 1.1;
      target += d; vel = d * 0.6; idle = 0;
    });
    const end = (e) => {
      if (!dragging) return;
      dragging = false; idle = 0;
      if (e.type === "pointerup" && Math.abs(e.clientX - downX) < 8 && performance.now() - downT < 450) {
        raycaster.setFromCamera(pickNDC(el, e), camera);
        const hits = raycaster.intersectObjects(cards.map((c) => c.userData.front));
        if (hits.length && api.onPick) api.onPick(hits[0].object.userData.index);
      }
    };
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);

    api.go = (dir) => {
      idle = 0; vel = 0;
      const k = Math.round(-target / step) + dir;
      target = -k * step;
    };
    api.build = build;
    api.view = addView(el, scene, camera, update, onAspect);
    return api;
  })();

  /* ======================================================================
     CAKE — two-tier drip cake; candles you can blow; a slice you can cut
     ====================================================================== */
  const cake = (() => {
    const el = document.querySelector('[data-scene="cake"]');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    scene.add(new THREE.HemisphereLight(0xffeef5, 0x3a1838, 0.8));
    const key = new THREE.DirectionalLight(0xfff0e0, 0.85); key.position.set(4, 7, 6); scene.add(key);
    const rim = new THREE.DirectionalLight(0xff6f9f, 0.9); rim.position.set(-6, 3, -5); scene.add(rim);
    const rim2 = new THREE.DirectionalLight(0x9f7bff, 0.55); rim2.position.set(6, 2, -4); scene.add(rim2);
    const candleLight = new THREE.PointLight(0xffa64d, 1.6, 9, 2); candleLight.position.set(0, 3.0, 0.6); scene.add(candleLight);

    const root = new THREE.Group(); scene.add(root);
    const body = new THREE.Group(); root.add(body);
    const slicePivot = new THREE.Group(); slicePivot.position.set(0, 0, 1.0); root.add(slicePivot);
    const slice = new THREE.Group(); slice.position.set(0, 0, -1.0); slicePivot.add(slice);
    const W = TAU / 8;
    const groupFor = (a) => (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < W / 2 ? slice : body);

    // stand
    const gold = new THREE.MeshStandardMaterial({ color: 0xf0cf8a, metalness: 0.55, roughness: 0.3, emissive: 0x2e1c08 });
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.2, 0.1, 64), gold); plate.position.y = -0.05; root.add(plate);
    const plateRim = new THREE.Mesh(new THREE.TorusGeometry(2.28, 0.045, 10, 80), gold); plateRim.rotation.x = Math.PI / 2; root.add(plateRim);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.45, 0.9, 32), gold); stem.position.y = -0.55; root.add(stem);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.25, 0.12, 48), gold); base.position.y = -1.06; root.add(base);

    // sponge cross-section texture
    const spongeTex = canvasTex(256, 256, (g, w, h) => {
      const layers = [["#fbd3e0", 0.05], ["#fff6ee", 0.06], ["#f2cf9a", 0.24], ["#e2416e", 0.04], ["#fff6ee", 0.06], ["#f2cf9a", 0.24], ["#e2416e", 0.04], ["#fff6ee", 0.06], ["#f2cf9a", 0.21]];
      let y = 0;
      layers.forEach(([c, f]) => { g.fillStyle = c; g.fillRect(0, y, w, f * h + 1); y += f * h; });
      for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(160,100,50,${rnd(0.05, 0.2)})`; g.fillRect(rnd(0, w), rnd(0, h), 2, 2); }
      g.fillStyle = "#f7a8c2"; g.fillRect(w - 10, 0, 10, h);
    });
    const spongeMat = new THREE.MeshStandardMaterial({ map: spongeTex, roughness: 0.9, side: THREE.DoubleSide });

    // instancing helper (decorations split between body and slice)
    const batches = [];
    const dummy = new THREE.Object3D();
    function addI(geo, mat, group, pos, rotY = 0, sy = 1) {
      let b = batches.find((x) => x.geo === geo && x.mat === mat && x.group === group);
      if (!b) { b = { geo, mat, group, list: [] }; batches.push(b); }
      dummy.position.copy(pos); dummy.rotation.set(0, rotY, 0); dummy.scale.set(1, sy, 1); dummy.updateMatrix();
      b.list.push(dummy.matrix.clone());
    }

    const tiers = [
      { r: 1.75, h: 0.95, y: 0.0, side: 0xf7a8c2, top: 0xfbd3e0, drip: 0xfff7f2 },
      { r: 1.12, h: 0.85, y: 0.95, side: 0xfde4ec, top: 0xfff4f7, drip: 0xff6f9c }
    ];
    const pearl = new THREE.MeshStandardMaterial({ color: 0xfff6ee, roughness: 0.25, metalness: 0.15 });
    const beadGeo = new THREE.SphereGeometry(0.068, 12, 10);
    const dripGeo = new THREE.CylinderGeometry(0.055, 0.055, 1, 10, 1, true);
    const dripTip = new THREE.SphereGeometry(0.062, 10, 8);
    tiers.forEach((T) => {
      const sideM = new THREE.MeshStandardMaterial({ color: T.side, roughness: 0.55 });
      const topM = new THREE.MeshStandardMaterial({ color: T.top, roughness: 0.6 });
      const glazeM = new THREE.MeshStandardMaterial({ color: T.drip, roughness: 0.28, metalness: 0.05 });
      for (let k = 0; k < 8; k++) {
        const start = -W / 2 + k * W, g = k === 0 ? slice : body;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(T.r, T.r, T.h, 16, 1, false, start, W), [sideM, topM, topM]);
        m.position.y = T.y + T.h / 2; g.add(m);
        const gl = new THREE.Mesh(new THREE.CylinderGeometry(T.r + 0.014, T.r + 0.014, 0.05, 16, 1, false, start, W), glazeM);
        gl.position.y = T.y + T.h; g.add(gl);
      }
      [-W / 2, W / 2].forEach((a) => {
        [slice, body].forEach((grp) => {
          const pg = new THREE.PlaneGeometry(T.r, T.h); pg.translate(T.r / 2, 0, 0);
          const f = new THREE.Mesh(pg, spongeMat); f.rotation.y = a - Math.PI / 2; f.position.y = T.y + T.h / 2; grp.add(f);
        });
      });
      // pearl piping, bottom and top
      [[T.y + 0.06, T.r + 0.03], [T.y + T.h + 0.07, T.r - 0.05]].forEach(([yy, rr]) => {
        const cnt = Math.round((TAU * rr) / 0.15);
        for (let i = 0; i < cnt; i++) { const a = ((i + 0.5) / cnt) * TAU; addI(beadGeo, pearl, groupFor(a), new V3(Math.sin(a) * rr, yy, Math.cos(a) * rr)); }
      });
      // drips
      const dn = Math.round(T.r * 15);
      for (let i = 0; i < dn; i++) {
        const a = ((i + rnd(-0.3, 0.3)) / dn) * TAU, len = rnd(0.1, 0.45), rr = T.r + 0.012, top = T.y + T.h;
        addI(dripGeo, glazeM, groupFor(a), new V3(Math.sin(a) * rr, top - len / 2, Math.cos(a) * rr), 0, len);
        addI(dripTip, glazeM, groupFor(a), new V3(Math.sin(a) * rr, top - len, Math.cos(a) * rr));
      }
    });
    batches.forEach((b) => {
      const im = new THREE.InstancedMesh(b.geo, b.mat, b.list.length);
      b.list.forEach((m, i) => im.setMatrixAt(i, m));
      b.group.add(im);
    });

    // macarons on lower tier
    const macColors = [0xffa6c4, 0xd7b8ff, 0xb8f0d8, 0xffd59e];
    const shellGeo = new THREE.SphereGeometry(0.15, 20, 12), creamGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.05, 20);
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff8f0, roughness: 0.5 });
    for (let k = 0; k < 8; k++) {
      const a = k * (TAU / 8), r = 1.45, m = new THREE.Group();
      const sm = new THREE.MeshStandardMaterial({ color: macColors[k % 4], roughness: 0.55 });
      const s1 = new THREE.Mesh(shellGeo, sm); s1.scale.set(1, 1, 0.42); s1.position.z = 0.055;
      const s2 = s1.clone(); s2.position.z = -0.055;
      const cr = new THREE.Mesh(creamGeo, creamMat); cr.rotation.x = Math.PI / 2;
      m.add(s1, s2, cr);
      m.position.set(Math.sin(a) * r, 0.95 + 0.15, Math.cos(a) * r);
      m.rotation.set(-0.45, a, 0, "YXZ");
      groupFor(a).add(m);
    }
    // strawberries on top tier
    const berryMat = new THREE.MeshStandardMaterial({ color: 0xe0153c, roughness: 0.22, metalness: 0.05 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f9b4a, roughness: 0.6 });
    for (let k = 0; k < 5; k++) {
      const a = k * (TAU / 5), r = 0.86, b = new THREE.Group();
      const berry = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), berryMat); berry.scale.set(1, 1.25, 1);
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.05, 7), leafMat); leaf.position.y = 0.14; leaf.rotation.x = Math.PI;
      b.add(berry, leaf); b.position.set(Math.sin(a) * r, 1.8 + 0.13, Math.cos(a) * r); b.rotation.z = rnd(-0.3, 0.3);
      groupFor(a).add(b);
    }

    // candles
    const stripeTex = canvasTex(64, 256, (g, w, h) => {
      g.fillStyle = "#fff7fb"; g.fillRect(0, 0, w, h); g.fillStyle = "#ff6f9c";
      for (let y = -w; y < h + w; y += 34) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 40); g.lineTo(w, y + 54); g.lineTo(0, y + 14); g.fill(); }
    });
    const candleMat = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.5 });
    const wickMat = new THREE.MeshBasicMaterial({ color: 0x221510 });
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const topY = 1.8 + 0.025;
    const candles = [36, 108, 180, 252, 324].map((deg, i) => {
      const a = (deg * Math.PI) / 180, r = 0.64, g = new THREE.Group();
      g.position.set(Math.sin(a) * r, topY, Math.cos(a) * r);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.62, 16), candleMat); c.position.y = 0.31;
      const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.006, 0.08, 6), wickMat); wick.position.y = 0.66;
      const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      flame.scale.set(0.17, 0.34, 1); flame.position.y = 0.8;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffa040, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.scale.set(0.95, 0.95, 1); glow.position.y = 0.78;
      const hit = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.2, 0.42), hitMat); hit.position.y = 0.55; hit.userData.i = i;
      g.add(c, wick, flame, glow, hit); body.add(g);
      return { g, flame, glow, hit, lit: true, i };
    });

    // topper
    const topperTex = lateTex(640, 260, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#fff3c8"); gr.addColorStop(0.5, "#f1c56e"); gr.addColorStop(1, "#c9923f");
      g.fillStyle = gr; g.textAlign = "center"; g.textBaseline = "middle";
      g.shadowColor = "rgba(120,60,0,.6)"; g.shadowBlur = 6;
      const fitFont = (str, size) => {
        g.font = `400 ${size}px "Great Vibes", cursive`;
        const tw = g.measureText(str).width;
        if (tw > w * 0.92) g.font = `400 ${Math.floor((size * w * 0.92) / tw)}px "Great Vibes", cursive`;
      };
      fitFont("Happy Birthday", 104); g.fillText("Happy Birthday", w / 2, 82);
      fitFont(CFG.name, 96); g.fillText(CFG.name, w / 2, 192);
    });
    const topper = new THREE.Group();
    const tMat = new THREE.MeshBasicMaterial({ map: topperTex, transparent: true, depthWrite: false });
    const tf = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.61), tMat);
    const tb = tf.clone(); tb.rotation.y = Math.PI;
    topper.add(tf, tb);
    [-0.45, 0.45].forEach((x) => { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.05, 8), gold); s.position.set(x, -0.5, 0); topper.add(s); });
    topper.position.set(0, topY + 1.3, -0.1); body.add(topper);

    // knife
    const knife = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.42, 2.0), new THREE.MeshStandardMaterial({ color: 0xe8edf2, metalness: 0.9, roughness: 0.15, emissive: 0x333a44 }));
    blade.position.z = 1.0;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.75, 16), gold); handle.rotation.x = Math.PI / 2; handle.position.z = 2.4;
    knife.add(blade, handle); knife.visible = false; knife.position.y = 4; root.add(knife);

    // smoke + sparkles
    const smokes = [];
    function puff(c) {
      const wp = new V3(); c.flame.getWorldPosition(wp); root.worldToLocal(wp);
      for (let k = 0; k < 7; k++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xd8ccd8, transparent: true, opacity: 0.4, depthWrite: false }));
        s.position.copy(wp); s.scale.setScalar(0.15); root.add(s);
        smokes.push({ s, life: 1 + k * 0.12, vx: rnd(-0.12, 0.12), vy: rnd(0.4, 0.7) });
      }
    }
    const magic = makePoints(low ? 160 : 260, () => [0, 0, 0], 0.07, 0.9, null, () => new THREE.Color(Math.random() < 0.7 ? 0xf6d28b : 0xff8fb1));
    const magicSeed = Array.from({ length: magic.geometry.attributes.position.count }, () => ({ a: rnd(0, TAU), r: rnd(2.3, 3.1), y: rnd(-1, 4), s: rnd(0.2, 0.6) }));
    scene.add(magic);

    let rot = 0, target = -0.35, vel = 0, dragging = false, lastX = 0, downX = 0, downT = 0, cutting = false, floatSlice = false, lightTarget = 1.6, lightNow = 1.6;
    const api = { onAllOut: null, onCut: null, lit: () => candles.filter((c) => c.lit).length };

    function blow(c) {
      if (!c || !c.lit) return;
      c.lit = false;
      gsap.to(c.flame.scale, { x: 0, y: 0, duration: 0.35, ease: "power2.in" });
      gsap.to(c.glow.material, { opacity: 0, duration: 0.5 });
      puff(c); window.Sound && Sound.blow();
      const left = api.lit();
      lightTarget = (1.6 * left) / 5;
      if (left === 0) setTimeout(() => api.onAllOut && api.onAllOut(), 700);
    }
    api.blowOne = () => blow(candles.find((c) => c.lit));
    api.blowAll = () => candles.filter((c) => c.lit).forEach((c, k) => setTimeout(() => blow(c), k * 160));
    api.cut = () => {
      if (cutting) return; cutting = true;
      const rr = Math.round(target / TAU) * TAU; target = rr; vel = 0;
      const tl = gsap.timeline();
      tl.to({}, { duration: 1.1 })
        .set(knife, { visible: true })
        .set(knife.rotation, { y: W / 2 })
        .fromTo(knife.position, { y: 4.2 }, { y: 0.24, duration: 0.9, ease: "power2.in" })
        .call(() => window.Sound && Sound.pop())
        .to(knife.position, { y: 4.2, duration: 0.6, ease: "power2.out" })
        .set(knife.rotation, { y: -W / 2 })
        .to(knife.position, { y: 0.24, duration: 0.9, ease: "power2.in" })
        .call(() => window.Sound && Sound.pop())
        .to(knife.position, { y: 4.2, duration: 0.6, ease: "power2.out" })
        .set(knife, { visible: false })
        .to(slicePivot.position, { z: 2.5, y: 0.7, x: 1.55, duration: 1.7, ease: "power3.inOut" })
        .to(slicePivot.rotation, { y: 1.1, x: 0.12, duration: 1.7, ease: "power3.inOut" }, "<")
        .call(() => { floatSlice = true; api.onCut && api.onCut(); });
    };

    function onAspect(a) {
      const d = Math.max(9.2, 2.9 / (Math.tan((camera.fov * Math.PI) / 360) * a));
      const dir = new V3(0, 0.3, 1).normalize();
      camera.position.copy(dir.multiplyScalar(d)).add(new V3(0, 0.75, 0));
      camera.lookAt(0, 0.7, 0);
    }

    function update(dt, t) {
      if (!dragging && !cutting) { target += vel; vel *= 0.93; target += dt * 0.12; }
      rot += (target - rot) * Math.min(1, dt * 6);
      root.rotation.y = rot;
      const lit = api.lit();
      candles.forEach((c) => {
        if (!c.lit) return;
        const f = 1 + Math.sin(t * 22 + c.i * 7) * 0.06 + Math.sin(t * 13.7 + c.i) * 0.05;
        c.flame.scale.set(0.17 * (2 - f), 0.34 * f, 1);
        c.flame.position.x = Math.sin(t * 9 + c.i) * 0.01;
        c.glow.material.opacity = 0.45 + Math.sin(t * 17 + c.i) * 0.08;
      });
      lightNow += (lightTarget - lightNow) * Math.min(1, dt * 3);
      candleLight.intensity = lightNow * (lit ? 0.9 + Math.sin(t * 19) * 0.08 + Math.sin(t * 7.3) * 0.05 : 1);
      for (let i = smokes.length - 1; i >= 0; i--) {
        const p = smokes[i]; p.life -= dt;
        p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt;
        p.s.scale.setScalar(0.15 + (1.6 - p.life) * 0.5);
        p.s.material.opacity = Math.max(0, Math.min(0.4, p.life * 0.35));
        if (p.life <= 0) { root.remove(p.s); p.s.material.dispose(); smokes.splice(i, 1); }
      }
      if (floatSlice) {
        slicePivot.position.y = 0.7 + Math.sin(t * 1.3) * 0.1;
        slicePivot.rotation.y += dt * 0.45;
      }
      const pa = magic.geometry.attributes.position;
      magicSeed.forEach((m, i) => {
        const y = ((m.y + t * m.s) % 5) - 1, a = m.a + t * 0.25 * m.s;
        pa.setXYZ(i, Math.cos(a) * m.r, y, Math.sin(a) * m.r);
      });
      pa.needsUpdate = true;
      magic.material.uniforms.uTime.value = t;
    }

    el.addEventListener("pointerdown", (e) => { dragging = true; lastX = downX = e.clientX; downT = performance.now(); vel = 0; });
    addEventListener("pointermove", (e) => {
      if (!dragging || cutting) return;
      const dx = e.clientX - lastX; lastX = e.clientX;
      const d = (dx / (el.clientWidth || innerWidth)) * Math.PI * 1.4;
      target += d; vel = d * 0.5;
    });
    const end = (e) => {
      if (!dragging) return; dragging = false;
      if (e.type === "pointerup" && Math.abs(e.clientX - downX) < 8 && performance.now() - downT < 450) {
        raycaster.setFromCamera(pickNDC(el, e), camera);
        const hits = raycaster.intersectObjects(candles.map((c) => c.hit));
        if (hits.length) blow(candles[hits[0].object.userData.i]);
      }
    };
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);

    api.view = addView(el, scene, camera, update, onAspect);
    return api;
  })();

  /* ======================================================================
     GIFT — box that opens; a glowing 3D heart rises out of it
     ====================================================================== */
  const gift = (() => {
    const el = document.querySelector('[data-scene="gift"]');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    scene.add(new THREE.HemisphereLight(0xfff0f6, 0x30102a, 0.85));
    const key = new THREE.DirectionalLight(0xfff2e6, 0.9); key.position.set(3, 6, 5); scene.add(key);
    const rimL = new THREE.DirectionalLight(0xff5c8a, 1.0); rimL.position.set(-5, 2, -4); scene.add(rimL);
    const inner = new THREE.PointLight(0xffc58a, 0, 10, 2); inner.position.set(0, 1.6, 0); scene.add(inner);

    const giftG = new THREE.Group(); scene.add(giftG);
    const paper = canvasTex(512, 512, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, "#ff5c8a"); gr.addColorStop(1, "#c81e5a");
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        g.fillStyle = (x + y) % 2 ? "rgba(255,220,150,.9)" : "rgba(255,255,255,.55)";
        heartPath(g, x * 64 + 32 + (y % 2) * 16, y * 64 + 32, (x + y) % 2 ? 22 : 14); g.fill();
      }
    });
    const paperMat = new THREE.MeshStandardMaterial({ map: paper, roughness: 0.45, metalness: 0.05 });
    const ribbon = new THREE.MeshStandardMaterial({ color: 0xf6d28b, roughness: 0.28, metalness: 0.55, emissive: 0x3a2508 });
    const boxH = 1.5;
    const box = new THREE.Mesh(new THREE.BoxGeometry(2, boxH, 2), paperMat); box.position.y = boxH / 2; giftG.add(box);
    [[0.32, 2.02], [2.02, 0.32]].forEach(([x, z]) => {
      const rb = new THREE.Mesh(new THREE.BoxGeometry(x, boxH + 0.01, z), ribbon);
      rb.position.y = boxH / 2; giftG.add(rb);
    });

    const lid = new THREE.Group(); lid.position.y = boxH + 0.2; giftG.add(lid);
    const lidPaper = paperMat.clone(); const lidRibbon = ribbon.clone();
    [lidPaper, lidRibbon].forEach((m) => (m.transparent = true));
    lid.add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.4, 2.2), lidPaper));
    lid.add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.41, 2.22), lidRibbon));
    lid.add(new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.41, 0.34), lidRibbon));
    const loopGeo = new THREE.TorusGeometry(0.36, 0.1, 16, 48);
    [-1, 1].forEach((s) => {
      const l = new THREE.Mesh(loopGeo, lidRibbon); l.position.set(0.36 * s, 0.48, 0); l.rotation.set(0, 0, s * 0.5); l.scale.set(1, 0.75, 0.6); lid.add(l);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.7), lidRibbon); tail.position.set(0.2 * s, 0.24, 0.32); tail.rotation.set(0.3, s * 0.5, 0); lid.add(tail);
    });
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), lidRibbon); knot.position.y = 0.36; lid.add(knot);

    const beamTex = canvasTex(8, 128, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(1, "rgba(255,255,255,1)");
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 0.85, 4.5, 40, 1, true), new THREE.MeshBasicMaterial({ map: beamTex, color: 0xffd9a8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
    beam.position.y = boxH + 2.2; giftG.add(beam);
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc58a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    flash.position.y = boxH + 0.2; flash.scale.set(5, 5, 1); giftG.add(flash);

    // 3D heart
    const hs = new THREE.Shape();
    hs.moveTo(5, 5); hs.bezierCurveTo(5, 5, 4, 0, 0, 0); hs.bezierCurveTo(-6, 0, -6, 7, -6, 7);
    hs.bezierCurveTo(-6, 11, -3, 15.4, 5, 19); hs.bezierCurveTo(12, 15.4, 16, 11, 16, 7);
    hs.bezierCurveTo(16, 7, 16, 0, 10, 0); hs.bezierCurveTo(7, 0, 5, 5, 5, 5);
    const hg = new THREE.ExtrudeGeometry(hs, { depth: 3, bevelEnabled: true, bevelSegments: 6, steps: 1, bevelSize: 1.4, bevelThickness: 1.4, curveSegments: 32 });
    hg.center(); hg.rotateZ(Math.PI);
    const heart = new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ color: 0xff2e63, emissive: 0xc8123f, emissiveIntensity: 0.55, metalness: 0.35, roughness: 0.22 }));
    heart.scale.setScalar(0.001); heart.position.y = 0.8; giftG.add(heart);
    const heartGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff4f86, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    heartGlow.scale.set(4, 4, 1); giftG.add(heartGlow);

    // heart particles
    const HN = low ? 120 : 200;
    const hp = new Float32Array(HN * 3), hc = new Float32Array(HN * 3), hv = [];
    for (let i = 0; i < HN; i++) { const c = paletteColor(); hc.set([c.r, c.g, c.b], i * 3); hv.push(new V3()); }
    const hGeo = new THREE.BufferGeometry();
    hGeo.setAttribute("position", new THREE.BufferAttribute(hp, 3));
    hGeo.setAttribute("color", new THREE.BufferAttribute(hc, 3));
    const hMat = new THREE.PointsMaterial({ map: heartTex, size: 0.32, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const hPts = new THREE.Points(hGeo, hMat); hPts.frustumCulled = false; giftG.add(hPts);
    let burstT = -1;
    function burst() {
      burstT = 0; hMat.opacity = 1;
      for (let i = 0; i < HN; i++) {
        hp.set([rnd(-0.5, 0.5), boxH, rnd(-0.5, 0.5)], i * 3);
        const a = rnd(0, TAU), sp = rnd(1, 3.4);
        hv[i].set(Math.cos(a) * sp, rnd(3, 7), Math.sin(a) * sp);
      }
      hGeo.attributes.position.needsUpdate = true;
    }

    const sparkles = makePoints(low ? 120 : 220, () => { const a = rnd(0, TAU), r = rnd(1.8, 3.5); return [Math.cos(a) * r, rnd(-0.5, 4), Math.sin(a) * r]; }, 0.08, 0.9);
    scene.add(sparkles);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.MeshBasicMaterial({ map: glowTex, color: 0xff4f86, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.3; scene.add(floor);

    let opened = false, spin = 0.35;
    const api = { onOpen: null };
    api.open = () => {
      if (opened) return; opened = true;
      window.Sound && Sound.whoosh();
      const tl = gsap.timeline();
      tl.to(giftG.rotation, { z: 0.06, duration: 0.07, yoyo: true, repeat: 7, ease: "sine.inOut" })
        .set(giftG.rotation, { z: 0 })
        .to(lid.position, { y: 5.5, x: 2.2, duration: 1.3, ease: "power2.out" })
        .to(lid.rotation, { x: -1.3, z: 1.1, duration: 1.3, ease: "power2.out" }, "<")
        .to([lidPaper, lidRibbon], { opacity: 0, duration: 0.8 }, "<0.5")
        .to(inner, { intensity: 3.2, duration: 1 }, "<-0.6")
        .to(beam.material, { opacity: 0.55, duration: 1 }, "<")
        .to(flash.material, { opacity: 0.9, duration: 0.5 }, "<")
        .to(flash.material, { opacity: 0.35, duration: 1.2 })
        .call(() => { burst(); window.Sound && Sound.chime(1.2); }, null, "<-1")
        .to(heart.position, { y: boxH + 1.5, duration: 2, ease: "power3.out" }, "<")
        .to(heart.scale, { x: 0.07, y: 0.07, z: 0.07, duration: 2, ease: "back.out(1.7)" }, "<")
        .to(heartGlow.material, { opacity: 0.6, duration: 1.5 }, "<")
        .call(() => { spin = 0.12; api.onOpen && api.onOpen(); }, null, "-=0.6");
    };

    function onAspect(a) {
      const d = Math.max(9, 2.6 / (Math.tan((camera.fov * Math.PI) / 360) * a));
      camera.position.set(0, 2.6 + d * 0.12, d);
      camera.lookAt(0, 1.45, 0);
    }

    function update(dt, t) {
      giftG.rotation.y += dt * spin;
      giftG.position.y = Math.sin(t * 1.4) * 0.1;
      if (!opened) lid.position.y = boxH + 0.2 + Math.max(0, Math.sin(t * 3)) * 0.03;
      heart.rotation.y = Math.sin(t * 1.1) * 0.55 - giftG.rotation.y;
      const hb = 1 + Math.max(0, Math.sin(t * 5)) * 0.06;
      if (heart.scale.x > 0.05) heart.scale.setScalar(0.07 * hb);
      heartGlow.position.copy(heart.position);
      if (burstT >= 0) {
        burstT += dt;
        for (let i = 0; i < HN; i++) {
          hv[i].y -= 4.2 * dt; hv[i].multiplyScalar(0.985);
          hp[i * 3] += hv[i].x * dt; hp[i * 3 + 1] += hv[i].y * dt; hp[i * 3 + 2] += hv[i].z * dt;
        }
        hGeo.attributes.position.needsUpdate = true;
        hMat.opacity = Math.max(0, 1 - burstT / 3.2);
        if (burstT > 3.2) burstT = -1;
      }
      sparkles.rotation.y = t * 0.05; sparkles.material.uniforms.uTime.value = t;
    }
    el.addEventListener("click", () => api.open());
    api.view = addView(el, scene, camera, update, onAspect);
    return api;
  })();

  /* ---------------- render loop ---------------- */
  const clock = new THREE.Clock();
  let perfT = 0, perfN = 0, perfSkip = 60;
  function frame() {
    requestAnimationFrame(frame);
    const raw = clock.getDelta();
    const dt = Math.min(raw, 0.05), t = clock.elapsedTime;
    // adaptive quality: if the average frame rate stays below ~40fps, render fewer pixels
    if (perfSkip > 0) perfSkip--;
    else if (!document.hidden && raw < 0.5) {
      perfT += raw; perfN++;
      if (perfT > 2) {
        const fps = perfN / perfT; perfT = 0; perfN = 0;
        if (fps < 40 && PR > 0.75) {
          PR = Math.max(0.75, PR - 0.25);
          renderer.setPixelRatio(PR); uPRu.value = PR; resize(); perfSkip = 30;
        }
      }
    }
    const Wd = canvas.clientWidth, Hd = canvas.clientHeight;
    renderer.setScissorTest(false);
    renderer.clear();
    bg.update(dt, t, Wd, Hd);
    renderer.setViewport(0, 0, Wd, Hd);
    renderer.render(bg.scene, bg.camera);
    renderer.setScissorTest(true);
    for (const v of views) {
      const r = v.el.getBoundingClientRect();
      v.visible = r.bottom > 0 && r.top < Hd && r.width > 0 && r.height > 0 && !v.el.closest(".hidden");
      if (!v.visible) continue;
      const a = r.width / r.height;
      if (Math.abs(a - v.aspect) > 0.001) {
        v.aspect = a; v.camera.aspect = a; v.camera.updateProjectionMatrix();
        v.onAspect && v.onAspect(a);
      }
      v.update(dt, t);
      const bottom = Hd - r.bottom;
      renderer.setViewport(r.left, bottom, r.width, r.height);
      renderer.setScissor(r.left, bottom, r.width, r.height);
      renderer.clearDepth();
      renderer.render(v.scene, v.camera);
    }
  }

  window.Scenes = {
    hero, gallery, cake, gift,
    start() { late.forEach((f) => f()); frame(); }
  };
})();
