// Regenza: demo of the eco-account. Rules follow block 04 of the site:
// 1 bottle = +10 points, 5 caps = 1 keychain; CO2 per bottle from block 06 (50 bottles = 1.5 kg).
(function () {
  const START = { points: 70, bottles: 45, caps: 3, unlocked: 3 };
  const PER_BOTTLE = 10, GIFT = 100, CAPS_PER_KC = 5, CO2_PER_BOTTLE = 1.5 / 50;
  const KC = Array.from({ length: 20 }, (_, i) => `images/keychains/k${String(i + 1).padStart(2, "0")}.jpg`);
  const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2" fill="currentColor"/><path d="M8 10V7a4 4 0 0 1 8 0v3" stroke="currentColor" stroke-width="2.4" fill="none"/></svg>';
  const $ = (id) => document.getElementById(id);
  let s = { ...START }, shown = { points: s.points, bottles: s.bottles, co2: s.bottles * CO2_PER_BOTTLE }, fresh = -1;

  // decorative QR pattern (finder squares, timing lines, alignment square, seeded random modules)
  function qr(seed) {
    const N = 25, g = Array.from({ length: N }, () => Array(N).fill(0));
    let x = seed;
    const rnd = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648;
    const finder = (r0, c0) => {
      for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) {
        const ring = r === 0 || r === 6 || c === 0 || c === 6, core = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        g[r0 + r][c0 + c] = ring || core ? 1 : 2;
      }
    };
    finder(0, 0); finder(0, N - 7); finder(N - 7, 0);
    for (let i = 0; i < 8; i++) { g[7][i] = g[i][7] = g[7][N - 1 - i] = g[i][N - 8] = g[N - 8][i] = g[N - 1 - i][7] = 2; }
    for (let i = 8; i < N - 8; i++) g[6][i] = g[i][6] = i % 2 ? 2 : 1;
    for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) g[18 + r][18 + c] = Math.max(Math.abs(r), Math.abs(c)) === 1 ? 2 : 1;
    let d = "";
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const v = g[r][c] === 0 ? (rnd() < 0.5 ? 1 : 0) : g[r][c];
      if (v === 1) d += `M${c} ${r}h1v1h-1z`;
    }
    return `<svg viewBox="-1 -1 ${N + 2} ${N + 2}" shape-rendering="crispEdges" aria-label="QR կոդ"><path d="${d}" fill="#123524"/></svg>`;
  }

  function tween(el, from, to, dec) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = to.toFixed(dec); return; }
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 600), e = 1 - Math.pow(1 - k, 3);
      el.textContent = (from + (to - from) * e).toFixed(dec);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  let toastTimer;
  function toast(msg) {
    const t = $("a-toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
  }

  function render() {
    const co2 = s.bottles * CO2_PER_BOTTLE;
    tween($("a-points"), shown.points, s.points, 0);
    tween($("a-bottles"), shown.bottles, s.bottles, 0);
    tween($("a-co2"), shown.co2, co2, 2);
    shown = { points: s.points, bottles: s.bottles, co2 };

    const ready = s.points >= GIFT;
    $("a-prog-n").textContent = Math.min(s.points, GIFT);
    $("a-bar").style.width = `${Math.min(s.points, GIFT) / GIFT * 100}%`;
    $("a-prog-txt").textContent = ready ? "Նվերը հասանելի է։ Փոխանակեք այն «Նվերներ» բաժնում։"
      : `Հավաքեք ևս ${GIFT - s.points} միավոր՝ ստանալու նոր նվեր։`;
    $("a-gp").classList.toggle("ready", ready);
    $("a-swap").disabled = !ready;
    $("a-swap").classList.toggle("ready", ready);

    $("a-caps").innerHTML = Array.from({ length: CAPS_PER_KC }, (_, i) => `<i class="${i < s.caps ? "on" : ""}"></i>`).join("");
    $("a-caps-n").textContent = `${s.caps} / ${CAPS_PER_KC} կափարիչ`;

    // always 3 newest keychains + the next 2 locked ones
    const first = Math.max(0, s.unlocked - 3);
    $("a-kc").innerHTML = Array.from({ length: 5 }, (_, j) => {
      const i = first + j, open = i < s.unlocked;
      return `<div class="kc-t${open ? "" : " locked"}${i === fresh ? " new" : ""}"><img src="${KC[i % KC.length]}" alt="${open ? "Էկո-կախազարդ" : "Փակ կախազարդ"}" loading="lazy">${open ? "" : `<span class="lock">${LOCK}</span>`}</div>`;
    }).join("");
    fresh = -1;
  }

  $("d-bottle").addEventListener("click", () => {
    s.points += PER_BOTTLE;
    s.bottles += 1;
    const plus = $("a-plus");
    plus.classList.remove("go");
    void plus.offsetWidth;
    plus.classList.add("go");
    render();
    if (s.points >= GIFT && s.points - PER_BOTTLE < GIFT) toast("Շնորհավորում ենք․ նվերը հասանելի է");
  });
  $("d-cap").addEventListener("click", () => {
    s.caps += 1;
    if (s.caps >= CAPS_PER_KC) {
      s.caps = 0;
      fresh = s.unlocked;
      s.unlocked += 1;
      toast("Նոր կախազարդ ձեր հավաքածուում");
    }
    render();
  });
  $("a-swap").addEventListener("click", () => {
    if (s.points < GIFT) return;
    s.points -= GIFT;
    const code = `RGZ-${Math.floor(1000 + Math.random() * 9000)}`;
    const c = $("a-coupon");
    c.innerHTML = `Ձեր կտրոնը՝ <b>${code}</b> · Ցույց տվեք այն սրճարանում և ստացեք անվճար սուրճ։`;
    c.hidden = false;
    c.style.animation = "none";
    void c.offsetWidth;
    c.style.animation = "";
    render();
    toast("Նվերը փոխանակված է");
  });
  $("d-reset").addEventListener("click", () => {
    s = { ...START };
    $("a-coupon").hidden = true;
    render();
  });

  $("a-qr").innerHTML = qr(20261211);
  render();
})();
