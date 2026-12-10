// Regenza: air-quality dashboard and recycling impact calculator.
// Every number on the page is computed here from data/*.json (built by scripts/build_data.py).

const WHO = {
  NO2: { value: 10, name: "WHO annual guideline" },
  SO2: { value: 40, name: "WHO 24-hour guideline (rough reference)" },
};
const POLLUTANT = { NO2: "NO₂ (nitrogen dioxide)", SO2: "SO₂ (sulphur dioxide)", PM: "PM (dust)", O3: "O₃ (ozone)" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const COLORS = ["#2d6a4f", "#1d5fa8", "#c8432b", "#d99a1e", "#7b4fa0", "#3a9bb0", "#8c6d3f", "#d36f9a", "#5f7d2b", "#64748b"];

// Impact factors per kg of PET (from per-tonne estimates; ranges use their middle value)
const KWH_PER_KG = 5.774, CO2_KG_PER_KG = 2.25, WATER_L_PER_KG = 4, LANDFILL_L_PER_KG = 5.5;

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
  if (!w) return ["na", "no guideline"];
  if (value <= w.value) return ["good", "below"];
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
  $("hero-times").textContent = `${fmt(yerevan.value / WHO.NO2.value)}×`;
  $("hero-points").textContent = stations.size;
  $("hero-cities").textContent = new Set([...stations.values()].map((s) => s.city)).size;
  $("hero-above").textContent = `${cities.filter((c) => c.value > WHO.NO2.value).length} of ${cities.length}`;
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
  $("cities").innerHTML = cities.map((c) => `<button data-c="${c}" class="${state.cities.has(c) ? "on" : ""}">${c}</button>`).join("");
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
  $("k-avg").textContent = `${fmt(mean(points.map((p) => p.value)))} µg/m³`;
  $("k-city").textContent = byCity.length ? `${byCity[0].city} · ${fmt(byCity[0].value)}` : "–";
  if (who) {
    $("k-above-label").textContent = `Points above the ${who.name.split(" (")[0]} (${who.value})`;
    $("k-above").textContent = `${points.filter((p) => p.value > who.value).length} of ${points.length}`;
    $("who-note").textContent = `Compared with the ${who.name}: ${who.value} µg/m³.`;
  } else {
    $("k-above-label").textContent = "Monitoring points";
    $("k-above").textContent = points.length;
    $("who-note").textContent = pollutant === "PM"
      ? "The PM type (PM10, PM2.5 or total dust) is not stated in the data, so it is not compared with WHO limits."
      : "No WHO guideline is compared for this pollutant here.";
  }

  // Map
  const vals = points.map((p) => p.value);
  const lat = mean(points.map((p) => p.lat)), lon = mean(points.map((p) => p.lon));
  const spread = Math.max(...points.map((p) => Math.abs(p.lat - lat) + Math.abs(p.lon - lon)), 0);
  const zoom = spread > 0.8 ? 6.4 : spread > 0.15 ? 8.6 : 11;
  Plotly.react("map", [{
    type: "scattermap", lat: points.map((p) => p.lat), lon: points.map((p) => p.lon),
    text: points.map((p) => `<b>${p.station}</b><br>${p.city}<br>${fmt(p.value)} µg/m³`), hoverinfo: "text",
    marker: { size: method === "active" ? 14 : 9, color: vals, opacity: 0.85,
      colorscale: [[0, "#2d9b5a"], [0.5, "#e8b23a"], [1, "#c8432b"]],
      cmin: who ? 0 : Math.min(...vals), cmax: who ? 3 * who.value : Math.max(...vals),
      colorbar: { title: { text: "µg/m³" }, thickness: 12, len: 0.8 } },
  }], { ...baseLayout, margin: { l: 0, r: 0, t: 0, b: 0 },
    map: { style: "carto-positron", center: { lat, lon }, zoom } }, plotConfig);

  // Trend by year
  const cm = cityMonth.filter((r) => r.method === method && r.pollutant === pollutant && cities.has(r.city) &&
    +r.month.slice(0, 4) >= y0 && +r.month.slice(0, 4) <= y1);
  const order = byCity.map((c) => c.city);
  const trend = order.map((city, i) => {
    const years = [...groupBy(cm.filter((r) => r.city === city), (r) => +r.month.slice(0, 4))].sort((a, b) => a[0] - b[0]);
    return { type: "scatter", mode: "lines+markers", name: city, x: years.map(([y]) => y),
      y: years.map(([, rs]) => mean(rs.map((r) => r.value))), line: { color: COLORS[i % COLORS.length], width: 2 },
      hovertemplate: `${city} %{x}: %{y:.1f} µg/m³<extra></extra>` };
  });
  const shapes = who ? [{ type: "line", xref: "paper", x0: 0, x1: 1, y0: who.value, y1: who.value, line: { color: "#c8432b", dash: "dash", width: 1.5 } }] : [];
  const annotations = who ? [{ xref: "paper", x: 1, y: who.value, yanchor: "top", xanchor: "right", showarrow: false, bgcolor: "rgba(255,255,255,.85)",
    text: `${who.name.split(" (")[0]}: ${who.value}`, font: { size: 11, color: "#c8432b" } }] : [];
  Plotly.react("trend", trend, { ...baseLayout, shapes, annotations, showlegend: true,
    legend: { orientation: "h", y: -0.18, font: { size: 11 } }, margin: { l: 44, r: 10, t: 10, b: 10 },
    xaxis: { dtick: 1, gridcolor: "#eef2ef" }, yaxis: { title: { text: "µg/m³" }, rangemode: "tozero", gridcolor: "#eef2ef" } }, plotConfig);

  // Seasons
  const byMonth = MONTHS.map((_, i) => mean(cm.filter((r) => +r.month.slice(5, 7) === i + 1).map((r) => r.value)));
  const maxM = Math.max(...byMonth.filter(Number.isFinite));
  Plotly.react("season", [{ type: "bar", x: MONTHS, y: byMonth,
    marker: { color: byMonth.map((v) => (v === maxM ? "#c8432b" : "#9fb8aa")) },
    hovertemplate: "%{x}: %{y:.1f} µg/m³<extra></extra>" }],
  { ...baseLayout, shapes, annotations, yaxis: { title: { text: "µg/m³" }, rangemode: "tozero", gridcolor: "#eef2ef" } }, plotConfig);

  // Top 10
  const top = [...points].sort((a, b) => b.value - a.value).slice(0, 10);
  $("top-points").querySelector("tbody").innerHTML = top.map((p, i) => {
    const [cls, word] = level(p.value, pollutant);
    return `<tr><td>${i + 1}</td><td>${p.station}</td><td>${p.city}</td><td><b>${fmt(p.value)}</b></td><td><span class="badge ${cls}">${word}</span></td></tr>`;
  }).join("");
}

