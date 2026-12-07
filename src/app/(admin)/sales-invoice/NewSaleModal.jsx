"use client";

// Finance > Sales Invoice > "Create Invoice"   ->   src\app\(admin)\sales-invoice\NewSaleModal.jsx
// A counter sale (no job). Full-screen "point of sale" window:
//   1. Customer  (walk-in in one click, or find an existing customer)
//   2. Items     (two searches side by side: Spare parts (Inventory) and Repairs (repair types); custom line on demand)
//   3. Receipt   (live total, what is still missing, Create invoice)   -> then the normal invoice window opens.
// Keys:  S or /  = spare parts search      R = repairs search      Up / Down / Enter = pick a result      Esc = clear the search      Ctrl + Enter = create the invoice
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Modal, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import { useCreateSaleInvoiceMutation, useSearchSaleCustomersQuery, useSearchSalePartsQuery, useLazySearchSalePartsQuery, useSearchSaleServicesQuery } from "./salesInvoiceApi";

const money = (n) => Number(n || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const useDebounced = (v, ms = 250) => { const [d, setD] = useState(v); useEffect(() => { const h = setTimeout(() => setD(v), ms); return () => clearTimeout(h); }, [v, ms]); return d; };
const KIND = { part: ["Inventory", "mdi:package-variant-closed"], service: ["Repair", "mdi:wrench-outline"], manual: ["Custom", "mdi:pencil-outline"] };

// FIFO selling layers of a stock item, oldest first: [{ qty, price }]. Returns how the sold qty splits over them, e.g. [{ qty: 1, price: 330 }, { qty: 1, price: 440 }]
const fifoSplit = (layers, qty) => {
  const q = Number(qty);
  if (!Array.isArray(layers) || !layers.length || !(q > 0)) return [];
  const out = []; let left = q;
  for (const l of layers) { if (left <= 0) break; const take = Math.min(left, Number(l.qty) || 0); if (take > 0) { out.push({ qty: take, price: Number(l.price) || 0 }); left -= take; } }
  if (left > 0) out.push({ qty: left, price: Number(layers[layers.length - 1].price) || 0 });   // more than the stock: the rest at the last price (the stock check stops the sale)
  return out.reduce((a, x) => { const p = a[a.length - 1]; if (p && p.price === x.price) p.qty += x.qty; else a.push({ ...x }); return a; }, []);   // same price in a row = one piece of the split
};
const lineAmt = (l) => (l.kind === "part" && l.autoPrice && l.layers?.length ? fifoSplit(l.layers, l.qty).reduce((s, x) => s + x.qty * x.price, 0) : (Number(l.qty) || 0) * (Number(l.unitPrice) || 0));

const CSS = `
.modal-backdrop.ns-blur { background: rgba(15,23,42,.45); backdrop-filter: blur(6px); } .modal-backdrop.ns-blur.show { opacity: 1; }
.ns-modal.modal-dialog { max-width: none; width: 100vw; margin: 0; height: 100vh; }
.ns-modal .modal-content { height: 100vh; border: 0; border-radius: 0; background: #f1f5f9; font-family: Inter, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #0f172a; font-size: .92rem; overflow: hidden; }
.ns-modal .modal-body { padding: 0; display: flex; flex-direction: column; min-height: 0; overflow: hidden; background: #f1f5f9; }
.ns-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 20px; background: #fff; border-bottom: 1px solid #e2e8f0; flex: none; }
.ns-bar-l { display: flex; align-items: center; gap: 12px; } .ns-ic { width: 38px; height: 38px; border-radius: 10px; background: #0f172a; color: #fff; display: grid; place-items: center; }
.ns-t { font-weight: 700; font-size: 1rem; line-height: 1.2; } .ns-s { color: #64748b; font-size: .8rem; }
.ns-x { width: 38px; height: 38px; border: 1px solid #cbd5e1; border-radius: 10px; background: #fff; display: grid; place-items: center; cursor: pointer; } .ns-x:hover { background: #f1f5f9; }
.ns-layout { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) 390px; gap: 20px; padding: 20px; max-width: 1700px; width: 100%; margin: 0 auto; }
.ns-main, .ns-aside { min-width: 0; min-height: 0; overflow-y: auto; scrollbar-width: thin; display: flex; flex-direction: column; gap: 16px; }
.ns-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; box-shadow: 0 1px 2px rgba(15,23,42,.04), 0 8px 24px rgba(15,23,42,.05); padding: 18px 22px; }
.ns-h { font-size: .95rem; font-weight: 700; margin: 0 0 14px; display: flex; align-items: center; gap: 8px; } .ns-step { width: 22px; height: 22px; border-radius: 50%; background: #0f172a; color: #fff; font-size: .72rem; display: grid; place-items: center; } .ns-step.ok { background: #15803d; }
.ns-count { background: #e2e8f0; color: #334155; border-radius: 999px; padding: 0 9px; font-size: .75rem; }
.ns-lbl { display: block; font-size: .7rem; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #64748b; margin: 0 0 4px; }
.ns-in { width: 100%; height: 42px; padding: 0 12px; border: 1px solid #cbd5e1; border-radius: 10px; background: #fff; font-size: .92rem; color: #0f172a; outline: 0; transition: border-color .12s, box-shadow .12s; min-width: 0; }
.ns-in:focus { border-color: #0f172a; box-shadow: 0 0 0 3px rgba(15,23,42,.12); } .ns-in.sm { height: 36px; text-align: right; padding: 0 8px; }
/* customer */
.ns-chips { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; align-items: center; }
.ns-chip { display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 14px; border: 1.5px solid #cbd5e1; border-radius: 999px; background: #fff; font-weight: 600; font-size: .84rem; color: #334155; cursor: pointer; } .ns-chip:hover { border-color: #0f172a; }
.ns-chip.on { background: #0f172a; border-color: #0f172a; color: #fff; }
.ns-picked { display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 14px; border: 1.5px solid #15803d; background: #f0fdf4; border-radius: 12px; margin-bottom: 12px; } .ns-picked b { flex: 1; min-width: 0; overflow-wrap: anywhere; } .ns-picked small { color: #166534; }
.ns-picked button { border: 0; background: #dcfce7; border-radius: 8px; width: 30px; height: 30px; display: grid; place-items: center; color: #166534; cursor: pointer; }
.ns-cust { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; } .ns-cust .wide { grid-column: span 2; }
.ns-find { position: relative; } .ns-find > svg.mag { position: absolute; left: 12px; top: 13px; color: #94a3b8; pointer-events: none; } .ns-find .ns-in { padding-left: 38px; }
.ns-kbd { position: absolute; right: 10px; top: 9px; border: 1px solid #cbd5e1; border-bottom-width: 2px; border-radius: 6px; padding: 0 7px; font-size: .74rem; color: #64748b; background: #f8fafc; line-height: 22px; pointer-events: none; }
.ns-pick { position: absolute; z-index: 8; left: 0; right: 0; top: 46px; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; box-shadow: 0 16px 40px rgba(15,23,42,.18); max-height: 380px; overflow: auto; }
.ns-grp { position: sticky; top: 0; z-index: 1; background: #f8fafc; padding: 6px 14px; font-size: .68rem; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #64748b; border-bottom: 1px solid #eef2f6; display: flex; align-items: center; gap: 6px; }
.ns-opt { display: flex; justify-content: space-between; align-items: center; gap: 12px; width: 100%; text-align: left; border: 0; border-top: 1px solid #f1f5f9; background: #fff; padding: 9px 14px; cursor: pointer; }
.ns-opt.hi, .ns-opt:hover:not(:disabled) { background: #f1f5f9; } .ns-opt:disabled { opacity: .5; cursor: not-allowed; }
.ns-opt .nm { min-width: 0; overflow-wrap: anywhere; } .ns-opt small { color: #64748b; display: block; } .ns-opt .rt { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.ns-ok { color: #15803d; font-weight: 600; font-size: .78rem; } .ns-low { color: #b45309; font-weight: 600; font-size: .78rem; } .ns-no { color: #94a3b8; font-weight: 600; font-size: .78rem; } .ns-note { padding: 14px; color: #64748b; text-align: center; }
.ns-two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; } .ns-two .ns-lbl { display: flex; align-items: center; gap: 5px; }
.ns-d small.ns-low { color: #b45309; font-weight: 600; }
.ns-add2 { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; margin-top: 12px; border: 1.5px dashed #94a3b8; border-radius: 10px; background: #f8fafc; color: #334155; font-weight: 600; font-size: .88rem; padding: 10px 12px; cursor: pointer; } .ns-add2:hover { border-color: #0f172a; color: #0f172a; background: #f1f5f9; } .ns-add2 kbd { background: #fff; border: 1px solid #cbd5e1; border-bottom-width: 2px; border-radius: 5px; padding: 0 6px; font-size: .72rem; color: #475569; }
.ns-note .ns-addq { display: block; margin-top: 6px; border: 0; background: transparent; padding: 0; color: #0f172a; font-weight: 600; text-decoration: underline; cursor: pointer; text-align: left; }
.ns-man { display: grid; grid-template-columns: minmax(0, 1fr) 90px 140px auto auto; gap: 8px; margin-top: 10px; padding: 12px; border: 1px dashed #94a3b8; border-radius: 12px; background: #f8fafc; }
.ns-btn { height: 42px; padding: 0 18px; border: 0; border-radius: 10px; background: #0f172a; color: #fff; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; justify-content: center; } .ns-btn:hover { background: #1e293b; } .ns-btn:disabled { opacity: .6; cursor: not-allowed; }
.ns-btn.ghost { background: #fff; color: #334155; border: 1px solid #cbd5e1; } .ns-btn.ghost:hover { background: #f1f5f9; }
/* lines */
.ns-row { display: grid; grid-template-columns: 26px minmax(0, 1fr) 118px 120px 120px 34px; gap: 0 12px; align-items: center; padding: 10px 4px; border-bottom: 1px solid #eef2f6; }
.ns-row-h { font-size: .7rem; font-weight: 700; letter-spacing: .07em; text-transform: uppercase; color: #64748b; border-bottom: 1px solid #cbd5e1; padding: 8px 4px; }
.ns-r { text-align: right; } .ns-n { color: #94a3b8; font-size: .8rem; } .ns-d { font-weight: 600; overflow-wrap: anywhere; } .ns-d small { display: block; font-weight: 500; color: #64748b; } .ns-d small.warn { color: #b91c1c; font-weight: 700; }
.ns-tag { margin-left: 8px; font-size: .64rem; font-weight: 700; padding: 1px 8px; border-radius: 999px; background: #0f172a; color: #fff; vertical-align: middle; } .ns-tag.s { background: #475569; } .ns-tag.m { background: #94a3b8; }
.ns-qty { display: inline-flex; align-items: center; border: 1px solid #cbd5e1; border-radius: 10px; overflow: hidden; background: #fff; height: 36px; } .ns-qty button { width: 32px; height: 100%; border: 0; background: #f8fafc; color: #334155; font-size: 1.05rem; cursor: pointer; } .ns-qty button:hover { background: #e2e8f0; }
.ns-qty input { width: 48px; border: 0; text-align: center; outline: 0; font-weight: 600; height: 100%; min-width: 0; }
.ns-del { width: 30px; height: 30px; border: 0; border-radius: 8px; background: transparent; color: #94a3b8; display: grid; place-items: center; cursor: pointer; } .ns-del:hover { background: #fee2e2; color: #b91c1c; }
.ns-empty { padding: 38px 10px; text-align: center; color: #64748b; } .ns-empty svg { color: #cbd5e1; display: block; margin: 0 auto 8px; } .ns-empty b { color: #334155; display: block; margin-bottom: 2px; }
/* receipt */
.ns-sum { border-radius: 16px; padding: 18px 22px; background: linear-gradient(145deg, #0f172a, #1e293b); color: #fff; box-shadow: 0 8px 24px rgba(15,23,42,.18); }
.ns-sum small.cap { color: #cbd5e1; text-transform: uppercase; letter-spacing: .08em; font-weight: 700; font-size: .7rem; } .ns-amt { font-size: 2.1rem; font-weight: 800; letter-spacing: -.02em; margin: 2px 0 8px; font-variant-numeric: tabular-nums; }
.ns-line { display: flex; justify-content: space-between; gap: 10px; color: #cbd5e1; font-size: .84rem; padding: 3px 0; } .ns-line span:last-child { text-align: right; overflow-wrap: anywhere; }
.ns-todo { margin: 12px 0 0; padding: 10px 0 0; border-top: 1px solid rgba(255,255,255,.14); list-style: none; font-size: .82rem; } .ns-todo li { display: flex; align-items: center; gap: 8px; color: #cbd5e1; padding: 2px 0; } .ns-todo li.ok { color: #86efac; }
.ns-go { width: 100%; margin-top: 14px; height: 50px; border: 0; border-radius: 12px; background: #fff; color: #0f172a; font-weight: 700; font-size: 1rem; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; } .ns-go:hover { background: #e2e8f0; } .ns-go:disabled { opacity: .55; cursor: not-allowed; }
.ns-hint { text-align: center; color: #94a3b8; font-size: .72rem; margin-top: 8px; }
.ns-tip { color: #64748b; font-size: .82rem; line-height: 1.5; } .ns-tip li { margin-bottom: 4px; }
.ns-split { display: flex; flex-direction: column; align-items: flex-end; gap: 1px; font-size: .82rem; font-variant-numeric: tabular-nums; line-height: 1.25; } .ns-split small { color: #334155; font-weight: 600; }
.ns-split button { border: 0; background: transparent; padding: 0; color: #64748b; font-size: .72rem; text-decoration: underline; cursor: pointer; }
.ns-mbar { display: none; }
@media (max-width: 1100px) { .ns-layout { grid-template-columns: 1fr; overflow-y: auto; } .ns-main, .ns-aside { overflow: visible; } .ns-aside { display: none; }
  .ns-mbar { display: flex; flex: none; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 14px calc(10px + env(safe-area-inset-bottom)); background: #0f172a; color: #fff; } .ns-mbar small { display: block; color: #cbd5e1; font-size: .7rem; text-transform: uppercase; letter-spacing: .06em; } .ns-mbar b { font-size: 1.25rem; font-variant-numeric: tabular-nums; }
  .ns-mbar button { height: 44px; padding: 0 20px; border: 0; border-radius: 11px; background: #fff; color: #0f172a; font-weight: 700; display: inline-flex; align-items: center; gap: 6px; } .ns-mbar button:disabled { opacity: .55; } }
@media (max-width: 760px) {
  .ns-two { grid-template-columns: 1fr; } .ns-layout { padding: 12px; gap: 14px; } .ns-card { padding: 16px; } .ns-cust { grid-template-columns: 1fr 1fr; } .ns-cust .wide { grid-column: span 2; } .ns-kbd { display: none; }
  .ns-man { grid-template-columns: 1fr 1fr; } .ns-man > :first-child { grid-column: span 2; } .ns-man > :nth-child(4), .ns-man > :nth-child(5) { grid-column: span 1; }
  .ns-row-h { display: none; } .ns-row { grid-template-columns: 24px minmax(0, 1fr) 34px; gap: 8px 10px; padding: 12px 2px; } .ns-row > :nth-child(3) { grid-column: 2; justify-self: start; } .ns-row > :nth-child(4) { grid-column: 2; } .ns-row > :nth-child(5) { grid-column: 2; text-align: left; font-weight: 700; } .ns-row > :nth-child(6) { grid-column: 3; grid-row: 1; }
}`;

export default function NewSaleModal({ onHide, onCreated }) {
  const [cust, setCust] = useState({ customerId: null, customerName: "", phone: "", regNo: "" });
  const [cq, setCq] = useState("");
  const [qP, setQP] = useState("");     // spare parts search
  const [qS, setQS] = useState("");     // repairs search
  const [hiP, setHiP] = useState(0);
  const [hiS, setHiS] = useState(0);
  const [lines, setLines] = useState([]);                       // { key, kind, partId, description, qty, unitPrice, available, dept }
  const [showManual, setShowManual] = useState(false);
  const [manual, setManual] = useState({ description: "", qty: "1", unitPrice: "" });
  const [create, { isLoading }] = useCreateSaleInvoiceMutation();
  const partRef = useRef(null), servRef = useRef(null);
  const dcq = useDebounced(cq), dqP = useDebounced(qP), dqS = useDebounced(qS);
  const { data: customers = [], isFetching: loadC } = useSearchSaleCustomersQuery(dcq, { skip: dcq.length < 2 });
  const { data: parts = [], isFetching: loadP } = useSearchSalePartsQuery(dqP, { skip: dqP.length < 2 });
  const [fetchParts] = useLazySearchSalePartsQuery();
  const { data: services = [], isFetching: loadS } = useSearchSaleServicesQuery(dqS, { skip: dqS.length < 2 });

  const total = useMemo(() => lines.reduce((s, l) => s + lineAmt(l), 0), [lines]);
  const qtySum = useMemo(() => lines.reduce((s, l) => s + (Number(l.qty) || 0), 0), [lines]);
  const fail = (text) => Swal.fire({ title: "Please check", text, icon: "error", confirmButtonColor: "#111" });
  // FIFO selling price: the oldest stock is sold first at ITS price, the next layer at its own price (e.g. 1 x 330 + 1 x 440 = 770 for 2 pieces).
  // The line shows the weighted unit price (770 / 2 = 385) so the amount is exact. A price typed by hand (autoPrice off) is left alone.
  const fifoUnit = (layers, qty, fallback) => {
    const q = Number(qty);
    if (!Array.isArray(layers) || !layers.length || !(q > 0)) return fallback;
    let left = q, sum = 0, last = layers[layers.length - 1].price;
    for (const l of layers) { const take = Math.min(left, l.qty); sum += take * l.price; left -= take; if (left <= 0) break; last = l.price; }
    if (left > 0) sum += left * last;   // more than the stock: the rest at the last layer price (the stock check stops the sale anyway)
    return Math.round((sum / q) * 10000) / 10000;
  };
  const withFifo = (l, qty) => (l.kind === "part" && l.autoPrice && l.layers?.length ? { ...l, qty: String(qty), unitPrice: String(fifoUnit(l.layers, qty, Number(l.unitPrice))) } : { ...l, qty: String(qty) });
  const setLine = (key, patch) => setLines((a) => a.map((l) => {
    if (l.key !== key) return l;
    if (patch.unitPrice !== undefined) return { ...l, ...patch, autoPrice: false };            // typed by hand
    if (patch.qty !== undefined) return { ...withFifo(l, patch.qty), ...Object.fromEntries(Object.entries(patch).filter(([k]) => k !== "qty")) };
    return { ...l, ...patch };
  }));
  const bump = (a, key, make) => { const ex = a.find((l) => l.key === key); return ex ? a.map((l) => (l === ex ? withFifo(l, Number(l.qty) + 1) : l)) : [...a, make()]; };

  const addPart = (p) => { setLines((a) => bump(a, `p${p.id}`, () => ({ key: `p${p.id}`, kind: "part", partId: p.id, description: [p.name, p.brand].filter(Boolean).join(" - "), qty: "1", unitPrice: String(fifoUnit(p.layers, 1, p.price ?? "")), available: p.available, layers: p.layers || [], autoPrice: true }))); setQP(""); setHiP(0); partRef.current?.focus(); };
  const addService = (s) => { setLines((a) => bump(a, `s${s.id}`, () => ({ key: `s${s.id}`, kind: "service", partId: null, description: `${s.parent} > ${s.name}`, qty: "1", unitPrice: s.price > 0 ? String(s.price) : "", dept: s.department }))); setQS(""); setHiS(0); servRef.current?.focus(); };
  const openManual = (desc = "") => { setManual((m) => ({ ...m, description: desc || m.description })); setShowManual(true); setQP(""); setQS(""); };   // a typed-in item (not in the lists), optionally with what was searched
  const addManual = () => {
    const unit = Number(manual.unitPrice), qty = Number(manual.qty);
    if (!manual.description.trim()) return fail("Enter the description.");
    if (!(unit > 0) || !(qty > 0)) return fail("Enter the quantity and the price.");
    setLines((a) => [...a, { key: `m${Date.now()}`, kind: "manual", partId: null, description: manual.description.trim(), qty: String(qty), unitPrice: String(unit) }]);
    setManual({ description: "", qty: "1", unitPrice: "" });
  };

  useEffect(() => { setHiP(0); }, [dqP]);
  useEffect(() => { setHiS(0); }, [dqS]);
  const keyNav = (n, hi, setHi, list, pick, clear) => (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setHi(Math.min(hi + 1, Math.max(list.length - 1, 0))); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHi(Math.max(hi - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); if (list[hi]) pick(list[hi]); }
    else if (e.key === "Escape") { if (n) { e.stopPropagation(); clear(); } }
  };
  const pickPart = (p) => { if (p.available > 0) addPart(p); };
  // Barcode scanner: it types the code and presses Enter at once (before the search above has answered). The code is looked up straight away:
  // the item whose barcode / SKU / part no is exactly the code (or the only item found) is added; scanning the same item again adds one more.
  const scan = async (raw) => {
    const code = raw.trim();
    if (code.length < 3) return;
    try {
      const rows = await fetchParts(code, true).unwrap();
      const same = (v) => v && String(v).trim().toLowerCase() === code.toLowerCase();
      const hit = rows.find((r) => same(r.barcode) || same(r.sku) || same(r.partNo)) || (rows.length === 1 ? rows[0] : null);
      if (!hit) return;                                              // several matches: the list shows them
      if (hit.available <= 0) { fail(`"${hit.name}" is out of stock.`); return; }
      addPart(hit);
    } catch (_) { /* the list below shows what was found */ }
  };
  const onPartKey = (e) => {
    if (e.key === "Enter" && qP.trim().length >= 3 && (dqP !== qP || !parts[hiP])) { e.preventDefault(); scan(qP); return; }   // typed by a scanner (or too quick for the search): look the code up now
    keyNav(qP, hiP, setHiP, parts, pickPart, () => setQP(""))(e);
  };

  const problems = [];
  if (!cust.customerName.trim()) problems.push("Customer name");
  if (!lines.length) problems.push("At least one item");
  const stockBad = (l) => l.partId && l.available != null && Number(l.qty) > l.available;

  const submit = useCallback(async () => {
    if (isLoading) return;
    if (!cust.customerName.trim()) return fail("Enter the customer name (or pick a customer).");
    if (!lines.length) return fail("Add at least one item.");
    for (const l of lines) {
      if (!(Number(l.qty) > 0) || !(Number(l.unitPrice) > 0)) return fail(`Check the quantity / price of "${l.description}".`);
      if (stockBad(l)) return fail(`"${l.description}": only ${l.available} in stock.`);
    }
    try {
      const r = await create({
        customerId: cust.customerId || undefined, customerName: cust.customerName.trim(), phone: cust.phone.trim() || undefined, regNo: cust.regNo.trim() || undefined,
        // a stock item sold over several FIFO layers goes as one line per price (the oldest layer is taken first), so each line has its own exact price
        lines: lines.flatMap((l) => (l.kind === "part" && l.autoPrice && fifoSplit(l.layers, l.qty).length > 1
          ? fifoSplit(l.layers, l.qty).map((x) => ({ partId: l.partId || undefined, description: l.description, qty: x.qty, unitPrice: x.price }))
          : [{ partId: l.partId || undefined, description: l.description, qty: Number(l.qty), unitPrice: Number(l.unitPrice) }])),
      }).unwrap();
      onCreated?.(r.ref);
    } catch (ex) { fail(ex?.data?.message || "Could not create the invoice."); }
  }, [cust, lines, isLoading, create, onCreated]); // eslint-disable-line react-hooks/exhaustive-deps

  // keyboard shortcuts: "/" = search, Ctrl/Cmd + Enter = create
  useEffect(() => {
    const h = (e) => {
      const tag = (e.target?.tagName || "").toLowerCase();
      const typing = tag === "input" || tag === "textarea" || tag === "select";
      if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === "/" || e.key === "s" || e.key === "S") { e.preventDefault(); partRef.current?.focus(); }
        else if (e.key === "r" || e.key === "R") { e.preventDefault(); servRef.current?.focus(); }
        else if (e.key === "m" || e.key === "M") { e.preventDefault(); openManual(); }
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); submit(); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [submit]);
  useEffect(() => { const t = setTimeout(() => partRef.current?.focus(), 150); return () => clearTimeout(t); }, []);

  const close = async () => {
    if (isLoading) return;
    if (lines.length) {
      const c = await Swal.fire({ title: "Discard this invoice?", text: `${lines.length} item${lines.length === 1 ? "" : "s"} will be lost.`, icon: "warning", showCancelButton: true, confirmButtonText: "Discard", confirmButtonColor: "#c8102e" });
      if (!c.isConfirmed) return;
    }
    onHide();
  };

  const walkIn = cust.customerName === "Walk-in customer" && !cust.customerId;

  return (
    <Modal show onHide={close} dialogClassName="ns-modal" backdropClassName="ns-blur" backdrop="static" keyboard={!isLoading}>
      <style>{CSS}</style>
      <Modal.Body>
        <div className="ns-bar">
          <div className="ns-bar-l">
            <span className="ns-ic"><Icon icon="mdi:cash-register" width="22" height="22" /></span>
            <div><div className="ns-t">New invoice</div><div className="ns-s">Counter sale · no job</div></div>
          </div>
          <button type="button" className="ns-x" onClick={close} disabled={isLoading} aria-label="Close"><Icon icon="mdi:close" width="20" height="20" /></button>
        </div>

        <div className="ns-layout">
          <div className="ns-main">
            {/* 1. customer */}
            <div className="ns-card">
              <h3 className="ns-h"><span className={`ns-step ${cust.customerName.trim() ? "ok" : ""}`}>{cust.customerName.trim() ? <Icon icon="mdi:check" width="14" height="14" /> : "1"}</span> Customer</h3>
              {cust.customerId ? (
                <div className="ns-picked">
                  <Icon icon="mdi:account-check-outline" width="22" height="22" color="#166534" />
                  <b>{cust.customerName}<small> {cust.phone ? `· ${cust.phone}` : ""}</small></b>
                  <button type="button" aria-label="Choose another customer" title="Change" onClick={() => setCust({ customerId: null, customerName: "", phone: "", regNo: cust.regNo })}><Icon icon="mdi:close" width="16" height="16" /></button>
                </div>
              ) : (
                <>
                  <div className="ns-chips">
                    <button type="button" className={`ns-chip ${walkIn ? "on" : ""}`} onClick={() => setCust((c) => ({ ...c, customerId: null, customerName: "Walk-in customer" }))}><Icon icon="mdi:walk" width="16" height="16" /> Walk-in customer</button>
                    <span className="ns-s">or find an existing customer</span>
                  </div>
                  <div className="ns-find mb-3">
                    <Icon className="mag" icon="mdi:magnify" width="18" height="18" />
                    <input className="ns-in" placeholder="Search by name, phone or vehicle number" value={cq} onChange={(e) => setCq(e.target.value)} />
                    {dcq.length >= 2 && cq && (
                      <div className="ns-pick">
                        {!customers.length && <div className="ns-note">{loadC ? <Spinner size="sm" /> : "No customer found. Type the name below."}</div>}
                        {customers.map((c) => (
                          <button key={c.id} type="button" className="ns-opt" onClick={() => {
                            // the vehicle that matched the search (or the only vehicle of the customer) goes into "Vehicle no"
                            const reg = c.matchedReg || (c.vehicles?.length === 1 ? c.vehicles[0] : "");
                            setCust((x) => ({ ...x, customerId: c.id, customerName: c.name, phone: c.phone || "", regNo: reg ? String(reg).toUpperCase() : x.regNo })); setCq("");
                          }}>
                            <span className="nm">{c.name}<small>{(c.vehicles || []).length ? (c.vehicles || []).join(" · ") : "No vehicle saved"}</small></span>
                            <span className="rt">{c.matchedReg && <span className="ns-tag" style={{ marginLeft: 0 }}>{c.matchedReg}</span>}<small>{c.phone}</small></span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="ns-cust">
                    <div className="wide"><label className="ns-lbl">Customer name *</label><input className="ns-in" value={cust.customerName} onChange={(e) => setCust({ ...cust, customerName: e.target.value, customerId: null })} placeholder="Name on the invoice" /></div>
                    <div><label className="ns-lbl">Phone</label><input className="ns-in" inputMode="tel" value={cust.phone} onChange={(e) => setCust({ ...cust, phone: e.target.value })} placeholder="For the payment SMS" /></div>
                    <div><label className="ns-lbl">Vehicle no</label><input className="ns-in" value={cust.regNo} onChange={(e) => setCust({ ...cust, regNo: e.target.value.toUpperCase() })} placeholder="Optional" /></div>
                  </div>
                </>
              )}
              {cust.customerId && (
                <div className="ns-cust" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)" }}>
                  <div><label className="ns-lbl">Phone</label><input className="ns-in" inputMode="tel" value={cust.phone} onChange={(e) => setCust({ ...cust, phone: e.target.value })} /></div>
                  <div><label className="ns-lbl">Vehicle no</label><input className="ns-in" value={cust.regNo} onChange={(e) => setCust({ ...cust, regNo: e.target.value.toUpperCase() })} placeholder="Optional" /></div>
                </div>
              )}
            </div>

            {/* 2. items */}
            <div className="ns-card">
              <h3 className="ns-h"><span className={`ns-step ${lines.length ? "ok" : ""}`}>{lines.length ? <Icon icon="mdi:check" width="14" height="14" /> : "2"}</span> Items <span className="ns-count">{lines.length}</span></h3>

              <div className="ns-two">
                {/* spare parts */}
                <div>
                  <label className="ns-lbl"><Icon icon={KIND.part[1]} width="13" height="13" /> Spare parts</label>
                  <div className="ns-find">
                    <Icon className="mag" icon="mdi:magnify" width="18" height="18" />
                    <input ref={partRef} className="ns-in" value={qP} onChange={(e) => setQP(e.target.value)} autoComplete="off"
                      onKeyDown={onPartKey} placeholder="Name, part no, brand, or scan a barcode" />
                    {!qP && <span className="ns-kbd">S</span>}
                    {dqP.length >= 2 && qP && (
                      <div className="ns-pick" role="listbox">
                        {loadP && !parts.length && <div className="ns-note"><Spinner size="sm" /></div>}
                        {!loadP && !parts.length && <div className="ns-note">No spare part found for "{qP}"<button type="button" className="ns-addq" onClick={() => openManual(qP.trim())}>Add "{qP.trim()}" as a custom item</button></div>}
                        {parts.map((p, i) => (
                          <button key={p.id} type="button" role="option" aria-selected={hiP === i} className={`ns-opt ${hiP === i ? "hi" : ""}`} disabled={p.available <= 0} onMouseEnter={() => setHiP(i)} onClick={() => pickPart(p)}>
                            <span className="nm">{p.name}<small>{[p.brand, p.partNo].filter(Boolean).join(" · ")}</small></span>
                            <span className="rt">{money(p.price)}<small className={p.available <= 0 ? "ns-no" : p.available <= 3 ? "ns-low" : "ns-ok"}>{p.available <= 0 ? "Out of stock" : `${p.available} in stock`}</small></span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                {/* repairs */}
                <div>
                  <label className="ns-lbl"><Icon icon={KIND.service[1]} width="13" height="13" /> Repairs</label>
                  <div className="ns-find">
                    <Icon className="mag" icon="mdi:magnify" width="18" height="18" />
                    <input ref={servRef} className="ns-in" value={qS} onChange={(e) => setQS(e.target.value)} autoComplete="off"
                      onKeyDown={keyNav(qS, hiS, setHiS, services, addService, () => setQS(""))} placeholder="Brake, service, wash, wheel alignment..." />
                    {!qS && <span className="ns-kbd">R</span>}
                    {dqS.length >= 2 && qS && (
                      <div className="ns-pick" role="listbox">
                        {loadS && !services.length && <div className="ns-note"><Spinner size="sm" /></div>}
                        {!loadS && !services.length && <div className="ns-note">No repair found for "{qS}"<button type="button" className="ns-addq" onClick={() => openManual(qS.trim())}>Add "{qS.trim()}" as a custom item</button></div>}
                        {services.map((sv, i) => (
                          <button key={sv.id} type="button" role="option" aria-selected={hiS === i} className={`ns-opt ${hiS === i ? "hi" : ""}`} onMouseEnter={() => setHiS(i)} onClick={() => addService(sv)}>
                            <span className="nm">{sv.parent} &gt; {sv.name}<small>{sv.department}</small></span>
                            <span className="rt">{sv.price > 0 ? money(sv.price) : <small>set the price</small>}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {!showManual ? (
                <button type="button" className="ns-add2" onClick={() => setShowManual(true)}><Icon icon="mdi:plus-circle-outline" width="17" height="17" /> Add a custom item (labour, service, other) <kbd>M</kbd></button>
              ) : (
                <div className="ns-man">
                  <input className="ns-in" autoFocus placeholder="Description" value={manual.description} onChange={(e) => setManual({ ...manual, description: e.target.value })} onKeyDown={(e) => e.key === "Enter" && addManual()} />
                  <input className="ns-in" type="number" min="0" inputMode="decimal" placeholder="Qty" value={manual.qty} onChange={(e) => setManual({ ...manual, qty: e.target.value })} />
                  <input className="ns-in" type="number" min="0" inputMode="decimal" placeholder="Unit price" value={manual.unitPrice} onChange={(e) => setManual({ ...manual, unitPrice: e.target.value })} onKeyDown={(e) => e.key === "Enter" && addManual()} />
                  <button type="button" className="ns-btn" onClick={addManual}><Icon icon="mdi:plus" width="18" height="18" /> Add</button>
                  <button type="button" className="ns-btn ghost" onClick={() => setShowManual(false)}>Cancel</button>
                </div>
              )}

              <div className="mt-3">
                {lines.length > 0 && <div className="ns-row ns-row-h"><span>#</span><span>Item</span><span className="ns-r">Qty</span><span className="ns-r">Unit price</span><span className="ns-r">Amount</span><span /></div>}
                {!lines.length && <div className="ns-empty"><Icon icon="mdi:cart-outline" width="42" height="42" /><b>No items yet</b>Search a spare part or a repair above (press <b style={{ display: "inline" }}>S</b> or <b style={{ display: "inline" }}>R</b>), or add a custom item.</div>}
                {lines.map((l, i) => (
                  <div className="ns-row" key={l.key}>
                    <span className="ns-n">{i + 1}</span>
                    <div className="ns-d">{l.description}<span className={`ns-tag ${l.kind === "service" ? "s" : l.kind === "manual" ? "m" : ""}`}>{KIND[l.kind][0]}</span>
                      {l.kind === "part" && (stockBad(l) ? <small className="warn">Only {l.available} in stock</small> : l.available - Number(l.qty) <= 2 ? <small className="ns-low">{l.available} in stock, {Math.max(0, l.available - Number(l.qty))} left after this sale</small> : <small>{l.available} in stock</small>)}
                      {l.kind === "service" && <small>{l.dept}</small>}</div>
                    <div className="ns-r">
                      <span className="ns-qty">
                        <button type="button" aria-label="Less" onClick={() => setLine(l.key, { qty: String(Math.max(1, (Number(l.qty) || 1) - 1)) })}>−</button>
                        <input type="number" min="0" inputMode="decimal" aria-label="Quantity" value={l.qty} onChange={(e) => setLine(l.key, { qty: e.target.value })} />
                        <button type="button" aria-label="More" onClick={() => setLine(l.key, { qty: String((Number(l.qty) || 0) + 1) })}>+</button>
                      </span>
                    </div>
                    {l.kind === "part" && l.autoPrice && fifoSplit(l.layers, l.qty).length > 1 ? (
                      <div className="ns-split" title="Oldest stock is sold first at its own price">
                        {fifoSplit(l.layers, l.qty).map((x, k) => <small key={k}>{x.qty} × {money(x.price)}</small>)}
                        <button type="button" onClick={() => setLine(l.key, { unitPrice: l.unitPrice })}>one price</button>
                      </div>
                    ) : (
                      <input className="ns-in sm" type="number" min="0" inputMode="decimal" aria-label="Unit price" value={l.unitPrice} onChange={(e) => setLine(l.key, { unitPrice: e.target.value })} />
                    )}
                    <b className="ns-r">{money(lineAmt(l))}</b>
                    <button type="button" className="ns-del" aria-label="Remove item" onClick={() => setLines((a) => a.filter((x) => x.key !== l.key))}><Icon icon="mdi:trash-can-outline" width="18" height="18" /></button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 3. receipt */}
          <div className="ns-aside">
            <div className="ns-sum">
              <small className="cap">Total (before discount / VAT)</small>
              <div className="ns-amt">LKR {money(total)}</div>
              <div className="ns-line"><span>Customer</span><span>{cust.customerName || "-"}</span></div>
              {cust.regNo && <div className="ns-line"><span>Vehicle</span><span>{cust.regNo}</span></div>}
              <div className="ns-line"><span>Items</span><span>{lines.length} · qty {qtySum}</span></div>
              <ul className="ns-todo">
                <li className={cust.customerName.trim() ? "ok" : ""}><Icon icon={cust.customerName.trim() ? "mdi:check-circle" : "mdi:circle-outline"} width="16" height="16" /> Customer</li>
                <li className={lines.length ? "ok" : ""}><Icon icon={lines.length ? "mdi:check-circle" : "mdi:circle-outline"} width="16" height="16" /> At least one item</li>
              </ul>
              <button type="button" className="ns-go" onClick={submit} disabled={isLoading || problems.length > 0}>{isLoading ? <Spinner size="sm" /> : <><Icon icon="mdi:check-circle-outline" width="22" height="22" /> Create invoice</>}</button>
              <div className="ns-hint">Ctrl + Enter</div>
            </div>
            <div className="ns-card">
              <h3 className="ns-h"><Icon icon="mdi:information-outline" width="20" height="20" /> Good to know</h3>
              <ul className="ns-tip ps-3 mb-0">
                <li>Inventory items leave the stock when the invoice is created.</li>
                <li>Repair types bring the labour price of the department. You can change the price.</li>
                <li>Discounts, VAT and payments are set in the next window.</li>
              </ul>
            </div>
          </div>
        </div>

        {/* small screens: the total + the button stay at the bottom */}
        <div className="ns-mbar">
          <div><small>{lines.length} item{lines.length === 1 ? "" : "s"} · total</small><b>LKR {money(total)}</b></div>
          <button type="button" onClick={submit} disabled={isLoading || problems.length > 0}>{isLoading ? <Spinner size="sm" /> : <Icon icon="mdi:check-circle-outline" width="20" height="20" />} Create invoice</button>
        </div>
      </Modal.Body>
    </Modal>
  );
}