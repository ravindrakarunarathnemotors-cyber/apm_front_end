"use client";

import { Fragment, useState } from "react";
import { Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import ItemFinder from "./ItemFinder";
import { useAddInvoiceLineMutation, useDeleteInvoiceLineMutation, useGetInvoiceQuery } from "./invoiceApi";
import { useSetInvoiceLineQtyMutation } from "./invoiceEditApi";

// The items that are on the invoice of the job (repairs, inventory items): see them, change the quantity, add new ones.
// Used inside the Extra Job Scope window. Saved as src/app/(admin)/crm/components/InvoiceItemsPanel.jsx
// - a repair added here is a line of the invoice; an inventory item is an ORDER for Inventory & Spare Parts (the stock goes down when it is issued)
// - works while the invoice has no payment
const money = (n) => `Rs. ${Number(n || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fail = (ex, fb) => Swal.fire({ title: "Failed", text: ex?.data?.message || fb, icon: "error" });
const CSS = `
.iip-qty { width: 70px; height: 32px; text-align: right; border: 1px solid #cbd5e1; border-radius: 8px; padding: 0 6px; background: #fff; font: inherit; } .iip-qty:focus { outline: 0; border-color: #0f172a; box-shadow: 0 0 0 3px rgba(15,23,42,.12); }
.iip-tag { display: inline-block; margin-left: 6px; padding: 1px 8px; border-radius: 999px; background: #e2e8f0; color: #334155; font-size: .68rem; font-weight: 700; vertical-align: middle; font-style: normal; }
.iip-tag.dark { background: #0f172a; color: #fff; } .iip-tag.warn { background: #fef3c7; color: #92400e; } .iip-tag.ok { background: #dcfce7; color: #166534; }
.iip-grp td { background: #f8fafc; font-size: .72rem; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #475569; }
.iip-add { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 12px; } .iip-add .iip-in { height: 38px; border: 1px solid #cbd5e1; border-radius: 8px; padding: 0 10px; background: #fff; font: inherit; }
`;
const GROUPS = [["LABOUR", "Repairs"], ["ITEMS", "Inventory items (spare parts)"], ["OTHER", "Other"]];
const groupOf = (k) => (k === "LABOUR" ? "LABOUR" : k === "PART" || k === "QUOTE" ? "ITEMS" : "OTHER");

export default function InvoiceItemsPanel({ jobId }) {
  const { data, isLoading, isError, error } = useGetInvoiceQuery(jobId, { skip: !jobId, refetchOnMountOrArgChange: true });
  const [addLine, { isLoading: adding }] = useAddInvoiceLineMutation();
  const [delLine] = useDeleteInvoiceLineMutation();
  const [setQty] = useSetInvoiceLineQtyMutation();
  const [line, setLine] = useState({ description: "", qty: "1", unitPrice: "", partId: null, kind: "LABOUR" });
  const [qk, setQk] = useState(0);   // bumped when a quantity is refused so the box shows the saved value again
  if (isLoading) return <div className="p-3"><Spinner size="sm" /> Loading the invoice items...</div>;
  if (isError || !data?.invoice) return <div className="small text-muted">{error?.data?.message || "The invoice is not available yet. It is created when the job is activated."}</div>;
  const inv = data.invoice, lines = data.lines || [], perm = data.permissions || {};
  const open = inv.status === "UNPAID";
  const total = lines.reduce((s, l) => s + (l.net ?? l.amount ?? 0), 0);

  const saveQty = async (l, v) => {
    const q = Number(v);
    if (!(q > 0) || Math.abs(q - l.qty) < 0.0001) { setQk((k) => k + 1); return; }
    try { await setQty({ jobId, lineId: l.id, qty: q, extraWork: true }).unwrap(); } catch (ex) { setQk((k) => k + 1); fail(ex, "Could not change the quantity."); }
  };
  const submit = async (e) => {
    e.preventDefault();
    try {
      await addLine({ jobId, description: line.description, qty: Number(line.qty), unitPrice: Number(line.unitPrice), partId: line.partId || undefined, kind: line.partId ? undefined : line.kind, extraWork: true }).unwrap();
      setLine({ description: "", qty: "1", unitPrice: "", partId: null, kind: line.kind });
    } catch (ex) { fail(ex, "Could not add the item."); }
  };
  const remove = async (l) => {
    const c = await Swal.fire({ title: "Remove this item?", text: l.description, icon: "warning", showCancelButton: true, confirmButtonText: "Remove", confirmButtonColor: "#111" });
    if (!c.isConfirmed) return;
    try { await delLine({ jobId, lineId: l.id }).unwrap(); } catch (ex) { fail(ex, "Could not remove the item."); }
  };
  const badges = (l) => (
    <>
      {l.source === "EXTRA" && <em className="iip-tag dark">Extra scope</em>}
      {l.source === "MANUAL" && <em className="iip-tag">Added</em>}
      {l.stock && (l.stock.issued <= 0 ? <em className="iip-tag warn">Not issued from inventory</em> : l.stock.issued < l.stock.qty ? <em className="iip-tag warn">Issued {l.stock.issued} of {l.stock.qty}</em> : <em className="iip-tag ok">Issued</em>)}
    </>
  );
  const groups = GROUPS.map(([id, title]) => ({ title, items: lines.filter((l) => groupOf(l.kind) === id) })).filter((g) => g.items.length);
  return (
    <div>
      <style>{CSS}</style>
      {lines.length === 0 ? <div className="small text-muted">No items on the invoice yet.</div> : (
        <div className="table-responsive">
          <table className="table table-sm align-middle mb-0">
            <thead className="table-light"><tr><th>Item</th><th className="text-end" style={{ width: 100 }}>Qty</th><th className="text-end">Unit price</th><th className="text-end">Amount</th><th style={{ width: 36 }} /></tr></thead>
            <tbody>
              {groups.map((g) => (
                <Fragment key={g.title}>
                  <tr className="iip-grp"><td colSpan={5}>{g.title}</td></tr>
                  {g.items.map((l) => (
                    <tr key={l.id}>
                      <td>{l.description}{badges(l)}</td>
                      <td className="text-end">{open && l.editQty ? <input key={`${l.id}-${l.qty}-${qk}`} className="iip-qty" type="number" min="1" step="any" defaultValue={l.qty} title="Change the quantity" onBlur={(e) => saveQty(l, e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } }} /> : l.qty}</td>
                      <td className="text-end text-nowrap">{money(l.unitPrice)}</td>
                      <td className="text-end text-nowrap fw-semibold">{money(l.net ?? l.amount)}</td>
                      <td className="text-end">{open && perm.edit !== false && l.source === "MANUAL" && !l.partId && <button type="button" className="btn btn-sm btn-link text-secondary p-0" title="Remove" aria-label="Remove this item" onClick={() => remove(l)}><Icon icon="mdi:trash-can-outline" width="18" height="18" /></button>}</td>
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={3} className="text-end fw-semibold">Items total</td><td className="text-end fw-bold text-nowrap">{money(total)}</td><td /></tr></tfoot>
          </table>
        </div>
      )}
      {open ? (
        <>
          <form className="iip-add" onSubmit={submit}>
            <Icon icon="mdi:plus-circle-outline" width="20" height="20" className="text-secondary" />
            <ItemFinder value={line} onChange={(patch) => setLine((l) => ({ ...l, ...patch }))} />
            {!line.partId && <select className="iip-in" style={{ width: 104 }} value={line.kind} onChange={(e) => setLine({ ...line, kind: e.target.value })} aria-label="Type of the new item"><option value="LABOUR">Repair</option><option value="OTHER">Other</option></select>}
            <input className="iip-in" style={{ width: 76 }} type="number" min="1" placeholder="Qty" value={line.qty} onChange={(e) => setLine({ ...line, qty: e.target.value })} />
            <input className="iip-in" style={{ width: 130 }} type="number" min="0" placeholder="Unit price" value={line.unitPrice} onChange={(e) => setLine({ ...line, unitPrice: e.target.value })} />
            <button type="submit" className="btn btn-dark btn-sm" disabled={adding || !line.description.trim()}>Add</button>
          </form>
          {line.partId && <div className="small text-muted mt-2"><Icon icon="mdi:information-outline" width="14" height="14" /> This item is sent to Inventory &amp; Spare Parts as an order. The stock goes down when Inventory issues it to the job.</div>}
        </>
      ) : <div className="small text-muted mt-2"><Icon icon="mdi:lock-outline" width="14" height="14" /> {inv.status === "CANCELLED" ? "The invoice is cancelled." : "The invoice already has a payment, so its items are locked."}</div>}
    </div>
  );
}