// ---------------- impact calculator ----------------
function initCalc() {
  let grams = 25;
  const render = () => {
    const n = +$("bottles").value;
    const kg = (n * grams) / 1000, kwh = kg * KWH_PER_KG;
    $("bottles-out").textContent = n.toLocaleString("en-US");
    $("c-kwh").textContent = `${fmt(kwh, kwh < 10 ? 2 : 0)} kWh`;
    const co2 = kg * CO2_KG_PER_KG;
    $("c-co2").textContent = co2 < 1 ? `${fmt(co2 * 1000, 0)} g` : `${fmt(co2, 2)} kg`;
    $("c-water").textContent = `${fmt(kg * WATER_L_PER_KG)} L`;
    $("c-landfill").textContent = `${fmt(kg * LANDFILL_L_PER_KG)} L`;
    const hours = (kwh * 1000) / 60;
    const shirts = grams === 25 ? ` · enough PET for about ${fmt(n / 14)} T-shirts (14 bottles each)` : "";
    $("c-compare").textContent = `${fmt(kg, 2)} kg of PET · the energy runs a 60 W light bulb for ${fmt(hours, 0)} hours${shirts}.`;
  };
  $("bottles").addEventListener("input", render);
  $("size").addEventListener("click", (e) => {
    if (!e.target.dataset.g) return;
    grams = +e.target.dataset.g;
    [...$("size").children].forEach((b) => b.classList.toggle("on", b === e.target));
    render();
  });
  render();

  const people = 10000, perWeek = 2, bottles = people * perWeek * 52, kg = bottles * 0.025;
  $("scenario").innerHTML = `If <b>${people.toLocaleString("en-US")} people</b> each recycle <b>${perWeek} bottles a week</b> (0.5 L) for a year, ` +
    `that is <b>${bottles.toLocaleString("en-US")} bottles</b> (${fmt(kg / 1000)} t of PET). ` +
    `It saves about <b>${fmt((kg * KWH_PER_KG) / 1000, 0)} MWh</b> of energy and avoids about <b>${fmt((kg * CO2_KG_PER_KG) / 1000)} t of CO₂</b>.`;
}

// ---------------- methods ----------------
function methods(meta) {
  const p = meta.methods.passive, a = meta.methods.active;
  $("m-ranges").textContent = `Passive: ${p.points} points in ${p.cities} cities, weekly, ${p.first} to ${p.last} (${p.pollutants.join(", ")}). ` +
    `Active: ${a.points} stations in ${a.cities} cities, daily, ${a.first} to ${a.last} (${a.pollutants.join(", ")}).`;
  const n = (x) => x.toLocaleString("en-US");
  $("m-steps").innerHTML = [
    `Read both sheets: ${n(p.rows_raw)} passive and ${n(a.rows_raw)} active samples.`,
    `Converted ${n(a.converted_2023)} of ${n(a.rows_2023)} active samples from 2023, which were recorded in mg/m³, to µg/m³ (×1000). A value is converted only when that brings it in line with the station's other years.`,
    `Removed values more than ${meta.outlier_factor}× the station's median as entry errors: ${n(p.outliers_removed)} passive and ${n(a.outliers_removed)} active (about 0.1%).`,
    `Averaged each point by year, and each city by month (the mean of its points, so a dense city doesn't count twice).`,
  ].map((s) => `<li>${s}</li>`).join("");
}

// ---------------- start ----------------
async function main() {
  const [st, sy, cm, meta] = await Promise.all(["stations", "station_year", "city_month", "meta"]
    .map((n) => fetch(`data/${n}.json`).then((r) => r.json())));
  stations = new Map(toObjects(st).map((s) => [s.station, s]));
  stationYear = toObjects(sy).map((r) => ({ ...r, method: stations.get(r.station).method, city: stations.get(r.station).city }));
  cityMonth = toObjects(cm);
  hero();
  methods(meta);
  initControls();
  update();
  initCalc();
}
main().catch((err) => {
  console.error(err);
  document.querySelector(".hero .lead").textContent = "Could not load the data. Open the page through a web server (for example GitHub Pages).";
});
