"use client";

import { useEffect, useRef, useState } from "react";
import { Alert, Badge, Button, Col, Collapse, Form, FormControl, FormSelect, Modal, Row, Spinner, Table } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import {
  useAddInspectionFileMutation,
  useAddRepairItemMutation,
  useAlternateRepairItemMutation,
  useGetEmployeesQuery,
  useGetJobInspectionQuery,
  useGetSparePartsQuery,
  useRemoveInspectionFileMutation,
  useRemoveRepairItemMutation,
  useSaveJobInspectionMutation,
} from "@/store/features/apiSlice";
import SparePartsSections from "./SparePartsSections";
import InvoiceModal from "./InvoiceModal";
import CustomerApprovalModal from "./CustomerApprovalModal";   // opened only to preview the estimate (estimateOnly)
import { useSetJobSpareMarkupMutation } from "./priceAdjustmentApi";
import { useLazyGetInspectionHistoryQuery } from "./inspectionHistoryApi";
import InspectionSheetModal from "./InspectionSheetModal";   // "Create inspection sheet" (fluid + key inspections, print / PDF)
import { useSetJobMarkupMutation, useSetRepairWarrantyMutation, useUpdateRepairQtyMutation, useSetRepairLineMarkupMutation } from "./inspectionQtyApi";

