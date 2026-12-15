/* لوحة التحكم: الدخول، الطلبات، المطبخ، التحليلات، الفروع، الإعدادات */
(async function () {
  "use strict";
  const { $, $$, esc } = WP;
  const api = await WP.init();
  const S = { me: null, branch: null, orders: [], unsub: null, conn: "pending", soundOn: localStorage.getItem("wp_sound") === "1", prevAlerts: {}, knownIds: null, lastKAlert: 0, pollT: null, view: null, nameMode: false };
  const ICON = {
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>',
    vol: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>',
    full: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
  };
  const ALERT = { sent: "انرسل", delivered: "وصل", seen: "شافه", coming: "جاي!" };

  // ================= الدخول =================
  let signUpMode = false;
  const setTab = up => { signUpMode = up; $("#tab-in").setAttribute("aria-selected", String(!up)); $("#tab-up").setAttribute("aria-selected", String(up)); $("#a-go").textContent = up ? "أنشئ الحساب" : "دخول"; $("#a-pass").autocomplete = up ? "new-password" : "current-password"; $("#a-err").textContent = ""; };
  $("#tab-in").onclick = () => setTab(false); $("#tab-up").onclick = () => setTab(true);
  $("#auth-form").onsubmit = async e => {
    e.preventDefault();
    const email = $("#a-email").value.trim(), pass = $("#a-pass").value;
    if (!/^\S+@\S+\.\S+$/.test(email)) { $("#a-err").textContent = "اكتب بريد صحيح"; return; }
    if (pass.length < 8) { $("#a-err").textContent = "كلمة السر 8 أحرف على الأقل"; return; }
    $("#a-go").disabled = true; $("#a-err").textContent = "";
    try { signUpMode ? await api.signUp(email, pass) : await api.signIn(email, pass); await boot(); }
    catch (er) { $("#a-err").textContent = String(er.message) === "confirm_email" ? "افتح بريدك وأكّد الحساب، بعدها سجّل دخول" : WP.errText(er); }
    $("#a-go").disabled = false;
  };
  if (WP.mode === "demo" && $("#ob-code")) { $("#ob-code").closest("label").remove(); }   /* التجربة ما تحتاج كود */
  $("#ob-form").onsubmit = async e => {
    e.preventDefault();
    const name = $("#ob-name").value.trim(); if (!name) { $("#ob-err").textContent = "اكتب اسم المحل"; return; }
    const code = $("#ob-code") ? $("#ob-code").value.trim() : "";
    if (WP.mode !== "demo" && $("#ob-code") && code.replace(/[^A-Za-z0-9]/g, "").length < 16) { $("#ob-err").textContent = "اكتب كود التفعيل كامل، تلقاه في رسالة تَساق"; return; }
    try { await api.createOrg(name, $("#ob-branch").value.trim(), code); await boot(); } catch (er) { $("#ob-err").textContent = WP.errText(er); }
  };
  const showJoin = on => { $("#ob-form").classList.toggle("hide", on); $("#join-form").classList.toggle("hide", !on); (on ? $("#jn-code") : $("#ob-name")).focus(); };
  $("#ob-join-t").onclick = () => showJoin(true); $("#jn-back").onclick = () => showJoin(false);
  $("#join-form").onsubmit = async e => {
    e.preventDefault();
    const c = $("#jn-code").value.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    if (c.length < 6) { $("#jn-err").textContent = "اكتب كود الدعوة كامل"; return; }
    try { await api.joinInvite(c); await boot(); } catch (er) { $("#jn-err").textContent = WP.errText(er); }
  };
  $("#logout").onclick = async () => { await api.signOut(); location.hash = ""; location.reload(); };

  const screen = id => ["auth", "onboard", "shell"].forEach(s => $("#" + s).classList.toggle("hide", s !== id));

  async function boot() {
    const ses = await api.session();
    if (!ses) { screen("auth"); return; }
    const me = await api.myOrg();
    if (!me) { screen("onboard"); $("#ob-name").focus(); return; }
    S.me = me;
    const saved = localStorage.getItem("wp_branch");
    S.branch = me.branches.find(b => b.id === saved) || me.branches[0];
    $("#org-name").textContent = me.org.name; $("#org-initial").textContent = me.org.name.trim().charAt(0);
    $("#branch-name").textContent = S.branch.name;
    screen("shell");
    api.touch().catch(() => {}); clearInterval(S.touchT); S.touchT = setInterval(() => api.touch().catch(() => {}), 5 * 60e3);
    connect();
    route();
  }

  // ================= البيانات اللحظية =================
  let reloadT = null;
  function connect() {
    if (S.unsub) S.unsub();
    S.unsub = api.subscribe(S.branch.id, st => {
      if (st === "change") { clearTimeout(reloadT); reloadT = setTimeout(load, 150); }
      else { S.conn = st; paintConn(); if (st === "online") load(); }
    });
    clearInterval(S.pollT); S.pollT = setInterval(load, S.conn === "online" ? 15000 : 5000);
    load();
  }
  async function load() {
    try {
      const list = await api.orders(S.branch.id);
      // صوت لما العميل يقول «جاي» أو يوصل طلب جديد من فودكس
      if (S.soundOn && S.orders.length) {
        list.forEach(o => {
          const p = S.prevAlerts[o.id];
          if (o.alert === "coming" && p !== "coming") { WP.sound.beep("chime"); }
          if (p === undefined && o.source === "foodics") WP.sound.beep("soft");
        });
      }
      S.prevAlerts = {}; list.forEach(o => { S.prevAlerts[o.id] = o.alert; });
      // شاشة المطبخ: طلب جديد يرن على طول
      const fresh = S.knownIds ? list.filter(o => o.status === "waiting" && !S.knownIds.has(o.id)) : [];
      S.knownIds = new Set(list.map(o => o.id));
      if (fresh.length) kitchenAlert(true);
      S.orders = list;
      if (S.conn !== "online" && WP.mode === "live") { S.conn = "online"; paintConn(); }
      paint();
    } catch (e) { S.conn = "offline"; paintConn(); }
  }
  setInterval(() => paint(true), 30000); // تحديث مدة الانتظار
  // صوت المطبخ يتكرر كل ٤٥ ثانية ما دام فيه طلبات ما تسلّمت (قيد التحضير أو جاهزة)
  const K_REPEAT = 45000;
  function kitchenAlert(now) {
    if (S.view !== "kitchen" || !S.soundOn) return;
    if (!now && Date.now() - S.lastKAlert < K_REPEAT - 1000) return;
    if (!S.orders.some(o => o.status === "waiting" || o.status === "ready") && !now) return;
    S.lastKAlert = Date.now(); WP.sound.unlock(); WP.sound.beep("kitchen");
  }
  setInterval(() => kitchenAlert(false), 5000);
  function paintConn() { $$(".conn-txt").forEach(t => t.classList.toggle("off", S.conn === "offline")); $$(".conn-txt").forEach(t => t.textContent = S.conn === "offline" ? "انقطع الاتصال… نحاول نرجع" : "متصل"); }

  const isLate = o => o.status === "waiting" ? WP.mins(o.created_at) >= 7 : (o.status === "ready" && o.alert !== "coming" && WP.mins(o.ready_at) >= 5);
  const numCls = o => { const l = WP.label(o); return (/^\d{1,6}$/.test(l) ? "num n" : "num n txt"); };

  // ================= التوجيه =================
  window.addEventListener("hashchange", route);
  function route() {
    if (!S.me) return;
    const r = (location.hash.match(/^#\/(\w+)/) || [])[1] || "orders";
    S.view = r;
    $$(".side a").forEach(a => { if (a.dataset.r === r) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    ({ orders: vOrders, kitchen: vKitchen, analytics: vAnalytics, branches: vBranches, team: vTeam, settings: vSettings }[r] || vOrders)();
  }
  function paint(soft) { if (S.view === "orders") paintOrders(); else if (S.view === "kitchen") paintKitchen(); }

  // ================= الطلبات =================
  function vOrders() {
    $("#main").innerHTML = `
      <div class="head">
        <div><h1>الطلبات</h1><span class="sub"><span class="conn-txt">متصل</span>${S.me.branches.length > 1 ? branchSelect() : ""}</span></div>
        <div class="tools">
          <button id="snd" class="btn" type="button" aria-pressed="${S.soundOn}">${ICON.vol}نبّهني بصوت</button>
          <a class="btn ghost" href="#/kitchen">شاشة المطبخ</a>
        </div>
      </div>
      <div class="kpis" id="kpis"></div>
      <form id="add" class="addbar" autocomplete="off" novalidate>
        <label class="sr" for="add-in">رقم الطلب</label>
        <input id="add-in" inputmode="numeric" maxlength="12" placeholder="اكتب رقم الطلب" aria-describedby="add-err">
        <button id="add-auto" class="btn" type="button">رقم تلقائي</button>
        <button id="add-name" class="btn" type="button" aria-pressed="false">طلب باسم</button>
        <button class="btn primary lg" type="submit">+ أضف</button>
      </form>
      <p id="add-err" class="err" role="alert" style="margin:-8px 8px 0"></p>
      <div class="cols">
        <section class="col prep" aria-label="قيد التحضير"><div class="col-h"><h2>قيد التحضير</h2><span id="c-prep" class="num">0</span></div><div id="l-prep"></div></section>
        <section class="col ready" aria-label="جاهز"><div class="col-h"><h2>جاهز</h2><span id="c-ready" class="num">0</span></div><div id="l-ready"></div><div id="l-picked" class="picked-list"></div></section>
      </div>`;
    paintConn();
    $("#snd").onclick = () => { S.soundOn = !S.soundOn; localStorage.setItem("wp_sound", S.soundOn ? "1" : "0"); $("#snd").setAttribute("aria-pressed", String(S.soundOn)); if (S.soundOn) { WP.sound.unlock(); WP.sound.beep("soft"); } };
    bindBranchSelect();
    const inp = $("#add-in");
    $("#add-name").onclick = () => {
      S.nameMode = !S.nameMode; $("#add-name").setAttribute("aria-pressed", String(S.nameMode));
      inp.placeholder = S.nameMode ? "اكتب اسم العميل" : "اكتب رقم الطلب"; inp.inputMode = S.nameMode ? "text" : "numeric"; inp.maxLength = S.nameMode ? 40 : 12; inp.focus();
    };
    $("#add-auto").onclick = () => addOrder("", "");
    $("#add").onsubmit = e => { e.preventDefault(); const v = inp.value.trim(); if (!v) { $("#add-err").textContent = S.nameMode ? "اكتب الاسم" : "اكتب الرقم أو اضغط «رقم تلقائي»"; inp.focus(); return; } S.nameMode ? addOrder("", v) : addOrder(v.replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)), ""); };
    inp.oninput = () => { $("#add-err").textContent = ""; };
    inp.focus();
    paintOrders();
  }
  let adding = false;
  async function addOrder(num, name) {
    if (adding) return;
    $("#add-err").textContent = ""; adding = true;
    const sub = $("#add button[type=submit]"); sub && sub.setAttribute("aria-busy", "true");
    try {
      const o = await api.addOrder(S.branch.id, num, name);
      $("#add-in").value = "";
      WP.toast("أُضيف الطلب " + WP.label(o), "تراجع", () => setStatus(o.id, "cancelled", true));
      load();
    } catch (e) { $("#add-err").textContent = WP.errText(e); }
    adding = false; sub && sub.removeAttribute("aria-busy");
    $("#add-in").focus();
  }
  function paintOrders() {
    if (!$("#l-prep")) return;
    const prep = S.orders.filter(o => o.status === "waiting");
    const ready = S.orders.filter(o => o.status === "ready").sort((a, b) => a.ready_at < b.ready_at ? 1 : -1);
    const picked = S.orders.filter(o => o.status === "picked" && Date.now() - new Date(o.picked_at) < 3600e3).sort((a, b) => a.picked_at < b.picked_at ? 1 : -1);
    const today = S.orders.filter(o => o.status === "picked" && new Date(o.picked_at).toDateString() === new Date().toDateString());
    const preps = S.orders.filter(o => o.ready_at && new Date(o.created_at).toDateString() === new Date().toDateString()).map(o => (new Date(o.ready_at) - new Date(o.created_at)) / 1000);
    $("#kpis").innerHTML = [
      ["بالانتظار", prep.length, ""], ["جاهز", ready.length, "ok"], ["استلموا اليوم", today.length, ""],
      ["متوسط التحضير", preps.length ? WP.mmss(preps.reduce((a, b) => a + b, 0) / preps.length) : "—", ""]
    ].map(([l, v, c]) => `<div class="kpi ${c}"><span>${l}</span><b class="num">${v}</b></div>`).join("");
    $("#c-prep").textContent = prep.length; $("#c-ready").textContent = ready.length;
    $("#l-prep").innerHTML = prep.length ? prep.map(o => `
      <div class="ord${isLate(o) ? " late" : ""}">
        <span class="${numCls(o)}">${esc(WP.label(o))}</span>
        <div class="meta"><span class="w">${WP.ago(o.created_at)}</span>${isLate(o) ? `<small class="late-note">أطول من المعتاد</small>` : ""}<small>${o.source === "foodics" ? "فودكس" : o.source === "auto" ? "رقم تلقائي" : "يدوي"}</small></div>
        <div class="acts">
          <button class="icon-btn" type="button" data-cancel="${o.id}" aria-label="إلغاء الطلب ${esc(WP.label(o))}">${ICON.x}</button>
          <button class="btn primary lg" type="button" data-ready="${o.id}">جاهز</button>
        </div>
      </div>`).join("") : `<p class="empty">اكتب رقم الطلب واضغط «أضف».</p>`;
    $("#l-ready").innerHTML = ready.length ? ready.map(o => {
      const late = isLate(o);
      const chip = late ? `<span class="chip late">ما وصله، نادِه</span>` : `<span class="chip ${o.alert || "sent"}">${ALERT[o.alert] || "انرسل"}</span>`;
      return `<div class="ord${late ? " late" : ""}">
        <span class="${numCls(o)}">${esc(WP.label(o))}</span>
        <div class="meta">${chip}<small>جاهز من ${WP.ago(o.ready_at)}</small><small>نداء ${o.calls}</small></div>
        <div class="acts">
          <button class="icon-btn" type="button" data-recall="${o.id}" aria-label="نادِ ${esc(WP.label(o))} مرة ثانية">${ICON.bell}</button>
          <button class="btn ok" type="button" data-picked="${o.id}">استلم</button>
        </div></div>`;
    }).join("") : `<p class="empty">اضغط «جاهز» على الطلب، ويرن جوال العميل.</p>`;
    $("#l-picked").innerHTML = picked.length ? `<small class="muted" style="width:100%">استلموا قبل شوي:</small>` + picked.slice(0, 12).map(o => `<span>${esc(WP.label(o))}</span>`).join("") : "";
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-ready],[data-picked],[data-recall],[data-cancel]"); if (!b) return;
    if (b.dataset.ready) setStatus(b.dataset.ready, "ready");
    else if (b.dataset.picked) setStatus(b.dataset.picked, "picked");
    else if (b.dataset.cancel) setStatus(b.dataset.cancel, "cancelled");
    else if (b.dataset.recall) recall(b.dataset.recall);
  });
  const busy = new Set();
  async function setStatus(id, st, silent) {
    if (busy.has(id)) return; busy.add(id); setTimeout(() => busy.delete(id), 800);
    const o = S.orders.find(x => x.id === id); const lbl = o ? WP.label(o) : "";
    try {
      // تحديث فوري في الشاشة قبل رد الخادم
      if (o) { o.status = st; if (st === "ready") { o.ready_at = new Date().toISOString(); o.alert = "sent"; o.calls++; } if (st === "picked") o.picked_at = new Date().toISOString(); paint(); }
      await api.setStatus(id, st);
      if (st === "ready") { api.notify(id); WP.toast(lbl + " جاهز، وانرسل التنبيه", "تراجع", () => setStatus(id, "waiting", true)); }
      else if (st === "picked") WP.toast(lbl + " استلم طلبه", "تراجع", () => setStatus(id, "unpick", true));
      else if (st === "cancelled" && !silent) WP.toast("انلغى الطلب " + lbl, "تراجع", () => setStatus(id, "waiting", true));
    } catch (e) { WP.toast(WP.errText(e)); }
    load();
  }
  async function recall(id) {
    const o = S.orders.find(x => x.id === id);
    try { await api.recall(id); api.notify(id); WP.toast("نادينا " + (o ? WP.label(o) : "") + " مرة ثانية"); }
    catch (e) { WP.toast(WP.errText(e)); }
    load();
  }

  function branchSelect() { return `<label class="sr" for="br">الفرع</label><select id="br" class="input" style="min-height:36px;width:auto;padding:0 10px">${S.me.branches.map(b => `<option value="${b.id}"${b.id === S.branch.id ? " selected" : ""}>${esc(b.name)}</option>`).join("")}</select>`; }
  function bindBranchSelect() { const s = $("#br"); if (!s) return; s.onchange = () => { S.branch = S.me.branches.find(b => b.id === s.value); localStorage.setItem("wp_branch", S.branch.id); $("#branch-name").textContent = S.branch.name; S.orders = []; connect(); route(); }; }

  // ================= شاشة المطبخ =================
  function vKitchen() {
    $("#main").innerHTML = `
      <div class="kitchen">
        <header class="k-head">
          <a class="icon-btn" href="#/orders" aria-label="رجوع للطلبات">${ICON.back}</a>
          <div><h1>شاشة المطبخ</h1><small>${esc(S.me.org.name)}، ${esc(S.branch.name)}</small></div>
          <div class="tools">
            <span class="chip" style="background:var(--cot-12);color:var(--on-egg)"><span class="conn-txt">متصل</span></span>
            <button id="k-snd" class="btn primary" type="button" aria-pressed="${S.soundOn}">${ICON.vol}صوت التنبيه</button>
            <button id="k-full" class="icon-btn" type="button" aria-label="ملء الشاشة">${ICON.full}</button>
          </div>
        </header>
        <div class="k-body">
          <section class="k-prep"><div class="col-h"><h2 style="font-size:26px">قيد التحضير</h2><span id="kc-prep" class="num">0</span></div><p class="muted" style="margin:0">اضغط على الطلب أول ما يجهز، ويرن جوال العميل. صوت التنبيه يتكرر كل ٤٥ ثانية لين تتسلّم كل الطلبات.</p><div id="k-grid" class="k-grid"></div></section>
          <section class="k-ready"><div class="col-h"><h2 style="font-size:26px;color:var(--ok)">جاهز</h2><span id="kc-ready" class="num" style="color:var(--ok)">0</span></div><div id="k-ready"></div></section>
        </div>
      </div>`;
    paintConn();
    $("#k-snd").onclick = () => { S.soundOn = !S.soundOn; localStorage.setItem("wp_sound", S.soundOn ? "1" : "0"); $("#k-snd").setAttribute("aria-pressed", String(S.soundOn)); if (S.soundOn) { WP.sound.unlock(); WP.sound.beep("kitchen"); S.lastKAlert = Date.now(); } };
    // المتصفح ما يسمح بالصوت قبل أول لمسة: أول ضغطة على الشاشة تفتحه
    document.addEventListener("pointerdown", () => WP.sound.unlock(), { once: true });
    $("#k-full").onclick = () => { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch (e) {} };
    WP.keepAwake();
    paintKitchen();
  }
  function paintKitchen() {
    if (!$("#k-grid")) return;
    const prep = S.orders.filter(o => o.status === "waiting");
    const ready = S.orders.filter(o => o.status === "ready").sort((a, b) => a.ready_at < b.ready_at ? 1 : -1);
    $("#kc-prep").textContent = prep.length; $("#kc-ready").textContent = ready.length;
    $("#k-grid").innerHTML = prep.length ? prep.map(o => `
      <button class="tile${isLate(o) ? " late" : ""}" type="button" data-ready="${o.id}">
        <span class="top"><span class="chip${isLate(o) ? " late" : ""}">${WP.ago(o.created_at)}</span><small>${o.source === "foodics" ? "فودكس" : "يدوي"}</small></span>
        <span class="${numCls(o)}">${esc(WP.label(o))}</span>
        <span class="go">${ICON.check}جاهز</span>
      </button>`).join("") : `<p class="empty" style="grid-column:1/-1">الطلبات الجديدة تطلع هنا.</p>`;
    $("#k-ready").innerHTML = ready.length ? ready.map(o => `
      <div class="ord${isLate(o) ? " late" : ""}">
        <span class="${numCls(o)}">${esc(WP.label(o))}</span>
        <div class="meta">${isLate(o) ? `<span class="chip late">لم يحضر من ${WP.ago(o.ready_at)}</span>` : `<span class="chip ${o.alert || "sent"}">${ALERT[o.alert] || "انرسل"}</span>`}<small>نداء ${o.calls}</small></div>
        <div class="acts"><button class="icon-btn" type="button" data-recall="${o.id}" aria-label="نادِ ${esc(WP.label(o))} مرة ثانية">${ICON.bell}</button><button class="btn ok" type="button" data-picked="${o.id}">تسلّم</button></div>
      </div>`).join("") : `<p class="empty">اضغط «جاهز» على الطلب، ويرن جوال العميل.</p>`;
  }

  // ================= التحليلات =================
  async function vAnalytics(days) {
    days = days || +(sessionStorage.getItem("wp_days") || 30);
    $("#main").innerHTML = `<div class="head"><h1>التحليلات</h1><div class="tools">${branchSelectWrap()}<div class="seg" role="group" aria-label="الفترة" style="min-width:320px">${[1, 7, 30, 90].map(d => `<button type="button" data-days="${d}" aria-pressed="${d === days}">${d === 1 ? "اليوم" : d + " يوم"}</button>`).join("")}</div><button id="xp" class="btn" type="button" disabled><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M4 21h16"/></svg>تصدير Excel</button></div></div><p class="muted">لحظة…</p>`;
    bindBranchSelect();
    $$("[data-days]").forEach(b => b.onclick = () => { sessionStorage.setItem("wp_days", b.dataset.days); vAnalytics(+b.dataset.days); });
    let s, m;
    try { [s, m] = await Promise.all([api.stats(S.branch.id, days), api.statsMore(S.branch.id, days).catch(() => null)]); }
    catch (e) { $("#main p.muted").textContent = WP.errText(e); return; }
    const f = s.funnel || {}; const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
    const daily = (s.daily || []); const max = Math.max(1, ...daily.map(d => d.n));
    const heatMap = {}; (s.heat || []).forEach(h => { const k = h.dow + "-" + Math.floor(h.h / 2); heatMap[k] = (heatMap[k] || 0) + h.n; });
    const hmax = Math.max(1, ...Object.values(heatMap));
    const dn = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
    const hrs = ["12ص", "2", "4", "6", "8", "10", "12م", "2", "4", "6", "8", "10"];
    const P = (m && m.prev) || null;
    // المقارنة بالفترة السابقة: lowerIsBetter للأوقات
    const delta = (cur, prev, lowerIsBetter) => {
      if (!P || !prev) return "";
      const d = Math.round((cur - prev) / prev * 100); if (!d) return `<small class="dl">نفس الفترة السابقة</small>`;
      const good = lowerIsBetter ? d < 0 : d > 0;
      return `<small class="dl ${good ? "up" : "down"}">${d > 0 ? "+" : ""}${d}٪ عن الفترة السابقة</small>`;
    };
    const kpis = [
      ["الطلبات", String(s.orders), delta(s.orders, P && P.orders), m && m.cancelled ? `<small class="muted">ألغيت ${m.cancelled}</small>` : ""],
      ["متوسط التحضير", WP.mmss(s.avg_prep) + " د", delta(s.avg_prep, P && P.avg_prep, true), ""],
      ["الاستلام بعد التنبيه", WP.mmss(s.avg_pickup) + " د", delta(s.avg_pickup, P && P.avg_pickup, true), ""],
      ["وصل التنبيه", pct(f.delivered, f.sent) + "٪", "", s.not_picked ? `<small class="muted">ما استلموا ${s.not_picked}</small>` : ""]
    ];
    const dist = (m && m.rating_dist) || null;
    const distN = dist ? [5, 4, 3, 2, 1].reduce((a, n) => a + (dist[n] || 0), 0) : 0;
    const ph = (m && m.prep_by_hour) || []; const phMax = Math.max(1, ...ph.map(x => x.s));
    const pl = (m && m.platform) || {}; const plT = (pl.ios || 0) + (pl.ios_push || 0) + (pl.android || 0) + (pl.other || 0);
    const cu = (m && m.customers) || null;
    const fmtDay = iso => { const d = new Date(iso), t = new Date(); const diff = Math.floor((new Date(t.toDateString()) - new Date(d.toDateString())) / 864e5); return diff === 0 ? "اليوم" : diff === 1 ? "أمس" : d.toLocaleDateString("ar-SA-u-nu-latn", { month: "short", day: "numeric" }); };
    $("#main").innerHTML = $("#main").innerHTML.replace('<p class="muted">لحظة…</p>', "") + `
      ${m ? "" : `<p class="note-box">المقارنة بالفترة السابقة، وقائمة الطلبات، والعملاء، وتفاصيل التقييمات تشتغل بعد تحديث قاعدة البيانات.</p>`}
      <div class="kpis6">
        ${kpis.map(([l, v, d, x]) => `<div class="kpi"><span>${l}</span><b class="num" style="font-size:28px">${esc(v)}</b>${d}${x}</div>`).join("")}
      </div>
      <div class="grid3">
        <section class="card span2"><h2 class="sec-h">الطلبات يومياً</h2>
          ${daily.length ? `<div class="bars" role="img" aria-label="الطلبات يومياً: ${daily.length} يوم، أعلى يوم ${max} طلب">${daily.map(d => `<span style="height:${Math.round(d.n / max * 100)}%" title="${d.d}: ${d.n}"></span>`).join("")}</div>` : `<p class="empty">ما فيه طلبات في هذي الفترة</p>`}</section>
        <section class="card"><h2 class="sec-h">رحلة التنبيه</h2><div style="display:flex;flex-direction:column;gap:12px">
          ${[["انرسل", f.sent, "var(--mute)"], ["وصل", f.delivered, "var(--info)"], ["شافه", f.seen, "var(--c-seen)"], ["رد «جاي!»", f.coming, "var(--ok)"]]
            .map(([l, v, c]) => `<div class="fun"><div class="row"><span>${l}</span><span class="muted">${pct(v, f.sent)}٪ (${v || 0})</span></div><div class="track"><div class="fill" style="width:${pct(v, f.sent)}%;background:${c}"></div></div></div>`).join("")}
        </div></section>
      </div>
      <div class="grid3">
        <section class="card span2"><h2 class="sec-h">ساعات الذروة</h2>
          <div class="heat" role="img" aria-label="ساعات الذروة حسب اليوم والساعة"><span></span>${hrs.map(h => `<span style="text-align:center">${h}</span>`).join("")}
          ${dn.map((d, i) => `<span>${d}</span>` + hrs.map((_, j) => { const v = heatMap[i + "-" + j] || 0; return `<i title="${v}" style="background:${v ? "color-mix(in srgb, var(--orange) " + Math.round(15 + 85 * v / hmax) + "%, transparent)" : "var(--chip)"}"></i>`; }).join("")).join("")}</div></section>
        <section class="card"><h2 class="sec-h">التقييمات</h2>
          ${s.rating_n ? `<div style="display:flex;align-items:baseline;gap:10px"><b class="num" style="font-size:44px">${s.rating_avg}</b><span class="muted">من ${s.rating_n} تقييم</span></div>
            ${dist ? `<div class="rdist">${[5, 4, 3, 2, 1].map(n => `<div class="fun"><div class="row"><span>★ ${n}</span><span class="muted">${dist[n] || 0} (${pct(dist[n] || 0, distN)}٪)</span></div><div class="track"><div class="fill" style="width:${pct(dist[n] || 0, distN)}%;background:var(--orange)"></div></div></div>`).join("")}</div>` : ""}
            ${m && m.google_n ? `<p class="muted" style="margin:10px 0 0">حوّلنا ${m.google_n} منهم يقيّمونك في قوقل</p>` : ""}` : `<p class="muted">ما فيه تقييمات بعد</p>`}
        </section>
      </div>
      ${m ? `<div class="grid3">
        <section class="card span2"><h2 class="sec-h">وقت التحضير حسب الساعة</h2>
          ${ph.length ? `<div class="bars hb" role="img" aria-label="وقت التحضير حسب الساعة: أطول متوسط ${WP.mmss(phMax)} دقيقة">${Array.from({ length: 24 }, (_, h) => { const x = ph.find(q => q.h === h); return `<span style="height:${x ? Math.max(4, Math.round(x.s / phMax * 100)) : 0}%" title="${h}:00 — ${x ? WP.mmss(x.s) + " د" : "ما فيه طلبات"}"></span>`; }).join("")}</div>
          <div class="axis"><span>12ص</span><span>6ص</span><span>12م</span><span>6م</span><span>11م</span></div>` : `<p class="empty">ما فيه طلبات جاهزة في هذي الفترة</p>`}</section>
        <section class="card"><h2 class="sec-h">طريقة التنبيه</h2>
          ${plT ? `<div style="display:flex;flex-direction:column;gap:12px">${[["آيفون (الصفحة مفتوحة)", pl.ios], ["آيفون (شاشة القفل)", pl.ios_push], ["أندرويد", pl.android], ["أجهزة ثانية", pl.other]].filter(x => x[1])
            .map(([l, v]) => `<div class="fun"><div class="row"><span>${l}</span><span class="muted">${v} (${pct(v, plT)}٪)</span></div><div class="track"><div class="fill" style="width:${pct(v, plT)}%;background:var(--egg)"></div></div></div>`).join("")}</div>`
            : `<p class="muted">تبدأ تطلع هنا مع الطلبات الجديدة اللي العملاء يفتحونها من جوالهم.</p>`}
        </section>
      </div>
      <section class="card"><h2 class="sec-h">العملاء</h2>
        ${cu && cu.total ? `<p class="muted" style="margin:-6px 0 12px">من الطلبات اللي انمسحت بالجوال: ${pct(m.scanned, s.orders)}٪</p>
          <div class="kpis6">
            ${[["العملاء", cu.total, delta(cu.total, P && P.customers)], ["جدد", cu.total - cu.returning, ""], ["رجعوا", cu.returning, ""], ["نسبة الرجوع", pct(cu.returning, cu.total) + "٪", ""],
               ["متوسط الزيارات", (cu.visits / cu.total).toFixed(2), ""], ["بين الزيارتين", cu.avg_gap_days == null ? "—" : cu.avg_gap_days < 1.5 ? "يوم واحد" : Math.round(cu.avg_gap_days) + " يوم", ""]]
              .map(([l, v, d]) => `<div class="kpi"><span>${l}</span><b class="num" style="font-size:26px">${esc(String(v))}</b>${d}</div>`).join("")}
          </div>
          <h3 class="sub-h">أكثر عملائك</h3>
          <div class="tbl-wrap" tabindex="0" role="region" aria-label="أكثر عملائك"><table class="tbl"><thead><tr><th scope="col" style="width:12%">#</th><th scope="col" style="width:38%">العميل</th><th scope="col" style="width:25%">الزيارات</th><th scope="col" style="width:25%">آخر زيارة</th></tr></thead>
            <tbody>${(cu.top || []).map((t, i) => `<tr><td class="num">${i + 1}</td><td class="muted">عميل بدون اسم</td><td class="num">${t.visits}</td><td>${fmtDay(t.last)}</td></tr>`).join("")}</tbody></table></div>`
          : `<p class="muted">نعرف العميل من جواله لما يفتح طلبه (بدون أي بيانات شخصية). الأرقام تبدأ تطلع مع الطلبات الجديدة.</p>`}
      </section>
      <section class="card" id="olist"><div class="ol-head"><h2 class="sec-h" style="margin:0">الطلبات</h2>
        <div class="seg" role="group" aria-label="فلتر الطلبات">${[["", "الكل"], ["rated", "اللي قيّموا"], ["cancelled", "ألغيت"]].map(([k, l]) => `<button type="button" data-of="${k}" aria-pressed="${k === ""}">${l}</button>`).join("")}</div></div>
        <div class="tbl-wrap" tabindex="0" role="region" aria-label="قائمة الطلبات"><table class="tbl"><thead><tr><th scope="col" style="width:16%">الطلب</th><th scope="col" style="width:20%">الحالة</th><th scope="col" style="width:20%">الوقت</th><th scope="col" style="width:20%">التنبيه</th><th scope="col" style="width:24%">التقييم</th></tr></thead><tbody id="ol-body"></tbody></table></div>
        <button id="ol-more" class="btn ghost hide" type="button" style="margin-top:12px">المزيد</button>
      </section>` : ""}`;
    bindBranchSelect();
    $$("[data-days]").forEach(b => b.onclick = () => { sessionStorage.setItem("wp_days", b.dataset.days); vAnalytics(+b.dataset.days); });
    $("#xp").disabled = false;
    $("#xp").onclick = () => exportStats(s, days, m);
    if (!m) return;
    // قائمة الطلبات: ٢٠ في كل مرة
    const ST = { waiting: "ينتظر", ready: "جاهز", picked: "استلم", cancelled: "ألغي" };
    let of = "", off = 0;
    const loadList = async reset => {
      if (reset) { off = 0; $("#ol-body").innerHTML = ""; }
      $("#ol-more").disabled = true; $("#olist").setAttribute("aria-busy", "true");
      let rows = []; try { rows = await api.ordersList(S.branch.id, days, off, of || null); } catch (e) { WP.toast(WP.errText(e)); }
      $("#ol-more").disabled = false; $("#olist").removeAttribute("aria-busy");
      off += rows.length;
      if (reset && !rows.length) $("#ol-body").innerHTML = `<tr><td colspan="5" class="empty">ما فيه طلبات هنا</td></tr>`;
      $("#ol-body").insertAdjacentHTML("beforeend", rows.map(o => `<tr>
        <td class="num" style="font-size:17px">${esc(o.label || "")}</td>
        <td>${ST[o.status] || esc(o.status)}</td>
        <td>${new Date(o.created_at).toLocaleTimeString("ar-SA-u-nu-latn", { hour: "numeric", minute: "2-digit" })}${days > 1 ? ` <small class="muted">${fmtDay(o.created_at)}</small>` : ""}</td>
        <td>${o.alert ? `<span class="chip ${o.alert}">${ALERT[o.alert] || ""}</span>` : `<span class="muted">—</span>`}</td>
        <td>${o.stars ? `<span class="stars-s">${"★".repeat(o.stars)}</span>${o.note ? `<small class="muted rnote">${esc(o.note)}</small>` : ""}` : `<span class="muted">—</span>`}</td></tr>`).join(""));
      $("#ol-more").classList.toggle("hide", rows.length < 20);
    };
    $$("[data-of]").forEach(b => b.onclick = () => { of = b.dataset.of; $$("[data-of]").forEach(x => x.setAttribute("aria-pressed", String(x === b))); loadList(true); });
    $("#ol-more").onclick = () => loadList(false);
    loadList(true);
  }
  // تصدير التحليلات كملف يفتحه Excel (CSV بترميز UTF-8 عشان العربي يطلع صح)
  function exportStats(s, days, m) {
    const f = s.funnel || {};
    const cell = v => { let t = v == null ? "" : String(v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    const rows = [
      ["البند", "القيمة"],
      ["الفرع", S.branch.name],
      ["الفترة", days === 1 ? "اليوم" : "آخر " + days + " يوم"],
      ["الطلبات", s.orders || 0],
      ["متوسط التحضير (دقيقة:ثانية)", WP.mmss(s.avg_prep)],
      ["الاستلام بعد التنبيه (دقيقة:ثانية)", WP.mmss(s.avg_pickup)],
      ["ما استلموا", s.not_picked || 0],
      ["انرسل التنبيه", f.sent || 0], ["وصل التنبيه", f.delivered || 0], ["شاف التنبيه", f.seen || 0], ["رد «جاي!»", f.coming || 0],
      ["متوسط التقييم", s.rating_n ? s.rating_avg : ""], ["عدد التقييمات", s.rating_n || 0],
      ...(m ? [["الطلبات الملغية", m.cancelled || 0], ["طلبات الفترة السابقة", (m.prev || {}).orders || 0], ["تحوّلوا لقوقل", m.google_n || 0],
        ["العملاء", (m.customers || {}).total || 0], ["العملاء اللي رجعوا", (m.customers || {}).returning || 0]] : []),
      [],
      ["التاريخ", "عدد الطلبات"]
    ].concat((s.daily || []).map(d => [d.d, d.n]));
    const csv = "\ufeff" + rows.map(r => r.map(cell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = "tasaq-report-" + new Date().toISOString().slice(0, 10) + "-" + days + "d.csv";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const branchSelectWrap = () => S.me.branches.length > 1 ? branchSelect() : "";

  // ================= الفروع والأكواد =================
  function vBranches() {
    const b = S.branch, origin = location.origin;
    const q = WP.mode === "demo" ? "?demo=1" : ""; // روابط التجربة تبقى تجريبية وما تختلط بالحقيقية
    const custUrl = origin + "/b/" + b.code + q, dispUrl = origin + "/d/" + b.display_token + q, kitUrl = origin + "/app" + q + "#/kitchen", cntUrl = origin + "/c/" + b.display_token + q;
    const canEdit = S.me.role !== "staff";
    $("#main").innerHTML = `
      <div class="head"><h1>الفروع والأكواد</h1><div class="tools">${branchSelectWrap()}${canEdit ? `<button id="nb" class="btn" type="button">+ فرع جديد</button>` : ""}</div></div>
      <section class="card branch">
        <div class="links">
          <h2 style="font-size:20px">${esc(b.name)}</h2>
          <p class="muted" style="margin:0">اطبع الكود وحطه عند الكاشير. العميل يمسحه ويكتب رقم طلبه، وجواله يرن أول ما يجهز.</p>
          <div style="display:flex;align-items:center;gap:10px"><span class="muted">كود الفرع</span><span class="num code-big" dir="ltr">${esc(b.code)}</span></div>
          ${linkRow("q-cust", "رابط العميل", custUrl)}
          ${linkRow("q-cnt", "شاشة العميل (آيباد عند الكاشير)", cntUrl)}
          <p class="hint" style="margin:-4px 4px 0">كل طلب تضيفه يطلع له كود على هذي الشاشة، العميل يمسحه ويفتح طلبه بدون ما يكتب الرقم.</p>
          ${linkRow("q-disp", "شاشة الانتظار (تلفزيون)", dispUrl, canEdit ? `<button id="rot" class="btn ghost" type="button">غيّر الرابط</button>` : "")}
          ${linkRow("q-kit", "شاشة المطبخ (آيباد)", kitUrl)}
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button id="print" class="btn dark lg" type="button">اطبع الستاند</button></div>
        </div>
      </section>
      <div class="print-stand"><p>${esc(S.me.org.name)}</p><h1>امسح الكود<br>ويرن جوالك</h1><p>أول ما يجهز طلبك. بدون تطبيق.</p><div id="qr2" class="qr"></div><p dir="ltr" style="font-size:28px;color:var(--orange);font-weight:900">${esc(b.code)}</p><img class="stand-brand" src="/tasaq-logo-light.svg" alt="تَساق بيجر"></div>`;
    [["#q-cust", custUrl], ["#q-cnt", cntUrl], ["#q-disp", dispUrl], ["#q-kit", kitUrl], ["#qr2", custUrl]].forEach(([sel, u]) => drawQR(sel, u));
    bindBranchSelect();
    $$("[data-copy]").forEach(x => x.onclick = async () => { try { await navigator.clipboard.writeText(x.dataset.copy); WP.toast("انسخ الرابط"); } catch (e) { WP.toast("ما قدرنا ننسخ، انسخه يدوياً"); } });
    // الستاند ينطبع لحاله في صفحة وحدة: ننقل نسخة منه لأعلى الصفحة وقت الطباعة بس
    $("#print").onclick = () => {
      document.querySelectorAll(".print-root").forEach(x => x.remove());
      const st = document.querySelector(".print-stand").cloneNode(true);
      st.classList.add("print-root"); document.body.appendChild(st);
      const done = () => { st.remove(); window.removeEventListener("afterprint", done); };
      window.addEventListener("afterprint", done);
      window.print();
    };
    if ($("#rot")) $("#rot").onclick = async () => {
      if (!confirm("الرابط القديم لشاشة التلفزيون وشاشة العميل بيوقف، ولازم تفتح الروابط الجديدة. متأكد؟")) return;
      try { const t = await api.rotateDisplay(b.id); b.display_token = t; vBranches(); WP.toast("تغيّر رابط الشاشة"); } catch (e) { WP.toast(WP.errText(e)); }
    };
    if ($("#nb")) $("#nb").onclick = async () => {
      const n = prompt("اسم الفرع الجديد"); if (!n || !n.trim()) return;
      try { await api.addBranch(n.trim()); S.me = await api.myOrg(); WP.toast("انضاف الفرع"); vBranches(); } catch (e) { WP.toast(WP.errText(e)); }
    };
  }
  // صف رابط: كود QR صغير، والرابط، ونسخ وافتح
  function linkRow(id, title, url, extra) {
    return `<div class="linkrow"><div id="${id}" class="lqr" role="img" aria-label="رمز QR: ${esc(title)}"></div><div class="ltxt"><b>${esc(title)}</b><code>${esc(url)}</code></div><div class="lbtns"><button class="btn" type="button" data-copy="${esc(url)}">نسخ</button><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">افتح</a>${extra || ""}</div></div>`;
  }
  function drawQR(sel, text) {
    const el = $(sel); if (!el) return;
    if (typeof window.qrcode !== "function") { el.innerHTML = `<span class="muted" style="text-align:center;font-size:13px">ما قدرنا نرسم الكود الحين. استخدم الرابط.</span>`; return; }
    const q = window.qrcode(0, "M"); q.addData(text); q.make();
    el.innerHTML = q.createSvgTag({ cellSize: 6, margin: 0, scalable: true });
  }

  // ================= الفريق والأجهزة =================
  const ROLE = { owner: "المالك", manager: "مدير", staff: "موظف" };
  const seenTxt = t => { if (!t) return "ما اشتغلت بعد"; const m = WP.mins(t); return m < 2 ? "متصلة الحين" : m < 60 ? "آخر ظهور قبل " + m + " د" : m < 1440 ? "آخر ظهور قبل " + Math.floor(m / 60) + " ساعة" : "آخر ظهور " + new Date(t).toLocaleDateString("ar-SA-u-nu-latn", { month: "short", day: "numeric" }); };
  const lastTxt = t => { if (!t) return "ما دخل بعد"; const m = WP.mins(t); return m < 6 ? "موجود الحين" : m < 60 ? "آخر دخول قبل " + m + " د" : m < 1440 ? "آخر دخول قبل " + Math.floor(m / 60) + " ساعة" : "آخر دخول " + new Date(t).toLocaleDateString("ar-SA-u-nu-latn", { month: "short", day: "numeric" }); };
  async function vTeam() {
    const myRole = S.me.role, canInvite = myRole === "owner" || myRole === "manager";
    $("#main").innerHTML = `<div class="head"><h1>الفريق والأجهزة</h1></div><p class="muted">لحظة…</p>`;
    let t; try { t = await api.team(); } catch (e) { $("#main p.muted").outerHTML = `<p class="note-box">${esc(WP.errText(e))}</p>`; return; }
    const canRemove = r => r !== "owner" && (myRole === "owner" || (myRole === "manager" && r === "staff"));
    $("#main").innerHTML = `<div class="head"><h1>الفريق والأجهزة</h1>${canInvite ? `<div class="tools"><button class="btn primary" type="button" data-inv="staff">+ دعوة موظف</button>${myRole === "owner" ? `<button class="btn" type="button" data-inv="manager">+ دعوة مدير</button>` : ""}</div>` : ""}</div>
      <div id="inv-new"></div>
      <section class="card">
        <h2 class="sec-h">الفريق</h2>
        <div class="team">${t.members.map(m => `<div class="tm">
          <span class="side-av" aria-hidden="true">${esc((m.email || "؟").charAt(0).toUpperCase())}</span>
          <div class="tm-who"><b dir="ltr">${esc(m.email || "حساب بدون بريد")}</b>${m.me ? ` <small class="muted">(أنت)</small>` : ""}<small class="muted">${lastTxt(m.last_seen)}</small></div>
          ${myRole === "owner" && m.role !== "owner" ? `<select class="input tm-role" data-role="${esc(m.user_id)}" aria-label="صلاحية ${esc(m.email || "")}">${["manager", "staff"].map(r => `<option value="${r}"${m.role === r ? " selected" : ""}>${ROLE[r]}</option>`).join("")}</select>` : `<span class="chip">${ROLE[m.role] || esc(m.role)}</span>`}
          ${canRemove(m.role) && !m.me ? `<button class="btn ghost" type="button" data-rm="${esc(m.user_id)}" data-email="${esc(m.email || "")}">إزالة</button>` : ""}
        </div>`).join("")}</div>
        <p class="hint" style="margin:14px 2px 0">المالك: كل شي. المدير: كل شي ماعدا إدارة المدراء. الموظف: الطلبات وشاشة المطبخ، وما يقدر يغيّر الإعدادات.</p>
      </section>
      ${canInvite && t.invites.length ? `<section class="card"><h2 class="sec-h">دعوات ما انستخدمت</h2><div class="team">${t.invites.map(i => `<div class="tm">
          <span class="num inv-code" dir="ltr">${esc(i.code)}</span>
          <div class="tm-who"><b>${ROLE[i.role]}</b><small class="muted">تنتهي ${new Date(i.expires_at).toLocaleDateString("ar-SA-u-nu-latn", { month: "short", day: "numeric" })}</small></div>
          <button class="btn" type="button" data-copy="${esc(i.code)}">نسخ</button><button class="btn ghost" type="button" data-cancel="${esc(i.code)}">إلغاء</button>
        </div>`).join("")}</div></section>` : ""}
      <section class="card">
        <h2 class="sec-h">الشاشات</h2>
        <div class="team">${t.screens.map(s => [["شاشة العميل (آيباد عند الكاشير)", s.counter_seen], ["شاشة الانتظار (تلفزيون)", s.display_seen]].map(([l, v]) => `<div class="tm">
          <span class="dot-st${v && WP.mins(v) < 2 ? " on" : ""}" aria-hidden="true"></span>
          <div class="tm-who"><b>${l}</b><small class="muted">${t.screens.length > 1 ? esc(s.branch) + "، " : ""}${seenTxt(v)}</small></div>
        </div>`).join("")).join("")}</div>
        <p class="hint" style="margin:14px 2px 0">روابط الشاشات تلقاها في «الفروع والأكواد». شاشة المطبخ تفتح بحساب موظف من الفريق.</p>
      </section>`;
    $$("[data-inv]").forEach(b => b.onclick = async () => {
      b.disabled = true;
      try {
        const code = await api.createInvite(b.dataset.inv);
        await vTeam();
        $("#inv-new").innerHTML = `<section class="card inv-box"><h2 class="sec-h">كود الدعوة: <span class="num inv-code" dir="ltr">${esc(code)}</span></h2>
          <p style="margin:0">أرسله للـ${ROLE[b.dataset.inv]}. يفتح <b dir="ltr">${esc(location.host)}/app</b>، ويسوي حساب جديد ببريده، وبعدين يختار «عندك كود دعوة» ويكتب الكود. الكود يشتغل مرة وحدة وينتهي بعد ٧ أيام.</p>
          <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="btn dark" type="button" data-copy="${esc(code)}">نسخ الكود</button><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent("انضم لفريقنا في تَساق بيجر: افتح " + location.origin + "/app وسوّ حساب، وبعدين اكتب كود الدعوة " + code)}">أرسله واتساب</a></div></section>`;
        bindCopy();
      } catch (e) { WP.toast(WP.errText(e)); b.disabled = false; }
    });
    const bindCopy = () => $$("[data-copy]").forEach(x => x.onclick = async () => { try { await navigator.clipboard.writeText(x.dataset.copy); WP.toast("انسخ"); } catch (e) { WP.toast("ما قدرنا ننسخ، انسخه يدوياً"); } });
    bindCopy();
    $$("[data-cancel]").forEach(b => b.onclick = async () => { try { await api.cancelInvite(b.dataset.cancel); vTeam(); } catch (e) { WP.toast(WP.errText(e)); } });
    $$("[data-role]").forEach(sel => sel.onchange = async () => { try { await api.setRole(sel.dataset.role, sel.value); WP.toast("تغيّرت الصلاحية"); } catch (e) { WP.toast(WP.errText(e)); vTeam(); } });
    $$("[data-rm]").forEach(b => b.onclick = async () => {
      if (!confirm("تبي تشيل " + (b.dataset.email || "هذا العضو") + " من الفريق؟ ما يقدر يدخل على المحل بعدها.")) return;
      try { await api.removeMember(b.dataset.rm); WP.toast("انشال من الفريق"); vTeam(); } catch (e) { WP.toast(WP.errText(e)); }
    });
  }

  // ================= الإعدادات =================
  function vSettings() {
    const o = S.me.org, canEdit = S.me.role !== "staff";
    const colors = ["#FF6420", "#F2B33D", "#9FD6B2", "#A9CCF5", "#E9B8D0", "#EEEAE4"];
    const L = o.links || {};
    const linkField = (k, label, ph) => `<label class="field">${label}<input id="l-${k}" class="input" dir="ltr" inputmode="url" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="${ph}" value="${esc(L[k] || "")}"></label>`;
    $("#main").innerHTML = `
      <div class="head"><h1>الإعدادات</h1></div>
      <form id="st" class="form card" novalidate>
        <label class="field">اسم المحل<input id="s-name" class="input" maxlength="80" value="${esc(o.name)}"></label>
        <div class="field">لون صفحة «طلبك جاهز»<span class="hint">الكتابة على هذا اللون تكون غامقة، فاخترنا ألوان فاتحة تنقرى بوضوح</span>
          <div class="swatches" role="group" aria-label="اللون">${colors.map(c => `<button type="button" data-color="${c}" aria-pressed="${c.toLowerCase() === (o.color || "").toLowerCase()}" style="background:${c}" aria-label="${c}"></button>`).join("")}</div></div>
        <label class="field">رابط محلك في قوقل ماب<span class="hint">اللي يعطي تقييم عالي نوديه يقيّمك هناك</span><input id="s-google" class="input" dir="ltr" type="url" placeholder="https://g.page/r/..." value="${esc(o.google_url || "")}"></label>
        <label class="field">نحوّل لقوقل من تقييم<select id="s-min" class="input">${[5, 4, 3].map(n => `<option value="${n}"${o.rate_min === n ? " selected" : ""}>${n} نجوم وفوق</option>`).join("")}</select></label>
        <label class="field">عنوان التنبيه<span class="hint">اتركه فاضي لنصنا. تقدر تستخدم {number} و{venue}</span><input id="s-title" class="input" maxlength="60" placeholder="طلبك جاهز!" value="${esc(o.alert_title || "")}"></label>
        <label class="field">نص التنبيه<input id="s-body" class="input" maxlength="140" placeholder="طلب رقم {number} جاهز، تفضّل استلمه من الكاونتر" value="${esc(o.alert_body || "")}"></label>
        <p id="s-err" class="err" role="alert"></p>
        <button class="btn dark lg" type="submit" ${canEdit ? "" : "disabled"}>حفظ التغييرات</button>
      </form>
      <form id="sp" class="form card" novalidate>
        <h2 class="card-h">تنبيه العميل والتقييم</h2>
        <div class="field">صوت التنبيه<span class="hint">اللي يرن في جوال العميل لما يجهز طلبه. اضغط على الصوت وتسمعه</span>
          <div class="sounds" role="radiogroup" aria-label="صوت التنبيه">${[["pager", "بيجر"], ["marimba", "ماريمبا"], ["crystal", "كريستال"], ["classic", "كلاسيك"]].map(([k, l]) => `<button type="button" role="radio" data-snd="${k}" aria-checked="${(o.alert_sound || "pager") === k}">${ICON.vol}${l}</button>`).join("")}</div></div>
        <div class="field">لغة العملاء الافتراضية<span class="hint">صفحة العميل تفتح بهذي اللغة، إلا إذا اختار العميل لغة ثانية بنفسه</span>
          <div class="seg" role="group" aria-label="لغة العملاء" style="max-width:280px">${[["ar", "العربية"], ["en", "English"]].map(([k, l]) => `<button type="button" data-lng="${k}" aria-pressed="${(o.lang_default || "ar") === k}">${l}</button>`).join("")}</div></div>
        <label class="check"><input id="p-rate" type="checkbox" ${o.rate_on === false ? "" : "checked"}> <span>اسأل العميل عن تجربته بعد ما يستلم طلبه</span></label>
        <p id="sp-err" class="err" role="alert"></p>
        <button class="btn dark lg" type="submit" ${canEdit ? "" : "disabled"}>حفظ التنبيه والتقييم</button>
      </form>
      <form id="sb" class="form card" novalidate>
        <h2 class="card-h">صفحة العميل</h2>
        <div class="field">شعار المحل<span class="hint">يطلع فوق في صفحة العميل جنب اسم المحل والفرع. صورة مربعة PNG أو JPG</span>
          <div class="logo-row"><img id="lg-img" class="logo-prev${o.logo ? "" : " hide"}" alt="الشعار الحالي" src="${o.logo ? esc(o.logo) : ""}"><span id="lg-none" class="logo-prev empty${o.logo ? " hide" : ""}">ما فيه شعار</span>
            <label class="btn ghost" ${canEdit ? "" : "aria-disabled=true"}>ارفع الشعار<input id="lg-file" type="file" accept="image/png,image/jpeg,image/webp" class="sr" ${canEdit ? "" : "disabled"}></label>
            <button id="lg-del" type="button" class="btn ghost${o.logo ? "" : " hide"}" ${canEdit ? "" : "disabled"}>احذف</button></div></div>
        <label class="field">اسم المحل بالإنجليزي<span class="hint">يطلع للعميل لما يختار الإنجليزي</span><input id="s-en" class="input" dir="ltr" maxlength="80" value="${esc(o.name_en || "")}"></label>
        <p class="hint" style="margin:0">روابط تطلع للعميل وهو ينتظر. اللي تتركه فاضي ما يظهر.</p>
        ${linkField("menu", "رابط المنيو", "https://")}
        ${linkField("maps", "رابط الموقع على الخريطة", "اتركه فاضي ونستخدم رابط قوقل ماب اللي فوق")}
        ${linkField("website", "الموقع الإلكتروني", "https://")}
        ${linkField("instagram", "انستقرام", "@اسم_الحساب أو الرابط")}
        ${linkField("tiktok", "تيك توك", "@اسم_الحساب أو الرابط")}
        ${linkField("snapchat", "سناب", "@اسم_الحساب أو الرابط")}
        <p id="sb-err" class="err" role="alert"></p>
        <button class="btn dark lg" type="submit" ${canEdit ? "" : "disabled"}>حفظ صفحة العميل</button>
      </form>
      <p class="muted small">${esc(S.me.email || "")}</p>`;
    // الروابط: نقبل اسم الحساب أو الرابط، ونحوّلها كلها لروابط https
    const SOC = { instagram: "https://instagram.com/", tiktok: "https://www.tiktok.com/@", snapchat: "https://www.snapchat.com/add/" };
    const normLink = (k, v) => {
      v = v.trim(); if (!v) return "";
      if (/^http:\/\//i.test(v)) v = "https://" + v.slice(7);
      if (/^https:\/\//i.test(v)) return v;
      if (SOC[k]) { const h = v.replace(/^@/, "").replace(/[^A-Za-z0-9._-]/g, ""); return h ? SOC[k] + h : ""; }
      return /^[^\s]+\.[^\s]+$/.test(v) ? "https://" + v : v;
    };
    $("#sb").onsubmit = async e => {
      e.preventDefault();
      const links = {}; let bad = false;
      ["menu", "maps", "website", "instagram", "tiktok", "snapchat"].forEach(k => { const v = normLink(k, $("#l-" + k).value); $("#l-" + k).value = v; if (v) { if (!/^https:\/\/[^\s<>"]+$/.test(v)) bad = true; links[k] = v; } });
      if (bad) { $("#sb-err").textContent = "فيه رابط غلط. اكتب الرابط كامل أو اسم الحساب"; return; }
      try { await api.updateBrand($("#s-en").value.trim(), links); S.me = await api.myOrg(); WP.toast("انحفظت صفحة العميل"); $("#sb-err").textContent = ""; }
      catch (er) { $("#sb-err").textContent = WP.errText(er); }
    };
    // الشعار: نصغّره في المتصفح لـ 256 بكسل قبل الحفظ
    async function shrink(file) {
      const url = URL.createObjectURL(file);
      try {
        const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
        const k = Math.min(1, 256 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        let d = c.toDataURL("image/png");
        if (d.length > 190000) { const w = c.toDataURL("image/webp", 0.9); d = w.startsWith("data:image/webp") ? w : c.toDataURL("image/jpeg", 0.88); }
        return d;
      } finally { URL.revokeObjectURL(url); }
    }
    const showLogo = d => { $("#lg-img").src = d || ""; $("#lg-img").classList.toggle("hide", !d); $("#lg-none").classList.toggle("hide", !!d); $("#lg-del").classList.toggle("hide", !d); };
    $("#lg-file").onchange = async () => {
      const f = $("#lg-file").files[0]; $("#lg-file").value = ""; if (!f) return;
      if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { $("#sb-err").textContent = "الصيغة لازم تكون PNG أو JPG"; return; }
      try { const d = await shrink(f); await api.setLogo(d); showLogo(d); S.me = await api.myOrg(); WP.toast("انحفظ الشعار"); $("#sb-err").textContent = ""; }
      catch (er) { $("#sb-err").textContent = WP.errText(er); }
    };
    $("#lg-del").onclick = async () => {
      try { await api.setLogo(null); showLogo(null); S.me = await api.myOrg(); WP.toast("انحذف الشعار"); }
      catch (er) { $("#sb-err").textContent = WP.errText(er); }
    };
    let snd = o.alert_sound || "pager", lng = o.lang_default || "ar";
    $$("[data-snd]").forEach(b => b.onclick = () => { snd = b.dataset.snd; $$("[data-snd]").forEach(x => x.setAttribute("aria-checked", String(x === b))); WP.sound.unlock(); WP.sound.test(snd === "pager" ? null : snd); });
    $$("[data-lng]").forEach(b => b.onclick = () => { lng = b.dataset.lng; $$("[data-lng]").forEach(x => x.setAttribute("aria-pressed", String(x === b))); });
    $("#sp").onsubmit = async e => {
      e.preventDefault();
      try { await api.updatePrefs({ alert_sound: snd, lang_default: lng, rate_on: $("#p-rate").checked }); S.me = await api.myOrg(); WP.toast("انحفظت إعدادات التنبيه"); $("#sp-err").textContent = ""; }
      catch (er) { $("#sp-err").textContent = WP.errText(er); }
    };
    let color = o.color;
    $$("[data-color]").forEach(b => b.onclick = () => { color = b.dataset.color; $$("[data-color]").forEach(x => x.setAttribute("aria-pressed", String(x === b))); });
    $("#st").onsubmit = async e => {
      e.preventDefault();
      const g = $("#s-google").value.trim();
      if (g && !/^https:\/\//.test(g)) { $("#s-err").textContent = "الرابط لازم يبدأ بـ https://"; return; }
      const f = { name: $("#s-name").value.trim(), color, google_url: g, rate_min: +$("#s-min").value, alert_title: $("#s-title").value.trim(), alert_body: $("#s-body").value.trim() };
      try { await api.updateOrg(f); S.me = await api.myOrg(); $("#org-name").textContent = S.me.org.name; WP.toast("انحفظت الإعدادات"); $("#s-err").textContent = ""; }
      catch (er) { $("#s-err").textContent = WP.errText(er); }
    };
  }

  api.onAuth(ses => { if (!ses && S.me) location.reload(); });
  boot().catch(() => screen("auth"));
})();
