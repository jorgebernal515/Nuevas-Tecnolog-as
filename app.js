/* ============================================================
   Dashboard Matrícula 2026 · Universidad de México
   Lógica interactiva: filtros, KPIs, gráficas y tabla
   ============================================================ */

const REG = DATA.registros;
const RESUMEN = DATA.resumen;

const nf = new Intl.NumberFormat("es-MX");
const pct = (n, d) => (d ? ((n / d) * 100).toFixed(1) : "0.0") + "%";

/* ---------- Paleta ---------- */
const PALETTE = [
  "#0f7a52", "#17a06b", "#7dd3a8", "#e8a33d", "#d96b4b",
  "#7c6bd6", "#3d7ea6", "#d6669a", "#8aa63d", "#b06a3d",
  "#4aa6a6", "#a64a7c"
];
const colorAt = (i) => PALETTE[i % PALETTE.length];

/* ---------- Estado ---------- */
const state = {
  filters: {
    nivel: "",
    genero: "",
    estadoOrigen: "",
    sede: "",
    categoria: "",
    lengua: "",
    afro: "",
    discapacidad: ""
  },
  search: "",
  sortKey: "num",
  sortDir: "asc",
  page: 1,
  pageSize: 15
};

const charts = {};

/* ---------- Utilidades ---------- */
function uniq(arr) {
  return [...new Set(arr.filter((v) => v !== null && v !== undefined && v !== ""))].sort((a, b) =>
    a.localeCompare(b, "es")
  );
}