// Mechanical Stage 7 · Vehicle Job Inspection
// Props: jobId, onHide, onSaved?({ jobId, stageCompleted })
const UPLOAD_URL = `${process.env.NEXT_PUBLIC_BASE_URL}/file/upload`;
const URL_FIX = ["https://i4i4.fra.idrivee2-52.com", "https://d8y1.c2.e2-9.dev"]; // same storage-host fix as the evidence window
const letter = (n) => String.fromCharCode(97 + (n % 26));
const money = (n) => `Rs. ${Number(n || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// hand-drawn signature (mouse / finger / pen). onChange(dataUrl | "")
function SignaturePad({ onChange, disabled }) {
  const ref = useRef(null);
  const drawing = useRef(false);
  const [inked, setInked] = useState(false);
  const pos = (e) => {
    const c = ref.current, r = c.getBoundingClientRect();
    return [((e.clientX - r.left) * c.width) / r.width, ((e.clientY - r.top) * c.height) / r.height];
  };
  const down = (e) => {
    if (disabled) return;
    e.preventDefault();
    ref.current.setPointerCapture?.(e.pointerId);
    drawing.current = true;
    const ctx = ref.current.getContext("2d");
    const [x, y] = pos(e);
    ctx.lineWidth = 2.5; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#111827";
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 0.1, y + 0.1); ctx.stroke();
  };
  const move = (e) => {
    if (!drawing.current) return;
    const ctx = ref.current.getContext("2d");
    const [x, y] = pos(e);
    ctx.lineTo(x, y); ctx.stroke();
  };
  const up = () => {
    if (!drawing.current) return;
    drawing.current = false;
    setInked(true);
    onChange(ref.current.toDataURL("image/png"));
  };
  const clear = () => {
    const c = ref.current;
    c.getContext("2d").clearRect(0, 0, c.width, c.height);
    setInked(false);
    onChange("");
  };
  return (
    <div>
      <canvas
        ref={ref} width={600} height={160}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} onPointerCancel={up}
        style={{ width: "100%", height: 130, border: "1px dashed #94a3b8", borderRadius: 8, background: "#fff", touchAction: "none", cursor: disabled ? "not-allowed" : "crosshair" }}
      />
      <div className="d-flex justify-content-between align-items-center mt-1">
        <span className="small text-muted">{inked ? "Signature captured" : "Sign inside the box (mouse, finger or pen)"}</span>
        <Button size="sm" variant="outline-secondary" disabled={disabled || !inked} onClick={clear}><Icon icon="mdi:eraser" width="16" height="16" /> Clear</Button>
      </div>
    </div>
  );
}

// Searchable dropdown of the employees: type to filter by name / employee no / designation, click to pick.
function EmployeePicker({ value, onChange, employees, disabled, placeholder = "Select the head mechanic" }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");          // what is typed while searching
  const [typing, setTyping] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    const away = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) { setOpen(false); setTyping(false); } };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, []);

  const q = (typing ? text : "").trim().toLowerCase();
  const list = employees.filter((e) => !q || [e.name, e.no, e.designation].some((v) => String(v || "").toLowerCase().includes(q)));
  const pick = (e) => { onChange(e.name); setOpen(false); setTyping(false); setText(""); };

  return (
    <div ref={boxRef} className="position-relative">
      <div className="input-group">
        <span className="input-group-text bg-white"><Icon icon="mdi:account-hard-hat-outline" width="20" height="20" /></span>
        <FormControl
          autoComplete="off"
          disabled={disabled}
          placeholder={placeholder}
          value={typing ? text : value}
          onFocus={() => setOpen(true)}
          onChange={(e) => { setText(e.target.value); setTyping(true); setOpen(true); }}
          onKeyDown={(e) => { if (e.key === "Enter" && list.length === 1) { e.preventDefault(); pick(list[0]); } if (e.key === "Escape") { setOpen(false); setTyping(false); } }}
        />
        {value && !disabled && (
          <Button variant="outline-secondary" aria-label="Clear" onClick={() => { onChange(""); setText(""); setTyping(false); }}><Icon icon="mdi:close" width="18" height="18" /></Button>
        )}
        <Button variant="outline-secondary" disabled={disabled} aria-label="Open list" onClick={() => setOpen(!open)}><Icon icon={open ? "mdi:chevron-up" : "mdi:chevron-down"} width="20" height="20" /></Button>
      </div>
      {open && !disabled && (
        <div className="position-absolute w-100 bg-white border rounded-3 shadow mt-1" style={{ zIndex: 1055, maxHeight: 240, overflowY: "auto" }}>
          {list.length === 0 && <div className="p-3 text-muted small">No employee found{q ? ` for "${text.trim()}"` : ""}.</div>}
          {list.map((e) => (
            <button key={e.key} type="button" className={`d-flex align-items-center gap-2 w-100 text-start border-0 px-3 py-2 ${e.name === value ? "bg-primary-subtle" : "bg-white"}`} onClick={() => pick(e)}>
              <span className="d-inline-flex align-items-center justify-content-center rounded-circle bg-body-tertiary flex-shrink-0 fw-semibold" style={{ width: 30, height: 30, fontSize: 12 }}>{String(e.name || "?").trim().slice(0, 1).toUpperCase()}</span>
              <span className="flex-grow-1">
                <span className="d-block fw-semibold lh-sm">{e.name}</span>
                <span className="small text-muted">{[e.designation, e.no].filter(Boolean).join(" · ")}</span>
              </span>
              {e.name === value && <Icon icon="mdi:check" width="18" height="18" className="text-primary" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// a. b. c. lines (add / remove)
function LineList({ lines, onChange, disabled, placeholder = "Write here" }) {
  const set = (i, v) => onChange(lines.map((x, n) => (n === i ? v : x)));
  return (
    <div className="d-flex flex-column gap-2">
      {lines.map((v, i) => (
        <div key={i} className="d-flex align-items-center gap-2">
          <span className="fw-semibold text-muted" style={{ width: 22 }}>{letter(i)}.</span>
          <FormControl autoComplete="off" maxLength={300} value={v} disabled={disabled} placeholder={placeholder} onChange={(e) => set(i, e.target.value)} />
          {!disabled && lines.length > 1 && (
            <Button size="sm" variant="outline-danger" aria-label="Remove line" onClick={() => onChange(lines.filter((_, n) => n !== i))}>
              <Icon icon="mdi:close" width="16" height="16" />
            </Button>
          )}
        </div>
      ))}
      {!disabled && (
        <div><Button size="sm" variant="outline-primary" onClick={() => onChange([...lines, ""])}><Icon icon="mdi:plus" width="16" height="16" /> Add line</Button></div>
      )}
    </div>
  );
}

// ---- Diagnosis: numbered list with soft inputs (used for Identified Faults and Root Cause) ----
const DG_CSS = `
.dg-scan { border: 1.5px dashed #cbd5e1; border-radius: 14px; background: #f8fafc; padding: 14px; transition: border-color .15s, background .15s; }
.dg-scan.drag { border-color: #0f172a; background: #eef2f7; }
.dg-scan-h { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.dg-scan-ic { width: 42px; height: 42px; border-radius: 12px; background: #0f172a; color: #fff; display: grid; place-items: center; flex: none; }
.dg-scan-t { font-weight: 700; color: #0f172a; line-height: 1.2; } .dg-scan-s { color: #64748b; font-size: .82rem; }
.dg-btn { display: inline-flex; align-items: center; gap: 6px; height: 38px; padding: 0 14px; border-radius: 10px; border: 1.5px solid #0f172a; background: #fff; color: #0f172a; font-weight: 600; cursor: pointer; margin-left: auto; }
.dg-btn:hover { background: #0f172a; color: #fff; } .dg-btn:disabled { opacity: .55; cursor: default; }
.dg-files { display: grid; gap: 8px; margin-top: 12px; grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr)); }
.dg-file { display: flex; align-items: center; gap: 10px; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 8px 10px; min-width: 0; }
.dg-file .ic { width: 36px; height: 36px; border-radius: 9px; background: #f1f5f9; color: #334155; display: grid; place-items: center; flex: none; }
.dg-file a { color: #0f172a; font-weight: 600; text-decoration: none; min-width: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .dg-file a:hover { text-decoration: underline; }
.dg-file button { width: 30px; height: 30px; border: 0; border-radius: 8px; background: transparent; color: #64748b; display: grid; place-items: center; cursor: pointer; } .dg-file button:hover { background: #f1f5f9; color: #0f172a; }
.dg-grid { display: grid; gap: 14px; grid-template-columns: 1fr 1fr; margin-top: 14px; }
@media (max-width: 575px) { .vj-modal .modal-footer { flex-wrap: wrap; } .vj-modal .modal-footer > .btn { flex: 1 1 140px; } .dg-scan, .dg-panel { padding: 12px; } }
@media (max-width: 767px) { .dg-grid { grid-template-columns: 1fr; } .dg-btn { margin-left: 0; } }
.dg-panel { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 14px; min-width: 0; }
.dg-panel-h { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
.dg-panel-h .ic { width: 32px; height: 32px; border-radius: 9px; background: #f1f5f9; color: #0f172a; display: grid; place-items: center; }
.dg-panel-h b { color: #0f172a; } .dg-panel-h small { display: block; color: #64748b; font-size: .78rem; line-height: 1.2; }
.dg-count { margin-left: auto; min-width: 26px; height: 24px; border-radius: 999px; background: #0f172a; color: #fff; font-size: .78rem; font-weight: 700; display: grid; place-items: center; padding: 0 8px; }
.dg-count.zero { background: #e2e8f0; color: #64748b; }
.dg-row { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.dg-n { width: 26px; height: 26px; border-radius: 8px; background: #f1f5f9; color: #475569; font-weight: 700; font-size: .8rem; display: grid; place-items: center; flex: none; }
.dg-row input { flex: 1; min-width: 0; height: 42px; border: 1px solid #d5dbe3; border-radius: 10px; padding: 0 12px; background: #fff; color: #0f172a; outline: none; }
.dg-row input:focus { border-color: #0f172a; box-shadow: 0 0 0 3px rgba(15,23,42,.1); } .dg-row input:disabled { background: #f8fafc; color: #475569; }
.dg-x { width: 34px; height: 34px; border: 0; border-radius: 8px; background: transparent; color: #94a3b8; display: grid; place-items: center; cursor: pointer; flex: none; } .dg-x:hover { background: #f1f5f9; color: #0f172a; }
.dg-add { display: inline-flex; align-items: center; gap: 6px; border: 0; background: transparent; color: #0f172a; font-weight: 600; padding: 6px 4px; cursor: pointer; } .dg-add:hover { text-decoration: underline; }
.dg-link { display: flex; align-items: center; gap: 8px; margin-top: 14px; padding: 10px 12px; border-radius: 12px; background: #f1f5f9; color: #475569; font-size: .84rem; }
.dg-link b { color: #0f172a; }
`;
function DiagList({ lines, onChange, disabled, placeholder, icon, title, sub }) {
  const set = (i, v) => onChange(lines.map((x, n) => (n === i ? v : x)));
  const filled = lines.filter((x) => x.trim()).length;
  return (
    <div className="dg-panel">
      <div className="dg-panel-h">
        <span className="ic"><Icon icon={icon} width="18" height="18" /></span>
        <div><b>{title}</b><small>{sub}</small></div>
        <span className={`dg-count ${filled ? "" : "zero"}`}>{filled}</span>
      </div>
      {lines.map((v, i) => (
        <div key={i} className="dg-row">
          <span className="dg-n">{i + 1}</span>
          <input autoComplete="off" maxLength={300} value={v} disabled={disabled} placeholder={placeholder} onChange={(e) => set(i, e.target.value)} />
          {!disabled && lines.length > 1 && <button type="button" className="dg-x" aria-label="Remove line" onClick={() => onChange(lines.filter((_, n) => n !== i))}><Icon icon="mdi:close" width="18" height="18" /></button>}
        </div>
      ))}
      {!disabled && <button type="button" className="dg-add" onClick={() => onChange([...lines, ""])}><Icon icon="mdi:plus-circle-outline" width="18" height="18" /> Add another</button>}
    </div>
  );
}
const fileIcon = (name = "") => (/\.pdf$/i.test(name) ? "mdi:file-pdf-box" : /\.(png|jpe?g|webp|gif)$/i.test(name) ? "mdi:file-image-outline" : /\.(csv|xls|xlsx)$/i.test(name) ? "mdi:file-table-outline" : "mdi:file-document-outline");

// ---- Price adjustment: chips + live effect (used under the Labour list and under the Spare Parts table) ----
const PA_CSS = `
.vj-modal .pa { margin-top: 14px; background: #fff; border: 1px solid #e5e7eb; border-radius: 16px; padding: 14px 16px; }
.vj-modal .pa-h { display: flex; align-items: center; gap: 12px; }
.vj-modal .pa-ico { width: 38px; height: 38px; border-radius: 11px; display: grid; place-items: center; background: #111827; color: #fff; flex: none; }
.vj-modal .pa-h b { display: block; color: var(--ink); line-height: 1.2; } .vj-modal .pa-h small { display: block; color: var(--mut); font-size: .8rem; line-height: 1.3; }
.vj-modal .pa-chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.vj-modal .pa-chip { border: 1.5px solid #d6d9de; background: #fff; color: #374151; border-radius: 999px; min-height: 38px; padding: 0 16px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; transition: all .12s; }
.vj-modal .pa-chip:hover:not(:disabled) { border-color: #111827; }
.vj-modal .pa-chip.on { background: #111827; border-color: #111827; color: #fff; box-shadow: 0 2px 6px rgba(17,24,39,.25); }
.vj-modal .pa-chip:disabled { cursor: default; opacity: .6; }
.vj-modal .pa-foot { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px 20px; margin-top: 12px; padding-top: 12px; border-top: 1px solid #eef0f3; }
.vj-modal .pa-sum { font-size: .88rem; color: #374151; } .vj-modal .pa-sum b { color: var(--ink); } .vj-modal .pa-sum .up { color: #15803d; font-weight: 700; }
.vj-modal .pa-foot .form-check { margin: 0; } .vj-modal .pa-foot .form-check-label { font-weight: 600; color: var(--ink); } .vj-modal .pa-foot .form-check-input { width: 2.4em; height: 1.3em; }
@media (max-width: 575px) { .vj-modal .pa { padding: 12px; } .vj-modal .pa-chip { flex: 1 1 22%; justify-content: center; padding: 0 8px; border-radius: 12px; } .vj-modal .pa-chip.wide { flex-basis: 100%; } }
`;
function PriceAdjust({ title, sub, value, options, onChange, disabled, busy, base, final, pctNow, showAdj, onShowAdj, switchId, empty }) {
  const diff = Math.round((final - base) * 100) / 100;
  const adjusted = diff !== 0 || pctNow > 0;   // true also when only individual lines carry a price adjustment
  const effPct = base > 0 ? Math.round((diff / base) * 10000) / 100 : pctNow;
  return (
    <div className="pa">
      <div className="pa-h">
        <span className="pa-ico"><Icon icon="mdi:percent-outline" width="20" height="20" /></span>
        <div style={{ minWidth: 0 }}><b>{title}</b><small>{sub}</small></div>
        {busy && <Spinner size="sm" className="ms-auto" />}
      </div>
      <div className="pa-chips" role="radiogroup" aria-label={title}>
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={value === o.value} disabled={disabled} className={`pa-chip ${value === o.value ? "on" : ""} ${o.value === "same" ? "wide" : ""}`} onClick={() => value !== o.value && onChange(o.value)}>
            {value === o.value && <Icon icon="mdi:check" width="16" height="16" />}{o.label}
          </button>
        ))}
      </div>
      <div className="pa-foot">
        <div className="pa-sum">
          {empty ? "Add items to see the effect." : adjusted ? <>Base <b>{money(base)}</b> <span className="up">+ {money(diff)} ({effPct}%)</span> = <b>{money(final)}</b></> : <>No price adjustment · <b>{money(final)}</b></>}
        </div>
        <Form.Check type="switch" id={switchId} label="Show price breakdown" checked={showAdj && adjusted} disabled={!adjusted} onChange={(e) => onShowAdj(e.target.checked)} />
      </div>
    </div>
  );
}

// ---- Vehicle History / ERP check ----
const HX_CSS = `
.hx-tl { display: grid; gap: 8px; grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr)); }
.hx-job { display: flex; align-items: center; gap: 12px; background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 12px 12px; min-width: 0; text-align: left; }
.hx-job .ic { width: 40px; height: 40px; border-radius: 11px; background: #f1f5f9; color: #334155; display: grid; place-items: center; flex: none; }
.hx-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.hx-top { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; min-width: 0; }
.hx-top b { color: #0f172a; font-size: .98rem; line-height: 1.2; overflow-wrap: anywhere; } .hx-main small { color: #64748b; line-height: 1.2; }
.hx-st { font-size: .68rem; font-weight: 700; letter-spacing: .03em; text-transform: uppercase; padding: 2px 8px; border-radius: 999px; background: #e2e8f0; color: #334155; white-space: nowrap; }
.hx-go { display: inline-flex; align-items: center; gap: 2px; color: #475569; font-weight: 600; font-size: .82rem; flex: none; } .hx-click:hover .hx-go { color: #0f172a; }
@media (max-width: 575px) { .hx-go-t { display: none; } .hx-job { padding: 10px; gap: 10px; } .hx-job .ic { width: 36px; height: 36px; } }
.hx-empty { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-radius: 12px; background: #f8fafc; border: 1px dashed #cbd5e1; color: #64748b; }
.hx-qs { display: grid; gap: 10px; margin-top: 14px; }
.hx-q { display: flex; align-items: center; gap: 12px; background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 10px 12px; flex-wrap: wrap; }
.hx-q .ic { width: 38px; height: 38px; border-radius: 11px; background: #f1f5f9; color: #0f172a; display: grid; place-items: center; flex: none; }
.hx-q.yes .ic { background: #0f172a; color: #fff; }
.hx-q .t { flex: 1 1 0; min-width: 120px; } .hx-q .t b { color: #0f172a; display: block; line-height: 1.25; } .hx-q .t small { color: #64748b; display: block; line-height: 1.25; }
.hx-seg { display: inline-flex; background: #f1f5f9; border-radius: 12px; padding: 3px; gap: 2px; flex: none; }
.hx-seg button { border: 0; background: transparent; height: 36px; min-width: 76px; padding: 0 14px; border-radius: 9px; font-weight: 700; color: #64748b; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; transition: all .12s; }
.hx-seg button.on-yes { background: #0f172a; color: #fff; box-shadow: 0 1px 3px rgba(15,23,42,.3); } .hx-seg button.on-no { background: #fff; color: #0f172a; box-shadow: 0 1px 3px rgba(15,23,42,.18); }
.hx-seg button:disabled { cursor: default; opacity: .7; }
.hx-note { margin-top: 12px; } .hx-note label { display: flex; align-items: center; gap: 6px; font-weight: 600; color: #334155; font-size: .85rem; margin-bottom: 6px; }
.hx-note textarea { width: 100%; border: 1px solid #d5dbe3; border-radius: 12px; padding: 10px 12px; resize: vertical; outline: none; color: #0f172a; background: #fff; }
.hx-note textarea:focus { border-color: #0f172a; box-shadow: 0 0 0 3px rgba(15,23,42,.1); }
@media (max-width: 575px) { .hx-seg { width: 100%; } .hx-seg button { flex: 1; } }
`;
function HxQuestion({ icon, title, sub, value, onChange, disabled }) {
  return (
    <div className={`hx-q ${value === true ? "yes" : ""}`}>
      <span className="ic"><Icon icon={icon} width="20" height="20" /></span>
      <div className="t"><b>{title}</b><small>{sub}</small></div>
      <div className="hx-seg" role="group" aria-label={title}>
        <button type="button" disabled={disabled} className={value === true ? "on-yes" : ""} aria-pressed={value === true} onClick={() => onChange(value === true ? null : true)}>
          {value === true && <Icon icon="mdi:check" width="16" height="16" />} Yes
        </button>
        <button type="button" disabled={disabled} className={value === false ? "on-no" : ""} aria-pressed={value === false} onClick={() => onChange(value === false ? null : false)}>No</button>
      </div>
    </div>
  );
}

// Yes / No (tri-state: null = not answered)
// Big tap-friendly choice buttons (replaces the small radio circles). options: [{ value, label, icon, tone: "green" | "amber" | "dark" }]
const TONES = { green: ["#16a34a", "#f0fdf4", "#14532d"], amber: ["#d97706", "#fffbeb", "#78350f"], dark: ["#111827", "#f3f4f6", "#111827"] };
function Choice({ value, onChange, options, disabled }) {
  return (
    <div role="radiogroup" style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
      {options.map((o) => {
        const on = value === o.value;
        const [c, bg, fg] = TONES[o.tone || "dark"];
        return (
          <button key={String(o.value)} type="button" role="radio" aria-checked={on} disabled={disabled} onClick={() => onChange(o.value)}
            style={{ flex: "1 1 190px", display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderRadius: 12, textAlign: "left", fontWeight: 600, cursor: disabled ? "default" : "pointer",
              border: `1.5px solid ${on ? c : "#d6d9de"}`, background: on ? bg : "#fff", color: on ? fg : "#4b5563", boxShadow: on ? `0 0 0 3px ${c}22` : "none", opacity: disabled && !on ? 0.6 : 1, transition: "all .15s" }}>
            <span style={{ width: 30, height: 30, borderRadius: 9, display: "grid", placeItems: "center", flex: "none", background: on ? c : "#f3f4f6", color: on ? "#fff" : "#6b7280" }}>
              <Icon icon={o.icon} width="18" height="18" />
            </span>
            <span style={{ flex: 1 }}>{o.label}</span>
            {on && <Icon icon="mdi:check-circle" width="20" height="20" style={{ color: c }} />}
          </button>
        );
      })}
    </div>
  );
}

function YesNo({ value, onChange, disabled }) {
  return (
    <div className="btn-group" role="group">
      {[[true, "Yes"], [false, "No"]].map(([v, t]) => (
        <Button key={t} variant={value === v ? (v ? "success" : "secondary") : "outline-secondary"} className="vj-yn px-4" disabled={disabled} onClick={() => onChange(value === v ? null : v)}>{t}</Button>
      ))}
    </div>
  );
}

// One section card (Extra Job Scope look): maroon left border, icon badge, title, optional hint / summary and a done tick.
function Card({ title, hint, children, right, icon = "mdi:clipboard-text-outline", summary, done, anchor, flush, optional }) {
  return (
    <div data-vj={anchor} className="vj-card">
      <div className="vj-card-h">
        <span className="vj-ico"><Icon icon={icon} width="18" height="18" /></span>
        <div className="me-auto" style={{ minWidth: 150 }}>
          <div className="vj-card-t">
            {title}
            {optional && <span className="vj-opt">Optional</span>}
            {done === true && <Icon icon="mdi:check-circle" width="18" height="18" className="text-success" />}
          </div>
          {hint && <div className="vj-card-s">{hint}</div>}
          {summary ? <div className="vj-card-s fw-semibold">{summary}</div> : null}
        </div>
        {right && <div>{right}</div>}
      </div>
      <div className={`vj-card-b ${flush ? "flush" : ""}`}>{children}</div>
    </div>
  );
}

const Concern = ({ title, list, extra, note }) => (
  <div className="border rounded-3 p-2 px-3 mb-2 bg-white">
    <div className="fw-semibold mb-1">{title} <Badge bg="secondary" pill>{list.length + (extra ? 1 : 0) + (note ? 1 : 0)}</Badge></div>
    <div>
      {extra && <div className="mb-1"><span className="text-muted small">Complaint: </span>{extra}</div>}
      {list.length === 0 && !extra && !note ? <span className="text-muted small">Nothing recorded.</span> : list.map((c, n) => (
        <div key={n} className="d-flex gap-2"><span className="fw-semibold text-muted" style={{ width: 20 }}>{letter(n)}.</span><span>{c.name}<span className="text-muted small"> · {c.title}</span></span></div>
      ))}
      {note && <div className="mt-1" style={{ whiteSpace: "pre-wrap" }}><span className="text-muted small">Additional note: </span>{note}</div>}
    </div>
  </div>
);


// "Warranty claim" pill: grey outline when off, solid green with a shield tick when on
function ClaimPill({ on, disabled, onChange }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)} title={on ? "Warranty claim - not charged. Click to charge it again" : "Mark as a warranty claim (not charged)"}
      style={{ display: "inline-flex", alignItems: "center", gap: 5, marginTop: 6, padding: "3px 10px 3px 7px", borderRadius: 999, fontSize: ".75rem", fontWeight: 600, lineHeight: 1.4, cursor: disabled ? "default" : "pointer",
        border: `1.5px solid ${on ? "#16a34a" : "#cbd0d6"}`, background: on ? "#16a34a" : "#fff", color: on ? "#fff" : "#4b5563", opacity: disabled ? 0.65 : 1, transition: "all .15s" }}>
      <Icon icon={on ? "mdi:shield-check" : "mdi:shield-outline"} width="15" height="15" />
      {on ? "Warranty claim" : "Claim warranty"}
    </button>
  );
}

export default function VehicleJobInspectionModal({ jobId, onHide, onSaved }) {
  const { data, isLoading, isError, error: loadError, refetch } = useGetJobInspectionQuery(jobId, { skip: !jobId, refetchOnMountOrArgChange: true });
  const [save, { isLoading: saving }] = useSaveJobInspectionMutation();
  const [addItem, { isLoading: addingItem }] = useAddRepairItemMutation();
  const [altItem] = useAlternateRepairItemMutation();
  const [removeItem] = useRemoveRepairItemMutation();
  const [addFile] = useAddInspectionFileMutation();
  const [removeFile] = useRemoveInspectionFileMutation();

  const [testRun, setTestRun] = useState(null);
  const [faultsFound, setFaultsFound] = useState(null);
  const [faults, setFaults] = useState([""]);
  const [identified, setIdentified] = useState([""]);
  const [roots, setRoots] = useState([""]);
  const [previousRepair, setPreviousRepair] = useState(null);
  const [newRepair, setNewRepair] = useState(null);
  const [warranty, setWarranty] = useState(null);
  const [historyRemarks, setHistoryRemarks] = useState("");
  // earlier jobs of this vehicle: loaded from the server only when "Related to a previous repair?" is Yes, 3 at a time
  const [loadHistory] = useLazyGetInspectionHistoryQuery();
  const [hist, setHist] = useState({ items: [], total: 0, hasMore: false, loaded: false, loading: false, failed: false });
  const [invoiceJobId, setInvoiceJobId] = useState(null);   // an earlier job whose invoice is being viewed
  const moreHistory = async () => {
    setHist((h) => ({ ...h, loading: true, failed: false }));
    try {
      const r = await loadHistory({ jobId, offset: hist.items.length, limit: 3 }).unwrap();
      setHist((h) => ({ items: [...h.items, ...(r.items || [])], total: r.total || 0, hasMore: !!r.hasMore, loaded: true, loading: false, failed: false }));
    } catch (_) { setHist((h) => ({ ...h, loading: false, failed: true, loaded: true })); }
  };
  useEffect(() => { if (previousRepair === true && !hist.loaded && !hist.loading && jobId) moreHistory(); /* eslint-disable-next-line */ }, [previousRepair, jobId]);
  const [repairTypes, setRepairTypes] = useState([]);
  const [extraParents, setExtraParents] = useState([]); // labour types added here (not picked in the complaint stage): [{ parent, department }]
  const [signer, setSigner] = useState("");
  const { data: employeeRows = [] } = useGetEmployeesQuery();
  // people who have not resigned; mechanics first, then A-Z. A saved signer who has since resigned stays selectable.
  const people = employeeRows
    .filter((e) => e.status !== "Resigned")
    .map((e) => ({ key: e.dbId, name: e.name, no: e.id, designation: e.designation }))
    .sort((a, b) => (/mechanic/i.test(b.designation || "") - /mechanic/i.test(a.designation || "")) || String(a.name).localeCompare(String(b.name)));
  const [signature, setSignature] = useState(""); // PNG data URL of the drawn signature
  const [showSheet, setShowSheet] = useState(false);   // inspection sheet window
  const [tab, setTab] = useState("spare");   // the tab that is showing
  const bodyRef = useRef(null);
  const [showMain, setShowMain] = useState(false);
  const [showSub, setShowSub] = useState(false);
  // spare parts are recorded in this window too (departments with a spare parts stage right after the inspection)
  const { data: spData } = useGetSparePartsQuery(jobId, { skip: !jobId });
  const [showEstimate, setShowEstimate] = useState(false);   // the estimate, as the Customer Approval window shows it
  const [showAdj, setShowAdj] = useState(false); // Repair list: show the actual price / increase lines under the adjusted prices (default off)
  const [showAdjSpare, setShowAdjSpare] = useState(false); // Spare parts: its own switch
  const [updateQty] = useUpdateRepairQtyMutation();
  const [setRepairWarranty] = useSetRepairWarrantyMutation();
  const [setLineMarkup] = useSetRepairLineMarkupMutation();
  const [setMarkup, { isLoading: savingMarkup }] = useSetJobMarkupMutation();
  const [setSpareMarkup, { isLoading: savingSpareMarkup }] = useSetJobSpareMarkupMutation();
  const [qtyLive, setQtyLive] = useState({}); // qty typed in the Labour list table (saved when the cursor leaves the box)
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [form, setForm] = useState({ description: "", qty: "1", amount: "", repairType: "" }); // new repair line
  const [editId, setEditId] = useState(null);
  const [edit, setEdit] = useState({ description: "", qty: "1", amount: "", repairType: "" }); // alternate line
  const [showOld, setShowOld] = useState(false);
  const fileRef = useRef(null);
  const initRef = useRef(false);
  const snapRef = useRef(null);                  // the form as it was when loaded / last saved (to detect unsaved changes)
  const [initDone, setInitDone] = useState(false);

  // fill the form ONCE from the saved record (later refetches - uploads, repair lines - must not wipe what is being typed)
  useEffect(() => {
    if (!data || initRef.current) return;
    initRef.current = true;
    const i = data.inspection;
    setTestRun(i?.testRun ?? null);
    setFaultsFound(i?.faultsFound ?? null);
    setFaults(data.faults?.length ? data.faults : [""]);
    setIdentified(data.identifiedFaults?.length ? data.identifiedFaults : [""]);
    setRoots(data.rootCauses?.length ? data.rootCauses : [""]);
    setPreviousRepair(i?.previousRepair ?? null);
    setNewRepair(i?.newRepair ?? null);
    setWarranty(i?.warranty ?? null);
    setHistoryRemarks(i?.historyRemarks || "");
    setRepairTypes(i?.repairTypes || []);
    // saved types that are not from the complaint stage come back as extra parents
    const fromComplaint = new Set((data.repairGroups || []).map((g) => g.parent));
    const extras = [];
    (i?.repairTypes || []).forEach((t) => {
      const parent = String(t).includes(" > ") ? String(t).split(" > ")[0] : t;
      const hit = (data.repairTree || []).find((g) => g.parent === parent);
      if (!fromComplaint.has(parent) && hit && !extras.some((x) => x.parent === parent)) extras.push({ parent, department: hit.department });
    });
    // the saved ones remember the department they were picked from
    const saved = (Array.isArray(i?.extraParents) ? i.extraParents : []).filter((x) => (data.repairTree || []).some((g) => g.parent === x.parent && g.department === x.department));
    saved.forEach((x) => { const k = extras.findIndex((e) => e.parent === x.parent); if (k >= 0) extras[k] = x; else extras.push(x); });
    setExtraParents(extras);
    setInitDone(true);
    setSigner(i?.signedByName || "");
  }, [data]);

  const job = data?.job;
  const readOnly = data && !data.canRecord;
  const signed = Boolean(data?.signed);
  const active = (data?.repairItems || []).filter((r) => r.status === "ACTIVE");
  // price adjustment (markup %) of the job: added to EACH repair line and EACH spare part line separately, then summed
  const pct = Number(data?.markupPercent || 0);
  // the % is added to the UNIT PRICE of each line, so the line amount = qty x (unit price + %)
  const adjUnit = (u, own) => Math.round((Number(u) || 0) * (100 + (own != null ? Number(own) : pct))) / 100; // own = the line's individual % (null = follow the job %)
  const linePct = (r) => (r?.markupPercent != null ? Number(r.markupPercent) : pct);
  const changeLinePct = async (r, v) => { try { await setLineMarkup({ jobId, itemId: r.id, percent: v === "same" ? null : Number(v) }).unwrap(); } catch (ex) { fail(ex, "Could not change the price adjustment of this item."); } };
  // spare parts have their own adjustment (by default the same as the repair one)
  const sparePct = Number(data?.sparePercent ?? data?.markupPercent ?? 0);
  const adjUnitS = (u, own) => Math.round((Number(u) || 0) * (100 + (own != null ? Number(own) : sparePct))) / 100;
  // "Warranty available? Yes": a line marked as a warranty claim is shown as "Warranty claim" and is not charged
  const wOn = warranty === true;
  const claimed = (x) => Boolean(wOn && x?.warrantyClaim);
  const repairGross = active.filter((r) => !claimed(r)).reduce((sum, r) => sum + (r.qty || 1) * adjUnit(r.unitPrice ?? r.amount, r.markupPercent), 0);
  const spareGross = spData
    ? (spData.items || []).filter((i) => !claimed(i)).reduce((sum, i) => sum + i.qty * adjUnitS(i.unitPrice, i.markupPercent), 0)
      + (spData.quotes || []).filter((q) => q.quotedPrice != null).reduce((sum, q) => sum + adjUnitS(q.quotedPrice), 0)
    : 0;
  const repairBase = active.filter((r) => !claimed(r)).reduce((sum, r) => sum + (r.qty || 1) * Number(r.unitPrice ?? r.amount ?? 0), 0);
  const spareBase = spData ? (spData.items || []).filter((i) => !claimed(i)).reduce((sum, i) => sum + i.qty * Number(i.unitPrice || 0), 0) + (spData.quotes || []).filter((q) => q.quotedPrice != null).reduce((sum, q) => sum + Number(q.quotedPrice || 0), 0) : 0;
  const pctOptions = [...new Set([...(data?.markupOptions || [0, 2, 5, 8, 10, 12]), pct])].sort((a, b) => a - b);
  const sparePctOptions = [...new Set([...(data?.markupOptions || [0, 2, 5, 8, 10, 12]), sparePct])].sort((a, b) => a - b);
  const old = (data?.repairItems || []).filter((r) => r.status !== "ACTIVE");
  // Show the problem in a SweetAlert; when it is closed, open the tab that needs fixing and scroll to it
  const problem = (msg, anchor) => {
    setError(msg);
    Swal.fire({ title: "Please check", text: msg, icon: "error", confirmButtonText: "OK, show me", confirmButtonColor: "#8f0b0b" }).then(() => {
      setTab(anchor === "spare-send" ? "spare" : anchor === "faults" ? "testrun" : anchor);   // anchors are named after the tabs: testrun, faults, spare, repair, sign
      setTimeout(() => {
        const el = document.querySelector(`.vj-modal [data-vj="${anchor}"]`);
        if (!el) return;
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.add("vj-flash");
        setTimeout(() => el.classList.remove("vj-flash"), 2500);
        setTimeout(() => el.querySelector("input:not([type=hidden]):not([disabled]), textarea, canvas")?.focus?.({ preventScroll: true }), 450);
      }, 120);
    });
  };
  const fail = (ex, fb) => Swal.fire({ title: "Failed", text: ex?.data?.message || ex?.message || fb, icon: "error" });

  const showFaults = testRun === "NECESSARY";   // Faults are asked only when a test run is necessary
  const payload = (complete) => ({
    jobId, testRun, faultsFound: showFaults ? faultsFound : false, faults: showFaults ? faults : [], identifiedFaults: identified, rootCauses: roots,
    previousRepair, newRepair, warranty, historyRemarks, extraParents,
    // the parent types picked in the complaint stage are always included
    repairTypes: [...new Set([...shownGroups.map((g) => g.parent), ...repairTypes])],
    complete, signerName: signer.trim(), signatureImage: complete ? signature : undefined,
  });

  const submit = async (complete) => {
    setError("");
    if (complete) {
      if (showFaults && faultsFound === null) return problem("Select Record Faults or No Faults Found.", "faults");
      if (showFaults && faultsFound && !faults.some((x) => x.trim())) return problem("Record at least one fault.", "faults");
      if (signer.trim().length < 2) return problem("Select the head mechanic.", "sign");
      if (people.length > 0 && !people.some((p) => p.name === signer.trim())) return problem("Select the head mechanic from the list.", "sign");
      if (!signature) return problem("The head mechanic must draw the signature.", "sign");
      // the spare parts / quotation lists are sent to Inventory & Spare Parts automatically when the inspection is signed
      const ok = await Swal.fire({ title: "Sign and complete?", text: `${job.jobNo}: the inspection will be signed by ${signer.trim()} and the job moves to the next stage.`, icon: "question", showCancelButton: true, confirmButtonText: "Sign & complete" });
      if (!ok.isConfirmed) return;
    }
    try {
      const res = await save(payload(complete)).unwrap();
      snapRef.current = currentKey;
      await Swal.fire({ title: complete ? "Inspection signed!" : "Saved!", icon: "success", timer: 1300, showConfirmButton: false });
      // "Update" of an already signed inspection also moves on: the window closes and the next stage (Spare Part Review & Order) opens
      const goNext = complete || signed;
      onSaved?.({ jobId, stageCompleted: Boolean(res.stageCompleted) || goNext, spareCompleted: Boolean(res.spareCompleted) || Boolean(spData?.header?.completedAt) });
      if (goNext) onHide();
    } catch (ex) {
      problem(ex?.data?.message || "Failed to save the inspection.", "sign");
    }
  };

  // scanner report: upload to the file storage, then register it
  const onFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setUploading(true);
    try {
      for (const f of files) {
        if (f.size > 25 * 1024 * 1024) { Swal.fire({ title: "File too large", text: `${f.name} is over 25 MB.`, icon: "warning" }); continue; }
        const fd = new FormData();
        fd.append("file", f);
        const res = await fetch(UPLOAD_URL, { method: "POST", body: fd });
        const up = await res.json().catch(() => ({}));
        if (!res.ok || !up.fileUrl) throw new Error(up.message || `Upload failed (${res.status})`);
        const url = URL_FIX[0] ? up.fileUrl.replace(URL_FIX[0], URL_FIX[1]) : up.fileUrl;
        await addFile({ jobId, fileName: f.name, fileUrl: url, mimeType: f.type, size: f.size }).unwrap();
      }
    } catch (ex) { fail(ex, "Upload failed"); } finally { setUploading(false); }
  };

  // amount in the form = unit price; the line total (qty x unit price) is calculated by the server
  const changeSpareMarkup = async (value) => {   // "same" = follow the labour adjustment
    try { await setSpareMarkup({ jobId, percent: value === "same" ? null : Number(value) }).unwrap(); refetch(); } catch (ex) { fail(ex, "Could not change the spare parts price adjustment."); }
  };
  const changeMarkup = async (percent) => { try { await setMarkup({ jobId, percent }).unwrap(); } catch (ex) { fail(ex, "Could not change the price adjustment."); } };
  const toggleClaim = async (r, claim) => { try { await setRepairWarranty({ jobId, itemId: r.id, claim }).unwrap(); } catch (ex) { fail(ex, "Could not change the warranty claim."); } };
  const commitQty = async (r) => {
    const raw = qtyLive[r.id];
    if (raw === undefined) return;
    const n = Number(raw);
    setQtyLive((m) => { const x = { ...m }; delete x[r.id]; return x; });
    if (raw === "" || n === (r.qty || 1)) return;
    if (!Number.isInteger(n) || n < 1) return problem("Enter a valid quantity (1 or more).", "repair");
    try { await updateQty({ jobId, itemId: r.id, qty: n }).unwrap(); } catch (ex) { fail(ex, "Could not change the quantity."); }
  };
  const itemOf = (f) => ({ description: f.description.trim(), qty: Number(f.qty || 1), unitPrice: Number(f.amount || 0), repairType: f.repairType || undefined });
  const checkItem = (f) => (!f.description.trim() ? "Enter the labour item." : !(Number(f.qty || 1) >= 1 && Number.isInteger(Number(f.qty || 1))) ? "Enter a valid quantity (1 or more)." : f.amount !== "" && !(Number(f.amount) >= 0) ? "Enter a valid unit price." : "");

  const add = async () => {
    const p = checkItem(form); if (p) return problem(p, "repair");
    setError("");
    try { await addItem({ jobId, ...itemOf(form), manual: true }).unwrap(); setForm({ description: "", qty: "1", amount: "", repairType: "" }); } catch (ex) { fail(ex, "Could not add the labour item."); }
  };
  const alternate = async () => {
    const p = checkItem(edit); if (p) return problem(p, "repair");
    setError("");
    try { await altItem({ jobId, itemId: editId, ...itemOf(edit) }).unwrap(); setEditId(null); } catch (ex) { fail(ex, "Could not change the labour item."); }
  };
  const remove = async (r) => {
    const ok = await Swal.fire({ title: "Remove this labour item?", text: r.description, icon: "warning", showCancelButton: true, confirmButtonText: "Remove" });
    if (!ok.isConfirmed) return;
    try {
      await removeItem({ jobId, itemId: r.id }).unwrap();
      // the child type this line came from is unticked too (when no other line of it is left)
      const child = (data?.repairTree || []).flatMap((g) => g.children).find((c) => c.label === r.repairType && c.name === r.description);
      if (child && !active.some((x) => x.id !== r.id && x.repairType === child.label && x.description === child.name)) {
        setRepairTypes((cur) => cur.filter((t) => t !== child.label));
      }
    } catch (ex) { fail(ex, "Could not remove the labour item."); }
  };
  const dropFile = async (f) => {
    const ok = await Swal.fire({ title: "Remove this file?", text: f.fileName, icon: "warning", showCancelButton: true, confirmButtonText: "Remove" });
    if (!ok.isConfirmed) return;
    try { await removeFile(f.id).unwrap(); } catch (ex) { fail(ex, "Could not remove the file."); }
  };
  // per labour type: false = only the ticked child types are shown (default), true = every child type is shown to tick / untick
  const [openGroups, setOpenGroups] = useState({});
  const [addDept, setAddDept] = useState("");   // (kept) department chosen in "Add another labour type"
  const [rtQ, setRtQ] = useState("");             // search box: add a labour type of ANY department
  const [rtOpen, setRtOpen] = useState(false);
  const [childQ, setChildQ] = useState({});        // per labour type: search inside its child types
  const toggleGroup = (name) => setOpenGroups((m) => ({ ...m, [name]: !m[name] }));
  const toggleType = (t) => setRepairTypes((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));

  // Parent types shown in "Select type of labour": the ones from the complaint + the ones added here
  const complaintGroups = data?.repairGroups || [];
  const shownGroups = [
    ...complaintGroups.map((g) => ({ ...g, extra: false })),
    ...extraParents.map((x) => (data?.repairTree || []).find((g) => g.parent === x.parent && g.department === x.department)).filter(Boolean).map((g) => ({ ...g, extra: true })),
  ];
  // labour types that can still be added: this department first, then the other departments (a name that is already shown is skipped)
  const addableParents = (data?.repairTree || []).filter((g) => !shownGroups.some((x) => x.parent === g.parent && (x.extra ? x.department === g.department : true)));
  const addableByDept = addableParents.reduce((m, g) => { const k = g.department || "Other"; (m[k] = m[k] || { current: Boolean(g.isCurrent), list: [] }).list.push(g); return m; }, {});
  const typeOptions = shownGroups.length ? shownGroups.flatMap((g) => [g.parent, ...g.children.map((c) => c.label)]) : data?.repairTypes || [];

  // the form content without "complete" / signature image: used to know if there is anything unsaved
  const draftKey = () => { const { complete, signatureImage, ...rest } = payload(false); return JSON.stringify(rest); };
  const currentKey = initDone ? draftKey() : null;
  useEffect(() => { if (initDone && snapRef.current === null) snapRef.current = currentKey; });   // first render after the form is filled

  // Auto-save: ~1.5 s after the last change the form is saved as a draft (not for a signed inspection - that is saved with "Update").
  // A failed auto-save stays quiet (the Save draft button / the close question still work).
  const [autoState, setAutoState] = useState("");   // "" | "pending" | "saving" | "saved" | "failed"
  const autoBusy = useRef(false);
  useEffect(() => {
    if (!initDone || !data || readOnly || signed || currentKey === null || snapRef.current === null) return undefined;
    if (currentKey === snapRef.current) return undefined;
    setAutoState("pending");
    const t = setTimeout(async () => {
      if (autoBusy.current) return;
      autoBusy.current = true;
      const key = currentKey;
      setAutoState("saving");
      try { await save(payload(false)).unwrap(); snapRef.current = key; setAutoState("saved"); }
      catch (_) { setAutoState("failed"); }
      finally { autoBusy.current = false; }
    }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentKey, initDone, readOnly, signed]);

  // Close: if something typed is not saved yet, ask (Save draft & close / Discard / Keep editing)
  const tryClose = async () => {
    if (saving) return;
    if (!data || readOnly || snapRef.current === null || currentKey === snapRef.current) return onHide();
    const r = await Swal.fire({
      title: "Unsaved changes",
      text: "You typed or ticked something that is not saved yet. Save it as a draft before closing?",
      icon: "warning", showDenyButton: true, showCancelButton: true,
      confirmButtonText: "Save draft & close", denyButtonText: "Discard changes", cancelButtonText: "Keep editing",
    });
    if (r.isConfirmed) {
      try { await save(payload(false)).unwrap(); snapRef.current = currentKey; onSaved?.({ jobId, stageCompleted: false, spareCompleted: false }); onHide(); }
      catch (ex) { setError(ex?.data?.message || "Failed to save the inspection."); }
    } else if (r.isDenied) onHide();
  };

  // A child type ticked -> a line (child name + labour price) is added to the Labour list; unticked -> that line is removed.
  const lineOf = (c) => active.filter((r) => r.repairType === c.label && r.description === c.name);
  // a child type counts as ticked when it was ticked OR its line is already in the Labour list (so saved / added lines show as ticked automatically)
  const isOn = (c) => repairTypes.includes(c.label) || lineOf(c).length > 0;
  const tickedCount = new Set([...repairTypes, ...active.map((r) => r.repairType)].filter((t) => String(t || "").includes(" > "))).size;
  const toggleChild = async (c) => {
    const on = isOn(c);
    setRepairTypes((cur) => (on ? cur.filter((x) => x !== c.label) : cur.includes(c.label) ? cur : [...cur, c.label]));
    try {
      if (!on) {
        if (lineOf(c).length === 0) await addItem({ jobId, description: c.name, qty: 1, unitPrice: Number(c.price || 0), repairType: c.label }).unwrap();
      } else {
        for (const r of lineOf(c)) await removeItem({ jobId, itemId: r.id }).unwrap();
      }
    } catch (ex) { fail(ex, "Could not update the labour list."); }
  };
  const dropExtraParent = async (g) => {
    const ok = await Swal.fire({ title: "Remove this labour type?", text: `${g.parent} and its repair list lines will be removed.`, icon: "warning", showCancelButton: true, confirmButtonText: "Remove" });
    if (!ok.isConfirmed) return;
    try {
      for (const c of g.children) { if (isOn(c)) await toggleChildOff(c); }
      setExtraParents((cur) => cur.filter((x) => !(x.parent === g.parent && x.department === g.department)));
    } catch (ex) { fail(ex, "Could not remove the labour type."); }
  };
  const toggleChildOff = async (c) => {
    setRepairTypes((cur) => cur.filter((x) => x !== c.label));
    for (const r of lineOf(c)) await removeItem({ jobId, itemId: r.id }).unwrap();
  };

  // ---- tabs (Extra Job Scope style pills with a small status badge) ----
  const nIdent = identified.filter((x) => x.trim()).length + roots.filter((x) => x.trim()).length + (data?.scannerFiles?.length || 0);
  const nSpare = spData ? (spData.items || []).length + (spData.quotes || []).length : 0;
  const nFaults = faults.filter((x) => x.trim()).length;
  const tabs = [
    { key: "concerns", label: "Concerns", icon: "mdi:message-alert-outline", badge: (data?.concerns?.main?.length || 0) + (data?.concerns?.sub?.length || 0) + (data?.concerns?.complaint ? 1 : 0) + (data?.concerns?.remarks ? 1 : 0) },
    { key: "testrun", label: "Test run", icon: "mdi:speedometer", ...(!testRun ? { badge: "–" } : showFaults && (faultsFound === null || (faultsFound === true && nFaults === 0)) ? { badge: "!", tone: "w" } : showFaults && faultsFound === true ? { badge: nFaults } : { badge: "✓", tone: "ok" }) },
    { key: "diagnosis", label: "Diagnosis", icon: "mdi:stethoscope", badge: nIdent || "–" },
    { key: "history", label: "History", icon: "mdi:history", badge: previousRepair !== null || newRepair !== null || warranty !== null ? "✓" : "–", tone: previousRepair !== null || newRepair !== null || warranty !== null ? "ok" : "" },
    { key: "spare", label: "Spare parts", icon: "mdi:cog-transfer-outline", badge: spData?.header?.noParts ? "✓" : nSpare || "–", tone: spData?.header?.noParts ? "ok" : "" },
    { key: "repair", label: "Labour", icon: "mdi:clipboard-list-outline", badge: active.length || "–" },
    { key: "sign", label: "Signature", icon: "mdi:draw", badge: signed ? "✓" : "!", tone: signed ? "ok" : "w" },
  ];
  const curTab = tabs.some((t) => t.key === tab) ? tab : "testrun";
  useEffect(() => { bodyRef.current?.closest(".modal-body")?.scrollTo?.({ top: 0 }); }, [curTab]);

  return (
    <>
    <Modal show onHide={saving ? undefined : tryClose} size="xl" centered scrollable fullscreen="xl-down" backdrop="static" enforceFocus={false} dialogClassName="vj-modal">
      <style>{`
        @media (min-width: 992px) { .modal-dialog.vj-modal { --bs-modal-width: 1060px; } }
        .vj-modal { --ink: #111827; --mut: #6b7280; --line: #e5e7eb; --bg: #f4f5f7; --acc: #8f0b0b; }
        .vj-modal .modal-content { border: 0; border-radius: 20px; overflow: hidden; box-shadow: 0 30px 70px -20px rgba(0,0,0,.55); }
        .vj-modal .modal-body { background: #fff !important; padding: 20px 24px; }
        .vj-modal .form-control, .vj-modal .form-select { border-radius: 12px; border: 1.5px solid #e2e6ea; min-height: 48px; background-color: #f9fafb; }
        .vj-modal textarea.form-control { min-height: 0; }
        .vj-modal .form-control:focus, .vj-modal .form-select:focus { border-color: var(--ink); box-shadow: 0 0 0 4px rgba(17,24,39,.08); }
        .vj-modal .input-group > .form-control { border-radius: 0 12px 12px 0; }
        .vj-modal .input-group > .form-control:not(:last-child) { border-radius: 0; }
        .vj-modal .input-group > .input-group-text:first-child { border-radius: 12px 0 0 12px; background: #eef0f3 !important; color: var(--ink); border: 1.5px solid #d4d7dd; border-right: 0; }
        .vj-modal .form-check-input { width: 1.2em; height: 1.2em; border-color: #9ca3af; }
        .vj-modal .form-check-input:checked { background-color: var(--ink); border-color: var(--ink); }
        .vj-modal .form-check-input:focus { border-color: var(--ink); box-shadow: 0 0 0 4px rgba(17,24,39,.1); }
        .vj-modal .form-check-label { font-weight: 600; }
        .vj-modal .btn-outline-primary, .vj-modal .btn-outline-secondary, .vj-modal .btn-light { color: var(--ink); border: 1.5px solid #d4d7dd; border-radius: 10px; font-weight: 600; background: #fff; }
        .vj-modal .btn-outline-primary:hover, .vj-modal .btn-outline-secondary:hover, .vj-modal .btn-light:hover { color: #fff; background: var(--ink); border-color: var(--ink); }
        .vj-modal .btn-outline-danger { border-radius: 10px; border-width: 1.5px; }
        .vj-modal .btn-secondary { background: var(--ink); border-color: var(--ink); color: #fff; border-radius: 10px; }
        .vj-modal .btn-success, .vj-modal .btn-primary { color: #fff !important; border: 0 !important; border-radius: 10px; font-weight: 700; background: #8f0b0b; box-shadow: 0 8px 18px -10px rgba(17,24,39,.7); }
        .vj-modal .btn-success:hover, .vj-modal .btn-primary:hover { filter: brightness(1.3); }
        .vj-modal .vj-yn { min-height: 44px; font-weight: 700; }
        .vj-modal .vj-yn.btn-success { background: linear-gradient(135deg,#047857,#10b981); box-shadow: none; }
        .vj-modal .vj-yn.btn-secondary { background: linear-gradient(135deg,#111827,#374151); box-shadow: none; }
        .vj-modal .modal-footer .btn { min-height: 46px; padding: 0 24px; border-radius: 12px; }
        .vj-modal .modal-footer { background: #fff; border-top: 1px solid var(--line); padding: 12px 24px; }
        .vj-modal table thead th { background: #f1f2f5; color: #4b5563; font-size: .72rem; letter-spacing: .06em; text-transform: uppercase; border: 0; }
        .vj-modal tfoot td { background: #f1f2f5; font-weight: 800; border-top: 2px solid var(--ink); border-bottom: 0; padding-top: .55rem; padding-bottom: .55rem; }
        @media (max-width: 991px) {
          .vj-modal .modal-body { padding: 12px; }
        }
        .vj-modal .dropdown-menu { z-index: 1080; border-radius: 14px; border: 1px solid var(--line); box-shadow: 0 18px 40px -16px rgba(16,24,40,.35); }
        .vj-modal .vj-est { display: flex; flex-wrap: wrap; align-items: stretch; margin-bottom: 14px; border-radius: 18px; overflow: hidden; color: #fff; background: linear-gradient(135deg,#0b0b0d 0%,#16161a 55%,#25252c 100%); box-shadow: 0 18px 36px -22px rgba(0,0,0,.8); border-bottom: 3px solid var(--acc); }
        .vj-modal .vj-est-l { flex: 1 1 320px; padding: 16px 20px; }
        .vj-modal .vj-est-ttl { display: flex; align-items: center; gap: 8px; font-size: .78rem; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: rgba(255,255,255,.7); margin-bottom: 8px; }
        .vj-modal .vj-est-row { display: flex; align-items: baseline; gap: 8px; padding: 3px 0; font-size: .98rem; }
        .vj-modal .vj-est-row small { color: rgba(255,255,255,.55); margin-left: 6px; }
        .vj-modal .vj-est-row i { flex: 1; border-bottom: 1px dotted rgba(255,255,255,.28); transform: translateY(-4px); min-width: 12px; }
        .vj-modal .vj-est-row b { font-variant-numeric: tabular-nums; font-weight: 700; }
        ${PA_CSS}
        .vj-modal .vj-adj { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px 24px; background: #fff; border: 1.5px solid #e5e7eb; border-radius: 16px; padding: 12px 16px; margin-bottom: 16px; box-shadow: 0 1px 2px rgba(16,24,40,.04); }
        .vj-modal .vj-adj-main { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
        .vj-modal .vj-adj-ico { width: 38px; height: 38px; border-radius: 11px; display: inline-flex; align-items: center; justify-content: center; color: #fff; background: linear-gradient(145deg,#1f2937,#374151); flex-shrink: 0; }
        .vj-modal .vj-adj-t { font-weight: 700; color: var(--ink); line-height: 1.2; }
        .vj-modal .vj-adj-s { font-size: .78rem; color: var(--mut); line-height: 1.3; }
        .vj-modal .vj-adj .form-select { width: 130px; min-height: 42px; font-weight: 700; }
        .vj-modal .vj-adj-sw { border-left: 1px solid #eef0f3; padding-left: 24px; }
        .vj-modal .vj-adj-sw .form-check { margin: 0; }
        .vj-modal .vj-adj-sw .form-check-label { font-weight: 700; color: var(--ink); }
        .vj-modal .vj-adj-sw .form-check-input { width: 2.4em; height: 1.3em; }
        .vj-modal .vj-adj-sw.off { opacity: .6; }
        @media (max-width: 767px) { .vj-modal .vj-adj-sw { border-left: 0; padding-left: 0; border-top: 1px solid #eef0f3; padding-top: 10px; width: 100%; } }
        .vj-modal .vj-line-pct { margin-top: 4px; } .vj-modal .vj-line-pct .form-select { font-size: .72rem; padding: 1px 22px 1px 6px; min-height: 26px; width: auto; max-width: 130px; margin-left: auto; }
        .vj-modal .vj-est-pct { display: flex; align-items: center; gap: 10px; margin-top: 10px; }
        .vj-modal .vj-est-pct label { font-size: .78rem; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: rgba(255,255,255,.7); white-space: nowrap; }
        .vj-modal .vj-est-pct .form-select { max-width: 150px; min-height: 38px; border-radius: 10px; background-color: rgba(255,255,255,.1); border: 1px solid rgba(255,255,255,.25); color: #fff; font-weight: 700; }
        .vj-modal .vj-est-pct .form-select option { color: #111827; }
        .vj-modal .vj-est-note { margin-top: 6px; font-size: .76rem; color: rgba(255,255,255,.5); }
        .vj-modal .vj-est-r { flex: 0 1 280px; padding: 16px 22px; display: flex; flex-direction: column; justify-content: center; align-items: flex-end; text-align: right; background: rgba(255,255,255,.06); border-left: 1px solid rgba(255,255,255,.1); }
        .vj-modal .vj-est-r small { text-transform: uppercase; letter-spacing: .12em; font-size: .72rem; color: rgba(255,255,255,.65); font-weight: 700; }
        .vj-modal .vj-est-r .tt { font-size: 1.9rem; font-weight: 800; font-variant-numeric: tabular-nums; line-height: 1.15; }
        @media (max-width: 575px) { .vj-modal .vj-est-r { flex: 1 1 100%; align-items: flex-start; text-align: left; border-left: 0; border-top: 1px solid rgba(255,255,255,.1); } }
        .vj-modal .vj-qty { min-height: 36px; max-width: 84px; margin-left: auto; font-weight: 700; }
        .vj-modal .vj-head { background: linear-gradient(135deg,#0b0b0d 0%,#16161a 55%,#25252c 100%); color: #fff; border: 0; border-bottom: 3px solid #8f0b0b; padding: 14px 20px; }
        .vj-modal .vj-head .modal-title { color: #fff; }
        .vj-modal .vj-sub { color: rgba(255,255,255,.72); font-weight: 400; }
        @media (min-width: 992px) { .vj-modal .modal-content { height: min(90vh, 880px); } }
        .vj-modal .modal-body { padding: 0 20px 16px !important; }
        .vj-modal .vj-nav { position: sticky; top: 0; z-index: 6; background: #fff; padding: 14px 0 6px; }
        .vj-modal .xs-steps { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
        .vj-modal .xs-step { border: 1px solid #d1d5db; background: #fff; color: #374151; border-radius: 999px; padding: 6px 14px; font-size: .88rem; font-weight: 600; display: inline-flex; align-items: center; gap: 6px; min-height: 38px; cursor: pointer; white-space: nowrap; }
        .vj-modal .xs-step:hover { border-color: #8f0b0b; color: #8f0b0b; }
        .vj-modal .xs-step.on { background: #8f0b0b; border-color: #8f0b0b; color: #fff; }
        .vj-modal .xs-bdg { font-size: .72rem; border-radius: 999px; padding: 1px 7px; background: #eceff3; color: #374151; font-weight: 700; min-width: 20px; text-align: center; }
        .vj-modal .xs-step.on .xs-bdg { background: rgba(255,255,255,.25); color: #fff; }
        .vj-modal .xs-bdg.ok { background: #dcfce7; color: #166534; }
        .vj-modal .xs-bdg.w { background: #fef3c7; color: #92400e; }
        .vj-modal .vj-sum { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 18px; background: #f9fafb; border: 1px solid #eceff3; border-radius: 12px; padding: 9px 16px; font-size: .88rem; }
        .vj-modal .vj-sum b { font-variant-numeric: tabular-nums; }
        .vj-modal .vj-sum .tot { margin-left: auto; font-size: 1rem; }
        .vj-modal .vj-pane { padding-top: 12px; }
        .vj-modal .vj-card { background: #fff; border: 1px solid #eceff3; border-left: 4px solid #8f0b0b; border-radius: 14px; padding: 16px 18px; margin-bottom: 16px; box-shadow: 0 2px 10px rgba(17,24,39,.05); }
        .vj-modal .vj-card-h { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 10px; }
        .vj-modal .vj-ico { width: 32px; height: 32px; border-radius: 10px; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; color: #8f0b0b; background: #fdf2f2; }
        .vj-modal .vj-card-t { font-weight: 700; font-size: 1.02rem; color: #1f2937; display: flex; align-items: center; gap: 8px; }
        .vj-modal .vj-card-s { font-size: .82rem; color: var(--mut); margin-top: 1px; }
        .vj-modal .vj-card-b.flush { margin: 0 -8px; }
        .vj-modal .vj-card-b.flush .table-responsive { overflow-x: auto; }
        .vj-modal .form-control:focus, .vj-modal .form-select:focus { border-color: #8f0b0b; box-shadow: 0 0 0 4px rgba(143,11,11,.10); }
        @media (max-width: 991.98px) {
          .vj-modal .modal-body { padding: 0 12px 12px !important; }
          .vj-modal .xs-steps { gap: 6px; }
          .vj-modal .xs-step { padding: 5px 11px; font-size: .84rem; min-height: 36px; }
          .vj-modal .vj-card { padding: 12px 12px; margin-bottom: 12px; }
          .vj-modal .vj-sum .tot { margin-left: 0; width: 100%; }
        }
        @media (max-width: 575.98px) {
          .vj-modal .vj-nav { position: static; padding-top: 10px; }
          .vj-modal .xs-steps { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
          .vj-modal .xs-step { position: relative; flex-direction: column; justify-content: center; gap: 2px; padding: 7px 2px 6px; border-radius: 12px; font-size: .7rem; line-height: 1.1; min-height: 54px; white-space: normal; text-align: center; }
          .vj-modal .xs-step .xs-bdg { position: absolute; top: -6px; right: -3px; font-size: .62rem; padding: 0 5px; min-width: 18px; border: 1.5px solid #fff; }
        }
        .vj-modal .vj-addt { margin-top: 14px; background: #eef2f7; border: 1.5px solid #cbd5e1; border-radius: 14px; padding: 14px; }
        .vj-modal .vj-addt-h { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
        .vj-modal .vj-addt-ic { width: 34px; height: 34px; border-radius: 10px; background: #8f0b0b; color: #fff; display: grid; place-items: center; flex: none; }
        .vj-modal .vj-addt-h b { display: block; color: #1f2937; line-height: 1.2; } .vj-modal .vj-addt-h small { display: block; color: #4b5563; font-size: .82rem; line-height: 1.3; }
        .vj-modal .vj-sg { display: flex; align-items: stretch; background: #fff; border: 2px solid #94a3b8; border-radius: 12px; overflow: hidden; transition: border-color .15s, box-shadow .15s; }
        .vj-modal .vj-sg:focus-within { border-color: #8f0b0b; box-shadow: 0 0 0 4px rgba(143,11,11,.15); }
        .vj-modal .vj-sg .form-control { border: 0; border-radius: 0; box-shadow: none !important; background: #fff; min-height: 50px; flex: 1 1 auto; min-width: 0; font-size: 1rem; padding-left: 4px; }
        .vj-modal .vj-sg-ic { display: flex; align-items: center; padding: 0 8px 0 14px; color: #8f0b0b; cursor: text; }
        .vj-modal .vj-sg-x { border: 0; background: #fff; color: #6b7280; padding: 0 12px; display: flex; align-items: center; }
        .vj-modal .vj-sg-x:hover { color: #8f0b0b; background: #fdf2f2; }
        .vj-modal .vj-sr { margin-top: 8px; background: #fff; border: 1px solid #dbe1e8; border-radius: 12px; max-height: 340px; overflow-y: auto; }
        .vj-modal .vj-sr-n { position: sticky; top: 0; background: #f9fafb; border-bottom: 1px solid #eceff3; padding: 6px 14px; font-size: .76rem; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: #6b7280; }
        .vj-modal .vj-sr-e { padding: 18px 14px; color: #6b7280; text-align: center; }
        .vj-modal .vj-sr-i { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 56px; padding: 8px 14px; border: 0; border-bottom: 1px solid #f1f3f6; background: #fff; text-align: left; }
        .vj-modal .vj-sr-i:hover, .vj-modal .vj-sr-i:focus-visible { background: #fdf2f2; outline: 0; }
        .vj-modal .vj-sr-ic { width: 32px; height: 32px; border-radius: 9px; background: #f1f5f9; color: #475569; display: grid; place-items: center; flex: none; }
        .vj-modal .vj-sr-t { flex: 1 1 auto; min-width: 0; } .vj-modal .vj-sr-t b { display: block; color: #1f2937; line-height: 1.25; overflow-wrap: anywhere; } .vj-modal .vj-sr-t small { display: block; color: #6b7280; line-height: 1.25; }
        .vj-modal .vj-sr-d { flex: none; font-size: .74rem; font-weight: 700; color: #475569; background: #eef2f7; border-radius: 999px; padding: 3px 10px; }
        .vj-modal .vj-sr-d.cur { background: #dcfce7; color: #166534; }
        @media (max-width: 575.98px) { .vj-modal .vj-sr-i { flex-wrap: wrap; } .vj-modal .vj-sr-d { margin-left: 44px; } }
        .vj-modal .vj-opt { font-size: .66rem; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: #6b7280; background: #eceff3; border-radius: 999px; padding: 2px 9px; }
        .vj-modal .vj-flash { animation: vjflash 2.5s ease; }
        @keyframes vjflash { 0%,60% { box-shadow: 0 0 0 4px rgba(200,16,46,.4); } 100% { box-shadow: 0 0 0 0 rgba(200,16,46,0); } }
      `}</style>
      <Modal.Header closeButton={!saving} closeVariant="white" className="vj-head">
        <Modal.Title className="fs-6 d-flex align-items-center gap-2">
          <Icon icon="mdi:car-wrench" width="22" height="22" />
          <span>
            <b>Vehicle Job Inspection</b>
            {job && <span className="vj-sub">{` · ${job.jobNo} · ${job.regNo} · ${job.customerName}`}</span>}
          </span>
        </Modal.Title>
        {job && (
          <Button size="sm" variant="light" className="ms-auto me-3 d-inline-flex align-items-center gap-2 fw-bold text-uppercase" style={{ borderRadius: 10, letterSpacing: ".04em" }} onClick={() => setShowSheet(true)}>
            <Icon icon="mdi:clipboard-list-outline" width="18" height="18" /> Create inspection sheet
          </Button>
        )}
      </Modal.Header>
      <Modal.Body style={{ backgroundColor: "#fff" }}>
        <span ref={bodyRef} />
        {isLoading && <div className="text-center py-5"><Spinner /></div>}
        {isError && (
          <Alert variant="danger" className="d-flex justify-content-between align-items-center">
            <span>{loadError?.data?.message || "Could not load the inspection."}</span>
            <Button size="sm" variant="outline-danger" onClick={refetch}>Try again</Button>
          </Alert>
        )}
        {data && (
          <>
            <div className="vj-nav">
              <div className="xs-steps" role="tablist">
                {tabs.map((t) => (
                  <button key={t.key} type="button" role="tab" aria-selected={curTab === t.key} className={`xs-step ${curTab === t.key ? "on" : ""}`} onClick={() => setTab(t.key)}>
                    <Icon icon={t.icon} width="16" height="16" /> {t.label}
                    {t.badge != null && <span className={`xs-bdg ${t.tone || ""}`}>{t.badge}</span>}
                  </button>
                ))}
              </div>
              <div className="vj-sum">
                <span>{job?.jobNo}</span>
                <span>Labour <b>{money(repairGross)}</b></span>
                <span>Spare parts <b>{money(spareGross)}</b></span>
                {signed && <Badge bg="success">Signed by {data.inspection.signedByName} · {new Date(data.inspection.signedAt).toLocaleString()}</Badge>}
                <span className="tot">Estimate <b>{money(repairGross + spareGross)}</b></span>
              </div>
            </div>
            {readOnly && <Alert variant="secondary" className="py-2">{signed ? "The head mechanic has signed this inspection. It is read-only (only an authorised user can change it)." : "You can only view this inspection now."}</Alert>}

            <div className="vj-pane" style={{ display: curTab === "concerns" ? "block" : "none" }}>
            {/* Main / Sub concern */}
            <Card title="Customer concerns" icon="mdi:message-alert-outline" summary={`${data.concerns.main.length + (data.concerns.complaint ? 1 : 0)} main · ${data.concerns.sub.length + (data.concerns.remarks ? 1 : 0)} sub`}>
              <Concern title="Main Concern" list={data.concerns.main} extra={data.concerns.complaint} />
              <Concern title="Sub Concern" list={data.concerns.sub} note={data.concerns.remarks} />
            </Card>
            </div>


            <div className="vj-pane" style={{ display: curTab === "testrun" ? "block" : "none" }}>
            {/* Test run + faults */}
            <Card anchor="testrun" title="Test Run" icon="mdi:speedometer" done={!!testRun} summary={testRun ? (testRun === "NECESSARY" ? "Necessary" : "Not necessary") : "Optional · not answered"}>
              <Choice value={testRun} onChange={setTestRun} disabled={readOnly} options={[
                { value: "NECESSARY", label: "Necessary", icon: "mdi:car-cog", tone: "green" },
                { value: "NOT_NECESSARY", label: "Not Necessary", icon: "mdi:car-off", tone: "dark" },
              ]} />
            </Card>
            </div>

            <div className="vj-pane" style={{ display: curTab === "testrun" ? "block" : "none" }}>
            {showFaults && (
            <Card anchor="faults" title="Faults" icon="mdi:alert-octagon-outline" done={faultsFound !== null} summary={faultsFound === true ? `${faults.filter((x) => x.trim()).length} fault(s) recorded` : faultsFound === false ? "No faults found" : "Not answered yet"}>
              <div className="mb-2">
                <Choice value={faultsFound} onChange={setFaultsFound} disabled={readOnly} options={[
                  { value: true, label: "Record Faults", icon: "mdi:clipboard-alert-outline", tone: "amber" },
                  { value: false, label: "No Faults Found", icon: "mdi:check-decagram-outline", tone: "green" },
                ]} />
              </div>
              {faultsFound === true && <LineList lines={faults} onChange={setFaults} disabled={readOnly} placeholder="Fault" />}
            </Card>
            )}
            </div>


            <div className="vj-pane" style={{ display: curTab === "diagnosis" ? "block" : "none" }}>
            {/* Diagnosis */}
            <Card optional title="Diagnosis" icon="mdi:stethoscope" hint="Scanner report, identified faults and root cause" summary={`${identified.filter((x) => x.trim()).length} identified fault(s) · ${roots.filter((x) => x.trim()).length} root cause(s) · ${data.scannerFiles.length} scanner file(s)`}>
              <style>{DG_CSS}</style>
              <div className={`dg-scan ${dragOver ? "drag" : ""}`}
                onDragOver={(e) => { if (readOnly) return; e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => { if (readOnly) return; e.preventDefault(); setDragOver(false); onFiles({ target: { files: e.dataTransfer.files, value: "" } }); }}>
                <div className="dg-scan-h">
                  <span className="dg-scan-ic"><Icon icon="mdi:car-wireless" width="22" height="22" /></span>
                  <div>
                    <div className="dg-scan-t">Scanner report</div>
                    <div className="dg-scan-s">{data.scannerFiles.length === 0 ? "No report attached yet" : `${data.scannerFiles.length} file${data.scannerFiles.length === 1 ? "" : "s"} attached`} · shared with the other departments{!readOnly && " · drop files here"}</div>
                  </div>
                  {!readOnly && (
                    <>
                      <button type="button" className="dg-btn" disabled={uploading} onClick={() => fileRef.current?.click()}>
                        {uploading ? <Spinner size="sm" /> : <Icon icon="mdi:paperclip" width="18" height="18" />} {uploading ? "Uploading..." : "Attach report"}
                      </button>
                      <input ref={fileRef} type="file" hidden multiple accept="application/pdf,image/*,.txt,.csv" onChange={onFiles} />
                    </>
                  )}
                </div>
                {data.scannerFiles.length > 0 && (
                  <div className="dg-files">
                    {data.scannerFiles.map((f) => (
                      <div key={f.id} className="dg-file">
                        <span className="ic"><Icon icon={fileIcon(f.fileName)} width="20" height="20" /></span>
                        <a href={f.fileUrl} target="_blank" rel="noopener noreferrer" title={f.fileName}>{f.fileName}</a>
                        <a href={f.fileUrl} target="_blank" rel="noopener noreferrer" aria-label="Open" style={{ flex: "none" }}><Icon icon="mdi:open-in-new" width="18" height="18" /></a>
                        {!readOnly && <button type="button" aria-label="Remove file" onClick={() => dropFile(f)}><Icon icon="mdi:delete-outline" width="18" height="18" /></button>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="dg-grid">
                <DiagList lines={identified} onChange={setIdentified} disabled={readOnly} placeholder="e.g. Misfire on cylinder 3" icon="mdi:alert-circle-outline" title="Identified faults" sub="What the scan / check found" />
                <DiagList lines={roots} onChange={setRoots} disabled={readOnly} placeholder="e.g. Worn ignition coil" icon="mdi:source-branch" title="Root cause" sub="Why the vehicle has these issues" />
              </div>
            </Card>
            </div>


            <div className="vj-pane" style={{ display: curTab === "history" ? "block" : "none" }}>
            {/* History / ERP */}
            <Card optional title="Vehicle History / ERP Check" icon="mdi:history" done={previousRepair !== null || newRepair !== null || warranty !== null} summary={previousRepair === true ? (hist.loaded ? `${hist.total} earlier job(s) for this vehicle` : "Loading earlier jobs...") : previousRepair === false ? "Not related to a previous repair" : "Not answered yet"}>
              <style>{HX_CSS}</style>
              {previousRepair === true && (
                <div className="mb-3">
                  <div className="fw-semibold small text-muted mb-2" style={{ letterSpacing: ".04em", textTransform: "uppercase" }}>Earlier jobs of {job.regNo}{hist.loaded && hist.total > 0 ? ` · ${hist.items.length} of ${hist.total}` : ""}</div>
                  {hist.items.length > 0 && (
                    <div className="hx-tl">
                      {hist.items.map((h) => (
                        <button type="button" key={h.jobNo} className="hx-job hx-click" onClick={() => setInvoiceJobId(h.id)} title={`View the invoice of ${h.jobNo}`} aria-label={`View the invoice of ${h.jobNo}`}>
                          <span className="ic"><Icon icon="mdi:receipt-text-outline" width="20" height="20" /></span>
                          <span className="hx-main">
                            <span className="hx-top"><b>{h.jobNo}</b>{h.status && <span className="hx-st">{String(h.status).replace(/_/g, " ")}</span>}</span>
                            <small>{new Date(h.createdAt).toLocaleDateString()}</small>
                          </span>
                          <span className="hx-go"><span className="hx-go-t">Invoice</span><Icon icon="mdi:chevron-right" width="20" height="20" /></span>
                        </button>
                      ))}
                    </div>
                  )}
                  {hist.loaded && !hist.loading && !hist.failed && hist.items.length === 0 && <div className="hx-empty"><Icon icon="mdi:history" width="20" height="20" /> No earlier jobs for this vehicle.</div>}
                  {hist.failed && <div className="hx-empty"><Icon icon="mdi:alert-circle-outline" width="20" height="20" /> Could not load the earlier jobs.</div>}
                  {(hist.loading || hist.hasMore || hist.failed) && (
                    <button type="button" className="dg-add mt-2" disabled={hist.loading} onClick={moreHistory}>
                      {hist.loading ? <Spinner size="sm" /> : <Icon icon="mdi:history" width="18" height="18" />} {hist.loading ? "Loading..." : hist.failed ? "Try again" : "Show previous jobs"}
                    </button>
                  )}
                </div>
              )}
              <div className="hx-qs">
                <HxQuestion icon="mdi:link-variant" title="Related to a previous repair?" sub="This problem comes from an earlier job" value={previousRepair} onChange={setPreviousRepair} disabled={readOnly} />
                <HxQuestion icon="mdi:wrench-outline" title="New repair?" sub="A fresh problem, not a repeat" value={newRepair} onChange={setNewRepair} disabled={readOnly} />
                <HxQuestion icon="mdi:shield-check-outline" title="Warranty available?" sub="Warranty claim lines are not charged" value={warranty} onChange={setWarranty} disabled={readOnly} />
              </div>
              <div className="hx-note">
                <label><Icon icon="mdi:text-box-outline" width="16" height="16" /> Remarks <span className="text-muted fw-normal">(optional)</span></label>
                <textarea rows={2} maxLength={2000} placeholder="Anything the ERP check showed about this vehicle's history" value={historyRemarks} disabled={readOnly} onChange={(e) => setHistoryRemarks(e.target.value)} />
              </div>
            </Card>
            </div>

            <div className="vj-pane" style={{ display: curTab === "spare" ? "block" : "none" }}>
            {/* Spare parts (Spare Part Review & Order is part of this window) */}
            <div data-vj="spare" style={{ display: curTab === "spare" ? "block" : "none" }}>
            <SparePartsSections jobId={jobId} readOnly={readOnly} markupPercent={sparePct} showAdjDetails={showAdjSpare} warrantyOn={wOn}
              adjustment={(
                <PriceAdjust title="Price adjustment · Spare parts" sub={`Added to every spare part and quotation${data?.sparePercentSame ? " · now the same as the labour adjustment" : ""}`}
                  value={data?.sparePercentSame ? "same" : String(sparePct)}
                  options={[{ value: "same", label: `Same as repair (${pct === 0 ? "None" : `+${pct}%`})` }, ...sparePctOptions.map((p) => ({ value: String(p), label: p === 0 ? "None" : `+${p}%` }))]}
                  onChange={(v) => changeSpareMarkup(v)} disabled={readOnly || savingSpareMarkup} busy={savingSpareMarkup} base={spareBase} final={spareGross} pctNow={sparePct}
                  showAdj={showAdjSpare} onShowAdj={setShowAdjSpare} switchId="pa-show-spare" empty={!spData || ((spData.items || []).length + (spData.quotes || []).length) === 0} />
              )} />
            </div>
            </div>

            <div className="vj-pane" style={{ display: curTab === "repair" ? "block" : "none" }}>
            {/* Labour types */}
            <Card optional title="Select type of labour" icon="mdi:wrench-cog-outline" done={tickedCount > 0} summary={`${shownGroups.length} type(s) · ${tickedCount} child type(s) ticked`} hint={shownGroups.length ? "The types from the complaint are selected for you. Tick the child types that apply: each one is added to the Labour list with its price." : undefined}>
              {shownGroups.length > 0 ? (
                shownGroups.map((g) => (
                  <div key={g.parent} className="border rounded-3 mb-2 overflow-hidden">
                    <div className="d-flex align-items-center gap-2 px-3 py-2 bg-body-tertiary">
                      <Icon icon="mdi:check-circle" width="20" height="20" className="text-success flex-shrink-0" />
                      <span className="fw-semibold">{g.parent}</span>
                      <Badge bg="light" text="dark" className="border fw-normal ms-auto">{g.extra ? (g.isCurrent === false ? `Added · ${g.department}` : "Added here") : "From complaint"}</Badge>
                      {g.extra && !readOnly && (
                        <Button size="sm" variant="outline-danger" className="py-0" onClick={() => dropExtraParent(g)} aria-label="Remove this labour type"><Icon icon="mdi:close" width="16" height="16" /></Button>
                      )}
                    </div>
                    {(() => {
                      const ticked = g.children.filter((c) => isOn(c));
                      const showAll = Boolean(openGroups[g.parent]) || (ticked.length === 0 && g.children.length > 0 && !readOnly);
                      return (
                        <div className="px-3 py-2">
                          {g.children.length === 0 && <div className="small text-muted">No child types are set for this type.</div>}
                          {g.children.length > 0 && !showAll && (
                            <div className="d-flex flex-wrap gap-2">
                              {ticked.map((c) => (
                                <span key={c.id} className="d-inline-flex align-items-center gap-2 rounded-pill border border-success-subtle bg-success-subtle text-success-emphasis ps-3 pe-2 py-1 small fw-semibold">
                                  <Icon icon="mdi:check-circle" width="16" height="16" />{c.name}{c.price != null && <span className="fw-normal">{money(c.price)}</span>}
                                  {!readOnly && <button type="button" className="btn btn-sm p-0 border-0 text-success-emphasis lh-1" title="Remove from the labour list" aria-label={`Remove ${c.name}`} onClick={() => toggleChild(c)}><Icon icon="mdi:close-circle" width="18" height="18" /></button>}
                                </span>
                              ))}
                            </div>
                          )}
                          {g.children.length > 0 && showAll && (
                            <>
                              {ticked.length === 0 && <div className="small text-muted mb-2">Tick the child types that apply. Each one is added to the Labour list.</div>}
                              {g.children.length > 8 && (
                                <FormControl size="sm" className="mb-2" placeholder={`Search in ${g.parent}…`} value={childQ[g.parent] || ""} onChange={(e) => setChildQ((m) => ({ ...m, [g.parent]: e.target.value }))} aria-label={`Search ${g.parent} child types`} />
                              )}
                              <Row className="g-1">
                                {g.children.filter((c) => !(childQ[g.parent] || "").trim() || c.name.toLowerCase().includes(childQ[g.parent].trim().toLowerCase())).map((c) => (
                                  <Col key={c.id} md={6}>
                                    <Form.Check
                                      type="checkbox"
                                      id={`rt-${c.id}`}
                                      checked={isOn(c)}
                                      disabled={readOnly}
                                      onChange={() => { if (!openGroups[g.parent]) setOpenGroups((m) => ({ ...m, [g.parent]: true })); toggleChild(c); }}   /* the list stays open while ticking; "Done" closes it */
                                      label={<span className="d-inline-flex align-items-center gap-2">{c.name}{c.price != null && <Badge bg="success-subtle" text="success-emphasis" className="fw-normal">{money(c.price)}</Badge>}</span>}
                                    />
                                  </Col>
                                ))}
                              </Row>
                            </>
                          )}
                          {g.children.length > 0 && !readOnly && ticked.length > 0 && (
                            <button type="button" className="btn btn-sm btn-link p-0 mt-2 text-decoration-none fw-semibold" onClick={() => toggleGroup(g.parent)}>
                              <Icon icon={showAll ? "mdi:chevron-up" : "mdi:plus-circle-outline"} width="16" height="16" className="me-1" />
                              {showAll ? "Done" : `Add or change (${g.children.length - ticked.length} more)`}
                            </button>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                ))
              ) : (
                <Row className="g-1">
                  {data.repairTypes.map((t) => (
                    <Col key={t} md={6}><Form.Check type="checkbox" id={`rt-${t}`} label={t} checked={repairTypes.includes(t)} disabled={readOnly} onChange={() => toggleType(t)} /></Col>
                  ))}
                </Row>
              )}

              {!readOnly && addableParents.length > 0 && (() => {
                const qq = rtQ.trim().toLowerCase();
                const hit = (t) => String(t || "").toLowerCase().includes(qq);
                const rows = [];
                [...addableParents].sort((x, y) => Number(Boolean(y.isCurrent)) - Number(Boolean(x.isCurrent)) || String(x.department).localeCompare(String(y.department)) || String(x.parent).localeCompare(String(y.parent))).forEach((g) => {
                  if (!qq || hit(g.parent) || hit(g.department)) rows.push({ key: `p${g.department}|${g.parent}`, g, child: null });
                  if (qq) g.children.filter((c) => hit(c.name)).forEach((c) => rows.push({ key: `c${g.department}|${g.parent}|${c.id}`, g, child: c }));
                });
                const pick = async (r) => {
                  setExtraParents((cur) => (cur.some((x) => x.parent === r.g.parent && x.department === r.g.department) ? cur : [...cur, { parent: r.g.parent, department: r.g.department }]));
                  setRtQ(""); setRtOpen(false);
                  if (r.child) await toggleChild(r.child);   // found by a child type: it is ticked as well
                };
                return (
                  <div className="vj-addt">
                    <div className="vj-addt-h"><span className="vj-addt-ic"><Icon icon="mdi:plus" width="20" height="20" /></span><div><b>Add another labour type</b><small>Search the labour types of any department. Click one to add it. A child type you find is ticked for you.</small></div></div>
                    <div className="vj-sg">
                      <span className="vj-sg-ic" onMouseDown={(e) => { e.preventDefault(); document.getElementById("vj-rt-search")?.focus(); }}><Icon icon="mdi:magnify" width="22" height="22" /></span>
                      <FormControl
                        id="vj-rt-search" value={rtQ} placeholder="Type a labour type or child type, e.g. brake, oil, wash…"
                        onChange={(e) => { setRtQ(e.target.value); setRtOpen(true); }} onFocus={() => setRtOpen(true)}
                        aria-label="Search labour types of all departments" autoComplete="off"
                      />
                      {rtQ && <button type="button" className="vj-sg-x" aria-label="Clear search" onMouseDown={(e) => e.preventDefault()} onClick={() => { setRtQ(""); document.getElementById("vj-rt-search")?.focus(); }}><Icon icon="mdi:close" width="18" height="18" /></button>}
                      <button type="button" className="vj-sg-x" aria-label={rtOpen ? "Hide the list" : "Show the list"} onMouseDown={(e) => e.preventDefault()} onClick={() => setRtOpen((v) => !v)}><Icon icon={rtOpen ? "mdi:chevron-up" : "mdi:chevron-down"} width="22" height="22" /></button>
                    </div>
                    {rtOpen && (
                      <div className="vj-sr" role="listbox">
                        <div className="vj-sr-n">{rows.length === 0 ? "No match" : rows.length > 40 ? `Showing 40 of ${rows.length}. Type more to narrow down.` : `${rows.length} found`}</div>
                        {rows.length === 0 && <div className="vj-sr-e">No labour type matches “{rtQ}”.</div>}
                        {rows.slice(0, 40).map((r) => (
                          <button key={r.key} type="button" role="option" className="vj-sr-i" onClick={() => pick(r)}>
                            <span className="vj-sr-ic"><Icon icon={r.child ? "mdi:subdirectory-arrow-right" : "mdi:wrench-cog-outline"} width="18" height="18" /></span>
                            <span className="vj-sr-t">
                              {r.child ? <><b>{r.child.name}</b><small>{r.g.parent}{r.child.price != null ? ` · ${money(r.child.price)}` : ""}</small></> : <><b>{r.g.parent}</b><small>Labour type</small></>}
                            </span>
                            <span className={`vj-sr-d ${r.g.isCurrent ? "cur" : ""}`}>{r.g.department}{r.g.isCurrent ? " · this dept" : ""}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </Card>

            {/* Repair list */}
            <Card anchor="repair" title="Labour list" icon="mdi:clipboard-list-outline" done={active.length > 0} summary={`${active.length} item(s) · Total ${money(repairGross)}${pct > 0 ? ` (incl. +${pct}%)` : ""}`} hint="Shown in Client Approval (Stage 9). Items can be added, removed or alternated."
              right={<span className="badge text-bg-dark fs-6 fw-semibold">Total {money(repairGross)}</span>}>
              <Table size="sm" responsive className="align-middle mb-2">
                <thead><tr><th>#</th><th>Labour item</th><th>Type</th><th className="text-end" style={{ width: 80 }}>Qty</th><th className="text-end">Unit price</th><th className="text-end">Amount</th><th /></tr></thead>
                <tbody>
                  {active.length === 0 && <tr><td colSpan={7} className="text-muted small">No labour items yet.</td></tr>}
                  {active.map((r, n) => (
                    editId === r.id ? (
                      <tr key={r.id}>
                        <td>{n + 1}</td>
                        <td><FormControl size="sm" autoComplete="off" maxLength={300} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></td>
                        <td><FormSelect size="sm" value={edit.repairType} onChange={(e) => setEdit({ ...edit, repairType: e.target.value })}><option value="">-</option>{typeOptions.map((t) => <option key={t} value={t}>{t}</option>)}</FormSelect></td>
                        <td style={{ width: 80 }}><FormControl size="sm" type="number" min="1" step="1" className="text-end" value={edit.qty} onChange={(e) => setEdit({ ...edit, qty: e.target.value })} /></td>
                        <td style={{ width: 130 }}><FormControl size="sm" type="number" min="0" step="0.01" className="text-end" value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: e.target.value })} /></td>
                        <td className="text-end fw-semibold">{money(Number(edit.qty || 1) * adjUnit(edit.amount, active.find((x) => x.id === editId)?.markupPercent))}</td>
                        <td className="text-nowrap"><Button size="sm" variant="success" onClick={alternate}>Replace</Button> <Button size="sm" variant="outline-secondary" onClick={() => setEditId(null)}>Cancel</Button></td>
                      </tr>
                    ) : (
                      <tr key={r.id}>
                        <td>{n + 1}</td><td>{r.description}{r.isManual && <Badge bg="warning" text="dark" className="ms-2 fw-semibold" title="Typed in by hand (not from the labour type list)">Manual entry</Badge>}{wOn && <div><ClaimPill on={Boolean(r.warrantyClaim)} disabled={readOnly} onChange={(v) => toggleClaim(r, v)} /></div>}</td><td className="small text-muted">{r.repairType || "-"}</td><td className="text-end">
                          {readOnly ? (r.qty || 1) : (
                            <FormControl size="sm" type="number" min="1" step="1" className="text-end vj-qty" aria-label="Quantity" value={qtyLive[r.id] ?? (r.qty || 1)}
                              onChange={(e) => setQtyLive((m) => ({ ...m, [r.id]: e.target.value }))} onBlur={() => commitQty(r)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
                          )}
                        </td>
                        <td className="text-end">{claimed(r) ? <span className="text-muted text-decoration-line-through">{money(adjUnit(r.unitPrice ?? r.amount, r.markupPercent))}</span> : money(adjUnit(r.unitPrice ?? r.amount, r.markupPercent))}{!claimed(r) && (!readOnly || r.markupPercent != null) && (
                          <div className="vj-line-pct"><FormSelect size="sm" aria-label="Price adjustment of this item" disabled={readOnly} value={r.markupPercent != null ? String(Number(r.markupPercent)) : "same"} onChange={(e) => changeLinePct(r, e.target.value)}>
                            <option value="same">Job % ({pct === 0 ? "None" : `+${pct}%`})</option>{[...new Set([...(data?.markupOptions || [0, 2, 5, 8, 10, 12]), ...(r.markupPercent != null ? [Number(r.markupPercent)] : [])])].sort((a, b) => a - b).map((p) => <option key={p} value={String(p)}>{p === 0 ? "None" : `+${p}%`}</option>)}
                          </FormSelect></div>)}{linePct(r) > 0 && showAdj && !claimed(r) && (<>
                          <div className="small text-muted fw-normal text-nowrap">Actual: {money(r.unitPrice ?? r.amount)}</div>
                          <div className="small text-success fw-normal text-nowrap">+{money(adjUnit(r.unitPrice ?? r.amount, r.markupPercent) - Number(r.unitPrice ?? r.amount))} ({linePct(r)}%)</div>
                        </>)}</td>
                        <td className="text-end fw-semibold">
                          {(() => { const q = Number(qtyLive[r.id] > 0 ? qtyLive[r.id] : (r.qty || 1)); const b = Number(r.unitPrice ?? r.amount); if (claimed(r)) return <Badge bg="success">Warranty claim</Badge>; return (<>{money(q * adjUnit(b, r.markupPercent))}{linePct(r) > 0 && showAdj && <div className="small text-success fw-normal text-nowrap">+{money(q * (adjUnit(b, r.markupPercent) - b))} increase</div>}</>); })()}
                        </td>
                        <td className="text-nowrap text-end">
                          {!readOnly && (<>
                            <Button size="sm" variant="outline-danger" title="Remove" onClick={() => remove(r)}><Icon icon="mdi:delete-outline" width="16" height="16" /></Button>
                          </>)}
                        </td>
                      </tr>
                    )
                  ))}
                </tbody>
                {active.length > 0 && (
                  <tfoot>
                    <tr>
                      <td colSpan={5} className="text-end">Total</td>
                      <td className="text-end">{money(repairGross)}</td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </Table>
              {!readOnly && (
                <div className="border rounded-3 p-2 bg-body-tertiary">
                  <div className="small fw-semibold mb-2"><Icon icon="mdi:plus-circle-outline" width="16" height="16" className="me-1" />Add a new labour item</div>
                  <Row className="g-2 align-items-end">
                    <Col xs={12} md={4}>
                      <Form.Label htmlFor="ri-desc" className="small fw-semibold mb-1">Labour item <span className="text-danger">*</span></Form.Label>
                      <FormControl id="ri-desc" size="sm" autoComplete="off" maxLength={300} placeholder="e.g. Front brake pad replacement" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                    </Col>
                    <Col xs={12} md={3}>
                      <Form.Label htmlFor="ri-type" className="small fw-semibold mb-1">Labour type <span className="text-muted fw-normal">(optional)</span></Form.Label>
                      <FormSelect id="ri-type" size="sm" value={form.repairType} onChange={(e) => setForm({ ...form, repairType: e.target.value })}><option value="">No type</option>{typeOptions.map((t) => <option key={t} value={t}>{t}</option>)}</FormSelect>
                    </Col>
                    <Col xs={4} md={1}>
                      <Form.Label htmlFor="ri-qty" className="small fw-semibold mb-1">Qty</Form.Label>
                      <FormControl id="ri-qty" size="sm" type="number" min="1" step="1" placeholder="1" title="Quantity" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} />
                    </Col>
                    <Col xs={8} md={2}>
                      <Form.Label htmlFor="ri-price" className="small fw-semibold mb-1">Unit price (LKR)</Form.Label>
                      <FormControl id="ri-price" size="sm" type="number" min="0" step="0.01" placeholder="0.00" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
                    </Col>
                    <Col xs={12} md={2} className="d-grid"><Button size="sm" variant="primary" disabled={addingItem} onClick={add}><Icon icon="mdi:plus" width="16" height="16" /> Add item</Button></Col>
                  </Row>
                </div>
              )}
              <PriceAdjust title="Price adjustment · Labour" sub="Added to the unit price of every labour item above (you can also set a different % on each item). Spare parts have their own adjustment."
                value={String(pct)} options={pctOptions.map((p) => ({ value: String(p), label: p === 0 ? "None" : `+${p}%` }))} onChange={(v) => changeMarkup(Number(v))}
                disabled={readOnly || savingMarkup} busy={savingMarkup} base={repairBase} final={repairGross} pctNow={pct} showAdj={showAdj} onShowAdj={setShowAdj} switchId="pa-show-repair" empty={active.length === 0} />
              {old.length > 0 && (
                <div className="mt-2">
                  <Button size="sm" variant="link" className="p-0" onClick={() => setShowOld(!showOld)}>{showOld ? "Hide" : "Show"} removed / replaced items ({old.length})</Button>
                  <Collapse in={showOld}>
                    <div className="small text-muted">
                      {old.map((r) => <div key={r.id}><s>{r.description}{(r.qty || 1) > 1 ? ` × ${r.qty}` : ""} · {money(r.amount)}</s> <Badge bg="light" text="dark" className="border">{r.status === "REMOVED" ? "Removed" : "Replaced"}</Badge></div>)}
                    </div>
                  </Collapse>
                </div>
              )}
            </Card>
            </div>

            <div className="vj-pane" style={{ display: curTab === "sign" ? "block" : "none" }}>
            <Card anchor="sign" title="Signature of Head mechanic" icon="mdi:draw" right={<Button size="sm" variant="outline-dark" onClick={() => setShowEstimate(true)}><Icon icon="mdi:file-document-outline" width="16" height="16" /> View estimate</Button>} done={signed} summary={signed ? `Signed by ${data.inspection.signedByName}` : "Not signed yet"} hint={signed ? "Signed" : "Select the head mechanic, draw the signature and press Sign & complete."}>
              <div className="mb-2"><EmployeePicker value={signer} onChange={setSigner} employees={people} disabled={readOnly || signed} /></div>
              {signed
                ? (data.inspection.signatureImage ? <img src={data.inspection.signatureImage} alt="Head mechanic signature" style={{ maxWidth: "100%", height: 100, border: "1px solid #e2e8f0", borderRadius: 8, background: "#fff" }} /> : null)
                : <SignaturePad onChange={setSignature} disabled={readOnly} />}
            </Card>
            {error && <Alert variant="danger" className="py-2 mb-0">{error}</Alert>}
            </div>
          </>
        )}
      </Modal.Body>
      <Modal.Footer>
        {data && !readOnly && !signed && autoState && (
          <span className="small me-auto text-muted">
            {autoState === "saving" ? "Saving…" : autoState === "pending" ? "Unsaved changes…" : autoState === "failed" ? <span className="text-danger">Auto-save failed - use Save draft</span> : <span className="text-success"><Icon icon="mdi:check" width="16" height="16" /> All changes saved</span>}
          </span>
        )}
        <Button variant="light" onClick={tryClose} disabled={saving} style={{ border: "1.5px solid #c4c4ca", color: "#111", fontWeight: 600 }}>Close</Button>
        {data && !readOnly && (
          <>
            <Button variant="outline-primary" disabled={saving} onClick={() => submit(false)}>{saving ? <Spinner size="sm" /> : null} {signed ? "Update" : "Save draft"}</Button>
            {!signed && <Button variant="success" disabled={saving} onClick={() => submit(true)}><Icon icon="mdi:draw" width="18" height="18" /> Sign &amp; complete</Button>}
          </>
        )}
      </Modal.Footer>
    </Modal>
      {showSheet && <InspectionSheetModal jobId={jobId} onHide={() => setShowSheet(false)} />}
      {showEstimate && <CustomerApprovalModal key={`est${jobId}`} jobId={jobId} estimateOnly onHide={() => setShowEstimate(false)} />}
      {invoiceJobId && <InvoiceModal key={`inv${invoiceJobId}`} jobId={invoiceJobId} onHide={() => setInvoiceJobId(null)} />}
    </>
  );
}