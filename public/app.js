// ---- Helpers
const $ = (sel) => document.querySelector(sel);

const el = (tag, attrs = {}, children = []) => {
  const n = document.createElementls(tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (k === "class") n.className = v;
    else if (k.startsWith("data-")) n.setAttribute(k, v);
    else if (k === "text") n.textContent = v;
    else n.setAttribute(k, v);
  });
  children.forEach((c) => n.appendChild(c));
  return n;
};

function toLocalInputValue(date) {
  // datetime-local expects "YYYY-MM-DDTHH:MM"
  const pad = (x) => String(x).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function parseLocalInputToISO(v) {
  // v like "2025-12-23T20:10"
  // treat as local time, convert to ISO
  const d = new Date(v);
  return d.toISOString();
}

// -----------------------------------------------------------------------------
// v2 additions: algorithm selector + right-click curated metrics
// -----------------------------------------------------------------------------

let selectedAlgo = "hdbscan";

function wireAlgoTabs() {
  const btns = Array.from(document.querySelectorAll(".pill.algo"));
  if (!btns.length) return;

  btns.forEach((b) => {
    b.addEventListener("click", () => {
      selectedAlgo = b.dataset.algo || "hdbscan";
      btns.forEach((x) => {
        const on = (x.dataset.algo || "hdbscan") === selectedAlgo;
        x.classList.toggle("active", on);
        x.setAttribute("aria-selected", on ? "true" : "false");
      });
    });
  });
}

const CURATED_METRICS = {
  "DISGUISE-GX": {
    statusLine: "Potential anomaly detected (cluster deviation)",
    signal: "Stable baseline with minor variance",
    topDriver: "CPU + network jitter correlation (mock)",
    impact: "Playback risk: low-to-moderate (mock)",
    guidance:
      "If anomaly persists > 5 minutes, escalate to Engineering. Check recent changes, power events, and PTP offsets if applicable.",
  },
  "DISGUISE-RX": {
    statusLine: "Normal operating pattern",
    signal: "Stable baseline with minor variance",
    topDriver: "CPU + network jitter correlation (mock)",
    impact: "Playback risk: low-to-moderate (mock)",
    guidance:
      "If anomaly persists > 5 minutes, escalate to Engineering. Check recent changes, power events, and PTP offsets if applicable.",
  },
  IMONNIT: {
    statusLine: "Normal operating pattern",
    signal: "Sensors within expected range (mock)",
    topDriver: "Environmental variance (mock)",
    impact: "Operational risk: low (mock)",
    guidance:
      "If thresholds exceeded, validate power/ambient changes and confirm sensor calibration.",
  },
  "7THSENSE": {
    statusLine: "Normal operating pattern",
    signal: "Playback pipeline stable (mock)",
    topDriver: "Disk I/O variance (mock)",
    impact: "Playback risk: low (mock)",
    guidance: "If jitter observed, verify storage path, NIC stats, and clock sync.",
  },
  PTP: {
    statusLine: "Normal operating pattern",
    signal: "Offset within tolerance (mock)",
    topDriver: "Network timing (mock)",
    impact: "Timing risk: low (mock)",
    guidance:
      "If offsets drift, validate grandmaster state and switch timing profile.",
  },
  "G&D": {
    statusLine: "Normal operating pattern",
    signal: "KVM sessions healthy (mock)",
    topDriver: "Session reconnects (mock)",
    impact: "Operator control risk: low (mock)",
    guidance:
      "If drops occur, check endpoint link stability and firmware versions.",
  },
};

function openMetricsForSystemLabel(systemLabel) {
  // Matches system.label (what your UI shows), not system.id.
  const m = CURATED_METRICS[systemLabel] || CURATED_METRICS["PTP"];

  // Reuse the existing modal DOM nodes
  modalTitle.textContent = systemLabel;
  modalHeadline.textContent = m.statusLine;

  // Force metrics tab active visually
  tabMetrics.classList.add("active");
  tabLogs.classList.remove("active");

  // Put curated content straight into modalBody (no fetch)
  modalBody.innerHTML = `
    <div class="card">
      <div class="cardTitle">High-level metrics summary</div>
      <div class="kv">
        <div class="k">Signal</div><div class="v">${m.signal}</div>
        <div class="k">Top driver</div><div class="v">${m.topDriver}</div>
        <div class="k">Impact</div><div class="v">${m.impact}</div>
      </div>
    </div>

    <div class="card">
      <div class="cardTitle">Operator guidance</div>
      <div class="placeholder">${m.guidance}</div>
    </div>
  `;

  // Show modal
  modal.hidden = false;
  modalBackdrop.hidden = false;
  modal.setAttribute("aria-hidden", "false");
}

function wireSystemRightClick(btnEl, systemLabel) {
  btnEl.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    // Right-click = curated metrics view
    openMetricsForSystemLabel(systemLabel);
  });
}

