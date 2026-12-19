"use client";

import { useEffect, useRef, useState } from "react";
import { Alert, Button, Form, Modal, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import { useGetEmployeesQuery } from "@/store/features/apiSlice";
import { LH_CSS, onLetterhead } from "./letterheadAssets";
import { savePdf } from "./estimatePdf";   // PDF download (same tool as the estimate)   // the company letterhead (same as the Invoice / Estimate)
import { useGetInspectionSheetQuery, useSaveInspectionSheetMutation, useSendInspectionSheetMutation } from "./inspectionSheetApi";

// Inspection sheet of a job (opened from Vehicle Job Inspection > "Create inspection sheet"):
// Section A fluid inspection + fluid details, Section B other key inspections, notes, confirmation. Save, Print / PDF.
// Props: jobId, onHide

const A_ITEMS = [
  "Radiator / Inverter / Reservoir Fluid Level & Hydrometer Measurement",
  "Engine Oil Level / Engine Oil Change & Oil Filter",
  "Differential / 4WD / Transmission (ATF / MTF) Oil Check",
  "Power Steering Fluid",
  "Oil Leakage Check",
];
const A_OPTS = [["OK", "O.K."], ["TOP_UP", "Top up"], ["CHANGED", "Changed"]];
const FLUID = [
  ["engineOil", "Engine Oil Grade"],
  ["coolant", "Coolant Type"],
  ["transmission", "Transmission Oil Specification"],
  ["differential", "Differential Oil Specification"],
  ["hydrometer", "Hydrometer Reading"],
  ["additional", "Additional Fluid Details"],
];
const B_ITEMS = [
  "Vehicle Pre-Inspection",
  "Head / Signal / Reverse / Brake / Parking Bulbs Inspection",
  "Windscreen Shampoo & Wiper Inspection",
  "Power Shutter / Power Mirror / Central Lock / Door Lock Inspection",
  "Air Filter / Cabin Air Filter Inspection",
  "12V Auxiliary Battery, Terminals & Cleaning",
  "Radiator Hose & Cap Inspection",
  "Fan & A/C Belts / A/C Cooling & Blower Function",
  "Brake – Front / Rear / Parking / ABS Inspection",
  "Tyre Rotation / Air Pressure / Tread Depth Inspection",
  "Suspension – Front / Rear Inspection",
  "Steering Rack / Drive Shaft Boot Inspection",
  "Undercarriage Damage / Corrosion / Undercoating Inspection",
  "Fuel Filter – Diesel / Petrol Inspection",
  "Heater Plugs / Spark Plugs Inspection",
  "Wheel Nuts & Oil Drain Nuts Inspection",
  "Hybrid Battery Blower Fan Inspection",
  "High Voltage (HV) Battery Inspection",
  "HV Transaxle Trouble Codes / Operation Inspection",
  "HV ECU – Hybrid Vehicle Electronic Control Unit Inspection",
];
const B_OPTS = [["OK", "OK"], ["ATTENTION", "Attention"], ["DEFECTIVE", "Defective"], ["NA", "N/A"]];

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// the sheet as a full HTML document (letterhead + only the selected items). Used for Print and for the PDF download.
function buildSheetHtml(job, d) {
  const B_PRINT = B_OPTS.filter(([k]) => k !== "NA");   // N/A items are not printed, so the column is not needed
  // a drawn box (SVG, so it prints / saves the same everywhere): the selected answer is a filled square with a white tick in its own colour, the others an empty square
  const TICK = { OK: "#15803d", TOP_UP: "#d97706", CHANGED: "#2563eb", ATTENTION: "#d97706", DEFECTIVE: "#dc2626" };
  const box = (on, k) => `<svg width="16" height="16" viewBox="0 0 16 16" style="vertical-align:middle" xmlns="http://www.w3.org/2000/svg">${on ? `<rect x="0.5" y="0.5" width="15" height="15" rx="2" fill="${TICK[k] || "#111"}"/><path d="M3.6 8.4 6.6 11.4 12.4 4.6" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>` : '<rect x="0.75" y="0.75" width="14.5" height="14.5" rx="2" fill="#fff" stroke="#6b7280" stroke-width="1.3"/>'}</svg>`;
  // only the items that were selected are printed (items left empty or marked N/A are left out; the item numbers stay the same)
  const shown = (sec, items) => items.map((t, i) => ({ t, n: i + 1, x: d[sec][i + 1] || {} })).filter(({ x }) => x.r && x.r !== "NA");
  const rowsA = shown("a", A_ITEMS).map(({ t, n, x }) => {
    const i = n - 1;
    return `<tr><td class="c">${i + 1}</td><td>${esc(t)}</td>${A_OPTS.map(([k]) => `<td class="c">${box(x.r === k, k)}</td>`).join("")}<td>${esc(x.n)}</td></tr>`;
  }).join("");
  const rowsF = FLUID.filter(([k]) => d.fluid[k]).map(([k, l]) => `<tr><td></td><td>${esc(l)}</td><td colspan="4">${esc(d.fluid[k])}</td></tr>`).join("");
  const rowsB = shown("b", B_ITEMS).map(({ t, n, x }) => {
    const i = n - 1;
    return `<tr><td class="c">${i + 1}</td><td>${esc(t)}</td>${B_PRINT.map(([k]) => `<td class="c">${box(x.r === k, k)}</td>`).join("")}<td>${esc(x.n)}</td></tr>`;
  }).join("");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Inspection sheet ${esc(job.jobNo)}</title><style>
    body{font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#111;margin:0}
    h1{font-size:16px;margin:0 0 4px;color:var(--brand,#d10a10);letter-spacing:.06em} .meta{margin-bottom:10px;font-size:12px}
    h2{font-size:12px;background:var(--brand,#d10a10);color:#fff;padding:4px 8px;margin:14px 0 0;letter-spacing:.04em}
    table{border-collapse:collapse;width:100%} td,th{border:1px solid #9ca3af;padding:3px 5px;vertical-align:top} th{background:#eee;text-align:left}
    .c{text-align:center;width:54px} .sub{font-weight:bold;background:#f3f3f3}
    .sig{margin-top:22px;display:flex;gap:30px} .sig div{flex:1;border-top:1px solid #111;padding-top:3px}
    @media print{*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
  ${LH_CSS}
    html,body{margin:0;padding:0;background:#fff}
    .wrap{height:auto !important}.wrap .page{min-height:238mm !important}
    @media print{.wrap{height:auto !important}.wrap .page{min-height:238mm !important}}
  </style></head><body>${onLetterhead(`
    <h1>INSPECTION SHEET</h1>
    <div class="meta"><b>Job:</b> ${esc(job.jobNo)} &nbsp; <b>Vehicle:</b> ${esc(job.regNo)} &nbsp; <b>Customer:</b> ${esc(job.customerName)} &nbsp; <b>Date:</b> ${esc(d.date)}</div>
    ${rowsA ? `<h2>SECTION A - FLUID INSPECTION</h2>
    <table><tr><th class="c">No.</th><th>INSPECTION ITEMS</th>${A_OPTS.map(([, l]) => `<th class="c">${l.toUpperCase()}</th>`).join("")}<th>REMARKS</th></tr>${rowsA}</table>` : ""}
    ${rowsF ? `<h2>FLUID DETAILS</h2><table><tr><th></th><th>Description</th><th colspan="4">Details</th></tr>${rowsF}</table>` : ""}
    ${rowsB ? `<h2>SECTION B - OTHER KEY INSPECTIONS</h2>
    <table><tr><th class="c">No.</th><th>INSPECTION ITEMS</th>${B_PRINT.map(([, l]) => `<th class="c">${l.toUpperCase()}</th>`).join("")}<th>REMARKS</th></tr>${rowsB}</table>` : ""}
    <h2>ADDITIONAL NOTES / FINDINGS</h2>
    <div style="border:1px solid #9ca3af;min-height:60px;padding:5px;white-space:pre-wrap">${esc(d.notes)}</div>
    <h2>INSPECTION CONFIRMATION</h2>
    <table><tr><td style="width:30%">Head Mechanic Name</td><td>${esc(d.headMechanic)}</td></tr><tr><td>Supervisor</td><td>${esc(d.supervisor)}</td></tr></table>
    <div class="sig"><div>Head Mechanic Signature</div><div>Supervisor Signature</div><div>Customer Signature</div></div>
    `)}
  </body></html>`;
  return html;   // head 33mm + foot 7mm + padding 11mm + 238mm = 290mm < 297mm: a short sheet stays on ONE A4 page
}

function printSheet(job, d) {
  const w = window.open("", "_blank");
  if (!w) return false;
  w.document.open(); w.document.write(buildSheetHtml(job, d).replace("</body>", "<script>window.onload=function(){window.focus();window.print();}</script></body>")); w.document.close();
  return true;
}

// Searchable dropdown of the employees: type to filter by name / employee no / designation, click to pick.
function EmployeePicker({ value, onChange, employees, placeholder }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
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
        <span className="input-group-text bg-white"><Icon icon="mdi:account-search-outline" width="20" height="20" /></span>
        <Form.Control
          autoComplete="off" placeholder={placeholder} value={typing ? text : value}
          onFocus={() => setOpen(true)}
          onChange={(e) => { setText(e.target.value); setTyping(true); setOpen(true); }}
          onKeyDown={(e) => { if (e.key === "Enter" && list.length === 1) { e.preventDefault(); pick(list[0]); } if (e.key === "Escape") { setOpen(false); setTyping(false); } }}
        />
        {value && <Button variant="outline-secondary" aria-label="Clear" onClick={() => { onChange(""); setText(""); setTyping(false); }}><Icon icon="mdi:close" width="18" height="18" /></Button>}
        <Button variant="outline-secondary" aria-label="Open list" onClick={() => setOpen(!open)}><Icon icon={open ? "mdi:chevron-up" : "mdi:chevron-down"} width="20" height="20" /></Button>
      </div>
      {open && (
        <div className="position-absolute w-100 bg-white border rounded-3 shadow mt-1" style={{ zIndex: 1075, maxHeight: 240, overflowY: "auto" }}>
          {list.length === 0 && <div className="p-3 text-muted small">No employee found{q ? ` for "${text.trim()}"` : ""}.</div>}
          {list.map((e) => (
            <button key={e.key} type="button" className={`d-flex align-items-center gap-2 w-100 text-start border-0 px-3 py-2 ${e.name === value ? "bg-light" : "bg-white"}`} onClick={() => pick(e)}>
              <span className="d-inline-flex align-items-center justify-content-center rounded-circle bg-body-tertiary flex-shrink-0 fw-semibold" style={{ width: 30, height: 30, fontSize: 12 }}>{String(e.name || "?").trim().slice(0, 1).toUpperCase()}</span>
              <span className="flex-grow-1">
                <span className="d-block fw-semibold lh-sm">{e.name}</span>
                <span className="small text-muted">{[e.designation, e.no].filter(Boolean).join(" · ")}</span>
              </span>
              {e.name === value && <Icon icon="mdi:check" width="18" height="18" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const EMPTY = { a: {}, fluid: {}, b: {}, notes: "", headMechanic: "", supervisor: "", date: "" };

export default function InspectionSheetModal({ jobId, onHide }) {
  const { data, isLoading, isError, error } = useGetInspectionSheetQuery(jobId, { skip: !jobId, refetchOnMountOrArgChange: true });
  const [save, { isLoading: saving }] = useSaveInspectionSheetMutation();
  const [sendSheet, { isLoading: sending }] = useSendInspectionSheetMutation();
  const [d, setD] = useState(EMPTY);
  const [dirty, setDirty] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const { data: employeeRows = [] } = useGetEmployeesQuery();
  const people = employeeRows
    .filter((e) => e.status !== "Resigned")
    .map((e) => ({ key: e.dbId, name: e.name, no: e.id, designation: e.designation }))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const loaded = useRef(false);

  useEffect(() => {
    if (!data || loaded.current) return;
    loaded.current = true;
    setD({ ...EMPTY, ...data.data, a: data.data?.a || {}, fluid: data.data?.fluid || {}, b: data.data?.b || {}, date: data.data?.date || new Date().toISOString().slice(0, 10) });
  }, [data]);

  const edit = (fn) => { setDirty(true); setD((p) => fn(p)); };
  const pick = (sec, n, v) => edit((p) => ({ ...p, [sec]: { ...p[sec], [n]: { r: p[sec][n]?.r === v ? "" : v, n: p[sec][n]?.n || "" } } }));
  const note = (sec, n, v) => edit((p) => ({ ...p, [sec]: { ...p[sec], [n]: { r: p[sec][n]?.r || "", n: v } } }));
  const allOk = (sec, count) => edit((p) => { const o = { ...p[sec] }; for (let n = 1; n <= count; n += 1) o[n] = { r: "OK", n: o[n]?.n || "" }; return { ...p, [sec]: o }; });
  const clearSec = (sec) => edit((p) => ({ ...p, [sec]: {} }));

  const doSave = async () => {
    try { await save({ jobId, ...d }).unwrap(); setDirty(false); Swal.fire({ title: data?.updatedAt ? "Inspection sheet updated" : "Inspection sheet created", icon: "success", timer: 1200, showConfirmButton: false }); return true; }
    catch (ex) { Swal.fire({ title: "Please check", text: ex?.data?.message || "Could not save the sheet.", icon: "error", confirmButtonColor: "#111" }); return false; }
  };
  const doPrint = () => { if (!printSheet(data.job, d)) Swal.fire({ title: "Pop-up blocked", text: "Allow pop-ups for this site, then press Print again.", icon: "info", confirmButtonColor: "#111" }); };
  const doSend = async () => {
    if (dirty && !(await doSave())) return;   // the saved sheet is the one the customer gets
    const ask = await Swal.fire({
      title: "Send to the customer?", text: "The customer gets an SMS with a link to this inspection sheet.", input: "text", inputLabel: "Another mobile number (optional)", inputPlaceholder: "Leave empty to use the customer's number",
      showCancelButton: true, confirmButtonText: "Send SMS", confirmButtonColor: "#111",
    });
    if (!ask.isConfirmed) return;
    try {
      const r = await sendSheet({ jobId, html: buildSheetHtml(data.job, d), phone: String(ask.value || "").trim() || undefined }).unwrap();
      if (r?.sms?.sent) Swal.fire({ title: "SMS sent", text: r.to ? `Sent to ${r.to}` : "", icon: "success", timer: 1600, showConfirmButton: false });
      else Swal.fire({ title: "SMS not sent", text: r?.sms?.error || "The SMS could not be sent.", icon: "error", confirmButtonColor: "#111" });
    } catch (ex) { Swal.fire({ title: "Please check", text: ex?.data?.message || "Could not send the sheet.", icon: "error", confirmButtonColor: "#111" }); }
  };
  const doPdf = async () => {
    setPdfBusy(true);
    try { await savePdf(buildSheetHtml(data.job, d), `Inspection-Sheet-${data.job.jobNo}`, { letterhead: true }); } finally { setPdfBusy(false); }
  };
  const close = async () => {
    if (dirty) {
      const c = await Swal.fire({ title: "Close without saving?", text: "The changes of the sheet are not saved.", icon: "warning", showCancelButton: true, confirmButtonText: "Close", cancelButtonText: "Stay", confirmButtonColor: "#111" });
      if (!c.isConfirmed) return;
    }
    onHide();
  };

  const cell = (sec, n, k, cls) => {
    const on = (d[sec][n] || {}).r === k;
    return (
      <td key={k} className="is-c">
        <button type="button" className={`is-chk ${on ? `on ${cls}` : ""}`} aria-pressed={on} aria-label={k} onClick={() => pick(sec, n, k)}>{on && <Icon icon="mdi:check-bold" width="16" height="16" />}</button>
      </td>
    );
  };
  const table = (sec, items, opts) => (
    <div className="is-tw">
      <table className="is-table">
        <thead>
          <tr><th className="is-no">No.</th><th>Inspection items</th>{opts.map(([k, l]) => <th key={k} className="is-c">{l}</th>)}<th className="is-remh">Remarks</th></tr>
        </thead>
        <tbody>
          {items.map((t, i) => {
            const n = i + 1; const x = d[sec][n] || {};
            return (
              <tr key={n} className={x.r === "DEFECTIVE" ? "bad" : ""}>
                <td className="is-no">{n}</td>
                <td className="is-item">{t}</td>
                {opts.map(([k]) => cell(sec, n, k, k.toLowerCase()))}
                <td><input className="is-input" placeholder="—" maxLength={300} value={x.n || ""} onChange={(e) => note(sec, n, e.target.value)} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
  const count = (sec, total) => `${Object.values(d[sec]).filter((x) => x.r).length} / ${total}`;

  const bar = (no, title, sec, total, okLabel) => (
    <div className="is-bar">
      <span className="is-bar-t">{no} <span className="is-dash">—</span> {title}</span>
      <span className="is-count">{count(sec, total)} done</span>
      <span className="ms-auto d-flex gap-2">
        <button type="button" className="is-mini" onClick={() => allOk(sec, total)}>{okLabel}</button>
        <button type="button" className="is-mini ghost" onClick={() => clearSec(sec)}>Clear</button>
      </span>
    </div>
  );

  return (
    <Modal show onHide={close} size="xl" centered scrollable fullscreen="xl-down" backdrop="static" enforceFocus={false} dialogClassName="is-modal" style={{ zIndex: 1065 }}>
      <style>{`
        @media (min-width: 1200px) { .modal-dialog.is-modal { --bs-modal-width: 1240px; } }
        .is-modal .modal-content { border: 0; border-radius: 14px; overflow: hidden; box-shadow: 0 24px 60px -18px rgba(0,0,0,.55); }
        .is-modal .is-head { background: #0f172a; color: #fff; border: 0; padding: 14px 24px; }
        .is-modal .modal-body { background: #f1f5f9; padding: 20px 24px; }
        .swal2-container { z-index: 3000 !important; }   /* the pop-ups (send, saved, close) must show ABOVE this window (it is at 1065) */
        .is-modal .modal-footer { background: #fff; border-top: 1px solid #e2e8f0; padding: 12px 24px; }
        .is-modal .modal-footer .btn { min-height: 42px; border-radius: 8px; padding: 0 20px; font-weight: 600; }
        .is-info { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 0; background: #fff; border: 1px solid #cbd5e1; border-radius: 10px; margin-bottom: 16px; overflow: hidden; }
        .is-info > div { padding: 10px 16px; border-right: 1px solid #e2e8f0; }
        .is-info > div:last-child { border-right: 0; }
        .is-info .k { font-size: .68rem; letter-spacing: .08em; text-transform: uppercase; color: #64748b; font-weight: 700; }
        .is-info .v { font-weight: 700; color: #0f172a; }
        .is-sec { background: #fff; border: 1px solid #cbd5e1; border-radius: 10px; margin-bottom: 18px; overflow: hidden; }
        .is-bar { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; background: #1e293b; color: #fff; padding: 10px 16px; }
        .is-bar-t { font-weight: 800; letter-spacing: .06em; text-transform: uppercase; font-size: .82rem; }
        .is-dash { opacity: .5; }
        .is-count { font-size: .78rem; color: #cbd5e1; }
        .is-mini { border: 1px solid rgba(255,255,255,.6); background: transparent; color: #fff; border-radius: 6px; padding: 3px 12px; font-size: .78rem; font-weight: 600; }
        .is-mini:hover { background: #fff; color: #0f172a; }
        .is-mini.ghost { border-color: rgba(255,255,255,.25); color: #cbd5e1; }
        .is-tw { overflow-x: auto; }
        .is-table { width: 100%; border-collapse: collapse; min-width: 760px; }
        .is-table th { background: #f1f5f9; color: #334155; font-size: .72rem; letter-spacing: .06em; text-transform: uppercase; font-weight: 800; padding: 9px 10px; border-bottom: 2px solid #cbd5e1; white-space: nowrap; text-align: left; }
        .is-table td { padding: 6px 10px; border-bottom: 1px solid #e2e8f0; vertical-align: middle; }
        .is-table tbody tr:nth-child(even) { background: #f8fafc; }
        .is-table tbody tr:hover { background: #eef2f7; }
        .is-table tr.bad { background: #fef2f2 !important; }
        .is-table .is-no { width: 52px; text-align: center; color: #64748b; font-weight: 700; }
        .is-table .is-c { width: 92px; text-align: center; }
        .is-table th.is-remh { width: 28%; }
        .is-item { font-weight: 600; color: #0f172a; line-height: 1.3; }
        .is-chk { width: 28px; height: 28px; border-radius: 6px; border: 2px solid #94a3b8; background: #fff; display: inline-flex; align-items: center; justify-content: center; color: #fff; padding: 0; transition: all .1s; }
        .is-chk:hover { border-color: #0f172a; }
        .is-chk.on { border-color: transparent; }
        .is-chk.on.ok { background: #15803d; }
        .is-chk.on.top_up, .is-chk.on.attention { background: #b45309; }
        .is-chk.on.changed { background: #1d4ed8; }
        .is-chk.on.defective { background: #dc2626; }
        .is-chk.on.na { background: #64748b; }
        .is-input { width: 100%; border: 1px solid transparent; border-bottom-color: #cbd5e1; background: transparent; padding: 4px 6px; border-radius: 4px; font-size: .9rem; }
        .is-input:focus { outline: 0; background: #fff; border-color: #0f172a; }
        .is-body { padding: 16px; }
        .is-sub { font-weight: 800; letter-spacing: .06em; text-transform: uppercase; font-size: .78rem; color: #334155; margin-bottom: 10px; }
        .is-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 12px 18px; }
        .is-lab { display: block; font-size: .78rem; font-weight: 700; color: #475569; margin-bottom: 3px; }
        .is-modal .form-control { border-radius: 8px; border: 1px solid #cbd5e1; }
        .is-modal .form-control:focus { border-color: #0f172a; box-shadow: 0 0 0 3px rgba(15,23,42,.12); }
      `}</style>
      <Modal.Header closeButton closeVariant="white" className="is-head">
        <Modal.Title className="fs-5 d-flex align-items-center gap-3 text-white">
          <Icon icon="mdi:clipboard-list-outline" width="26" height="26" />
          <span>Vehicle Inspection Sheet</span>
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {isLoading && <div className="text-center py-5"><Spinner /></div>}
        {isError && <Alert variant="danger">{error?.data?.message || "Could not load the inspection sheet."}</Alert>}
        {data && (
          <>
            <div className="is-info">
              <div><div className="k">Job no.</div><div className="v">{data.job.jobNo}</div></div>
              <div><div className="k">Vehicle</div><div className="v">{data.job.regNo}</div></div>
              <div><div className="k">Customer</div><div className="v">{data.job.customerName}</div></div>
              <div><div className="k">Last saved</div><div className="v" style={{ fontWeight: 600 }}>{data.updatedAt ? `${new Date(data.updatedAt).toLocaleString()}${data.savedByName ? ` · ${data.savedByName}` : ""}` : "Not saved yet"}</div></div>
            </div>

            <div className="is-sec">
              {bar("Section A", "Fluid inspection", "a", A_ITEMS.length, "All O.K.")}
              {table("a", A_ITEMS, A_OPTS)}
              <div className="is-body" style={{ borderTop: "1px solid #e2e8f0" }}>
                <div className="is-sub">Fluid details</div>
                <div className="is-grid">
                  {FLUID.map(([k, l]) => (
                    <div key={k}>
                      <label className="is-lab">{l}</label>
                      <Form.Control maxLength={200} value={d.fluid[k] || ""} onChange={(e) => { const v = e.target.value; edit((p) => ({ ...p, fluid: { ...p.fluid, [k]: v } })); }} />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="is-sec">
              {bar("Section B", "Other key inspections", "b", B_ITEMS.length, "All OK")}
              {table("b", B_ITEMS, B_OPTS)}
            </div>

            <div className="is-sec">
              <div className="is-bar"><span className="is-bar-t">Additional notes / findings</span></div>
              <div className="is-body"><Form.Control as="textarea" rows={3} maxLength={3000} value={d.notes} onChange={(e) => { const v = e.target.value; edit((p) => ({ ...p, notes: v })); }} /></div>
            </div>

            <div className="is-sec" style={{ overflow: "visible" }}>
              <div className="is-bar" style={{ borderRadius: "9px 9px 0 0" }}><span className="is-bar-t">Inspection confirmation</span></div>
              <div className="is-body">
                <div className="is-grid">
                  <div><label className="is-lab">Head Mechanic Name</label><EmployeePicker value={d.headMechanic} employees={people} placeholder="Search the head mechanic" onChange={(v) => edit((p) => ({ ...p, headMechanic: v }))} /></div>
                  <div><label className="is-lab">Supervisor</label><EmployeePicker value={d.supervisor} employees={people} placeholder="Search the supervisor" onChange={(v) => edit((p) => ({ ...p, supervisor: v }))} /></div>
                  <div><label className="is-lab">Date</label><Form.Control type="date" value={d.date} onChange={(e) => { const v = e.target.value; edit((p) => ({ ...p, date: v })); }} /></div>
                </div>
                <div className="small text-muted mt-2">Signatures of the head mechanic, supervisor and customer are signed on the printed sheet.</div>
              </div>
            </div>

          </>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="light" onClick={close} style={{ border: "1px solid #cbd5e1" }}>Close</Button>
        {data && (
          <>
            <Button variant="outline-dark" disabled={pdfBusy} onClick={doPdf}>{pdfBusy ? <Spinner size="sm" /> : <Icon icon="mdi:file-download-outline" />} Download PDF</Button>
            <Button variant="outline-dark" onClick={doPrint}><Icon icon="mdi:printer-outline" /> Print</Button>
            <Button variant="outline-dark" disabled={sending} onClick={doSend} title={data.sharedAt ? `Last sent to ${data.sharedTo || "the customer"} on ${new Date(data.sharedAt).toLocaleString()}` : "Send the link of this sheet to the customer by SMS"}>{sending ? <Spinner size="sm" /> : <Icon icon="mdi:message-text-outline" />} {data.sharedAt ? "Send again" : "Send to customer"}</Button>
            <Button variant="dark" disabled={saving} onClick={doSave}>{saving ? <Spinner size="sm" /> : <Icon icon="mdi:file-plus-outline" />} {data.updatedAt ? "Update sheet" : "Create sheet"}</Button>
          </>
        )}
      </Modal.Footer>
    </Modal>
  );
}