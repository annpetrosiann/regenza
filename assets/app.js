// Regenza: the problem block (burning plastic) and the air-quality dashboard, in Armenian.
// Every number on the page is computed here from data/*.json (built by scripts/build_data.py).

const WHO = {
  NO2: { value: 10, name: "ԱՀԿ տարեկան ուղեցույց" },
  SO2: { value: 40, name: "ԱՀԿ 24-ժամյա ուղեցույց (մոտավոր համեմատություն)" },
};
const POLLUTANT = { NO2: "NO₂ (ազոտի երկօքսիդ)", SO2: "SO₂ (ծծմբի երկօքսիդ)", PM: "PM (կախված մասնիկներ)", O3: "O₃ (օզոն)" };
const CITY_HY = { Yerevan: "Երևան", Alaverdi: "Ալավերդի", Gyumri: "Գյումրի", Vanadzor: "Վանաձոր", Hrazdan: "Հրազդան",
  Kajaran: "Քաջարան", Tsaghkadzor: "Ծաղկաձոր", Ararat: "Արարատ", Kapan: "Կապան", Charentsavan: "Չարենցավան" };
const hy = (city) => CITY_HY[city] || city;
const pointName = (station, city) => `${hy(city)} ${station.split("-").slice(1).join("-")}`;
const MONTHS = ["Հնվ", "Փտր", "Մրտ", "Ապր", "Մյս", "Հնս", "Հլս", "Օգս", "Սեպ", "Հոկ", "Նոյ", "Դեկ"];
const COLORS = ["#2d6a4f", "#1d5fa8", "#c8432b", "#d99a1e", "#7b4fa0", "#3a9bb0", "#8c6d3f", "#d36f9a", "#5f7d2b", "#64748b"];


const $ = (id) => document.getElementById(id);
const toObjects = (t) => t.rows.map((r) => Object.fromEntries(t.columns.map((c, i) => [c, r[i]])));
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const groupBy = (arr, key) => arr.reduce((m, x) => {
  const k = key(x);
  if (!m.has(k)) m.set(k, []);
  m.get(k).push(x);
  return m;
}, new Map());
const fmt = (x, d = 1) => Number.isFinite(x) ? x.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }) : "–";

let stations, stationYear, cityMonth;
const state = { method: "passive", pollutant: "NO2", cities: new Set(), y0: 2020, y1: 2025 };

function level(value, pollutant) {
  const w = WHO[pollutant];
  if (!w) return ["na", "ուղեցույց չկա"];
  if (value <= w.value) return ["good", "ցածր"];
  if (value <= 2 * w.value) return ["mid", `${fmt(value / w.value)}×`];
  return ["bad", `${fmt(value / w.value)}×`];
}

// Average per point over the selected years = mean of its yearly means
function pointMeans(method, pollutant, cities, y0, y1) {
  const rows = stationYear.filter((r) => r.method === method && r.pollutant === pollutant &&
    r.year >= y0 && r.year <= y1 && (!cities || cities.has(r.city)));
  return [...groupBy(rows, (r) => r.station)].map(([station, rs]) => {
    const s = stations.get(station);
    return { station, city: s.city, lat: s.lat, lon: s.lon, value: mean(rs.map((r) => r.mean)) };
  });
}
const cityMeans = (points) => [...groupBy(points, (p) => p.city)]
  .map(([city, ps]) => ({ city, value: mean(ps.map((p) => p.value)) }))
  .sort((a, b) => b.value - a.value);

// ---------------- hero ----------------
function hero() {
  const pts = pointMeans("passive", "NO2", null, 2020, 2025);
  const cities = cityMeans(pts);
  const yerevan = cities.find((c) => c.city === "Yerevan");
  $("hero-yerevan").textContent = fmt(yerevan.value);
  $("hero-times").textContent = fmt(yerevan.value / WHO.NO2.value);
  $("hero-points").textContent = stations.size;
  $("hero-cities").textContent = new Set([...stations.values()].map((s) => s.city)).size;
  const above = cities.filter((c) => c.value > WHO.NO2.value).length;
  $("hero-above").textContent = `${above} / ${cities.length}`;
  $("hero-above-n").textContent = above;
}

