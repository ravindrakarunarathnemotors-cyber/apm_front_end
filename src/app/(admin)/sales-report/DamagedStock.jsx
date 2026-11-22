"use client";

// Finance > Sales Report > "Damaged items"   ->   src\app\(admin)\sales-report\DamagedStock.jsx   (used by page.jsx)
// The spare parts that were returned DAMAGED (marked "Damaged: do not put back" in the return window): they never went back in the stock.
// By item and one row per return, for any date range. Row click opens the invoice. Export: CSV.
import { useState } from "react";
import { Alert, Button, ButtonGroup, FormControl, Spinner, Table } from "react-bootstrap";
import { Icon } from "@iconify/react";
import { useGetDamagedQuery } from "./salesReportApi";

const money = (n) => Number(n || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;   // local date (not UTC)
const presets = () => {
  const t = new Date(), d = (n) => { const x = new Date(t); x.setDate(x.getDate() + n); return x; };
  return [
    ["month", "This month", ymd(new Date(t.getFullYear(), t.getMonth(), 1)), ymd(t)],
    ["last", "Last month", ymd(new Date(t.getFullYear(), t.getMonth() - 1, 1)), ymd(new Date(t.getFullYear(), t.getMonth(), 0))],
    ["90", "Last 90 days", ymd(d(-89)), ymd(t)],
    ["year", "This year", ymd(new Date(t.getFullYear(), 0, 1)), ymd(t)],
  ];
};

export default function DamagedStock({ onOpen }) {
  const P = presets();
  const [preset, setPreset] = useState("month");
  const [from, setFrom] = useState(P[0][2]);
  const [to, setTo] = useState(P[0][3]);
  const { data, isLoading, isFetching, isError, error, refetch } = useGetDamagedQuery({ from, to }, { refetchOnMountOrArgChange: true });

  const exportCsv = () => {
    if (!data) return;
    const esc = (v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const rows = [
      ["Damaged items", `${from} to ${to}`], [],
      ["By item"], ["Item", "Returns", "Qty", "Value (selling price)", ...(data.hasCost ? ["Cost"] : [])], ...data.byPart.map((x) => [x.name, x.n, x.qty, x.value, ...(data.hasCost ? [x.cost ?? ""] : [])]), [],
      ["Every return"], ["Date", "Return", "Invoice", "Item", "Qty", "Reason", "Value (selling price)", ...(data.hasCost ? ["Cost"] : [])], ...data.rows.map((x) => [x.at, x.returnNo, x.invoiceNo, x.description, x.qty, x.reason, x.value, ...(data.hasCost ? [x.cost ?? ""] : [])]),
    ];
    const blob = new Blob(["﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `damaged-items_${from}_${to}.csv`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <div className="dm-page">
      <style>{`
        .dm-kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 14px; }
        .dm-kpi { background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px 16px; display: flex; align-items: center; gap: 12px; min-width: 0; }
        .dm-kpi .ic { width: 40px; height: 40px; border-radius: 10px; display: grid; place-items: center; flex: 0 0 40px; background: #b91c1c; color: #fff; }
        .dm-kpi small { color: #6b7280; display: block; } .dm-kpi b { font-size: 1.12rem; display: block; font-variant-numeric: tabular-nums; }
        .dm-card { background: #fff; border-radius: 12px; box-shadow: 0 1px 2px rgba(0,0,0,.06); padding: 14px 16px; margin-bottom: 14px; overflow-x: auto; }
        .dm-card h6 { font-weight: 700; margin: 0 0 10px; display: flex; align-items: center; gap: 6px; }
        .dm-table thead th { background: #111827 !important; color: #fff !important; white-space: nowrap; font-weight: 600; font-size: .78rem; } .dm-table td { font-variant-numeric: tabular-nums; } .dm-table .clk { cursor: pointer; } .dm-table .clk:hover { background: #f3f4f6; }
        @media (max-width: 991.98px) { .dm-kpis { grid-template-columns: 1fr 1fr; } } @media (max-width: 575.98px) { .dm-kpis { grid-template-columns: 1fr; } }
      `}</style>

      <div className="bg-white rounded-3 shadow-sm p-3 mb-3 no-print d-flex flex-wrap align-items-center gap-2">
        <div className="d-flex flex-wrap gap-1">
          {P.map(([k, l, a, b]) => <Button key={k} size="sm" variant={preset === k ? "dark" : "outline-secondary"} onClick={() => { setPreset(k); setFrom(a); setTo(b); }}>{l}</Button>)}
        </div>
        <div className="d-flex align-items-center gap-1">
          <FormControl size="sm" type="date" value={from} max={to || undefined} onChange={(e) => { setPreset("custom"); setFrom(e.target.value || from); }} aria-label="From" style={{ width: 150 }} />
          <span className="text-muted small">to</span>
          <FormControl size="sm" type="date" value={to} min={from || undefined} onChange={(e) => { setPreset("custom"); setTo(e.target.value || to); }} aria-label="To" style={{ width: 150 }} />
        </div>
        <ButtonGroup size="sm" className="ms-auto">
          <Button variant="outline-secondary" onClick={refetch} title="Refresh">{isFetching ? <Spinner size="sm" /> : <Icon icon="mdi:refresh" width="18" height="18" />}</Button>
          <Button variant="outline-dark" className="d-flex align-items-center gap-1" onClick={exportCsv} disabled={!data}><Icon icon="mdi:file-excel-outline" width="18" height="18" /> Export CSV</Button>
          <Button variant="dark" className="d-flex align-items-center gap-1" onClick={() => window.print()} disabled={!data}><Icon icon="mdi:printer-outline" width="18" height="18" /> Print</Button>
        </ButtonGroup>
      </div>

      {isLoading ? <div className="text-center py-5"><Spinner /></div>
        : isError ? <Alert variant="danger" className="d-flex justify-content-between align-items-center"><span>{error?.data?.message || "Failed to load the report."}</span><Button size="sm" variant="outline-danger" onClick={refetch}>Retry</Button></Alert>
        : data && (
          <>
            <div className="dm-kpis">
              <div className="dm-kpi"><span className="ic"><Icon icon="mdi:package-variant-remove" width="22" height="22" /></span><div><small>Items damaged</small><b>{data.totals.qty}</b></div></div>
              <div className="dm-kpi"><span className="ic"><Icon icon="mdi:format-list-numbered" width="22" height="22" /></span><div><small>Different items</small><b>{data.byPart.length}</b></div></div>
              <div className="dm-kpi"><span className="ic"><Icon icon="mdi:cash-remove" width="22" height="22" /></span><div><small>Value at selling price (LKR)</small><b>{money(data.totals.value)}</b></div></div>
              {data.hasCost && <div className="dm-kpi"><span className="ic"><Icon icon="mdi:cash-minus" width="22" height="22" /></span><div><small>Cost lost (LKR)</small><b>{money(data.totals.cost)}</b></div></div>}
            </div>
            {data.truncated && <Alert variant="warning" className="py-2 small">Only the latest 500 lines are listed. Select a shorter range to see all.</Alert>}

            {data.rows.length === 0 ? (
              <div className="dm-card text-center text-muted py-5"><Icon icon="mdi:package-variant-closed-check" width="44" height="44" /><div>No damaged items in this range</div></div>
            ) : (
              <>
                <div className="dm-card">
                  <h6><Icon icon="mdi:chart-box-outline" width="18" height="18" /> By item</h6>
                  <Table size="sm" className="align-middle mb-0 dm-table">
                    <thead><tr><th>Item</th><th className="text-end">Returns</th><th className="text-end">Qty</th><th className="text-end">Value</th>{data.hasCost && <th className="text-end">Cost</th>}</tr></thead>
                    <tbody>{data.byPart.map((x) => <tr key={x.partId}><td>{x.name}</td><td className="text-end">{x.n}</td><td className="text-end">{x.qty}</td><td className="text-end">{money(x.value)}</td>{data.hasCost && <td className="text-end">{x.cost != null ? money(x.cost) : "-"}</td>}</tr>)}</tbody>
                  </Table>
                </div>
                <div className="dm-card">
                  <h6><Icon icon="mdi:keyboard-return" width="18" height="18" /> Every damaged return</h6>
                  <Table size="sm" className="align-middle mb-0 dm-table">
                    <thead><tr><th>Date</th><th>Return</th><th>Item</th><th className="text-end">Qty</th><th>Reason</th><th className="text-end">Value</th>{data.hasCost && <th className="text-end">Cost</th>}</tr></thead>
                    <tbody>
                      {data.rows.map((x, i) => (
                        <tr key={`${x.returnNo}-${i}`} className="clk" onClick={() => onOpen && onOpen(x.ref)}>
                          <td className="text-nowrap">{x.at}</td><td>{x.returnNo}<div className="small text-muted">{x.invoiceNo}</div></td><td>{x.description}</td>
                          <td className="text-end">{x.qty}</td><td>{x.reason}</td><td className="text-end">{money(x.value)}</td>{data.hasCost && <td className="text-end">{x.cost != null ? money(x.cost) : "-"}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </div>
              </>
            )}
            <div className="small text-muted mb-3">The value is what the customer paid for the item (selling price, with its discount and VAT share){data.hasCost ? "; the cost is read from the item's cost price" : ". The cost is not shown because the spare part table has no cost price column"}.</div>
          </>
        )}
    </div>
  );
}