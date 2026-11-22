"use client";

// The "Add an item or service" box of the invoice window: type to SEARCH the spare parts and the repairs (like the New invoice window),
// pick one and the description + price are filled in; or just type any text and a price to add a custom item.
//   -> src\app\(admin)\crm\components\ItemFinder.jsx
// value = { description, partId }.  onChange(patch) gets { description, partId } and, after a pick, { qty, unitPrice } too.
import { useEffect, useMemo, useState } from "react";
import { Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import { useSearchReturnPartsQuery, useSearchReturnServicesQuery } from "./invoiceApi";

const money = (n) => Number(n || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const useDebounced = (v, ms = 250) => { const [d, setD] = useState(v); useEffect(() => { const h = setTimeout(() => setD(v), ms); return () => clearTimeout(h); }, [v, ms]); return d; };

export default function ItemFinder({ value, onChange, onPicked, disabled, placeholder = "Add an item or service: type to search spare parts and repairs" }) {
  const [open, setOpen] = useState(false), [hi, setHi] = useState(-1);
  const text = value.description || "";
  const dq = useDebounced(text.trim());
  const skip = !open || dq.length < 2 || Boolean(value.partId);
  const p = useSearchReturnPartsQuery(dq, { skip });
  const s = useSearchReturnServicesQuery(dq, { skip });
  const parts = skip ? [] : (p.data || []).slice(0, 6), svcs = skip ? [] : (s.data || []).slice(0, 6);
  const list = useMemo(() => [
    ...parts.map((x) => ({ k: `p${x.id}`, group: "Spare parts", icon: "mdi:package-variant-closed", title: x.name, sub: [x.brand, x.partNo].filter(Boolean).join(" · "), right: money(x.price), rightSub: x.available <= 0 ? "Out of stock" : `${x.available} in stock`, disabled: x.available <= 0,
      pick: { description: [x.name, x.brand].filter(Boolean).join(" - ").slice(0, 300), partId: x.id, qty: "1", unitPrice: String(x.price ?? "") }, part: true })),
    ...svcs.map((x) => ({ k: `s${x.id}`, group: "Repairs", icon: "mdi:wrench-outline", title: `${x.parent} > ${x.name}`, sub: x.department, right: x.price > 0 ? money(x.price) : "", rightSub: x.price > 0 ? "" : "set the price", disabled: false,
      pick: { description: `${x.parent} > ${x.name}`.slice(0, 300), partId: null, qty: "1", unitPrice: x.price > 0 ? String(x.price) : "" }, part: false })),
  ], [parts, svcs]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setHi(-1); }, [dq]);

  const pick = (o) => { if (o.disabled) return; onChange(o.pick); onPicked && onPicked(o); setOpen(false); setHi(-1); };
  const onKey = (e) => {
    if (!open || !list.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, list.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, -1)); }
    else if (e.key === "Enter" && hi >= 0) { e.preventDefault(); pick(list[hi]); }   // no arrow used: Enter adds the typed text as a custom item (the form submits)
    else if (e.key === "Escape") { e.stopPropagation(); setOpen(false); }
  };
  const loading = !skip && (p.isFetching || s.isFetching) && !list.length;
  let lastGroup = null;
  return (
    <div className="if-wrap">
      <style>{`
        .if-wrap { position: relative; flex: 1 1 220px; min-width: 0; }
        .if-wrap .if-ic { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: #94a3b8; pointer-events: none; }
        .if-wrap input.iv-in { width: 100%; padding-left: 32px; }
        .if-pick { position: absolute; left: 0; right: 0; top: calc(100% + 4px); z-index: 30; background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; box-shadow: 0 10px 30px rgba(15,23,42,.18); max-height: 300px; overflow-y: auto; padding: 4px; }
        .if-grp { font-size: .68rem; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #64748b; padding: 6px 8px 2px; display: flex; align-items: center; gap: 5px; }
        .if-opt { display: flex; justify-content: space-between; gap: 10px; width: 100%; text-align: left; border: 0; background: transparent; padding: 7px 8px; border-radius: 8px; cursor: pointer; font-size: .86rem; }
        .if-opt.hi, .if-opt:hover:not(:disabled) { background: #f1f5f9; } .if-opt:disabled { opacity: .5; cursor: not-allowed; }
        .if-opt small { display: block; color: #64748b; font-size: .74rem; } .if-opt .rt { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; font-weight: 600; }
        .if-note { padding: 8px; font-size: .82rem; color: #64748b; }
      `}</style>
      <Icon className="if-ic" icon="mdi:magnify" width="18" height="18" />
      <input className="iv-in grow" value={text} disabled={disabled} maxLength={300} placeholder={placeholder} autoComplete="off"
        onChange={(e) => { onChange({ description: e.target.value, partId: null }); setOpen(true); }}
        onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} onKeyDown={onKey} />
      {open && dq.length >= 2 && !value.partId && (
        <div className="if-pick" role="listbox" onMouseDown={(e) => e.preventDefault()}>
          {loading && <div className="if-note"><Spinner size="sm" /></div>}
          {!loading && !list.length && <div className="if-note">Nothing found for "{dq}". Enter a price and press Add to add it as a custom item.</div>}
          {list.map((o, i) => {
            const head = o.group !== lastGroup ? (lastGroup = o.group, <div className="if-grp" key={`g-${o.group}`}><Icon icon={o.icon} width="12" height="12" /> {o.group}</div>) : null;
            return [head, <button key={o.k} type="button" role="option" aria-selected={hi === i} className={`if-opt ${hi === i ? "hi" : ""}`} disabled={o.disabled} onMouseEnter={() => setHi(i)} onClick={() => pick(o)}>
              <span>{o.title}<small>{o.sub}</small></span><span className="rt">{o.right}<small>{o.rightSub}</small></span></button>];
          })}
        </div>
      )}
    </div>
  );
}