// ---------------- dashboard controls ----------------
function available(method) {
  return [...stations.values()].filter((s) => s.method === method);
}
function buildPollutants() {
  const pols = [...new Set(available(state.method).flatMap((s) => s.pollutants.split(" ")))].sort();
  if (!pols.includes(state.pollutant)) state.pollutant = pols.includes("NO2") ? "NO2" : pols[0];
  $("pollutant").innerHTML = pols.map((p) => `<option value="${p}" ${p === state.pollutant ? "selected" : ""}>${POLLUTANT[p] || p}</option>`).join("");
}
function buildCities(selectAll) {
  const cities = [...new Set(available(state.method)
    .filter((s) => s.pollutants.split(" ").includes(state.pollutant)).map((s) => s.city))].sort();
  const keep = cities.filter((c) => state.cities.has(c));
  state.cities = new Set(selectAll || keep.length === 0 ? cities : keep);
  $("cities").innerHTML = cities.map((c) => `<button data-c="${c}" class="${state.cities.has(c) ? "on" : ""}">${hy(c)}</button>`).join("");
}
function initControls() {
  const years = [2020, 2021, 2022, 2023, 2024, 2025];
  $("y0").innerHTML = years.map((y) => `<option ${y === state.y0 ? "selected" : ""}>${y}</option>`).join("");
  $("y1").innerHTML = years.map((y) => `<option ${y === state.y1 ? "selected" : ""}>${y}</option>`).join("");
  $("method").addEventListener("click", (e) => {
    const v = e.target.dataset.v;
    if (!v) return;
    state.method = v;
    [...$("method").children].forEach((b) => b.classList.toggle("on", b.dataset.v === v));
    buildPollutants(); buildCities(true); update();
  });
  $("pollutant").addEventListener("change", (e) => {
    // keep "all cities" if nothing was deselected, otherwise keep the user's choice
    const allWereOn = [...$("cities").children].every((b) => b.classList.contains("on"));
    state.pollutant = e.target.value;
    buildCities(allWereOn);
    update();
  });
  $("y0").addEventListener("change", (e) => { state.y0 = +e.target.value; if (state.y0 > state.y1) { state.y1 = state.y0; $("y1").value = state.y1; } update(); });
  $("y1").addEventListener("change", (e) => { state.y1 = +e.target.value; if (state.y1 < state.y0) { state.y0 = state.y1; $("y0").value = state.y0; } update(); });
  $("cities").addEventListener("click", (e) => {
    const c = e.target.dataset.c;
    if (!c) return;
    if (state.cities.has(c) && state.cities.size > 1) state.cities.delete(c); else state.cities.add(c);
    e.target.classList.toggle("on", state.cities.has(c));
    update();
  });
  $("all-cities").addEventListener("click", () => { buildCities(true); update(); });
  buildPollutants(); buildCities(true);
}

// ---------------- dashboard charts ----------------
const plotConfig = { displayModeBar: false, responsive: true };
const baseLayout = { margin: { l: 44, r: 10, t: 10, b: 36 }, paper_bgcolor: "rgba(0,0,0,0)", plot_bgcolor: "rgba(0,0,0,0)",
  font: { family: "-apple-system, Segoe UI, Helvetica, Arial, sans-serif", size: 12, color: "#1d2b24" } };

