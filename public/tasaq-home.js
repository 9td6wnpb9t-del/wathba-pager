/* التبويبات: كل تبويب يبدّل الجملة والرابط، ويضيّق الضوء على منتجه (التشغيل دافئ، البيجر بارد، معاً الطيف كامل) */
(function(){
  var cmd=document.getElementById("cmd"),go=document.getElementById("go"),tabs=[].slice.call(document.querySelectorAll(".tab"));
  tabs.forEach(function(t){t.addEventListener("click",function(){
    tabs.forEach(function(x){x.setAttribute("aria-selected",x===t?"true":"false");});
    cmd.classList.add("swap");go.setAttribute("href",t.dataset.href);
    window.TASAQ_MODE=t.dataset.mode;
    setTimeout(function(){cmd.textContent=t.dataset.cmd;cmd.classList.remove("swap");},160);
  });});
  var m=document.getElementById("menu"),sh=document.getElementById("sheet");
  m.addEventListener("click",function(){var o=sh.classList.toggle("open");m.setAttribute("aria-expanded",o?"true":"false");});
})();