function renderPlaceholderAnalysis(algoLabel) {
  resultsBody.innerHTML = `
    <div class="placeholderCard">
      <div class="title">${algoLabel} placeholder</div>
      <div class="muted">Status: UI placeholder only. Logic will be wired after aesthetics are confirmed.</div>
      <br/>
      <div><b>Inputs (planned):</b> Prometheus window metrics + derived features</div>
      <div><b>Outputs (planned):</b> anomaly/change narrative + confidence + drill-down links</div>
    </div>
  `;
}

// -----------------------------------------------------------------------------
// Modal controls (v1 preserved)
// -----------------------------------------------------------------------------

const modal = $("#modal");
const modalBackdrop = $("#modalBackdrop");
const modalClose = $("#modalClose");
const modalTitle = $("#modalTitle");
const modalHeadline = $("#modalHeadline");
const modalBody = $("#modalBody");
const tabMetrics = $("#tabMetrics");
const tabLogs = $("#tabLogs");

let currentSystem = null;

function openModal(system) {
  currentSystem = system;
  modalTitle.textContent = system.label;
  modalHeadline.textContent = system.headline || "Status unknown";
  modal.hidden = false;
  modalBackdrop.hidden = false;
  modal.setAttribute("aria-hidden", "false");
  activateTab("metrics");
}

function closeModal() {
  modal.hidden = true;
  modalBackdrop.hidden = true;
  modal.setAttribute("aria-hidden", "true");
  modalBody.innerHTML = "";
  currentSystem = null;
}

modalClose.addEventListener("click", closeModal);
modalBackdrop.addEventListener("click", closeModal);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !modal.hidden) closeModal();
});

function setTabActive(which) {
  tabMetrics.classList.toggle("active", which === "metrics");
  tabLogs.classList.toggle("active", which === "logs");
}

async function activateTab(which) {
  // If opened via right-click curated metrics, currentSystem may be null.
  // In that case, do not attempt fetch; tab clicks should do nothing.
  if (!currentSystem) return;

  setTabActive(which);
  modalBody.innerHTML = `<div class="placeholder">Loading...</div>`;

  try {
    if (which === "metrics") {
      const r = await fetch(`/api/system/${currentSystem.id}/metrics`);
      const j = await r.json();

      const kv = el("div", { class: "kv" }, []);
      j.summary.forEach(({ k, v }) => {
        kv.appendChild(el("div", { class: "k", text: k }));
        kv.appendChild(el("div", { text: v }));
      });

      const card = el("div", { class: "card" }, [
        el("div", { class: "cardTitle", text: "High-level metrics summary" }),
        kv,
      ]);

      const card2 = el("div", { class: "card" }, [
        el("div", { class: "cardTitle", text: "Operator guidance" }),
        el("div", {
          class: "placeholder",
          text: (j.highlights || []).join(" "),
        }),
      ]);

      modalBody.innerHTML = "";
      modalBody.appendChild(card);
      modalBody.appendChild(card2);
    }

    if (which === "logs") {
      const r = await fetch(`/api/system/${currentSystem.id}/logs`);
      const j = await r.json();

      modalBody.innerHTML = "";
      modalBody.appendChild(
        el("div", { class: "card" }, [
          el("div", { class: "cardTitle", text: "Important logs (high-level)" }),
          el("div", { class: "placeholder", text: `Window: ${j.window}` }),
        ])
      );

      (j.important || []).forEach((line) => {
        const lvl = (line.lvl || "INFO").toLowerCase();
        const badgeClass = lvl.includes("warn")
          ? "warn"
          : lvl.includes("err")
          ? "err"
          : "info";

        modalBody.appendChild(
          el("div", { class: "logLine" }, [
            el("div", { class: "logMeta" }, [
              el("span", {
                class: `badge ${badgeClass}`,
                text: line.lvl || "INFO",
              }),
              el("span", { text: line.ts }),
            ]),
            el("div", { text: line.msg }),
          ])
        );
      });
    }
  } catch (err) {
    modalBody.innerHTML = `<div class="placeholder">Failed to load: ${String(
      err
    )}</div>`;
  }
}

