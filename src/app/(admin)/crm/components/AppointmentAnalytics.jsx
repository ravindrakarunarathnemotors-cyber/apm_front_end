"use client";

// Analytics tab of the Appointments dashboard   ->   src\app\(admin)\crm\components\AppointmentAnalytics.jsx
import { Spinner } from "react-bootstrap";
import { shortDate } from "./appointmentUtils";

const C = { converted: "#16a34a", pending: "#475569", noShow: "#d97706", cancelled: "#cbd5e1" };
const pct = (n, d) => (d ? Math.round((1000 * n) / d) / 10 : 0);

function Tile({ label, value, sub }) {
  return (
    <div className="ana-tile"><div className="ana-l">{label}</div><div className="ana-v">{value}</div>{sub && <div className="ana-s">{sub}</div>}</div>
  );
}

// stacked bars per day (converted / waiting / no-show / cancelled)
function DayChart({ rows }) {
  if (!rows.length) return <div className="text-muted small py-3">No appointments in this range.</div>;
  const W = 720, H = 170, padL = 26, padB = 22, bw = Math.min(26, (W - padL) / rows.length - 4);
  const max = Math.max(1, ...rows.map((r) => r.total)), step = (W - padL) / rows.length, ch = H - padB - 8;
  const every = Math.ceil(rows.length / 12);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Appointments per day">
      {[0, 0.5, 1].map((t) => <g key={t}><line x1={padL} x2={W} y1={8 + ch * (1 - t)} y2={8 + ch * (1 - t)} stroke="#eef0f3" /><text x={padL - 4} y={12 + ch * (1 - t)} fontSize="9" textAnchor="end" fill="#9ca3af">{Math.round(max * t)}</text></g>)}
      {rows.map((r, i) => {
        let y = 8 + ch; const x = padL + i * step + (step - bw) / 2;
        const seg = [["converted", r.converted], ["pending", r.pending], ["noShow", r.noShow], ["cancelled", r.cancelled]].map(([k, v]) => { const h = (v / max) * ch; y -= h; return v ? <rect key={k} x={x} y={y} width={bw} height={h} fill={C[k]} rx="2"><title>{`${shortDate(r.date)} · ${k}: ${v}`}</title></rect> : null; });
        return <g key={r.date}>{seg}{i % every === 0 && <text x={x + bw / 2} y={H - 6} fontSize="9" textAnchor="middle" fill="#6b7280">{shortDate(r.date)}</text>}</g>;
      })}
    </svg>
  );
}

function HourChart({ rows }) {
  const hours = Array.from({ length: 11 }, (_, i) => 8 + i), by = Object.fromEntries(rows.map((r) => [r.hour, r.total])), max = Math.max(1, ...hours.map((h) => by[h] || 0));
  return (
    <div className="d-flex align-items-end gap-1" style={{ height: 120 }}>
      {hours.map((h) => (
        <div key={h} className="flex-fill text-center" title={`${String(h).padStart(2, "0")}:00 · ${by[h] || 0}`}>
          <div className="small text-muted" style={{ fontSize: ".66rem" }}>{by[h] || ""}</div>
          <div style={{ height: Math.max(3, ((by[h] || 0) / max) * 84), background: "#111827", borderRadius: 4, opacity: by[h] ? 1 : 0.12 }} />
          <div className="text-muted" style={{ fontSize: ".66rem" }}>{h}</div>
        </div>
      ))}
    </div>
  );
}

