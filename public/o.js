/* صفحة العميل: تتابع حالة الطلب، ترن وتهتز لما يجهز، وتطلب التقييم بعد الاستلام */
(async function () {
  "use strict";
  const { $, esc } = WP;
  const token = (location.pathname.match(/\/o\/([A-Za-z0-9_-]{16,40})/) || [])[1] || new URLSearchParams(location.search).get("t");
  const api = await WP.init();
  const armKey = "wp_armed_" + token;
  let last = null, armed = localStorage.getItem(armKey) === "1", muted = false, saidComing = false, lastCalls = 0, timer = null, titleTimer = null, stars = 0;

  const show = id => { ["loading", "missing", "wait", "ready", "rate", "done", "cancel"].forEach(v => $("#v-" + v).classList.toggle("hide", v !== id)); };

  function setArmedUi() {
    $("#btn-arm").classList.toggle("hide", armed);
    $("#armed").classList.toggle("hide", !armed);
    $("#arm-hint").textContent = armed ? "لا تقفل الصفحة" : "خلّ الصفحة مفتوحة لين يجهز طلبك";
    const canPush = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && WP.cfg.vapidPublic && Notification.permission !== "denied";
    $("#btn-push").classList.toggle("hide", !(armed && canPush && Notification.permission !== "granted"));
  }

  $("#btn-arm").onclick = async () => {
    WP.sound.unlock(); WP.sound.beep("soft"); WP.keepAwake();
    armed = true; localStorage.setItem(armKey, "1"); setArmedUi();
    // على الأجهزة اللي تدعم الإشعارات بدون تثبيت (أندرويد والكمبيوتر) نطلبها مباشرة
    const iosBrowser = /iPhone|iPad|iPod/.test(navigator.userAgent) && !window.navigator.standalone;
    if (!iosBrowser) subscribePush();
  };
  $("#btn-push").onclick = subscribePush;

  async function subscribePush() {
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !WP.cfg.vapidPublic) return;
      const perm = await Notification.requestPermission(); if (perm !== "granted") { setArmedUi(); return; }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const key = Uint8Array.from(atob(WP.cfg.vapidPublic.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((WP.cfg.vapidPublic.length + 3) % 4)), c => c.charCodeAt(0));
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      await api.savePush(token, sub.toJSON());
    } catch (e) { /* الإشعارات اختيارية: الصفحة نفسها تكفي */ }
    setArmedUi();
  }

  function flashTitle(on) {
    clearInterval(titleTimer);
    if (!on) { document.title = "طلبك"; return; }
    let t = false; titleTimer = setInterval(() => { document.title = (t = !t) ? "طلبك جاهز!" : "تفضّل استلمه"; }, 1000);
  }

  function render(o) {
    if (!o) { show("missing"); return; }
    $("#venue").textContent = o.org || "";
    const lbl = o.number || o.name || "";
    $("#w-num").textContent = lbl; $("#r-num").textContent = lbl;
    $("#w-num").setAttribute("aria-label", "رقم الطلب " + lbl); $("#r-num").setAttribute("aria-label", "رقم الطلب " + lbl);
    $("#w-num").style.fontSize = lbl.length > 4 ? "clamp(48px,14vw,72px)" : "";
    $("#r-num").style.fontSize = lbl.length > 4 ? "clamp(48px,14vw,72px)" : "";
    document.documentElement.style.setProperty("--accent", o.color || "#FF6420");
    const isReady = o.status === "ready";
    document.body.classList.toggle("is-ready", isReady);
    document.querySelector('meta[name=theme-color]').content = isReady ? (o.color || "#FF6420") : "#EEEAE4";

    if (o.status === "waiting") {
      show("wait"); setArmedUi(); WP.sound.stop(); flashTitle(false);
      $("#w-since").textContent = "طلبت قبل " + WP.ago(o.created_at);
    } else if (isReady) {
      show("ready");
      const recalled = o.calls > lastCalls && lastCalls > 0;
      if (!last || last.status !== "ready" || recalled) {
        saidComing = o.alert === "coming" && !recalled;
        muted = false;
        if (!saidComing) { WP.sound.ring(3500); flashTitle(true); }
        api.ack(token, "delivered").catch(() => {});
      }
      if (document.visibilityState === "visible") api.ack(token, "seen").catch(() => {});
      $("#btn-coming").disabled = saidComing;
      $("#btn-coming").textContent = saidComing ? "تمام، ننتظرك" : "جاي!";
      $("#coming-hint").textContent = saidComing ? "الكاشير عرف إنك جاي" : "نبلّغ الكاشير إنك في الطريق";
      $("#btn-mute").classList.toggle("hide", saidComing || muted);
    } else if (o.status === "picked") {
      WP.sound.stop(); flashTitle(false);
      show(o.rated && !stars ? "done" : "rate");
    } else if (o.status === "cancelled") { WP.sound.stop(); flashTitle(false); show("cancel"); }
    lastCalls = o.calls; last = o;
  }

  $("#btn-coming").onclick = async () => {
    saidComing = true; WP.sound.stop(); flashTitle(false);
    $("#btn-coming").disabled = true; $("#btn-coming").textContent = "تمام، ننتظرك";
    $("#coming-hint").textContent = "الكاشير عرف إنك جاي"; $("#btn-mute").classList.add("hide");
    try { await api.ack(token, "coming"); } catch (e) {}
  };
  $("#btn-mute").onclick = () => { muted = true; WP.sound.stop(); flashTitle(false); $("#btn-mute").classList.add("hide"); };

  // التقييم
  const starSvg = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17.1 6.1 20.3l1.3-6.5L2.5 9.3l6.6-.8z"/></svg>';
  $("#stars").innerHTML = [1, 2, 3, 4, 5].map(n => '<button type="button" role="radio" aria-checked="false" aria-label="' + n + ' من 5" data-n="' + n + '">' + starSvg + "</button>").join("");
  $("#stars").onclick = e => {
    const b = e.target.closest("button"); if (!b) return;
    stars = +b.dataset.n;
    WP.$$("#stars button").forEach(x => x.setAttribute("aria-checked", String(+x.dataset.n <= stars)));
    const high = last && stars >= (last.rate_min || 4) && last.google_url;
    $("#rate-msg").classList.toggle("hide", !high);
    $("#btn-google").classList.toggle("hide", !high);
    if (high) $("#btn-google").href = last.google_url;
    $("#rate-note-wrap").classList.toggle("hide", !!high);
    $("#btn-send").classList.toggle("hide", !!high);
    $("#rate-tip").classList.add("hide");
  };
  $("#btn-google").onclick = () => { api.rate(token, stars, null).catch(() => {}); setTimeout(() => show("done"), 400); };
  $("#btn-send").onclick = async () => {
    $("#btn-send").disabled = true;
    try { await api.rate(token, stars, $("#rate-note").value); } catch (e) {}
    show("done");
  };

  // المتابعة: كل 2.5 ثانية والصفحة ظاهرة، و6 ثواني وهي بالخلفية
  async function tick() {
    clearTimeout(timer);
    try { render(await api.getOrder(token)); } catch (e) { /* انقطاع مؤقت: نكمل */ }
    if (!last || last.status === "waiting" || last.status === "ready") timer = setTimeout(tick, document.visibilityState === "visible" ? 2500 : 6000);
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { tick(); if (armed) WP.keepAwake(); } });
  if (!token) { show("missing"); return; }
  if (armed) WP.keepAwake();
  api.openOrder(token).catch(() => {});
  tick();
})();