function update() {
  const { method, pollutant, cities, y0, y1 } = state;
  const who = WHO[pollutant];
  const points = pointMeans(method, pollutant, cities, y0, y1);
  const byCity = cityMeans(points);

  // KPIs
  $("k-avg").textContent = `${fmt(mean(points.map((p) => p.value)))} մկգ/մ³`;
  $("k-city").textContent = byCity.length ? `${hy(byCity[0].city)} · ${fmt(byCity[0].value)}` : "–";
  if (who) {
    $("k-above-label").textContent = `${who.name.split(" (")[0]}ից (${who.value}) բարձր կետեր`;
    $("k-above").textContent = `${points.filter((p) => p.value > who.value).length} / ${points.length}`;
    $("who-note").textContent = `Համեմատությունը՝ ${who.name}, ${who.value} մկգ/մ³։`;
  } else {
    $("k-above-label").textContent = "Դիտակետեր";
    $("k-above").textContent = points.length;
    $("who-note").textContent = pollutant === "PM"
      ? "Տվյալներում նշված չէ PM-ի տեսակը (PM10, PM2.5 կամ ընդհանուր փոշի), ուստի այն չի համեմատվում ԱՀԿ սահմանների հետ։"
      : "Այս աղտոտիչի համար ԱՀԿ ուղեցույցի հետ համեմատություն չկա։";
  }

  // Map
  const vals = points.map((p) => p.value);
  const lat = mean(points.map((p) => p.lat)), lon = mean(points.map((p) => p.lon));
  const spread = Math.max(...points.map((p) => Math.abs(p.lat - lat) + Math.abs(p.lon - lon)), 0);
  const zoom = spread > 0.8 ? 6.4 : spread > 0.15 ? 8.6 : 11;
  Plotly.react("map", [{
    type: "scattermap", lat: points.map((p) => p.lat), lon: points.map((p) => p.lon),
    text: points.map((p) => `<b>${pointName(p.station, p.city)}</b><br>${fmt(p.value)} մկգ/մ³`), hoverinfo: "text",
    marker: { size: method === "active" ? 14 : 9, color: vals, opacity: 0.85,
      colorscale: [[0, "#2d9b5a"], [0.5, "#e8b23a"], [1, "#c8432b"]],
      cmin: who ? 0 : Math.min(...vals), cmax: who ? 3 * who.value : Math.max(...vals),
      colorbar: { title: { text: "մկգ/մ³" }, thickness: 12, len: 0.8 } },
  }], { ...baseLayout, margin: { l: 0, r: 0, t: 0, b: 0 },
    map: { style: "carto-positron", center: { lat, lon }, zoom } }, plotConfig);

  // Trend by year
  const cm = cityMonth.filter((r) => r.method === method && r.pollutant === pollutant && cities.has(r.city) &&
    +r.month.slice(0, 4) >= y0 && +r.month.slice(0, 4) <= y1);
  const order = byCity.map((c) => c.city);
  const trend = order.map((city, i) => {
    const years = [...groupBy(cm.filter((r) => r.city === city), (r) => +r.month.slice(0, 4))].sort((a, b) => a[0] - b[0]);
    return { type: "scatter", mode: "lines+markers", name: hy(city), x: years.map(([y]) => y),
      y: years.map(([, rs]) => mean(rs.map((r) => r.value))), line: { color: COLORS[i % COLORS.length], width: 2 },
      hovertemplate: `${hy(city)} %{x}: %{y:.1f} մկգ/մ³<extra></extra>` };
  });
  const shapes = who ? [{ type: "line", xref: "paper", x0: 0, x1: 1, y0: who.value, y1: who.value, line: { color: "#c8432b", dash: "dash", width: 1.5 } }] : [];
  const annotations = who ? [{ xref: "paper", x: 1, y: who.value, yanchor: "top", xanchor: "right", showarrow: false, bgcolor: "rgba(255,255,255,.85)",
    text: `${who.name.split(" (")[0]}: ${who.value}`, font: { size: 11, color: "#c8432b" } }] : [];
  Plotly.react("trend", trend, { ...baseLayout, shapes, annotations, showlegend: true,
    legend: { orientation: "h", y: -0.18, font: { size: 11 } }, margin: { l: 44, r: 10, t: 10, b: 10 },
    xaxis: { dtick: 1, gridcolor: "#eef2ef" }, yaxis: { title: { text: "մկգ/մ³" }, rangemode: "tozero", gridcolor: "#eef2ef" } }, plotConfig);

  // Seasons
  const byMonth = MONTHS.map((_, i) => mean(cm.filter((r) => +r.month.slice(5, 7) === i + 1).map((r) => r.value)));
  const maxM = Math.max(...byMonth.filter(Number.isFinite));
  Plotly.react("season", [{ type: "bar", x: MONTHS, y: byMonth,
    marker: { color: byMonth.map((v) => (v === maxM ? "#c8432b" : "#9fb8aa")) },
    hovertemplate: "%{x}: %{y:.1f} մկգ/մ³<extra></extra>" }],
  { ...baseLayout, shapes, annotations, yaxis: { title: { text: "մկգ/մ³" }, rangemode: "tozero", gridcolor: "#eef2ef" } }, plotConfig);

  // Top 10
  const top = [...points].sort((a, b) => b.value - a.value).slice(0, 10);
  $("top-points").querySelector("tbody").innerHTML = top.map((p, i) => {
    const [cls, word] = level(p.value, pollutant);
    return `<tr><td>${i + 1}</td><td>${pointName(p.station, p.city)}</td><td>${hy(p.city)}</td><td><b>${fmt(p.value)}</b></td><td><span class="badge ${cls}">${word}</span></td></tr>`;
  }).join("");
}

