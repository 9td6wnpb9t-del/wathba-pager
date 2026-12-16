/* تَساق: حركة الصفحة الرئيسية. خفيفة وبدون مكتبات:
   - الأقسام تظهر مرة واحدة مع التمرير (IntersectionObserver)
   - الشريط العلوي يصير زجاجيًا بحد خفيف أول ما يبدأ التمرير
   - الجوال في الواجهة يرتفع شوي مع التمرير، يتبع الصفحة 1:1 بدون تأخير
   كل الحركة على transform و opacity فقط، وتتوقف كلها مع prefers-reduced-motion. */
(() => {
  "use strict";
  const H = document.documentElement;
  const nav = document.querySelector(".nav");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* الشريط العلوي: الحد يظهر فقط لما يكون فيه محتوى تحته */
  let navOn = null;
  const syncNav = () => {
    const on = scrollY > 8;
    if (on !== navOn) { navOn = on; nav && nav.classList.toggle("scrolled", on); }
  };
  syncNav();
  addEventListener("scroll", syncNav, { passive: true });

  if (reduce || !("IntersectionObserver" in window)) {
    H.classList.remove("m");
    H.classList.add("ready");
    return;
  }

  /* الظهور مع التمرير: مرة واحدة لكل عنصر */
  const io = new IntersectionObserver(entries => {
    for (const e of entries) {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    }
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
  document.querySelectorAll(".rv").forEach(el => io.observe(el));

  /* البداية تظهر مباشرة بعد أول رسم */
  requestAnimationFrame(() => {
    document.querySelectorAll(".hero .rv").forEach(el => el.classList.add("in"));
    H.classList.add("ready");
  });

  /* الجوال في الواجهة: يرتفع مع التمرير بنسبة ثابتة، ويقف عند حد */
  const phone = document.querySelector(".stage .phone");
  if (phone) {
    let raf = 0;
    const lift = () => {
      raf = 0;
      const y = Math.min(scrollY, 600) * -0.08;
      phone.style.setProperty("--lift", y.toFixed(1) + "px");
    };
    addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(lift); }, { passive: true });
    lift();
  }
})();
