/* صفحة كود الفرع: العميل يكتب رقم طلبه ويروح لصفحة طلبه */
(async function () {
  "use strict";
  const { $ } = WP;
  const code = ((location.pathname.match(/\/b\/([A-Za-z0-9]{4,10})/) || [])[1] || new URLSearchParams(location.search).get("c") || "").toUpperCase();
  const api = await WP.init();
  try {
    const b = await api.getBranch(code);
    if (!b) { $("#venue").textContent = ""; $("#e").textContent = "الكود غير صحيح. اسأل الكاشير."; $("#go").disabled = true; return; }
    $("#venue").textContent = b.org;
  } catch (e) { $("#e").textContent = WP.errText(e); }
  $("#n").focus();
  $("#n").addEventListener("input", () => { $("#n").value = $("#n").value.replace(/[^0-9٠-٩]/g, "").replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)); $("#e").textContent = ""; });
  $("#f").onsubmit = async ev => {
    ev.preventDefault();
    const n = $("#n").value.trim();
    if (!n) { $("#e").textContent = "اكتب رقم الطلب"; $("#n").focus(); return; }
    $("#go").disabled = true;
    try {
      const t = await api.claim(code, n);
      if (!t) { $("#e").textContent = "ما لقينا طلب بهذا الرقم. تأكد من الرقم أو انتظر ثواني وجرّب."; $("#go").disabled = false; return; }
      WP.sound.unlock(); // نفتح الصوت من الحين بما إن العميل ضغط
      location.replace("/o/" + t + (WP.mode === "demo" ? "?demo=1" : ""));
    } catch (e) { $("#e").textContent = WP.errText(e); $("#go").disabled = false; }
  };
})();
