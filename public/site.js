/* تَساق: الحركة في الموقع. GSAP و ScrollTrigger للظهور مع التمرير، Lenis للتمرير الناعم بالماوس،
   ونسخ مبسطة من BlurText و SpotlightCard من React Bits (MIT + Commons Clause، DavidHDev) مكتوبة بدون React. */
(() => {
  "use strict";
  const H = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const G = window.gsap, ST = window.ScrollTrigger;
  if (!G || reduce) { H.classList.add("ready"); return; }
  G.registerPlugin(ST);

  /* ---------- Lenis: تمرير ناعم بعجلة الماوس فقط، اللمس يبقى أصلي ---------- */
  let lenis = null;
  if (window.Lenis && fine) {
    lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1, smoothWheel: true, syncTouch: false });
    lenis.on("scroll", ST.update);
    G.ticker.add(t => lenis.raf(t * 1000));
    G.ticker.lagSmoothing(0);
  }
  document.addEventListener("click", e => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const el = document.querySelector(a.getAttribute("href"));
    if (!el) return;
    e.preventDefault();
    if (lenis) lenis.scrollTo(el, { offset: -84, duration: 1.1 });
    else el.scrollIntoView({ behavior: "smooth", block: "start" });
    history.replaceState(null, "", a.getAttribute("href"));
  });

  /* ---------- BlurText: الكلمات تطلع من ضباب، كلمة كلمة (بالكلمة عشان الحروف العربية تبقى متصلة) ---------- */
  function splitWords(el) {
    if (el.dataset.split) return [...el.querySelectorAll(".w")];
    const text = el.textContent.trim();
    el.setAttribute("aria-label", text);
    el.textContent = "";
    const parts = text.split(/(\s+)/);
    const words = [];
    parts.forEach(p => {
      if (/^\s+$/.test(p)) { el.append(p); return; }
      const s = document.createElement("span"); s.className = "w"; s.setAttribute("aria-hidden", "true"); s.textContent = p;
      el.append(s); words.push(s);
    });
    el.dataset.split = "1";
    return words;
  }
  function blurIn(el, opts = {}) {
    const words = splitWords(el);
    return G.fromTo(words, { opacity: 0, y: opts.y ?? 18, filter: `blur(${opts.blur ?? 10}px)` },
      { opacity: 1, y: 0, filter: "blur(0px)", duration: opts.duration ?? 0.9, ease: "expo.out", stagger: opts.stagger ?? 0.08, delay: opts.delay ?? 0,
        clearProps: "filter,transform", scrollTrigger: opts.trigger ? { trigger: el, start: "top 85%", once: true } : undefined });
  }

  /* ---------- البداية ---------- */
  const hero = document.querySelector(".hero");
  if (hero) {
    const h1 = hero.querySelector("h1");
    const tl = G.timeline({ defaults: { ease: "expo.out" } });
    if (h1) tl.add(blurIn(h1, { delay: 0.1 }), 0);
    tl.fromTo(hero.querySelectorAll(".lede, .acts"), { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.8, stagger: 0.08, clearProps: "transform" }, 0.35);
    const pic = hero.querySelector(".pic");
    if (pic) {
      const items = pic.classList.contains("phones") ? pic.querySelectorAll(".phone") : [pic];
      tl.fromTo(items, { opacity: 0, y: 40, scale: 0.96 }, { opacity: 1, y: 0, scale: 1, duration: 1.2, stagger: 0.12, clearProps: "transform" }, 0.2);
    }
  }
  H.classList.add("ready");

  /* ---------- الأقسام: العنوان يطلع من ضباب، والباقي يصعد بالتتابع ---------- */
  document.querySelectorAll(".sec h2, .close h2").forEach(h => blurIn(h, { trigger: true, blur: 8, stagger: 0.06 }));
  document.querySelectorAll(".sec .sub, .close .sub, .close .acts, .sec .more").forEach(el =>
    G.from(el, { opacity: 0, y: 18, duration: 0.8, ease: "power3.out", scrollTrigger: { trigger: el, start: "top 88%", once: true } }));
  document.querySelectorAll(".feat, .steps, .plans").forEach(list =>
    G.from(list.children, { opacity: 0, y: 20, duration: 0.7, ease: "power3.out", stagger: 0.07, scrollTrigger: { trigger: list, start: "top 85%", once: true } }));

  /* الصور العريضة: تنكشف من تحت وتصغر شوي لمكانها */
  document.querySelectorAll(".sec .shot").forEach(s => {
    const img = s.querySelector("img");
    G.fromTo(s, { clipPath: "inset(18% 0% 0% 0% round 14px)", opacity: 0.3 }, { clipPath: "inset(0% 0% 0% 0% round 14px)", opacity: 1, duration: 1.2, ease: "expo.out", scrollTrigger: { trigger: s, start: "top 85%", once: true } });
    if (img) G.fromTo(img, { scale: 1.06 }, { scale: 1, duration: 1.4, ease: "expo.out", scrollTrigger: { trigger: s, start: "top 85%", once: true } });
  });
  /* الجوالات: تطلع بالتتابع، والثاني يتحرك أبطأ شوي مع التمرير (عمق خفيف) */
  document.querySelectorAll(".sec .phones").forEach(box => {
    const ph = box.querySelectorAll(".phone");
    G.from(ph, { opacity: 0, y: 60, duration: 1.1, ease: "expo.out", stagger: 0.12, scrollTrigger: { trigger: box, start: "top 85%", once: true } });
    if (ph[1]) G.to(ph[1], { yPercent: -8, ease: "none", scrollTrigger: { trigger: box, start: "top bottom", end: "bottom top", scrub: true } });
  });

  /* ---------- SpotlightCard: ضوء ذهبي يتبع الماوس على الشاشات (للماوس فقط) ---------- */
  if (fine) {
    document.querySelectorAll(".shot, .phone").forEach(card => {
      card.classList.add("spot");
      const light = document.createElement("span"); light.className = "spot-light"; light.setAttribute("aria-hidden", "true");
      const edge = document.createElement("span"); edge.className = "spot-edge"; edge.setAttribute("aria-hidden", "true");
      card.append(light, edge);
      const st = { x: 0, y: 0, p: 0 }, tgt = { x: 0, y: 0, p: 0 };
      let raf = 0, last = 0;
      const tick = now => {
        raf = 0;
        const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
        const f = 1 - Math.exp(-dt / 0.08), fp = 1 - Math.exp(-dt / (tgt.p > st.p ? 0.1 : 0.32));
        st.x += (tgt.x - st.x) * f; st.y += (tgt.y - st.y) * f; st.p += (tgt.p - st.p) * fp;
        card.style.setProperty("--sx", st.x.toFixed(1) + "px");
        card.style.setProperty("--sy", st.y.toFixed(1) + "px");
        light.style.opacity = (st.p * 0.16).toFixed(3); edge.style.opacity = (st.p * 0.7).toFixed(3);
        if (Math.abs(tgt.x - st.x) > 0.2 || Math.abs(tgt.y - st.y) > 0.2 || Math.abs(tgt.p - st.p) > 0.003) raf = requestAnimationFrame(tick);
      };
      const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
      card.addEventListener("pointerenter", e => { const r = card.getBoundingClientRect(); st.x = tgt.x = e.clientX - r.left; st.y = tgt.y = e.clientY - r.top; tgt.p = 1; wake(); });
      card.addEventListener("pointermove", e => { const r = card.getBoundingClientRect(); tgt.x = e.clientX - r.left; tgt.y = e.clientY - r.top; wake(); });
      card.addEventListener("pointerleave", () => { tgt.p = 0; wake(); });
    });
  }
})();
