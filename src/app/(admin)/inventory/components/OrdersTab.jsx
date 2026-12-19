"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Alert, Badge, Button, ButtonGroup, Col, Dropdown, Form, FormControl, FormSelect, Modal, Row, Table } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import { useAnswerSpareQuoteMutation, useGetEmployeesQuery, useGetInventoryItemsQuery, useGetInventoryLookupsQuery, useGetSpareOrdersQuery, useGetSpareQuotesQuery, useJobPartActionMutation, useReplaceSpareQuoteMutation } from "@/store/features/apiSlice";
import { useGetIssueSignatureQuery } from "./signatureApi";
import { Empty, Loader, Panel, StatusBadge, money, qtyFmt, when } from "./inventoryUi";
import { useReplaceJobPartItemMutation } from "@/app/(admin)/crm/components/inventoryJobIssueApi";

// Tabs in the order of the work: what needs doing now, what waits for the customer, what is finished
const TABS = [
  { k: "action", label: "Needs action", icon: "mdi:lightning-bolt-outline", hint: "Parts to issue, quotations to price, Logistic & Stock to answer", match: (st) => st === "issue" || st === "waiting" || st === "progress" },
  { k: "approval", label: "Awaiting approval", icon: "mdi:account-clock-outline", hint: "The customer has not approved the estimate yet", match: (st) => st === "approval" || st === "extra" },
  { k: "done", label: "Completed", icon: "mdi:check-circle-outline", hint: "Every part is issued", match: (st) => st === "done" || st === "none" },
  { k: "all", label: "All", icon: "mdi:format-list-bulleted", hint: "Every job order", match: () => true },
];

/* ---------- Technician: type to search the employees ---------- */
function TechnicianPicker({ value, onChange }) {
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
function SignaturePad({ onChange }) {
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
      <div className="d-flex justify-content-between align-items-center mt-1"><small className="text-muted">Signature of the technician who takes the part</small><Button size="sm" variant="outline-secondary" onClick={clear} disabled={!has}>Clear</Button></div>
    </div>
  );
}

/* ---------- Reserve / Release / Issue / Return one spare part line ---------- */
const ACTIONS = {
  reserve: { title: "Reserve for this job", hint: "Hold the stock so nobody else can take it.", btn: "Reserve" },
  release: { title: "Release reservation", hint: "Give the held stock back.", btn: "Release" },
  issue: { title: "Issue to technician", hint: "The technician takes the part. Stock goes down.", btn: "Issue" },
  return: { title: "Return unused part", hint: "The part comes back to stock.", btn: "Return" },
};
const LM_CSS = `
        .lm-dialog { max-width: 560px; } .lm-content { border: 0; border-radius: 18px; overflow: hidden; box-shadow: 0 24px 60px rgba(15,23,42,.35); font-family: Inter, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; }
        .lm-head { display: flex; align-items: center; gap: 14px; padding: 18px 20px; background: linear-gradient(135deg, #0f172a, #1e293b); color: #fff; }
        .lm-ic { width: 44px; height: 44px; border-radius: 12px; background: rgba(255,255,255,.12); display: grid; place-items: center; flex: none; }
        .lm-head h5 { margin: 0; font-size: 1.1rem; font-weight: 700; letter-spacing: -.01em; color: #fff; } .lm-head small { color: #cbd5e1; display: block; margin-top: 2px; }
        .lm-close { margin-left: auto; border: 0; width: 34px; height: 34px; border-radius: 10px; background: rgba(255,255,255,.12); color: #fff; display: grid; place-items: center; } .lm-close:hover { background: rgba(255,255,255,.22); }
        .lm-body { padding: 18px 20px 6px; max-height: calc(100vh - 220px); overflow-y: auto; }
        .lm-part { border: 1px solid #e2e8f0; border-radius: 14px; padding: 12px 14px; background: #f8fafc; margin-bottom: 16px; }
        .lm-pn { font-weight: 700; color: #0f172a; overflow-wrap: anywhere; } .lm-ps { font-size: .8rem; color: #64748b; }
        .lm-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 10px; }
        .lm-stat { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 6px 10px; } .lm-stat small { display: block; color: #64748b; font-size: .68rem; text-transform: uppercase; letter-spacing: .05em; } .lm-stat b { font-size: 1.02rem; color: #0f172a; }
        .lm-hint { font-size: .86rem; color: #475569; margin: 0 0 14px; }
        .lm-sec { margin-bottom: 16px; } .lm-h { display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: .82rem; text-transform: uppercase; letter-spacing: .05em; color: #334155; margin-bottom: 8px; }
        .lm-n { width: 20px; height: 20px; border-radius: 50%; background: #0f172a; color: #fff; display: inline-grid; place-items: center; font-size: .7rem; }
        .lm-content .form-control, .lm-content .form-select { border-radius: 10px; border-color: #cbd5e1; min-height: 42px; } .lm-content .form-control:focus, .lm-content .form-select:focus { border-color: #0f172a; box-shadow: 0 0 0 3px rgba(15,23,42,.12); }
        .lm-foot { display: flex; gap: 10px; padding: 14px 20px; border-top: 1px solid #e2e8f0; background: #fff; }
        .lm-foot .btn { min-height: 44px; border-radius: 12px; font-weight: 700; } .lm-foot .lm-cancel { flex: 0 0 auto; background: #fff; border: 1px solid #cbd5e1; color: #334155; } .lm-foot .lm-go { flex: 1 1 auto; background: #0f172a; border-color: #0f172a; color: #fff; display: inline-flex; align-items: center; justify-content: center; gap: 8px; } .lm-foot .lm-go:hover:not(:disabled) { background: #000; }
        @media (max-width: 575px) { .lm-stats { grid-template-columns: repeat(2, 1fr); } .lm-head { padding: 14px 16px; } .lm-body { padding: 14px 16px 4px; } .lm-foot { padding: 12px 16px; } }
        .tp-wrap { position: relative; } .tp-chip { display: flex; align-items: center; gap: 10px; border: 1px solid #0f172a; border-radius: 10px; padding: 6px 8px; background: #f8fafc; }
        .tp-av { width: 28px; height: 28px; border-radius: 50%; background: #0f172a; color: #fff; display: inline-grid; place-items: center; font-weight: 700; font-size: .8rem; flex: none; }
        .tp-name { flex: 1; font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .tp-x { border: 0; background: #e2e8f0; border-radius: 8px; width: 28px; height: 28px; display: inline-grid; place-items: center; }
        .tp-list { position: absolute; left: 0; right: 0; top: calc(100% + 4px); z-index: 30; max-height: 220px; overflow-y: auto; background: #fff; border: 1px solid #cbd5e1; border-radius: 10px; box-shadow: 0 12px 28px rgba(15,23,42,.18); }
        .tp-item { display: flex; align-items: center; gap: 10px; width: 100%; border: 0; background: #fff; padding: 8px 10px; } .tp-item.on, .tp-item:hover { background: #f1f5f9; }
        .sg-box { position: relative; border: 1.5px dashed #94a3b8; border-radius: 12px; background: #fff; height: 130px; } .sg-canvas { width: 100%; height: 100%; display: block; touch-action: none; cursor: crosshair; border-radius: 12px; }
        .sg-hint { position: absolute; inset: 0; display: grid; place-items: center; color: #94a3b8; pointer-events: none; font-size: .95rem; }
`;

