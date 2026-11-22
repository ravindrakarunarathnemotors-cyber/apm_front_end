"use client";

// Finance > Sales Invoice > open a counter-sale invoice > "Return / exchange items"   ->   same folder as InvoiceModal.jsx
// Return: the customer brings items back (money back, stock back).  Exchange: the same, and he takes other items instead (a new invoice is made;
// the money he already paid for the returned items moves to it).  The old invoice is never edited: a return document (RET-00001) is saved.
import { useEffect, useMemo, useRef, useState } from "react";
import { Modal, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import { useCreateInvoiceReturnMutation, useSearchReturnPartsQuery, useSearchReturnServicesQuery } from "./invoiceApi";

const money = (n) => `Rs. ${Number(n || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const useDebounced = (v, ms = 250) => { const [d, setD] = useState(v); useEffect(() => { const h = setTimeout(() => setD(v), ms); return () => clearTimeout(h); }, [v, ms]); return d; };
const REASONS = ["Wrong part", "Defective", "Customer changed mind", "Other"];
const METHOD = { CASH: "Cash", CARD: "Card", BANK_TRANSFER: "Bank transfer", CHEQUE: "Cheque", ONLINE: "Online payment", MOBILE_WALLET: "Mobile wallet" };

const CSS = `
.modal-backdrop.rc-backdrop { z-index: 1056; background: #0f172a; } .modal-backdrop.rc-backdrop.show { opacity: .5; backdrop-filter: blur(6px); }
.rc-modal .modal-content { border: 0; border-radius: 16px; overflow: hidden; font-family: Inter, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #0f172a; font-size: .92rem; }
.rc-modal .modal-body { padding: 0; background: #f1f5f9; }
.rc-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 20px; background: #fff; border-bottom: 1px solid #e2e8f0; }
.rc-head b { font-size: 1.02rem; } .rc-head small { display: block; color: #64748b; }
.rc-x { width: 36px; height: 36px; border: 1px solid #cbd5e1; border-radius: 10px; background: #fff; display: grid; place-items: center; cursor: pointer; } .rc-x:hover { background: #f1f5f9; }
.rc-wrap { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 16px; padding: 16px 20px 20px; }
.rc-col { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.rc-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 14px 16px; }
.rc-h { font-size: .74rem; font-weight: 800; letter-spacing: .07em; text-transform: uppercase; color: #64748b; margin: 0 0 10px; display: flex; align-items: center; gap: 6px; }
.rc-seg { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.rc-seg button { border: 1.5px solid #cbd5e1; background: #fff; border-radius: 12px; padding: 10px 12px; text-align: left; cursor: pointer; display: flex; gap: 10px; align-items: center; }
.rc-seg button b { display: block; } .rc-seg button small { color: #64748b; }
.rc-seg button.on { border-color: #0f172a; background: #0f172a; color: #fff; } .rc-seg button.on small { color: #cbd5e1; }
.rc-row { display: grid; grid-template-columns: 24px minmax(0, 1fr) 118px 92px 104px; gap: 0 10px; align-items: center; padding: 9px 0; border-top: 1px solid #eef2f6; }
.rc-row.h { border-top: 0; font-size: .68rem; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: #64748b; padding-top: 0; }
.rc-row.off { opacity: .55; } .rc-row .r { text-align: right; font-variant-numeric: tabular-nums; }
.rc-d { font-weight: 600; overflow-wrap: anywhere; } .rc-d small { display: block; font-weight: 500; color: #64748b; }
.rc-chk { width: 18px; height: 18px; accent-color: #0f172a; }
.rc-qty { display: inline-flex; align-items: center; border: 1px solid #cbd5e1; border-radius: 9px; overflow: hidden; background: #fff; height: 34px; }
.rc-qty button { width: 28px; height: 100%; border: 0; background: #f8fafc; cursor: pointer; font-size: 1rem; } .rc-qty button:disabled { opacity: .4; cursor: default; }
.rc-qty input { width: 40px; border: 0; text-align: center; outline: 0; font-weight: 600; min-width: 0; height: 100%; }
.rc-sel, .rc-in { width: 100%; height: 38px; border: 1px solid #cbd5e1; border-radius: 10px; padding: 0 10px; background: #fff; font-size: .9rem; outline: 0; } .rc-in.sm { height: 34px; text-align: right; padding: 0 8px; }
.rc-sel:focus, .rc-in:focus { border-color: #0f172a; box-shadow: 0 0 0 3px rgba(15,23,42,.12); }
.rc-stock { margin-top: 4px; } .rc-stock .rc-sel { height: 30px; font-size: .8rem; padding: 0 6px; }
.rc-lbl { display: block; font-size: .68rem; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #64748b; margin: 0 0 4px; }
.rc-two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.rc-find { position: relative; } .rc-find > svg.mag { position: absolute; left: 11px; top: 11px; color: #94a3b8; pointer-events: none; } .rc-find .rc-in { padding-left: 34px; }
.rc-pick { position: absolute; z-index: 20; left: 0; right: 0; top: 42px; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; box-shadow: 0 16px 40px rgba(15,23,42,.18); max-height: 280px; overflow: auto; }
.rc-opt { display: flex; justify-content: space-between; align-items: center; gap: 10px; width: 100%; text-align: left; border: 0; border-top: 1px solid #f1f5f9; background: #fff; padding: 8px 12px; cursor: pointer; font-size: .86rem; }
.rc-opt:first-child { border-top: 0; } .rc-opt.hi, .rc-opt:hover:not(:disabled) { background: #f1f5f9; } .rc-opt:disabled { opacity: .5; cursor: not-allowed; }
.rc-opt small { display: block; color: #64748b; } .rc-opt .rt { text-align: right; white-space: nowrap; }
.rc-note { padding: 10px 12px; color: #64748b; font-size: .84rem; }
.rc-new { display: grid; grid-template-columns: minmax(0, 1fr) 96px 120px 100px 30px; gap: 0 8px; align-items: center; padding: 8px 0; border-top: 1px solid #eef2f6; }
.rc-del { width: 28px; height: 28px; border: 0; border-radius: 8px; background: transparent; color: #94a3b8; display: grid; place-items: center; cursor: pointer; } .rc-del:hover { background: #fee2e2; color: #b91c1c; }
.rc-sum { border-radius: 14px; padding: 16px 18px; background: linear-gradient(145deg, #0f172a, #1e293b); color: #fff; }
.rc-sum .cap { color: #cbd5e1; text-transform: uppercase; letter-spacing: .08em; font-weight: 700; font-size: .68rem; }
.rc-amt { font-size: 1.9rem; font-weight: 800; letter-spacing: -.02em; margin: 2px 0 10px; font-variant-numeric: tabular-nums; }
.rc-line { display: flex; justify-content: space-between; gap: 10px; color: #cbd5e1; font-size: .84rem; padding: 3px 0; } .rc-line span:last-child { text-align: right; font-variant-numeric: tabular-nums; }
.rc-line.big { color: #fff; font-weight: 700; border-top: 1px solid rgba(255,255,255,.18); margin-top: 6px; padding-top: 8px; }
.rc-say { margin-top: 10px; padding: 10px 12px; border-radius: 10px; background: rgba(255,255,255,.1); font-size: .84rem; line-height: 1.45; }
.rc-go { width: 100%; margin-top: 12px; height: 48px; border: 0; border-radius: 12px; background: #fff; color: #0f172a; font-weight: 700; font-size: .98rem; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; }
.rc-go:disabled { opacity: .5; cursor: not-allowed; }
.rc-warn { font-size: .8rem; color: #b45309; margin-top: 6px; }
@media (max-width: 900px) { .rc-wrap { grid-template-columns: 1fr; padding: 12px; } .rc-two { grid-template-columns: 1fr; } .rc-row { grid-template-columns: 24px minmax(0, 1fr) 100px; } .rc-row .hide-sm { display: none; } .rc-new { grid-template-columns: minmax(0, 1fr) 84px 100px 30px; } .rc-new .hide-sm { display: none; } }
`;

// one search box (spare parts / repairs): dropdown + Up / Down / Enter / Esc
function Finder({ label, icon, placeholder, useHook, item, onPick }) {
  const [q, setQ] = useState(""), [hi, setHi] = useState(0);
  const dq = useDebounced(q);
  const { data = [], isFetching } = useHook(dq, { skip: dq.length < 2 });
  useEffect(() => { setHi(0); }, [dq]);
  const pick = (x) => { if (item(x).disabled) return; onPick(x); setQ(""); setHi(0); };
  const onKey = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setHi(Math.min(hi + 1, Math.max(data.length - 1, 0))); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHi(Math.max(hi - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); if (data[hi]) pick(data[hi]); }
    else if (e.key === "Escape" && q) { e.stopPropagation(); setQ(""); }
  };
  return (
    <div>
      <label className="rc-lbl"><Icon icon={icon} width="13" height="13" /> {label}</label>
      <div className="rc-find">
        <Icon className="mag" icon="mdi:magnify" width="18" height="18" />
        <input className="rc-in" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder={placeholder} autoComplete="off" />
        {dq.length >= 2 && q && (
          <div className="rc-pick" role="listbox">
            {isFetching && !data.length && <div className="rc-note"><Spinner size="sm" /></div>}
            {!isFetching && !data.length && <div className="rc-note">Nothing found for "{q}"</div>}
            {data.map((x, i) => { const o = item(x); return (
              <button key={x.id} type="button" role="option" aria-selected={hi === i} className={`rc-opt ${hi === i ? "hi" : ""}`} disabled={o.disabled} onMouseEnter={() => setHi(i)} onClick={() => pick(x)}>
                <span>{o.title}<small>{o.sub}</small></span><span className="rt">{o.right}<small>{o.rightSub}</small></span>
              </button>); })}
          </div>
        )}
      </div>
    </div>
  );
}

export default function ReturnModal({ data, jobId, onHide, onOpenInvoice }) {
  const inv = data.invoice;
  const [mode, setMode] = useState("RETURN");
  const [sel, setSel] = useState({});                         // { [lineId]: { qty, restock } }
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const methods = useMemo(() => (data.methods || []).filter((m) => m !== "CREDIT"), [data.methods]);
  const [refundMethod, setRefundMethod] = useState(methods[0] || "CASH");
  const [news, setNews] = useState([]);                       // the new items of an exchange
  const [create, { isLoading }] = useCreateInvoiceReturnMutation();
  const submitting = useRef(false);

  const rows = useMemo(() => data.lines.filter((l) => l.amount > 0 && l.kind !== "WARRANTY").map((l) => ({ ...l, left: r2(l.qty - (l.returnedQty || 0)) })), [data.lines]);
  const netAll = r2(data.lines.reduce((x, l) => x + (l.net ?? l.amount), 0));
  const factor = netAll > 0 ? inv.grossTotal / netAll : 0;   // item amount -> what the customer really paid for it (invoice discount + VAT)
  const picked = rows.filter((l) => sel[l.id]);
  const allBackFinal = rows.every((l) => l.left <= 0.001 || (sel[l.id] && r2(sel[l.id].qty) >= l.left - 0.001));
  const value = useMemo(() => {
    if (!picked.length) return 0;
    if (allBackFinal) return r2(inv.grossTotal - inv.returnedAmount);
    return r2(picked.reduce((x, l) => x + r2(((l.net ?? l.amount) * (sel[l.id].qty / l.qty)) * factor), 0));
  }, [picked, sel, factor, allBackFinal, inv.grossTotal, inv.returnedAmount]); // eslint-disable-line react-hooks/exhaustive-deps
  const overpaid = r2(Math.max(0, inv.paidAmount - Math.max(0, inv.grossTotal - inv.returnedAmount - value)));   // the money already paid that now belongs to the customer
  const newSub = r2(news.reduce((x, l) => x + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0), 0));

  const toggle = (l) => setSel((s) => { const n = { ...s }; if (n[l.id]) delete n[l.id]; else n[l.id] = { qty: l.left, restock: Boolean(l.partId) }; return n; });
  const setQty = (l, q) => setSel((s) => ({ ...s, [l.id]: { ...s[l.id], qty: Math.min(l.left, Math.max(0, r2(q || 0))) } }));
  const bump = (arr, key, make) => { const ex = arr.find((x) => x.key === key); return ex ? arr.map((x) => (x === ex ? { ...x, qty: String(Number(x.qty) + 1) } : x)) : [...arr, make()]; };
  const addPart = (p) => setNews((a) => bump(a, `p${p.id}`, () => ({ key: `p${p.id}`, partId: p.id, description: [p.name, p.brand].filter(Boolean).join(" - "), qty: "1", unitPrice: String(p.price ?? ""), available: p.available })));
  const addService = (s) => setNews((a) => bump(a, `s${s.id}`, () => ({ key: `s${s.id}`, partId: null, description: `${s.parent} > ${s.name}`, qty: "1", unitPrice: s.price > 0 ? String(s.price) : "" })));
  const setNew = (key, patch) => setNews((a) => a.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  const problems = [];
  if (!picked.length) problems.push("Tick the items that are returned");
  if (picked.some((l) => !(sel[l.id].qty > 0))) problems.push("Enter the returned quantity");
  if (!reason) problems.push("Select the reason");
  if (mode === "EXCHANGE") {
    if (!news.length) problems.push("Add the new items");
    if (news.some((l) => !(Number(l.qty) > 0) || !(Number(l.unitPrice) > 0))) problems.push("Every new item needs a quantity and a price");
    if (news.some((l) => l.partId && l.available != null && Number(l.qty) > l.available)) problems.push("A new item has less stock than the quantity");
  }
  const sameItem = mode === "EXCHANGE" && picked.some((l) => l.partId && news.some((n) => n.partId === l.partId));

  const send = async (override) => {
    const body = {
      jobId, kind: mode, reason, note: note.trim() || undefined, override: override || undefined, refundMethod,
      lines: picked.map((l) => ({ lineId: l.id, qty: sel[l.id].qty, restock: Boolean(l.partId) && sel[l.id].restock !== false })),
      newLines: mode === "EXCHANGE" ? news.map((l) => ({ partId: l.partId || undefined, description: l.description, qty: Number(l.qty), unitPrice: Number(l.unitPrice) })) : undefined,
    };
    return create(body).unwrap();
  };
  const submit = async () => {
    if (problems.length || submitting.current) return;
    submitting.current = true;
    try {
      let res;
      try { res = await send(false); }
      catch (ex) {
        if (ex?.status === 409) {   // the return period has passed: the person in charge decides
          const ok = await Swal.fire({ title: "Return period passed", text: `${ex.data?.message || ""} Do you want to accept this return anyway?`, icon: "warning", showCancelButton: true, confirmButtonText: "Accept the return", confirmButtonColor: "#111" });
          if (!ok.isConfirmed) return;
          res = await send(true);
        } else throw ex;
      }
      onHide();
      if (res.exchangeInvoice) {
        const go = await Swal.fire({ title: "Exchange done", html: `Return <b>${res.returnNo}</b> saved.<br/>New invoice <b>${res.exchangeInvoice.invoiceNo}</b>${res.transfer > 0 ? ` (Rs. ${res.transfer.toLocaleString("en-LK", { minimumFractionDigits: 2 })} already paid)` : ""}.${res.refund > 0 ? `<br/>Give back <b>Rs. ${res.refund.toLocaleString("en-LK", { minimumFractionDigits: 2 })}</b> (${METHOD[refundMethod] || refundMethod}).` : ""}`, icon: "success", showCancelButton: Boolean(onOpenInvoice), confirmButtonText: onOpenInvoice ? "Open the new invoice" : "OK", cancelButtonText: "Stay here", confirmButtonColor: "#111" });
        if (go.isConfirmed && onOpenInvoice) onOpenInvoice(res.exchangeInvoice.ref);
      } else {
        Swal.fire({ title: "Return saved", html: `<b>${res.returnNo}</b>${res.refund > 0 ? `<br/>Give the customer <b>Rs. ${res.refund.toLocaleString("en-LK", { minimumFractionDigits: 2 })}</b> (${METHOD[refundMethod] || refundMethod}).` : "<br/>No money to give back (the invoice balance went down)."}`, icon: "success", confirmButtonColor: "#111" });
      }
    } catch (ex) {
      Swal.fire({ title: "Please check", text: ex?.data?.message || "Could not save the return.", icon: "error", confirmButtonColor: "#111" });
    } finally { submitting.current = false; }
  };

  return (
    <>
    <style>{CSS}</style>
    <Modal show onHide={onHide} size="xl" centered scrollable backdrop="static" enforceFocus={false} dialogClassName="rc-modal" style={{ zIndex: 1057 }} backdropClassName="rc-backdrop">
      <Modal.Body>
        <div className="rc-head">
          <div><b>Return / exchange items</b><small>{inv.invoiceNo}</small></div>
          <button type="button" className="rc-x" onClick={onHide} aria-label="Close"><Icon icon="mdi:close" width="18" height="18" /></button>
        </div>
        <div className="rc-wrap">
          <div className="rc-col">
            <section className="rc-card">
              <div className="rc-seg">
                <button type="button" className={mode === "RETURN" ? "on" : ""} onClick={() => setMode("RETURN")}><Icon icon="mdi:keyboard-return" width="22" height="22" /><span><b>Return</b><small>Items back, money back</small></span></button>
                <button type="button" className={mode === "EXCHANGE" ? "on" : ""} onClick={() => setMode("EXCHANGE")}><Icon icon="mdi:swap-horizontal" width="22" height="22" /><span><b>Exchange</b><small>Items back, other items taken</small></span></button>
              </div>
            </section>

            <section className="rc-card">
              <h3 className="rc-h"><Icon icon="mdi:package-variant-closed" width="15" height="15" /> Items returned</h3>
              {rows.length === 0 && <div className="rc-note">There is nothing on this invoice that can be returned.</div>}
              {rows.length > 0 && <div className="rc-row h"><span /><span>Item</span><span className="r">Quantity</span><span className="r hide-sm">Sold</span><span className="r hide-sm">Value</span></div>}
              {rows.map((l) => {
                const on = Boolean(sel[l.id]);
                const q = on ? sel[l.id].qty : 0;
                return (
                  <div className={`rc-row ${l.left <= 0.001 ? "off" : ""}`} key={l.id}>
                    <input type="checkbox" className="rc-chk" checked={on} disabled={l.left <= 0.001} onChange={() => toggle(l)} aria-label={`Return ${l.description}`} />
                    <span className="rc-d">{l.description}
                      <small>{l.left <= 0.001 ? "Already returned" : l.returnedQty > 0 ? `${l.returnedQty} already returned` : money(l.unitPrice)}</small>
                      {on && l.partId && (
                        <div className="rc-stock">
                          <select className="rc-sel" value={sel[l.id].restock === false ? "no" : "yes"} onChange={(e) => setSel((s) => ({ ...s, [l.id]: { ...s[l.id], restock: e.target.value === "yes" } }))} aria-label="Stock">
                            <option value="yes">Put back in stock</option>
                            <option value="no">Damaged: do not put back</option>
                          </select>
                        </div>
                      )}
                    </span>
                    <span className="r">
                      {on ? (
                        <span className="rc-qty">
                          <button type="button" disabled={q <= 1} onClick={() => setQty(l, q - 1)} aria-label="Less">−</button>
                          <input type="number" min="0" max={l.left} step="any" value={q} onChange={(e) => setQty(l, e.target.value)} />
                          <button type="button" disabled={q >= l.left} onClick={() => setQty(l, q + 1)} aria-label="More">+</button>
                        </span>
                      ) : <span className="text-muted">{l.left > 0 ? `up to ${l.left}` : "-"}</span>}
                    </span>
                    <span className="r hide-sm">{l.qty}</span>
                    <span className="r hide-sm">{on ? money(r2(((l.net ?? l.amount) * (q / l.qty)) * factor)) : ""}</span>
                  </div>
                );
              })}
              <div className="rc-two" style={{ marginTop: 12 }}>
                <div>
                  <label className="rc-lbl" htmlFor="rc-reason">Reason</label>
                  <select id="rc-reason" className="rc-sel" value={reason} onChange={(e) => setReason(e.target.value)}>
                    <option value="">Select the reason</option>
                    {REASONS.map((x) => <option key={x} value={x}>{x}</option>)}
                  </select>
                </div>
                <div>
                  <label className="rc-lbl" htmlFor="rc-note">Note (optional)</label>
                  <input id="rc-note" className="rc-in" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Anything to remember" />
                </div>
              </div>
            </section>

            {mode === "EXCHANGE" && (
              <section className="rc-card">
                <h3 className="rc-h"><Icon icon="mdi:swap-horizontal" width="15" height="15" /> New items the customer takes</h3>
                <div className="rc-two">
                  <Finder label="Spare parts" icon="mdi:package-variant-closed" placeholder="Name, part no, brand, barcode" useHook={useSearchReturnPartsQuery} onPick={addPart}
                    item={(p) => ({ title: p.name, sub: [p.brand, p.partNo].filter(Boolean).join(" · "), right: money(p.price), rightSub: p.available <= 0 ? "Out of stock" : `${p.available} in stock`, disabled: p.available <= 0 })} />
                  <Finder label="Repairs" icon="mdi:wrench-outline" placeholder="Brake, service, wash..." useHook={useSearchReturnServicesQuery} onPick={addService}
                    item={(s) => ({ title: `${s.parent} > ${s.name}`, sub: s.department, right: s.price > 0 ? money(s.price) : "", rightSub: s.price > 0 ? "" : "set the price", disabled: false })} />
                </div>
                {news.length === 0 && <div className="rc-note">Search above to add what the customer takes instead.</div>}
                {news.map((l) => (
                  <div className="rc-new" key={l.key}>
                    <span className="rc-d">{l.description}{l.partId && l.available != null && Number(l.qty) > l.available && <small style={{ color: "#b91c1c" }}>Only {l.available} in stock</small>}</span>
                    <input className="rc-in sm" type="number" min="1" value={l.qty} onChange={(e) => setNew(l.key, { qty: e.target.value })} aria-label="Quantity" />
                    <input className="rc-in sm" type="number" min="0" value={l.unitPrice} onChange={(e) => setNew(l.key, { unitPrice: e.target.value })} aria-label="Unit price" placeholder="Price" />
                    <span className="r hide-sm" style={{ textAlign: "right" }}>{money((Number(l.qty) || 0) * (Number(l.unitPrice) || 0))}</span>
                    <button type="button" className="rc-del" aria-label="Remove" onClick={() => setNews((a) => a.filter((x) => x.key !== l.key))}><Icon icon="mdi:trash-can-outline" width="17" height="17" /></button>
                  </div>
                ))}
                {sameItem && <div className="rc-warn">The same spare part is on both sides. That is fine for a size / colour change: the price difference is the only money that moves.</div>}
              </section>
            )}
          </div>

          <aside className="rc-col">
            <section className="rc-sum">
              <div className="cap">Value of the returned items</div>
              <div className="rc-amt">{money(value)}</div>
              <div className="rc-line"><span>Items returned</span><span>{picked.length}</span></div>
              <div className="rc-line"><span>Paid so far</span><span>{money(inv.paidAmount)}</span></div>
              {mode === "EXCHANGE" && <div className="rc-line"><span>New items (before VAT)</span><span>{money(newSub)}</span></div>}
              <div className="rc-line big"><span>{mode === "EXCHANGE" ? "Moves to the new invoice" : "Give back to the customer"}</span><span>{money(overpaid)}</span></div>
              {mode === "RETURN" && (
                <div className="rc-say">
                  {value <= 0 ? "Tick the items that came back."
                    : overpaid > 0 ? `The customer paid for these items: ${money(overpaid)} is given back.`
                    : "Nothing was paid for these items yet, so the amount due on the invoice just goes down."}
                </div>
              )}
              {mode === "EXCHANGE" && (
                <div className="rc-say">
                  {value <= 0 ? "Tick the items that came back."
                    : overpaid > 0 ? `${money(overpaid)} the customer already paid is put on the new invoice. He pays only the difference there. If the new items cost less, the rest is given back.`
                    : "Nothing was paid for the returned items yet. The new invoice is paid normally."}
                </div>
              )}
              {(mode === "RETURN" || mode === "EXCHANGE") && overpaid > 0 && methods.length > 0 && (
                <div style={{ marginTop: 10 }}>
                  <label className="rc-lbl" style={{ color: "#cbd5e1" }} htmlFor="rc-method">{mode === "EXCHANGE" ? "If money is left over, give it back by" : "Give the money back by"}</label>
                  <select id="rc-method" className="rc-sel" value={refundMethod} onChange={(e) => setRefundMethod(e.target.value)}>
                    {methods.map((m) => <option key={m} value={m}>{METHOD[m] || m}</option>)}
                  </select>
                </div>
              )}
              {problems.length > 0 && picked.length + (reason ? 1 : 0) > 0 && <ul className="rc-warn" style={{ color: "#fcd34d", paddingLeft: 18, margin: "10px 0 0" }}>{problems.map((x) => <li key={x}>{x}</li>)}</ul>}
              <button type="button" className="rc-go" disabled={problems.length > 0 || isLoading} onClick={submit}>
                {isLoading ? <Spinner size="sm" /> : <Icon icon={mode === "EXCHANGE" ? "mdi:swap-horizontal" : "mdi:keyboard-return"} width="20" height="20" />}
                {mode === "EXCHANGE" ? "Complete the exchange" : "Complete the return"}
              </button>
            </section>
            <section className="rc-card" style={{ color: "#64748b", fontSize: ".82rem", lineHeight: 1.5 }}>
              The invoice itself is not changed. A return document is saved and shown on the invoice. The discount and VAT are returned in proportion to each item.
            </section>
          </aside>
        </div>
      </Modal.Body>
    </Modal>
    </>
  );
}