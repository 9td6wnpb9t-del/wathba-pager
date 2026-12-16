/* تَساق: قبل الرسم. نفعّل حركة الظهور فقط لو المستخدم ما طلب تقليل الحركة،
   ولو تعطّل home.js لأي سبب يرجع المحتوى ظاهرًا بعد ثانيتين ونص. */
(function (d) {
  var h = d.documentElement;
  if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  h.classList.add("m");
  setTimeout(function () { if (!h.classList.contains("ready")) h.classList.remove("m"); }, 2500);
})(document);