function countBy(records, key) {
  const map = new Map();
  for (const r of records) {
    const v = r[key];
    if (v === null || v === undefined || v === "") continue;
    map.set(v, (map.get(v) || 0) + 1);
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

function getFiltered() {
  const f = state.filters;
  const q = state.search.trim().toLowerCase();

  return REG.filter((r) => {
    if (f.nivel && r.nivel !== f.nivel) return false;
    if (f.genero && r.genero !== f.genero) return false;
    if (f.estadoOrigen && r.estadoOrigen !== f.estadoOrigen) return false;
    if (f.sede && r.estadoSede !== f.sede) return false;
    if (f.categoria && r.categoria !== f.categoria) return false;
    if (f.lengua && r.lengua !== f.lengua) return false;
    if (f.afro && r.afro !== f.afro) return false;
    if (f.discapacidad) {
      const has = r.discapacidad === "SI";
      if (f.discapacidad === "SI" && !has) return false;
      if (f.discapacidad === "NO" && has) return false;
    }
    if (q) {
      const hay =
        (r.programa || "").toLowerCase().includes(q) ||
        (r.estadoOrigen || "").toLowerCase().includes(q) ||
        (r.estadoSede || "").toLowerCase().includes(q) ||
        (r.lengua || "").toLowerCase().includes(q) ||
        (r.nivel || "").toLowerCase().includes(q) ||
        (r.categoria || "").toLowerCase().includes(q) ||
        (r.genero || "").toLowerCase().includes(q);
      if (!hay) return false;
    }
    return true;
  });
}

/* ---------- Filtros (poblar selects) ---------- */
const FILTER_DEFS = [
  { id: "f-nivel", key: "nivel", values: () => uniq(REG.map((r) => r.nivel)) },
  { id: "f-genero", key: "genero", values: () => uniq(REG.map((r) => r.genero)) },
  { id: "f-estado", key: "estadoOrigen", values: () => uniq(REG.map((r) => r.estadoOrigen)) },
  { id: "f-sede", key: "sede", values: () => uniq(REG.map((r) => r.estadoSede)) },
  { id: "f-categoria", key: "categoria", values: () => uniq(REG.map((r) => r.categoria)) },
  { id: "f-lengua", key: "lengua", values: () => uniq(REG.map((r) => r.lengua)) },
  { id: "f-afro", key: "afro", values: () => ["SI", "NO"] },
  { id: "f-discapacidad", key: "discapacidad", values: () => ["SI", "NO"] }
];

function initFilters() {
  FILTER_DEFS.forEach((def) => {
    const sel = document.getElementById(def.id);
    if (!sel) return;
    def.values().forEach((v) => {
      const opt = document.createElement("option");
      opt.value = v;
      opt.textContent = v;
      sel.appendChild(opt);
    });
    sel.addEventListener("change", () => {
      state.filters[def.key] = sel.value;
      state.page = 1;
      render();
    });
  });

  const reset = document.getElementById("btn-reset");
  reset.addEventListener("click", () => {
    state.filters = {
      nivel: "", genero: "", estadoOrigen: "", sede: "",
      categoria: "", lengua: "", afro: "", discapacidad: ""
    };
    state.search = "";
    state.page = 1;
    FILTER_DEFS.forEach((def) => {
      const sel = document.getElementById(def.id);
      if (sel) sel.value = "";
    });
    const search = document.getElementById("table-search");
    if (search) search.value = "";
    render();
  });

  const search = document.getElementById("table-search");
  let t;
  search.addEventListener("input", () => {
    clearTimeout(t);
    t = setTimeout(() => {
      state.search = search.value;
      state.page = 1;
      render();
    }, 180);
  });

  const pageSize = document.getElementById("page-size");
  pageSize.addEventListener("change", () => {
    state.pageSize = Number(pageSize.value);
    state.page = 1;
    renderTable(getFiltered());
  });

  document.getElementById("btn-json").addEventListener("click", downloadJSON);
  document.getElementById("btn-csv").addEventListener("click", downloadCSV);
}

/* ---------- KPIs ---------- */
function renderKPIs(records) {
  const total = records.length;
  const mujeres = records.filter((r) => r.genero === "Femenino").length;
  const hombres = records.filter((r) => r.genero === "Masculino").length;
  const edades = records.map((r) => r.edad).filter((e) => Number.isFinite(e));
  const edadProm = edades.length ? edades.reduce((a, b) => a + b, 0) / edades.length : 0;
  const edadMin = edades.length ? Math.min(...edades) : 0;
  const edadMax = edades.length ? Math.max(...edades) : 0;

  const indigenas = records.filter((r) => r.lengua && r.lengua !== "ESPAÑOL").length;
  const lenguas = new Set(records.filter((r) => r.lengua && r.lengua !== "ESPAÑOL").map((r) => r.lengua)).size;
  const afro = records.filter((r) => r.afro === "SI").length;
  const disc = records.filter((r) => r.discapacidad === "SI").length;
  const programas = new Set(records.map((r) => r.programa).filter(Boolean)).size;

  setKPI("kpi-total", nf.format(total), `${nf.format(programas)} programas educativos`);
  setKPI("kpi-mujeres", pct(mujeres, total), `${nf.format(mujeres)} mujeres · ${nf.format(hombres)} hombres`);
  setKPI("kpi-edad", edadProm.toFixed(1) + " años", `Rango ${edadMin} – ${edadMax} años`);
  setKPI("kpi-indigenas", nf.format(indigenas), `${lenguas} lenguas originarias distintas`);
  setKPI("kpi-afro", pct(afro, total), `${nf.format(afro)} estudiantes afrodescendientes`);
  setKPI("kpi-disc", pct(disc, total), `${nf.format(disc)} estudiantes con discapacidad`);
}

function setKPI(id, value, sub) {
  const el = document.getElementById(id);
  if (!el) return;
  el.querySelector(".kpi-value").textContent = value;
  el.querySelector(".kpi-sub").textContent = sub;
}

/* ---------- Chart helpers ---------- */
function destroyChart(id) {
  if (charts[id]) {
    charts[id].destroy();
    delete charts[id];
  }
}

function makeChart(id, config) {
  destroyChart(id);
  const canvas = document.getElementById(id);
  if (!canvas) return;
  const box = canvas.parentElement;
  const oldMsg = box.querySelector(".chart-empty");
  if (oldMsg) oldMsg.remove();
  canvas.style.display = "";
  if (typeof Chart === "undefined") {
    canvas.style.display = "none";
    const msg = document.createElement("div");
    msg.className = "chart-empty empty";
    msg.textContent = "No se pudo cargar Chart.js (sin conexión).";
    box.appendChild(msg);
    return;
  }
  charts[id] = new Chart(canvas, config);
}

function showEmptyChart(id, message) {
  destroyChart(id);
  const canvas = document.getElementById(id);
  if (!canvas) return;
  const box = canvas.parentElement;
  canvas.style.display = "none";
  if (!box.querySelector(".chart-empty")) {
    const msg = document.createElement("div");
    msg.className = "chart-empty empty";
    msg.textContent = message;
    box.appendChild(msg);
  }
}

function doughnut(id, labels, values, colors) {
  const total = values.reduce((a, b) => a + b, 0);
  makeChart(id, {
    type: "doughnut",
    data: {
      labels,
      datasets: [{
        data: values,
        backgroundColor: colors,
        borderColor: "#fff",
        borderWidth: 3,
        hoverOffset: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "62%",
      plugins: {
        legend: {
          position: "bottom",
          labels: { boxWidth: 11, boxHeight: 11, usePointStyle: true, padding: 14, font: { size: 11.5 } }
        },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const v = ctx.parsed;
              return ` ${ctx.label}: ${nf.format(v)} (${pct(v, total)})`;
            }
          }
        }
      }
    }
  });
}

function barChart(id, labels, values, horizontal, colors) {
  makeChart(id, {
    type: "bar",
    data: {
      labels,
      datasets: [{
        data: values,
        backgroundColor: colors || labels.map((_, i) => colorAt(i)),
        borderRadius: 7,
        borderSkipped: false,
        maxBarThickness: 34
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: horizontal ? "y" : "x",
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: { label: (ctx) => ` ${nf.format(ctx.parsed[horizontal ? "x" : "y"])} estudiantes` }
        }
      },
      scales: {
        x: {
          beginAtZero: true,
          grid: { color: "#edf2ef", drawBorder: false },
          ticks: { font: { size: 11 }, color: "#5b6f66", precision: 0 }
        },
        y: {
          grid: { display: false },
          ticks: {
            font: { size: 11 },
            color: "#33493f",
            callback: function (val) {
              const label = String(this.getLabelForValue(val));
              return label.length > 34 ? label.slice(0, 32) + "…" : label;
            }
          }
        }
      }
    }
  });
}

/* ---------- Gráficas ---------- */
function renderCharts(records) {
  const total = records.length;

  // 1. Género
  const gen = countBy(records, "genero");
  const genColors = gen.map((g) =>
    g[0] === "Femenino" ? "#d6669a" : g[0] === "Masculino" ? "#3d7ea6" : "#7c6bd6"
  );
  doughnut("chartGenero", gen.map((g) => g[0]), gen.map((g) => g[1]), genColors);

  // 2. Nivel académico
  const niv = countBy(records, "nivel");
  doughnut("chartNivel", niv.map((g) => g[0]), niv.map((g) => g[1]),
    ["#0f7a52", "#e8a33d", "#7c6bd6"]);

  // 3. Top estados de origen
  const est = countBy(records, "estadoOrigen").slice(0, 12);
  barChart("chartEstados", est.map((e) => e[0]), est.map((e) => e[1]), true,
    est.map((_, i) => colorAt(i)));

  // 4. Sede
  const sede = countBy(records, "estadoSede").slice(0, 10);
  barChart("chartSede", sede.map((e) => e[0]), sede.map((e) => e[1]), false,
    sede.map((_, i) => colorAt(i + 2)));

  // 5. Top programas
  const prog = countBy(records, "programa").slice(0, 10);
  barChart("chartProgramas", prog.map((e) => e[0]), prog.map((e) => e[1]), true,
    prog.map((_, i) => colorAt(i + 4)));

  // 6. Lenguas originarias
  const len = countBy(records.filter((r) => r.lengua && r.lengua !== "ESPAÑOL"), "lengua").slice(0, 12);
  barChart("chartLenguas", len.map((e) => e[0]), len.map((e) => e[1]), true,
    len.map((_, i) => colorAt(i + 6)));

  // 7. Histograma de edad
  const bins = [
    { label: "15-17", min: 15, max: 17 },
    { label: "18-20", min: 18, max: 20 },
    { label: "21-23", min: 21, max: 23 },
    { label: "24-26", min: 24, max: 26 },
    { label: "27-29", min: 27, max: 29 },
    { label: "30-34", min: 30, max: 34 },
    { label: "35-39", min: 35, max: 39 },
    { label: "40-49", min: 40, max: 49 },
    { label: "50+", min: 50, max: 200 }
  ];
  const ageCounts = bins.map((b) => records.filter((r) => r.edad >= b.min && r.edad <= b.max).length);
  barChart("chartEdad", bins.map((b) => b.label), ageCounts, false,
    bins.map((_, i) => colorAt(i)));

  // 8. Tipo de discapacidad
  const disc = countBy(records.filter((r) => r.discapacidad === "SI" && r.tipoDiscapacidad), "tipoDiscapacidad");
  const discLabels = disc.map((d) => d[0]);
  const discValues = disc.map((d) => d[1]);
  if (!disc.length) {
    showEmptyChart("chartDiscapacidad", "Sin registros de discapacidad con los filtros actuales.");
  } else {
    barChart("chartDiscapacidad", discLabels, discValues, true,
      discLabels.map((_, i) => colorAt(i + 8)));
  }

  // 9. Categoría (tipo de beca / sostenimiento)
  const cat = countBy(records, "categoria");
  doughnut("chartCategoria", cat.map((c) => c[0]), cat.map((c) => c[1]),
    cat.map((_, i) => colorAt(i + 1)));
}

/* ---------- Tabla ---------- */
const COLUMNS = [
  { key: "num", label: "Núm", numeric: true },
  { key: "genero", label: "Género" },
  { key: "edad", label: "Edad", numeric: true },
  { key: "nivel", label: "Nivel académico" },
  { key: "programa", label: "Programa educativo" },
  { key: "estadoOrigen", label: "Estado origen" },
  { key: "estadoSede", label: "Sede" },
  { key: "lengua", label: "Lengua" },
  { key: "afro", label: "Afrodesc." },
  { key: "discapacidad", label: "Discapacidad" }
];

const nivelPill = {
  "LICENCIATURA": "pill-green",
  "MEDIO SUPERIOR": "pill-amber",
  "POSGRADO": "pill-violet"
};

function sortRecords(records) {
  const { sortKey, sortDir } = state;
  const dir = sortDir === "asc" ? 1 : -1;
  return [...records].sort((a, b) => {
    let va = a[sortKey];
    let vb = b[sortKey];
    if (va === null || va === undefined) va = "";
    if (vb === null || vb === undefined) vb = "";
    if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
    return String(va).localeCompare(String(vb), "es") * dir;
  });
}

function renderTable(records) {
  const sorted = sortRecords(records);
  const totalPages = Math.max(1, Math.ceil(sorted.length / state.pageSize));
  if (state.page > totalPages) state.page = totalPages;
  const start = (state.page - 1) * state.pageSize;
  const pageRows = sorted.slice(start, start + state.pageSize);

  // Cabecera
  const thead = document.getElementById("table-head");
  thead.innerHTML = COLUMNS.map((c) => {
    const sortedCls = state.sortKey === c.key ? "sorted" : "";
    const arrow = state.sortKey === c.key ? (state.sortDir === "asc" ? "▲" : "▼") : "↕";
    return `<th class="${sortedCls}" data-key="${c.key}">${c.label}<span class="arrow">${arrow}</span></th>`;
  }).join("");
  thead.querySelectorAll("th").forEach((th) => {
    th.addEventListener("click", () => {
      const key = th.dataset.key;
      if (state.sortKey === key) {
        state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
      } else {
        state.sortKey = key;
        state.sortDir = "asc";
      }
      renderTable(getFiltered());
    });
  });

  // Cuerpo
  const tbody = document.getElementById("table-body");
  if (!pageRows.length) {
    tbody.innerHTML = `<tr><td colspan="${COLUMNS.length}"><div class="empty">No se encontraron registros con los filtros seleccionados.</div></td></tr>`;
  } else {
    tbody.innerHTML = pageRows.map((r) => {
      const nivelCls = nivelPill[r.nivel] || "pill-gray";
      const disc = r.discapacidad === "SI"
        ? `<span class="pill pill-red" title="${r.tipoDiscapacidad || ""}">Sí</span>`
        : `<span class="pill pill-gray">No</span>`;
      const afro = r.afro === "SI"
        ? `<span class="pill pill-blue">Sí</span>`
        : `<span class="pill pill-gray">No</span>`;
      const lengua = r.lengua === "ESPAÑOL"
        ? `<span class="pill pill-gray">Español</span>`
        : `<span class="pill pill-green">${r.lengua || "—"}</span>`;
      return `<tr>
        <td>${r.num}</td>
        <td>${r.genero || "—"}</td>
        <td>${r.edad}</td>
        <td><span class="pill ${nivelCls}">${r.nivel || "—"}</span></td>
        <td class="programa-cell"><span title="${r.programa || ""}">${r.programa || "—"}</span></td>
        <td>${r.estadoOrigen || "—"}</td>
        <td>${r.estadoSede || "—"}</td>
        <td>${lengua}</td>
        <td>${afro}</td>
        <td>${disc}</td>
      </tr>`;
    }).join("");
  }

  // Meta
  const from = sorted.length ? start + 1 : 0;
  const to = Math.min(start + state.pageSize, sorted.length);
  document.getElementById("table-meta").textContent =
    `${nf.format(from)}–${nf.format(to)} de ${nf.format(sorted.length)} registros`;

  // Paginación
  renderPagination(totalPages);
}

function renderPagination(totalPages) {
  const box = document.getElementById("pagination");
  const p = state.page;
  const btns = [];

  btns.push(`<button data-p="1" ${p === 1 ? "disabled" : ""}>«</button>`);
  btns.push(`<button data-p="${p - 1}" ${p === 1 ? "disabled" : ""}>‹</button>`);

  const windowSize = 5;
  let startP = Math.max(1, p - Math.floor(windowSize / 2));
  let endP = Math.min(totalPages, startP + windowSize - 1);
  startP = Math.max(1, endP - windowSize + 1);

  for (let i = startP; i <= endP; i++) {
    btns.push(`<button data-p="${i}" class="${i === p ? "active" : ""}">${i}</button>`);
  }

  btns.push(`<button data-p="${p + 1}" ${p === totalPages ? "disabled" : ""}>›</button>`);
  btns.push(`<button data-p="${totalPages}" ${p === totalPages ? "disabled" : ""}>»</button>`);

  box.innerHTML =
    `<span class="info">Página ${p} de ${totalPages}</span>` + btns.join("");

  box.querySelectorAll("button[data-p]").forEach((b) => {
    b.addEventListener("click", () => {
      state.page = Number(b.dataset.p);
      renderTable(getFiltered());
    });
  });
}

/* ---------- Descargas ---------- */
function downloadJSON() {
  const payload = { registros: getFiltered(), resumen: RESUMEN };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "universidad_mexico_filtrado.json";
  a.click();
  URL.revokeObjectURL(a.href);
}

function downloadCSV() {
  const rows = getFiltered();
  const cols = COLUMNS.map((c) => c.key);
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [COLUMNS.map((c) => esc(c.label)).join(",")];
  rows.forEach((r) => lines.push(cols.map((k) => esc(r[k])).join(",")));
  const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "universidad_mexico_filtrado.csv";
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ---------- Render global ---------- */
function updateFilterCount(records) {
  const active = Object.values(state.filters).filter(Boolean).length + (state.search ? 1 : 0);
  const el = document.getElementById("filter-count");
  el.innerHTML = `${active} filtro${active === 1 ? "" : "s"} activo${active === 1 ? "" : "s"} · <b>${nf.format(records.length)}</b> de ${nf.format(REG.length)} estudiantes`;
}

function render() {
  const records = getFiltered();
  renderKPIs(records);
  renderCharts(records);
  renderTable(records);
  updateFilterCount(records);
}

/* ---------- Init ---------- */
document.addEventListener("DOMContentLoaded", () => {
  if (typeof Chart !== "undefined") {
    Chart.defaults.font.family = '"Inter", "Segoe UI", system-ui, sans-serif';
    Chart.defaults.color = "#5b6f66";
  }
  initFilters();
  render();
});