function Breakdown({ title, rows }) {
  return (
    <div className="ana-card">
      <div className="ana-h">{title}</div>
      {rows.length === 0 ? <div className="small text-muted">No data.</div> : rows.map((r) => (
        <div key={r.name} className="mb-2">
          <div className="d-flex justify-content-between small"><span className="text-truncate me-2">{r.name}</span><span className="text-muted text-nowrap">{r.total} · {pct(r.converted, r.converted + r.cancelled + r.noShow)}% converted{r.noShow ? ` · ${r.noShow} no-show` : ""}</span></div>
          <div className="d-flex" style={{ height: 8, borderRadius: 6, overflow: "hidden", background: "#eef0f3" }}>
            {["converted", "pending", "noShow", "cancelled"].map((k) => r[k] > 0 && <div key={k} style={{ width: `${(100 * r[k]) / r.total}%`, background: C[k] }} title={`${k}: ${r[k]}`} />)}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function AppointmentAnalytics({ stats, loading, days, onDays }) {
  const r = stats?.range;
  return (
    <div className="ana">
      <style>{`
        .ana-tile { background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px 14px; flex: 1 1 150px; } .ana-l { font-size: .7rem; letter-spacing: .06em; text-transform: uppercase; color: #6b7280; font-weight: 600; } .ana-v { font-size: 1.6rem; font-weight: 700; color: #111827; line-height: 1.2; } .ana-s { font-size: .74rem; color: #9ca3af; }
        .ana-card { background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 14px; height: 100%; } .ana-h { font-weight: 700; color: #111827; margin-bottom: 10px; font-size: .92rem; }
        .ana-seg button { border: 1px solid #e5e7eb; background: #fff; color: #374151; border-radius: 999px; min-height: 34px; padding: 0 14px; font-size: .84rem; font-weight: 500; } .ana-seg button.on { background: #111827; color: #fff; border-color: #111827; }
        .ana-key { display: inline-flex; align-items: center; gap: 5px; font-size: .74rem; color: #6b7280; margin-right: 12px; } .ana-key i { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
      `}</style>
      <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
        <div className="ana-seg d-inline-flex gap-1">{[7, 30, 90].map((n) => <button key={n} type="button" className={days === n ? "on" : ""} onClick={() => onDays(n)}>Last {n} days</button>)}</div>
        {stats?.from && <span className="small text-muted">{shortDate(stats.from)} – {shortDate(stats.to)}</span>}
        {loading && <Spinner size="sm" />}
      </div>
      {!r ? <div className="text-center py-5"><Spinner /></div> : (
        <>
          <div className="d-flex flex-wrap gap-2 mb-3">
            <Tile label="Appointments" value={r.total} sub={`${r.pending} still waiting`} />
            <Tile label="Converted to jobs" value={r.converted} sub={r.conversionRate == null ? "no finished appointments" : `${r.conversionRate}% of finished`} />
            <Tile label="No-show rate" value={r.noShowRate == null ? "-" : `${r.noShowRate}%`} sub={`${r.noShow} no-show`} />
            <Tile label="Cancelled" value={r.cancelled} sub={r.finished ? `${pct(r.cancelled, r.finished)}% of finished` : ""} />
          </div>
          <div className="ana-card mb-3">
            <div className="d-flex flex-wrap align-items-center justify-content-between mb-2">
              <div className="ana-h mb-0">Appointments per day</div>
              <div>{[["converted", "Job created"], ["pending", "Waiting"], ["noShow", "No-show"], ["cancelled", "Cancelled"]].map(([k, l]) => <span key={k} className="ana-key"><i style={{ background: C[k] }} />{l}</span>)}</div>
            </div>
            <DayChart rows={stats.byDay} />
          </div>
          <div className="row g-3 mb-3">
            <div className="col-12 col-lg-6"><Breakdown title="By department" rows={stats.byDepartment} /></div>
            <div className="col-12 col-lg-6"><Breakdown title="By consultant" rows={stats.byConsultant} /></div>
          </div>
          <div className="row g-3">
            <div className="col-12 col-lg-6"><div className="ana-card"><div className="ana-h">Busy hours</div><HourChart rows={stats.byHour} /></div></div>
            <div className="col-12 col-lg-6">
              <div className="ana-card">
                <div className="ana-h">Why appointments were cancelled</div>
                {stats.reasons.length === 0 ? <div className="small text-muted">No cancelled appointments.</div> : stats.reasons.map((x) => (
                  <div key={x.reason} className="mb-2">
                    <div className="d-flex justify-content-between small"><span className="me-2">{x.reason}</span><span className="text-muted">{x.n}</span></div>
                    <div style={{ height: 6, borderRadius: 6, background: "#eef0f3" }}><div style={{ height: 6, borderRadius: 6, width: `${(100 * x.n) / stats.reasons[0].n}%`, background: "#475569" }} /></div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}