// defined outside the modal so the inputs keep their focus while typing
const Section = ({ n, title, children }) => (<div className="lm-sec"><div className="lm-h"><span className="lm-n">{n}</span>{title}</div>{children}</div>);
function LineActionModal({ job, line, action, onClose }) {
  const cfg = ACTIONS[action];
  const { data: lookups } = useGetInventoryLookupsQuery();
  const [run, { isLoading }] = useJobPartActionMutation();
  const net = line.issued - line.returned;
  const left = Math.max(0, line.qty - net - line.reserved);
  const def = action === "reserve" ? left : action === "release" ? line.reserved : action === "issue" ? (line.reserved > 0 ? line.reserved : Math.max(0, line.qty - net)) : net;
  const [qty, setQty] = useState(String(def));
  const [locationId, setLocationId] = useState("");
  // "Main Store" is selected by default (once the locations are loaded); the user can still change it
  useEffect(() => {
    if (locationId) return;
    const main = (lookups?.locations || []).find((l) => /^main\s*store$/i.test(String(l.name || "").trim())) || (lookups?.locations || []).find((l) => /main/i.test(String(l.name || "")));
    if (main) setLocationId(String(main.id));
  }, [lookups]); // eslint-disable-line react-hooks/exhaustive-deps
  const [note, setNote] = useState("");
  const [technician, setTechnician] = useState("");
  const [signature, setSignature] = useState("");
  const locked = action === "release" || line.reserved > 0 && (action === "reserve" || action === "issue");   // location comes from the reservation
  const save = async () => {
    if (action === "issue" && !technician.trim()) { Swal.fire({ title: "Choose the technician", text: "Search and select who takes the part.", icon: "warning" }); return; }
    if (action === "issue" && !signature) { Swal.fire({ title: "Signature needed", text: "The technician must sign to take the part.", icon: "warning" }); return; }
    try { await run({ jobId: job.jobId, lineId: line.id, action, qty, locationId: locked ? undefined : locationId || undefined, note, technician: action === "issue" ? technician : undefined, technicianSignature: action === "issue" ? signature : undefined }).unwrap(); onClose(); }
    catch (ex) { Swal.fire({ title: "Failed", text: ex?.data?.message || "Could not update the stock.", icon: "error" }); }
  };
  const ICON = { reserve: "mdi:lock-outline", release: "mdi:lock-open-variant-outline", issue: "mdi:package-up", return: "mdi:undo-variant" }[action];
  let step = 0;
  return (
    <Modal show onHide={onClose} centered enforceFocus={false} dialogClassName="lm-dialog" contentClassName="lm-content">
      <style>{LM_CSS}</style>
      <div className="lm-head">
        <span className="lm-ic"><Icon icon={ICON} width="24" height="24" /></span>
        <div style={{ minWidth: 0 }}><h5>{cfg.title}</h5><small>{job.jobNo}{job.regNo ? ` · ${job.regNo}` : ""}</small></div>
        <button type="button" className="lm-close" onClick={onClose} aria-label="Close"><Icon icon="mdi:close" width="20" height="20" /></button>
      </div>
      <div className="lm-body">
        <div className="lm-part">
          <div className="lm-pn">{line.name}</div>
          <div className="lm-ps">{[line.brand, line.quality].filter(Boolean).join(" · ") || "Spare part"}</div>
          <div className="lm-stats">
            <div className="lm-stat"><small>Needed</small><b>{line.qty}</b></div>
            <div className="lm-stat"><small>Reserved</small><b>{qtyFmt(line.reserved)}</b></div>
            <div className="lm-stat"><small>Issued</small><b>{qtyFmt(net)}</b></div>
            <div className="lm-stat"><small>In stock</small><b>{qtyFmt(line.available)}</b></div>
          </div>
        </div>
        <p className="lm-hint">{cfg.hint}</p>
        <Section n={++step} title={locked ? "Quantity" : "Quantity & location"}>
          <Row className="g-3">
            <Form.Group as={Col} sm={locked ? 12 : 6}><Form.Label className="small text-muted mb-1">Quantity</Form.Label><FormControl type="number" min="0" step="any" value={qty} onChange={(e) => setQty(e.target.value)} autoFocus /></Form.Group>
            {!locked && (
              <Form.Group as={Col} sm={6}>
                <Form.Label className="small text-muted mb-1">Location</Form.Label>
                <FormSelect value={locationId} onChange={(e) => setLocationId(e.target.value)}>
                  <option value="">Default</option>
                  {(lookups?.locations || []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </FormSelect>
              </Form.Group>
            )}
          </Row>
        </Section>
        {action === "issue" && <Section n={++step} title="Technician"><TechnicianPicker value={technician} onChange={setTechnician} /></Section>}
        {action === "issue" && <Section n={++step} title="Signature"><SignaturePad onChange={setSignature} /></Section>}
        <Section n={++step} title="Note (optional)"><FormControl value={note} onChange={(e) => setNote(e.target.value)} autoComplete="off" placeholder="Add a note" /></Section>
      </div>
      <div className="lm-foot">
        <Button className="lm-cancel" onClick={onClose}>Cancel</Button>
        <Button className="lm-go" disabled={isLoading} onClick={save}><Icon icon={ICON} width="18" height="18" /> {isLoading ? "Saving..." : cfg.btn}</Button>
      </div>
    </Modal>
  );
}

/* ---------- Third-party quotation -> an item of the Inventory: search the item, it REPLACES the quotation, then it is issued like any part ---------- */
function ReplaceQuoteModal({ job, quote, onClose, onDone }) {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [qty, setQty] = useState(String(quote.qty ?? 1));   // the quantity the job asked for (change it when a different quantity was received)
  useEffect(() => { const t = setTimeout(() => setTerm(q.trim()), 250); return () => clearTimeout(t); }, [q]);
  const { data, isFetching } = useGetInventoryItemsQuery({ q: term, page: 1, pageSize: 15 });
  const items = data?.items || [];
  const [run, { isLoading }] = useReplaceSpareQuoteMutation();
  const choose = async (it) => {
    if (!(Number(qty) > 0)) { Swal.fire({ title: "Enter the quantity", icon: "warning" }); return; }
    const c = await Swal.fire({
      title: "Use this item?", icon: "question", showCancelButton: true, confirmButtonText: "Replace and continue",
      html: `<div style="text-align:left;font-size:.92rem"><div style="color:#64748b">Third-party item</div><b>${String(quote.description || "").replace(/</g, "&lt;")}</b><div style="margin-top:8px;color:#64748b">Will be replaced by</div><b>${String(it.name).replace(/</g, "&lt;")}</b> x ${qty}<div style="color:#64748b;margin-top:6px">Price: LKR ${money(it.price)} each</div></div>`,
    });
    if (!c.isConfirmed) return;
    try { const r = await run({ id: quote.id, partId: it.id, qty }).unwrap(); onDone(r.line); }
    catch (ex) { Swal.fire({ title: "Failed", text: ex?.data?.message || "Could not replace the quotation.", icon: "error" }); }
  };
  return (
    <Modal show onHide={isLoading ? undefined : onClose} centered enforceFocus={false} dialogClassName="lm-dialog" contentClassName="lm-content">
      <style>{LM_CSS}</style>
      <div className="lm-head">
        <span className="lm-ic"><Icon icon="mdi:swap-horizontal" width="24" height="24" /></span>
        <div style={{ minWidth: 0 }}><h5>Select the inventory item</h5><small>{job.jobNo}{job.regNo ? ` · ${job.regNo}` : ""}</small></div>
        <button type="button" className="lm-close" onClick={onClose} disabled={isLoading} aria-label="Close"><Icon icon="mdi:close" width="20" height="20" /></button>
      </div>
      <div className="lm-body">
        <div className="lm-part"><div className="lm-ps">Third-party item · Qty requested: <b>{quote.qty ?? 1}</b></div><div className="lm-pn">{quote.description}</div></div>
        <p className="lm-hint">Search the item you ordered and received into the Inventory. It replaces this third-party item on the job, then you can issue it to the technician.</p>
        <div className="d-flex gap-2 mb-2">
          <FormControl autoFocus value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" placeholder="Search by name, part no, brand, barcode" />
          <FormControl type="number" min="0" step="any" value={qty} onChange={(e) => setQty(e.target.value)} style={{ maxWidth: 90 }} aria-label="Quantity" title="Quantity" />
        </div>
        <div style={{ border: "1px solid #e2e8f0", borderRadius: 12, overflow: "hidden", maxHeight: 340, overflowY: "auto", marginBottom: 14 }}>
          {isFetching && items.length === 0 && <div className="p-3 small text-muted">Searching...</div>}
          {!isFetching && items.length === 0 && <div className="p-3 small text-muted">No item found. Add the item in Inventory, Items first, then receive it with a GRN.</div>}
          {items.map((it) => (
            <button type="button" key={it.id} disabled={isLoading} onClick={() => choose(it)} className="d-flex align-items-center gap-3 w-100 text-start border-0 bg-white px-3 py-2" style={{ borderBottom: "1px solid #f1f5f9" }}>
              <span className="flex-grow-1" style={{ minWidth: 0 }}>
                <b className="d-block" style={{ overflowWrap: "anywhere" }}>{it.name}</b>
                <small className="text-muted">{[it.partNo, it.brand, it.quality].filter(Boolean).join(" · ") || "-"}</small>
              </span>
              <span className="text-end text-nowrap"><b className="d-block">LKR {money(it.price)}</b><small className={it.available > 0 ? "text-success" : "text-danger"}>{it.available > 0 ? `${qtyFmt(it.available)} in stock` : "Out of stock"}</small></span>
            </button>
          ))}
        </div>
      </div>
      <div className="lm-foot"><Button className="lm-cancel" onClick={onClose} disabled={isLoading}>Cancel</Button></div>
    </Modal>
  );
}

/* ---------- Replace the item of a spare part line that is not issued ---------- */
function ReplaceLineModal({ job, line, onClose, onDone }) {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => { const t = setTimeout(() => setTerm(q.trim()), 250); return () => clearTimeout(t); }, [q]);
  const { data, isFetching } = useGetInventoryItemsQuery({ q: term, page: 1, pageSize: 15 });
  const items = (data?.items || []).filter((it) => it.id !== line.partId);
  const [run, { isLoading }] = useReplaceJobPartItemMutation();
  const esc = (s) => String(s ?? "").replace(/</g, "&lt;");
  const choose = async (it) => {
    const c = await Swal.fire({
      title: "Replace this item?", icon: "question", showCancelButton: true, confirmButtonText: "Replace",
      html: `<div style="text-align:left;font-size:.92rem"><div style="color:#64748b">Now</div><b>${esc(line.name)}</b> x ${line.qty} · LKR ${money(line.unitPrice)} each<div style="margin-top:8px;color:#64748b">Will be replaced by</div><b>${esc(it.name)}</b> x ${line.qty} · LKR ${money(it.price)} each<div style="color:#64748b;margin-top:8px;font-size:.85rem">The job invoice changes to the new item and its price.</div></div>`,
    });
    if (!c.isConfirmed) return;
    try { const r = await run({ jobId: job.jobId, lineId: line.id, partId: it.id }).unwrap(); onDone(r.line); }
    catch (ex) { Swal.fire({ title: "Failed", text: ex?.data?.message || "Could not replace the item.", icon: "error" }); }
  };
  return (
    <Modal show onHide={isLoading ? undefined : onClose} centered enforceFocus={false} dialogClassName="lm-dialog" contentClassName="lm-content">
      <style>{LM_CSS}</style>
      <div className="lm-head">
        <span className="lm-ic"><Icon icon="mdi:swap-horizontal" width="24" height="24" /></span>
        <div style={{ minWidth: 0 }}><h5>Replace the item</h5><small>{job.jobNo}{job.regNo ? ` · ${job.regNo}` : ""}</small></div>
        <button type="button" className="lm-close" onClick={onClose} disabled={isLoading} aria-label="Close"><Icon icon="mdi:close" width="20" height="20" /></button>
      </div>
      <div className="lm-body">
        <div className="lm-part"><div className="lm-ps">Now on the job · Qty <b>{line.qty}</b> · LKR {money(line.unitPrice)} each</div><div className="lm-pn">{line.name}</div></div>
        <p className="lm-hint">Choose the item to use instead. The price comes from the new item and the job invoice changes with it. The quantity stays the same.</p>
        <FormControl autoFocus className="mb-2" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" placeholder="Search by name, part no, brand, barcode" />
        <div style={{ border: "1px solid #e2e8f0", borderRadius: 12, overflow: "hidden", maxHeight: 340, overflowY: "auto", marginBottom: 14 }}>
          {isFetching && items.length === 0 && <div className="p-3 small text-muted">Searching...</div>}
          {!isFetching && items.length === 0 && <div className="p-3 small text-muted">No item found.</div>}
          {items.map((it) => (
            <button type="button" key={it.id} disabled={isLoading} onClick={() => choose(it)} className="d-flex align-items-center gap-3 w-100 text-start border-0 bg-white px-3 py-2" style={{ borderBottom: "1px solid #f1f5f9" }}>
              <span className="flex-grow-1" style={{ minWidth: 0 }}>
                <b className="d-block" style={{ overflowWrap: "anywhere" }}>{it.name}</b>
                <small className="text-muted">{[it.partNo, it.brand, it.quality].filter(Boolean).join(" · ") || "-"}</small>
              </span>
              <span className="text-end text-nowrap"><b className="d-block">LKR {money(it.price)}</b><small className={it.available > 0 ? "text-success" : "text-danger"}>{it.available > 0 ? `${qtyFmt(it.available)} in stock` : "Out of stock"}</small></span>
            </button>
          ))}
        </div>
      </div>
      <div className="lm-foot"><Button className="lm-cancel" onClick={onClose} disabled={isLoading}>Cancel</Button></div>
    </Modal>
  );
}

/* ---------- Issue ALL the parts of a job at once: one technician, one signature, one location ---------- */
function IssueAllModal({ job, onClose }) {
  const { data: lookups } = useGetInventoryLookupsQuery();
  const [run] = useJobPartActionMutation();
  const [locationId, setLocationId] = useState("");
  const [technician, setTechnician] = useState("");
  const [signature, setSignature] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (locationId) return;
    const main = (lookups?.locations || []).find((l) => /^main\s*store$/i.test(String(l.name || "").trim())) || (lookups?.locations || []).find((l) => /main/i.test(String(l.name || "")));
    if (main) setLocationId(String(main.id));
  }, [lookups]); // eslint-disable-line react-hooks/exhaustive-deps
  const waitingJob = job.approval !== "APPROVED";
  const todo = job.lines.map((l) => {
    const remaining = Math.max(0, l.qty - Math.max(0, l.issued - l.returned));
    const can = Math.max(0, Number(l.available) || 0) + (Number(l.reserved) || 0);
    return { l, remaining, qty: Math.min(remaining, can), skip: !l.partId ? "manual item" : l.extraStatus === "OPEN" || l.awaitingApproval || waitingJob ? "awaiting approval" : remaining <= 0 ? "already issued" : can <= 0 ? "no stock" : "" };
  });
  const ready = todo.filter((t) => !t.skip && t.qty > 0);
  const go = async () => {
    if (!technician.trim()) { Swal.fire({ title: "Choose the technician", text: "Search and select who takes the parts.", icon: "warning" }); return; }
    if (!signature) { Swal.fire({ title: "Signature needed", text: "The technician must sign to take the parts.", icon: "warning" }); return; }
    setBusy(true);
    let ok = 0; const failed = [];
    for (const t of ready) {
      try { await run({ jobId: job.jobId, lineId: t.l.id, action: "issue", qty: t.qty, locationId: t.l.reserved > 0 ? undefined : locationId || undefined, note, technician, technicianSignature: signature }).unwrap(); ok += 1; }
      catch (ex) { failed.push(`${t.l.name}: ${ex?.data?.message || "failed"}`); }
    }
    setBusy(false);
    if (failed.length) await Swal.fire({ icon: ok ? "warning" : "error", title: ok ? `${ok} issued, ${failed.length} failed` : "Nothing was issued", html: failed.map((x) => `<div style="text-align:left;font-size:.9rem">${x.replace(/</g, "&lt;")}</div>`).join("") });
    else await Swal.fire({ icon: "success", title: `${ok} part${ok === 1 ? "" : "s"} issued`, timer: 1600, showConfirmButton: false });
    if (ok) onClose();
  };
  return (
    <Modal show onHide={busy ? undefined : onClose} centered enforceFocus={false} dialogClassName="lm-dialog" contentClassName="lm-content">
      <style>{LM_CSS}</style>
      <div className="lm-head">
        <span className="lm-ic"><Icon icon="mdi:package-up" width="24" height="24" /></span>
        <div style={{ minWidth: 0 }}><h5>Issue all parts</h5><small>{job.jobNo}{job.regNo ? ` · ${job.regNo}` : ""}</small></div>
        <button type="button" className="lm-close" onClick={onClose} disabled={busy} aria-label="Close"><Icon icon="mdi:close" width="20" height="20" /></button>
      </div>
      <div className="lm-body">
        <div className="lm-part">
          <div className="lm-pn">{ready.length} part{ready.length === 1 ? "" : "s"} will be issued</div>
          <div style={{ marginTop: 8 }}>
            {todo.map((t) => (
              <div key={t.l.id} className="d-flex justify-content-between gap-2 small py-1" style={{ borderTop: "1px solid #e2e8f0", opacity: t.skip || t.qty <= 0 ? 0.55 : 1 }}>
                <span className="text-truncate">{t.l.name}</span>
                <span className="text-nowrap fw-semibold">{t.skip ? <span className="text-muted fw-normal">{t.skip}</span> : <>x {qtyFmt(t.qty)}{t.qty < t.remaining ? <span className="text-muted fw-normal"> of {qtyFmt(t.remaining)}</span> : null}</>}</span>
              </div>
            ))}
          </div>
        </div>
        <Section n={1} title="Location">
          <FormSelect value={locationId} onChange={(e) => setLocationId(e.target.value)}>
            <option value="">Default</option>
            {(lookups?.locations || []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </FormSelect>
        </Section>
        <Section n={2} title="Technician"><TechnicianPicker value={technician} onChange={setTechnician} /></Section>
        <Section n={3} title="Signature"><SignaturePad onChange={setSignature} /></Section>
        <Section n={4} title="Note (optional)"><FormControl value={note} onChange={(e) => setNote(e.target.value)} autoComplete="off" placeholder="Add a note" /></Section>
      </div>
      <div className="lm-foot">
        <Button className="lm-cancel" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button className="lm-go" disabled={busy || ready.length === 0} onClick={go}><Icon icon="mdi:package-up" width="18" height="18" /> {busy ? "Issuing..." : `Issue all (${ready.length})`}</Button>
      </div>
    </Modal>
  );
}

/* ---------- actions of one part line: Issue + (Reserve / Release / Return) ---------- */
function LineActions({ o, l, onAct }) {
  const net = l.issued - l.returned;
  const remaining = Math.max(0, l.qty - net);
  if (!l.partId) return <span className="d-inline-flex align-items-center gap-2"><small className="text-muted text-nowrap">Manual item</small>{net <= 0 && <Button size="sm" variant="outline-secondary" className="d-inline-flex align-items-center gap-1 text-nowrap" onClick={() => onAct({ job: o, line: l, action: "replace" })}><Icon icon="mdi:swap-horizontal" width="15" height="15" /> Replace</Button>}</span>;
  return (
    <div className="d-inline-flex align-items-center gap-1 so-actions">
      {remaining > 0 && (
        <Button size="sm" variant="primary" className="d-inline-flex align-items-center gap-1 text-nowrap" onClick={() => onAct({ job: o, line: l, action: "issue" })}>
          <Icon icon="mdi:package-up" width="15" height="15" /> Issue
        </Button>
      )}
      <Dropdown align="end">
        <Dropdown.Toggle size="sm" variant="outline-secondary" aria-label="More actions" className="so-more d-inline-flex align-items-center gap-1 text-nowrap"><Icon icon="mdi:dots-horizontal" width="18" height="18" /><span className="d-none d-sm-inline">More</span></Dropdown.Toggle>
        <Dropdown.Menu renderOnMount popperConfig={{ strategy: "fixed" }}>
          {l.qty - net - l.reserved > 0 && <Dropdown.Item className="so-mi" onClick={() => onAct({ job: o, line: l, action: "reserve" })}><span className="so-mi-i text-primary"><Icon icon="mdi:lock-outline" width="18" height="18" /></span>Reserve</Dropdown.Item>}
          {l.reserved > 0 && <Dropdown.Item className="so-mi" onClick={() => onAct({ job: o, line: l, action: "release" })}><span className="so-mi-i text-warning"><Icon icon="mdi:lock-open-variant-outline" width="18" height="18" /></span>Release reservation</Dropdown.Item>}
          {net > 0 && <Dropdown.Item className="so-mi" onClick={() => onAct({ job: o, line: l, action: "return" })}><span className="so-mi-i text-success"><Icon icon="mdi:undo-variant" width="18" height="18" /></span>Return unused</Dropdown.Item>}
          {net <= 0 && l.reserved <= 0 && <Dropdown.Item className="so-mi" onClick={() => onAct({ job: o, line: l, action: "replace" })}><span className="so-mi-i text-secondary"><Icon icon="mdi:swap-horizontal" width="18" height="18" /></span>Replace item</Dropdown.Item>}
          {remaining <= 0 && l.reserved <= 0 && net <= 0 && <Dropdown.ItemText className="small text-muted">No actions</Dropdown.ItemText>}
        </Dropdown.Menu>
      </Dropdown>
    </div>
  );
}

/* ---------- small icon on an issued part: who took it (hover) and their signature (click) ---------- */
function TakenBy({ line }) {
  const [open, setOpen] = useState(false);
  const { data, isFetching, isError } = useGetIssueSignatureQuery(line.signMoveId, { skip: !open || !line.signMoveId });
  if (!line.takenBy) return null;
  return (
    <>
      <button type="button" className="tb-ic" title={`Taken by ${line.takenBy}${line.signMoveId ? " (click to see the signature)" : ""}`} aria-label={`Taken by ${line.takenBy}`} onClick={() => line.signMoveId && setOpen(true)} style={{ cursor: line.signMoveId ? "pointer" : "default" }}>
        <Icon icon={line.signMoveId ? "mdi:draw-pen" : "mdi:account-check-outline"} width="15" height="15" />
      </button>
      {open && (
        <Modal show onHide={() => setOpen(false)} centered size="sm" enforceFocus={false}>
          <Modal.Header closeButton><Modal.Title className="fs-6">Taken by {line.takenBy}<div className="small text-muted fw-normal">{line.name}</div></Modal.Title></Modal.Header>
          <Modal.Body>
            {isFetching ? <div className="text-center py-4"><Icon icon="mdi:loading" className="spin" width="24" height="24" /></div>
              : isError || !data?.signature ? <div className="text-muted small">No signature found.</div>
              : (<>
                  <div style={{ border: "1px solid #e2e8f0", borderRadius: 12, background: "#fff", padding: 8 }}><img src={data.signature} alt={`Signature of ${data.technician}`} style={{ width: "100%", height: "auto", display: "block" }} /></div>
                  <div className="small text-muted mt-2">{data.technician} · {qtyFmt(data.qty)} issued · {when(data.createdAt)}</div>
                </>)}
          </Modal.Body>
        </Modal>
      )}
    </>
  );
}

/* ---------- one spare part line: what is needed, how much is done, and what to do next ---------- */
function PartRow({ o, l, onAct }) {
  const net = Math.max(0, l.issued - l.returned);
  const remaining = Math.max(0, l.qty - net);
  const toReserve = Math.max(0, remaining - l.reserved);
  const done = remaining <= 0;
  const awaiting = l.extraStatus === "OPEN" || o.approval !== "APPROVED" || !!l.awaitingApproval;   // its Extra Job Scope, or the whole estimate (e.g. the Drying Area request), is not approved by the customer yet: nothing can be reserved / issued
  const pIss = Math.min(100, (net / Math.max(l.qty, 1)) * 100);
  const pRes = Math.min(100 - pIss, (l.reserved / Math.max(l.qty, 1)) * 100);
  let tone = "grey", label = "Manual item";
  if (awaiting) { tone = "wait"; label = "Awaiting approval"; }
  else if (done) { tone = "green"; label = "Fully issued"; }
  else if (l.partId) {
    if (toReserve <= 0) { tone = "blue"; label = "Reserved"; }
    else if (l.available >= toReserve) { tone = "green"; label = "In stock"; }
    else { tone = "red"; label = `Short by ${qtyFmt(toReserve - Math.max(0, l.available))}`; }
  }
  return (
    <div className={`pr-row tone-${tone}`}>
      <div className="pr-main">
        <div className="pr-name">{l.name}{l.manual && <span className="badge text-bg-warning ms-2 fw-semibold" title="Typed in by hand (not from the catalog)">Manual entry</span>}</div>
        <div className="pr-sub">{[l.brand, l.quality].filter(Boolean).join(" · ") || "-"}</div>
      </div>
      <div className="pr-qty">
        <div className="pr-bar" title={`Issued ${qtyFmt(net)} · Reserved ${qtyFmt(l.reserved)} · Needed ${l.qty}`}><span className="pr-iss" style={{ width: `${pIss}%` }} /><span className="pr-res" style={{ width: `${pRes}%` }} /></div>
        <div className="pr-nums"><b>{qtyFmt(net)}</b> / {l.qty} issued{l.reserved > 0 && <> · <span className="text-primary">{qtyFmt(l.reserved)} reserved</span></>}{l.returned > 0 && <> · returned {qtyFmt(l.returned)}</>}</div>
      </div>
      <div className="pr-stock">
        <span className={`pr-pill ${tone}`}>{label}</span> <TakenBy line={l} />
        <div className="pr-sub">{l.partId ? `${qtyFmt(l.available)} available` : "no stock record"}</div>
      </div>
      <div className="pr-price"><div className="pr-sub">Unit price</div><b>{money(l.unitPrice)}</b></div>
      <div className="pr-act">{awaiting || (done && l.reserved <= 0 && net <= 0) ? null : <LineActions o={o} l={l} onAct={onAct} />}</div>
      {awaiting && <div className="pr-note"><Icon icon="mdi:account-clock-outline" width="15" height="15" /> {l.extraStatus === "OPEN" ? "Issue this part after the customer approves the Extra Job Scope." : "Issue this part after the customer approves."}</div>}
    </div>
  );
}

// Spare part orders: job list on the left, the selected job's work on the right
const stateOf = (o) => {
  if (o.approval !== "APPROVED") return "approval";                                       // the customer has not approved yet
  const toIssue = (o.lines || []).some((l) => l.extraStatus !== "OPEN" && l.qty - Math.max(0, l.issued - l.returned) > 0);   // parts of an unapproved Extra Job Scope are not to issue yet
  if (o.noParts && (o.lines || []).length === 0) return "none";
  const allIssued = (o.lines || []).length > 0 && !toIssue && !(o.pendingQuotes > 0);       // every part is already issued and every quotation is priced: nothing is left to wait for
  if (o.linkSentAt && !o.logisticsUpdatedAt && !allIssued) return "waiting";               // Logistic & Stock has not answered yet
  if (toIssue || o.pendingQuotes > 0) return "issue";                                      // approved, but the parts are not all issued yet
  if ((o.lines || []).some((l) => l.extraStatus === "OPEN")) return "extra";               // only an Extra Job Scope the customer has not approved is left
  return (o.lines || []).length > 0 ? "done" : "progress";                                 // Completed only when every part is issued
};
const notApproved = (o) => o.approval !== "APPROVED";
const ApprovalBadge = ({ o }) => (notApproved(o)
  ? <Badge bg="warning" text="dark" className="ov-appr" title="The customer has not confirmed the estimate yet">Customer not approved yet</Badge>
  : <Badge bg="success" className="ov-appr">Customer approved</Badge>);
const STATE_TXT = { approval: "Waiting for customer approval", issue: "Waiting to issue parts", done: "Completed", extra: "Extra Job Scope awaiting approval", none: "No parts needed", waiting: "Waiting for Logistic & Stock", progress: "In progress" };

export default function OrdersTab() {
  const focusJob = Number(useSearchParams().get("job")) || null;          // a notification opens this job straight away
  const [status, setStatus] = useState(focusJob ? "all" : "action");
  const [selId, setSelId] = useState(focusJob);
  useEffect(() => { if (focusJob) { setStatus("all"); setSelId(focusJob); } }, [focusJob]);
  const [act, setAct] = useState(null);
  const [issueAllJob, setIssueAllJob] = useState(null);
  const [replaceQ, setReplaceQ] = useState(null);   // { job, quote }: the third-party quotation being replaced by an inventory item
  const [q, setQ] = useState("");
  const [runAction] = useJobPartActionMutation();
  const { data = [], isLoading, isError, refetch } = useGetSpareOrdersQuery("all", { refetchOnMountOrArgChange: true });
  const { data: allQuotes = [], refetch: refetchQuotes } = useGetSpareQuotesQuery("all", { refetchOnMountOrArgChange: true });
  const [answerQuote] = useAnswerSpareQuoteMutation();
  useEffect(() => { if (focusJob) { refetch(); refetchQuotes(); } }, [focusJob]); // eslint-disable-line react-hooks/exhaustive-deps
  // a clicked notification (even for the page we are already on) and tab re-focus force a fresh load, so new job orders appear
  useEffect(() => {
    const again = () => { setStatus("all"); refetch(); refetchQuotes(); };
    const vis = () => { if (document.visibilityState === "visible") { refetch(); refetchQuotes(); } };
    window.addEventListener("inventory-orders-refresh", again);
    document.addEventListener("visibilitychange", vis);
    return () => { window.removeEventListener("inventory-orders-refresh", again); document.removeEventListener("visibilitychange", vis); };
  }, [refetch, refetchQuotes]);

  const quotesByJob = useMemo(() => {
    const m = {};
    for (const x of allQuotes) if (x.status !== "REQUESTED") (m[x.jobId] ||= []).push(x);
    return m;
  }, [allQuotes]);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const tab = TABS.find((t) => t.k === status) || TABS[0];
    const list = data.filter((o) => tab.match(stateOf(o)));
    return s ? list.filter((o) => [o.jobNo, o.regNo, o.customerName, o.department].some((v) => String(v || "").toLowerCase().includes(s))) : list;
  }, [data, q, status]);
  // on a wide screen the first job is open by default; on a phone the list shows first
  const [wide, setWide] = useState(true);
  useEffect(() => { const f = () => setWide(window.innerWidth >= 992); f(); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);
  const sel = rows.find((o) => o.jobId === selId) || (wide && !selId ? rows[0] : null) || null;
  useEffect(() => { if (focusJob && rows.some((x) => x.jobId === focusJob)) setTimeout(() => document.getElementById(`ov-item-${focusJob}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 150); }, [focusJob, rows]);

  const reserveAll = async (job) => {
    let ok = 0, skipped = 0;
    for (const l of job.lines) {
      const left = l.qty - (l.issued - l.returned) - l.reserved;
      if (!l.partId || left <= 0 || l.extraStatus === "OPEN" || job.approval !== "APPROVED" || l.awaitingApproval) continue;   // not before the customer approves
      try { await runAction({ jobId: job.jobId, lineId: l.id, action: "reserve", qty: Math.min(left, Math.max(0, l.available)) || undefined }).unwrap(); ok += 1; } catch (_) { skipped += 1; }
    }
    Swal.fire({ icon: ok ? "success" : "info", title: ok ? `${ok} part${ok === 1 ? "" : "s"} reserved` : "Nothing could be reserved", text: skipped ? `${skipped} part${skipped === 1 ? "" : "s"} skipped (no stock available).` : undefined });
  };
  const enterPrice = async (x, jobNo) => {
    const r = await Swal.fire({
      title: `Quotation · ${jobNo}`, text: x.description, input: "number", inputLabel: "Quoted price (LKR)", inputValue: x.quotedPrice || "",
      inputAttributes: { min: 0, step: "any" }, showCancelButton: true, confirmButtonText: "Save price",
      inputValidator: (v) => (!(Number(v) > 0) ? "Enter a valid price" : undefined),
    });
    if (!r.isConfirmed) return;
    try { await answerQuote({ id: x.id, price: r.value, note: x.quotedNote || "" }).unwrap(); }
    catch (ex) { Swal.fire({ title: "Failed", text: ex?.data?.message || "Could not save the price.", icon: "error" }); }
  };

  // numbers of one job
  const calc = (o) => {
    const jq = quotesByJob[o.jobId] || [];
    let need = 0, issued = 0, reserved = 0, toIssue = 0;
    for (const l of o.lines) { const net = Math.max(0, l.issued - l.returned); need += l.qty; issued += Math.min(net, l.qty); reserved += l.reserved; toIssue += Math.max(0, l.qty - net); }
    const waitingQ = jq.filter((x) => x.status !== "QUOTED").length;
    return { jq, need, issued, reserved, toIssue, waitingQ, pct: need > 0 ? Math.round((issued / need) * 100) : 0 };
  };
  const todo = useMemo(() => ({ jobs: rows.length, quotes: rows.reduce((s, o) => s + calc(o).waitingQ, 0), parts: rows.reduce((s, o) => s + o.lines.filter((l) => l.qty - (l.issued - l.returned) > 0).length, 0) }), [rows, quotesByJob]); // eslint-disable-line react-hooks/exhaustive-deps

  const S = sel ? calc(sel) : null;
  // "Issue all" / "Reserve all" only while something is still left to issue (hidden on a completed order)
  const hasLeft = !!sel && sel.approval === "APPROVED" && sel.lines.some((l) => l.partId && l.extraStatus !== "OPEN" && !l.awaitingApproval && l.qty - Math.max(0, l.issued - l.returned) > 0);
  const next = !sel ? null
    : S.waitingQ > 0 ? { tone: "warn", icon: "mdi:tag-text-outline", text: sel.approval === "APPROVED" ? `${S.waitingQ} third-party item${S.waitingQ === 1 ? "" : "s"} to order: select the Inventory item and issue it` : `${S.waitingQ} third-party quotation${S.waitingQ === 1 ? "" : "s"} need a price` }
    : S.toIssue > 0 ? { tone: "info", icon: "mdi:package-up", text: `${sel.lines.filter((l) => l.qty - (l.issued - l.returned) > 0).length} part(s) waiting to be issued to the technician` }
    : sel.lines.length > 0 ? { tone: "ok", icon: "mdi:check-circle-outline", text: "All parts are issued. Nothing more to do here." }
    : { tone: "none", icon: "mdi:information-outline", text: "No parts on this job yet." };

  return (
    <Panel
      title={<>Spare part orders <Badge bg="secondary" pill>{rows.length}</Badge></>}
      icon="mdi:clipboard-list-outline"
    >
      <div className="ov-root">
      <div className="ov-tabs" role="tablist" aria-label="Spare part order groups">
        {TABS.map((t) => {
          const n = data.filter((o) => t.match(stateOf(o))).length;
          return (
            <button key={t.k} type="button" role="tab" aria-selected={status === t.k} title={t.hint} className={`ov-tab ${status === t.k ? "on" : ""}`} onClick={() => { setStatus(t.k); setSelId(null); }}>
              <Icon icon={t.icon} width="17" height="17" /><span>{t.label}</span><b>{n}</b>
            </button>
          );
        })}
      </div>
      <style>{`
        .ov-root { --ov-red: #111827; --ov-red-d: #000000; --ov-ink: #111827; }
        .ov-root .btn-primary { background: var(--ov-red); border-color: var(--ov-red); color: #fff; } .ov-root .btn-primary:hover, .ov-root .btn-primary:focus, .ov-root .btn-primary:active { background: var(--ov-red-d) !important; border-color: var(--ov-red-d) !important; }
        .ov-root .btn-outline-primary { color: var(--ov-red); border-color: var(--ov-red); background: #fff; } .ov-root .btn-outline-primary:hover, .ov-root .btn-outline-primary:active { background: var(--ov-red) !important; border-color: var(--ov-red) !important; color: #fff !important; }
        .ov-root .btn-outline-secondary { color: #111827; border-color: #9ca3af; } .ov-root .btn-outline-secondary:hover { background: #111827; border-color: #111827; color: #fff; }
        .ov-root .text-primary { color: var(--ov-red) !important; } .ov-root .bg-primary { background: var(--ov-ink) !important; }
        .ov-kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 14px; }
        .ov-tabs { display: flex; gap: 6px; overflow-x: auto; padding: 0 0 10px; margin-bottom: 4px; scrollbar-width: none; border-bottom: 1px solid #e5e7eb; }
        .ov-tabs::-webkit-scrollbar { display: none; }
        .ov-tab { display: inline-flex; align-items: center; gap: 7px; flex: 0 0 auto; padding: 8px 14px; border-radius: 999px; border: 1.5px solid #d6d9de; background: #fff; color: #374151; font-weight: 600; font-size: .88rem; white-space: nowrap; transition: all .15s; }
        .ov-tab b { min-width: 22px; padding: 1px 7px; border-radius: 999px; background: #eef0f3; color: #111827; font-size: .76rem; text-align: center; }
        .ov-tab:hover { border-color: #111827; }
        .ov-tab.on { background: #111827; border-color: #111827; color: #fff; box-shadow: inset 0 -3px 0 #c8102e; } .ov-tab.on b { background: #fff; color: #111827; }
        @media (max-width: 575px) { .ov-tab { padding: 7px 11px; font-size: .82rem; } .ov-tab svg { display: none; } }
        .ov-kpi { display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 12px; border: 1px solid #e5e7eb; background: #fff; }
        .ov-kpi .ic { width: 38px; height: 38px; border-radius: 10px; display: grid; place-items: center; flex: 0 0 38px; }
        .ov-kpi b { font-size: 1.25rem; line-height: 1.1; display: block; } .ov-kpi small { color: #6b7280; }
        .ov-kpi.k1 .ic { background: #111827; color: #fff; } .ov-kpi.k2 .ic { background: #e5e7eb; color: #111827; } .ov-kpi.k3 .ic { background: #e5e7eb; color: #111827; }
        .ov-split { display: grid; grid-template-columns: 330px minmax(0, 1fr); gap: 16px; align-items: start; }
        .ov-list { background: #fff; border: 1px solid #e5e7eb; border-radius: 14px; overflow: hidden; position: sticky; top: 8px; }
        .ov-search { padding: 10px; border-bottom: 1px solid #eef0f3; position: relative; } .ov-search svg { position: absolute; left: 20px; top: 19px; color: #9ca3af; }
        .ov-search input { padding-left: 32px; }
        .ov-scroll { max-height: calc(100vh - 330px); min-height: 200px; overflow-y: auto; }
        .ov-item { display: block; width: 100%; text-align: left; border: 0; border-bottom: 1px solid #f1f3f5; background: #fff; padding: 11px 14px 11px 12px; border-left: 4px solid transparent; cursor: pointer; }
        .ov-item:hover { background: #f8fafc; } .ov-item.on { background: #f3f4f6; border-left-color: #111827; }
        .ov-item .t1 { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
        .ov-plate { font-weight: 700; font-size: .74rem; letter-spacing: .04em; padding: 0 7px; border: 1.5px solid #374151; border-radius: 5px; background: #fefce8; color: #111827; }
        .ov-dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; flex: 0 0 10px; background: #94a3b8; }
        .ov-dot.progress { background: #111827; } .ov-dot.waiting { background: #f59e0b; } .ov-dot.done { background: #16a34a; } .ov-dot.approval { background: #eab308; } .ov-dot.extra { background: #eab308; } .ov-dot.issue { background: #2563eb; }
        .ov-mini { height: 5px; background: #e5e7eb; border-radius: 999px; overflow: hidden; margin-top: 7px; } .ov-mini span { display: block; height: 100%; background: #16a34a; }
        .ov-detail { background: #fff; border: 1px solid #e5e7eb; border-radius: 14px; overflow: hidden; }
        .ov-top { padding: 16px 18px; display: flex; flex-wrap: wrap; gap: 12px 24px; justify-content: space-between; align-items: center; background: linear-gradient(135deg, #111827, #1f2937); border-bottom: 4px solid #6b7280; color: #fff; }
        .ov-top .plate { font-weight: 800; letter-spacing: .06em; padding: 1px 10px; border-radius: 6px; background: #fef08a; color: #111827; border: 2px solid #111827; font-size: .95rem; }
        .ov-top small { color: #d1d5db; }
        .ov-next { display: flex; align-items: center; gap: 10px; padding: 10px 18px; font-weight: 600; }
        .ov-next.warn { background: #fef3c7; color: #92400e; } .ov-next.info { background: #e5e7eb; color: #111827; } .ov-next.ok { background: #dcfce7; color: #166534; } .ov-next.none { background: #f1f5f9; color: #475569; }
        .ov-tiles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; padding: 14px 18px 4px; }
        .ov-tile { border: 1px solid #e5e7eb; border-radius: 10px; padding: 8px 12px; background: #f8fafc; } .ov-tile small { color: #6b7280; display: block; font-size: .72rem; text-transform: uppercase; letter-spacing: .04em; } .ov-tile b { font-size: 1.05rem; }
        .ov-sec { padding: 12px 18px 16px; }
        .ov-h { display: flex; align-items: center; gap: 8px; font-weight: 700; margin: 6px 0 10px; } .ov-h .cnt { background: #111827; color: #fff; border-radius: 999px; padding: 0 9px; font-size: .78rem; }
        .ov-back { display: none; }
        .pr-group { font-weight: 700; font-size: .78rem; text-transform: uppercase; letter-spacing: .04em; color: #475569; margin: 4px 0 6px; } .pr-group.extra { color: #b45309; }
        .pr-box { border-radius: 10px; padding: 8px; margin-bottom: 10px; background: #f8fafc; border: 1px solid #e5e7eb; } .pr-box.extra { background: #fffbeb; border-color: #fcd34d; }
        .pr-row { display: grid; grid-template-columns: minmax(160px, 2fr) minmax(170px, 2fr) minmax(120px, 1fr) 80px auto; gap: 8px 14px; align-items: center; background: #fff; border: 1px solid #e5e7eb; border-left: 5px solid #94a3b8; border-radius: 10px; padding: 10px 12px; margin-bottom: 8px; }
        .pr-box .pr-row:last-child { margin-bottom: 0; }
        .pr-row.tone-green { border-left-color: #16a34a; } .pr-row.tone-blue { border-left-color: #111827; } .pr-row.tone-red { border-left-color: #f59e0b; }
        .pr-name { font-weight: 600; overflow-wrap: anywhere; } .pr-sub { font-size: .76rem; color: #6b7280; }
        .pr-bar { height: 8px; background: #e5e7eb; border-radius: 999px; overflow: hidden; display: flex; } .pr-iss { background: #16a34a; } .pr-res { background: #111827; }
        .pr-nums { font-size: .8rem; margin-top: 4px; color: #374151; }
        .pr-pill { display: inline-block; white-space: nowrap; font-size: .74rem; font-weight: 600; padding: 2px 10px; border-radius: 999px; background: #f1f5f9; color: #475569; }
        .pr-pill.green { background: #dcfce7; color: #166534; } .pr-pill.blue { background: #e5e7eb; color: #111827; } .pr-pill.red { background: #fef3c7; color: #92400e; }
        .pr-act { text-align: right; }
        .tb-ic { display: inline-grid; place-items: center; width: 24px; height: 24px; margin-left: 4px; vertical-align: middle; border: 1px solid #cbd5e1; border-radius: 50%; background: #fff; color: #0f172a; padding: 0; } .tb-ic:hover { background: #0f172a; color: #fff; border-color: #0f172a; }
        .pr-row.tone-wait { border-left-color: #eab308; } .pr-pill.wait { background: #fef9c3; color: #854d0e; }
        .pr-note { grid-column: 1 / -1; display: flex; align-items: center; gap: 6px; font-size: .78rem; color: #6b7280; border-top: 1px dashed #e5e7eb; padding-top: 6px; }
        .ov-q { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 10px 12px; border: 1px solid #d1d5db; border-left: 5px solid #111827; border-radius: 10px; background: #f9fafb; margin-bottom: 8px; } .ov-q.waiting { border-color: #fde68a; border-left-color: #f59e0b; background: #fffbeb; }
        .so-actions { white-space: nowrap; } .so-more::after { display: none !important; } .so-mi { display: flex !important; align-items: center; gap: 10px; white-space: nowrap; padding: 8px 14px; } .so-mi-i { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; flex: 0 0 20px; } .dropdown-menu { z-index: 1080; }
        @media (max-width: 991.98px) {
          .ov-split { grid-template-columns: 1fr; } .ov-list { position: static; } .ov-scroll { max-height: none; }
          .ov-split.has-sel .ov-list { display: none; } .ov-split:not(.has-sel) .ov-detail { display: none; } .ov-back { display: inline-flex; }
          .ov-tiles { grid-template-columns: 1fr 1fr; } .ov-sec, .ov-tiles { padding-left: 12px; padding-right: 12px; }
          .pr-row { grid-template-columns: 1fr 1fr; } .pr-main, .pr-qty { grid-column: 1 / -1; } .pr-act { text-align: left; } .pr-price { text-align: right; }
        }
        @media (max-width: 575.98px) { .ov-kpis { grid-template-columns: 1fr; } }
      `}</style>

      {isLoading ? <Loader /> : isError ? (
        <Alert variant="danger" className="d-flex justify-content-between align-items-center"><span>Failed to load orders.</span><Button size="sm" variant="outline-danger" onClick={refetch}>Retry</Button></Alert>
      ) : (
        <>
          <div className="ov-kpis">
            <div className="ov-kpi k1"><span className="ic"><Icon icon="mdi:car-wrench" width="22" height="22" /></span><div><b>{todo.jobs}</b><small>Jobs in this list</small></div></div>
            <div className="ov-kpi k2"><span className="ic"><Icon icon="mdi:package-up" width="22" height="22" /></span><div><b>{todo.parts}</b><small>Parts still to issue</small></div></div>
            <div className="ov-kpi k3"><span className="ic"><Icon icon="mdi:tag-text-outline" width="22" height="22" /></span><div><b>{todo.quotes}</b><small>Quotations to answer</small></div></div>
          </div>

          <div className={`ov-split ${sel ? "has-sel" : ""}`}>
            {/* ---- job list ---- */}
            <div className="ov-list">
              <div className="ov-search">
                <Icon icon="mdi:magnify" width="18" height="18" />
                <FormControl size="sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search job, vehicle, customer" />
              </div>
              <div className="ov-scroll">
                {rows.length === 0 ? <div className="p-4"><Empty text={q ? "No orders match your search" : "No spare part orders here"} icon="mdi:clipboard-text-outline" /></div> : rows.map((o) => {
                  const st = stateOf(o), c = calc(o);
                  return (
                    <button type="button" key={o.jobId} id={`ov-item-${o.jobId}`} className={`ov-item ${sel?.jobId === o.jobId ? "on" : ""}`} onClick={() => setSelId(o.jobId)}>
                      <div className="t1"><span className="fw-bold">{o.jobNo}</span><span className="ov-plate">{o.regNo || "-"}</span></div>
                      <div className="small text-truncate mt-1">{o.customerName || "-"}</div>
                      <div className="d-flex align-items-center gap-2 mt-1 small text-muted"><span className={`ov-dot ${st}`} /><span className="text-truncate">{STATE_TXT[st]}</span>
                        {c.waitingQ > 0 && <Badge bg="dark" pill className="ms-auto">{c.waitingQ} quote{c.waitingQ === 1 ? "" : "s"}</Badge>}</div>
                      <div className="mt-1"><ApprovalBadge o={o} /></div>
                      {c.need > 0 && <div className="ov-mini" title={`${c.issued} of ${c.need} issued`}><span style={{ width: `${c.pct}%` }} /></div>}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ---- selected job ---- */}
            {sel && (
              <div className="ov-detail">
                <div className="ov-top">
                  <div>
                    <Button size="sm" variant="light" className="ov-back align-items-center gap-1 mb-2" onClick={() => setSelId(null) || setWide(false)}><Icon icon="mdi:arrow-left" width="16" height="16" /> All jobs</Button>
                    <div className="d-flex align-items-center gap-3 flex-wrap"><span className="fs-5 fw-bold">{sel.jobNo}</span><span className="plate">{sel.regNo || "-"}</span></div>
                    <small>{sel.customerName || "-"} · {sel.department || "-"}</small>
                  </div>
                  <div className="text-end"><StatusBadge status={STATE_TXT[stateOf(sel)]} /><div className="mt-1"><ApprovalBadge o={sel} /></div><div className="mt-1 small" style={{ color: "#d1d5db" }}>Quoted total <b className="text-white">LKR {money(sel.total)}</b></div></div>
                </div>
                <div className={`ov-next ${next.tone}`}><Icon icon={next.icon} width="22" height="22" /> {next.text}</div>
                <div className="ov-tiles">
                  <div className="ov-tile"><small>Parts</small><b>{sel.lines.length}</b></div>
                  <div className="ov-tile"><small>Reserved</small><b>{qtyFmt(S.reserved)}</b></div>
                  <div className="ov-tile"><small>Issued</small><b>{qtyFmt(S.issued)} / {qtyFmt(S.need)}</b></div>
                  <div className="ov-tile"><small>Issued value</small><b>LKR {money(sel.issuedValue)}</b></div>
                </div>

                <div className="ov-sec">
                  <div className="ov-h"><Icon icon="mdi:cog-transfer-outline" width="20" height="20" className="text-primary" /> Spare parts <span className="cnt">{sel.lines.length}</span>
                    {hasLeft && <Button size="sm" variant="primary" className="ms-auto d-inline-flex align-items-center gap-1" onClick={() => setIssueAllJob(sel)}><Icon icon="mdi:package-up" width="16" height="16" /> Issue all</Button>}
                    {hasLeft && <Button size="sm" variant="outline-primary" className="d-inline-flex align-items-center gap-1" onClick={() => reserveAll(sel)}><Icon icon="mdi:lock-outline" width="16" height="16" /> Reserve all available</Button>}</div>
                  {sel.lines.length === 0 ? <div className="text-muted small">No parts added yet.</div> : (
                    [...new Set(sel.lines.map((l) => l.extraSeq || 0))].sort((x, y) => x - y).map((seq) => (
                      <div key={seq} className={`pr-box ${seq ? "extra" : ""}`}>
                        {(seq > 0 || sel.lines.some((l) => l.extraSeq)) && <div className={`pr-group ${seq ? "extra" : ""}`}>{seq ? `Extra Job Scope #${seq}` : "Main job"}</div>}
                        {sel.lines.filter((l) => (l.extraSeq || 0) === seq).map((l) => <PartRow key={l.id} o={sel} l={l} onAct={setAct} />)}
                      </div>
                    ))
                  )}
                  {sel.lines.length > 0 && <div className="text-end small mt-2">Issued parts value (goes to the invoice): <strong>LKR {money(sel.issuedValue)}</strong></div>}

                  {S.jq.length > 0 && (
                    <>
                      <div className="ov-h mt-4"><Icon icon="mdi:storefront-outline" width="20" height="20" style={{ color: "#111827" }} /> Third-party quotations <span className="cnt" style={{ background: "#111827", color: "#fff" }}>{S.jq.length}</span></div>
                      {S.jq.map((x) => (
                        <div key={x.id} className={`ov-q ${x.status === "QUOTED" ? "" : "waiting"}`}>
                          {x.photoUrl ? <a href={x.photoUrl} target="_blank" rel="noreferrer"><img src={x.photoUrl} alt="Part" className="rounded" style={{ width: 52, height: 52, objectFit: "cover" }} /></a> : <Icon icon="mdi:image-off-outline" width="36" height="36" className="text-muted" />}
                          <div className="flex-grow-1" style={{ minWidth: 170 }}>
                            <div>{x.description} <Badge bg="light" text="dark" className="ms-1 border">Qty {x.qty ?? 1}</Badge>{x.extraSeq ? <Badge bg="warning" text="dark" className="ms-2">Extra #{x.extraSeq}</Badge> : null}{x.extraStatus === "OPEN" ? <Badge bg="light" text="dark" className="ms-2 border" title="Price it so the estimate can be made. It is issued only after the customer approves.">For the estimate · not approved yet</Badge> : null}</div>
                            <small className="text-muted">Requested {when(x.createdAt)}{x.quotedNote ? ` · ${x.quotedNote}` : ""}</small>
                          </div>
                          {/* customer approved (and not an unapproved Extra Job Scope): the item is ordered and received into the Inventory, so it is issued by choosing that item; before that only the price is entered */}
                          {sel.approval === "APPROVED" && x.extraStatus !== "OPEN" ? (
                            <>
                              <div className="text-end"><StatusBadge status="To issue" />{x.quotedPrice != null && <div className="fw-bold text-success mt-1">LKR {money(x.quotedPrice)}</div>}</div>
                              <Button size="sm" variant="primary" className="d-inline-flex align-items-center gap-1 text-nowrap" onClick={() => setReplaceQ({ job: sel, quote: x })}><Icon icon="mdi:package-up" width="15" height="15" /> Issue</Button>
                            </>
                          ) : (
                            <>
                              <div className="text-end"><StatusBadge status={x.status === "QUOTED" ? "Quoted" : "Waiting for price"} />{x.quotedPrice != null && <div className="fw-bold text-success mt-1">LKR {money(x.quotedPrice)}</div>}</div>
                              <Button size="sm" variant={x.status === "QUOTED" ? "outline-success" : "warning"} onClick={() => enterPrice(x, sel.jobNo)}>{x.status === "QUOTED" ? "Change price" : "Enter price"}</Button>
                            </>
                          )}
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </>
      )}
      </div>
      {issueAllJob && <IssueAllModal job={sel && sel.jobId === issueAllJob.jobId ? sel : issueAllJob} onClose={() => setIssueAllJob(null)} />}
      {replaceQ && <ReplaceQuoteModal job={replaceQ.job} quote={replaceQ.quote} onClose={() => setReplaceQ(null)} onDone={(line) => { const job = replaceQ.job; setReplaceQ(null); refetch(); refetchQuotes(); setAct({ job, line, action: "issue" }); }} />}
      {act && act.action === "replace" && <ReplaceLineModal job={act.job} line={act.line} onClose={() => setAct(null)} onDone={() => { setAct(null); refetch(); }} />}
      {act && act.action !== "replace" && <LineActionModal job={act.job} line={act.line} action={act.action} onClose={() => setAct(null)} />}
    </Panel>
  );
}