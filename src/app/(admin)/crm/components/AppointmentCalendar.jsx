"use client";

// Day / Week calendar of the Appointments dashboard   ->   src\app\(admin)\crm\components\AppointmentCalendar.jsx
// Week: 7 days x hours.  Day: one column per department (or consultant) x hours.  Drag a waiting appointment to another cell to reschedule it.
import { useMemo, useState } from "react";
import { FLOW, HOURS, flowOf, hh, mondayOf, shiftIso, shortDate, todayIso, weekday } from "./appointmentUtils";

const nowHour = () => new Date().getHours();

function Chip({ a, onOpen, dragId, setDragId }) {
  const f = FLOW[flowOf(a)], drag = a.status === "PENDING";
  return (
    <div
      className={`apc-chip ${a.late ? "late" : ""} ${a.status !== "PENDING" ? "dim" : ""} ${dragId === a.id ? "ghost" : ""}`}
      style={{ borderLeftColor: a.late ? "#d97706" : f.bar }}
      draggable={drag}
      onDragStart={(e) => { e.dataTransfer.setData("text/plain", String(a.id)); e.dataTransfer.effectAllowed = "move"; setDragId(a.id); }}
      onDragEnd={() => setDragId(null)}
      onClick={() => onOpen(a)}
      title={`${a.appointmentNo} · ${a.customerName} · ${a.regNo}${a.departmentName ? ` · ${a.departmentName}` : ""}${a.consultantName ? ` · ${a.consultantName}` : ""}`}
    >
      <div className="d-flex align-items-center gap-1"><b>{a.appointmentTime}</b><span className="apc-plate">{a.regNo}</span></div>
      <div className="text-truncate">{a.customerName}</div>
      <div className="apc-sub">{f.label}{a.late ? " · late" : ""}</div>
    </div>
  );
}

