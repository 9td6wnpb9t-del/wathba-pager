/* تجهيز قبل الرسم: نعلّم الصفحة إن الحركة بتشتغل، ولو تعطلت تطلع المحتويات بعد ثانيتين */
(function (d) {
  var h = d.documentElement;
  if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  h.classList.add("js");
  setTimeout(function () { if (!h.classList.contains("ready")) h.classList.add("safe"); }, 2200);
})(document);
