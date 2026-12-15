/* TASAQ PAGER — النواة المشتركة: الإعدادات، الاتصال بقاعدة البيانات، الصوت، أدوات صغيرة
   وضعان: Supabase الحقيقي، أو "تجريبي" يحفظ في المتصفح (لما الإعدادات غير موجودة أو ?demo=1) */
(function () {
  "use strict";
  const W = window.WP = {};

  // ---------- أدوات ----------
  W.$ = (s, r) => (r || document).querySelector(s);
  W.$$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  W.esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  W.mins = (from, to) => Math.max(0, Math.floor(((to ? new Date(to) : new Date()) - new Date(from)) / 60000));
  W.ago = from => { const m = W.mins(from); return m < 1 ? "الآن" : m + " د"; };
  W.mmss = secs => { secs = Math.round(secs || 0); return Math.floor(secs / 60) + ":" + String(secs % 60).padStart(2, "0"); };
  W.label = o => o.number || o.name || "";
  W.toast = (text, action, onAction, ms) => {
    W.$$(".toast").forEach(t => t.remove());
    const t = document.createElement("div");
    t.className = "toast"; t.setAttribute("role", "status");
    t.innerHTML = "<span>" + W.esc(text) + "</span>" + (action ? "<button type='button'>" + W.esc(action) + "</button>" : "");
    document.body.appendChild(t);
    const bye = () => { if (!t.isConnected) return; t.classList.add("out"); setTimeout(() => t.remove(), 220); };
    if (action) t.querySelector("button").onclick = () => { bye(); onAction && onAction(); };
    setTimeout(bye, ms || 6000);
  };
  W.errText = e => {
    const m = String((e && (e.message || e.error_description || e.msg)) || e || "");
    if (window.I18N && I18N.lang === "en") return /Failed to fetch|NetworkError|network/i.test(m) ? I18N.t("net") : I18N.t("err");
    if (/code_invalid/.test(m)) return "كود التفعيل غير صحيح. تأكد منه وجرّب مرة ثانية";
    if (/code_used/.test(m)) return "هذا الكود مستخدم للبيجر من قبل";
    if (/code_wrong_system/.test(m)) return "هذا الكود ما يشمل البيجر";
    if (/code_expired/.test(m)) return "انتهت صلاحية هذا الكود";
    if (/code_canceled/.test(m)) return "هذا الكود ملغي";
    if (/code_suspended/.test(m)) return "هذا الكود موقوف مؤقتاً";
    if (/code_rate/.test(m)) return "محاولات كثيرة بكود غير صحيح. انتظر ربع ساعة وجرّب";
    if (/already_member|already_linked/.test(m)) return "حسابك مربوط بمحل من قبل";
    if (/invite_invalid/.test(m)) return "كود الدعوة غير صحيح أو انتهى. اطلب كود جديد من صاحب المحل";
    if (/too_many/.test(m)) return "عندك دعوات كثيرة ما انستخدمت. احذف القديمة أول";
    if (/bad_role/.test(m)) return "ما تقدر تغيّر هذي الصلاحية";
    if (/Could not find the function|PGRST202|does not exist/i.test(m)) return "هذي الميزة تحتاج تحديث قاعدة البيانات أول";
    if (/duplicate_active/.test(m)) return "هذا الرقم موجود في الطلبات الحالية";
    if (/too_soon/.test(m)) return "انتظر ثواني قبل النداء مرة ثانية";
    if (/confirm_email|Email not confirmed|email_not_confirmed/i.test(m)) return "أكّد إيميلك من الرسالة اللي وصلتك، وبعدها سجّل دخول";
    if (/Invalid login|invalid_credentials/i.test(m)) return "البريد أو كلمة السر غير صحيحة";
    if (/already registered|already_exists/i.test(m)) return "هذا البريد مسجل، سجّل دخول";
    if (/Password should be|weak_password/i.test(m)) return "كلمة السر قصيرة (8 أحرف على الأقل)";
    if (/forbidden/.test(m)) return "ما عندك صلاحية";
    if (/bad_link/.test(m)) return "فيه رابط غلط. كل رابط لازم يبدأ بـ https://";
    if (/orgs_logo_fmt|value too long/.test(m)) return "الشعار كبير أو صيغته غير مدعومة";
    if (/Failed to fetch|NetworkError|network/i.test(m)) return "انقطع الاتصال، جرّب مرة ثانية";
    return "صار خطأ، جرّب مرة ثانية";
  };

  // ---------- الصوت والاهتزاز ----------
  // نغمة بيجر قوية: 4 نبضات حادة ثم 4 أعلى، وتتكرر. تشتغل حتى لو الآيفون على الصامت (Safari 16.4+)
  let ctx = null, master = null, loopTimer = null;
  const setup = () => {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (!master) {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10; comp.knee.value = 0; comp.ratio.value = 12; comp.attack.value = 0.002; comp.release.value = 0.1;
      master = ctx.createGain(); master.gain.value = 1.0;
      master.connect(comp).connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
  };
  const note = (f, at, d, vol, type) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || "square"; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.004);
    g.gain.setValueAtTime(vol, at + d - 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + d);
    o.connect(g).connect(master); o.start(at); o.stop(at + d + 0.02);
  };
  W.sound = {
    unlock() {
      try {
        if (navigator.audioSession) navigator.audioSession.type = "playback"; // يتجاهل زر الصامت في الآيفون
        setup();
        const o = ctx.createOscillator(), g = ctx.createGain(); g.gain.value = 0.0001;
        o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.05);
        return true;
      } catch (e) { return false; }
    },
    ready() { return !!ctx && ctx.state === "running"; },
    beep(kind) {
      if (!ctx) return;
      setup();
      const t0 = ctx.currentTime + 0.03;
      if (kind === "soft") { note(880, t0, 0.12, 0.35, "sine"); note(1175, t0 + 0.16, 0.16, 0.35, "sine"); return 0.4; }
      if (kind === "kitchen") { note(660, t0, 0.16, 0.85, "triangle"); note(880, t0 + 0.2, 0.16, 0.85, "triangle"); note(1175, t0 + 0.4, 0.3, 0.85, "triangle"); return 0.75; }
      if (kind === "chime") { note(784, t0, 0.18, 0.6, "sine"); note(1047, t0 + 0.2, 0.3, 0.6, "sine"); return 0.55; }
      // أصوات تنبيه العميل اللي يختارها المحل
      if (kind === "marimba") { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => note(f, t0 + i * 0.13, 0.12, 0.9, "sine")); return 0.9; }
      if (kind === "crystal") { [1568, 2093, 2637, 2093, 2637, 3136].forEach((f, i) => note(f, t0 + i * 0.11, 0.1, 0.7, "triangle")); return 0.8; }
      if (kind === "classic") { for (let i = 0; i < 2; i++) { const a = t0 + i * 0.55; for (let k = 0; k < 8; k++) { note(440, a + k * 0.05, 0.045, 0.6, "square"); note(480, a + k * 0.05, 0.045, 0.4, "square"); } } return 1.05; }
      // النغمة القوية
      for (let i = 0; i < 4; i++) note(2100, t0 + i * 0.12, 0.07, 0.9);
      for (let i = 0; i < 4; i++) note(2700, t0 + 0.56 + i * 0.12, 0.07, 0.9);
      return 1.05;
    },
    ring(kind) {
      this.stop();
      const k = ["marimba", "crystal", "classic"].includes(kind) ? kind : "ring";
      const once = () => {
        this.beep(k);
        try { navigator.vibrate && navigator.vibrate([600, 150, 600, 150, 900]); } catch (e) {}
      };
      once(); loopTimer = setInterval(once, 1600);
    },
    test(kind) { // تجربة قصيرة لما العميل يفعّل التنبيه
      this.beep(["marimba", "crystal", "classic"].includes(kind) ? kind : "ring");
      try { navigator.vibrate && navigator.vibrate(300); } catch (e) {}
    },
    stop() { if (loopTimer) clearInterval(loopTimer); loopTimer = null; try { navigator.vibrate && navigator.vibrate(0); } catch (e) {} }
  };

  // إبقاء الشاشة شغالة (إن دعمها الجهاز)
  let lock = null;
  W.keepAwake = async () => { try { if ("wakeLock" in navigator) { lock = await navigator.wakeLock.request("screen"); } } catch (e) {} };
  document.addEventListener("visibilitychange", () => { if (lock && document.visibilityState === "visible") W.keepAwake(); });

  // ---------- الاتصال ----------
  let readyP = null;
  W.init = () => readyP || (readyP = (async () => {
    // التجربة فقط لما يكون الرابط فيه ?demo=1 (ما ينحفظ في المتصفح)
    const demo = /[?&]demo=1/.test(location.search);
    try { sessionStorage.removeItem("wp_demo"); } catch (e) {}
    if (demo) {
      W.mode = "demo"; W.cfg = {}; W.api = demoApi();
      const b = document.createElement("div"); b.className = "demo-badge"; b.textContent = "وضع تجريبي: البيانات في هذا المتصفح فقط";
      if (document.body) document.body.appendChild(b); else document.addEventListener("DOMContentLoaded", () => document.body.appendChild(b));
      return W.api;
    }
    let cfg = null;
    for (let i = 0; i < 3 && !cfg; i++) {
      try { const r = await fetch("/api/config", { cache: "no-store" }); if (r.ok) cfg = await r.json(); } catch (e) {}
      if (!cfg) await new Promise(r => setTimeout(r, 800));
    }
    if (!cfg || !cfg.url || !cfg.anonKey || !window.supabase) {
      const show = () => { document.body.innerHTML = '<div style="min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center;font-family:var(--f-body)"><h1 style="margin:0;font-size:26px">ما قدرنا نتصل بالنظام</h1><p style="margin:0;color:var(--mute)">تأكد من الإنترنت وحدّث الصفحة بعد شوي.</p><button id="wp-reload" style="min-height:48px;padding:0 22px;border:0;border-radius:999px;background:var(--egg);color:var(--cotton);font-size:16px">حدّث الصفحة</button></div>'; document.getElementById("wp-reload").addEventListener("click", () => location.reload()); };
      if (document.body) show(); else document.addEventListener("DOMContentLoaded", show);
      throw new Error("not_configured");
    }
    W.mode = "live"; W.cfg = cfg; W.api = liveApi(cfg);
    return W.api;
  })());

  // ----- Supabase الحقيقي -----
  function liveApi(cfg) {
    const sb = window.supabase.createClient(cfg.url, cfg.anonKey, { auth: { persistSession: true, autoRefreshToken: true } });
    const rpc = async (fn, args) => { const { data, error } = await sb.rpc(fn, args || {}); if (error) throw error; return data; };
    return {
      sb,
      async session() { const { data } = await sb.auth.getSession(); return data.session; },
      onAuth(cb) { sb.auth.onAuthStateChange((_e, s) => cb(s)); },
      async signIn(email, password) { const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw error; },
      async signUp(email, password) {
        const { data, error } = await sb.auth.signUp({ email, password }); if (error) throw error;
        if (!data.session) { const r = await sb.auth.signInWithPassword({ email, password }); if (r.error) throw new Error("confirm_email"); }
      },
      async signOut() { await sb.auth.signOut(); },
      async myOrg() {
        const { data: s } = await sb.auth.getSession(); if (!s.session) return null;
        const { data: m } = await sb.from("members").select("role, org_id").eq("user_id", s.session.user.id).limit(1);
        if (!m || !m.length) return null;
        const [{ data: org }, { data: branches }] = await Promise.all([
          sb.from("orgs").select("*").eq("id", m[0].org_id).single(),
          sb.from("branches").select("*").eq("org_id", m[0].org_id).order("created_at")
        ]);
        return { org, branches: branches || [], role: m[0].role, email: s.session.user.email };
      },
      /* إنشاء المحل صار بكود تفعيل من تَساق: الخادم يتحقق من الكود عند المنصة ثم ينشئ المحل */
      async createOrg(name, branch, code) {
        const { data: s } = await sb.auth.getSession(); if (!s.session) throw new Error("login");
        const r = await fetch("/api/activate", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + s.session.access_token }, body: JSON.stringify({ name, branch, code }) });
        const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "server"); return true;
      },
      addBranch: name => rpc("add_branch", { p_name: name }),
      rotateDisplay: id => rpc("rotate_display", { p_branch: id }),
      updateOrg: f => rpc("update_org", { p_name: f.name, p_color: f.color, p_google: f.google_url, p_rate_min: f.rate_min, p_title: f.alert_title, p_body: f.alert_body }),
      async orders(branchId) {
        const since = new Date(Date.now() - 12 * 3600e3).toISOString();
        const { data, error } = await sb.from("orders").select("id,number,name,status,alert,calls,source,created_at,ready_at,picked_at,coming_at")
          .eq("branch_id", branchId).gte("created_at", since).in("status", ["waiting", "ready", "picked"]).order("created_at", { ascending: true }).limit(300);
        if (error) throw error; return data || [];
      },
      subscribe(branchId, cb) {
        const ch = sb.channel("orders-" + branchId)
          .on("postgres_changes", { event: "*", schema: "public", table: "orders", filter: "branch_id=eq." + branchId }, () => cb("change"))
          .subscribe(st => cb(st === "SUBSCRIBED" ? "online" : (st === "CLOSED" || st === "CHANNEL_ERROR" || st === "TIMED_OUT") ? "offline" : "pending"));
        return () => sb.removeChannel(ch);
      },
      addOrder: (branchId, number, name) => rpc("add_order", { p_branch: branchId, p_number: number || null, p_name: name || null, p_source: "manual" }),
      setStatus: (id, status) => rpc("set_status", { p_order: id, p_status: status }),
      recall: id => rpc("recall", { p_order: id }),
      async notify(id) {
        try {
          const { data } = await sb.auth.getSession();
          await fetch("/api/notify", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + data.session.access_token }, body: JSON.stringify({ order_id: id }) });
        } catch (e) {}
      },
      stats: (branchId, days) => rpc("stats", { p_branch: branchId, p_days: days }),
      // عام
      getOrder: token => rpc("get_order", { p_token: token }),
      getBranch: code => rpc("get_branch", { p_code: code }),
      getBrand: token => rpc("get_brand", { p_token: token }),
      updateBrand: (nameEn, links) => rpc("update_brand", { p_name_en: nameEn || null, p_links: links || {} }),
      setLogo: logo => rpc("set_logo", { p_logo: logo || null }),
      claim: (code, number) => rpc("claim_order", { p_code: code, p_number: number }),
      ack: (token, state) => rpc("ack", { p_token: token, p_state: state }),
      rate: (token, stars, note) => rpc("rate_order", { p_token: token, p_stars: stars, p_note: note || null }),
      savePush: (token, s) => rpc("save_push", { p_token: token, p_endpoint: s.endpoint, p_p256dh: s.keys.p256dh, p_auth: s.keys.auth }),
      getDisplay: token => rpc("get_display", { p_token: token }),
      getCounter: token => rpc("get_counter", { p_token: token }),
      // نسجّل جهاز العميل ونوع جواله؛ لو قاعدة البيانات ما تحدّثت بعد نرجع للطريقة القديمة
      async openOrder(token, device, platform) {
        try { return await rpc("open_order", { p_token: token, p_device: device || null, p_platform: platform || "other" }); }
        catch (e) { return rpc("open_order", { p_token: token }); }
      },
      statsMore: (branchId, days) => rpc("stats_more", { p_branch: branchId, p_days: days }),
      ordersList: (branchId, days, offset, status) => rpc("orders_list", { p_branch: branchId, p_days: days, p_offset: offset || 0, p_status: status || null }),
      updatePrefs: f => rpc("update_prefs", { p_sound: f.alert_sound, p_lang: f.lang_default, p_rate_on: f.rate_on }),
      touch: () => rpc("touch_member"),
      team: () => rpc("team_list"),
      createInvite: role => rpc("create_invite", { p_role: role }),
      cancelInvite: code => rpc("cancel_invite", { p_code: code }),
      joinInvite: code => rpc("join_invite", { p_code: code }),
      setRole: (user, role) => rpc("set_member_role", { p_user: user, p_role: role }),
      removeMember: user => rpc("remove_member", { p_user: user }),
      pingScreen: (token, kind) => rpc("ping_screen", { p_token: token, p_kind: kind })
    };
  }

  // ----- الوضع التجريبي (نفس منطق قاعدة البيانات، محفوظ في المتصفح ومشترك بين التبويبات) -----
  function demoApi() {
    const KEY = "wp_demo_db_v1", bc = "BroadcastChannel" in window ? new BroadcastChannel("wp_demo") : null;
    const listeners = new Set();
    const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now());
    const tok = () => Array.from(crypto.getRandomValues(new Uint8Array(18))).map(b => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"[b % 64]).join("");
    const now = () => new Date().toISOString();
    const seed = () => {
      const org = { id: uid(), name: "مقهى تجريبي", color: "#FF6420", google_url: "https://maps.google.com", rate_min: 4, alert_title: null, alert_body: null, name_en: null, logo: null, links: {} };
      const br = { id: uid(), org_id: org.id, name: "الفرع الرئيسي", code: "DEMO42", display_token: "demo-display", next_number: 101 };
      return { v: 1, user: null, org, branches: [br], orders: [], events: [], ratings: [] };
    };
    const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || seed(); } catch (e) { return seed(); } };
    const save = db => { localStorage.setItem(KEY, JSON.stringify(db)); bc && bc.postMessage("x"); listeners.forEach(f => f("change")); };
    const fire = () => listeners.forEach(f => f("change"));
    bc && (bc.onmessage = fire);
    window.addEventListener("storage", e => { if (e.key === KEY) fire(); });
    const tx = fn => { const db = load(); const r = fn(db); save(db); return Promise.resolve(r); };
    const get = fn => Promise.resolve(fn(load()));
    const fail = m => Promise.reject(new Error(m));
    const ev = (db, o, kind) => db.events.push({ order_id: o.id, kind, at: now() });
    const rankOf = s => ["sent", "delivered", "seen", "coming"].indexOf(s);
    const fresh = o => Date.now() - new Date(o.created_at) < 12 * 3600e3;
    return {
      async session() { return load().user ? { user: load().user } : null; },
      onAuth() {},
      signIn: email => tx(db => { db.user = { id: "demo", email }; }),
      signUp: email => tx(db => { db.user = { id: "demo", email }; }),
      signOut: () => tx(db => { db.user = null; }),
      myOrg: () => get(db => db.user ? { org: db.org, branches: db.branches, role: "owner", email: db.user.email } : null),
      createOrg: (name, branch) => tx(db => { db.org.name = name; db.branches[0].name = branch || db.branches[0].name; return db.org.id; }),
      addBranch: name => tx(db => { const b = { id: uid(), org_id: db.org.id, name, code: tok().slice(0, 6).toUpperCase().replace(/[-_]/g, "X"), display_token: tok(), next_number: 1 }; db.branches.push(b); return b.id; }),
      rotateDisplay: id => tx(db => { const b = db.branches.find(x => x.id === id); b.display_token = tok(); return b.display_token; }),
      updateOrg: f => tx(db => { Object.assign(db.org, { name: f.name || db.org.name, color: f.color || db.org.color, google_url: f.google_url || null, rate_min: f.rate_min || db.org.rate_min, alert_title: f.alert_title || null, alert_body: f.alert_body || null }); }),
      orders: branchId => get(db => db.orders.filter(o => o.branch_id === branchId && fresh(o) && o.status !== "cancelled").sort((a, b) => a.created_at < b.created_at ? -1 : 1)),
      subscribe(_b, cb) { listeners.add(cb); setTimeout(() => cb("online"), 50); return () => listeners.delete(cb); },
      addOrder(branchId, number, name) {
        const db = load(); const b = db.branches.find(x => x.id === branchId);
        let num = (number || "").trim() || null; const nm = (name || "").trim() || null; let src = "manual";
        if (!num && !nm) { num = String(b.next_number); b.next_number = b.next_number >= 999 ? 1 : b.next_number + 1; src = "auto"; }
        if (num && db.orders.some(o => o.branch_id === branchId && o.number === num && (o.status === "waiting" || o.status === "ready"))) return fail("duplicate_active");
        const o = { id: uid(), org_id: db.org.id, branch_id: branchId, number: num, name: nm, token: tok(), status: "waiting", alert: null, calls: 0, source: src, created_at: now(), ready_at: null, picked_at: null, coming_at: null };
        db.orders.push(o); ev(db, o, "created"); save(db); return Promise.resolve(o);
      },
      setStatus: (id, st) => tx(db => {
        const o = db.orders.find(x => x.id === id);
        if (st === "ready") { if (o.status === "ready") return o; Object.assign(o, { status: "ready", ready_at: now(), alert: "sent", calls: o.calls + 1 }); }
        else if (st === "picked") Object.assign(o, { status: "picked", picked_at: now() });
        else if (st === "cancelled") o.status = "cancelled";
        else if (st === "unpick") { if (o.status === "picked") Object.assign(o, { status: "ready", picked_at: null }); }
        else if (st === "waiting") Object.assign(o, { status: "waiting", ready_at: null, picked_at: null, alert: null, coming_at: null, calls: Math.max(0, o.calls - 1) });
        ev(db, o, "status:" + st); return o;
      }),
      recall(id) {
        const db = load(); const o = db.orders.find(x => x.id === id);
        const last = db.events.filter(e => e.order_id === id && (e.kind === "status:ready" || e.kind === "recall")).map(e => e.at).sort().pop();
        if (last && Date.now() - new Date(last) < 10000) return fail("too_soon");
        Object.assign(o, { calls: o.calls + 1, alert: "sent", coming_at: null }); ev(db, o, "recall"); save(db); return Promise.resolve(o);
      },
      notify: () => Promise.resolve(),
      stats: (branchId, days) => get(db => {
        const from = Date.now() - days * 864e5;
        const o = db.orders.filter(x => x.branch_id === branchId && new Date(x.created_at) >= from && x.status !== "cancelled");
        const avg = a => a.length ? Math.round(a.reduce((s, v) => s + v, 0) / a.length) : 0;
        const daily = {}; const heat = {};
        o.forEach(x => { const d = new Date(x.created_at); const k = d.toISOString().slice(0, 10); daily[k] = (daily[k] || 0) + 1; const hk = d.getDay() + "-" + d.getHours(); heat[hk] = (heat[hk] || 0) + 1; });
        const rs = db.ratings.filter(r => o.some(x => x.id === r.order_id));
        return {
          orders: o.length,
          avg_prep: avg(o.filter(x => x.ready_at).map(x => (new Date(x.ready_at) - new Date(x.created_at)) / 1000)),
          avg_pickup: avg(o.filter(x => x.ready_at && x.picked_at).map(x => (new Date(x.picked_at) - new Date(x.ready_at)) / 1000)),
          not_picked: o.filter(x => x.status === "ready" && Date.now() - new Date(x.ready_at) > 15 * 60e3).length,
          funnel: { sent: o.filter(x => x.alert).length, delivered: o.filter(x => rankOf(x.alert) >= 1).length, seen: o.filter(x => rankOf(x.alert) >= 2).length, coming: o.filter(x => x.alert === "coming").length },
          daily: Object.keys(daily).sort().map(d => ({ d, n: daily[d] })),
          heat: Object.keys(heat).map(k => ({ dow: +k.split("-")[0], h: +k.split("-")[1], n: heat[k] })),
          rating_avg: rs.length ? Math.round(rs.reduce((s, r) => s + r.stars, 0) / rs.length * 10) / 10 : null,
          rating_n: rs.length
        };
      }),
      getOrder: token => get(db => {
        const o = db.orders.find(x => x.token === token); if (!o) return null;
        const b = db.branches.find(x => x.id === o.branch_id);
        return { number: o.number, name: o.name, status: o.status, alert: o.alert, calls: o.calls, created_at: o.created_at, ready_at: o.ready_at, org: db.org.name, color: db.org.color, branch: b.name, google_url: db.org.google_url, rate_min: db.org.rate_min, alert_sound: db.org.alert_sound || "pager", lang_default: db.org.lang_default || "ar", rate_on: db.org.rate_on !== false, rated: db.ratings.some(r => r.order_id === o.id) };
      }),
      getBranch: code => get(db => { const b = db.branches.find(x => x.code === String(code).toUpperCase()); return b ? { org: db.org.name, branch: b.name, color: db.org.color, logo: db.org.logo || null, name_en: db.org.name_en || null, lang_default: db.org.lang_default || "ar" } : null; }),
      getBrand: token => get(db => { const o = db.orders.find(x => x.token === token); if (!o) return null; const L = Object.assign({}, db.org.links || {}); if (!L.maps && db.org.google_url) L.maps = db.org.google_url; return { logo: db.org.logo || null, name_en: db.org.name_en || null, links: L }; }),
      updateBrand: (nameEn, links) => tx(db => { const out = {}; ["menu", "maps", "website", "instagram", "tiktok", "snapchat"].forEach(k => { const v = String((links || {})[k] || "").trim(); if (v) { if (!/^https:\/\/[^\s<>"]+$/.test(v)) throw new Error("bad_link"); out[k] = v; } }); db.org.name_en = (nameEn || "").trim() || null; db.org.links = out; }),
      setLogo: logo => tx(db => { db.org.logo = logo || null; }),
      claim: (code, number) => tx(db => {
        const b = db.branches.find(x => x.code === String(code).toUpperCase()); if (!b) return null;
        const o = db.orders.filter(x => x.branch_id === b.id && x.number === String(number).trim() && (x.status === "waiting" || x.status === "ready") && fresh(x)).pop();
        if (!o) return null; o.claimed = true; return o.token;
      }),
      ack: (token, state) => tx(db => {
        const o = db.orders.find(x => x.token === token); if (!o || o.status !== "ready") return;
        if (rankOf(state) <= rankOf(o.alert)) return;
        o.alert = state; if (state === "coming") o.coming_at = now(); ev(db, o, "ack:" + state);
      }),
      rate: (token, stars, note) => tx(db => { const o = db.orders.find(x => x.token === token); if (o && !db.ratings.some(r => r.order_id === o.id)) db.ratings.push({ order_id: o.id, stars, note, at: now() }); }),
      savePush: () => Promise.resolve(),
      getDisplay: token => get(db => {
        const b = db.branches.find(x => x.display_token === token); if (!b) return null;
        const os = db.orders.filter(x => x.branch_id === b.id && fresh(x));
        return {
          org: db.org.name, branch: b.name, color: db.org.color,
          ready: os.filter(x => x.status === "ready").sort((a, c) => a.ready_at < c.ready_at ? 1 : -1).slice(0, 9).map(x => ({ label: x.number || x.name, ready_at: x.ready_at, id: x.id })),
          prep: os.filter(x => x.status === "waiting").slice(0, 8).map(x => ({ label: x.number || x.name, created_at: x.created_at }))
        };
      }),
      getCounter: token => get(db => {
        const b = db.branches.find(x => x.display_token === token); if (!b) return null;
        const last = db.orders.filter(x => x.branch_id === b.id && Date.now() - new Date(x.created_at) < 5 * 60e3).sort((a, c) => a.created_at < c.created_at ? 1 : -1)[0];
        const ok = last && !last.claimed && (last.status === "waiting" || last.status === "ready");
        return { org: db.org.name, branch: b.name, color: db.org.color, order: ok ? { label: last.number || last.name, token: last.token, created_at: last.created_at } : null };
      }),
      openOrder: (token, device, platform) => tx(db => { const o = db.orders.find(x => x.token === token); if (o) { o.claimed = true; o.device = o.device || device || null; o.platform = o.platform || platform || null; } }),
      statsMore: (branchId, days) => get(db => {
        const now_ = Date.now(), from = now_ - days * 864e5, prevFrom = now_ - 2 * days * 864e5;
        const inB = x => x.branch_id === branchId;
        const o = db.orders.filter(x => inB(x) && new Date(x.created_at) >= from && x.status !== "cancelled");
        const p = db.orders.filter(x => inB(x) && new Date(x.created_at) >= prevFrom && new Date(x.created_at) < from && x.status !== "cancelled");
        const avg = a => a.length ? Math.round(a.reduce((s, v) => s + v, 0) / a.length) : 0;
        const prep = a => avg(a.filter(x => x.ready_at).map(x => (new Date(x.ready_at) - new Date(x.created_at)) / 1000));
        const pick = a => avg(a.filter(x => x.ready_at && x.picked_at).map(x => (new Date(x.picked_at) - new Date(x.ready_at)) / 1000));
        const rs = db.ratings.filter(r => o.some(x => x.id === r.order_id));
        const dist = {}; [1, 2, 3, 4, 5].forEach(n => { dist[n] = rs.filter(r => r.stars === n).length; });
        const hours = {}; o.filter(x => x.ready_at).forEach(x => { const h = new Date(x.created_at).getHours(); (hours[h] = hours[h] || []).push((new Date(x.ready_at) - new Date(x.created_at)) / 1000); });
        const devs = {}; o.filter(x => x.device).forEach(x => { devs[x.device] = devs[x.device] || { n: 0, last: x.created_at }; devs[x.device].n++; if (x.created_at > devs[x.device].last) devs[x.device].last = x.created_at; });
        const ret = Object.keys(devs).filter(d => db.orders.filter(x => x.device === d).length > 1).length;
        return {
          prev: { orders: p.length, avg_prep: prep(p), avg_pickup: pick(p), customers: new Set(p.filter(x => x.device).map(x => x.device)).size },
          cancelled: db.orders.filter(x => inB(x) && new Date(x.created_at) >= from && x.status === "cancelled").length,
          google_n: db.org.google_url ? rs.filter(r => r.stars >= db.org.rate_min).length : 0,
          rating_dist: dist,
          prep_by_hour: Object.keys(hours).map(h => ({ h: +h, s: avg(hours[h]) })),
          platform: { ios: o.filter(x => x.platform === "ios").length, ios_push: 0, android: o.filter(x => x.platform === "android").length, other: o.filter(x => x.platform === "other").length },
          scanned: o.filter(x => x.device).length,
          customers: { total: Object.keys(devs).length, returning: ret, visits: o.filter(x => x.device).length, avg_gap_days: null, weekly: [], top: Object.values(devs).sort((a, b) => b.n - a.n).slice(0, 10).map(d => ({ visits: d.n, last: d.last })) }
        };
      }),
      ordersList: (branchId, days, offset, status) => get(db => {
        const from = Date.now() - days * 864e5;
        return db.orders.filter(x => x.branch_id === branchId && new Date(x.created_at) >= from)
          .filter(x => !status || (status === "cancelled" ? x.status === "cancelled" : db.ratings.some(r => r.order_id === x.id)))
          .sort((a, b) => a.created_at < b.created_at ? 1 : -1).slice(offset || 0, (offset || 0) + 20)
          .map(x => { const r = db.ratings.find(q => q.order_id === x.id); return { label: x.number || x.name, status: x.status, alert: x.alert, created_at: x.created_at, ready_at: x.ready_at, picked_at: x.picked_at, stars: r ? r.stars : null, note: r ? r.note : null }; });
      }),
      updatePrefs: f => tx(db => { Object.assign(db.org, { alert_sound: f.alert_sound || db.org.alert_sound, lang_default: f.lang_default || db.org.lang_default, rate_on: f.rate_on != null ? f.rate_on : db.org.rate_on }); }),
      touch: () => Promise.resolve(),
      team: () => get(db => ({
        members: [{ user_id: "demo", email: db.user ? db.user.email : "", role: "owner", last_seen: now(), me: true }],
        invites: (db.invites || []).filter(i => new Date(i.expires_at) > Date.now()),
        screens: db.branches.map(b => ({ branch: b.name, counter_seen: b.counter_seen || null, display_seen: b.display_seen || null }))
      })),
      createInvite: role => tx(db => { const code = tok().slice(0, 8).toUpperCase().replace(/[-_]/g, "X"); (db.invites = db.invites || []).unshift({ code, role, expires_at: new Date(Date.now() + 7 * 864e5).toISOString() }); return code; }),
      cancelInvite: code => tx(db => { db.invites = (db.invites || []).filter(i => i.code !== code); }),
      joinInvite: () => fail("invite_invalid"),
      setRole: () => Promise.resolve(),
      removeMember: () => Promise.resolve(),
      pingScreen: (token, kind) => tx(db => { const b = db.branches.find(x => x.display_token === token); if (b) b[kind + "_seen"] = now(); }),
      _reset() { localStorage.removeItem(KEY); fire(); }
    };
  }
})();