tabMetrics.addEventListener("click", () => activateTab("metrics"));
tabLogs.addEventListener("click", () => activateTab("logs"));

// -----------------------------------------------------------------------------
// Systems row render + polling anomaly status (v1 preserved + right-click hook)
// -----------------------------------------------------------------------------

const systemsRow = $("#systemsRow");
const analysisSystem = $("#analysisSystem");

let lastSystems = [];

function renderSystems(systems) {
  systemsRow.innerHTML = "";
  systems.forEach((s) => {
    const btn = el(
      "button",
      {
        class: "sysBtn",
        "data-status": s.status || "unknown",
        "aria-label": `${s.label} status button`,
      },
      [
        el("div", { class: "sysRing" }),
        el("div", { class: "sysLabel", text: s.label }),
        el("div", {
          class: "sysSmall",
          text: (s.status || "unknown").toUpperCase(),
        }),
      ]
    );

    // Left click: original behavior
    btn.addEventListener("click", () => openModal(s));

    // Right click: curated metrics (v2)
    wireSystemRightClick(btn, s.label);

    systemsRow.appendChild(btn);
  });
}

function renderSystemDropdown(systems) {
  analysisSystem.innerHTML = "";
  systems.forEach((s) => {
    analysisSystem.appendChild(el("option", { value: s.id, text: s.label }));
  });
}

async function pollAnomalies() {
  try {
    const r = await fetch("/api/anomalies");
    const j = await r.json();
    lastSystems = j.systems || [];
    renderSystems(lastSystems);
    if (analysisSystem.options.length === 0) renderSystemDropdown(lastSystems);
  } catch {
    // keep UI stable if endpoint fails
  }
}

// -----------------------------------------------------------------------------
// Analysis pane actions (v1 preserved + v2 algorithm dispatch)
// -----------------------------------------------------------------------------

const analysisStart = $("#analysisStart");
const analysisEnd = $("#analysisEnd");
const btnRunAnalysis = $("#btnRunAnalysis");
const btnLast3d = $("#btnLast3d");
const btnLast24h = $("#btnLast24h");
const resultsBody = $("#resultsBody");

function setWindowLastDays(days) {
  const end = new Date();
  const start = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  analysisStart.value = toLocalInputValue(start);
  analysisEnd.value = toLocalInputValue(end);
}

btnLast3d.addEventListener("click", () => setWindowLastDays(3));
btnLast24h.addEventListener("click", () => setWindowLastDays(1));

