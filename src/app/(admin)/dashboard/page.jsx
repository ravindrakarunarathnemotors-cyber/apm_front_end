'use client';

// Home dashboard (replaces the old dashboard page.jsx - same place). Real data from GET /dashboard/summary (see dashboardApi.js).
import React, { useState } from "react";
import { Alert, Button, Dropdown } from "react-bootstrap";
import IconifyIcon from '@/components/wrappers/IconifyIcon';
import withAuthorization from '@/hoc/withAuthorization';
import { useRouter } from "next/navigation";
import { useGetDashboardSummaryQuery } from "./dashboardApi";

/* ---------- helpers ---------- */
const RANGES = [[1, "Today"], [7, "7 days"], [30, "30 days"], [90, "90 days"]];
const QUICK_LINKS = [["CRM", "/crm"], ["Mechanical", "/mechanical"], ["Wash", "/wash"], ["Detailing", "/detailing"]];   // the old department buttons
const PALETTE = ["#0f172a", "#334155", "#64748b", "#94a3b8", "#cbd5e1", "#10b981"];
const nf = (v) => Math.round(Number(v) || 0).toLocaleString("en-US");
const money = (v) => { const n = Number(v) || 0; return Math.abs(n) >= 1e6 ? `Rs. ${(n / 1e6).toFixed(2)}M` : `Rs. ${nf(n)}`; };
const axisNum = (v) => (v >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : v >= 1000 ? `${+(v / 1000).toFixed(1)}k` : String(Math.round(v)));
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayLabel = (iso) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
const niceMax = (v) => { if (v <= 0) return 4; const p = 10 ** Math.floor(Math.log10(v)); const m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };
const greeting = () => { const h = Number(new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Colombo" })); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };
const longDate = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const timeOf = (iso) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Colombo" });

// "+3 vs yesterday" / "-6 vs previous 7 days". Everything that is not an increase is drawn in slate (never red).
function delta(value, before, n) {
  if (before === null || before === undefined) return null;
  const d = value - before, abs = Math.abs(d);
  const sign = d > 0 ? "+" : d < 0 ? "-" : "";
  const txt = abs >= 1000 ? axisNum(abs) : String(Math.round(abs * 100) / 100);
  return { up: d > 0, text: d === 0 ? "same as " + (n === 1 ? "yesterday" : `previous ${n} days`) : `${sign}${txt} vs ${n === 1 ? "yesterday" : `previous ${n} days`}` };
}

/* ---------- charts (plain SVG, no library) ---------- */
function Spark({ data, up }) {
  if (!data || data.length < 2) return null;
  const mx = Math.max(...data), mn = Math.min(...data), w = 84, h = 34;
  const pts = data.map((v, i) => `${(i * (w - 4)) / (data.length - 1) + 2},${h - 3 - ((v - mn) / (mx - mn || 1)) * (h - 8)}`).join(" ");
  return <svg width={w} height={h} className="dx-spark" aria-hidden="true"><polyline points={pts} fill="none" stroke={up ? "#10b981" : "#94a3b8"} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function Grid({ w, h, pl, pb, pt, max, fmt }) {
  return [0, 1, 2, 3, 4].map((g) => {
    const y = h - pb - (g / 4) * (h - pb - pt);
    return <g key={g}><line x1={pl} x2={w} y1={y} y2={y} stroke="#eef1f5" /><text x={pl - 6} y={y + 3.5} fontSize="10" fill="#94a3b8" textAnchor="end">{fmt((max * g) / 4)}</text></g>;
  });
}
function XTicks({ days, X, h }) {
  const step = Math.ceil(days.length / 8), last = days.length - 1;
  let shown = days.map((_, i) => i).filter((i) => i % step === 0);
  if (!shown.includes(last)) { if (last - shown[shown.length - 1] < step * 0.6) shown = shown.slice(0, -1); shown.push(last); }   // the last day is always labelled, without touching its neighbour
  return shown.map((i) => <text key={days[i]} x={X(i)} y={h - 6} fontSize="10" fill="#94a3b8" textAnchor="middle">{dayLabel(days[i])}</text>);
}
function LineChart({ rows, series }) {     // series: [{ key, label, color }]
  const w = 760, h = 250, pl = 34, pr = 10, pb = 26, pt = 10;
  const max = niceMax(Math.max(0, ...rows.flatMap((r) => series.map((s) => r[s.key]))));
  const X = (i) => pl + (rows.length === 1 ? (w - pl - pr) / 2 : (i * (w - pl - pr)) / (rows.length - 1));
  const Y = (v) => h - pb - (v / max) * (h - pb - pt);
  return (
    <div className="dx-scroll"><svg viewBox={`0 0 ${w} ${h}`} width="100%" style={{ minWidth: 480 }} role="img" aria-label="Line chart">
      <Grid w={w} h={h} pl={pl} pb={pb} pt={pt} max={max} fmt={axisNum} />
      {series.map((s) => {
        const pts = rows.map((r, i) => `${X(i)},${Y(r[s.key])}`).join(" ");
        return (
          <g key={s.key}>
            <polygon points={`${X(0)},${h - pb} ${pts} ${X(rows.length - 1)},${h - pb}`} fill={s.color} opacity=".08" />
            <polyline points={pts} fill="none" stroke={s.color} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
            {rows.map((r, i) => <circle key={i} cx={X(i)} cy={Y(r[s.key])} r="7" fill="transparent"><title>{`${dayLabel(r.day)}: ${r[s.key]} ${s.label.toLowerCase()}`}</title></circle>)}
          </g>
        );
      })}
      <XTicks days={rows.map((r) => r.day)} X={X} h={h} />
    </svg></div>
  );
}
function BarsChart({ rows }) {
  const w = 760, h = 230, pl = 44, pr = 6, pb = 26, pt = 10;
  const max = niceMax(Math.max(0, ...rows.flatMap((r) => [r.invoiced, r.collected])));
  const slot = (w - pl - pr) / rows.length, bw = Math.max(2, Math.min(18, slot * 0.4)), H = h - pb - pt;
  const X = (i) => pl + i * slot + slot / 2;
  return (
    <div className="dx-scroll"><svg viewBox={`0 0 ${w} ${h}`} width="100%" style={{ minWidth: 480 }} role="img" aria-label="Revenue bars">
      <Grid w={w} h={h} pl={pl} pb={pb} pt={pt} max={max} fmt={axisNum} />
      {rows.map((r, i) => (
        <g key={r.day}>
          <rect x={X(i) - bw - 1} y={h - pb - (r.invoiced / max) * H} width={bw} height={(r.invoiced / max) * H} rx="2.5" fill="#0f172a"><title>{`${dayLabel(r.day)}: invoiced ${money(r.invoiced)}`}</title></rect>
          <rect x={X(i) + 1} y={h - pb - (r.collected / max) * H} width={bw} height={(r.collected / max) * H} rx="2.5" fill="#94a3b8"><title>{`${dayLabel(r.day)}: collected ${money(r.collected)}`}</title></rect>
        </g>
      ))}
      <XTicks days={rows.map((r) => r.day)} X={X} h={h} />
    </svg></div>
  );
}
function Donut({ items, centre }) {
  const total = items.reduce((a, d) => a + d.v, 0), c = 85, r = 78, ri = 54;
  let a0 = -Math.PI / 2;
  const P = (a, rr) => [c + rr * Math.cos(a), c + rr * Math.sin(a)];
  return (
    <svg viewBox="0 0 170 170" width="170" height="170" role="img" aria-label="Open jobs by department">
      {total === 0 && <circle cx={c} cy={c} r={(r + ri) / 2} fill="none" stroke="#eef1f5" strokeWidth={r - ri} />}
      {items.map((d, i) => {
        const frac = d.v / total, a1 = a0 + (frac >= 1 ? 2 * Math.PI - 0.001 : frac * 2 * Math.PI), big = a1 - a0 > Math.PI ? 1 : 0;
        const [x0, y0] = P(a0, r), [x1, y1] = P(a1 - 0.015, r), [x2, y2] = P(a1 - 0.015, ri), [x3, y3] = P(a0, ri);
        const el = <path key={d.name} d={`M${x0},${y0} A${r},${r} 0 ${big} 1 ${x1},${y1} L${x2},${y2} A${ri},${ri} 0 ${big} 0 ${x3},${y3}Z`} fill={PALETTE[i % PALETTE.length]}><title>{`${d.name}: ${d.v}`}</title></path>;
        a0 = a1; return el;
      })}
      <text x={c} y={c - 2} textAnchor="middle" fontSize="26" fontWeight="800" fill="#0f172a">{centre}</text>
      <text x={c} y={c + 16} textAnchor="middle" fontSize="11" fill="#64748b">open jobs</text>
    </svg>
  );
}
function Histogram({ buckets }) {
  const w = 1200, h = 270, pl = 30, pb = 62, pt = 16;
  const max = niceMax(Math.max(1, ...buckets.map((b) => b.count))), slot = (w - pl - 6) / buckets.length, H = h - pb - pt;
  const best = Math.max(...buckets.map((b) => b.count));
  return (
    <div className="dx-scroll"><svg viewBox={`0 0 ${w} ${h}`} width="100%" style={{ minWidth: 860 }} role="img" aria-label="Job value distribution">
      <Grid w={w} h={h} pl={pl} pb={pb} pt={pt} max={max} fmt={(v) => String(Math.round(v))} />
      {buckets.map((b, i) => {
        const x = pl + i * slot + 3, bh = (b.count / max) * H, cx = x + (slot - 6) / 2;
        return (
          <g key={b.label}>
            <rect x={x} y={h - pb - bh} width={slot - 6} height={bh} rx="3" fill={b.count > 0 && b.count === best ? "#10b981" : "#0f172a"}><title>{`Rs. ${nf(b.from)} to ${b.to > 1e12 ? "above" : `Rs. ${nf(b.to)}`}: ${b.count} job${b.count === 1 ? "" : "s"}`}</title></rect>
            {b.count > 0 && <text x={cx} y={h - pb - bh - 5} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0f172a">{b.count}</text>}
            <text x={cx} y={h - pb + 14} fontSize="10" fill="#64748b" textAnchor="end" transform={`rotate(-40 ${cx} ${h - pb + 14})`}>{b.label}</text>
          </g>
        );
      })}
    </svg></div>
  );
}

/* ---------- small pieces ---------- */
const Card = ({ title, sub, action, className = "", children }) => (
  <section className={`dx-card ${className}`}>
    {(title || action) && <div className="dx-hd"><div><h2>{title}</h2>{sub && <small>{sub}</small>}</div>{action}</div>}
    {children}
  </section>
);
const Legend = ({ items }) => <div className="dx-lg">{items.map(([c, l]) => <span key={l}><i style={{ background: c }} />{l}</span>)}</div>;
const Empty = ({ text }) => <div className="dx-empty">{text}</div>;
const PILL = { Arrived: "ok", Confirmed: "ok", "Job created": "ok", Booked: "mute", Completed: "ok", Cancelled: "warn" };

function Skeleton() {
  return (
    <>
      <div className="dx-grid dx-kpis">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="dx-card dx-sk" style={{ height: 112 }} />)}</div>
      <div className="dx-grid dx-two"><div className="dx-card dx-sk" style={{ height: 320 }} /><div className="dx-card dx-sk" style={{ height: 320 }} /></div>
      <div className="dx-grid dx-two"><div className="dx-card dx-sk" style={{ height: 300 }} /><div className="dx-card dx-sk" style={{ height: 300 }} /></div>
    </>
  );
}

const CSS = `
.dx { background: #f4f5f7; min-height: 100vh; padding: 20px clamp(12px, 2vw, 28px) 36px; color: #0f172a; font-size: 13px; }
.dx * { box-sizing: border-box; } .dx h1 { font-size: 1.45rem; font-weight: 800; letter-spacing: -.02em; margin: 0; } .dx h2 { font-size: .9rem; font-weight: 700; margin: 0; } .dx small { color: #64748b; }
.dx-top { display: flex; flex-wrap: wrap; gap: 14px; justify-content: space-between; align-items: center; margin-bottom: 14px; }
.dx-seg { display: inline-flex; background: #e6e9ee; border-radius: 10px; padding: 3px; } .dx-seg button { border: 0; background: transparent; padding: 6px 14px; border-radius: 8px; font-weight: 600; color: #475569; font-size: .82rem; } .dx-seg button.on { background: #0f172a; color: #fff; }
.dx-btn { border: 1px solid #d5dae1; background: #fff; border-radius: 10px; padding: 6px 12px; font-weight: 600; color: #334155; font-size: .82rem; display: inline-flex; align-items: center; gap: 6px; } .dx-btn:hover { background: #f1f5f9; }
.dx-chips { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; align-items: center; } .dx-chip { padding: 6px 14px; border-radius: 999px; border: 1px solid #d5dae1; background: #fff; font-weight: 600; color: #334155; font-size: .82rem; cursor: pointer; } .dx-chip.on { background: #0f172a; border-color: #0f172a; color: #fff; }
.dx-grid { display: grid; gap: 14px; margin-bottom: 14px; } .dx-kpis { grid-template-columns: repeat(6, minmax(0, 1fr)); } .dx-two { grid-template-columns: 2fr 1fr; } .dx-three { grid-template-columns: 1fr 1fr; }
.dx-card { background: #fff; border: 1px solid #e5e7eb; border-radius: 14px; padding: 16px 18px; box-shadow: 0 1px 2px rgba(15,23,42,.04); min-width: 0; }
.dx-sk { background: linear-gradient(90deg, #f1f3f6, #e8ebf0, #f1f3f6); background-size: 200% 100%; animation: dxsk 1.2s infinite; border: 0; } @keyframes dxsk { to { background-position: -200% 0; } }
.dx-hd { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-bottom: 10px; flex-wrap: wrap; }
.dx-kpi { position: relative; overflow: hidden; } .dx-kpi .l { color: #64748b; font-weight: 600; font-size: .76rem; } .dx-kpi .v { font-size: 1.5rem; font-weight: 800; letter-spacing: -.02em; margin: 5px 0 2px; line-height: 1.1; word-break: break-word; }
.dx-kpi .d { font-size: .76rem; font-weight: 700; color: #64748b; } .dx-kpi .d.up { color: #059669; } .dx-spark { position: absolute; right: 12px; top: 14px; }
.dx-lg { display: flex; gap: 14px; font-size: .78rem; color: #64748b; flex-wrap: wrap; } .dx-lg i { display: inline-block; width: 9px; height: 9px; border-radius: 3px; margin-right: 6px; }
.dx table { width: 100%; border-collapse: collapse; } .dx th { text-align: left; font-size: .68rem; text-transform: uppercase; color: #64748b; letter-spacing: .04em; padding: 7px 6px; border-bottom: 1px solid #e5e7eb; white-space: nowrap; } .dx td { padding: 9px 6px; border-bottom: 1px solid #f1f3f6; } .dx tr:last-child td { border-bottom: 0; }
.dx td.r, .dx th.r { text-align: right; } .dx tr.click { cursor: pointer; } .dx tr.click:hover td { background: #f8fafc; }
.dx-pill { display: inline-block; padding: 2px 9px; border-radius: 999px; font-size: .72rem; font-weight: 700; white-space: nowrap; } .dx-pill.ok { background: #ecfdf5; color: #047857; } .dx-pill.mute { background: #f1f5f9; color: #334155; } .dx-pill.warn { background: #fef3c7; color: #92400e; }
.dx-mini { display: flex; gap: 10px; margin-bottom: 10px; } .dx-mini > div { flex: 1; background: #f4f5f7; border-radius: 10px; padding: 8px 12px; } .dx-mini b { display: block; font-size: 1.35rem; font-weight: 800; }
.dx-bar { height: 8px; background: #eef1f5; border-radius: 6px; overflow: hidden; } .dx-bar > i { display: block; height: 100%; background: #0f172a; border-radius: 6px; }
.dx-row { display: flex; justify-content: space-between; margin: 7px 0; gap: 8px; } .dx-row i { display: inline-block; width: 9px; height: 9px; border-radius: 3px; margin-right: 8px; }
.dx-scroll { overflow-x: auto; }
.dx-empty { color: #94a3b8; text-align: center; padding: 28px 8px; }
.dx-donut { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; } .dx-donut > div:last-child { flex: 1; min-width: 150px; }
@media (max-width: 1199px) { .dx-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 991px) { .dx-two, .dx-three { grid-template-columns: 1fr; } }
@media (max-width: 575px) { .dx-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } .dx-kpi .v { font-size: 1.2rem; } .dx-spark { display: none; } .dx-card { padding: 14px; } }
`;

const Dashboard = () => {
  const router = useRouter();
  const [range, setRange] = useState(7);
  const [dep, setDep] = useState("");
  const { data, isLoading, isFetching, isError, refetch } = useGetDashboardSummaryQuery({ range, departmentId: dep }, { pollingInterval: 60000, refetchOnMountOrArgChange: true });
  const n = data?.range || range;
  const word = n === 1 ? "today" : `last ${n} days`;
  const K = Object.fromEntries((data?.kpis || []).map((k) => [k.key, k]));
  const kpiDefs = data ? [
    ["jobsOpened", n === 1 ? "Jobs opened today" : `Jobs opened (${n}d)`, (v) => nf(v), null],
    ["inProgress", "Jobs in progress", (v) => nf(v), null],
    ["invoiced", n === 1 ? "Invoiced today" : `Invoiced (${n}d)`, money, null],
    ["collected", n === 1 ? "Collected today" : `Collected (${n}d)`, money, (k) => (k.ofInvoiced !== null && k.ofInvoiced !== undefined ? `${k.ofInvoiced}% of invoiced` : null)],
    ["appointments", "Appointments today", (v) => nf(v), (k) => `${k.tomorrow} tomorrow`],
    ["newCustomers", n === 1 ? "New customers today" : `New customers (${n}d)`, (v) => nf(v), null],
  ] : [];
  const dName = data?.departments?.find((d) => String(d.id) === String(dep))?.name;
  const depOpen = data?.byDepartment || [];
  const maxStage = Math.max(1, ...(data?.pipeline || []).map((p) => p.count));
  const A = data?.appointments;

  return (
    <div className="dx">
      <style>{CSS}</style>

      <div className="dx-top">
        <div>
          <h1>{greeting()}</h1>
          <small>{data ? longDate(data.today) : ""} &nbsp;·&nbsp; Karunaratne Motors Auto Zone{data ? ` · ${data.activeEmployees} active employees` : ""}</small>
        </div>
        <div className="d-flex flex-wrap gap-2 align-items-center">
          <div className="dx-seg" role="group" aria-label="Period">{RANGES.map(([v, l]) => <button key={v} type="button" className={range === v ? "on" : ""} onClick={() => setRange(v)}>{l}</button>)}</div>
          <button type="button" className="dx-btn" onClick={() => refetch()} title={data ? `Updated ${timeOf(data.generatedAt)}` : "Refresh"}><IconifyIcon icon="solar:refresh-linear" /> {isFetching ? "Updating..." : data ? `Updated ${timeOf(data.generatedAt)}` : "Refresh"}</button>
          <Dropdown align="end">
            <Dropdown.Toggle as="button" className="dx-btn" id="dx-open">Open department</Dropdown.Toggle>
            <Dropdown.Menu>{QUICK_LINKS.map(([l, to]) => <Dropdown.Item key={to} onClick={() => router.push(to)}>{l}</Dropdown.Item>)}</Dropdown.Menu>
          </Dropdown>
        </div>
      </div>

      <div className="dx-chips" role="group" aria-label="Department filter">
        <button type="button" className={`dx-chip ${dep === "" ? "on" : ""}`} onClick={() => setDep("")}>All departments</button>
        {(data?.departments || []).map((d) => <button key={d.id} type="button" className={`dx-chip ${String(dep) === String(d.id) ? "on" : ""}`} onClick={() => setDep(String(d.id))}>{d.name}</button>)}
      </div>

      {isError && <Alert variant="danger" className="d-flex justify-content-between align-items-center"><span>Could not load the dashboard.</span><Button size="sm" variant="outline-danger" onClick={() => refetch()}>Retry</Button></Alert>}
      {isLoading && <Skeleton />}

      {data && (
        <div style={{ opacity: isFetching ? 0.7 : 1, transition: "opacity .15s" }}>
          <div className="dx-grid dx-kpis">
            {kpiDefs.map(([key, label, fmt, sub]) => {
              const k = K[key]; if (!k) return null;
              const dl = delta(k.value, k.before, n);
              return (
                <div key={key} className="dx-card dx-kpi">
                  <div className="l">{label}</div><div className="v">{fmt(k.value)}</div>
                  <div className={`d ${dl?.up ? "up" : ""}`}>{sub && sub(k) ? sub(k) : dl ? dl.text : "\u00A0"}</div>
                  <Spark data={k.spark} up={dl ? dl.up : true} />
                </div>
              );
            })}
          </div>

          <div className="dx-grid dx-two">
            <Card title="Jobs: opened vs completed" sub={dName || "All departments"} action={<Legend items={[["#0f172a", "Opened"], ["#10b981", "Completed"]]} />}>
              <LineChart rows={data.trend} series={[{ key: "opened", label: "Opened", color: "#0f172a" }, { key: "completed", label: "Completed", color: "#10b981" }]} />
            </Card>
            <Card title="Open jobs by department" sub="all departments, right now">
              {depOpen.length === 0 ? <Empty text="No open jobs" /> : (
                <div className="dx-donut"><Donut items={depOpen} centre={data.openJobs} />
                  <div>{depOpen.map((d, i) => <div className="dx-row" key={d.name}><span><i style={{ background: PALETTE[i % PALETTE.length] }} />{d.name}</span><b>{d.v}</b></div>)}</div></div>
              )}
            </Card>
          </div>

          <div className="dx-grid dx-two">
            <Card title="Invoiced and collected (LKR)" sub={dName || "All departments"} action={<Legend items={[["#0f172a", "Invoiced"], ["#94a3b8", "Collected"]]} />}>
              <BarsChart rows={data.revenue} />
              <div className="dx-mini" style={{ marginTop: 12, marginBottom: 0 }}>
                <div><small>Invoiced ({word})</small><b>{money(K.invoiced?.value)}</b></div>
                <div><small>Collected ({word})</small><b>{money(K.collected?.value)}</b></div>
                <div><small>Not collected yet</small><b>{money(Math.max(0, (K.invoiced?.value || 0) - (K.collected?.value || 0)))}</b></div>
              </div>
            </Card>
            <Card title="Job pipeline" sub={`jobs in progress by stage${dName ? ` · ${dName}` : ""}`}>
              {data.pipeline.length === 0 ? <Empty text="No jobs in progress" /> : data.pipeline.map((p) => (
                <div key={p.stage} style={{ margin: "9px 0" }}>
                  <div className="d-flex justify-content-between mb-1"><span title={p.name}>{p.stage}. {p.name}</span><b>{p.count}</b></div>
                  <div className="dx-bar"><i style={{ width: `${(p.count / maxStage) * 100}%` }} /></div>
                </div>
              ))}
            </Card>
          </div>

          <div className="dx-grid dx-three">
            <Card title="Appointments" sub={dName || "All departments"} action={<small role="button" style={{ cursor: "pointer" }} onClick={() => router.push("/crm")}>Open CRM &rarr;</small>}>
              <div className="dx-mini"><div><small>Today</small><b>{A.today}</b></div><div><small>Tomorrow</small><b>{A.tomorrow}</b></div><div><small>Day after</small><b>{A.dayAfter}</b></div></div>
              {A.upcoming.length === 0 ? <Empty text="No appointments today or tomorrow" /> : (
                <div style={{ overflowX: "auto" }}><table>
                  <thead><tr><th>When</th><th>Vehicle</th><th>Customer</th><th>Status</th></tr></thead>
                  <tbody>{A.upcoming.map((a) => (
                    <tr key={a.id}><td className="text-nowrap">{a.isToday ? "" : "Tom. "}{a.time || "-"}</td><td className="text-nowrap fw-semibold">{a.regNo || "-"}</td><td>{a.customer || "-"}</td><td><span className={`dx-pill ${PILL[a.state] || "mute"}`}>{a.state}</span></td></tr>
                  ))}</tbody>
                </table></div>
              )}
            </Card>
            <Card title="Customers" sub="repeat = same vehicle 2+ times in 90 days (warranty repairs not counted)">
              <div className="dx-mini"><div><small>New today</small><b>{data.customers.newToday}</b></div><div><small>New ({n === 1 ? "today" : `${n}d`})</small><b>{data.customers.newInRange}</b></div><div><small>Repeat vehicles</small><b>{data.customers.repeatCount}</b></div></div>
              {data.customers.repeat.length === 0 ? <Empty text="No repeat customers" /> : (
                <div style={{ overflowX: "auto" }}><table>
                  <thead><tr><th>Vehicle</th><th>Customer</th><th className="r">Visits</th><th>Last visit</th></tr></thead>
                  <tbody>{data.customers.repeat.map((r) => <tr key={r.regNo}><td className="fw-semibold text-nowrap">{r.regNo}</td><td>{r.customer}</td><td className="r fw-bold">{r.visits}</td><td className="text-nowrap">{dayLabel(r.last)}</td></tr>)}</tbody>
                </table></div>
              )}
            </Card>
          </div>

          <Card title="Job value distribution" sub={`invoice total of jobs created in the last ${data.histDays} days · ${data.valueTotal} jobs${dName ? ` · ${dName}` : ""}`}>
            {data.valueTotal === 0 ? <Empty text="No job invoices in this period" /> : <Histogram buckets={data.valueDistribution} />}
          </Card>

          <div className="dx-grid dx-three" style={{ marginTop: 14 }}>
            <Card title="Job report overview" sub={dName || "All departments"}>
              <div style={{ overflowX: "auto" }}><table>
                <thead><tr><th>Period</th><th className="r">Jobs opened</th><th className="r">Finished</th><th className="r">Still ongoing</th><th className="r">Warranty repair</th></tr></thead>
                <tbody>{data.overview.map((o) => <tr key={o.label}><td className="fw-semibold">{o.label}</td><td className="r">{o.total}</td><td className="r">{o.finished}</td><td className="r">{o.ongoing}</td><td className="r">{o.warranty}</td></tr>)}</tbody>
              </table></div>
              <small className="d-block mt-2">Finished = jobs completed in that period (they may have been opened earlier). Warranty repair = a repair or spare part line marked as a warranty claim.</small>
            </Card>
            <Card title="Recent jobs" sub={dName || "All departments"}>
              {data.recentJobs.length === 0 ? <Empty text="No jobs yet" /> : (
                <div style={{ overflowX: "auto" }}><table>
                  <thead><tr><th>Job</th><th>Vehicle</th><th>Customer</th><th>Dept.</th><th>Stage</th><th className="r">Invoice</th></tr></thead>
                  <tbody>{data.recentJobs.map((j) => (
                    <tr key={j.id} className="click" onClick={() => router.push(`/job-dashboard?jobNo=${encodeURIComponent(j.jobNo)}`)}>
                      <td className="fw-bold text-nowrap">{j.jobNo}</td><td className="text-nowrap">{j.regNo || "-"}</td><td>{j.customer}</td><td>{j.department || "-"}</td>
                      <td><span className={`dx-pill ${PILL[j.stageName] || "mute"}`}>{j.stageName}</span></td><td className="r text-nowrap">{j.invoice != null ? nf(j.invoice) : "-"}</td>
                    </tr>
                  ))}</tbody>
                </table></div>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
};

export default withAuthorization(Dashboard);