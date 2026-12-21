"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import { useAddInvoiceLineMutation, useGetInvoiceQuery, useSearchReturnPartsQuery, useSearchReturnServicesQuery } from "./invoiceApi";
import { useAddInvoiceQuoteMutation, useApproveInvoicePendingMutation, useCancelInvoiceQuoteMutation, useRejectInvoicePendingMutation, useNotifyInventoryMutation, useRemoveInvoiceItemMutation, useSetInvoiceAdjustMutation, useSetInvoiceLineAdjustMutation, useSetInvoiceLineQtyMutation } from "./invoiceEditApi";

// The items that are on the invoice of the job (repairs, inventory items): see them, change the quantity, add new ones.
// Used by the Extra Job Scope window. Saved as src/app/(admin)/crm/components/InvoiceItemsPanel.jsx
// - a repair added here is a line of the invoice; an inventory item is an ORDER for Inventory & Spare Parts (the stock goes down when it is issued)
// - works while the invoice has no payment
const money = (n) => `Rs. ${Number(n || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fail = (ex, fb) => Swal.fire({ title: "Failed", text: ex?.data?.message || fb, icon: "error" });
const UPLOAD_URL = `${process.env.NEXT_PUBLIC_BASE_URL}/file/upload`;
const URL_FIX = ["https://i4i4.fra.idrivee2-52.com", "https://d8y1.c2.e2-9.dev"];
const GROUPS = [["LABOUR", "Repairs", "mdi:wrench-outline"], ["ITEMS", "Inventory items", "mdi:package-variant-closed"], ["OTHER", "Other", "mdi:dots-horizontal-circle-outline"]];
const groupOf = (k) => (k === "LABOUR" ? "LABOUR" : k === "PART" || k === "QUOTE" ? "ITEMS" : "OTHER");

const CSS = `
.iip { font-family: Inter, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #0f172a; display: flex; flex-direction: column; gap: 16px; }
.iip-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.iip-kpi { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 14px 16px; box-shadow: 0 1px 2px rgba(15,23,42,.04); }
.iip-kpi small { display: flex; align-items: center; gap: 6px; color: #64748b; font-size: .72rem; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; }
.iip-kpi b { display: block; margin-top: 4px; font-size: 1.2rem; font-variant-numeric: tabular-nums; } .iip-kpi.dark { background: #0f172a; border-color: #0f172a; color: #fff; } .iip-kpi.dark small { color: #94a3b8; }
.iip-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; box-shadow: 0 1px 2px rgba(15,23,42,.04), 0 8px 24px rgba(15,23,42,.04); overflow: hidden; }
.iip-card-h { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 20px; border-bottom: 1px solid #e2e8f0; font-weight: 700; }
.iip-card-h small { color: #64748b; font-weight: 500; margin-left: 6px; }
.iip-state { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; font-size: .74rem; font-weight: 700; background: #f1f5f9; color: #334155; } .iip-state.open { background: #dcfce7; color: #166534; }
.iip-table { width: 100%; border-collapse: separate; border-spacing: 0; }
.iip-table th { font-size: .7rem; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #64748b; padding: 10px 20px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; white-space: nowrap; }
.iip-table td { padding: 12px 20px; border-bottom: 1px solid #eef2f6; vertical-align: middle; } .iip-table tbody tr:not(.iip-grp):hover { background: #f8fafc; }
.iip-table .r { text-align: right; } .iip-table .num { font-variant-numeric: tabular-nums; white-space: nowrap; }
.iip-table tr.iip-grp td { background: #7a0c0c; padding: 10px 20px; border-bottom: 0; }
.iip-gt { display: flex; align-items: center; gap: 8px; font-size: .78rem; font-weight: 800; letter-spacing: .07em; text-transform: uppercase; color: #fff; } .iip-gt span { margin-left: auto; font-variant-numeric: tabular-nums; letter-spacing: 0; color: rgba(255,255,255,.85); font-weight: 600; }
.iip-each { display: none; }
.iip-hr { display: inline-flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: flex-end; }
.iip-adjbtn { border: 1px solid #cbd5e1; background: #fff; color: #0f172a; border-radius: 999px; padding: 3px 12px; font-size: .78rem; font-weight: 600; display: inline-flex; align-items: center; gap: 5px; }
.iip-adjbtn:hover { background: #f1f5f9; }
.iip-pct { border: 1px solid #cbd5e1; background: #fff; color: #475569; border-radius: 999px; padding: 0 8px; margin-left: 6px; font-size: .72rem; font-weight: 600; line-height: 20px; display: inline-flex; align-items: center; gap: 3px; vertical-align: middle; }
.iip-pct:hover { background: #f1f5f9; color: #0f172a; }
.iip-pct.own { background: #0f172a; color: #fff; border-color: #0f172a; }
.iip-name { font-weight: 600; overflow-wrap: anywhere; }
.iip-tag { display: inline-flex; align-items: center; gap: 4px; margin: 4px 6px 0 0; padding: 1px 9px; border-radius: 999px; background: #e2e8f0; color: #334155; font-size: .68rem; font-weight: 700; font-style: normal; vertical-align: middle; }
.iip-tag.dark { background: #0f172a; color: #fff; } .iip-tag.warn { background: #fef3c7; color: #92400e; } .iip-tag.ok { background: #dcfce7; color: #166534; }
.iip-step { display: inline-flex; align-items: center; border: 1px solid #cbd5e1; border-radius: 10px; overflow: hidden; background: #fff; }
.iip-step button { width: 30px; height: 34px; border: 0; background: #f8fafc; color: #334155; font-size: 1.05rem; line-height: 1; cursor: pointer; } .iip-step button:hover:not(:disabled) { background: #0f172a; color: #fff; } .iip-step button:disabled { opacity: .4; cursor: not-allowed; }
.iip-step input { width: 54px; height: 34px; border: 0; border-left: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0; text-align: center; font: inherit; font-weight: 600; outline: 0; -moz-appearance: textfield; } .iip-step input::-webkit-outer-spin-button, .iip-step input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; } .iip-step input:focus { background: #f1f5f9; }
.iip-ico { width: 34px; height: 34px; border: 1px solid transparent; border-radius: 9px; background: transparent; color: #94a3b8; display: inline-grid; place-items: center; cursor: pointer; } .iip-ico:hover { background: #f1f5f9; border-color: #cbd5e1; color: #0f172a; }
.iip-foot td { padding: 14px 20px; background: #f8fafc; border-bottom: 0; font-weight: 700; } .iip-foot .big { font-size: 1.1rem; }
.iip-empty { text-align: center; padding: 40px 20px; color: #64748b; } .iip-empty svg { color: #cbd5e1; margin-bottom: 6px; } .iip-empty b { display: block; color: #0f172a; }
.iip-addbody { padding: 14px 20px 14px; }
.iip-add { display: grid; grid-template-columns: auto minmax(220px, 1fr) 84px 140px auto; gap: 10px; align-items: center; }
.iip-seg { display: inline-flex; padding: 3px; background: #e2e8f0; border-radius: 10px; } .iip-seg button { border: 0; background: transparent; height: 36px; padding: 0 14px; border-radius: 8px; font-weight: 600; color: #475569; cursor: pointer; } .iip-seg button.on { background: #0f172a; color: #fff; }
.iip .iv-in { height: 44px; width: 100%; border: 1px solid #cbd5e1; border-radius: 10px; padding: 0 12px; background: #fff; font: inherit; font-size: .95rem; outline: 0; } .iip .iv-in:focus { border-color: #0f172a; box-shadow: 0 0 0 3px rgba(15,23,42,.12); }
.iip .if-wrap { grid-column: auto; } .iip .if-wrap input.iv-in { padding-left: 34px; }
.iip-btn { height: 44px; padding: 0 22px; border: 0; border-radius: 10px; background: #0f172a; color: #fff; font-weight: 600; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; } .iip-btn:hover:not(:disabled) { background: #1e293b; } .iip-btn:disabled { opacity: .45; cursor: not-allowed; }

.iip-card.vis { overflow: visible; }
.iip-addtop { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; } .iip-addtop > b { font-size: 1rem; }
.iip-note.iip-note-s { margin-top: 8px; padding: 0; border: 0; background: transparent; font-size: .8rem; color: #64748b; }
@media (min-width: 768px) { .iip-stick { position: sticky; top: -16px; z-index: 20; background: #f1f5f9; padding: 16px 0 10px; margin: -16px 0 -10px; } .iip-sticky { box-shadow: 0 10px 30px rgba(15,23,42,.16), 0 1px 2px rgba(15,23,42,.06); } }
.iip-addrow { display: grid; grid-template-columns: minmax(220px, 1fr) 84px 140px auto; gap: 10px; align-items: start; margin-top: 12px; }
.iip-pend { display: flex; align-items: center; gap: 12px; background: #fffbeb; border: 1px solid #fcd34d; color: #78350f; border-radius: 14px; padding: 12px 16px; margin-bottom: 12px; }
.iip-pend.done { background: #f0fdf4; border-color: #86efac; color: #14532d; }
.iip-pend-t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; } .iip-pend-t span { font-size: .84rem; overflow-wrap: anywhere; } .iip-pend-t small { opacity: .75; }
.iip-btn-s { height: 38px; padding: 0 14px; white-space: nowrap; flex: none; }
@media (max-width: 575px) { .iip-pend { flex-wrap: wrap; } .iip-btn-s { width: 100%; justify-content: center; } }
.iip-q { display: flex; align-items: center; gap: 12px; padding: 12px 20px; border-top: 1px solid #eef2f7; } .iip-q-t { flex: 1; min-width: 0; display: flex; flex-direction: column; } .iip-q-t b { overflow-wrap: anywhere; } .iip-q-t small { color: #64748b; }
.iip-ap { flex-wrap: wrap; } .iip-ap-ok { height: 40px; padding: 0 14px; border: 0; border-radius: 10px; background: #0f172a; color: #fff; font-weight: 600; display: inline-flex; align-items: center; gap: 6px; } .iip-ap-ok:hover { background: #1e293b; } .iip-ap-note { padding: 10px 20px; border-top: 1px solid #eef2f7; color: #92400e; background: #fffbeb; font-size: .84rem; }
.iip-ph-b { width: 100%; height: 44px; border: 1px dashed #94a3b8; border-radius: 10px; background: #fff; color: #334155; font-weight: 600; font-size: .86rem; display: inline-flex; align-items: center; justify-content: center; gap: 6px; } .iip-ph-b:hover { background: #f1f5f9; }
.iip-ph { position: relative; display: inline-block; } .iip-ph-i { width: 44px; height: 44px; border: 1px solid #cbd5e1; border-radius: 10px; padding: 0; overflow: hidden; background: #f1f5f9; } .iip-ph-i img { width: 100%; height: 100%; object-fit: cover; }
.iip-ph-x { position: absolute; top: -6px; right: -6px; width: 20px; height: 20px; border-radius: 50%; border: 0; background: #0f172a; color: #fff; display: grid; place-items: center; padding: 0; }
.iip-seg button { white-space: nowrap; }
@media (max-width: 575px) { .iip-addtop { flex-direction: column; align-items: stretch !important; gap: 10px; } .iip-seg { display: grid; grid-template-columns: 1fr 1fr; width: 100%; } .iip-seg button { padding: 0 8px; } }
.iip-fld { min-width: 0; } .iip-fld > label { display: block; font-size: .74rem; font-weight: 600; color: #64748b; margin: 0 0 4px 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.iip-fld-btn > label { visibility: hidden; } .iip-fld-btn .iip-btn { width: 100%; justify-content: center; }
.iip-lock { background: #f1f5f9 !important; color: #475569; cursor: not-allowed; }
.iip-pk { position: relative; min-width: 0; } .iip-pk > svg.lead { position: absolute; left: 13px; top: 13px; color: #94a3b8; pointer-events: none; } .iip-pk input.iv-in { padding-left: 38px; }
.iip-list { position: absolute; left: 0; right: 0; top: calc(100% + 6px); z-index: 40; background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; box-shadow: 0 18px 50px rgba(15,23,42,.22); max-height: 340px; overflow-y: auto; padding: 6px; }
.iip-opt { cursor: pointer; display: flex; align-items: center; gap: 12px; width: 100%; text-align: left; border: 0; background: transparent; padding: 8px 10px; border-radius: 10px; cursor: pointer; } .iip-opt.hi, .iip-opt:hover { background: #f1f5f9; }
.iip-opt .t { flex: 1 1 auto; min-width: 0; } .iip-opt .t b { display: block; font-weight: 600; overflow-wrap: anywhere; } .iip-opt .t small { color: #64748b; font-size: .78rem; }
.iip-opt .rt { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; flex: none; } .iip-opt .rt b { display: block; font-weight: 700; } .iip-opt .rt small { font-size: .72rem; font-weight: 700; }
.iip-opt .rt small.ok { color: #166534; } .iip-opt .rt small.out { color: #92400e; } .iip-opt .rt small.mut { color: #64748b; font-weight: 500; }
.iip-img { width: 46px; height: 46px; border-radius: 10px; border: 1px solid #e2e8f0; background: #f1f5f9; object-fit: cover; flex: none; display: grid; place-items: center; color: #94a3b8; overflow: hidden; } .iip-img img { width: 100%; height: 100%; object-fit: cover; display: block; }
.iip-img.zoom { padding: 0; cursor: zoom-in; position: relative; } .iip-zi { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(15,23,42,.55); color: #fff; opacity: 0; transition: opacity .12s; } .iip-img.zoom:hover .iip-zi, .iip-img.zoom:focus-visible .iip-zi { opacity: 1; } .iip-img.zoom:focus-visible { outline: 2px solid #0f172a; outline-offset: 2px; }
.iip-lb { position: fixed; inset: 0; z-index: 2000; background: rgba(15,23,42,.82); backdrop-filter: blur(4px); display: grid; place-items: center; padding: 24px; }
.iip-lb-card { background: #fff; border-radius: 16px; overflow: hidden; box-shadow: 0 24px 70px rgba(0,0,0,.45); max-width: min(900px, 94vw); width: 100%; }
.iip-lb-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 14px 10px 18px; border-bottom: 1px solid #e2e8f0; } .iip-lb-bar b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .iip-lb-bar span.a { display: inline-flex; gap: 6px; flex: none; }
.iip-lb-btn { width: 36px; height: 36px; border: 1px solid #cbd5e1; border-radius: 9px; background: #fff; color: #334155; display: grid; place-items: center; cursor: pointer; text-decoration: none; } .iip-lb-btn:hover { background: #f1f5f9; color: #0f172a; }
.iip-lb-img { background: #f1f5f9; display: grid; place-items: center; padding: 16px; } .iip-lb-img img { max-width: 100%; max-height: 74vh; min-width: min(420px, 100%); min-height: 320px; object-fit: contain; border-radius: 8px; }
.iip-ric { width: 46px; height: 46px; border-radius: 10px; background: #f1f5f9; color: #475569; display: grid; place-items: center; flex: none; }
.iip-empty-s { padding: 18px 12px; text-align: center; color: #64748b; font-size: .88rem; }
.iip-sel { display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 6px 8px 6px 8px; border: 1px solid #0f172a; border-radius: 12px; background: #f8fafc; } .iip-sel .t { flex: 1 1 auto; min-width: 0; } .iip-sel .t b { display: block; overflow-wrap: anywhere; } .iip-sel .t small { color: #64748b; }
.iip-sel .iip-img, .iip-sel .iip-ric { width: 40px; height: 40px; }
.iip-note { display: flex; align-items: flex-start; gap: 8px; margin-top: 12px; padding: 10px 12px; border-radius: 10px; background: #f8fafc; border: 1px solid #e2e8f0; color: #475569; font-size: .84rem; }
.iip-locked { display: flex; align-items: center; gap: 8px; padding: 16px 20px; color: #475569; font-size: .9rem; }
@media (max-width: 991px) { .iip-addrow { grid-template-columns: 84px minmax(0, 1fr) auto; } .iip-addrow .iip-fld-pk { grid-column: 1 / -1; order: -1; } .iip-add { grid-template-columns: 1fr 1fr; } .iip-add .if-wrap { grid-column: 1 / -1; } .iip-add .iip-seg { grid-column: 1 / -1; justify-self: start; } .iip-add .iip-btn { grid-column: 1 / -1; justify-content: center; } .iip-table th, .iip-table td { padding-left: 14px; padding-right: 14px; } .iip-table tr.iip-grp td { padding: 10px 14px; } }
@media (max-width: 767px) {
  .iip-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .iip-table thead, .iip-table td.iip-hide-sm, .iip-table th.iip-hide-sm { display: none; }
  .iip-table, .iip-table tbody, .iip-table tfoot, .iip-table tr, .iip-table td { display: block; }
  .iip-table tr.iip-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: "name name" "qty amt"; position: relative; gap: 10px 12px; padding: 12px 14px; border-bottom: 1px solid #eef2f6; align-items: center; }
  .iip-table tr.iip-row td { padding: 0; border: 0; } .iip-c-name { grid-area: name; } .iip-c-act { position: absolute; top: 6px; right: 6px; } .iip-c-name { padding-right: 34px !important; } .iip-c-qty { grid-area: qty; text-align: left !important; } .iip-c-amt { grid-area: amt; text-align: right !important; font-size: 1.05rem; }
  .iip-each { display: block; color: #64748b; font-size: .8rem; margin-top: 2px; font-variant-numeric: tabular-nums; }
  .iip-table tr.iip-foot { display: flex; justify-content: space-between; align-items: center; padding: 14px; background: #f8fafc; } .iip-table tr.iip-foot td { padding: 0; } .iip-foot .iip-foot-sp { display: none; }
  .iip-card-h { padding: 12px 14px; flex-wrap: wrap; } .iip-addbody { padding: 14px; }
}
@media (max-width: 420px) { .iip-addrow { grid-template-columns: 1fr 1fr; } .iip-addrow .iip-fld-btn { grid-column: 1 / -1; } .iip-fld-btn > label { display: none; } .iip-add { grid-template-columns: 1fr; } .iip-kpi b { font-size: 1.05rem; } .iip-kpi { padding: 12px; } }
`;


// the photo of an inventory item: click it to see it big
function Thumb({ url, title, onZoom }) {
  if (!url) return <span className="iip-img"><Icon icon="mdi:image-outline" width="20" height="20" /></span>;
  return (
    <button type="button" className="iip-img zoom" title="View the photo" aria-label={`View the photo of ${title}`} onClick={(e) => { e.stopPropagation(); onZoom({ url, title }); }}>
      <img src={url} alt="" /><span className="iip-zi"><Icon icon="mdi:magnify-plus-outline" width="18" height="18" /></span>
    </button>
  );
}
function Lightbox({ photo, onClose }) {
  useEffect(() => { const k = (e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }; window.addEventListener("keydown", k, true); return () => window.removeEventListener("keydown", k, true); }, [onClose]);
  if (!photo || typeof document === "undefined") return null;
  return createPortal(
    <div className="iip-lb" role="dialog" aria-label="Item photo" onClick={onClose}>
      <style>{CSS}</style>
      <div className="iip-lb-card" onClick={(e) => e.stopPropagation()}>
        <div className="iip-lb-bar"><b>{photo.title}</b>
          <span className="a"><a href={photo.url} target="_blank" rel="noreferrer" className="iip-lb-btn" title="Open the photo in a new tab"><Icon icon="mdi:open-in-new" width="18" height="18" /></a>
            <button type="button" className="iip-lb-btn" onClick={onClose} aria-label="Close"><Icon icon="mdi:close" width="20" height="20" /></button></span></div>
        <div className="iip-lb-img"><img src={photo.url} alt={photo.title} /></div>
      </div>
    </div>, document.body);
}
// A search box with its own drop-down list: MODE "REPAIR" lists the repairs, MODE "ITEM" lists the inventory items (with the photo and the stock)
function Picker({ mode, picked, onPick, text, onText, onOpenChange, onZoom }) {
  const [open, setOpen] = useState(false), [hi, setHi] = useState(-1);
  const [dq, setDq] = useState("");
  useEffect(() => { const t = setTimeout(() => setDq(text.trim()), 250); return () => clearTimeout(t); }, [text]);
  const skip = !open || Boolean(picked);
  const reps = useSearchReturnServicesQuery(dq, { skip: skip || mode !== "REPAIR" });
  const itms = useSearchReturnPartsQuery(dq, { skip: skip || mode !== "ITEM" });
  const q = mode === "REPAIR" ? reps : itms;
  const rows = skip ? [] : (q.data || []).slice(0, 20);
  useEffect(() => { setHi(-1); }, [dq, mode]);
  const ref = useRef(null);
  useEffect(() => { onOpenChange && onOpenChange(open && !picked); }, [open, picked]); // eslint-disable-line react-hooks/exhaustive-deps
  if (picked) {
    return (
      <div className="iip-sel">
        {mode === "ITEM" ? <Thumb url={picked.imageUrl} title={picked.title} onZoom={onZoom} /> : <span className="iip-ric"><Icon icon="mdi:wrench-outline" width="20" height="20" /></span>}
        <span className="t"><b>{picked.title}</b><small>{picked.sub}</small></span>
        <button type="button" className="iip-ico" title="Change" aria-label="Choose another" onClick={() => onPick(null)}><Icon icon="mdi:close" width="18" height="18" /></button>
      </div>
    );
  }
  const options = rows.map((x) => (mode === "REPAIR"
    ? { k: `s${x.id}`, title: `${x.parent} > ${x.name}`, sub: x.department, price: x.price, raw: x }
    : { k: `p${x.id}`, title: x.name, sub: [x.brand, x.partNo, x.quality].filter(Boolean).join(" · "), price: x.price, imageUrl: x.imageUrl, available: x.available, raw: x }));
  const choose = (o) => { onPick(mode === "REPAIR"
    ? { title: o.title, sub: o.sub, description: o.title, partId: null, price: o.price > 0 ? String(o.price) : "" }
    : { title: o.title, sub: o.sub, description: [o.raw.name, o.raw.brand].filter(Boolean).join(" - ").slice(0, 300), partId: o.raw.id, price: String(o.price ?? ""), imageUrl: o.imageUrl }); setOpen(false); };
  const onKey = (e) => {
    if (e.key === "Escape") { setOpen(false); return; }
    if (!open || !options.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, options.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, -1)); }
    else if (e.key === "Enter" && hi >= 0) { e.preventDefault(); choose(options[hi]); }
  };
  return (
    <div className="iip-pk" ref={ref}>
      <Icon className="lead" icon="mdi:magnify" width="18" height="18" />
      <input className="iv-in" value={text} maxLength={300} autoComplete="off" placeholder={mode === "REPAIR" ? "Search a repair, or type your own repair" : "Search an inventory item: name, part no, brand"}
        onChange={(e) => { onText(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 160)} onKeyDown={onKey} />
      {open && (
        <div className="iip-list" role="listbox" onMouseDown={(e) => e.preventDefault()}>
          {q.isFetching && options.length === 0 && <div className="iip-empty-s"><Spinner size="sm" /> Searching...</div>}
          {!q.isFetching && options.length === 0 && <div className="iip-empty-s">{mode === "REPAIR" ? "No repair found. Enter a price and press Add to add your own repair." : "No inventory item found."}</div>}
          {options.map((o, i) => (
            <div key={o.k} role="option" aria-selected={hi === i} className={`iip-opt ${hi === i ? "hi" : ""}`} onMouseEnter={() => setHi(i)} onClick={() => choose(o)}>
              {mode === "ITEM" ? <Thumb url={o.imageUrl} title={o.title} onZoom={onZoom} /> : <span className="iip-ric"><Icon icon="mdi:wrench-outline" width="20" height="20" /></span>}
              <span className="t"><b>{o.title}</b><small>{o.sub || "-"}</small></span>
              <span className="rt"><b>{o.price > 0 ? money(o.price) : ""}</b>{mode === "ITEM" ? <small className={o.available > 0 ? "ok" : "out"}>{o.available > 0 ? `${o.available} in stock` : "Out of stock"}</small> : o.price > 0 ? null : <small className="mut">set the price</small>}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function InvoiceItemsPanel({ jobId, onPendingChange, refreshKey, onFetching }) {   // refreshKey: when it changes the invoice is loaded again from the server (the Refresh button of the window); onFetching(bool): tells the window a load is running
  const { data, isLoading, isFetching, isError, error, refetch } = useGetInvoiceQuery(jobId, { skip: !jobId, refetchOnMountOrArgChange: true, keepUnusedDataFor: 0 });   // keepUnusedDataFor 0: nothing is kept after the window is closed, so every opening loads from the server
  useEffect(() => { if (refreshKey) refetch(); }, [refreshKey]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onFetching?.(isFetching); }, [isFetching]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [addLine, { isLoading: adding }] = useAddInvoiceLineMutation();
  const [delLine] = useRemoveInvoiceItemMutation();
  const [saveLineQty] = useSetInvoiceLineQtyMutation();
  const [saveLineAdj] = useSetInvoiceLineAdjustMutation();
  const [saveJobAdj] = useSetInvoiceAdjustMutation();
  const [notifyInv, { isLoading: notifying }] = useNotifyInventoryMutation();
  const [notified, setNotified] = useState(false);
  const [addQuote, { isLoading: addingQ }] = useAddInvoiceQuoteMutation();
  const [cancelQuote] = useCancelInvoiceQuoteMutation();
  const [approveItem] = useApproveInvoicePendingMutation();
  const [rejectItem] = useRejectInvoicePendingMutation();
  const [photo, setPhoto] = useState("");   // third party item: the photo url
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileRef = useRef(null);
  const busy = useRef(false);   // one change at a time
  const pending = data?.partsPending || [];
  // the server rebuilds the invoice lines in the background when the job changed (e.g. Inventory replaced an item): ask again until it is ready (max 6 times)
  const polls = useRef(0);
  useEffect(() => {
    if (!data?.refreshing) { polls.current = 0; return undefined; }
    if (polls.current >= 6) return undefined;
    const t = setTimeout(() => { polls.current += 1; refetch(); }, 1200);
    return () => clearTimeout(t);
  }, [data]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (onPendingChange) onPendingChange(pending.length); }, [pending.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [mode, setMode] = useState("REPAIR");   // REPAIR | ITEM (inventory item) | OTHER
  const [text, setText] = useState("");
  const [picked, setPicked] = useState(null);
  const [qty, setQty] = useState("1");
  const [price, setPrice] = useState("");
  const [zoom, setZoom] = useState(null);   // { url, title }: a photo shown big
  const [qk, setQk] = useState(0);   // bumped when a quantity is refused so the box shows the saved value again
  if (isLoading) return <div className="p-4 text-center"><Spinner size="sm" /> Loading the invoice items...</div>;
  if (isError || !data?.invoice) return <div className="iip"><style>{CSS}</style><div className="iip-card"><div className="iip-empty"><Icon icon="mdi:receipt-text-outline" width="44" height="44" /><b>The invoice is not available yet</b>{error?.data?.message || "It is created when the job is activated."}</div></div></div>;
  const inv = data.invoice, lines = data.lines || [], perm = data.permissions || {};
  const open = inv.status === "UNPAID";
  const amt = (l) => l.net ?? l.amount ?? 0;
  const sum = (id) => lines.filter((l) => groupOf(l.kind) === id).reduce((s, l) => s + amt(l), 0);
  const total = lines.reduce((s, l) => s + amt(l), 0);

  // every change: a "please wait" box while the server works, then the answer (success / error) in a SweetAlert, then the list is reloaded
  const act = async (waitTitle, fn, okTitle, errText) => {
    if (busy.current) return false;
    busy.current = true;
    Swal.fire({ title: waitTitle, allowOutsideClick: false, allowEscapeKey: false, showConfirmButton: false, didOpen: () => Swal.showLoading() });
    try { await fn(); await refetch(); Swal.fire({ icon: "success", title: typeof okTitle === "function" ? okTitle() : okTitle, timer: 1500, timerProgressBar: true, showConfirmButton: false }); return true; }
    catch (ex) { refetch(); fail(ex, errText); return false; }
    finally { busy.current = false; }
  };
  const hintOf = (l) => ({ key: l.spareKey || undefined, description: l.description, kind: l.kind });   // the invoice lines are rebuilt in the background: the server finds the line again if its id changed
  const saveQty = async (l, v) => {
    const q = Number(v);
    if (!(q > 0) || Math.abs(q - l.qty) < 0.0001) { setQk((k) => k + 1); return; }
    const ok = await act("Updating the quantity...", () => saveLineQty({ jobId, lineId: l.id, qty: q, extraWork: true, hint: hintOf(l) }).unwrap(), "Quantity updated", "Could not change the quantity.");
    if (!ok) setQk((k) => k + 1);
  };
  const onPhoto = async (e) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) { Swal.fire({ title: "Only photos can be added here", icon: "info" }); return; }
    if (file.size > 25 * 1024 * 1024) { Swal.fire({ title: "File too large", text: `${file.name} is over 25 MB.`, icon: "warning" }); return; }
    setPhotoBusy(true);
    try {
      const fd = new FormData(); fd.append("file", file);
      const res = await fetch(UPLOAD_URL, { method: "POST", body: fd });
      const up = await res.json().catch(() => ({}));
      if (!res.ok || !up.fileUrl) throw new Error(up.message || `Upload failed (${res.status})`);
      setPhoto(URL_FIX[0] ? up.fileUrl.replace(URL_FIX[0], URL_FIX[1]) : up.fileUrl);
    } catch (ex) { fail(ex, "Upload failed"); } finally { setPhotoBusy(false); }
  };
  const quotes = data.quotesPending || [];
  const waitingItems = data.awaitingApproval || [];
  const approvePending = async (x) => {
    const c = await Swal.fire({ title: "Customer approved?", html: `${String(x.name).replace(/[<>&]/g, "")} x ${x.qty}<br/><small>${x.kind === "PART" ? "Inventory is asked for this item, the Bay team is told" : "The Bay team is told"} and it is added to the invoice (${money(x.amount)}).</small>`, icon: "question", showCancelButton: true, confirmButtonText: "Yes, customer approved", cancelButtonText: "Not yet", confirmButtonColor: "#0f172a" });
    if (!c.isConfirmed) return;
    await act(x.kind === "PART" ? "Ordering from Inventory..." : "Approving the item...", () => approveItem({ jobId, pid: x.id }).unwrap(), x.kind === "PART" ? "Item ordered from Inventory" : "Item approved", "Could not approve the item.");
  };
  const rejectPending = async (x) => {
    const c = await Swal.fire({ title: "Customer did not approve?", text: `${x.name} x ${x.qty} is taken off the list.`, icon: "warning", showCancelButton: true, confirmButtonText: "Remove the item", cancelButtonText: "Keep", confirmButtonColor: "#0f172a" });
    if (!c.isConfirmed) return;
    await act("Removing the item...", () => rejectItem({ jobId, pid: x.id }).unwrap(), "Item removed", "Could not remove the item.");
  };
  const dropQuote = async (q) => {
    const c = await Swal.fire({ title: "Cancel this request?", text: q.description, icon: "warning", showCancelButton: true, confirmButtonText: "Cancel request", cancelButtonText: "Keep", confirmButtonColor: "#0f172a" });
    if (!c.isConfirmed) return;
    await act("Cancelling the request...", () => cancelQuote({ jobId, quoteId: q.id }).unwrap(), "Request cancelled", "Could not cancel the request.");
  };
  const desc = picked ? picked.description : text.trim();
  const priceLocked = mode !== "OTHER" && Boolean(picked) && Number(picked.price) > 0;   // picked from the list: the price cannot be changed here
  const canAdd = mode === "THIRD" ? text.trim().length >= 2 && !photoBusy : mode === "ITEM" ? Boolean(picked) : desc.length > 0 && Number(price) > 0;
  const switchMode = (m) => { setMode(m); setPicked(null); setText(""); setPrice(""); setPhoto(""); };
  const submit = async (e) => {
    e.preventDefault();
    if (mode === "THIRD") {
      const ok = await act("Sending the request to Inventory...", () => addQuote({ jobId, description: text.trim(), photoUrl: photo || undefined, qty: Number(qty) }).unwrap(), "Price requested from Inventory", "Could not request the item.");
      if (ok) { setText(""); setPhoto(""); setQty("1"); }
      return;
    }
    let waiting = false;   // the department needs the customer's approval first: the item is only listed, Inventory is asked after "Customer approved"
    const ok = await act(mode === "ITEM" ? "Adding the item..." : "Adding the item...", async () => { const r = await addLine({ jobId, description: desc, qty: Number(qty), unitPrice: Number(price), partId: picked?.partId || undefined, kind: mode === "ITEM" ? undefined : mode === "REPAIR" ? "LABOUR" : "OTHER", extraWork: true }).unwrap(); waiting = Boolean(r?.pendingApproval); }, () => (waiting ? "Waiting for the customer's approval" : mode === "ITEM" ? "Item ordered from Inventory" : "Item added"), "Could not add the item.");
    if (ok) { setPicked(null); setText(""); setPrice(""); setQty("1"); }
  };
  const sendNotice = async () => {
    const ok = await act("Notifying Inventory...", () => notifyInv({ jobId }).unwrap(), "Inventory was notified", "Could not notify Inventory.");
    if (ok) { setNotified(true); setTimeout(() => setNotified(false), 5000); }
  };
  // price adjustment (%): of one item, and of the whole job
  const adj = data.adjust || null;
  const sgn = (n) => `${Number(n) > 0 ? "+" : ""}${Number(n) || 0}%`;
  const editLineAdj = async (l) => {
    const a = adj?.lines?.[l.id];
    const c = await Swal.fire({
      title: "Price adjustment", html: `${String(l.description).replace(/[<>&]/g, "")}<br/><small>Added to the unit price of this item. Leave it empty to follow the job's %.</small>`,
      input: "number", inputValue: a?.own ?? "", inputPlaceholder: "e.g. 10  or  -5", inputAttributes: { step: "0.5", min: "-99", max: "1000" },
      showCancelButton: true, confirmButtonText: "Save", confirmButtonColor: "#0f172a",
      inputValidator: (v) => (v !== "" && !(Number(v) > -100 && Number(v) <= 1000) ? "Enter a percentage between -99 and 1000" : undefined),
    });
    if (!c.isConfirmed) return;
    await act("Saving the price adjustment...", () => saveLineAdj({ jobId, lineId: l.id, percent: c.value === "" ? null : Number(c.value), hint: hintOf(l) }).unwrap(), "Price adjustment saved", "Could not change the price adjustment.");
  };
  const editJobAdj = async () => {
    const c = await Swal.fire({
      title: "Price adjustment of the job",
      html: `<div style="text-align:left;font-size:.85rem;color:#64748b;margin-bottom:10px">Added to the unit price of every item. An item with its own % keeps it.</div>
        <label style="display:block;text-align:left;font-weight:600;font-size:.85rem">Repairs (%)</label><input id="adj-r" type="number" step="0.5" min="-99" max="1000" class="swal2-input" style="margin:4px 0 12px;width:100%" value="${adj?.repairPct ?? 0}">
        <label style="display:block;text-align:left;font-weight:600;font-size:.85rem">Spare parts &amp; third party (%)</label><input id="adj-s" type="number" step="0.5" min="-99" max="1000" class="swal2-input" style="margin:4px 0 0;width:100%" value="${adj?.sparePct ?? 0}">`,
      showCancelButton: true, confirmButtonText: "Apply", confirmButtonColor: "#0f172a", focusConfirm: false,
      preConfirm: () => {
        const r = document.getElementById("adj-r").value, s = document.getElementById("adj-s").value;
        if (r === "" || s === "" || !(Number(r) > -100 && Number(r) <= 1000) || !(Number(s) > -100 && Number(s) <= 1000)) { Swal.showValidationMessage("Enter a percentage between -99 and 1000 (0 for none)"); return false; }
        return { repairPct: Number(r), sparePct: Number(s) };
      },
    });
    if (!c.isConfirmed) return;
    await act("Saving the price adjustment...", () => saveJobAdj({ jobId, ...c.value }).unwrap(), "Price adjustment saved", "Could not change the price adjustment.");
  };
  // who can be removed: an item added here / a spare part that Inventory has not issued / an Extra Job Scope item; a repair price of the approved estimate needs the permission and a reason
  const canRemove = (l) => {
    if (!open || perm.edit === false) return false;
    if (l.source === "MANUAL") return !l.partId;
    const issued = l.stock && l.stock.issued > 0;
    if (l.editQty) return !issued;
    return perm.removeEstimate === true && !issued;
  };
  const remove = async (l) => {
    const est = l.source !== "MANUAL" && (!l.editQty || l.source === "APPROVAL");   // an item of the approved estimate: the reason is required
    const c = await Swal.fire({
      title: "Remove this item?", html: `${String(l.description).replace(/[<>&]/g, "")}${l.stock ? "<br/><small>The spare part order of this item in Inventory is cancelled too.</small>" : ""}${est ? "<br/><small>It comes from the approved estimate. The reason is saved in the invoice history.</small>" : ""}`,
      ...(est ? { input: "textarea", inputLabel: "Reason (required)", inputAttributes: { maxlength: 300 }, inputValidator: (v) => (String(v || "").trim().length < 3 ? "Enter the reason" : undefined) } : {}),
      icon: "warning", showCancelButton: true, confirmButtonText: "Remove", cancelButtonText: "Keep", confirmButtonColor: "#0f172a",
    });
    if (!c.isConfirmed) return;
    await act("Removing the item...", () => delLine({ jobId, lineId: l.id, reason: est ? String(c.value).trim() : undefined, hint: hintOf(l) }).unwrap(), "Item removed", "Could not remove the item.");
  };
  const srcTagText = (l) => { const m = /^([WDLX])\d+$/.exec(l.source || ""); return m ? `${l.deptName || "Other department"} · ${{ W: "Complaint", D: "Drying Area", L: "Estimate", X: "Extra scope" }[m[1]]}` : l.deptName || null; };   // which department added the line
  const tags = (l) => (
    <>
      {l.source === "EXTRA" && <em className="iip-tag dark">Extra scope</em>}
      {srcTagText(l) && <em className="iip-tag" title="Added by this department"><Icon icon="mdi:office-building-outline" width="12" height="12" /> {srcTagText(l)}</em>}
      {l.source === "MANUAL" && <em className="iip-tag">Added</em>}
      {l.kind === "WARRANTY" && <em className="iip-tag ok"><Icon icon="mdi:shield-check-outline" width="12" height="12" /> Warranty</em>}
      {l.stock && (l.stock.issued <= 0 ? <em className="iip-tag warn"><Icon icon="mdi:clock-outline" width="12" height="12" /> Not issued from inventory</em>
        : l.stock.issued < l.stock.qty ? <em className="iip-tag warn"><Icon icon="mdi:progress-clock" width="12" height="12" /> Issued {l.stock.issued} of {l.stock.qty}</em>
        : <em className="iip-tag ok"><Icon icon="mdi:check" width="12" height="12" /> Issued</em>)}
    </>
  );
  const groups = GROUPS.map(([id, title, icon]) => ({ id, title, icon, items: lines.filter((l) => groupOf(l.kind) === id) })).filter((g) => g.items.length);

  return (
    <div className="iip">
      <style>{CSS}</style>
      <div className="iip-kpis">
        {GROUPS.map(([id, title, icon]) => <div className="iip-kpi" key={id}><small><Icon icon={icon} width="14" height="14" /> {title}</small><b>{money(sum(id))}</b></div>)}
        <div className="iip-kpi dark"><small>Items total</small><b>{money(total)}</b></div>
      </div>

      <div className="iip-stick">
      {(pending.length > 0 || notified) && (
        <div className={`iip-pend ${pending.length ? "" : "done"}`}>
          <Icon icon={pending.length ? "mdi:bell-ring-outline" : "mdi:check-circle-outline"} width="20" height="20" style={{ flex: "none" }} />
          <div className="iip-pend-t">
            {pending.length ? <><b>Inventory has not been told about {pending.length} spare part change{pending.length === 1 ? "" : "s"}</b>
              <span>{pending.join(" · ")}</span>
              <small>It is sent automatically when you close this window.</small></> : <b>Inventory was notified.</b>}
          </div>
          {pending.length > 0 && <button type="button" className="iip-btn iip-btn-s" disabled={notifying} onClick={sendNotice}>{notifying ? <Spinner size="sm" /> : <Icon icon="mdi:send-outline" width="16" height="16" />} Notify Inventory</button>}
        </div>
      )}
      <section className="iip-card vis iip-sticky">
        {open ? (
          <div className="iip-addbody">
            <form onSubmit={submit}>
              <div className="iip-addtop"><b>Add an item</b><div className="iip-seg" role="radiogroup" aria-label="What do you want to add?">
                {[["REPAIR", "Repair", "mdi:wrench-outline"], ["ITEM", "Inventory item", "mdi:package-variant-closed"], ["THIRD", "Third party", "mdi:storefront-outline"], ["OTHER", "Other", "mdi:dots-horizontal"]].map(([k, t, ic]) => (
                  <button type="button" key={k} role="radio" aria-checked={mode === k} className={mode === k ? "on" : ""} onClick={() => switchMode(k)}><Icon icon={ic} width="16" height="16" style={{ marginRight: 6, verticalAlign: "-3px" }} />{t}</button>
                ))}
              </div></div>
              <div className="iip-addrow">
                <div className="iip-fld iip-fld-pk"><label>{mode === "OTHER" ? "Description" : mode === "THIRD" ? "Third party item" : mode === "ITEM" ? "Inventory item" : "Repair"}</label>
                  {mode === "OTHER" || mode === "THIRD"
                    ? <input className="iv-in" value={text} maxLength={300} placeholder={mode === "THIRD" ? "Describe the item Inventory should get a price for" : "Describe the item or service"} onChange={(e) => setText(e.target.value)} />
                    : <Picker mode={mode} picked={picked} text={text} onText={setText} onZoom={setZoom} onPick={(x) => { setPicked(x); if (x) setPrice(x.price || ""); }} />}
                </div>
                <div className="iip-fld"><label htmlFor="iip-qty">Qty</label><input id="iip-qty" className="iv-in" type="number" min="1" step={mode === "THIRD" ? 1 : "any"} placeholder="Qty" value={qty} onChange={(e) => setQty(e.target.value)} /></div>
                {mode === "THIRD"
                  ? <div className="iip-fld"><label>Photo (optional)</label>
                      <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPhoto} />
                      {photo
                        ? <span className="iip-ph"><button type="button" className="iip-ph-i" title="View the photo" onClick={() => setZoom({ url: photo, title: text || "Third party item" })}><img src={photo} alt="" /></button><button type="button" className="iip-ph-x" aria-label="Remove the photo" onClick={() => setPhoto("")}><Icon icon="mdi:close" width="14" height="14" /></button></span>
                        : <button type="button" className="iip-ph-b" disabled={photoBusy} onClick={() => fileRef.current?.click()}>{photoBusy ? <Spinner size="sm" /> : <Icon icon="mdi:camera-outline" width="18" height="18" />} {photoBusy ? "Uploading" : "Add photo"}</button>}
                    </div>
                  : <div className="iip-fld"><label htmlFor="iip-price">Unit price (Rs.)</label><input id="iip-price" className={`iv-in ${priceLocked ? "iip-lock" : ""}`} type="number" min="0" placeholder="Unit price" readOnly={priceLocked} tabIndex={priceLocked ? -1 : undefined} title={priceLocked ? "The price comes from the list" : undefined} value={price} onChange={(e) => setPrice(e.target.value)} /></div>}
                <div className="iip-fld iip-fld-btn"><label aria-hidden="true">&nbsp;</label><button type="submit" className="iip-btn" disabled={adding || addingQ || !canAdd}>{adding || addingQ ? <Spinner size="sm" /> : <Icon icon={mode === "THIRD" ? "mdi:send-outline" : "mdi:plus"} width="18" height="18" />} {mode === "THIRD" ? "Request" : "Add"}</button></div>
              </div>
            </form>
            <div className="iip-note iip-note-s"><Icon icon="mdi:information-outline" width="14" height="14" style={{ flex: "none", marginTop: 2 }} />
              <span>{mode === "THIRD" ? "Inventory is asked for a price. The item is on the invoice when the price comes." : mode === "ITEM" ? "An inventory item is sent to Inventory & Spare Parts as an order. The stock goes down when Inventory issues it to the job." : mode === "REPAIR" ? "Pick a repair from the list, or type your own repair name and a price." : "Type a name and a price to add any other charge to the invoice."}</span></div>
          </div>
        ) : (
          <div className="iip-locked"><Icon icon="mdi:lock-outline" width="18" height="18" /> {inv.status === "CANCELLED" ? "The invoice is cancelled." : "The invoice already has a payment, so its items are locked."}</div>
        )}
      </section>
      </div>
      <section className="iip-card">
        <div className="iip-card-h">
          <span>Items on the invoice<small>{lines.length} item{lines.length === 1 ? "" : "s"}</small></span>
          <span className="iip-hr">{adj && open && <button type="button" className="iip-adjbtn" onClick={editJobAdj} title="Change the price adjustment of the whole job"><Icon icon="mdi:percent-outline" width="14" height="14" /> Job adjustment: Repairs {sgn(adj.repairPct)} · Parts {sgn(adj.sparePct)}</button>}
          <span className={`iip-state ${open ? "open" : ""}`}><Icon icon={open ? "mdi:pencil-outline" : "mdi:lock-outline"} width="14" height="14" /> {open ? "Open for changes" : inv.status === "CANCELLED" ? "Cancelled" : "Locked"}</span></span>
        </div>
        {lines.length === 0 ? (
          <div className="iip-empty"><Icon icon="mdi:clipboard-text-outline" width="44" height="44" /><b>No items yet</b>Add a repair or an inventory item below.</div>
        ) : (
          <div className="table-responsive">
            <table className="iip-table">
              <thead><tr><th>Item</th><th className="r" style={{ width: 150 }}>Qty</th><th className="r iip-hide-sm">Unit price</th><th className="r">Amount</th><th style={{ width: 52 }} /></tr></thead>
              <tbody>
                {groups.map((g) => (
                  <Fragment key={g.id}>
                    <tr className="iip-grp"><td colSpan={5}><div className="iip-gt"><Icon icon={g.icon} width="16" height="16" /> {g.title}<span>{g.items.length} · {money(g.items.reduce((s, l) => s + amt(l), 0))}</span></div></td></tr>
                    {g.items.map((l) => (
                      <tr key={l.id} className="iip-row">
                        <td className="iip-c-name"><div className="iip-name">{l.description}</div>{tags(l)}{adj?.lines?.[l.id] && (open && perm.edit !== false
                          ? <button type="button" className={`iip-pct ${adj.lines[l.id].own != null ? "own" : ""}`} onClick={() => editLineAdj(l)} title="Change the price adjustment of this item"><Icon icon="mdi:percent-outline" width="11" height="11" /> {sgn(adj.lines[l.id].pct)}{adj.lines[l.id].own != null ? " (own)" : ""}</button>
                          : <em className="iip-tag">{sgn(adj.lines[l.id].pct)}</em>)}<div className="iip-each">{money(l.unitPrice)} each</div></td>
                        <td className="r iip-c-qty">
                          {open && l.editQty ? (
                            <span className="iip-step">
                              <button type="button" aria-label="Decrease the quantity" disabled={l.qty <= 1} onClick={() => saveQty(l, l.qty - 1)}>&minus;</button>
                              <input key={`${l.id}-${l.qty}-${qk}`} type="number" min="1" step="any" defaultValue={l.qty} aria-label="Quantity" onBlur={(e) => saveQty(l, e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } }} />
                              <button type="button" aria-label="Increase the quantity" onClick={() => saveQty(l, l.qty + 1)}>+</button>
                            </span>
                          ) : <span className="num fw-semibold">{l.qty}</span>}
                        </td>
                        <td className="r num iip-hide-sm">{money(l.unitPrice)}</td>
                        <td className="r num fw-bold iip-c-amt">{money(amt(l))}</td>
                        <td className="r iip-c-act">{canRemove(l) && <button type="button" className="iip-ico" title="Remove" aria-label="Remove this item" onClick={() => remove(l)}><Icon icon="mdi:trash-can-outline" width="18" height="18" /></button>}</td>
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
              <tfoot><tr className="iip-foot"><td colSpan={3} className="r">Items total</td><td className="r num big">{money(total)}</td><td className="iip-foot-sp" /></tr></tfoot>
            </table>
          </div>
        )}
      </section>

      {waitingItems.length > 0 && (
        <section className="iip-card">
          <div className="iip-card-h"><span>Awaiting customer approval<small>{waitingItems.length} item{waitingItems.length === 1 ? "" : "s"}</small></span><span className="iip-state"><Icon icon="mdi:account-clock-outline" width="14" height="14" /> Not on the invoice / Bay board yet</span></div>
          {waitingItems.map((x) => (
            <div className="iip-q iip-ap" key={x.id}>
              <div className="iip-q-t"><b>{x.name}{x.brand ? ` (${x.brand})` : ""}</b><small>Qty {x.qty} &middot; {money(x.amount)}{x.byName ? ` \u00b7 added by ${x.byName}` : ""}</small></div>
              {open && <button type="button" className="iip-ap-ok" onClick={() => approvePending(x)}><Icon icon="mdi:check-bold" width="16" height="16" /> Customer approved</button>}
              {open && <button type="button" className="iip-ico" title="Customer did not approve" aria-label="Customer did not approve" onClick={() => rejectPending(x)}><Icon icon="mdi:close" width="18" height="18" /></button>}
            </div>
          ))}
          <div className="iip-ap-note">These items are not on the invoice, Inventory has not been asked and the Bay board does not show them yet. Press "Customer approved" when the customer agrees.</div>
        </section>
      )}
      {quotes.length > 0 && (
        <section className="iip-card">
          <div className="iip-card-h"><span>Waiting for a price<small>{quotes.length} third party item{quotes.length === 1 ? "" : "s"}</small></span><span className="iip-state"><Icon icon="mdi:clock-outline" width="14" height="14" /> Inventory is getting the price</span></div>
          {quotes.map((q) => (
            <div className="iip-q" key={q.id}>
              <Thumb url={q.photoUrl} title={q.description} onZoom={setZoom} />
              <div className="iip-q-t"><b>{q.description}</b><small>Qty {q.qty}</small></div>
              <em className="iip-tag warn"><Icon icon="mdi:clock-outline" width="12" height="12" /> Waiting for the price</em>
              {open && <button type="button" className="iip-ico" title="Cancel the request" aria-label="Cancel the request" onClick={() => dropQuote(q)}><Icon icon="mdi:trash-can-outline" width="18" height="18" /></button>}
            </div>
          ))}
        </section>
      )}
      {zoom && <Lightbox photo={zoom} onClose={() => setZoom(null)} />}
    </div>
  );
}