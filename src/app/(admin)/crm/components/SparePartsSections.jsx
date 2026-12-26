"use client";

import { useEffect, useRef, useState } from "react";
import { Alert, Badge, Button, Collapse, Form, FormControl, FormSelect, Modal, Spinner, Table } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import {
  useAddSpareOptionMutation,
  useAddSparePartItemMutation,
  useAddSpareQuoteMutation,
  useGetSparePartsQuery,
  useRemoveSparePartItemMutation,
  useRemoveSpareQuoteMutation,
  useSendSparePartsLinkMutation,
  useSetSparePartsHeaderMutation,
  useUpdateSparePartItemMutation,
} from "@/store/features/apiSlice";
import { useSearchSpareLimitedQuery } from "./sparePartsSearchApi";
import { useSetPartWarrantyMutation, useSetPartLineMarkupMutation } from "./inspectionQtyApi";

// Spare Part Review & Order (all departments that use it)
// Props: jobId, readOnly?, section? ("parts" | "quotes" | "all": the other part stays mounted but hidden, so the typed text is kept)
const UPLOAD_URL = `${process.env.NEXT_PUBLIC_BASE_URL}/file/upload`;
const URL_FIX = ["https://i4i4.fra.idrivee2-52.com", "https://d8y1.c2.e2-9.dev"];
const letter = (n) => String.fromCharCode(97 + (n % 26));
const money = (n) => `Rs. ${Number(n || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const STOCK_BADGE = { IN_STOCK: ["success", "In stock"], OUT_OF_STOCK: ["danger", "Out of stock"], UNKNOWN: ["secondary", "Not checked"] };
const QUOTE_BADGE = { REQUESTED: ["secondary", "Requested"], SENT: ["info", "Sent to Logistic & Stock"], QUOTED: ["success", "Quoted"] };
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// Search the Item master (Inventory & Spare Parts) by item name, SKU, part no / OEM no, barcode or brand.
// Nothing is listed until the user types. The database returns the first 10 matches ("Show more" loads 10 more).
// Clicking a result adds the part to the requirement list straight away.
const TYPED_ROWS = 10, MORE_ROWS = 10;
function ItemSearch({ onAdd, disabled }) {
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [limit, setLimit] = useState(TYPED_ROWS);
  const [added, setAdded] = useState(null);   // id of the part just added (shows a tick for a moment)
  const inputRef = useRef(null);
  useEffect(() => { const t = setTimeout(() => setDq(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => { setLimit(TYPED_ROWS); }, [dq]);
  const typed = dq.length > 0;
  const { data = [], isFetching } = useSearchSpareLimitedQuery({ q: dq, limit }, { skip: !typed });
  const hasMore = typed && data.length >= limit && limit < 50;
  const pick = async (p) => {
    if (disabled) return;
    setAdded(p.id);
    await onAdd(p);
    setQ(""); // clear the search box (and close the result list) so the next part can be searched straight away
    setTimeout(() => setAdded((cur) => (cur === p.id ? null : cur)), 1500);
  };
  return (
    <div className="mb-2">
      <style>{`
        .is-search-ph::placeholder{color:#6b7280 !important;opacity:1 !important;font-style:normal}
        .is-group { display: flex; align-items: stretch; background: #fff; border: 2px solid #ced4da; border-radius: 12px; overflow: hidden; transition: border-color .15s, box-shadow .15s; }
        .sp-add .is-group { border-color: #94a3b8; }
        .is-group:focus-within { border-color: #8f0b0b !important; box-shadow: 0 0 0 4px rgba(143,11,11,.15); }
        .is-group > * { border: 0 !important; border-radius: 0 !important; box-shadow: none !important; background: #fff; min-height: 50px; display: flex; align-items: center; }
        .is-group .is-ic { padding: 0 8px 0 14px; color: #8f0b0b; cursor: text; }
        .is-group .form-control { flex: 1 1 auto; min-width: 0; font-size: 1rem; padding-left: 4px; }
        .is-group .btn { padding: 0 14px; color: #6b7280; }
        .is-group .btn:hover { color: #8f0b0b; background: #fdf2f2; }
        .is-group .is-spin { padding: 0 14px; }
      `}</style>
      <div className="is-group">
        <span className="is-ic" onMouseDown={(e) => { e.preventDefault(); inputRef.current?.focus(); }}><Icon icon="mdi:magnify" width="22" height="22" /></span>
        <FormControl ref={inputRef} className="is-search-ph" autoComplete="off" disabled={disabled} placeholder="Type item name, SKU, part no, OEM no, barcode or brand to search..." value={q} onChange={(e) => setQ(e.target.value)} />
        {q && <Button variant="light" aria-label="Clear" onMouseDown={(e) => e.preventDefault()} onClick={() => { setQ(""); inputRef.current?.focus(); }}><Icon icon="mdi:close" width="18" height="18" /></Button>}
        {isFetching && <span className="is-spin"><Spinner size="sm" /></span>}
      </div>
      {typed && (
        <div className="border rounded-3 mt-1 bg-white overflow-hidden shadow-sm" style={{ maxHeight: 300, overflowY: "auto" }}>
          {!isFetching && data.length === 0 && <div className="small text-muted p-3">No spare part found for "{dq}". Add it to the Item master (Inventory &amp; Spare Parts), or add it manually below.</div>}
          {data.map((p) => (
            <button key={p.id} type="button" disabled={disabled} onClick={() => pick(p)} className={`d-flex align-items-center gap-2 w-100 text-start border-0 border-bottom px-3 py-2 ${added === p.id ? "bg-success-subtle" : "bg-white"}`}>
              <span
                role="img" aria-label="Item photo" title={p.imageUrl ? "Click the photo to enlarge" : "No photo"}
                onClick={(e) => { e.stopPropagation(); if (p.imageUrl) Swal.fire({ title: p.name, imageUrl: p.imageUrl, imageAlt: p.name, imageWidth: 420, showConfirmButton: false, showCloseButton: true }); }}
                style={{ width: 48, height: 48, flex: "0 0 48px", borderRadius: 8, border: "1px solid #e2e8f0", background: "#f1f5f9", overflow: "hidden", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: p.imageUrl ? "zoom-in" : "default" }}
              >
                {p.imageUrl
                  ? <img src={p.imageUrl} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  : <Icon icon="mdi:image-off-outline" width="22" height="22" style={{ color: "#94a3b8" }} />}
              </span>
              <div className="flex-grow-1">
                <div className="fw-semibold">{p.name}</div>
                <div className="small text-muted">{[p.sku && `SKU ${p.sku}`, p.partNo, p.brand, p.quality].filter(Boolean).join(" · ") || "-"}</div>
              </div>
              <div className="text-end">
                <div className="fw-semibold">{money(p.price)}</div>
                <Badge bg={p.stockQty > 0 ? "success" : "danger"}>{p.stockQty > 0 ? `${p.stockQty} in stock` : "Out of stock"}</Badge>
              </div>
              {added === p.id && <Icon icon="mdi:check-circle" width="22" height="22" className="text-success flex-shrink-0" />}
            </button>
          ))}
          {hasMore && (
            <button type="button" className="btn btn-link btn-sm w-100 text-decoration-none" disabled={isFetching} onClick={() => setLimit((l) => l + MORE_ROWS)}>
              <Icon icon="mdi:chevron-down" width="18" height="18" /> Show more
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// One section card (same look as the Vehicle Job Inspection tabs): icon badge, title, hint / summary and a done tick.
// A card without children (the Total card) is just a header.
function Card({ title, hint, right, children, icon = "mdi:clipboard-text-outline", summary, done, anchor, optional }) {
  const hasBody = children !== undefined && children !== null;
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
      {hasBody && <div className="vj-card-b">{children}</div>}
    </div>
  );
}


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

// The spare part sections (Spare Parts Requirement, Request quotation from third parties),
// used inside the Vehicle Job Inspection window so that there is no separate Spare Part Review & Order window.
export default function SparePartsSections({ jobId, readOnly: lockedByParent, markupPercent = 0, showAdjDetails = false, warrantyOn = false, adjustment = null, section = "all" }) {
  // price adjustment (markup %) of the job: added to the unit price of EACH part / quotation line
  const pct = Number(markupPercent) || 0;
  // the % is added to the UNIT PRICE of each line, so the line total = qty x (unit price + %)
  const adjUnit = (u, own) => Math.round((Number(u) || 0) * (100 + (own != null ? Number(own) : pct))) / 100; // own = the part's individual % (null = follow the job spare %)
  const lineAdj = (q, u, own) => Math.round((Number(q) || 0) * (adjUnit(u, own) - (Number(u) || 0)) * 100) / 100;
  const linePct = (i) => (i?.markupPercent != null ? Number(i.markupPercent) : pct);
  const { data, isLoading, isError, error: loadError, refetch, isFetching } = useGetSparePartsQuery(jobId, { skip: !jobId, refetchOnMountOrArgChange: true });
  const [addItem, { isLoading: adding }] = useAddSparePartItemMutation();
  const [updateItem] = useUpdateSparePartItemMutation();
  const [removeItem] = useRemoveSparePartItemMutation();
  const [addQuote, { isLoading: quoting }] = useAddSpareQuoteMutation();
  const [removeQuote] = useRemoveSpareQuoteMutation();
  const [sendLink, { isLoading: linking }] = useSendSparePartsLinkMutation();
  const [setHeader] = useSetSparePartsHeaderMutation();
  const [setPartWarranty] = useSetPartWarrantyMutation();
  const [setLineMarkup] = useSetPartLineMarkupMutation();
  const changeLinePct = async (i, v) => { try { await setLineMarkup({ jobId, itemId: i.id, percent: v === "same" ? null : Number(v) }).unwrap(); } catch (ex) { fail(ex, "Could not change the price adjustment of this part."); } };
  // "Warranty available? Yes": a line marked as a warranty claim is shown as "Warranty claim" and is not charged
  const claimed = (x) => Boolean(warrantyOn && x?.warrantyClaim);
  const toggleClaim = async (i, claim) => { try { await setPartWarranty({ jobId, itemId: i.id, claim }).unwrap(); } catch (ex) { fail(ex, "Could not change the warranty claim."); } };
  const [addOption] = useAddSpareOptionMutation();

  const [showManual, setShowManual] = useState(false);
  const [manual, setManual] = useState({ name: "", brand: "", quality: "", qty: "1", unitPrice: "" });
  const [quote, setQuote] = useState({ description: "", qty: "1", photoUrl: "", photoName: "" });
  const [uploading, setUploading] = useState(false);
  const [showPrev, setShowPrev] = useState(true);
  const setError = (m) => { if (m) Swal.fire({ title: "Please check", text: m, icon: "error", confirmButtonText: "OK", confirmButtonColor: "#111" }); };
  const photoRef = useRef(null);

  const fail = (ex, fb) => Swal.fire({ title: "Failed", text: ex?.data?.message || ex?.message || fb, icon: "error" });
  const job = data?.job;
  const readOnly = Boolean(data && !data.canRecord) || Boolean(lockedByParent);
  const qualities = data?.options?.qualities || [];
  const brands = data?.options?.brands || [];
  useEffect(() => { if (data && !manual.quality && qualities.length) setManual((m) => ({ ...m, quality: qualities[0] })); }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const addFromCatalog = async (p) => { try { await addItem({ jobId, partId: p.id, qty: 1 }).unwrap(); } catch (ex) { fail(ex, "Could not add the spare part."); } };
  const addManual = async () => {
    setError("");
    if (!manual.name.trim()) return setError("Enter the spare part name.");
    try { await addItem({ jobId, ...manual, qty: Number(manual.qty || 1), unitPrice: Number(manual.unitPrice || 0) }).unwrap(); setManual({ ...manual, name: "", unitPrice: "", qty: "1" }); } catch (ex) { fail(ex, "Could not add the spare part."); }
  };
  // Live (unsaved) qty / price typed in the table, so the line total updates while typing.
  const [live, setLive] = useState({});
  const setLiveField = (id, field, value) => setLive((m) => ({ ...m, [id]: { ...m[id], [field]: value } }));
  const numOf = (i, field) => { const v = live[i.id]?.[field]; return v === undefined || v === "" ? (v === "" ? 0 : i[field]) : Number(v); };
  const commit = async (i, field) => {
    const v = live[i.id]?.[field];
    if (v === undefined) return;
    const n = Number(v);
    const ok = Number.isFinite(n) && n !== i[field] && (field !== "qty" || (n > 0 && (i.decimalQty === false ? Number.isInteger(n) : true)));
    if (ok) await patch(i, { [field]: n });
    setLive((m) => { const x = { ...m }; if (x[i.id]) { x[i.id] = { ...x[i.id] }; delete x[i.id][field]; } return x; });
  };
  const patch = async (it, change) => { try { await updateItem({ jobId, itemId: it.id, ...change }).unwrap(); } catch (ex) { fail(ex, "Could not save the change."); } };
  const remove = async (it) => {
    const ok = await Swal.fire({ title: "Remove this spare part?", text: it.name, icon: "warning", showCancelButton: true, confirmButtonText: "Remove" });
    if (ok.isConfirmed) try { await removeItem({ jobId, itemId: it.id }).unwrap(); } catch (ex) { fail(ex, "Could not remove it."); }
  };
  const newOption = async (kind) => {
    const r = await Swal.fire({ title: kind === "BRAND" ? "Add a brand" : "Add a quality", input: "text", inputPlaceholder: kind === "BRAND" ? "e.g. Korea" : "e.g. Used", showCancelButton: true, confirmButtonText: "Add", inputValidator: (v) => (!v?.trim() ? "Enter a name" : undefined) });
    if (r.isConfirmed) try { await addOption({ kind, name: r.value.trim() }).unwrap(); } catch (ex) { fail(ex, "Could not add the option."); }
  };

  // third-party quotation: item photo + description
  const onPhoto = async (e) => {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f) return;
    if (f.size > 15 * 1024 * 1024) return Swal.fire({ title: "File too large", text: "Max 15 MB.", icon: "warning" });
    setUploading(true);
    try {
      const fd = new FormData(); fd.append("file", f);
      const res = await fetch(UPLOAD_URL, { method: "POST", body: fd });
      const up = await res.json().catch(() => ({}));
      if (!res.ok || !up.fileUrl) throw new Error(up.message || `Upload failed (${res.status})`);
      setQuote((q) => ({ ...q, photoUrl: URL_FIX[0] ? up.fileUrl.replace(URL_FIX[0], URL_FIX[1]) : up.fileUrl, photoName: f.name }));
    } catch (ex) { fail(ex, "Upload failed"); } finally { setUploading(false); }
  };
  const addQuoteReq = async () => {
    setError("");
    if (!quote.description.trim()) return setError("Add a description of the item.");
    const qn = Number(quote.qty || 1);
    if (!(qn > 0)) return setError("Enter a valid quantity.");
    try { await addQuote({ jobId, photoUrl: quote.photoUrl || undefined, description: quote.description.trim(), qty: qn }).unwrap(); setQuote({ description: "", qty: "1", photoUrl: "", photoName: "" }); } catch (ex) { fail(ex, "Could not add the request."); }
  };

  // a quotation request can be removed at any stage; one that Inventory already has (or has quoted) asks first
  const dropQuote = async (q) => {
    if (q.status !== "REQUESTED") {
      const ok = await Swal.fire({ title: "Remove this request?", text: q.status === "QUOTED" ? "Inventory & Spare Parts already quoted this item. It will be removed from the job and from their list." : "It was already sent to Logistic & Stock. It will be removed from the job and from their list.", icon: "warning", showCancelButton: true, confirmButtonText: "Yes, remove", confirmButtonColor: "#111" });
      if (!ok.isConfirmed) return;
    }
    try { await removeQuote({ jobId, quoteId: q.id }).unwrap(); } catch (ex) { fail(ex, "Could not remove the request."); }
  };

  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // a quotation request that was typed but not added (the "Add request" button was not pressed) would be missing from what is sent
  const draftQuote = () => (quote.description.trim() || quote.photoUrl ? quote : null);
  const warnDraftQuote = async () => {
    const q = draftQuote();
    if (!q) return false;
    await Swal.fire({
      title: "Press \"Add request\" first",
      html: `<div style="font-size:.95rem">You typed a quotation request${q.description.trim() ? ` (<b>${esc(q.description.trim().slice(0, 80))}</b>)` : ""} but did not add it, so it is <b>not</b> in the list.<br/>Press <b>Add request</b> to add it (or clear the box), then send.</div>`,
      icon: "warning", confirmButtonText: "OK",
    });
    return true;
  };

  // "Upload to ERP System" + link to the Inventory & Spare Parts
  const send = async () => {
    if (await warnDraftQuote()) return;
    try {
      await sendLink(jobId).unwrap();
      await Swal.fire({
        title: "Sent to Inventory & Spare Parts",
        html: `<div class="text-muted" style="font-size:.9rem">The spare parts and the quotation requests are now in <strong>Inventory &amp; Spare Parts &rarr; Job Orders &rarr; Spare part orders</strong>.</div>`,
        icon: "success",
      });
    } catch (ex) { fail(ex, "Could not upload to the ERP."); }
  };

  const partsGross = data ? data.items.filter((i) => !claimed(i)).reduce((sum, i) => sum + numOf(i, "qty") * adjUnit(numOf(i, "unitPrice"), i.markupPercent), 0) : 0;
  if (isLoading) return <div className="text-center py-3"><Spinner size="sm" /></div>;
  if (isError || !data) {   // a department without spare parts (or a load problem): say why instead of showing a blank tab
    return (
      <div className="vj-card">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <Icon icon="mdi:information-outline" width="22" height="22" style={{ color: "#8f0b0b" }} />
          <div className="me-auto"><b>{loadError?.data?.message || "Could not load the spare parts."}</b><div className="small text-muted">{loadError?.status ? `Server answer: ${loadError.status}` : "Check the connection and try again."}</div></div>
          <Button size="sm" variant="outline-secondary" onClick={refetch}><Icon icon="mdi:refresh" width="16" height="16" /> Try again</Button>
        </div>
      </div>
    );
  }
  return (
    <>
              <div style={{ display: section === "quotes" ? "none" : "block" }}>
              {/* Requirement list */}
              <Card optional title="Spare Parts Requirement" icon="mdi:cog-transfer-outline" color="#ea580c" done={data.items.length > 0} summary={`${data.items.length} part(s) · ${money(partsGross)}${pct > 0 ? ` (incl. +${pct}%)` : ""}`} 
                right={<span className="sp-total"><small>Total</small><b>{money(partsGross)}</b></span>}>
                <style>{`
                  .sp-total { display: inline-flex; flex-direction: column; align-items: flex-end; line-height: 1.15; padding: 6px 14px; border-radius: 12px; background: #8f0b0b; color: #fff; }
                  .sp-total small { font-size: .66rem; letter-spacing: .1em; text-transform: uppercase; opacity: .8; font-weight: 700; }
                  .sp-total b { font-size: 1.05rem; font-variant-numeric: tabular-nums; }
                  .sp-add { background: #eef2f7; border: 1.5px solid #cbd5e1; border-radius: 14px; padding: 16px; margin-bottom: 16px; }
                  .sp-add-h { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 4px; }
                  .sp-add-ic { width: 34px; height: 34px; border-radius: 10px; background: #8f0b0b; color: #fff; display: grid; place-items: center; flex: none; }
                  .sp-add-t { font-weight: 700; font-size: 1.05rem; color: #1f2937; }
                  .sp-add-s { color: #4b5563; font-size: .86rem; margin: 0 0 12px 44px; }
                  .sp-empty { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 22px 12px; color: #9ca3af; text-align: center; }
                  .sp-empty b { color: #6b7280; font-size: .95rem; } .sp-empty span { font-size: .82rem; }
                  @media (max-width: 575.98px) { .sp-add { padding: 12px; } .sp-add-s { margin-left: 0; } }
                `}</style>
                {!readOnly && (
                  <div className="sp-add">
                    <div className="sp-add-h">
                      <span className="sp-add-ic"><Icon icon="mdi:plus" width="22" height="22" /></span>
                      <span className="sp-add-t me-auto">Add item</span>
                      <Button size="sm" variant={showManual ? "secondary" : "outline-secondary"} onClick={() => setShowManual((v) => !v)}>
                        <Icon icon={showManual ? "mdi:close" : "mdi:pencil-plus-outline"} width="16" height="16" /> {showManual ? "Hide manual form" : "Add item manually"}
                      </Button>
                    </div>
                    <p className="sp-add-s">Search the item master and click an item to add it. If the stock is not available, update the price manually. Can't find it? Use "Add item manually".</p>
                    <ItemSearch onAdd={addFromCatalog} disabled={adding} />
                  </div>
                )}
                <Table size="sm" responsive className="align-middle mb-2">
                  <thead><tr><th /><th>Spare part</th><th style={{ width: 130 }}>Brand</th><th>Quality</th><th style={{ width: 70 }}>Qty</th><th className="text-end" style={{ width: 150 }}>Price (Rs.)</th><th className="text-end">Total</th><th /></tr></thead>
                  <tbody>
                    {data.items.length === 0 && <tr><td colSpan={8}><div className="sp-empty"><Icon icon="mdi:cog-transfer-outline" width="30" height="30" /><b>No spare parts added yet</b><span>{readOnly ? "Nothing was recorded." : "Search above and click a part to add it."}</span></div></td></tr>}
                    {data.items.map((i, n) => {
                      const [sv, st] = STOCK_BADGE[i.stockStatus];
                      return (
                        <tr key={`${i.id}-${i.brand}`} className={i.stockStatus === "OUT_OF_STOCK" ? "table-warning" : ""}>
                          <td className="text-muted">{letter(n)}.</td>
                          <td>{i.name}<div><Badge bg={sv}>{st}</Badge> {!i.partId && <Badge bg="dark">Manual entry</Badge>} {i.priceSource === "MANUAL" && <Badge bg="warning" text="dark">Manual price</Badge>} {i.priceSource === "LOGISTICS" && <Badge bg="info">Updated by Logistic &amp; Stock</Badge>}</div>{i.stockStatus === "OUT_OF_STOCK" && <div className="small text-danger">Stock not available · update the price manually</div>}
                            {warrantyOn && <div><ClaimPill on={Boolean(i.warrantyClaim)} disabled={readOnly} onChange={(v) => toggleClaim(i, v)} /></div>}</td>
                          <td className="small">{i.brand || "-"}</td>
                          <td className="small">{i.quality || "-"}</td>
                          <td><FormControl size="sm" type="number" min={i.decimalQty === false ? "1" : "0.01"} step={i.decimalQty === false ? "1" : "0.01"} disabled={readOnly} value={live[i.id]?.qty ?? i.qty} onChange={(e) => setLiveField(i.id, "qty", e.target.value)} onBlur={() => commit(i, "qty")} />{i.unit && i.decimalQty !== false && <div className="small text-muted text-center">{i.unit}</div>}</td>
                          <td className="text-end text-nowrap">
                            <div className={claimed(i) ? "text-muted text-decoration-line-through" : "fw-semibold"}>{money(adjUnit(i.unitPrice, i.markupPercent))}</div>
                            {!claimed(i) && (!readOnly || i.markupPercent != null) && (
                              <select className="form-select form-select-sm ms-auto mt-1" style={{ fontSize: ".72rem", padding: "1px 22px 1px 6px", minHeight: 26, width: "auto", maxWidth: 130 }} aria-label="Price adjustment of this part" disabled={readOnly}
                                value={i.markupPercent != null ? String(Number(i.markupPercent)) : "same"} onChange={(e) => changeLinePct(i, e.target.value)}>
                                <option value="same">Job % ({pct === 0 ? "None" : `+${pct}%`})</option>
                                {[...new Set([...(data?.markupOptions || [0, 2, 5, 8, 10, 12]), ...(i.markupPercent != null ? [Number(i.markupPercent)] : [])])].sort((a, b) => a - b).map((p) => <option key={p} value={String(p)}>{p === 0 ? "None" : `+${p}%`}</option>)}
                              </select>)}
                            {linePct(i) > 0 && showAdjDetails && !claimed(i) && (<>
                              <div className="small text-muted">Actual: {money(i.unitPrice)}</div>
                              <div className="small text-success">+{money(adjUnit(i.unitPrice, i.markupPercent) - i.unitPrice)} ({linePct(i)}%)</div>
                            </>)}
                          </td>
                          <td className="text-end">{claimed(i) ? <Badge bg="success">Warranty claim</Badge> : money(numOf(i, "qty") * adjUnit(numOf(i, "unitPrice"), i.markupPercent))}{linePct(i) > 0 && showAdjDetails && !claimed(i) && <div className="small text-success text-nowrap">+{money(lineAdj(numOf(i, "qty"), numOf(i, "unitPrice"), i.markupPercent))} increase</div>}</td>
                          <td>{!readOnly && <Button size="sm" variant="outline-danger" onClick={() => remove(i)}><Icon icon="mdi:delete-outline" width="16" height="16" /></Button>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {data.items.length > 0 && (
                    <tfoot>
                      <tr>
                        <td colSpan={6} className="text-end">Total</td>
                        <td className="text-end">{money(partsGross)}</td>
                        <td />
                      </tr>
                    </tfoot>
                  )}
                </Table>
                {adjustment}
                {!readOnly && showManual && (
                  <div className="border rounded p-2 bg-light">
                    <div className="small fw-semibold mb-2"><Icon icon="mdi:plus-circle-outline" width="16" height="16" className="me-1" />Add / update a spare part manually</div>
                    <div className="row g-2 align-items-end">
                      <div className="col-12 col-md-3">
                        <Form.Label htmlFor="sp-name" className="small fw-semibold mb-1">Spare part name <span className="text-danger">*</span></Form.Label>
                        <FormControl id="sp-name" size="sm" autoComplete="off" placeholder="e.g. Oil filter" value={manual.name} onChange={(e) => setManual({ ...manual, name: e.target.value })} />
                      </div>
                      <div className="col-6 col-md-2">
                        <Form.Label htmlFor="sp-brand" className="small fw-semibold mb-1">Brand</Form.Label>
                        <div className="d-flex gap-1"><FormSelect id="sp-brand" size="sm" value={manual.brand} onChange={(e) => setManual({ ...manual, brand: e.target.value })}><option value="">Select brand</option>{brands.map((b) => <option key={b}>{b}</option>)}</FormSelect><Button size="sm" variant="outline-secondary" title="Add a brand" onClick={() => newOption("BRAND")}>+</Button></div>
                      </div>
                      <div className="col-6 col-md-2">
                        <Form.Label htmlFor="sp-quality" className="small fw-semibold mb-1">Quality</Form.Label>
                        <FormSelect id="sp-quality" size="sm" value={manual.quality} onChange={(e) => setManual({ ...manual, quality: e.target.value })}>{qualities.map((b) => <option key={b}>{b}</option>)}</FormSelect>
                      </div>
                      <div className="col-4 col-md-1">
                        <Form.Label htmlFor="sp-qty" className="small fw-semibold mb-1">Qty</Form.Label>
                        <FormControl id="sp-qty" size="sm" type="number" min="0.01" step="0.01" placeholder="1" value={manual.qty} onChange={(e) => setManual({ ...manual, qty: e.target.value })} />
                      </div>
                      <div className="col-8 col-md-2">
                        <Form.Label htmlFor="sp-price" className="small fw-semibold mb-1">Unit price (Rs.)</Form.Label>
                        <FormControl id="sp-price" size="sm" type="number" min="0" step="0.01" placeholder="0.00" value={manual.unitPrice} onChange={(e) => setManual({ ...manual, unitPrice: e.target.value })} />
                      </div>
                      <div className="col-12 col-md-2 d-grid"><Button size="sm" disabled={adding} onClick={addManual}><Icon icon="mdi:plus" width="16" height="16" /> Add item</Button></div>
                    </div>
                  </div>
                )}
              </Card>
              </div>

              <div style={{ display: section === "parts" ? "none" : "block" }}>
              {/* Third-party quotation */}
              <Card optional title="Request quotation from third parties" icon="mdi:storefront-outline" done={data.quotes.length > 0}
                hint="Add a photo and a description. It is uploaded to the ERP and Inventory & Spare Parts is notified to answer with a price."
                right={<span className={`qq-count ${data.quotes.length ? "on" : ""}`}>{data.quotes.length} request{data.quotes.length === 1 ? "" : "s"}</span>}>
                <style>{`
                  .qq-count { display: inline-block; padding: 3px 12px; border-radius: 999px; background: #eceff3; color: #4b5563; font-size: .8rem; font-weight: 700; }
                  .qq-count.on { background: #8f0b0b; color: #fff; }
                  .qq-form { display: grid; grid-template-columns: 150px minmax(0, 1fr); gap: 16px 20px; padding: 16px; margin-bottom: 14px; background: #f9fafb; border: 1px solid #eceff3; border-radius: 14px; }
                  .qq-lbl { display: block; font-size: .85rem; font-weight: 600; color: #374151; margin-bottom: 6px; }
                  .qq-lbl .req { color: #8f0b0b; } .qq-lbl .opt { font-weight: 400; color: #9ca3af; margin-left: 4px; font-size: .78rem; }
                  .qq-photo { width: 100%; aspect-ratio: 1 / 1; max-height: 150px; border: 1.5px dashed #cbd0d6; border-radius: 12px; background: #fff; color: #6b7280; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; font-size: .8rem; font-weight: 600; text-align: center; padding: 8px; cursor: pointer; overflow: hidden; transition: border-color .15s, color .15s; }
                  .qq-photo:hover:not(:disabled) { border-color: #8f0b0b; color: #8f0b0b; }
                  .qq-photo.has { border-style: solid; border-color: #e2e6ea; padding: 0; }
                  .qq-photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
                  .qq-link { border: 0; background: transparent; color: #6b7280; font-size: .8rem; font-weight: 600; padding: 6px 0 0; text-decoration: underline; }
                  .qq-link:hover { color: #8f0b0b; }
                  .qq-fields { min-width: 0; display: flex; flex-direction: column; gap: 12px; }
                  .qq-fields textarea.form-control { min-height: 92px; resize: vertical; }
                  .qq-row2 { display: flex; align-items: flex-end; gap: 12px; }
                  .qq-qty { width: 120px; flex: none; }
                  .qq-row2 .btn { min-height: 48px; padding: 0 22px; white-space: nowrap; display: inline-flex; align-items: center; gap: 6px; margin-left: auto; }
                  .qq-draft { display: flex; align-items: center; gap: 6px; color: #92400e; background: #fffbeb; border: 1px solid #fde68a; border-radius: 10px; padding: 7px 12px; font-size: .82rem; font-weight: 600; }
                  .qq-empty { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 22px 12px; color: #9ca3af; text-align: center; border: 1.5px dashed #e2e6ea; border-radius: 14px; }
                  .qq-empty b { color: #6b7280; font-size: .95rem; } .qq-empty span { font-size: .82rem; }
                  .qq-list { display: flex; flex-direction: column; gap: 10px; }
                  .qq-item { display: flex; align-items: center; gap: 14px; padding: 10px 12px; background: #fff; border: 1px solid #eceff3; border-radius: 12px; }
                  .qq-thumb { width: 52px; height: 52px; border-radius: 10px; flex: none; overflow: hidden; background: #f3f4f6; color: #9ca3af; display: grid; place-items: center; }
                  .qq-thumb img { width: 100%; height: 100%; object-fit: cover; }
                  .qq-main { flex: 1; min-width: 0; }
                  .qq-desc { font-weight: 600; color: #1f2937; line-height: 1.3; overflow-wrap: anywhere; }
                  .qq-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; margin-top: 5px; font-size: .82rem; }
                  .qq-chip { background: #f1f5f9; color: #334155; border-radius: 999px; padding: 1px 10px; font-weight: 600; font-size: .78rem; }
                  .qq-price { font-weight: 700; color: #111827; } .qq-note { color: #6b7280; }
                  @media (max-width: 575.98px) {
                    .qq-form { grid-template-columns: 1fr; padding: 12px; }
                    .qq-photo { aspect-ratio: auto; height: 110px; max-height: none; }
                    .qq-row2 { flex-wrap: wrap; } .qq-qty { width: 90px; } .qq-row2 .btn { flex: 1; justify-content: center; }
                  }
                `}</style>
                {!readOnly && (
                  <div className="qq-form">
                    <div>
                      <span className="qq-lbl">Item photo <span className="opt">optional</span></span>
                      <button type="button" className={`qq-photo ${quote.photoUrl ? "has" : ""}`} disabled={uploading} onClick={() => photoRef.current?.click()} aria-label={quote.photoUrl ? "Change photo" : "Take or choose a photo"}>
                        {uploading ? <Spinner size="sm" /> : quote.photoUrl ? <img src={quote.photoUrl} alt="Item" /> : (<><Icon icon="mdi:camera-plus-outline" width="28" height="28" /><span>Take / choose photo</span></>)}
                      </button>
                      <input ref={photoRef} type="file" hidden accept="image/*" capture="environment" onChange={onPhoto} />
                      {quote.photoUrl && <button type="button" className="qq-link" onClick={() => setQuote((q) => ({ ...q, photoUrl: "", photoName: "" }))}>Remove photo</button>}
                    </div>
                    <div className="qq-fields">
                      <div>
                        <label htmlFor="sp-qdesc" className="qq-lbl">Description <span className="req">*</span></label>
                        <FormControl id="sp-qdesc" as="textarea" rows={3} maxLength={1000} placeholder="Name of the part, the vehicle and any other details" value={quote.description} onChange={(e) => setQuote({ ...quote, description: e.target.value })} />
                      </div>
                      <div className="qq-row2">
                        <div className="qq-qty">
                          <label htmlFor="sp-qqty" className="qq-lbl">Qty <span className="req">*</span></label>
                          <FormControl id="sp-qqty" type="number" min="1" step="any" placeholder="1" value={quote.qty} onChange={(e) => setQuote({ ...quote, qty: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addQuoteReq(); } }} />
                        </div>
                        <Button variant="primary" disabled={quoting} onClick={addQuoteReq}>{quoting ? <Spinner size="sm" /> : <Icon icon="mdi:plus" width="18" height="18" />} Add request</Button>
                      </div>
                      {draftQuote() && <div className="qq-draft"><Icon icon="mdi:alert-outline" width="16" height="16" /> Not added yet. Press Add request to put it in the list.</div>}
                    </div>
                  </div>
                )}
                {data.quotes.length === 0 ? (
                  <div className="qq-empty"><Icon icon="mdi:storefront-outline" width="30" height="30" /><b>No quotation requests yet</b><span>Requests you add will be listed here.</span></div>
                ) : (
                  <div className="qq-list">
                    {data.quotes.map((q) => (
                      <div key={q.id} className="qq-item">
                        <span className="qq-thumb">
                          {q.photoUrl ? <a href={q.photoUrl} target="_blank" rel="noopener noreferrer" style={{ display: "block", width: "100%", height: "100%" }}><img src={q.photoUrl} alt="" /></a> : <Icon icon="mdi:image-off-outline" width="24" height="24" />}
                        </span>
                        <div className="qq-main">
                          <div className="qq-desc">{q.description}</div>
                          <div className="qq-meta">
                            <span className="qq-chip">Qty {q.qty ?? 1}</span>
                            <Badge bg={QUOTE_BADGE[q.status][0]}>{QUOTE_BADGE[q.status][1]}</Badge>
                            {q.quotedPrice != null && <span className="qq-price">{money(q.quotedPrice)}</span>}
                            {q.quotedNote && <span className="qq-note">{q.quotedNote}</span>}
                          </div>
                        </div>
                        {!readOnly && <Button size="sm" variant="outline-danger" title="Remove this request" aria-label="Remove this request" onClick={() => dropQuote(q)}><Icon icon="mdi:delete-outline" width="18" height="18" /></Button>}
                      </div>
                    ))}
                  </div>
                )}
              </Card>
              </div>

              {/* ONE send for both lists: the spare parts above and the third-party quotation requests */}
              {(data.items.length > 0 || data.quotes.length > 0) && (
                <div data-vj="spare-send" className={`sp-send ${data.header.needsUpload ? "todo" : "done"}`}>
                  <span className="sp-send-ic"><Icon icon={data.header.needsUpload ? "mdi:package-up" : "mdi:check-decagram-outline"} width="24" height="24" /></span>
                  <div className="sp-send-t">
                    <b>{data.header.needsUpload ? "Not sent to Inventory & Spare Parts yet" : "Sent to Inventory & Spare Parts"}</b>
                    <div className="sp-send-chips"><span>{data.items.length} spare part{data.items.length === 1 ? "" : "s"}</span><span>{data.quotes.length} quotation request{data.quotes.length === 1 ? "" : "s"}</span></div>
                    <small>{data.header.logisticsUpdatedAt ? `Logistic & Stock updated ${new Date(data.header.logisticsUpdatedAt).toLocaleString()} · the lists above show their prices` : data.header.linkSentAt ? `Sent ${new Date(data.header.linkSentAt).toLocaleString()}${data.header.needsUpload ? " · you changed the lists since. They are sent again automatically when you sign and complete (or send now)" : " · waiting for Inventory & Spare Parts to update"}` : "Optional: both lists are sent to Inventory & Spare Parts automatically when you sign and complete. You can also send them now."}</small>
                  </div>
                  <div className="sp-send-a">
                    <Button size="sm" variant="outline-secondary" disabled={isFetching} onClick={refetch}><Icon icon="mdi:refresh" width="16" height="16" /> Refresh</Button>
                    {!readOnly && <Button variant="dark" disabled={linking || !data.header.needsUpload} onClick={send}>{linking ? <Spinner size="sm" /> : <Icon icon={data.header.needsUpload ? "mdi:send-outline" : "mdi:check-circle-outline"} width="18" height="18" />} {data.header.needsUpload ? "Send now (optional)" : "Sent"}</Button>}
                  </div>
                </div>
              )}
              <style>{`
                .sp-send { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; margin-top: 14px; padding: 14px 16px; border-radius: 16px; border: 1.5px solid #111827; background: #fff; }
                .sp-send.done { border-color: #d6d9de; background: #f8fafc; }
                .sp-send-ic { width: 46px; height: 46px; border-radius: 13px; display: grid; place-items: center; background: #111827; color: #fff; flex: none; } .sp-send.done .sp-send-ic { background: #e5e7eb; color: #111827; }
                .sp-send-t { flex: 1 1 260px; min-width: 0; } .sp-send-t b { display: block; color: #111827; line-height: 1.25; } .sp-send-t small { display: block; color: #6b7280; line-height: 1.3; margin-top: 4px; }
                .sp-send-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; } .sp-send-chips span { background: #f1f5f9; border-radius: 999px; padding: 2px 10px; font-size: .78rem; font-weight: 600; color: #334155; }
                .sp-send-a { display: flex; gap: 8px; flex-wrap: wrap; }
                @media (max-width: 575px) { .sp-send-a { width: 100%; } .sp-send-a .btn { flex: 1; } }
              `}</style>

    </>
  );
}