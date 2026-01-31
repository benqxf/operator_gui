/**
 * Pythagoras Analasis - Operator GUI (Mock backend)
 * - Serves a Dracula-themed frontend
 * - Exposes mock endpoints you can later wire to:
 *   - HDBSCAN anomaly flags
 *   - ClickHouse queries (Pythagoras TP)
 *   - Log pipelines (OpenSearch / filesystem / Loki / etc.)
 */

const express = require("express");
const path = require("path");

const app = express();
app.use(express.json({ limit: "1mb" }));

// ---- Config
const PORT = parseInt(process.env.PORT || "6020", 10);
const BIND_ADDR = process.env.BIND_ADDR || "0.0.0.0";

// ---- Static
app.use("/", express.static(path.join(__dirname, "public")));

// ---- Canonical systems list (IDs are stable keys)
const SYSTEMS = [
  { id: "disguise_gx", label: "DISGUISE-GX" },
  { id: "disguise_rx", label: "DISGUISE-RX" },
  { id: "imonnit", label: "IMONNIT" },
  { id: "seventh_sense", label: "7THSENSE" },
  { id: "ptp", label: "PTP" },
  { id: "gnd", label: "G&D" } // ID avoids '&' issues; UI label keeps "G&D"
];

// ---- Mock anomaly state (replace with real HDBSCAN outputs)
function mockAnomalyMap() {
  // deterministic-ish "random" for demo
  const now = Date.now();
  const phase = Math.floor(now / 6000); // change every 6s
  const anomalies = new Set();
  // rotate anomalies so operators can see behavior
  if (phase % 5 === 0) anomalies.add("disguise_gx");
  if (phase % 7 === 0) anomalies.add("ptp");
  if (phase % 11 === 0) anomalies.add("gnd");

  return SYSTEMS.map(s => ({
    ...s,
    status: anomalies.has(s.id) ? "anomaly" : "ok",
    // a short operator-friendly phrase (replace with your summary generator)
    headline: anomalies.has(s.id)
      ? "Potential anomaly detected (cluster deviation)"
      : "Normal operating pattern"
  }));
}

// ---- API: list systems + anomaly flag
app.get("/api/anomalies", (req, res) => {
  res.json({
    generated_at: new Date().toISOString(),
    systems: mockAnomalyMap()
  });
});

// ---- API: high-level metrics summary (operator-friendly)
app.get("/api/system/:id/metrics", (req, res) => {
  const { id } = req.params;
  const sys = SYSTEMS.find(s => s.id === id);
  if (!sys) return res.status(404).json({ error: "Unknown system id" });

  // Placeholder: replace with real “meaningful high level description”
  res.json({
    system: sys,
    window: "last_15m",
    summary: [
      { k: "Signal", v: "Stable baseline with minor variance" },
      { k: "Top driver", v: "CPU + network jitter correlation (mock)" },
      { k: "Impact", v: "Playback risk: low-to-moderate (mock)" }
    ],
    highlights: [
      "If anomaly persists > 5 minutes, escalate to Engineering.",
      "Check recent changes, power events, and PTP offsets if applicable."
    ]
  });
});

// ---- API: operator-friendly logs (top important lines)
app.get("/api/system/:id/logs", (req, res) => {
  const { id } = req.params;
  const sys = SYSTEMS.find(s => s.id === id);
  if (!sys) return res.status(404).json({ error: "Unknown system id" });

  // Placeholder: replace with ClickHouse/OpenSearch/Loki queries
  res.json({
    system: sys,
    window: "last_60m",
    important: [
      { ts: new Date(Date.now() - 3 * 60 * 1000).toISOString(), lvl: "WARN", msg: "Spike detected in event rate (mock)" },
      { ts: new Date(Date.now() - 2 * 60 * 1000).toISOString(), lvl: "INFO", msg: "Auto-baseline recomputed (mock)" },
      { ts: new Date(Date.now() - 1 * 60 * 1000).toISOString(), lvl: "WARN", msg: "Deviation score crossed threshold (mock)" }
    ]
  });
});

// ---- API: bottom “Analysis” query (system + time range)
app.post("/api/query", (req, res) => {
  const { system_id, start_iso, end_iso } = req.body || {};
  const sys = SYSTEMS.find(s => s.id === system_id);
  if (!sys) return res.status(400).json({ error: "Invalid system_id" });
  if (!start_iso || !end_iso) return res.status(400).json({ error: "start_iso and end_iso required" });

  // Placeholder: replace with ClickHouse queries (Pythagoras TP)
  res.json({
    system: sys,
    start_iso,
    end_iso,
    results: [
      {
        kind: "operator_summary",
        text:
          "Within the selected window, the system shows a pattern consistent with baseline, with brief deviations. If repeated within 3 days, correlate with power/thermal/PTP events."
      },
      {
        kind: "key_markers",
        items: [
          { t: "Deviation score", v: "0.62 (mock)", note: "Threshold 0.70" },
          { t: "Peak event rate", v: "1.8x (mock)", note: "Short-lived" },
          { t: "Most likely subsystem", v: "Network timing (mock)", note: "Investigate if persistent" }
        ]
      }
    ]
  });
});

app.listen(PORT, BIND_ADDR, () => {
  console.log(`Pythagoras Analasis GUI running on http://${BIND_ADDR}:${PORT}`);
});
