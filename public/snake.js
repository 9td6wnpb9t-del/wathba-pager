/* لعبة الثعبان: تسلية العميل وهو ينتظر طلبه */
(function () {
  "use strict";
  const N = 17, C = { bg: "#3B2745", cell: "rgba(238,234,228,.05)", body: "#EEEAE4", head: "#FF6420", food: "#F2B33D" };
  let cv, g, snake, dir, nextDir, food, timer = null, pts = 0, alive = false, open = false, onExit = null, best = 0;
  try { best = +localStorage.getItem("wp_snake_best") || 0; } catch (e) {}
  const $ = s => document.querySelector(s);

  function size() {
    const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    g = cv.getContext("2d"); g.setTransform(cv.width / N, 0, 0, cv.height / N, 0, 0);
    draw();
  }
  function rr(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fill(); }
  function draw() {
    if (!g) return;
    g.fillStyle = C.bg; g.fillRect(0, 0, N, N);
    g.fillStyle = C.cell; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) rr(x + .08, y + .08, .84, .84, .18);
    if (!snake) return;
    g.fillStyle = C.food; g.beginPath(); g.arc(food.x + .5, food.y + .5, .38, 0, Math.PI * 2); g.fill();
    snake.forEach((p, i) => { g.fillStyle = i === snake.length - 1 ? C.head : C.body; rr(p.x + .06, p.y + .06, .88, .88, .28); });
  }
  function placeFood() {
    const free = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!snake.some(p => p.x === x && p.y === y)) free.push({ x, y });
    food = free[Math.floor(Math.random() * free.length)];
  }
  function start() {
    snake = [{ x: 4, y: 8 }, { x: 5, y: 8 }, { x: 6, y: 8 }]; dir = nextDir = { x: 1, y: 0 }; pts = 0; alive = true;
    placeFood(); $("#g-pts").textContent = "0"; $("#g-start").classList.add("hide");
    clearInterval(timer); timer = setInterval(step, 140); draw();
  }
  function over() {
    alive = false; clearInterval(timer);
    if (pts > best) { best = pts; try { localStorage.setItem("wp_snake_best", String(best)); } catch (e) {} $("#g-best").textContent = best; }
    const b = $("#g-start"); b.textContent = window.I18N ? I18N.t("again") : "مرة ثانية"; b.classList.remove("hide");
  }
  function step() {
    dir = nextDir;
    const h = snake[snake.length - 1], n = { x: h.x + dir.x, y: h.y + dir.y };
    if (n.x < 0 || n.y < 0 || n.x >= N || n.y >= N || snake.some(p => p.x === n.x && p.y === n.y)) { over(); return; }
    snake.push(n);
    if (n.x === food.x && n.y === food.y) { pts++; $("#g-pts").textContent = pts; placeFood(); try { navigator.vibrate && navigator.vibrate(20); } catch (e) {} }
    else snake.shift();
    draw();
  }
  const D = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
  function turn(k) { const d = D[k]; if (!d || !alive) return; if (d.x === -dir.x && d.y === -dir.y) return; nextDir = d; }

  function bind() {
    cv = $("#g-cv");
    $("#g-start").onclick = start;
    $("#g-close").onclick = () => api.close();
    document.querySelectorAll(".g-pad [data-d]").forEach(b => b.addEventListener("pointerdown", e => { e.preventDefault(); turn(b.dataset.d); }));
    let sx = 0, sy = 0;
    cv.addEventListener("touchstart", e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; }, { passive: true });
    cv.addEventListener("touchmove", e => {
      const t = e.touches[0], dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up")); sx = t.clientX; sy = t.clientY;
    }, { passive: true });
    document.addEventListener("keydown", e => {
      if (!open) return;
      const k = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" }[e.key];
      if (k) { e.preventDefault(); turn(k); }
    });
    window.addEventListener("resize", () => open && size());
  }
  let bound = false;
  const api = {
    open(label, exit) {
      if (!bound) { bind(); bound = true; }
      onExit = exit; open = true;
      $("#g-num").textContent = label; $("#g-best").textContent = best;
      $("#game").classList.remove("hide"); document.body.style.overflow = "hidden";
      const b = $("#g-start"); b.textContent = window.I18N ? I18N.t("start") : "ابدأ"; b.classList.remove("hide");
      snake = null; requestAnimationFrame(size);
    },
    close() {
      if (!open) return;
      open = false; alive = false; clearInterval(timer);
      const el = $("#game"); el.classList.add("closing");
      setTimeout(() => { el.classList.add("hide"); el.classList.remove("closing"); }, 240);
      document.body.style.overflow = "";
      onExit && onExit();
    },
    get isOpen() { return open; }
  };
  window.Snake = api;
})();