// ---------------- start ----------------
async function main() {
  const [st, sy, cm] = await Promise.all(["stations", "station_year", "city_month"]
    .map((n) => fetch(`data/${n}.json?v=2`).then((r) => r.json())));
  stations = new Map(toObjects(st).map((s) => [s.station, s]));
  stationYear = toObjects(sy).map((r) => ({ ...r, method: stations.get(r.station).method, city: stations.get(r.station).city }));
  cityMonth = toObjects(cm);
  hero();
  initControls();
  update();
}
main().catch((err) => {
  console.error(err);
  document.querySelector(".hero .lead").textContent = "Չհաջողվեց բեռնել տվյալները։ Բացեք էջը վեբ սերվերի միջոցով (օրինակ՝ GitHub Pages)։";
});

// ---------------- solution: link step cards with the machine diagram ----------------
(function initSteps() {
  const svg = document.querySelector(".machine");
  if (!svg) return;
  const parts = [...svg.querySelectorAll(".st")], cards = [...document.querySelectorAll(".step[data-step]")];
  const focus = (n) => {
    svg.classList.toggle("focus", !!n);
    parts.forEach((g) => g.classList.toggle("hl", g.dataset.step === n));
    cards.forEach((c) => c.classList.toggle("hl", c.dataset.step === n));
  };
  [...parts, ...cards].forEach((el) => {
    el.addEventListener("mouseenter", () => focus(el.dataset.step));
    el.addEventListener("mouseleave", () => focus(null));
  });
})();

// ---------------- equipment: click a picture to open the viewer ----------------
(function initLightbox() {
  const box = document.getElementById("lightbox");
  if (!box) return;
  const img = box.querySelector("img");
  let shots = [], at = 0;
  const show = (i) => {
    at = (i + shots.length) % shots.length;
    const src = shots[at].querySelector("img");
    img.src = src.src; img.alt = src.alt;
    box.querySelector(".lb-count").textContent = `${at + 1} / ${shots.length}`;
  };
  const open = (i) => { show(i); box.hidden = false; document.body.style.overflow = "hidden"; };
  const close = () => { box.hidden = true; document.body.style.overflow = ""; };
  // each gallery gets its own set of pictures for the arrows
  document.querySelectorAll(".gallery").forEach((g) => {
    const set = [...g.querySelectorAll(".shot")];
    set.forEach((b, i) => b.addEventListener("click", () => { shots = set; open(i); }));
  });
  box.querySelector(".lb-prev").addEventListener("click", (e) => { e.stopPropagation(); show(at - 1); });
  box.querySelector(".lb-next").addEventListener("click", (e) => { e.stopPropagation(); show(at + 1); });
  box.querySelector(".lb-close").addEventListener("click", close);
  box.addEventListener("click", (e) => { if (e.target === box) close(); });
  document.addEventListener("keydown", (e) => {
    if (box.hidden) return;
    if (e.key === "Escape") close();
    if (e.key === "ArrowLeft") show(at - 1);
    if (e.key === "ArrowRight") show(at + 1);
  });
})();

