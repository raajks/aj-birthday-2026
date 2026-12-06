/* Page flow: loader → gate → chapters → finale */
(function () {
  const C = window.BIRTHDAY;
  const S = window.Sound;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const [by, bm, bdd] = (C.birthDate || "").split("-").map(Number);
  const bday = new Date(by || new Date().getFullYear(), (bm || 1) - 1, bdd || 1);

  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  scrollTo(0, 0);

  /* ---------- text fill-ins ---------- */
  const WISH = C.wishName || C.name; // name used in every "Happy Birthday, ..." line
  document.title = `Happy Birthday ${WISH} ❤️`;
  $$(".js-name").forEach((e) => (e.textContent = C.name));
  $$(".js-wish").forEach((e) => (e.textContent = WISH));
  $("#gateImg").src = C.gatePhoto || (C.herPhotos[0] && C.herPhotos[0].src) || C.portrait;
  $("#brandName").textContent = C.nickname || C.name;
  $("#heroEyebrow").textContent = `${bday.getDate()} ${MONTHS[bday.getMonth()]} · Just for you`;
  $(".finale .eyebrow").textContent = `${String(bday.getDate()).padStart(2, "0")} · ${String(bday.getMonth() + 1).padStart(2, "0")} · always`;
  $("#paperDate").textContent = `${bday.getDate()} ${MONTHS[bday.getMonth()]} ${bday.getFullYear()}`;
  $("#signName").textContent = C.fromName || "Aapka best friend";
  if (C.letterSign) $("#signLine").textContent = C.letterSign;
  if (C.usNote) $("#usNote").innerHTML = C.usNote;
  $("#finaleTitle").textContent = C.finale.title;
  $("#finaleLine").textContent = C.finale.line;
  if (C.usPhotos[0]) $("#finalePhoto").src = C.usPhotos[0].src;
  $("#heroMsg").textContent = C.heroMessage || "";

  /* ---------- toast ---------- */
  let toastT;
  function toast(msg, ms = 3200) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), ms);
  }

  /* ---------- preload ---------- */
  const srcs = [...C.herPhotos.map((p) => p.src), ...C.usPhotos.map((p) => p.src)];
  let done = 0;
  const setPct = () => {
    const p = Math.round((done / (srcs.length + 1)) * 100);
    $("#loaderFill").style.width = p + "%"; $("#loaderPct").textContent = p + "%";
  };
  const loadImg = (src) => new Promise((res) => {
    const im = new Image();
    im.onload = () => { done++; setPct(); res(im); };
    im.onerror = () => { done++; setPct(); res(null); };
    im.src = src;
  });
  const fonts = document.fonts
    ? Promise.race([
        Promise.all([
          document.fonts.load('400 80px "Great Vibes"'),
          document.fonts.load('700 80px "Dancing Script"'),
          document.fonts.load('italic 500 80px "Playfair Display"'),
          document.fonts.load('700 40px "Caveat"'),
          document.fonts.load('400 20px "Poppins"')
        ]),
        new Promise((r) => setTimeout(r, 1800))
      ]).catch(() => {})
    : Promise.resolve();

  // Only her portrait (for the particle face) and the fonts are needed to open the gate;
  // the gallery photos keep loading in the background and the ring is built when they arrive.
  const herLoad = Promise.all(C.herPhotos.map((p) => loadImg(p.src)));
  C.usPhotos.forEach((p) => loadImg(p.src));
  const loaderMin = new Promise((r) => setTimeout(r, 700));
  Promise.all([fonts, Scenes.hero.ready, loaderMin]).then(([, faceOk]) => {
    if (!faceOk) console.warn("Portrait could not be read for the particle face:", C.portrait);
    $("#loaderFill").style.width = "100%"; $("#loaderPct").textContent = "100%";
    Scenes.start();
    Scenes.hero.form();
    setTimeout(() => {
      $("#loader").classList.add("done");
      $("#gate").classList.add("show");
    }, 250);
    herLoad.then((her) => fonts.then(() => {
      const herOk = her.map((im, i) => ({ im, i })).filter((x) => x.im);
      herIndexMap = herOk.map((x) => x.i);
      Scenes.gallery.build(herOk.map((x) => x.im));
    }));
    if (location.protocol === "file:") {
      setTimeout(() => toast("Tip: open this through http://localhost (XAMPP) or a hosted link for the best experience.", 6000), 1500);
    }
  });
  let herIndexMap = [];

  /* ---------- gate ---------- */
  $("#gateBtn").addEventListener("click", () => {
    S.init(); S.startMusic(); S.chime();
    $("#musicBtn").classList.add("on");
    $("#gate").classList.add("gone");
    document.body.classList.remove("locked");
    document.body.classList.add("started");
    Scenes.hero.reveal();
  });

  /* ---------- hero: face assembled → birthday reveal ---------- */
  Scenes.hero.onRevealed = () => {
    $("#heroReveal").classList.add("show");
    $("#heroReplay").classList.add("show");
    S.chime(1.1);
    burstConfetti(0.5, 0.75, 110);
  };
  Scenes.hero.onMorph = (toText) => $("#heroReveal").classList.toggle("dim", toText);
  Scenes.hero.onReplay = () => {
    $("#heroReveal").classList.remove("dim");
    $("#heroReveal").classList.remove("show");
    $("#heroReplay").classList.remove("show");
  };
  $("#heroReplay").addEventListener("click", (e) => { e.stopPropagation(); Scenes.hero.replay(); S.chime(0.8); });

  /* ---------- music ---------- */
  $("#musicBtn").addEventListener("click", () => {
    const on = S.toggle();
    $("#musicBtn").classList.toggle("on", on);
  });
  document.addEventListener("visibilitychange", () => {
    if (!S.ctx) return;
    if (document.hidden) { S.ctx.suspend(); S.song && S.song.pause(); }
    else { S.ctx.resume(); if (S.musicOn && S.song) S.song.play().catch(() => {}); }
  });


  /* ---------- reveal on scroll + dots ---------- */
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.15 });
  $$(".reveal").forEach((e) => io.observe(e));

  const sections = $$("[data-dot]");
  const dots = $("#dots");
  sections.forEach((s) => {
    const a = document.createElement("a"); a.href = "#" + s.id; a.innerHTML = `<span>${s.dataset.dot}</span>`;
    a.setAttribute("aria-label", s.dataset.dot);
    dots.appendChild(a);
  });
  const dio = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) {
      const i = sections.indexOf(e.target);
      $$("a", dots).forEach((a, k) => a.classList.toggle("active", k === i));
    }
  }), { rootMargin: "-45% 0px -45% 0px" });
  sections.forEach((s) => dio.observe(s));

  /* ---------- chapter 1: photo ring ---------- */
  const cap = $("#ringCaption");
  let capT;
  Scenes.gallery.onFront = (i) => {
    const p = C.herPhotos[herIndexMap[i]];
    cap.classList.add("fade");
    clearTimeout(capT);
    capT = setTimeout(() => { cap.textContent = p ? p.caption : ""; cap.classList.remove("fade"); }, 250);
  };
  Scenes.gallery.onPick = (i) => { S.chime(); openLightbox(C.herPhotos, herIndexMap[i]); };
  $("#ringPrev").addEventListener("click", () => { Scenes.gallery.go(-1); S.chime(0.9); });
  $("#ringNext").addEventListener("click", () => { Scenes.gallery.go(1); S.chime(1.1); });

  /* ---------- chapter 2: thank-you lines ---------- */
  const tl = $("#thanksLines");
  C.thankYouLines.forEach((l) => { const p = document.createElement("p"); p.textContent = l; tl.appendChild(p); });
  const lines = $$("p", tl);
  const thanks = $("#thanks");
  let lastOn = -1;
  function onScrollThanks() {
    const r = thanks.getBoundingClientRect();
    const prog = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)));
    let on = -1;
    lines.forEach((p, i) => { const show = prog > (i / lines.length) * 0.9 + 0.02; p.classList.toggle("on", show); if (show) on = i; });
    if (on > lastOn && on >= 0) S.chime(0.8 + on * 0.08);
    lastOn = on;
  }
  addEventListener("scroll", onScrollThanks, { passive: true });

  /* ---------- chapter 3: us polaroids ---------- */
  const pol = $("#polaroids");
  C.usPhotos.forEach((p, i) => {
    const d = document.createElement("div");
    d.className = "polaroid";
    d.style.setProperty("--r", (i % 2 ? -1 : 1) * (1.5 + Math.random() * 1.5) + "deg");
    d.innerHTML = `
      <span class="pin"></span>
      <div class="pcard">
        <div class="pface pfront"><img src="${p.src}" alt="Us" loading="lazy"><div class="pcap">${p.caption}</div></div>
        <div class="pface pback"><span class="heart-stamp">❤</span><p>${p.back || p.caption}</p><span class="zoom">View larger</span></div>
      </div>`;
    $(".pcard", d).addEventListener("click", (e) => {
      if (e.target.classList.contains("zoom")) { e.stopPropagation(); openLightbox(C.usPhotos, i); return; }
      d.classList.toggle("flipped"); S.chime(d.classList.contains("flipped") ? 1.1 : 0.9);
    });
    pol.appendChild(d);
  });
  const bulbs = $("#bulbs");
  for (let i = 0; i <= 24; i++) {
    const x = i / 24;
    // follows the SVG path roughly: M0,20 Q250,110 500,60 T1000,30 (viewBox height 120)
    const y = x < 0.5 ? quad(20, 110, 60, x * 2) : quad(60, 10, 30, (x - 0.5) * 2);
    const b = document.createElement("span"); b.className = "bulb";
    b.style.left = x * 100 + "%"; b.style.top = (y / 120) * 100 + "%"; b.style.animationDelay = (Math.random() * 2.4).toFixed(2) + "s";
    bulbs.appendChild(b);
  }
  function quad(a, b, c, t) { return (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c; }

  /* ---------- lightbox ---------- */
  let lbList = [], lbIdx = 0;
  const lb = $("#lightbox");
  function showLb() {
    const p = lbList[lbIdx]; if (!p) return;
    $("#lbImg").src = p.src; $("#lbCap").textContent = p.caption;
  }
  function openLightbox(list, i) { lbList = list; lbIdx = i; showLb(); lb.classList.add("show"); }
  const lbGo = (d) => { lbIdx = (lbIdx + d + lbList.length) % lbList.length; showLb(); S.chime(1 + d * 0.05); };
  $("#lbClose").addEventListener("click", () => lb.classList.remove("show"));
  $("#lbPrev").addEventListener("click", () => lbGo(-1));
  $("#lbNext").addEventListener("click", () => lbGo(1));
  lb.addEventListener("click", (e) => { if (e.target === lb) lb.classList.remove("show"); });
  let sx = null;
  lb.addEventListener("touchstart", (e) => (sx = e.touches[0].clientX), { passive: true });
  lb.addEventListener("touchend", (e) => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) lbGo(dx < 0 ? 1 : -1); sx = null; });
  addEventListener("keydown", (e) => {
    if (lb.classList.contains("show")) {
      if (e.key === "Escape") lb.classList.remove("show");
      if (e.key === "ArrowRight") lbGo(1);
      if (e.key === "ArrowLeft") lbGo(-1);
    } else if (e.key === "Escape") { closeLetter(); }
  });

  /* ---------- bonus: funny throwback ---------- */
  const TB = C.throwback;
  if (!TB) $("#throwback").remove();
  else {
    $("#tbImg").src = TB.src;
    $("#tbBubble").textContent = TB.bubble || "";
    $("#tbCaption").innerHTML = TB.caption || "";
    $("#tbTicker").textContent = (TB.ticker || "").repeat(2);
    let emo = null;
    $("#tbFile").addEventListener("click", () => {
      $("#throwback").classList.add("open");
      S.whoosh();
      setTimeout(() => S.pop(), 1150);
      setTimeout(() => S.boom(), 1850);
      setTimeout(() => {
        try {
          if (!emo && confetti.shapeFromText) emo = ["😂", "🤭", "📞", "😆"].map((text) => confetti.shapeFromText({ text, scalar: 2.2 }));
          const r = $(".tb-photo").getBoundingClientRect();
          confetti({ shapes: emo || undefined, scalar: emo ? 2.2 : 1, particleCount: emo ? 34 : 80, spread: 110, startVelocity: 34,
            origin: { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height * 0.4) / innerHeight }, ticks: 240, zIndex: 75 });
        } catch (e) {}
      }, 1850);
    });
    $("#tbClose").addEventListener("click", () => {
      $("#throwback").classList.remove("open");
      $("#throwback").scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  /* ---------- our day out: swipeable pile of photos ---------- */
  const DO = C.dayOut;
  if (!DO || !DO.photos || !DO.photos.length) { $("#dayout") && $("#dayout").remove(); }
  else {
    const stage = $("#doStage"), photos = DO.photos, n = photos.length;
    const tilt = [-4, 5, -7, 3, -2, 6, -5];
    let order = photos.map((_, i) => i);
    $("#doNote").innerHTML = DO.note || "";
    $("#doRoute").innerHTML = photos.map((p, i) => `<div class="do-stop" data-i="${i}"><i></i>${p.tag || ""}</div>`).join("");
    const cards = photos.map((p, i) => {
      const c = document.createElement("div");
      c.className = "do-card";
      c.innerHTML = `<div class="ph"><img src="${p.src}" alt="" draggable="false"></div>`;
      c.dataset.a = "1";
      const im = c.querySelector("img");
      const setA = () => { if (im.naturalWidth) { c.dataset.a = String(im.naturalWidth / im.naturalHeight); layout(); } };
      im.complete ? requestAnimationFrame(setA) : im.addEventListener("load", setA);
      stage.appendChild(c);
      return c;
    });
    function size(c) {
      const W = stage.clientWidth, H = stage.clientHeight, a = +c.dataset.a || 1;
      let w = Math.min(W * 0.9, 560), h = w / a;
      if (h > H * 0.86) { h = H * 0.86; w = h * a; }
      c.style.width = w + 20 + "px"; c.style.height = h + 22 + "px";
    }
    function layout() {
      order.forEach((idx, k) => {
        const c = cards[idx];
        size(c);
        c.style.zIndex = String(100 - k);
        c.style.transform = `translate(-50%, -50%) translate(${k * 6}px, ${k * 8}px) rotate(${k === 0 ? tilt[idx % tilt.length] * 0.35 : tilt[idx % tilt.length]}deg) scale(${1 - k * 0.035})`;
        c.style.opacity = k > 3 ? "0" : "1";
      });
      const cur = order[0];
      $("#doCount").textContent = `${String(cur + 1).padStart(2, "0")} / ${String(n).padStart(2, "0")}`;
      const cap = $("#doCap");
      if (cap.dataset.i !== String(cur)) {
        cap.classList.add("fade");
        setTimeout(() => { cap.textContent = photos[cur].caption || ""; cap.dataset.i = String(cur); cap.classList.remove("fade"); }, 250);
      }
      $$(".do-stop", $("#doRoute")).forEach((s, i) => { s.classList.toggle("on", i === cur); s.classList.toggle("done", i < cur); });
    }
    let busy = false;
    function next(dir = 1) {
      if (busy) return; busy = true;
      if (dir > 0) {
        const top = cards[order[0]];
        top.style.transform = `translate(-50%, -50%) translate(${stage.clientWidth * 0.9}px, -60px) rotate(24deg)`;
        S.pop();
        setTimeout(() => { order.push(order.shift()); layout(); busy = false; }, 330);
      } else {
        order.unshift(order.pop());
        const c = cards[order[0]];
        c.classList.add("dragging");
        c.style.zIndex = "101";
        c.style.transform = `translate(-50%, -50%) translate(${-stage.clientWidth * 0.9}px, -60px) rotate(-24deg)`;
        c.getBoundingClientRect();
        c.classList.remove("dragging");
        S.pop();
        layout(); setTimeout(() => (busy = false), 300);
      }
    }
    function goTo(i) { while (order[0] !== i) order.push(order.shift()); layout(); S.chime(1.1); }
    $("#doNext").addEventListener("click", () => next(1));
    $("#doPrev").addEventListener("click", () => next(-1));
    $("#doRoute").addEventListener("click", (e) => { const s = e.target.closest(".do-stop"); if (s) goTo(+s.dataset.i); });
    // drag / swipe the top card
    let drag = null;
    stage.addEventListener("pointerdown", (e) => {
      const c = cards[order[0]];
      if (!c.contains(e.target) || busy) return;
      drag = { c, x: e.clientX, y: e.clientY, dx: 0, t: performance.now() };
      c.classList.add("dragging");
      c.setPointerCapture && c.setPointerCapture(e.pointerId);
    });
    stage.addEventListener("pointermove", (e) => {
      if (!drag) return;
      drag.dx = e.clientX - drag.x;
      drag.c.style.transform = `translate(-50%, -50%) translate(${drag.dx}px, ${(e.clientY - drag.y) * 0.2}px) rotate(${drag.dx * 0.06}deg)`;
    });
    const endDrag = () => {
      if (!drag) return;
      const { c, dx, t } = drag; drag = null;
      c.classList.remove("dragging");
      if (Math.abs(dx) > 70) {
        busy = true;
        c.style.transform = `translate(-50%, -50%) translate(${Math.sign(dx) * stage.clientWidth * 0.9}px, -40px) rotate(${Math.sign(dx) * 24}deg)`;
        S.pop();
        setTimeout(() => { order.push(order.shift()); layout(); busy = false; }, 300);
      } else if (Math.abs(dx) < 6 && performance.now() - t < 450) next(1);
      else layout();
    };
    stage.addEventListener("pointerup", endDrag);
    stage.addEventListener("pointercancel", endDrag);
    stage.addEventListener("dblclick", () => openLightbox(photos, order[0]));
    addEventListener("resize", layout);
    layout();
  }

  /* ---------- little moments: collage ---------- */
  const MO = C.moments || [];
  if (!MO.length) { $("#moments") && $("#moments").remove(); }
  else {
    const wall = $("#moWall");
    const rot = [-2.2, 1.8, -1.2, 2.4, -2, 1.2, -1.6, 2];
    wall.innerHTML = MO.map((p, i) => `<button class="mo-item" style="--r:${rot[i % rot.length]}deg" data-i="${i}"><img src="${p.src}" alt="" loading="lazy"><span>${p.caption || ""}</span></button>`).join("");
    const mio = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target; el.style.transitionDelay = (+el.dataset.i % 3) * 0.12 + "s";
      el.classList.add("in"); mio.unobserve(el);
      setTimeout(() => (el.style.transitionDelay = ""), 1400);
    }), { threshold: 0.12 });
    $$(".mo-item", wall).forEach((el) => mio.observe(el));
    wall.addEventListener("click", (e) => { const b = e.target.closest(".mo-item"); if (b) { openLightbox(MO, +b.dataset.i); S.chime(); } });
  }

  /* ---------- chapter 4: cake ---------- */
  const cakeMsg = $("#cakeMsg");
  let micStream = null, micRaf = 0;
  function stopMic() {
    cancelAnimationFrame(micRaf);
    if (micStream) micStream.getTracks().forEach((t) => t.stop());
    micStream = null;
  }
  $("#micBtn").addEventListener("click", async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast("The mic isn't available here. Tap the candles or press 'Blow them all out' 🙂"); return; }
    try {
      S.init();
      micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false } });
      const src = S.ctx.createMediaStreamSource(micStream);
      const an = S.ctx.createAnalyser(); an.fftSize = 1024; src.connect(an);
      const buf = new Float32Array(an.fftSize);
      let loud = 0, last = 0;
      toast("Now blow into the mic! 🌬️", 4000);
      const loop = (now) => {
        an.getFloatTimeDomainData(buf);
        let sum = 0; for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        loud = rms > 0.09 ? loud + 1 : Math.max(0, loud - 1);
        if (loud > 4 && now - last > 170) { Scenes.cake.blowOne(); last = now; }
        if (Scenes.cake.lit() > 0) micRaf = requestAnimationFrame(loop); else stopMic();
      };
      micRaf = requestAnimationFrame(loop);
    } catch (e) {
      toast("No mic permission. No problem, just tap the candles 🕯️", 4000);
    }
  });
  $("#blowBtn").addEventListener("click", () => Scenes.cake.blowAll());
  Scenes.cake.onAllOut = () => {
    stopMic();
    $("#micBtn").classList.add("hidden"); $("#blowBtn").classList.add("hidden");
    $("#cakeLead").textContent = "Your wish will come true. 🤞";
    const ms = S.happyBirthday();
    burstConfetti(0.5, 0.6, 180);
    setTimeout(() => burstConfetti(0.2, 0.7, 80), 400);
    setTimeout(() => burstConfetti(0.8, 0.7, 80), 700);
    typeInto(cakeMsg, `Happy Birthday, ${WISH}! 🎉`);
    setTimeout(() => $("#cutBtn").classList.remove("hidden"), Math.min(ms, 4000));
  };
  $("#cutBtn").addEventListener("click", () => {
    $("#cutBtn").classList.add("hidden");
    Scenes.cake.cut();
    typeInto(cakeMsg, "Just a second...");
  });
  Scenes.cake.onCut = () => {
    typeInto(cakeMsg, "The first slice is always yours 🍰");
    burstConfetti(0.5, 0.55, 90);
    S.chime(1.2);
  };

  function typeInto(el, str, speed = 40) {
    clearInterval(el._t); el.textContent = "";
    const chars = [...str]; let i = 0;
    el._t = setInterval(() => { el.textContent += chars[i++] || ""; if (i >= chars.length) clearInterval(el._t); }, speed);
  }

  /* ---------- chapter 5: letter ---------- */
  const env = $("#envelope"), overlay = $("#letterOverlay"), body = $("#paperBody");
  let typed = false, typing = false, skip = false;
  function openLetter() {
    if (!env.classList.contains("open")) {
      env.classList.add("open"); S.chime(0.9);
      setTimeout(showLetter, 1500);
    } else showLetter();
  }
  function showLetter() {
    overlay.classList.add("show");
    if (!typed && !typing) typeLetter();
  }
  function closeLetter() { overlay.classList.remove("show"); }
  env.addEventListener("click", openLetter);
  env.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openLetter(); } });
  $("#letterClose").addEventListener("click", (e) => { e.stopPropagation(); closeLetter(); });
  overlay.addEventListener("click", (e) => { if (e.target === overlay) closeLetter(); });
  $("#paper").addEventListener("click", (e) => { if (typing && e.target.id !== "letterClose") skip = true; });

  async function typeLetter() {
    typing = true; skip = false;
    body.innerHTML = "";
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    for (const para of C.letter) {
      const p = document.createElement("p"); p.className = "typing"; body.appendChild(p);
      const chars = [...para];
      for (let i = 0; i < chars.length; i++) {
        if (skip) { p.textContent = para; break; }
        p.textContent += chars[i];
        if (i % 6 === 0) p.scrollIntoView({ block: "nearest" });
        await wait(chars[i] === "." || chars[i] === "," ? 140 : 26);
      }
      p.classList.remove("typing");
      if (!skip) await wait(350);
    }
    $("#paperSign").classList.add("show");
    $("#paperSkip").style.display = "none";
    typing = false; typed = true;
    S.chime(1.1);
    burstHearts();
  }

  /* ---------- chapter 6: gift + finale ---------- */
  $("#giftBtn").addEventListener("click", () => Scenes.gift.open());
  Scenes.gift.onOpen = () => {
    $("#giftBtn").classList.add("hidden");
    setTimeout(showFinale, 2600); // let the rising 3D heart be seen first
  };
  let finaleShown = false;
  function showFinale() {
    const f = $("#finale");
    f.classList.add("show");
    gsap.fromTo(".f-item", { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 1.2, stagger: 0.22, ease: "power3.out", delay: 0.4 });
    fireworks.run(14000);
    if (!finaleShown) {
      finaleShown = true;
      setTimeout(() => S.happyBirthday(), 900);
    }
    burstConfetti(0.5, 0.4, 200);
  }
  $("#finale").addEventListener("click", (e) => {
    if (e.target.closest("button")) return;
    fireworks.burst(e.clientX, e.clientY);
  });
  $("#moreFireworks").addEventListener("click", () => fireworks.run(8000, true));
  $("#replayBtn").addEventListener("click", () => { scrollTo(0, 0); location.reload(); });
  $("#finaleClose").addEventListener("click", () => $("#finale").classList.remove("show"));

  /* ---------- confetti ---------- */
  function burstConfetti(x, y, n) {
    if (typeof confetti !== "function") return;
    confetti({ particleCount: n, spread: 90, startVelocity: 42, origin: { x, y }, colors: ["#ff5c8a", "#ffc8d9", "#f6d28b", "#ffffff", "#ff8fb1"], ticks: 260, zIndex: 75, scalar: 1.05 });
  }
  function burstHearts() {
    if (typeof confetti !== "function" || !confetti.shapeFromText) return;
    const shapes = ["⭐", "✨", "🎉"].map((text) => confetti.shapeFromText({ text, scalar: 2 }));
    confetti({ shapes, scalar: 2, particleCount: 40, spread: 120, startVelocity: 35, origin: { x: 0.5, y: 0.6 }, zIndex: 90, ticks: 220 });
  }

  /* ---------- fireworks (2D overlay) ---------- */
  const fireworks = (() => {
    const cv = $("#fx"), g = cv.getContext("2d");
    const DPR = Math.min(devicePixelRatio || 1, 2);
    let W = 0, H = 0, parts = [], rockets = [], until = 0, raf = 0, nextLaunch = 0, lastBoom = 0;
    const COLORS = ["#ff5c8a", "#ffc8d9", "#f6d28b", "#ffffff", "#ff8fb1", "#c9a7ff", "#ffd59e"];
    function size() { W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR; g.setTransform(DPR, 0, 0, DPR, 0, 0); }
    size(); addEventListener("resize", size);
    function explode(x, y) {
      const heart = Math.random() < 0.35, col = COLORS[(Math.random() * COLORS.length) | 0], col2 = COLORS[(Math.random() * COLORS.length) | 0];
      const n = heart ? 90 : 110;
      for (let i = 0; i < n; i++) {
        let vx, vy;
        if (heart) {
          const t = (i / n) * Math.PI * 2;
          vx = 16 * Math.pow(Math.sin(t), 3) * 0.32;
          vy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 0.32;
        } else {
          const a = Math.random() * Math.PI * 2, s = Math.random() * 6 + 1.5;
          vx = Math.cos(a) * s; vy = Math.sin(a) * s;
        }
        parts.push({ x, y, vx, vy, life: 1, decay: 0.008 + Math.random() * 0.01, c: i % 3 ? col : col2, s: Math.random() * 1.6 + 1.2 });
      }
      const now = performance.now();
      if (now - lastBoom > 120) { S.boom(); lastBoom = now; }
    }
    function launch(tx, ty) {
      const x = tx !== undefined ? tx : W * (0.15 + Math.random() * 0.7);
      rockets.push({ x, y: H + 10, tx: x + (Math.random() - 0.5) * 60, ty: ty !== undefined ? ty : H * (0.12 + Math.random() * 0.35), sp: 0.035 + Math.random() * 0.015, t: 0, sx: x });
    }
    function loop(now) {
      raf = requestAnimationFrame(loop);
      g.globalCompositeOperation = "destination-out";
      g.fillStyle = "rgba(0,0,0,0.2)"; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = "lighter";
      if (now < until && now > nextLaunch) { launch(); nextLaunch = now + 300 + Math.random() * 500; }
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i]; r.t += r.sp;
        const e = 1 - Math.pow(1 - Math.min(1, r.t), 3);
        const x = r.sx + (r.tx - r.sx) * e, y = (H + 10) + (r.ty - H - 10) * e;
        g.fillStyle = "#ffe9c2"; g.beginPath(); g.arc(x, y, 2, 0, Math.PI * 2); g.fill();
        if (r.t >= 1) { explode(x, y); rockets.splice(i, 1); }
      }
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.vx *= 0.985; p.vy = p.vy * 0.985 + 0.05; p.x += p.vx; p.y += p.vy; p.life -= p.decay;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        g.globalAlpha = Math.max(0, p.life); g.fillStyle = p.c;
        g.beginPath(); g.arc(p.x, p.y, p.s, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
      if (now > until && !parts.length && !rockets.length) { cancelAnimationFrame(raf); raf = 0; g.clearRect(0, 0, W, H); }
    }
    function ensure() { if (!raf) raf = requestAnimationFrame(loop); }
    return {
      run(ms, quick) { until = Math.max(until, performance.now() + ms); if (quick) for (let i = 0; i < 4; i++) setTimeout(() => launch(), i * 160); ensure(); },
      burst(x, y) { launch(x, y); ensure(); }
    };
  })();
})();
