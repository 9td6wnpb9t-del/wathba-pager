/* شاشة الانتظار (تلفزيون): تعرض الأرقام الجاهزة وتناديها بصوت */
(async function () {
  "use strict";
  const { $, esc } = WP;
  const token = (location.pathname.match(/\/d\/([A-Za-z0-9_-]{8,40})/) || [])[1] || new URLSearchParams(location.search).get("t");
  const api = await WP.init();
  let known = null, voice = false, queue = [], speaking = false;
  const tick = () => { const d = new Date(); $("#clock").textContent = d.getHours().toString().padStart(2, "0") + ":" + d.getMinutes().toString().padStart(2, "0"); };
  tick(); setInterval(tick, 10000);

  $("#start").onclick = () => { WP.sound.unlock(); voice = true; $("#start").remove(); WP.keepAwake(); try { document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); } catch (e) {} };

  function say(label) {
    queue.push(label); if (speaking) return;
    const next = () => {
      const l = queue.shift(); if (l == null) { speaking = false; return; }
      speaking = true; $("#ticker-text").textContent = "طلب رقم " + l + " جاهز، تفضّل الكاونتر";
      if (!voice) { setTimeout(next, 2500); return; }
      WP.sound.beep("chime");
      setTimeout(() => {
        try {
          const u = new SpeechSynthesisUtterance("طلب رقم " + l + "، جاهز");
          u.lang = "ar-SA"; u.rate = 0.9;
          const ar = speechSynthesis.getVoices().find(v => /^ar/i.test(v.lang)); if (ar) u.voice = ar;
          u.onend = () => setTimeout(next, 600); u.onerror = () => setTimeout(next, 600);
          speechSynthesis.speak(u);
        } catch (e) { setTimeout(next, 2000); }
      }, 900);
    };
    next();
  }

  async function load() {
    try {
      const d = await api.getDisplay(token);
      $("#conn .dot").classList.remove("off");
      if (!d) { $("#bad").classList.remove("hide"); return; }
      $("#bad").classList.add("hide");
      $("#venue").textContent = d.org;
      const ids = new Set(d.ready.map(r => r.id + "|" + r.ready_at));
      const fresh = known ? d.ready.filter(r => !known.has(r.id + "|" + r.ready_at)) : [];
      $("#ready").innerHTML = d.ready.map(r => '<div class="t num' + (String(r.label).length > 4 ? " txt" : "") + (fresh.includes(r) ? " new" : "") + '">' + esc(r.label) + "</div>").join("");
      $("#ready-empty").classList.toggle("hide", d.ready.length > 0);
      $("#prep").innerHTML = d.prep.map(p => '<span class="p num">' + esc(p.label) + "</span>").join("");
      fresh.slice().reverse().forEach(r => say(r.label));
      known = ids;
    } catch (e) { $("#conn .dot").classList.add("off"); }
  }
  if (!token) { $("#bad").classList.remove("hide"); return; }
  load(); setInterval(load, 3000);
  const ping = () => token && api.pingScreen && api.pingScreen(token, "display").catch(() => {});
  ping(); setInterval(ping, 60000);
})();