// ---------------- impact: count-up numbers and the per-bottle calculator ----------------
// Per-bottle factors come from the team's 1-year scenario: 100,000 bottles (with caps) ->
// 3,000 kg CO2, 2,000 kg raw material, 3,600 kWh, 150 trees, 20,000 keychains (5 caps each).
(function initImpact() {
  const sec = document.getElementById("impact");
  if (!sec) return;
  const PER = { co2: 3000 / 100000, raw: 2000 / 100000, kwh: 3600 / 100000, tree: 150 / 100000, key: 1 / 5 };
  const nf = (x, d = 0) => x.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

  // count-up when the cards scroll into view
  const counters = [...sec.querySelectorAll(".count")];
  const run = () => counters.forEach((el) => {
    const to = +el.dataset.to, pre = el.dataset.pre || "", t0 = performance.now(), dur = 1400;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = pre + nf(Math.round(to * e));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { run(); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(sec.querySelector(".impact-grid"));
  } else run();

  // trees: 150 = the 10-device scenario
  const leaf = "M12 1 L18 9 H15 L20 16 H13.5 V23 H10.5 V16 H4 L9 9 H6 Z";
  const treesBox = document.getElementById("trees");
  treesBox.innerHTML = Array.from({ length: 150 }, (_, i) =>
    `<div class="tree"><svg viewBox="0 0 24 24"><path class="bg" d="${leaf}"/><clipPath id="tc${i}"><rect x="0" y="24" width="24" height="0"/></clipPath><path class="fg" d="${leaf}" clip-path="url(#tc${i})"/></svg></div>`).join("");
  const clips = [...treesBox.querySelectorAll("clipPath rect")];

  // slider on a log scale: 0..1000 -> 1..100,000 bottles
  const slider = document.getElementById("nb");
  const toN = (v) => Math.max(1, Math.round(Math.pow(10, (v / 1000) * 5)));
  const toV = (n) => Math.round((Math.log10(n) / 5) * 1000);
  const render = (n) => {
    document.getElementById("nb-out").textContent = nf(n);
    const co2 = n * PER.co2, raw = n * PER.raw, kwh = n * PER.kwh, trees = n * PER.tree;
    document.getElementById("o-co2").textContent = co2 < 10 ? `${nf(co2, 2)} կգ` : `${nf(co2)} կգ`;
    document.getElementById("o-raw").textContent = raw < 10 ? `${nf(raw, 2)} կգ` : `${nf(raw)} կգ`;
    document.getElementById("o-kwh").textContent = kwh < 10 ? `${nf(kwh, 2)} կՎտ/ժ` : `${nf(kwh)} կՎտ/ժ`;
    document.getElementById("o-key").textContent = nf(Math.floor(n * PER.key));
    document.getElementById("o-tree").textContent = trees < 10 ? nf(trees, 2) : nf(trees, 1);
    clips.forEach((r, i) => { const f = Math.max(0, Math.min(1, trees - i)); r.setAttribute("y", 24 - 24 * f); r.setAttribute("height", 24 * f); });
    document.querySelectorAll("#nb-presets button").forEach((b) => b.classList.toggle("on", +b.dataset.n === n));
  };
  slider.addEventListener("input", () => render(toN(+slider.value)));
  document.getElementById("nb-presets").addEventListener("click", (e) => {
    const n = +e.target.dataset.n;
    if (!n) return;
    slider.value = toV(n);
    render(n);
  });
  slider.value = toV(50);
  render(50);
})();

// ---------------- locations: where the PlastIQ devices will stand (street lines from OpenStreetMap) ----------------
(function initLocations() {
  const mapEl = document.getElementById("loc-map");
  if (!mapEl) return;
  const side = document.getElementById("loc-side"), dist = document.getElementById("loc-dist");
  const chip = document.getElementById("loc-chip"), back = document.getElementById("loc-back");
  const COLOR = { "Երևան": "#2d6a4f", "Գյումրի": "#1d5fa8", "Վանաձոր": "#3a9bb0", "Կապան": "#d08a0c", "Չարենցավան": "#7b4fa0" };
  const ARMENIA = [[43.6, 38.8], [46.8, 41.1]];
  const overlay = document.createElement("div");
  overlay.className = "loc-overlay";
  mapEl.parentElement.appendChild(overlay);

  const hexA = (h, a) => `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},${a})`;
  const boundsOf = (pts) => {
    const la = pts.map((p) => p[0]), lo = pts.map((p) => p[1]);
    return [[Math.min(...lo), Math.min(...la)], [Math.max(...lo), Math.max(...la)]];
  };
  const device = (ms) => `<svg viewBox="0 0 14 22" style="--d:${ms}ms" aria-hidden="true"><rect x="1" y="1" width="12" height="20" rx="3" fill="currentColor"/>` +
    `<rect x="3" y="3.5" width="8" height="6" rx="1.2" fill="#fff" opacity=".85"/><rect x="4.5" y="13" width="5" height="1.6" rx=".8" fill="#fff" opacity=".7"/></svg>`;
  const bubble = (c) => 12 + 9 * Math.sqrt(c.items.length);
  const gl = () => mapEl._fullLayout && mapEl._fullLayout.map && mapEl._fullLayout.map._subplot && mapEl._fullLayout.map._subplot.map;

  let locs = [], cities = [], city = null, focus = null, hover = null, bound = false;
  const cur = () => cities.find((c) => c.name === city);

  function fly(b, padding, maxZoom, duration = 1100) {
    const m = gl();
    if (m) return m.fitBounds(b, maxZoom ? { padding, maxZoom, duration } : { padding, duration });
    Plotly.relayout(mapEl, { "map.center": { lon: (b[0][0] + b[1][0]) / 2, lat: (b[0][1] + b[1][1]) / 2 }, "map.zoom": maxZoom ? 13 : 7 });
  }

  // ---- map traces ----
  function overviewTraces() {
    const lat = cities.map((c) => c.lat), lon = cities.map((c) => c.lon);
    return [
      { type: "scattermap", lat, lon, mode: "markers", hoverinfo: "skip",
        marker: { size: cities.map((c) => bubble(c) + 18), color: cities.map((c) => c.color), opacity: 0.18 } },
      { type: "scattermap", lat, lon, mode: "markers+text", text: cities.map((c) => String(c.items.length)), textposition: "middle center",
        textfont: { color: "#fff", size: 14, family: "Open Sans Bold" }, customdata: cities.map((c) => c.name),
        hovertext: cities.map((c) => `<b>${c.name}</b><br>${c.items.length} սարք`), hovertemplate: "%{hovertext}<extra></extra>",
        marker: { size: cities.map(bubble), color: cities.map((c) => c.color) } },
    ];
  }
  function cityTraces(c) {
    const P = c.placed, lat = P.map((l) => l.lat), lon = P.map((l) => l.lon);
    return [
      ...P.map((l) => ({ type: "scattermap", mode: "lines", hoverinfo: "skip",
        lat: l.lines.flatMap((s) => [...s.map((p) => p[0]), null]), lon: l.lines.flatMap((s) => [...s.map((p) => p[1]), null]),
        line: { color: hexA(c.color, 0.55), width: 5 } })),
      { type: "scattermap", lat, lon, mode: "markers", hoverinfo: "skip", marker: { size: 27, color: "#fff" } },
      { type: "scattermap", lat, lon, mode: "markers+text", text: P.map((l) => String(l.k)), textposition: "middle center",
        textfont: { color: "#fff", size: 11, family: "Open Sans Bold" }, customdata: P.map((l) => l.idx),
        hovertext: P.map((l) => `<b>${l.street}</b><br>${c.name} · սարք ${l.k}`), hovertemplate: "%{hovertext}<extra></extra>",
        marker: { size: 21, color: c.color } },
    ];
  }
  function render() {
    const m = gl(), c = cur();
    const view = m ? { center: { lon: m.getCenter().lng, lat: m.getCenter().lat }, zoom: m.getZoom() } : { center: { lat: 40.1, lon: 45.1 }, zoom: 6.9 };
    return Plotly.react(mapEl, c ? cityTraces(c) : overviewTraces(), {
      ...baseLayout, margin: { l: 0, r: 0, t: 0, b: 0 }, showlegend: false,
      hoverlabel: { bgcolor: "#fff", bordercolor: c ? c.color : "#2d6a4f", font: { family: "Noto Sans Armenian, sans-serif", size: 13, color: "#1d2b24" } },
      map: { style: "carto-positron", ...view },
    }, plotConfig).then(() => { bindMap(); return paint(); });
  }

  // ---- highlight the active street on the map, in the list and with labels ----
  // Plotly redraws reset the map to its stored view, so store the live view first; wait while the map is flying
  let waiting = false;
  function keepView() {
    const m = gl();
    if (!m || !mapEl.layout || !mapEl.layout.map) return;
    const v = m.getCenter();
    mapEl.layout.map.center = { lon: v.lng, lat: v.lat };
    mapEl.layout.map.zoom = m.getZoom();
  }
  function paintMap() {
    const c = cur(), m = gl(), any = hover != null || focus != null, on = (l) => l.idx === hover || l.idx === focus;
    if (!c || !mapEl.data || mapEl.data.length !== c.placed.length + 2) return Promise.resolve();
    if (m && m.isMoving()) {
      if (!waiting) { waiting = true; m.once("moveend", () => { waiting = false; paintMap(); }); }
      return Promise.resolve();
    }
    keepView();
    const P = c.placed, n = P.length;
    return Plotly.restyle(mapEl, {
      "line.color": P.map((l) => hexA(c.color, !any ? 0.55 : on(l) ? 1 : 0.18)),
      "line.width": P.map((l) => (on(l) ? 9 : 5)),
    }, P.map((_, i) => i)).then(() =>
      Plotly.restyle(mapEl, { "marker.size": [P.map((l) => (on(l) ? 35 : 27)), P.map((l) => (on(l) ? 28 : 21))] }, [n, n + 1]));
  }
  function paint() {
    const c = cur(), active = [...new Set([focus, hover])].filter((i) => i != null);
    const done = paintMap();
    side.querySelectorAll("li[data-i]").forEach((li) => {
      li.classList.toggle("on", +li.dataset.i === focus);
      li.classList.toggle("hl", +li.dataset.i === hover);
    });
    const l = focus != null ? locs[focus] : null;
    chip.style.setProperty("--c", c ? c.color : "#2d6a4f");
    chip.innerHTML = !c ? `Ամբողջ Հայաստանը <span>· ${locs.length} սարք · ${cities.length} քաղաք</span>`
      : l ? `<i></i>${l.street} <span>· ${c.name}</span>` : `<i></i>${c.name} <span>· ${c.items.length} սարք</span>`;
    // labels drawn as HTML on top of the map (the map itself has no Armenian font)
    let html = "";
    if (!c) {
      html = cities.map((ci) => {
        const r = bubble(ci) / 2, right = ci.name === "Չարենցավան";
        return `<div class="loc-label city" data-ll="${ci.lat},${ci.lon}" data-off="${right ? `translate(${r + 14}px, -50%)` : `translate(-50%, ${r + 12}px)`}">${ci.name}</div>`;
      }).join("");
    } else {
      html = active.map((i) => locs[i]).map((s) =>
        `<div class="loc-pin" data-ll="${s.lat},${s.lon}" data-off="" style="--c:${c.color}"><i class="loc-pulse"></i></div>` +
        `<div class="loc-label street" data-ll="${s.lat},${s.lon}" data-off="translate(-50%, calc(-100% - 24px))" style="--c:${c.color}">${s.street}</div>`).join("");
    }
    overlay.innerHTML = html;
    place();
    return done;
  }
  function place() {
    const m = gl();
    if (!m) return;
    overlay.querySelectorAll("[data-ll]").forEach((el) => {
      const [lat, lon] = el.dataset.ll.split(",").map(Number), p = m.project([lon, lat]);
      el.style.transform = `translate(${p.x}px, ${p.y}px) ${el.dataset.off}`;
    });
  }
  const hooked = new WeakSet();
  function bindMap() {
    const m = gl();
    if (m && !hooked.has(m)) { hooked.add(m); m.on("move", place); m.on("moveend", keepView); }
    if (bound) return;
    bound = true;
    mapEl.on("plotly_hover", (e) => {
      const p = e.points && e.points[0];
      if (!p) return;
      if (typeof p.customdata === "number") setHover(p.customdata);
      else if (typeof p.customdata === "string") markCity(p.customdata);
    });
    mapEl.on("plotly_unhover", () => { setHover(null); markCity(null); });
    mapEl.on("plotly_click", (e) => {
      const p = e.points && e.points[0];
      if (!p) return;
      if (typeof p.customdata === "string") pick(p.customdata);
      else if (typeof p.customdata === "number") zoomTo(p.customdata);
    });
  }

  // ---- actions ----
  function setHover(i) {
    if (i === hover) return;
    hover = i;
    paint();
  }
  function markCity(name) {
    side.querySelectorAll(".loc-city").forEach((b) => b.classList.toggle("hl", b.dataset.city === name));
    dist.querySelectorAll(".loc-grp").forEach((b) => b.classList.toggle("hl", b.dataset.city === name));
  }
  function pick(name, instant) {
    city = name; focus = null; hover = null;
    markCity(null);
    side.querySelectorAll("[data-city]").forEach((b) => b.classList.toggle("on", (b.dataset.city || null) === city));
    dist.classList.toggle("picked", !!city);
    dist.querySelectorAll(".loc-grp").forEach((b) => b.classList.toggle("on", b.dataset.city === city));
    back.hidden = !city;
    return render().then(() => {
      const c = cur();
      c ? fly(c.bounds, 50, 14.5) : fly(ARMENIA, 30, undefined, instant ? 0 : 1100);
    });
  }
  function zoomTo(i) {
    const l = locs[i], c = cur();
    if (!c || l.city !== c.name || l.lat == null) return;
    focus = focus === i ? null : i;
    paint().then(() => (focus == null ? fly(c.bounds, 50, 14.5) : fly(boundsOf(l.lines.flat()), 80, 16)));
  }

  // ---- build the bar of devices per city and the side list ----
  function build() {
    let n = 0;
    dist.innerHTML = cities.map((c) => `<button type="button" class="loc-grp" data-city="${c.name}" style="--c:${c.color};--n:${c.items.length}">` +
      `<span class="t"><b>${c.name}</b><span>${c.items.length}</span></span><span class="devs">${c.items.map(() => device(n++ * 40)).join("")}</span></button>`).join("");
    dist.addEventListener("click", (e) => {
      const b = e.target.closest(".loc-grp");
      if (b) pick(b.dataset.city === city ? null : b.dataset.city);
    });
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { dist.classList.add("in"); io.disconnect(); } }, { threshold: 0.4 });
      io.observe(dist);
    } else dist.classList.add("in");

    side.innerHTML = `<button type="button" class="loc-all" data-city=""><span class="dot"></span><b>Ամբողջ Հայաստանը</b><span class="n">${locs.length} սարք</span></button>` +
      cities.map((c) => `<button type="button" class="loc-city" data-city="${c.name}" style="--c:${c.color}"><span class="dot"></span><b>${c.name}</b><span class="n">${c.items.length} սարք</span></button>` +
        `<ol class="loc-streets" style="--c:${c.color}">${c.items.map((l, k) => `<li data-i="${l.idx}" style="--k:${k}"${l.lat == null ? ' class="missing"' : ""}>` +
          `<span class="num">${l.k}</span><span>${l.street}${l.now ? `<small>այժմ՝ ${l.now}</small>` : ""}${l.lat == null ? "<small>դիրքը ճշտվում է</small>" : ""}</span></li>`).join("")}</ol>`).join("");
    side.addEventListener("click", (e) => {
      const li = e.target.closest("li[data-i]");
      if (li) return zoomTo(+li.dataset.i);
      const b = e.target.closest("[data-city]");
      if (b) pick(b.dataset.city || null);
    });
    side.addEventListener("mouseover", (e) => {
      const li = e.target.closest("li[data-i]");
      setHover(li && !li.classList.contains("missing") ? +li.dataset.i : null);
    });
    side.addEventListener("mouseleave", () => setHover(null));
    back.addEventListener("click", () => pick(null));
  }

  fetch("data/locations.json?v=2").then((r) => r.json()).then((d) => {
    locs = d.locations.map((l, idx) => ({ ...l, idx }));
    cities = Object.keys(COLOR).map((name) => {
      const items = locs.filter((l) => l.city === name);
      items.forEach((l, k) => (l.k = k + 1));
      const placed = items.filter((l) => l.lat != null);
      return { name, color: COLOR[name], items, placed, bounds: boundsOf(placed.flatMap((l) => l.lines.flat())),
        lat: mean(placed.map((l) => l.lat)), lon: mean(placed.map((l) => l.lon)) };
    });
    build();
    pick(null, true);
  }).catch((err) => console.error(err));
})();
