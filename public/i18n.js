/* لغة صفحات العميل: عربي أو إنجليزي. تبدأ بلغة الجوال، والعميل يقدر يبدّل وتنحفظ */
(function () {
  "use strict";
  const D = {
    ar: {
      title_order: "طلبك، تَساق بيجر", loading: "لحظة…",
      missing_h: "ما لقينا الطلب", missing_p: "الرابط قديم أو غير صحيح. اسأل الكاشير.",
      your_number: "رقم طلبك", preparing: "يتحضّر", step_got: "استلمنا طلبك", step_ready: "جاهز", steps_aria: "مراحل طلبك",
      arm_b: "اضغط هنا عشان يرن جوالك", arm_s: "بنسمّعك الصوت مرة للتجربة", arm_hint: "ارفع صوت جوالك، وما تحتاج تطبيق",
      game_btn: "العب الثعبان وأنت تنتظر", armed_b: "جوالك بيرن أول ما يجهز", armed_s: "خلّ الصفحة مفتوحة، حتى لو الجوال على الصامت",
      push: "نبّهني حتى لو قفلت الجوال", from: "من {venue}",
      l_menu: "المنيو", l_maps: "الموقع على الخريطة", l_website: "موقعنا", l_instagram: "انستقرام", l_tiktok: "تيك توك", l_snapchat: "سناب",
      ready_h: "طلبك جاهز!", pick: "تفضّل الكاونتر", coming: "جاي!", coming_hint: "يوقف الصوت ويبلّغ الكاشير",
      coming_done: "تمام، ننتظرك", coming_done_hint: "الكاشير عرف إنك جاي", title_ready2: "تفضّل استلمه", num_aria: "رقم الطلب {n}",
      game_aria: "لعبة الثعبان", game_bar: "يتحضّر، وبنقطع اللعبة أول ما يجهز", game_close: "اقفل اللعبة", game_name: "الثعبان",
      pts: "النقاط", best: "أفضل", start: "ابدأ", again: "مرة ثانية", up: "فوق", right: "يمين", down: "تحت", left: "يسار",
      swipe: "اسحب بإصبعك على اللوحة أو استخدم الأسهم",
      rate_h: "بالعافية!", rate_q: "وش رأيك بطلبك اليوم؟", stars_aria: "تقييمك من 5", star_n: "{n} من 5",
      rate_msg: "يسعدنا! ساعدنا بتقييم في قوقل", rate_note: "وش اللي نقدر نحسّنه؟", google: "قيّمنا في قوقل ماب", send: "أرسل للمحل", rate_tip: "اضغط على النجوم",
      done_h: "شكراً لك", done_p: "نشوفك قريب", cancel_h: "انلغى الطلب", cancel_p: "لو فيه خطأ، كلّم الكاشير.",
      net: "انقطع الاتصال… نحاول نرجع", lang_aria: "اللغة",
      b_title: "تابع طلبك، تَساق بيجر", b_h: "وش رقم طلبك؟", b_sub: "تلقاه على الإيصال", b_label: "رقم الطلب", b_go: "تابع طلبي",
      b_note: "بدون تطبيق. جوالك يرن أول ما يجهز.", b_badcode: "الكود غير صحيح. اسأل الكاشير.", b_empty: "اكتب رقم الطلب",
      b_notfound: "ما لقينا طلب بهذا الرقم. تأكد من الرقم أو انتظر ثواني وجرّب.", err: "صار خطأ. جرّب مرة ثانية."
    },
    en: {
      title_order: "Your order, TASAQ Pager", loading: "One moment…",
      missing_h: "We couldn't find your order", missing_p: "This link is old or wrong. Please ask the cashier.",
      your_number: "Your order number", preparing: "Being prepared", step_got: "Order received", step_ready: "Ready", steps_aria: "Your order steps",
      arm_b: "Tap here so your phone rings", arm_s: "We'll play the sound once as a test", arm_hint: "Turn your volume up. No app needed.",
      game_btn: "Play Snake while you wait", armed_b: "Your phone will ring when it's ready", armed_s: "Keep this page open, even on silent",
      push: "Notify me even if I lock my phone", from: "From {venue}",
      l_menu: "Menu", l_maps: "Find us on the map", l_website: "Our website", l_instagram: "Instagram", l_tiktok: "TikTok", l_snapchat: "Snapchat",
      ready_h: "Your order is ready!", pick: "Please come to the counter", coming: "On my way!", coming_hint: "Stops the sound and tells the cashier",
      coming_done: "Great, see you soon", coming_done_hint: "The cashier knows you're coming", title_ready2: "Come pick it up", num_aria: "Order number {n}",
      game_aria: "Snake game", game_bar: "Being prepared. The game stops when it's ready.", game_close: "Close the game", game_name: "Snake",
      pts: "Points", best: "Best", start: "Start", again: "Play again", up: "Up", right: "Right", down: "Down", left: "Left",
      swipe: "Swipe on the board or use the arrows",
      rate_h: "Enjoy!", rate_q: "How was your order today?", stars_aria: "Your rating out of 5", star_n: "{n} of 5",
      rate_msg: "Glad you liked it! Help us with a Google review", rate_note: "What could we do better?", google: "Review us on Google Maps", send: "Send to the shop", rate_tip: "Tap the stars",
      done_h: "Thank you", done_p: "See you soon", cancel_h: "This order was cancelled", cancel_p: "If this is a mistake, please talk to the cashier.",
      net: "Connection lost… reconnecting", lang_aria: "Language",
      b_title: "Track your order, TASAQ Pager", b_h: "What's your order number?", b_sub: "It's on your receipt", b_label: "Order number", b_go: "Track my order",
      b_note: "No app needed. Your phone rings when it's ready.", b_badcode: "This code is wrong. Please ask the cashier.", b_empty: "Enter your order number",
      b_notfound: "No order with this number. Check it, or wait a few seconds and try again.", err: "Something went wrong. Please try again."
    }
  };
  let saved = null;
  try { saved = localStorage.getItem("wp_lang"); } catch (e) {}
  let lang = saved === "ar" || saved === "en" ? saved : (/^ar\b/i.test(navigator.language || "ar") ? "ar" : "en");
  const subs = new Set();
  const I = window.I18N = {
    get lang() { return lang; },
    t(k, vars) { let s = (D[lang] && D[lang][k]) || D.ar[k] || k; if (vars) for (const v in vars) s = s.split("{" + v + "}").join(vars[v]); return s; },
    apply(root) {
      const r = root || document;
      document.documentElement.lang = lang; document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
      r.querySelectorAll("[data-t]").forEach(el => { el.textContent = I.t(el.dataset.t); });
      r.querySelectorAll("[data-t-aria]").forEach(el => { el.setAttribute("aria-label", I.t(el.dataset.tAria)); });
      r.querySelectorAll("[data-lang]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
    },
    set(l) { if (l !== "ar" && l !== "en") return; lang = l; saved = l; try { localStorage.setItem("wp_lang", l); } catch (e) {} I.apply(); subs.forEach(f => f()); },
    // لغة المحل الافتراضية: تنطبق بس إذا العميل ما اختار لغة بنفسه
    useDefault(l) { if (saved === "ar" || saved === "en" || (l !== "ar" && l !== "en") || l === lang) return; lang = l; I.apply(); subs.forEach(f => f()); },
    onChange(f) { subs.add(f); },
    // زر ع / EN
    bindToggle(el) { el.addEventListener("click", e => { const b = e.target.closest("[data-lang]"); if (b) I.set(b.dataset.lang); }); }
  };
})();
