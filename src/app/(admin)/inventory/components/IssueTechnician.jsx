"use client";

import { useEffect, useRef, useState } from "react";
import { Button, FormControl } from "react-bootstrap";
import { Icon } from "@iconify/react";
import { useGetEmployeesQuery } from "@/store/features/apiSlice";

// Used by Inventory > Items > Issue stock: pick the employee who takes the part and get his / her signature.
// (Same look and behaviour as the technician + signature of the job spare parts page.)

/* ---------- Technician: type to search the employees ---------- */
export function TechnicianPicker({ value, onChange }) {
  const { data: rows = [], isLoading } = useGetEmployeesQuery();
  const people = rows.filter((p) => p.status !== "Resigned").map((p) => ({ key: p.dbId ?? p.id, name: String(p.name || ""), no: p.id, designation: p.designation })).filter((p) => p.name).sort((a, b) => a.name.localeCompare(b.name));
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const term = q.trim().toLowerCase();
  const list = people.filter((p) => !term || `${p.name} ${p.no || ""} ${p.designation || ""}`.toLowerCase().includes(term)).slice(0, 50);
  const pick = (p) => { onChange(p.name); setQ(""); setOpen(false); };
  const onKey = (ev) => {
    if (ev.key === "ArrowDown") { ev.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, list.length - 1)); }
    else if (ev.key === "ArrowUp") { ev.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
    else if (ev.key === "Enter" && open) { ev.preventDefault(); if (list[hi]) pick(list[hi]); }
    else if (ev.key === "Escape") setOpen(false);
  };
  return (
    <div className="tp-wrap">
      {value && !open ? (
        <div className="tp-chip"><span className="tp-av">{value.trim().charAt(0).toUpperCase()}</span><span className="tp-name">{value}</span>
          <button type="button" className="tp-x" onClick={() => { onChange(""); setHi(0); }} aria-label="Change technician"><Icon icon="mdi:close" width="16" height="16" /></button></div>
      ) : (
        <>
          <FormControl type="text" autoComplete="off" value={q} placeholder={isLoading ? "Loading employees..." : "Type a name to search"}
            onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} onKeyDown={onKey} />
          {open && (
            <div className="tp-list" role="listbox">
              {list.length === 0 && <div className="p-2 small text-muted">{people.length ? "No employee matches" : "No employees found"}</div>}
              {list.map((p, i) => (
                <button type="button" key={p.key} role="option" aria-selected={i === hi} className={`tp-item ${i === hi ? "on" : ""}`} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(p)}>
                  <span className="tp-av">{p.name.charAt(0).toUpperCase()}</span>
                  <span className="text-start"><b className="d-block lh-sm">{p.name}</b><small className="text-muted">{[p.no, p.designation].filter(Boolean).join(" · ")}</small></span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ---------- Signature pad (mouse / finger / pen). onChange gets a PNG data URL, or "" when empty ---------- */
export function SignaturePad({ onChange }) {
  const ref = useRef(null);
  const drawing = useRef(false);
  const [has, setHas] = useState(false);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const r = c.getBoundingClientRect(); const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
    const g = c.getContext("2d"); g.scale(dpr, dpr); g.lineWidth = 2.2; g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = "#111827";
  }, []);
  const pos = (e) => { const r = ref.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const down = (e) => { e.preventDefault(); ref.current.setPointerCapture?.(e.pointerId); drawing.current = true; const g = ref.current.getContext("2d"); const [x, y] = pos(e); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.01, y + 0.01); g.stroke(); };
  const move = (e) => { if (!drawing.current) return; e.preventDefault(); const g = ref.current.getContext("2d"); const [x, y] = pos(e); g.lineTo(x, y); g.stroke(); };
  const up = () => { if (!drawing.current) return; drawing.current = false; setHas(true); onChange(ref.current.toDataURL("image/png")); };
  const clear = () => { const c = ref.current; c.getContext("2d").clearRect(0, 0, c.width, c.height); setHas(false); onChange(""); };
  return (
    <div>
      <div className="sg-box">
        <canvas ref={ref} className="sg-canvas" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} onPointerCancel={up} />
        {!has && <span className="sg-hint">Sign here</span>}
      </div>
      <div className="d-flex justify-content-between align-items-center mt-1"><small className="text-muted">Signature of the person who takes the part</small><Button size="sm" variant="outline-secondary" onClick={clear} disabled={!has}>Clear</Button></div>
    </div>
  );
}

export const ISSUE_CSS = `
.tp-wrap { position: relative; } .tp-chip { display: flex; align-items: center; gap: 10px; border: 1px solid #0f172a; border-radius: 10px; padding: 6px 8px; background: #f8fafc; }
.tp-av { width: 28px; height: 28px; border-radius: 50%; background: #0f172a; color: #fff; display: inline-grid; place-items: center; font-weight: 700; font-size: .8rem; flex: none; }
.tp-name { flex: 1; font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .tp-x { border: 0; background: #e2e8f0; border-radius: 8px; width: 28px; height: 28px; display: inline-grid; place-items: center; }
.tp-list { position: absolute; left: 0; right: 0; top: calc(100% + 4px); z-index: 30; max-height: 220px; overflow-y: auto; background: #fff; border: 1px solid #cbd5e1; border-radius: 10px; box-shadow: 0 12px 28px rgba(15,23,42,.18); }
.tp-item { display: flex; align-items: center; gap: 10px; width: 100%; border: 0; background: #fff; padding: 8px 10px; } .tp-item.on, .tp-item:hover { background: #f1f5f9; }
.sg-box { position: relative; border: 1.5px dashed #94a3b8; border-radius: 12px; background: #fff; height: 130px; } .sg-canvas { width: 100%; height: 100%; display: block; touch-action: none; cursor: crosshair; border-radius: 12px; }
.sg-hint { position: absolute; inset: 0; display: grid; place-items: center; color: #94a3b8; pointer-events: none; font-size: .95rem; }
`;