export default function AppointmentCalendar({ rows, mode, anchor, groupBy, meta, onOpen, onMove, onNew }) {
  const [dragId, setDragId] = useState(null);
  const [over, setOver] = useState("");
  const cap = meta?.settings?.slotCapacity || 3;
  const today = todayIso();

  const columns = useMemo(() => {
    if (mode === "week") {
      const m = mondayOf(anchor);
      return Array.from({ length: 7 }, (_, i) => { const d = shiftIso(m, i); return { key: d, date: d, title: weekday(d), sub: shortDate(d), today: d === today }; });
    }
    const list = groupBy === "consultant"
      ? (meta?.consultants || []).map((c) => ({ key: `c${c.id}`, id: c.id, title: c.name }))
      : (meta?.departments || []).map((d) => ({ key: `d${d.id}`, id: d.id, title: d.name }));
    if (groupBy !== "consultant") list.push({ key: "d-none", id: null, title: "No department" });
    return list.map((c) => ({ ...c, date: anchor }));
  }, [mode, anchor, groupBy, meta, today]);

  // cell key -> appointments
  const cells = useMemo(() => {
    const m = new Map();
    for (const a of rows) {
      const h = Number((a.appointmentTime || "08:00").slice(0, 2));
      const hour = Math.min(18, Math.max(8, h));
      let col;
      if (mode === "week") col = a.appointmentDate;
      else if (a.appointmentDate !== anchor) continue;
      else col = groupBy === "consultant" ? `c${a.consultantId}` : a.departmentId ? `d${a.departmentId}` : "d-none";
      const k = `${col}|${hour}`;
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(a);
    }
    for (const v of m.values()) v.sort((x, y) => String(x.appointmentTime).localeCompare(String(y.appointmentTime)));
    return m;
  }, [rows, mode, anchor, groupBy]);

  const colTotal = (c) => HOURS.reduce((n, h) => n + (cells.get(`${c.key}|${h}`)?.filter((a) => a.status !== "CANCELLED").length || 0), 0);
  // a cell is "full" when one department holds `cap` waiting appointments in that hour
  const full = (items) => { const by = {}; for (const a of items) if (a.status === "PENDING") by[a.departmentId ?? 0] = (by[a.departmentId ?? 0] || 0) + 1; return Object.values(by).some((n) => n >= cap); };

  const drop = (e, col, hour) => {
    e.preventDefault();
    const id = Number(e.dataTransfer.getData("text/plain")), a = rows.find((r) => r.id === id);
    setOver(""); setDragId(null);
    if (!a || a.status !== "PENDING") return;
    const minutes = hour === 18 ? "00" : (a.appointmentTime || "00:00").slice(3, 5);
    const change = { time: `${String(hour).padStart(2, "0")}:${minutes}` };
    if (mode === "week") change.date = col.date;
    else if (groupBy === "consultant") { if (col.id !== a.consultantId) change.consultantId = col.id; }
    else if ((col.id ?? null) !== (a.departmentId ?? null)) change.departmentId = col.id;
    if ((change.date ?? a.appointmentDate) === a.appointmentDate && change.time === a.appointmentTime && change.consultantId === undefined && change.departmentId === undefined) return;
    onMove(a, change);
  };

  if (mode === "day" && columns.length === 0) return <div className="text-center text-muted py-4">No {groupBy === "consultant" ? "consultants" : "departments"} to show.</div>;
  const grid = { gridTemplateColumns: `52px repeat(${columns.length}, minmax(${mode === "week" ? 128 : 160}px, 1fr))` };

  return (
    <div className="apc">
      <style>{`
        .apc { overflow-x: auto; border: 1px solid #e5e7eb; border-radius: 12px; background: #fff; }
        .apc-grid { display: grid; min-width: min-content; }
        .apc-h { position: sticky; top: 0; z-index: 2; background: #f9fafb; border-bottom: 1px solid #e5e7eb; border-left: 1px solid #eef0f3; padding: 8px 8px; text-align: center; font-size: .78rem; font-weight: 700; color: #374151; }
        .apc-h small { display: block; font-weight: 500; color: #9ca3af; } .apc-h.today { background: #111827; color: #fff; } .apc-h.today small { color: #d1d5db; }
        .apc-t { border-top: 1px solid #eef0f3; padding: 6px 4px; font-size: .7rem; color: #9ca3af; text-align: right; font-variant-numeric: tabular-nums; background: #fff; }
        .apc-c { border-top: 1px solid #eef0f3; border-left: 1px solid #eef0f3; min-height: 66px; padding: 3px; display: flex; flex-direction: column; gap: 3px; position: relative; transition: background .12s; }
        .apc-c { cursor: cell; } .apc-c.now { background: #f8fafc; } .apc-c.full { background: #fffbeb; } .apc-c.over { background: #e2e8f0; outline: 2px dashed #64748b; outline-offset: -3px; }
        .apc-load { position: absolute; top: 2px; right: 4px; font-size: .62rem; font-weight: 700; color: #92400e; }
        .apc-chip { border: 1px solid #e5e7eb; border-left: 4px solid #cbd5e1; border-radius: 7px; background: #fff; padding: 3px 6px; font-size: .72rem; line-height: 1.25; cursor: pointer; box-shadow: 0 1px 1px rgba(16,24,40,.04); }
        .apc-chip[draggable="true"] { cursor: grab; } .apc-chip:hover { box-shadow: 0 3px 8px rgba(16,24,40,.14); }
        .apc-chip.late { background: #fffbeb; } .apc-chip.dim { opacity: .6; } .apc-chip.ghost { opacity: .35; }
        .apc-plate { background: #fde047; border: 1px solid #a16207; border-radius: 4px; padding: 0 4px; font-weight: 800; font-size: .66rem; letter-spacing: .04em; white-space: nowrap; }
        .apc-sub { color: #6b7280; font-size: .66rem; }
      `}</style>
      <div className="apc-grid" style={grid}>
        <div className="apc-h" style={{ borderLeft: 0 }} />
        {columns.map((c) => (
          <div key={c.key} className={`apc-h ${c.today ? "today" : ""}`}>
            <span className="text-truncate d-block">{c.title}</span>
            <small>{c.sub ?? `${colTotal(c)} appointment${colTotal(c) === 1 ? "" : "s"}`}{c.sub ? ` · ${colTotal(c)}` : ""}</small>
          </div>
        ))}
        {HOURS.map((h) => (
          <div key={h} style={{ display: "contents" }}>
            <div className="apc-t">{hh(h)}</div>
            {columns.map((c) => {
              const k = `${c.key}|${h}`, items = cells.get(k) || [], isNow = c.date === today && h === nowHour();
              return (
                <div
                  key={k}
                  className={`apc-c ${isNow ? "now" : ""} ${full(items) ? "full" : ""} ${over === k ? "over" : ""}`}
                  onDragOver={(e) => { if (dragId) { e.preventDefault(); setOver(k); } }}
                  onDragLeave={() => setOver((o) => (o === k ? "" : o))}
                  onDrop={(e) => drop(e, c, h)}
                  onClick={(e) => { if (e.target === e.currentTarget && onNew) onNew({ date: c.date, time: hh(h), departmentId: mode === "day" && groupBy !== "consultant" ? (c.id ?? "") : "", consultantId: mode === "day" && groupBy === "consultant" ? c.id : "" }); }}
                  title={onNew ? "Click an empty space to book an appointment here" : undefined}
                >
                  {items.filter((a) => a.status === "PENDING").length >= 2 && <span className="apc-load">{items.filter((a) => a.status === "PENDING").length}/{cap}</span>}
                  {items.map((a) => <Chip key={a.id} a={a} onOpen={onOpen} dragId={dragId} setDragId={setDragId} />)}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}