/* شاشة العميل (آيباد عند الكاشير): كل طلب ينضاف يطلع له كود يمسحه العميل ويفتح طلبه على جواله */
(async function () {
  "use strict";
  const { $ } = WP;
  const token = (location.pathname.match(/\/c\/([A-Za-z0-9_-]{8,40})/) || [])[1] || new URLSearchParams(location.search).get("t");
  const api = await WP.init();
  let shown = null, doneUntil = 0;
  const view = id => ["idle", "order", "done"].forEach(v => $("#v-" + v).classList.toggle("hide", v !== id));

  function drawQR(text) {
    if (typeof window.qrcode !== "function") { $("#qr").innerHTML = '<span style="font-size:15px">افتح: ' + WP.esc(text) + "</span>"; return; }
    const q = window.qrcode(0, "M"); q.addData(text); q.make();
    $("#qr").innerHTML = q.createSvgTag({ cellSize: 8, margin: 0, scalable: true });
  }

  async function load() {
    try {
      const d = await api.getCounter(token);
      $("#conn").classList.add("hide");
      if (!d) { ["idle", "order", "done"].forEach(v => $("#v-" + v).classList.add("hide")); $("#bad").classList.remove("hide"); return; }
      $("#bad").classList.add("hide");
      $("#venue").textContent = d.org;
      const o = d.order;
      if (o) {
        if (!shown || shown.token !== o.token) {
          shown = o;
          $("#num").textContent = o.label; $("#num").classList.toggle("txt", String(o.label).length > 4);
          drawQR(location.origin + "/o/" + o.token + (WP.mode === "demo" ? "?demo=1" : ""));
        }
        doneUntil = 0; view("order");
      } else if (shown) {
        // الطلب اللي كان معروض انمسح: نعرض «تمام» شوي وبعدين نرجع للانتظار
        shown = null; doneUntil = Date.now() + 3500; view("done");
      } else if (Date.now() > doneUntil) view("idle");
    } catch (e) { $("#conn").classList.remove("hide"); }
  }
  if (!token) { ["idle", "order", "done"].forEach(v => $("#v-" + v).classList.add("hide")); $("#bad").classList.remove("hide"); return; }
  WP.keepAwake();
  document.addEventListener("click", () => WP.keepAwake(), { once: true });
  load(); setInterval(load, 1500);
  const ping = () => api.pingScreen && api.pingScreen(token, "counter").catch(() => {});
  ping(); setInterval(ping, 60000);
})();
