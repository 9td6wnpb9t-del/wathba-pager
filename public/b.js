/* صفحة كود الفرع: العميل يكتب رقم طلبه ويروح لصفحة طلبه */
(async function () {
  "use strict";
  const { $ } = WP;
  const T = I18N.t;
  I18N.apply(); I18N.bindToggle($(".lang"));
  let br = null, errKey = null;
  const setErr = k => { errKey = k; $("#e").textContent = k ? T(k) : ""; };
  const paint = () => { if (!br) return; $("#venue").textContent = (I18N.lang === "en" && br.name_en) || br.org; $("#branch").textContent = br.branch || ""; };
  I18N.onChange(() => { paint(); if (errKey) setErr(errKey); });
  const code = ((location.pathname.match(/\/b\/([A-Za-z0-9]{4,10})/) || [])[1] || new URLSearchParams(location.search).get("c") || "").toUpperCase();
  const api = await WP.init();
  try {
    const b = await api.getBranch(code);
    if (!b) { $("#venue").textContent = ""; setErr("b_badcode"); $("#go").disabled = true; return; }
    br = b; if (b.lang_default) I18N.useDefault(b.lang_default); paint();
    if (b.logo && /^data:image\/(png|jpeg|webp);base64,/.test(b.logo)) { $("#logo").src = b.logo; $("#logo").classList.remove("hide"); }
  } catch (e) { $("#e").textContent = WP.errText(e); }
  $("#n").focus();
  $("#n").addEventListener("input", () => { $("#n").value = $("#n").value.replace(/[^0-9٠-٩]/g, "").replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)); setErr(null); });
  $("#f").onsubmit = async ev => {
    ev.preventDefault();
    const n = $("#n").value.trim();
    if (!n) { setErr("b_empty"); $("#n").focus(); return; }
    $("#go").disabled = true;
    try {
      const t = await api.claim(code, n);
      if (!t) { setErr("b_notfound"); $("#go").disabled = false; return; }
      WP.sound.unlock(); // نفتح الصوت من الحين بما إن العميل ضغط
      location.replace("/o/" + t + (WP.mode === "demo" ? "?demo=1" : ""));
    } catch (e) { $("#e").textContent = WP.errText(e); $("#go").disabled = false; }
  };
})();
