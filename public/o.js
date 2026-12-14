/* صفحة العميل: تتابع حالة الطلب، ترن وتهتز لما يجهز، وتطلب التقييم بعد الاستلام */
(async function () {
  "use strict";
  const { $, esc } = WP;
  const token = (location.pathname.match(/\/o\/([A-Za-z0-9_-]{16,40})/) || [])[1] || new URLSearchParams(location.search).get("t");
  const api = await WP.init();
  const armKey = "wp_armed_" + token;
  let last = null, armed = localStorage.getItem(armKey) === "1", saidComing = false, lastCalls = 0, timer = null, titleTimer = null, stars = 0;

  const show = id => { ["loading", "missing", "wait", "ready", "rate", "done", "cancel"].forEach(v => $("#v-" + v).classList.toggle("hide", v !== id)); };

  function setArmedUi() {
    $("#btn-arm").classList.toggle("hide", armed);
    $("#arm-hint").classList.toggle("hide", armed);
    $("#armed-box").classList.toggle("hide", !armed);
    $("#w-state").classList.toggle("hide", !armed);
    const canPush = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && WP.cfg.vapidPublic && Notification.permission !== "denied";
    $("#btn-push").classList.toggle("hide", !(armed && canPush && Notification.permission !== "granted"));
  }

  $("#btn-arm").onclick = async () => {
    WP.sound.unlock(); WP.sound.test(); WP.keepAwake();
    armed = true; localStorage.setItem(armKey, "1"); setArmedUi();
    // على الأجهزة اللي تدعم الإشعارات بدون تثبيت (أندرويد والكمبيوتر) نطلبها مباشرة
    const iosBrowser = /iPhone|iPad|iPod/.test(navigator.userAgent) && !window.navigator.standalone;
    if (!iosBrowser) subscribePush();
  };
  $("#btn-game").onclick = () => { WP.sound.unlock(); window.Snake && Snake.open(last ? (last.number || last.name || "") : "", () => {}); };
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
    // الأرقام كبيرة دائماً، والأسماء أصغر حسب طولها
    const isNum = /^\d{1,6}$/.test(lbl);
    const fs = isNum ? (lbl.length > 4 ? "clamp(80px,26vw,120px)" : "") : (lbl.length > 12 ? "clamp(30px,9vw,40px)" : "clamp(40px,12vw,60px)");
    $("#w-num").style.fontSize = fs; $("#r-num").style.fontSize = fs;
    $("#w-num").classList.toggle("txt", !isNum); $("#r-num").classList.toggle("txt", !isNum);
    document.documentElement.style.setProperty("--accent", o.color || "#FF6420");
    const isReady = o.status === "ready";
    document.body.classList.toggle("is-ready", isReady);
    document.querySelector('meta[name=theme-color]').content = isReady ? (o.color || "#FF6420") : "#EEEAE4";

    if (o.status === "waiting") {
      show("wait"); setArmedUi(); WP.sound.stop(); flashTitle(false); document.body.classList.remove("flash");
    } else if (isReady) {
      if (window.Snake && Snake.isOpen) Snake.close(); // نقطع اللعبة أول ما يجهز
      show("ready");
      const recalled = o.calls > lastCalls && lastCalls > 0;
      if (!last || last.status !== "ready" || recalled) {
        saidComing = o.alert === "coming" && !recalled;
        if (!saidComing) { WP.sound.ring(); flashTitle(true); document.body.classList.add("flash"); }
        api.ack(token, "delivered").catch(() => {});
      }
      if (document.visibilityState === "visible") api.ack(token, "seen").catch(() => {});
      setComingUi();
    } else if (o.status === "picked") {
      WP.sound.stop(); flashTitle(false); document.body.classList.remove("flash");
      show(o.rated && !stars ? "done" : "rate");
    } else if (o.status === "cancelled") { WP.sound.stop(); flashTitle(false); document.body.classList.remove("flash"); if (window.Snake && Snake.isOpen) Snake.close(); show("cancel"); }
    lastCalls = o.calls; last = o;
  }

  function setComingUi() {
    $("#btn-coming").disabled = saidComing;
    $("#btn-coming").firstChild.nodeValue = saidComing ? "تمام، ننتظرك" : "جاي!";
    $("#coming-hint").textContent = saidComing ? "الكاشير عرف إنك جاي" : "يوقف الصوت ويبلّغ الكاشير";
  }
  $("#btn-coming").onclick = async () => {
    saidComing = true; WP.sound.stop(); try { navigator.vibrate && navigator.vibrate(30); } catch (e) {} flashTitle(false); document.body.classList.remove("flash"); setComingUi();
    try { await api.ack(token, "coming"); } catch (e) {}
  };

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

  // شريط صغير لو انقطع النت، عشان العميل يعرف إن الصفحة ما تتحدّث
  let fails = 0;
  function netBar(on) {
    let b = document.getElementById("net-bar");
    if (on && !b) { b = document.createElement("div"); b.id = "net-bar"; b.className = "net-bar"; b.setAttribute("role", "status"); b.textContent = "انقطع الاتصال… نحاول نرجع"; document.body.appendChild(b); }
    if (!on && b) b.remove();
  }
  window.addEventListener("online", () => tick());

  // المتابعة: كل 2.5 ثانية والصفحة ظاهرة، و6 ثواني وهي بالخلفية
  async function tick() {
    clearTimeout(timer);
    try { render(await api.getOrder(token)); fails = 0; netBar(false); }
    catch (e) { fails++; if (fails >= 2) netBar(true); }
    if (!last || last.status === "waiting" || last.status === "ready") timer = setTimeout(tick, document.visibilityState === "visible" ? 2500 : 6000);
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { tick(); if (armed) WP.keepAwake(); } });
  if (!token) { show("missing"); return; }
  if (armed) WP.keepAwake();
  api.openOrder(token).catch(() => {});
  tick();
})();