async function runHdbscanQuery() {
  const system_id = analysisSystem.value;
  const start_iso = parseLocalInputToISO(analysisStart.value);
  const end_iso = parseLocalInputToISO(analysisEnd.value);

  resultsBody.innerHTML = `<div class="placeholder">Running query...</div>`;

  try {
    const r = await fetch("/api/query", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ system_id, start_iso, end_iso }),
    });
    const j = await r.json();

    resultsBody.innerHTML = "";

    (j.results || []).forEach((block) => {
      if (block.kind === "operator_summary") {
        resultsBody.appendChild(
          el("div", { class: "card" }, [
            el("div", { class: "cardTitle", text: "Operator summary" }),
            el("div", { class: "placeholder", text: block.text }),
          ])
        );
      }

      if (block.kind === "key_markers") {
        const kv = el("div", { class: "kv" }, []);
        (block.items || []).forEach((it) => {
          kv.appendChild(el("div", { class: "k", text: it.t }));
          kv.appendChild(el("div", { text: `${it.v} — ${it.note}` }));
        });

        resultsBody.appendChild(
          el("div", { class: "card" }, [
            el("div", { class: "cardTitle", text: "Key markers" }),
            kv,
          ])
        );
      }
    });
  } catch (err) {
    resultsBody.innerHTML = `<div class="placeholder">Query failed: ${String(
      err
    )}</div>`;
  }
}

btnRunAnalysis.addEventListener("click", async () => {
  // v2 algorithm dispatch
  if (selectedAlgo === "hdbscan") {
    return runHdbscanQuery();
  }
  if (selectedAlgo === "bayesian")
    return renderPlaceholderAnalysis("Bayesian (BOCPD)");
  if (selectedAlgo === "iforest")
    return renderPlaceholderAnalysis("Isolation Forest (iForest)");
  if (selectedAlgo === "arima") return renderPlaceholderAnalysis("ARIMA");

  // fallback
  return runHdbscanQuery();
});

// -----------------------------------------------------------------------------
// Neuron-globe animation (turquoise) (v1 preserved)
// -----------------------------------------------------------------------------

function startGlobe() {
  const canvas = $("#globeCanvas");
  const ctx = canvas.getContext("2d");

  const W = canvas.width;
  const H = canvas.height;
  const cx = W / 2;
  const cy = H / 2;
  const R = Math.min(W, H) * 0.42;

  const nodes = [];
  const N = 34;
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * R;
    nodes.push({
      x: cx + Math.cos(a) * r,
      y: cy + Math.sin(a) * r,
      vx: (Math.random() - 0.5) * 0.25,
      vy: (Math.random() - 0.5) * 0.25,
    });
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    // subtle sphere shading
    const grad = ctx.createRadialGradient(
      cx - R * 0.25,
      cy - R * 0.25,
      R * 0.1,
      cx,
      cy,
      R * 1.2
    );
    grad.addColorStop(0, "rgba(57,215,208,0.14)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.05, 0, Math.PI * 2);
    ctx.fill();

    // connections
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[i].x - nodes[j].x;
        const dy = nodes[i].y - nodes[j].y;
        const d2 = dx * dx + dy * dy;
        const maxD = 48;
        if (d2 < maxD * maxD) {
          const a = 1 - Math.sqrt(d2) / maxD;
          ctx.strokeStyle = `rgba(57,215,208,${0.22 * a})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(nodes[i].x, nodes[i].y);
          ctx.lineTo(nodes[j].x, nodes[j].y);
          ctx.stroke();
        }
      }
    }

    // nodes
    nodes.forEach((n) => {
      ctx.fillStyle = "rgba(57,215,208,0.85)";
      ctx.beginPath();
      ctx.arc(n.x, n.y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    });

    // border ring
    ctx.strokeStyle = "rgba(57,215,208,0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.05, 0, Math.PI * 2);
    ctx.stroke();
  }

  function step() {
    nodes.forEach((n) => {
      n.x += n.vx;
      n.y += n.vy;

      const dx = n.x - cx;
      const dy = n.y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // keep within sphere
      if (dist > R) {
        const ux = dx / dist;
        const uy = dy / dist;
        n.x = cx + ux * R;
        n.y = cy + uy * R;
        n.vx *= -1;
        n.vy *= -1;
      }
    });

    draw();
    requestAnimationFrame(step);
  }

  step();
}

// -----------------------------------------------------------------------------
// Boot
// -----------------------------------------------------------------------------

document.addEventListener("DOMContentLoaded", () => {
  wireAlgoTabs();
});

setWindowLastDays(3);
pollAnomalies();
setInterval(pollAnomalies, 3000);
startGlobe();
