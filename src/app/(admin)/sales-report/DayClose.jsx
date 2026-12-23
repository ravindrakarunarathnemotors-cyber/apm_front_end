"use client";

// Finance > Sales Report > "Day close"   ->   src\app\(admin)\sales-report\DayClose.jsx   (used by page.jsx)
// The cash count at the end of the day: what came in / went out per payment method, the cash that should be in the drawer,
// the cash that was counted, the difference. A closed day keeps its figures; "Reopen" is for a mistake (the old record stays in the history).
import { useEffect, useState } from "react";
import { Alert, Button, FormControl, Spinner, Table } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import { useCloseDayMutation, useGetDayCloseHistoryQuery, useGetDayCloseQuery, useReopenDayMutation } from "./salesReportApi";
import { useGetBankAccountOptionsQuery } from "../crm/components/bankAccountApi";   // the accounts of Finance > Bank Accounts (same import as the Cheque Register page)

const money = (n) => Number(n || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;   // local date (not UTC)
const longDay = (s) => new Date(`${s}T00:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
const when = (t) => (t ? new Date(t).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const METHOD = { CASH: "Cash", CARD: "Card", BANK_TRANSFER: "Bank transfer", CHEQUE: "Cheque", ONLINE: "Online payment", MOBILE_WALLET: "Mobile wallet" };

export default function DayClose() {
  const [date, setDate] = useState(ymd(new Date()));
  const { data, isLoading, isFetching, isError, error, refetch } = useGetDayCloseQuery(date, { refetchOnMountOrArgChange: true });
  const { data: history = [] } = useGetDayCloseHistoryQuery();
  const [closeDay, { isLoading: closing }] = useCloseDayMutation();
  const [reopenDay] = useReopenDayMutation();
  const [opening, setOpening] = useState("");
  const [counted, setCounted] = useState("");
  const blankRow = () => ({ acc: "", to: "", amount: "" });   // acc: "" = not chosen, an account id, or "OTHER" (typed in "to")
  const [rows, setRows] = useState([blankRow()]);              // the cash taken out of the drawer: one row per account
  const setRow = (i, patch) => setRows((rs) => rs.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const { data: accounts = [] } = useGetBankAccountOptionsQuery();
  const [note, setNote] = useState("");
  // every time another day (or a fresh record) is loaded, the inputs start from it
  useEffect(() => {
    if (!data) return;
    setOpening(String(data.cash.opening ?? 0));
    setCounted(data.close ? String(data.close.counted) : "");
    const sp = data.close && Array.isArray(data.close.movedSplit) && data.close.movedSplit.length ? data.close.movedSplit : data.close && data.close.moved > 0 ? [{ accountId: data.close.movedAccountId, to: data.close.movedTo, amount: data.close.moved }] : [];
    setRows(sp.length ? sp.map((x) => ({ acc: x.accountId ? String(x.accountId) : "OTHER", to: x.to || "", amount: String(x.amount) })) : [blankRow()]);
    setNote(data.close ? data.close.note : "");
  }, [data?.date, data?.close?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const closed = data?.close;
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const open = r2(opening);
  const used = rows.filter((x) => Number(x.amount) > 0);
  const movedAmt = closed ? r2(closed.moved) : r2(used.reduce((a, x) => a + Number(x.amount), 0));   // cash taken out of the drawer at the end of the day (banked / given to the owner)
  const destOf = (x) => (x.acc && x.acc !== "OTHER" ? accounts.find((a) => String(a.id) === x.acc)?.label || "" : x.to.trim());
  const inDrawer = data ? r2(open + data.cash.received - data.cash.refunded) : 0;
  const expected = data ? r2(inDrawer - movedAmt) : 0;
  const hasCount = String(counted).trim() !== "" && !Number.isNaN(Number(counted));
  const diff = hasCount ? r2(Number(counted) - expected) : 0;
  const tone = !hasCount ? "#64748b" : Math.abs(diff) < 0.005 ? "#15803d" : diff < 0 ? "#b91c1c" : "#b45309";
  const toneText = !hasCount ? "Count the cash and enter it" : Math.abs(diff) < 0.005 ? "The cash matches" : diff < 0 ? `Short by Rs. ${money(-diff)}` : `Over by Rs. ${money(diff)}`;
  const fail = (ex, fb) => Swal.fire({ title: "Please check", text: ex?.data?.message || fb, icon: "error", confirmButtonColor: "#111" });

  const submit = async () => {
    if (!hasCount || Number(counted) < 0) return fail({}, "Enter the cash you counted.");
    if (used.some((x) => !x.acc)) return fail({}, "Select the account for every amount moved out (or choose Other).");
    if (used.some((x) => x.acc === "OTHER" && !x.to.trim())) return fail({}, "Write where the cash was moved to.");
    if (movedAmt > inDrawer + 0.004) return fail({}, `The cash moved out (Rs. ${money(movedAmt)}) is more than the cash that was in the drawer (Rs. ${money(inDrawer)}).`);
    if (Math.abs(diff) >= 0.005 && !note.trim()) return fail({}, `The counted cash is ${diff < 0 ? "short" : "over"} by Rs. ${money(Math.abs(diff))}. Write a note (what happened).`);
    const ok = await Swal.fire({ title: `Close ${longDay(date)}?`, html: `${used.map((x) => `Moved out <b>Rs. ${money(x.amount)}</b> to ${destOf(x).replace(/[<>&]/g, "")}<br/>`).join("")}Expected <b>Rs. ${money(expected)}</b><br/>Counted <b>Rs. ${money(counted)}</b><br/><span style="color:${tone}">${toneText}</span>`, icon: "question", showCancelButton: true, confirmButtonText: "Close the day", confirmButtonColor: "#111" });
    if (!ok.isConfirmed) return;
    try { await closeDay({ date, openingCash: open, countedCash: Number(counted), moves: used.map((x) => ({ amount: Number(x.amount), accountId: x.acc && x.acc !== "OTHER" ? Number(x.acc) : undefined, to: x.acc === "OTHER" ? x.to.trim() : undefined })), note: note.trim() || undefined }).unwrap(); }
    catch (ex) { fail(ex, "Could not close the day."); }
  };
  const reopen = async () => {
    const r = await Swal.fire({ title: "Reopen this day?", input: "text", inputLabel: "Reason", inputPlaceholder: "Why is it reopened?", showCancelButton: true, confirmButtonText: "Reopen", confirmButtonColor: "#111", inputValidator: (v) => (!v || v.trim().length < 3 ? "Write the reason" : undefined) });
    if (!r.isConfirmed) return;
    try { await reopenDay({ id: closed.id, reason: r.value.trim() }).unwrap(); } catch (ex) { fail(ex, "Could not reopen the day."); }
  };
  const step = (n) => { const d = new Date(`${date}T00:00:00`); d.setDate(d.getDate() + n); setDate(ymd(d)); };

  return (
    <div className="dc-page">
      <style>{`
        .dc-grid { display: grid; grid-template-columns: minmax(0, 1fr) 380px; gap: 14px; align-items: start; }
        .dc-card { background: #fff; border-radius: 12px; box-shadow: 0 1px 2px rgba(0,0,0,.06); padding: 14px 16px; min-width: 0; overflow-x: auto; margin-bottom: 14px; }
        .dc-card h6 { font-weight: 700; margin: 0 0 10px; display: flex; align-items: center; gap: 6px; }
        .dc-table thead th { background: #111827 !important; color: #fff !important; font-weight: 600; font-size: .78rem; white-space: nowrap; } .dc-table td { font-variant-numeric: tabular-nums; }
        .dc-sum { border-radius: 14px; padding: 16px 18px; background: linear-gradient(145deg, #0f172a, #1e293b); color: #fff; margin-bottom: 14px; }
        .dc-sum .cap { color: #cbd5e1; text-transform: uppercase; letter-spacing: .08em; font-weight: 700; font-size: .68rem; }
        .dc-line { display: flex; justify-content: space-between; align-items: center; gap: 10px; color: #cbd5e1; font-size: .86rem; padding: 4px 0; } .dc-line b, .dc-line span:last-child { font-variant-numeric: tabular-nums; }
        .dc-line.big { color: #fff; font-weight: 700; font-size: 1rem; border-top: 1px solid rgba(255,255,255,.18); margin-top: 6px; padding-top: 8px; }
        .dc-in { width: 150px; height: 34px; text-align: right; border: 1px solid #94a3b8; border-radius: 8px; padding: 0 8px; background: #fff; color: #0f172a; font-variant-numeric: tabular-nums; } .dc-in:disabled { background: #e2e8f0; color: #475569; }
        .dc-count { width: 100%; height: 50px; font-size: 1.4rem; font-weight: 700; text-align: right; border: 2px solid #94a3b8; border-radius: 12px; padding: 0 12px; background: #fff; color: #0f172a; } .dc-count:disabled { background: #e2e8f0; }
        .dc-diff { margin-top: 10px; padding: 10px 12px; border-radius: 10px; background: rgba(255,255,255,.1); font-weight: 700; display: flex; justify-content: space-between; gap: 8px; }
        .dc-note { width: 100%; border-radius: 10px; border: 1px solid #94a3b8; padding: 8px 10px; background: #fff; color: #0f172a; margin-top: 10px; font-size: .88rem; } .dc-note:disabled { background: #e2e8f0; }
        .dc-go { width: 100%; margin-top: 12px; height: 48px; border: 0; border-radius: 12px; background: #fff; color: #0f172a; font-weight: 700; font-size: .98rem; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; } .dc-go:disabled { opacity: .5; cursor: not-allowed; }
        .dc-stat { display: flex; justify-content: space-between; gap: 10px; padding: 5px 0; border-top: 1px solid #eef2f6; } .dc-stat:first-of-type { border-top: 0; }
        .dc-pill { display: inline-block; font-size: .7rem; font-weight: 700; padding: 1px 9px; border-radius: 999px; background: #e5e7eb; color: #374151; } .dc-pill.ok { background: #dcfce7; color: #166534; } .dc-pill.bad { background: #fee2e2; color: #991b1b; } .dc-pill.warn { background: #fef3c7; color: #92400e; }
        .dc-hist tr { cursor: pointer; } .dc-hist tr:hover { background: #f3f4f6; }
        @media (max-width: 991.98px) { .dc-grid { grid-template-columns: 1fr; } .dc-in { width: 120px; } }
        @media print { .dc-grid { grid-template-columns: 1fr 1fr; } .dc-sum { background: #fff !important; color: #111 !important; border: 1px solid #999; } .dc-sum .cap, .dc-line { color: #111 !important; } .dc-count, .dc-in, .dc-note { border: 1px solid #999 !important; } .dc-diff { background: #f3f4f6 !important; } .dc-go { display: none; } }
      `}</style>

      <div className="bg-white rounded-3 shadow-sm p-3 mb-3 no-print d-flex flex-wrap align-items-center gap-2">
        <Button size="sm" variant="outline-secondary" onClick={() => step(-1)} aria-label="Previous day"><Icon icon="mdi:chevron-left" width="18" height="18" /></Button>
        <FormControl size="sm" type="date" value={date} max={ymd(new Date())} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Day" style={{ width: 160 }} />
        <Button size="sm" variant="outline-secondary" onClick={() => step(1)} disabled={date >= ymd(new Date())} aria-label="Next day"><Icon icon="mdi:chevron-right" width="18" height="18" /></Button>
        <Button size="sm" variant="outline-secondary" onClick={() => setDate(ymd(new Date()))}>Today</Button>
        <span className="text-muted small ms-2">{longDay(date)}</span>
        <div className="ms-auto d-flex gap-2">
          <Button size="sm" variant="outline-secondary" onClick={refetch} title="Refresh">{isFetching ? <Spinner size="sm" /> : <Icon icon="mdi:refresh" width="18" height="18" />}</Button>
          <Button size="sm" variant="dark" className="d-flex align-items-center gap-1" onClick={() => window.print()} disabled={!data}><Icon icon="mdi:printer-outline" width="18" height="18" /> Print</Button>
        </div>
      </div>

      {isLoading ? <div className="text-center py-5"><Spinner /></div>
        : isError ? <Alert variant="danger" className="d-flex justify-content-between align-items-center"><span>{error?.data?.message || "Failed to load the day."}</span><Button size="sm" variant="outline-danger" onClick={refetch}>Retry</Button></Alert>
        : data && (
          <div className="dc-grid">
            <div>
              {closed && (
                <Alert variant={closed.difference === 0 ? "success" : "warning"} className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                  <span><Icon icon="mdi:lock-outline" width="18" height="18" /> <b>Closed</b> by {closed.closedBy || "-"} · {when(closed.closedAt)}</span>
                  {data.can?.reopen === false ? <span className="small text-muted no-print">You cannot reopen a closed day</span> : <Button size="sm" variant="outline-dark" className="no-print" onClick={reopen}>Reopen</Button>}
                </Alert>
              )}
              {data.changedAfterClose && (
                <Alert variant="danger" className="py-2 small">
                  <Icon icon="mdi:alert-outline" width="18" height="18" /> After this day was closed, a payment or return of this day was changed. The cash that should be in the drawer is now <b>Rs. {money(data.cash.expected)}</b>; it was <b>Rs. {money(closed.expected)}</b> when the day was closed. Reopen the day and count again.
                </Alert>
              )}

              <div className="dc-card">
                <h6><Icon icon="mdi:credit-card-outline" width="18" height="18" /> Money by payment method</h6>
                {data.methods.length === 0 ? <div className="text-muted small py-2">No payments or refunds on this day.</div> : (
                  <Table size="sm" className="align-middle mb-0 dc-table">
                    <thead><tr><th>Method</th><th className="text-end">Payments</th><th className="text-end">Received</th><th className="text-end">Given back</th><th className="text-end">Net</th></tr></thead>
                    <tbody>
                      {data.methods.map((m) => {
                        const accs = (data.byAccount || []).filter((x) => x.method === m.method);
                        return [
                          <tr key={m.method}><td>{METHOD[m.method] || m.method}</td><td className="text-end">{m.n}</td><td className="text-end text-success">{money(m.received)}</td><td className="text-end text-danger">{m.refunded > 0 ? money(m.refunded) : "-"}</td><td className="text-end fw-semibold">{money(m.received - m.refunded)}</td></tr>,
                          ...accs.map((x, i) => (
                            <tr key={`${m.method}-${x.accountId ?? "none"}-${i}`} className="text-muted" style={{ fontSize: ".82rem" }}>
                              <td style={{ paddingLeft: 22 }}><Icon icon="mdi:subdirectory-arrow-right" width="14" height="14" /> {x.accountId ? <>{x.label}{x.kind === "CASH" ? " (cash)" : ""}</> : <span title={m.method === "CHEQUE" ? "A cheque is put in an account when it is cleared" : "No account was chosen for this payment"}>Not put in an account</span>}</td>
                              <td className="text-end">{x.n}</td><td className="text-end">{money(x.amount)}</td><td /><td />
                            </tr>
                          )),
                        ];
                      })}
                      <tr className="fw-bold"><td>Total</td><td /><td className="text-end">{money(data.received)}</td><td className="text-end">{data.refunded > 0 ? money(data.refunded) : "-"}</td><td className="text-end">{money(data.received - data.refunded)}</td></tr>
                    </tbody>
                  </Table>
                )}
                {(data.onCredit > 0 || data.exchange > 0) && (
                  <div className="small text-muted mt-2">
                    {data.onCredit > 0 && <div>Given on credit today: <b>{money(data.onCredit)}</b> (not money received)</div>}
                    {data.exchange > 0 && <div>Moved to exchange invoices: <b>{money(data.exchange)}</b> (not cash)</div>}
                  </div>
                )}
              </div>

              <div className="dc-card">
                <h6><Icon icon="mdi:chart-box-outline" width="18" height="18" /> The day</h6>
                <div className="dc-stat"><span>Invoices made</span><b>{data.sales.invoices}</b></div>
                <div className="dc-stat"><span>Sales (before returns)</span><b>Rs. {money(data.sales.value)}</b></div>
                <div className="dc-stat"><span>Returns / exchanges</span><b>{data.returns.n} · Rs. {money(data.returns.value)}</b></div>
              </div>

              <div className="dc-card no-print">
                <h6><Icon icon="mdi:history" width="18" height="18" /> Closed days</h6>
                {history.length === 0 ? <div className="text-muted small py-2">No day has been closed yet.</div> : (
                  <Table size="sm" className="align-middle mb-0 dc-table dc-hist">
                    <thead><tr><th>Date</th><th className="text-end">Moved out</th><th className="text-end">Expected</th><th className="text-end">Counted</th><th className="text-end">Difference</th><th>By</th><th /></tr></thead>
                    <tbody>
                      {history.map((h) => (
                        <tr key={h.id} onClick={() => setDate(h.date)} title={h.reopenReason ? `Reopened: ${h.reopenReason}` : h.note}>
                          <td>{new Date(`${h.date}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</td>
                          <td className="text-end" title={h.movedTo || undefined}>{h.moved > 0 ? money(h.moved) : "-"}</td>
                          <td className="text-end">{money(h.expected)}</td><td className="text-end">{money(h.counted)}</td>
                          <td className="text-end fw-semibold" style={{ color: Math.abs(h.difference) < 0.005 ? "#15803d" : h.difference < 0 ? "#b91c1c" : "#b45309" }}>{Math.abs(h.difference) < 0.005 ? "0.00" : money(h.difference)}</td>
                          <td>{h.closedBy || "-"}</td><td>{!h.isActive && <span className="dc-pill warn">Reopened</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
              </div>
            </div>

            <aside>
              <section className="dc-sum">
                <div className="cap">Cash in the drawer</div>
                <div className="dc-line"><span>Opening cash{!closed && data.previousClose ? ` (counted on ${new Date(`${data.previousClose}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })})` : ""}</span>
                  <input className="dc-in" type="number" min="0" step="0.01" value={opening} disabled={Boolean(closed)} onChange={(e) => setOpening(e.target.value)} aria-label="Opening cash" /></div>
                <div className="dc-line"><span>+ Cash received</span><span>{money(data.cash.received)}</span></div>
                <div className="dc-line"><span>- Cash given back</span><span>{money(data.cash.refunded)}</span></div>
                <div className="dc-line"><span>- Cash moved out (banked / taken)</span><span>{money(movedAmt)}</span></div>
                {closed
                  ? (rows.filter((x) => Number(x.amount) > 0).map((x, i) => <div key={i} className="dc-line" style={{ paddingLeft: 12 }}><span>{destOf(x) || "-"}</span><span>{money(x.amount)}</span></div>))
                  : (
                    <div style={{ background: "rgba(255,255,255,.07)", borderRadius: 10, padding: "8px 10px", margin: "2px 0 4px" }}>
                      {rows.map((x, i) => (
                        <div key={i} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 92px 22px", gap: 6, marginBottom: 6 }}>
                          <div style={{ minWidth: 0 }}>
                            <select className="dc-in" style={{ width: "100%", textAlign: "left" }} value={x.acc} onChange={(e) => setRow(i, { acc: e.target.value })} aria-label="Account the cash was moved to">
                              <option value="">Select the account</option>
                              {accounts.map((a) => <option key={a.id} value={String(a.id)}>{a.label}{a.kind === "CASH" ? " (cash)" : ""}</option>)}
                              <option value="OTHER">Other (write below)</option>
                            </select>
                            {x.acc === "OTHER" && <input className="dc-in" style={{ width: "100%", textAlign: "left", marginTop: 4 }} type="text" maxLength={120} value={x.to} onChange={(e) => setRow(i, { to: e.target.value })} placeholder="Owner / person / other" aria-label="Cash moved to" />}
                          </div>
                          <input className="dc-in" style={{ width: "100%" }} type="number" min="0" step="0.01" value={x.amount} onChange={(e) => setRow(i, { amount: e.target.value })} placeholder="0.00" aria-label="Amount moved" />
                          {rows.length > 1 ? <button type="button" onClick={() => setRows((rs) => rs.filter((_, k) => k !== i))} aria-label="Remove" style={{ border: 0, background: "transparent", color: "#cbd5e1", cursor: "pointer", padding: 0 }}>✕</button> : <span />}
                        </div>
                      ))}
                      <button type="button" onClick={() => setRows((rs) => [...rs, blankRow()])} disabled={rows.length >= 10} style={{ border: 0, background: "transparent", color: "#e2e8f0", fontSize: ".8rem", cursor: "pointer", padding: 0, textDecoration: "underline" }}>+ Add another account</button>
                    </div>
                  )}
                <div className="dc-line big"><span>Expected cash</span><span>Rs. {money(expected)}</span></div>

                <div className="cap" style={{ marginTop: 14 }}><label htmlFor="dc-counted" style={{ margin: 0 }}>Counted cash</label></div>
                <input id="dc-counted" className="dc-count" type="number" min="0" step="0.01" inputMode="decimal" value={counted} disabled={Boolean(closed)} onChange={(e) => setCounted(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !closed && submit()} placeholder="0.00" />
                <div className="dc-diff" style={{ color: tone === "#64748b" ? "#cbd5e1" : "#fff", borderLeft: `5px solid ${tone}` }}><span>Difference</span><span>{hasCount ? `${diff > 0 ? "+" : ""}${money(diff)}` : "-"}</span></div>
                <div style={{ marginTop: 6, fontSize: ".82rem", color: "#cbd5e1" }}>{toneText}</div>
                <textarea className="dc-note" rows={2} maxLength={500} value={note} disabled={Boolean(closed)} onChange={(e) => setNote(e.target.value)} placeholder={Math.abs(diff) >= 0.005 && hasCount ? "Why is the cash short / over? (required)" : "Note (optional)"} aria-label="Note" />
                {!closed
                  ? <button type="button" className="dc-go no-print" disabled={closing || !hasCount} onClick={submit}>{closing ? <Spinner size="sm" /> : <Icon icon="mdi:lock-check-outline" width="20" height="20" />} Close the day</button>
                  : <div className="mt-2 small" style={{ color: "#cbd5e1" }}>Closed. The figures above are those of {when(closed.closedAt)}.</div>}
              </section>
            </aside>
          </div>
        )}
    </div>
  );
}