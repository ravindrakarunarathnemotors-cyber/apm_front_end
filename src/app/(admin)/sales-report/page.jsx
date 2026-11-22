"use client";

// Finance > Sales Report   ->   src\app\(admin)\sales-report\page.jsx   (route /sales-report)
// Sales, returns, money received / given back, cash in the drawer, top items and the credit that is overdue, for any date range.
// Counter sales and job invoices (or both). Export: CSV (opens in Excel) and Print.
import { useEffect, useMemo, useState } from "react";
import { Alert, Button, ButtonGroup, FormControl, Spinner, Table } from "react-bootstrap";
import { Icon } from "@iconify/react";
import { useGetSalesReportQuery } from "./salesReportApi";                 // <- place salesReportApi.js next to this page.jsx
import DamagedStock from "./DamagedStock";                              // <- place DamagedStock.jsx next to this page.jsx
import DayClose from "./DayClose";                                      // <- place DayClose.jsx next to this page.jsx
import InvoiceModal from "../crm/components/InvoiceModal";   // the same invoice window as the Sales Invoice page (same path as there)

const money = (n) => Number(n || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const short = (n) => { const v = Math.abs(n); return v >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : v >= 1e3 ? `${+(n / 1e3).toFixed(1)}k` : String(Math.round(n)); };
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;   // local date (not UTC)
const dayText = (s) => new Date(`${s}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
const METHOD = { CASH: "Cash", CARD: "Card", BANK_TRANSFER: "Bank transfer", CHEQUE: "Cheque", ONLINE: "Online payment", MOBILE_WALLET: "Mobile wallet" };

const presets = () => {
  const t = new Date(), d = (n) => { const x = new Date(t); x.setDate(x.getDate() + n); return x; };
  const monday = d(-((t.getDay() + 6) % 7));
  return [
    ["today", "Today", ymd(t), ymd(t)],
    ["yesterday", "Yesterday", ymd(d(-1)), ymd(d(-1))],
    ["week", "This week", ymd(monday), ymd(t)],
    ["month", "This month", ymd(new Date(t.getFullYear(), t.getMonth(), 1)), ymd(t)],
    ["last", "Last month", ymd(new Date(t.getFullYear(), t.getMonth() - 1, 1)), ymd(new Date(t.getFullYear(), t.getMonth(), 0))],
    ["30", "Last 30 days", ymd(d(-29)), ymd(t)],
  ];
};

// daily bars: sales (dark) and money received (green); the returns of the day are in the tooltip
function Trend({ days }) {
  const W = 1000, H = 230, L = 52, B = 26, T = 12, R = 8;
  const max = Math.max(1, ...days.map((x) => Math.max(x.sales, x.received)));
  const step = Math.pow(10, Math.floor(Math.log10(max))), top = Math.ceil(max / step) * step, plotH = H - B - T, plotW = W - L - R;
  const slot = plotW / Math.max(days.length, 1), bw = Math.max(1.5, Math.min(26, slot * 0.36));
  const y = (v) => T + plotH - (v / top) * plotH;
  const every = Math.max(1, Math.ceil(days.length / 10));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Sales and money received per day" style={{ width: "100%", height: "auto", display: "block" }}>
      {[0, 0.25, 0.5, 0.75, 1].map((f) => <g key={f}><line x1={L} x2={W - R} y1={y(top * f)} y2={y(top * f)} stroke="#e5e7eb" /><text x={L - 6} y={y(top * f) + 4} textAnchor="end" fontSize="11" fill="#6b7280">{short(top * f)}</text></g>)}
      {days.map((d, i) => {
        const cx = L + slot * i + slot / 2;
        return (
          <g key={d.d}>
            <title>{`${dayText(d.d)}\nSales: Rs. ${money(d.sales)}\nReceived: Rs. ${money(d.received)}${d.returns > 0 ? `\nReturns: Rs. ${money(d.returns)}` : ""}`}</title>
            <rect x={cx - bw - 1} y={y(d.sales)} width={bw} height={Math.max(0, T + plotH - y(d.sales))} rx="2" fill="#111827" />
            <rect x={cx + 1} y={y(d.received)} width={bw} height={Math.max(0, T + plotH - y(d.received))} rx="2" fill="#15803d" />
            {i % every === 0 && <text x={cx} y={H - 8} textAnchor="middle" fontSize="11" fill="#6b7280">{dayText(d.d)}</text>}
          </g>
        );
      })}
    </svg>
  );
}

const Kpi = ({ icon, label, value, sub, tone }) => (
  <div className="sr-kpi"><span className="ic" style={tone ? { background: tone } : undefined}><Icon icon={icon} width="22" height="22" /></span><div><small>{label}</small><b>{money(value)}</b>{sub && <em>{sub}</em>}</div></div>
);
const Empty = ({ text }) => <div className="text-muted small py-3 text-center">{text}</div>;

export default function SalesReportPage() {
  const P = useMemo(presets, []);
  const [preset, setPreset] = useState("month");
  const [from, setFrom] = useState(P.find((x) => x[0] === "month")[2]);
  const [to, setTo] = useState(P.find((x) => x[0] === "month")[3]);
  const [type, setType] = useState("ALL");
  const [q, setQ] = useState("");
  const [qd, setQd] = useState("");
  const [openJob, setOpenJob] = useState(null);
  const [tab, setTab] = useState("report");              // "report" | "close" (Day close) | "damaged"
  useEffect(() => { const h = setTimeout(() => setQd(q.trim()), 350); return () => clearTimeout(h); }, [q]);
  useEffect(() => {   // use the full content width while this page is open (other pages are not affected)
    const style = document.createElement("style");
    style.textContent = ".page-content > .container-xxl { max-width: 100% !important; }";
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  const { data, isLoading, isFetching, isError, error, refetch } = useGetSalesReportQuery({ from, to, type, q: qd }, { refetchOnMountOrArgChange: true });
  const S = data?.summary, R = data?.returns;
  const pick = (k, a, b) => { setPreset(k); setFrom(a); setTo(b); };
  const rangeText = from === to ? dayText(from) : `${dayText(from)} - ${dayText(to)}`;
  const typeText = type === "SALE" ? "Counter sales" : type === "JOB" ? "Job invoices" : "All invoices";

  const exportCsv = () => {
    if (!data) return;
    const esc = (v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const rows = [
      ["Sales Report", `${from} to ${to}`, typeText, qd ? `Search: ${qd}` : ""], [],
      ["Summary"], ["Invoices", S.invoices], ["Sales", S.sales], ["Returns", S.returns], ["Net sales", S.netSales], ["Money received", S.received], ["Money given back", S.refunded], ["Net received", S.netReceived], ["Cash in drawer", S.cashInDrawer], ["Outstanding (all time)", S.outstanding], [],
      ["Per day"], ["Date", "Sales", "Received", "Returns"], ...data.days.map((d) => [d.d, d.sales, d.received, d.returns]), [],
      ["Payment methods"], ["Method", "Payments", "Received", "Given back", "Net"], ...data.methods.map((m) => [METHOD[m.method] || m.method, m.n, m.received, m.refunded, m.received - m.refunded]), [],
      ["Top spare parts"], ["Item", "Qty sold", "Returned", "Amount"], ...data.topParts.map((x) => [x.name, x.qty, x.returned, x.amount]), [],
      ["Top repairs"], ["Item", "Qty", "Amount"], ...data.topRepairs.map((x) => [x.name, x.qty, x.amount]), [],
      ["Returns"], ["Return", "Invoice", "Type", "Reason", "Value", "Money given back"], ...R.recent.map((x) => [x.returnNo, x.invoiceNo, x.kind, x.reason, x.value, x.refund]), [],
      ["Credit not paid yet"], ["Invoice", "Customer", "Balance", "Due", "Overdue days"], ...data.overdue.map((x) => [x.invoiceNo, x.customer, x.balance, x.due, x.overdueDays]),
    ];
    const blob = new Blob(["﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `sales-report_${from}_${to}.csv`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <div className="container-fluid px-0 sr-page" style={{ width: "100%", maxWidth: "none" }}>
      <style>{`
        .sr-kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 14px; }
        .sr-kpi { background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px 16px; display: flex; align-items: center; gap: 12px; min-width: 0; }
        .sr-kpi .ic { width: 40px; height: 40px; border-radius: 10px; display: grid; place-items: center; flex: 0 0 40px; background: #111827; color: #fff; }
        .sr-kpi small { color: #6b7280; display: block; } .sr-kpi b { font-size: 1.12rem; display: block; font-variant-numeric: tabular-nums; } .sr-kpi em { font-style: normal; font-size: .72rem; color: #6b7280; display: block; }
        .sr-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin-bottom: 14px; }
        .sr-card { background: #fff; border-radius: 12px; box-shadow: 0 1px 2px rgba(0,0,0,.06); padding: 14px 16px; min-width: 0; overflow-x: auto; }
        .sr-card h6 { font-weight: 700; margin: 0 0 10px; display: flex; align-items: center; gap: 6px; }
        .sr-table thead th { background: #111827 !important; color: #fff !important; white-space: nowrap; font-weight: 600; font-size: .78rem; }
        .sr-table td { font-variant-numeric: tabular-nums; } .sr-table .clk { cursor: pointer; } .sr-table .clk:hover { background: #f3f4f6; }
        .sr-leg { display: flex; gap: 14px; font-size: .78rem; color: #6b7280; margin-bottom: 6px; } .sr-leg i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 5px; }
        .sr-bar { height: 6px; border-radius: 3px; background: #e5e7eb; overflow: hidden; margin-top: 3px; } .sr-bar i { display: block; height: 100%; background: #111827; }
        .sr-pill { display: inline-block; font-size: .7rem; font-weight: 700; padding: 1px 9px; border-radius: 999px; background: #e5e7eb; color: #374151; } .sr-pill.ex { background: #ede9fe; color: #5b21b6; } .sr-pill.od { background: #fee2e2; color: #991b1b; }
        @media (max-width: 1199.98px) { .sr-kpis { grid-template-columns: repeat(2, 1fr); } .sr-grid { grid-template-columns: 1fr; } }
        @media (max-width: 575.98px) { .sr-kpis { grid-template-columns: 1fr; } }
        .sr-printhead { display: none; }
        @media print {
          body * { visibility: hidden; } .sr-page, .sr-page * { visibility: visible; } .sr-page { position: absolute; left: 0; top: 0; width: 100%; }
          .no-print { display: none !important; } .sr-printhead { display: block; margin-bottom: 10px; } .sr-card, .sr-kpi { box-shadow: none; border: 1px solid #d1d5db; break-inside: avoid; }
          .sr-kpis { grid-template-columns: repeat(4, 1fr); } .sr-grid { grid-template-columns: 1fr 1fr; } .sr-table thead th { background: #e5e7eb !important; color: #111 !important; }
        }
      `}</style>

      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3 px-3 py-2 rounded border" style={{ backgroundColor: "#e5e7eb" }}>
        <h4 className="mb-0 text-dark d-flex align-items-center gap-2"><Icon icon="mdi:chart-box-outline" width="26" height="26" /> Sales Report</h4>
        <ButtonGroup size="sm" className="no-print">
          <Button variant={tab === "report" ? "dark" : "outline-dark"} onClick={() => setTab("report")}>Report</Button>
          <Button variant={tab === "close" ? "dark" : "outline-dark"} onClick={() => setTab("close")}>Day close</Button>
          <Button variant={tab === "damaged" ? "dark" : "outline-dark"} onClick={() => setTab("damaged")}>Damaged items</Button>
        </ButtonGroup>
        <div className="d-flex align-items-center gap-2 no-print" style={{ visibility: tab === "report" ? "visible" : "hidden" }}>
          <Button size="sm" variant="outline-dark" className="d-flex align-items-center gap-1" onClick={exportCsv} disabled={!data}><Icon icon="mdi:file-excel-outline" width="18" height="18" /> Export CSV</Button>
          <Button size="sm" variant="dark" className="d-flex align-items-center gap-1" onClick={() => window.print()} disabled={!data}><Icon icon="mdi:printer-outline" width="18" height="18" /> Print</Button>
        </div>
      </div>

      {tab === "close" && <DayClose />}
      {tab === "damaged" && <DamagedStock onOpen={(ref) => setOpenJob(ref)} />}

      {tab === "report" && (<>
      <div className="bg-white rounded-3 shadow-sm p-3 mb-3 no-print">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <div className="d-flex flex-wrap gap-1">
            {P.map(([k, l, a, b]) => <Button key={k} size="sm" variant={preset === k ? "dark" : "outline-secondary"} onClick={() => pick(k, a, b)}>{l}</Button>)}
          </div>
          <div className="d-flex align-items-center gap-1">
            <FormControl size="sm" type="date" value={from} max={to || undefined} onChange={(e) => { setPreset("custom"); setFrom(e.target.value || from); }} aria-label="From" style={{ width: 150 }} />
            <span className="text-muted small">to</span>
            <FormControl size="sm" type="date" value={to} min={from || undefined} onChange={(e) => { setPreset("custom"); setTo(e.target.value || to); }} aria-label="To" style={{ width: 150 }} />
          </div>
          <ButtonGroup size="sm">
            {[["ALL", "All"], ["SALE", "Counter sales"], ["JOB", "Job invoices"]].map(([k, l]) => <Button key={k} variant={type === k ? "dark" : "outline-secondary"} onClick={() => setType(k)}>{l}</Button>)}
          </ButtonGroup>
          <div className="position-relative ms-auto" style={{ width: 260, maxWidth: "100%" }}>
            <Icon icon="mdi:magnify" width="18" height="18" className="position-absolute text-muted" style={{ left: 10, top: 9 }} />
            <FormControl size="sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Customer, vehicle, invoice no" style={{ paddingLeft: 32 }} />
          </div>
          <Button size="sm" variant="outline-secondary" onClick={refetch} title="Refresh">{isFetching ? <Spinner size="sm" /> : <Icon icon="mdi:refresh" width="18" height="18" />}</Button>
        </div>
      </div>

      <div className="sr-printhead"><h5 className="mb-0">Sales Report</h5><div className="text-muted small">{rangeText} · {typeText}{qd ? ` · ${qd}` : ""}</div></div>

      {isLoading ? (
        <div className="text-center py-5"><Spinner /></div>
      ) : isError ? (
        <Alert variant="danger" className="d-flex justify-content-between align-items-center"><span>{error?.data?.message || "Failed to load the report."}</span><Button size="sm" variant="outline-danger" onClick={refetch}>Retry</Button></Alert>
      ) : data && (
        <>
          <div className="sr-kpis">
            <Kpi icon="mdi:cash-register" label="Sales (LKR)" value={S.sales} sub={`${S.invoices} invoices`} />
            <Kpi icon="mdi:keyboard-return" label="Returns (LKR)" value={S.returns} sub={`${R.n} returns · ${R.exchanges} exchanges`} tone="#b91c1c" />
            <Kpi icon="mdi:chart-line" label="Net sales (LKR)" value={S.netSales} sub="Sales - returns" />
            <Kpi icon="mdi:cash-clock" label="Outstanding (LKR)" value={S.outstanding} sub={`${S.outstandingCount} unpaid invoices · all time`} tone="#b45309" />
            <Kpi icon="mdi:cash-check" label="Money received (LKR)" value={S.received} sub="Credit is not money received" tone="#15803d" />
            <Kpi icon="mdi:cash-refund" label="Money given back (LKR)" value={S.refunded} sub="Refunds of returns" tone="#b91c1c" />
            <Kpi icon="mdi:cash-multiple" label="Net received (LKR)" value={S.netReceived} sub="Received - given back" tone="#15803d" />
            <Kpi icon="mdi:cash-register" label="Cash in the drawer (LKR)" value={S.cashInDrawer} sub="Cash received - cash given back" />
          </div>

          <div className="sr-card mb-3">
            <h6><Icon icon="mdi:chart-bar" width="18" height="18" /> Per day <span className="text-muted fw-normal small">{rangeText}</span></h6>
            <div className="sr-leg"><span><i style={{ background: "#111827" }} />Sales</span><span><i style={{ background: "#15803d" }} />Money received</span><span className="ms-auto">Hold the mouse over a bar for the numbers</span></div>
            <Trend days={data.days} />
          </div>

          <div className="sr-grid">
            <div className="sr-card">
              <h6><Icon icon="mdi:credit-card-outline" width="18" height="18" /> Payment methods</h6>
              {data.methods.length === 0 ? <Empty text="No payments in this range" /> : (
                <Table size="sm" className="align-middle mb-0 sr-table">
                  <thead><tr><th>Method</th><th className="text-end">Payments</th><th className="text-end">Received</th><th className="text-end">Given back</th><th className="text-end">Net</th></tr></thead>
                  <tbody>
                    {data.methods.map((m) => (
                      <tr key={m.method}><td>{METHOD[m.method] || m.method}<div className="sr-bar"><i style={{ width: `${S.received > 0 ? Math.min(100, (m.received / S.received) * 100) : 0}%` }} /></div></td>
                        <td className="text-end">{m.n}</td><td className="text-end text-success">{money(m.received)}</td><td className="text-end text-danger">{m.refunded > 0 ? money(m.refunded) : "-"}</td><td className="text-end fw-semibold">{money(m.received - m.refunded)}</td></tr>
                    ))}
                  </tbody>
                </Table>
              )}
              {(data.credit.given > 0 || data.credit.exchange > 0) && (
                <div className="small text-muted mt-2">
                  {data.credit.given > 0 && <div>Given on credit in this range: <b>{money(data.credit.given)}</b> (not paid yet)</div>}
                  {data.credit.exchange > 0 && <div>Moved to exchange invoices: <b>{money(data.credit.exchange)}</b> (not cash)</div>}
                </div>
              )}
            </div>

            <div className="sr-card">
              <h6><Icon icon="mdi:keyboard-return" width="18" height="18" /> Returns <span className="text-muted fw-normal small">{R.n} · {money(R.value)}</span></h6>
              {R.n === 0 ? <Empty text="No returns in this range" /> : (
                <>
                  <div className="d-flex flex-wrap gap-2 mb-2">{R.byReason.map((x) => <span key={x.reason} className="sr-pill">{x.reason}: {x.n} · {money(x.v)}</span>)}</div>
                  <div className="small text-muted mb-2">Money given back <b>{money(R.refunded)}</b> · moved to exchange invoices <b>{money(R.transferred)}</b></div>
                  <Table size="sm" className="align-middle mb-0 sr-table">
                    <thead><tr><th>Return</th><th>Invoice</th><th>Reason</th><th className="text-end">Value</th></tr></thead>
                    <tbody>
                      {R.recent.map((x) => (
                        <tr key={x.returnNo} className="clk" onClick={() => setOpenJob(x.ref)}>
                          <td>{x.returnNo} {x.kind === "EXCHANGE" && <span className="sr-pill ex">Exchange</span>}<div className="small text-muted">{x.at}</div></td>
                          <td>{x.invoiceNo}<div className="small text-muted text-truncate" style={{ maxWidth: 120 }}>{x.customer}</div></td>
                          <td>{x.reason}{x.damaged > 0 && <div className="small text-danger">{x.damaged} damaged</div>}</td>
                          <td className="text-end">{money(x.value)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </>
              )}
            </div>

            <div className="sr-card">
              <h6><Icon icon="mdi:package-variant-closed" width="18" height="18" /> Top spare parts</h6>
              {data.topParts.length === 0 ? <Empty text="No spare parts sold in this range" /> : (
                <Table size="sm" className="align-middle mb-0 sr-table">
                  <thead><tr><th>Item</th><th className="text-end">Qty</th><th className="text-end">Returned</th><th className="text-end">Amount</th></tr></thead>
                  <tbody>{data.topParts.map((x) => <tr key={x.name}><td>{x.name}</td><td className="text-end">{x.qty}</td><td className="text-end text-danger">{x.returned > 0 ? x.returned : "-"}</td><td className="text-end">{money(x.amount)}</td></tr>)}</tbody>
                </Table>
              )}
            </div>

            <div className="sr-card">
              <h6><Icon icon="mdi:wrench-outline" width="18" height="18" /> Top repairs and other items</h6>
              {data.topRepairs.length === 0 ? <Empty text="No repairs in this range" /> : (
                <Table size="sm" className="align-middle mb-0 sr-table">
                  <thead><tr><th>Item</th><th className="text-end">Qty</th><th className="text-end">Amount</th></tr></thead>
                  <tbody>{data.topRepairs.map((x) => <tr key={x.name}><td>{x.name}</td><td className="text-end">{x.qty}</td><td className="text-end">{money(x.amount)}</td></tr>)}</tbody>
                </Table>
              )}
            </div>
          </div>

          <div className="sr-card mb-3">
            <h6><Icon icon="mdi:account-clock-outline" width="18" height="18" /> Credit not paid yet <span className="text-muted fw-normal small">oldest due date first · all time</span></h6>
            {data.overdue.length === 0 ? <Empty text="No credit is waiting to be paid" /> : (
              <div className="table-responsive">
                <Table size="sm" className="align-middle mb-0 sr-table">
                  <thead><tr><th>Invoice</th><th>Customer</th><th>Due</th><th className="text-end">Balance</th></tr></thead>
                  <tbody>
                    {data.overdue.map((x) => (
                      <tr key={x.invoiceNo} className="clk" onClick={() => setOpenJob(x.ref)}>
                        <td className="fw-semibold">{x.invoiceNo}</td><td>{x.customer || "-"}</td>
                        <td>{dayText(x.due)} {x.overdueDays > 0 ? <span className="sr-pill od">Overdue {x.overdueDays}d</span> : <span className="sr-pill">Not due yet</span>}</td>
                        <td className="text-end fw-semibold" style={{ color: "#b45309" }}>{money(x.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            )}
          </div>
        </>
      )}
      </>)}

      {openJob && <InvoiceModal key={`inv${openJob}`} jobId={openJob} editable onHide={() => setOpenJob(null)} onOpenInvoice={(ref) => setOpenJob(ref)} />}
    </div>
  );
}