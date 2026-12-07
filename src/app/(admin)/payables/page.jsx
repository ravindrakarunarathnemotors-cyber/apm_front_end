"use client";

// Finance > "Supplier Payables"   ->   src\app\(admin)\payables\page.jsx   (route /payables)
// What the garage owes its suppliers: bills on credit (from a GRN or typed by hand), payments (cash / bank transfer / cheque) and the cheques given to suppliers.
// A cheque counts as paid when it is written; the bank account goes down only when the cheque clears.
import { useState } from "react";
import { Dropdown, Form, Modal, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import {
  useGetPayableSummaryQuery, useGetPayableSuppliersQuery, useGetPayableGrnsQuery, useGetSupplierBillsQuery, useGetSupplierBillQuery,
  useAddSupplierBillMutation, useUpdateSupplierBillMutation, useDeleteSupplierBillMutation, usePaySupplierBillMutation, useVoidSupplierPaymentMutation,
  useGetSupplierReturnsQuery, useAddSupplierCreditMutation, useVoidSupplierCreditMutation,
  useGetSupplierChequesQuery, useClearSupplierChequeMutation, useCancelSupplierChequeMutation,
} from "../crm/components/payableApi";                                      // src/app/(admin)/crm/components/payableApi.js
import { useGetBankAccountOptionsQuery } from "../crm/components/bankAccountApi";   // src/app/(admin)/crm/components/bankAccountApi.js
import { usePermissions } from "../crm/components/permissionsApi";          // src/app/(admin)/crm/components/permissionsApi.js
import { BANK_CSS, fmt, fmtDay, today, errText } from "../bank-accounts/BankModals";

const UPLOAD_URL = `${process.env.NEXT_PUBLIC_BASE_URL}/file/upload`;       // same upload as the item photos
const URL_FIX = ["https://i4i4.fra.idrivee2-52.com", "https://d8y1.c2.e2-9.dev"];
const PAGE = 20;
const fail = (title, e) => Swal.fire({ icon: "error", title, text: errText(e), confirmButtonColor: "#111" });
const addDays = (d, n) => { const x = new Date(`${d}T00:00:00`); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
const termDays = (t) => { const n = Number(String(t || "").match(/\d+/)?.[0]); return n > 0 && n < 1000 ? n : 0; };

const BILL_ST = { UNPAID: ["Unpaid", "slate"], PARTIAL: ["Part paid", "blue"], PAID: ["Paid", "dark"], OVERDUE: ["Overdue", "amber"] };
const CH_ST = { ISSUED: ["With supplier", "blue"], CLEARED: ["Cleared", "dark"], CANCELLED: ["Cancelled", "mute"] };
const Pill = ({ map, s }) => { const [n, t] = map[s] || [s, "mute"]; return <span className={`pb-pill ${t}`}>{n}</span>; };
function DueBadge({ days, paid }) {
  if (paid || days === null || days === undefined) return null;
  if (days < 0) return <span className="pb-due late">{-days}d overdue</span>;
  if (days === 0) return <span className="pb-due now">Due today</span>;
  return <span className="pb-due">in {days}d</span>;
}
function Field({ label, req, err, hint, children }) {
  return (
    <div>
      <div className="bk-lbl">{label}{req ? " *" : ""}</div>
      {children}
      {err ? <div className="bk-err"><Icon icon="mdi:alert-circle-outline" width="14" height="14" /> {err}</div> : hint ? <div className="bk-hint">{hint}</div> : null}
    </div>
  );
}
function AccCard({ on, icon, title, sub, bal, onClick }) {
  return (
    <button type="button" className={`ex-acc ${on ? "on" : ""}`} onClick={onClick}>
      <span className="ic"><Icon icon={icon} width="20" height="20" /></span>
      <span className="tx"><b>{title}</b><small>{sub}</small></span>
      {bal !== undefined && <span className="bl">{fmt(bal)}</span>}
      <span className="rd" />
    </button>
  );
}

/* ---------- add / edit a bill ---------- */
function BillModal({ bill, supplierId, suppliers, onHide }) {
  const edit = !!bill;
  const [add] = useAddSupplierBillMutation();
  const [upd] = useUpdateSupplierBillMutation();
  const [f, setF] = useState(() => ({
    supplierId: bill ? String(bill.supplierId) : supplierId ? String(supplierId) : "", grnId: bill?.grnId ? String(bill.grnId) : "", invoiceNo: bill?.invoiceNo || "",
    billDate: bill?.billDate || today(), dueDate: bill?.dueDate || "", amount: bill ? String(bill.amount) : "", note: bill?.note || "", billUrl: bill?.billUrl || "",
  }));
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const { data: grns = [] } = useGetPayableGrnsQuery({ supplier: f.supplierId }, { skip: !f.supplierId });
  const sup = suppliers.find((s) => String(s.id) === f.supplierId);
  const days = termDays(sup?.paymentTerms);
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErr((x) => ({ ...x, [k]: undefined })); };
  const pickSupplier = (id) => {
    const s = suppliers.find((x) => String(x.id) === id);
    setF((x) => ({ ...x, supplierId: id, grnId: "", dueDate: x.dueDate || (termDays(s?.paymentTerms) ? addDays(x.billDate, termDays(s.paymentTerms)) : "") }));
    setErr((x) => ({ ...x, supplierId: undefined }));
  };
  const pickGrn = (id) => {
    const g = grns.find((x) => String(x.id) === id);
    setF((x) => ({ ...x, grnId: id, invoiceNo: g?.invoiceNo || x.invoiceNo, amount: g?.amount ? String(g.amount) : x.amount, billDate: g?.invoiceDate || x.billDate }));
  };
  const upload = async (file) => {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) return setErr((x) => ({ ...x, bill: "The file is bigger than 8 MB" }));
    setUploading(true);
    try {
      const fd = new FormData(); fd.append("file", file);
      const res = await fetch(UPLOAD_URL, { method: "POST", body: fd });
      const up = await res.json().catch(() => ({}));
      if (!res.ok || !up.fileUrl) throw new Error(up.message || `Upload failed (${res.status})`);
      set("billUrl", URL_FIX[0] ? up.fileUrl.replace(URL_FIX[0], URL_FIX[1]) : up.fileUrl);
    } catch (ex) { setErr((x) => ({ ...x, bill: ex.message })); } finally { setUploading(false); }
  };
  const save = async () => {
    const e = {};
    const amt = Number(String(f.amount).replace(/,/g, ""));
    if (!f.supplierId) e.supplierId = "Choose a supplier";
    if (!f.amount || !(amt > 0)) e.amount = "Enter the amount of the bill";
    else if (edit && amt < bill.paid + (bill.credited || 0) - 0.001) e.amount = `${fmt(bill.paid + (bill.credited || 0))} is already paid or credited. The amount cannot be less`;
    if (!f.billDate) e.billDate = "Choose the bill date";
    if (f.dueDate && f.dueDate < f.billDate) e.dueDate = "The due date is before the bill date";
    setErr(e);
    if (Object.keys(e).length) return;
    const body = { supplierId: Number(f.supplierId), grnId: f.grnId ? Number(f.grnId) : null, invoiceNo: f.invoiceNo, billDate: f.billDate, dueDate: f.dueDate, amount: amt, note: f.note, billUrl: f.billUrl };
    setBusy(true);
    try { if (edit) await upd({ id: bill.id, ...body }).unwrap(); else await add(body).unwrap(); onHide(); }
    catch (ex) { fail("Could not save", ex); } finally { setBusy(false); }
  };
  const isImg = /\.(png|jpe?g|webp|gif)(\?|$)/i.test(f.billUrl);
  return (
    <Modal className="bk-modal ex-modal" show onHide={onHide} centered size="lg" backdrop="static">
      <Modal.Header closeButton><Modal.Title style={{ fontSize: "1.15rem", fontWeight: 800 }}><Icon icon="mdi:file-document-plus-outline" width="24" height="24" className="me-2" />{edit ? "Edit supplier bill" : "Add supplier bill"}</Modal.Title></Modal.Header>
      <div className="bk-mbody ex-mb">
        <div className="ex-cols">
          <div className="ex-left">
            <Field label="Supplier" req err={err.supplierId} hint={sup?.paymentTerms ? `Terms: ${sup.paymentTerms}` : undefined}>
              <Form.Select value={f.supplierId} onChange={(e) => pickSupplier(e.target.value)} isInvalid={!!err.supplierId} disabled={edit && bill.paid + (bill.credited || 0) > 0}>
                <option value="">Choose a supplier</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Form.Select>
            </Field>
            {f.supplierId && grns.length > 0 && (
              <div className="ex-sec">
                <Field label="From a received GRN" hint="Optional. Fills the bill number and the amount.">
                  <Form.Select value={f.grnId} onChange={(e) => pickGrn(e.target.value)}>
                    <option value="">Not linked to a GRN</option>
                    {grns.map((g) => <option key={g.id} value={g.id}>{g.grnNo}{g.invoiceNo ? ` · ${g.invoiceNo}` : ""}{g.amount ? ` · ${fmt(g.amount)}` : ""}</option>)}
                  </Form.Select>
                </Field>
              </div>
            )}
            <div className="ex-sec"><Field label="Supplier bill no"><Form.Control placeholder="Optional" maxLength={60} value={f.invoiceNo} onChange={(e) => set("invoiceNo", e.target.value)} /></Field></div>
            <div className={`ex-amount mt-3 ${err.amount ? "bad" : ""}`}>
              <span className="lb">Bill amount</span>
              <div className="in"><span className="cu">LKR</span><input inputMode="decimal" placeholder="0.00" value={f.amount} aria-label="Bill amount" onChange={(e) => set("amount", e.target.value.replace(/[^0-9.,]/g, ""))} /></div>
              {err.amount && <div className="bk-err"><Icon icon="mdi:alert-circle-outline" width="14" height="14" /> {err.amount}</div>}
            </div>
          </div>
          <div className="ex-right">
            <Field label="Bill date" req err={err.billDate}><Form.Control type="date" max={today()} value={f.billDate} onChange={(e) => set("billDate", e.target.value)} isInvalid={!!err.billDate} /></Field>
            <div className="ex-sec">
              <Field label="Due date" err={err.dueDate} hint="When the supplier has to be paid.">
                <Form.Control type="date" min={f.billDate} value={f.dueDate} onChange={(e) => set("dueDate", e.target.value)} isInvalid={!!err.dueDate} />
              </Field>
              <div className="ex-date mt-2">
                {[7, 14, 30, 60].map((n) => <button type="button" key={n} className={f.dueDate === addDays(f.billDate, n) ? "on" : ""} onClick={() => set("dueDate", addDays(f.billDate, n))}>{n} days</button>)}
                {days > 0 && ![7, 14, 30, 60].includes(days) && <button type="button" className={f.dueDate === addDays(f.billDate, days) ? "on" : ""} onClick={() => set("dueDate", addDays(f.billDate, days))}>{days} days (terms)</button>}
              </div>
            </div>
            <div className="ex-sec"><Field label="Note"><Form.Control as="textarea" rows={2} maxLength={1000} placeholder="Optional" value={f.note} onChange={(e) => set("note", e.target.value)} /></Field></div>
            <div className="ex-sec">
              <Field label="Bill photo" err={err.bill}>
                {f.billUrl ? (
                  <div className="ex-bill">
                    {isImg ? <img src={f.billUrl} alt="Bill" /> : <span className="ic"><Icon icon="mdi:file-document-outline" width="22" height="22" /></span>}
                    <a href={f.billUrl} target="_blank" rel="noreferrer" className="bk-btn ghost ex-sm">Open</a>
                    <button type="button" className="bk-btn ghost ex-sm" onClick={() => set("billUrl", "")}>Remove</button>
                  </div>
                ) : (
                  <label className="ex-drop">
                    {uploading ? <Spinner size="sm" /> : <Icon icon="mdi:camera-plus-outline" width="20" height="20" />}
                    <span>{uploading ? "Uploading..." : "Photo or PDF"}</span>
                    <input type="file" accept="image/*,application/pdf" hidden disabled={uploading} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
                  </label>
                )}
              </Field>
            </div>
          </div>
        </div>
      </div>
      <Modal.Footer>
        <button type="button" className="bk-btn ghost" onClick={onHide}>Cancel</button>
        <button type="button" className="bk-btn" disabled={busy || uploading} onClick={save}>{busy ? <Spinner size="sm" /> : <Icon icon="mdi:check" width="18" height="18" />} {edit ? "Save changes" : "Save bill"}</button>
      </Modal.Footer>
    </Modal>
  );
}

/* ---------- pay a bill ---------- */
function PayModal({ bill, onHide }) {
  const { data: opts = [] } = useGetBankAccountOptionsQuery();
  const [pay] = usePaySupplierBillMutation();
  const accounts = opts.filter((a) => a.currency === "LKR");
  const [method, setMethod] = useState("BANK_TRANSFER");
  const [f, setF] = useState({ amount: String(bill.balance), date: today(), reference: "", chequeNo: "", chequeDate: today(), accountId: null });
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);
  const kind = method === "CASH" ? "CASH" : "BANK";
  const list = accounts.filter((a) => a.kind === kind);
  const dflt = list.find((a) => a.isDefault) || list[0];
  const accountId = f.accountId && list.some((a) => String(a.id) === f.accountId) ? f.accountId : dflt ? String(dflt.id) : "";
  const acc = list.find((a) => String(a.id) === accountId);
  const amt = Number(String(f.amount).replace(/,/g, "")) || 0;
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErr((x) => ({ ...x, [k]: undefined })); };
  const afterAcc = acc ? Number(acc.balance || 0) - amt : 0;
  const short = !!acc && amt > 0 && afterAcc < -0.001;
  const left = bill.balance - amt;

  const save = async () => {
    const e = {};
    if (!(amt > 0)) e.amount = "Enter the amount";
    else if (amt > bill.balance + 0.001) e.amount = `Only ${fmt(bill.balance)} is still due`;
    else if (short && method !== "CHEQUE") e.amount = `Not enough money in ${acc.label}`;
    if (!accountId) e.accountId = kind === "CASH" ? "There is no Cash account" : "There is no bank account";
    if (!f.date) e.date = "Choose the date"; else if (f.date > today()) e.date = "The date is in the future";
    if (method === "CHEQUE") { if (!f.chequeNo.trim()) e.chequeNo = "Enter the cheque number"; if (!f.chequeDate) e.chequeDate = "Enter the date on the cheque"; }
    setErr(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await pay({ id: bill.id, amount: amt, method, date: f.date, accountId: Number(accountId), reference: f.reference, chequeNo: f.chequeNo.trim(), chequeDate: f.chequeDate }).unwrap();
      onHide();
    } catch (ex) { fail("Could not save the payment", ex); } finally { setBusy(false); }
  };
  const METHODS = [["BANK_TRANSFER", "Bank transfer", "mdi:bank-transfer"], ["CHEQUE", "Cheque", "mdi:checkbook"], ["CASH", "Cash", "mdi:cash"]];
  return (
    <Modal className="bk-modal ex-modal" show onHide={onHide} centered size="xl" backdrop="static">
      <Modal.Header closeButton><Modal.Title style={{ fontSize: "1.15rem", fontWeight: 800 }}><Icon icon="mdi:cash-fast" width="24" height="24" className="me-2" />Pay supplier</Modal.Title></Modal.Header>
      <div className="bk-mbody ex-mb">
        <div className="pb-bill">
          <div><div className="bk-lbl">Supplier</div><b>{bill.supplierName}</b></div>
          <div><div className="bk-lbl">Bill</div><b>{bill.invoiceNo || `#${bill.id}`}</b></div>
          <div><div className="bk-lbl">Due</div><b>{bill.dueDate ? fmtDay(bill.dueDate) : "—"}</b> <DueBadge days={bill.daysToDue} /></div>
          <div><div className="bk-lbl">Balance due</div><b>{fmt(bill.balance)} LKR</b></div>
        </div>
        <div className="ex-cols">
          <div className="ex-left">
            <div className={`ex-amount ${err.amount ? "bad" : ""}`}>
              <span className="lb">Amount to pay</span>
              <div className="in"><span className="cu">LKR</span><input inputMode="decimal" autoFocus placeholder="0.00" value={f.amount} aria-label="Amount" onChange={(e) => set("amount", e.target.value.replace(/[^0-9.,]/g, ""))} /></div>
              {err.amount && <div className="bk-err"><Icon icon="mdi:alert-circle-outline" width="14" height="14" /> {err.amount}</div>}
            </div>
            <div className="ex-date mt-2">
              <button type="button" className={amt === bill.balance ? "on" : ""} onClick={() => set("amount", String(bill.balance))}>Full balance</button>
              <button type="button" onClick={() => set("amount", String(Math.round(bill.balance / 2 * 100) / 100))}>Half</button>
              <span className="text-muted small">{amt > 0 && left > 0.004 ? `${fmt(left)} will still be due` : amt > 0 ? "The bill will be fully paid" : ""}</span>
            </div>
            <div className="ex-sec">
              <div className="bk-lbl">How is it paid</div>
              <div className="pb-seg">
                {METHODS.map(([k, n, ic]) => <button type="button" key={k} className={method === k ? "on" : ""} onClick={() => setMethod(k)}><Icon icon={ic} width="20" height="20" />{n}</button>)}
              </div>
            </div>
            {method === "CHEQUE" && (
              <div className="ex-sec">
                <div className="ex-two">
                  <Field label="Cheque number" req err={err.chequeNo}><Form.Control placeholder="e.g. 000123" maxLength={30} value={f.chequeNo} onChange={(e) => set("chequeNo", e.target.value)} isInvalid={!!err.chequeNo} /></Field>
                  <Field label="Date on the cheque" req err={err.chequeDate}><Form.Control type="date" value={f.chequeDate} onChange={(e) => set("chequeDate", e.target.value)} isInvalid={!!err.chequeDate} /></Field>
                </div>
                <div className="ex-after mt-2"><Icon icon="mdi:information-outline" width="16" height="16" /><span>The bill counts as paid now. The account goes down when the bank clears the cheque (Cheques issued tab).</span></div>
              </div>
            )}
          </div>
          <div className="ex-right">
            <div className="ex-sec" style={{ marginTop: 0 }}>
              <div className="bk-lbl">{method === "CHEQUE" ? "Cheque is drawn on" : "Paid from"} *</div>
              <div className="ex-accs">
                {list.map((a) => <AccCard key={a.id} on={accountId === String(a.id)} icon={a.kind === "CASH" ? "mdi:cash" : "mdi:bank-outline"} title={a.label} sub={a.kind === "CASH" ? "Cash" : "Bank account"} bal={a.balance} onClick={() => set("accountId", String(a.id))} />)}
                {!list.length && <div className="text-muted small">No {kind === "CASH" ? "Cash" : "bank"} account in LKR. Add one in Bank Accounts.</div>}
              </div>
              {err.accountId && <div className="bk-err">{err.accountId}</div>}
              {acc && amt > 0 && (
                <div className={`ex-after ${short ? "bad" : ""}`}>
                  <Icon icon={short ? "mdi:alert-circle-outline" : "mdi:information-outline"} width="16" height="16" />
                  <span>{method === "CHEQUE" ? <>Balance now <b>{fmt(acc.balance)} LKR</b>{short ? ". Keep enough money in it before the cheque date." : ""}</> : <>{short ? "Not enough money. " : ""}Balance after: <b>{fmt(afterAcc)} LKR</b></>}</span>
                </div>
              )}
            </div>
            <div className="ex-sec"><div className="ex-two">
              <Field label="Payment date" req err={err.date}><Form.Control type="date" max={today()} value={f.date} onChange={(e) => set("date", e.target.value)} isInvalid={!!err.date} /></Field>
              <Field label="Reference"><Form.Control placeholder="Optional" maxLength={80} value={f.reference} onChange={(e) => set("reference", e.target.value)} /></Field>
            </div></div>
          </div>
        </div>
      </div>
      <Modal.Footer className="ex-foot">
        <div className="ex-sum">{amt > 0 ? <><b>{fmt(amt)} LKR</b><span> · {METHODS.find((m) => m[0] === method)[1]}{acc ? ` · ${acc.label}` : ""}</span></> : <span>Enter the amount</span>}</div>
        <button type="button" className="bk-btn ghost" onClick={onHide}>Cancel</button>
        <button type="button" className="bk-btn" disabled={busy} onClick={save}>{busy ? <Spinner size="sm" /> : <Icon icon="mdi:check" width="18" height="18" />} {method === "CHEQUE" ? "Save cheque payment" : "Pay now"}</button>
      </Modal.Footer>
    </Modal>
  );
}

/* ---------- credit note from the supplier ---------- */
function CreditModal({ bill, onHide }) {
  const { data: returns = [] } = useGetSupplierReturnsQuery({ supplier: bill.supplierId });
  const [add] = useAddSupplierCreditMutation();
  const [f, setF] = useState({ creditNo: "", date: today(), amount: "", reason: "", returnId: "" });
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);
  const amt = Number(String(f.amount).replace(/,/g, "")) || 0;
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErr((x) => ({ ...x, [k]: undefined })); };
  const pickReturn = (id) => {
    const r = returns.find((x) => String(x.id) === id);
    setF((x) => ({ ...x, returnId: id, creditNo: r?.creditNo || x.creditNo, amount: r?.amount ? String(Math.min(r.amount, bill.balance)) : x.amount, reason: r?.reason || x.reason }));
  };
  const save = async () => {
    const e = {};
    if (!(amt > 0)) e.amount = "Enter the amount of the credit note";
    else if (amt > bill.balance + 0.001) e.amount = `Only ${fmt(bill.balance)} is still due on this bill`;
    if (!f.date) e.date = "Choose the date"; else if (f.date > today()) e.date = "The date is in the future";
    setErr(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try { await add({ id: bill.id, creditNo: f.creditNo, date: f.date, amount: amt, reason: f.reason, returnId: f.returnId ? Number(f.returnId) : null }).unwrap(); onHide(); }
    catch (ex) { fail("Could not save the credit note", ex); } finally { setBusy(false); }
  };
  return (
    <Modal className="bk-modal ex-modal" show onHide={onHide} centered size="lg" backdrop="static">
      <Modal.Header closeButton><Modal.Title style={{ fontSize: "1.15rem", fontWeight: 800 }}><Icon icon="mdi:file-undo-outline" width="24" height="24" className="me-2" />Credit note from supplier</Modal.Title></Modal.Header>
      <div className="bk-mbody ex-mb">
        <div className="pb-bill">
          <div><div className="bk-lbl">Supplier</div><b>{bill.supplierName}</b></div>
          <div><div className="bk-lbl">Bill</div><b>{bill.invoiceNo || `#${bill.id}`}</b></div>
          <div><div className="bk-lbl">Balance due</div><b>{fmt(bill.balance)} LKR</b></div>
        </div>
        {returns.length > 0 && (
          <div className="mb-3">
            <Field label="From a returned goods record" hint="Optional. Returns marked as credited in Inventory. Fills the credit note number and the amount.">
              <Form.Select value={f.returnId} onChange={(e) => pickReturn(e.target.value)}>
                <option value="">Not linked to a return</option>
                {returns.map((r) => <option key={r.id} value={r.id}>{r.returnNo}{r.creditNo ? ` · ${r.creditNo}` : ""} · {fmt(r.amount)}{r.reason ? ` · ${r.reason}` : ""}</option>)}
              </Form.Select>
            </Field>
          </div>
        )}
        <div className="ex-cols">
          <div className="ex-left">
            <div className={`ex-amount ${err.amount ? "bad" : ""}`}>
              <span className="lb">Credit note amount</span>
              <div className="in"><span className="cu">LKR</span><input inputMode="decimal" autoFocus placeholder="0.00" value={f.amount} aria-label="Credit note amount" onChange={(e) => set("amount", e.target.value.replace(/[^0-9.,]/g, ""))} /></div>
              {err.amount && <div className="bk-err"><Icon icon="mdi:alert-circle-outline" width="14" height="14" /> {err.amount}</div>}
            </div>
            <div className="ex-after"><Icon icon="mdi:information-outline" width="16" height="16" /><span>{amt > 0 && amt <= bill.balance + 0.001 ? <>The bill will be <b>{fmt(bill.balance - amt)} LKR</b> after this credit note.</> : "The bill balance goes down by this amount. No money moves in any account."}</span></div>
          </div>
          <div className="ex-right">
            <div className="ex-two">
              <Field label="Credit note no"><Form.Control placeholder="Optional" maxLength={60} value={f.creditNo} onChange={(e) => set("creditNo", e.target.value)} /></Field>
              <Field label="Date" req err={err.date}><Form.Control type="date" max={today()} value={f.date} onChange={(e) => set("date", e.target.value)} isInvalid={!!err.date} /></Field>
            </div>
            <div className="ex-sec"><Field label="Reason"><Form.Control as="textarea" rows={2} maxLength={300} placeholder="Damaged goods, wrong part, price difference..." value={f.reason} onChange={(e) => set("reason", e.target.value)} /></Field></div>
          </div>
        </div>
      </div>
      <Modal.Footer>
        <button type="button" className="bk-btn ghost" onClick={onHide}>Cancel</button>
        <button type="button" className="bk-btn" disabled={busy} onClick={save}>{busy ? <Spinner size="sm" /> : <Icon icon="mdi:check" width="18" height="18" />} Save credit note</button>
      </Modal.Footer>
    </Modal>
  );
}

/* ---------- bill detail ---------- */
function DetailModal({ id, manage, onHide, onPay, onCredit }) {
  const { data, isFetching } = useGetSupplierBillQuery(id);
  const [voidPay] = useVoidSupplierPaymentMutation();
  const [voidCredit] = useVoidSupplierCreditMutation();
  const b = data?.bill;
  const doVoidCredit = async (k) => {
    const r = await Swal.fire({ icon: "warning", title: "Remove this credit note?", text: `The bill owes ${fmt(k.amount)} more again.`, showCancelButton: true, confirmButtonText: "Yes, remove it", confirmButtonColor: "#111" });
    if (!r.isConfirmed) return;
    try { await voidCredit(k.id).unwrap(); } catch (e) { fail("Could not remove", e); }
  };
  const doVoid = async (p) => {
    const r = await Swal.fire({
      icon: "warning", title: "Void this payment?", showCancelButton: true, confirmButtonText: "Yes, void it", confirmButtonColor: "#111",
      text: p.method === "CHEQUE" ? `Cheque ${p.chequeNo} is cancelled and the bill owes ${fmt(p.amount)} again.` : `${fmt(p.amount)} goes back to ${p.accountName || "the account"} and the bill owes it again.`,
    });
    if (!r.isConfirmed) return;
    try { await voidPay(p.id).unwrap(); } catch (e) { fail("Could not void", e); }
  };
  return (
    <Modal className="bk-modal" show onHide={onHide} centered size="lg">
      <Modal.Header closeButton><Modal.Title style={{ fontSize: "1.15rem", fontWeight: 800 }}><Icon icon="mdi:file-document-outline" width="24" height="24" className="me-2" />Bill {b?.invoiceNo || `#${id}`}</Modal.Title></Modal.Header>
      <div className="bk-mbody">
        {!b ? <div className="text-center py-4"><Spinner size="sm" /></div> : (
          <>
            <div className="pb-bill" style={{ marginTop: 0 }}>
              <div><div className="bk-lbl">Supplier</div><b>{b.supplierName}</b></div>
              <div><div className="bk-lbl">Bill date</div><b>{fmtDay(b.billDate)}</b></div>
              <div><div className="bk-lbl">Due</div><b>{b.dueDate ? fmtDay(b.dueDate) : "—"}</b></div>
              <div><div className="bk-lbl">Status</div><Pill map={BILL_ST} s={b.status} /></div>
            </div>
            <div className="pb-nums">
              <div><span>Bill</span><b>{fmt(b.amount)}</b></div><div><span>Credit notes</span><b>{fmt(b.credited || 0)}</b></div><div><span>Paid</span><b>{fmt(b.paid)}</b></div><div className="dk"><span>Balance due</span><b>{fmt(b.balance)}</b></div>
            </div>
            {(b.grnNo || b.note || b.billUrl) && (
              <div className="small text-muted mb-3">
                {b.grnNo && <span className="me-3"><Icon icon="mdi:package-variant-closed" className="me-1" />{b.grnNo}</span>}
                {b.billUrl && <a href={b.billUrl} target="_blank" rel="noreferrer" className="me-3"><Icon icon="mdi:paperclip" className="me-1" />Bill photo</a>}
                {b.note}
              </div>
            )}
            {(data.credits || []).length > 0 && (
              <div className="mb-3">
                <div className="bk-lbl">Credit notes</div>
                {data.credits.map((k) => (
                  <div key={k.id} className={`pb-pay ${k.voidedAt ? "void" : ""}`}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <b>−{fmt(k.amount)} LKR</b> <span className="text-muted">· {k.creditNo || "No number"} · {fmtDay(k.date)}</span>
                      {k.reason && <div className="small text-muted">{k.reason}</div>}
                    </div>
                    {k.voidedAt && <span className="pb-pill mute">Removed</span>}
                    {manage && !k.voidedAt && <button type="button" className="bk-btn ghost ex-sm" onClick={() => doVoidCredit(k)}>Remove</button>}
                  </div>
                ))}
              </div>
            )}
            <div className="bk-lbl">Payments {isFetching && <Spinner size="sm" />}</div>
            {!data.payments.length && <div className="text-muted py-3">No payments yet.</div>}
            {data.payments.map((p) => (
              <div key={p.id} className={`pb-pay ${p.voidedAt ? "void" : ""}`}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b>{fmt(p.amount)} LKR</b> <span className="text-muted">· {p.method === "BANK_TRANSFER" ? "Bank transfer" : p.method === "CHEQUE" ? "Cheque" : "Cash"} · {fmtDay(p.date)}</span>
                  <div className="small text-muted">
                    {p.accountName}{p.chequeNo ? ` · Cheque ${p.chequeNo} dated ${fmtDay(p.chequeDate)}` : ""}{p.reference ? ` · ${p.reference}` : ""}
                  </div>
                </div>
                {p.voidedAt ? <span className="pb-pill mute">Voided</span> : p.chequeStatus ? <Pill map={CH_ST} s={p.chequeStatus} /> : null}
                {manage && !p.voidedAt && p.chequeStatus !== "CLEARED" && <button type="button" className="bk-btn ghost ex-sm" onClick={() => doVoid(p)}>Void</button>}
              </div>
            ))}
          </>
        )}
      </div>
      <Modal.Footer>
        <button type="button" className="bk-btn ghost" onClick={onHide}>Close</button>
        {manage && b && b.balance > 0.004 && <button type="button" className="bk-btn ghost" onClick={() => onCredit(b)}><Icon icon="mdi:file-undo-outline" width="18" height="18" /> Credit note</button>}
        {manage && b && b.balance > 0.004 && <button type="button" className="bk-btn" onClick={() => onPay(b)}><Icon icon="mdi:cash-fast" width="18" height="18" /> Pay</button>}
      </Modal.Footer>
    </Modal>
  );
}

/* ---------- clear a cheque ---------- */
function ClearModal({ cheque, onHide }) {
  const [clear] = useClearSupplierChequeMutation();
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { await clear({ id: cheque.id, date }).unwrap(); onHide(); } catch (e) { fail("Could not clear", e); } finally { setBusy(false); }
  };
  return (
    <Modal className="bk-modal" show onHide={onHide} centered>
      <Modal.Header closeButton><Modal.Title style={{ fontSize: "1.15rem", fontWeight: 800 }}>Cheque cleared by the bank</Modal.Title></Modal.Header>
      <div className="bk-mbody">
        <div className="pb-bill" style={{ marginTop: 0 }}>
          <div><div className="bk-lbl">Cheque</div><b>{cheque.chequeNo}</b></div><div><div className="bk-lbl">To</div><b>{cheque.supplierName}</b></div>
          <div><div className="bk-lbl">Amount</div><b>{fmt(cheque.amount)} LKR</b></div>
        </div>
        <Field label="Date it cleared" hint={`${fmt(cheque.amount)} LKR goes out of ${cheque.accountName}.`}><Form.Control type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      </div>
      <Modal.Footer>
        <button type="button" className="bk-btn ghost" onClick={onHide}>Cancel</button>
        <button type="button" className="bk-btn" disabled={busy || !date} onClick={go}>{busy ? <Spinner size="sm" /> : <Icon icon="mdi:check" width="18" height="18" />} Mark as cleared</button>
      </Modal.Footer>
    </Modal>
  );
}

/* ---------- page ---------- */
export default function PayablesPage() {
  const { can } = usePermissions();
  const manage = can("payable.manage");
  const [tab, setTab] = useState("bills");
  const [view, setView] = useState("open");
  const [supplier, setSupplier] = useState("");
  const [q, setQ] = useState("");
  const [chStatus, setChStatus] = useState("ISSUED");
  const [page, setPage] = useState(1);
  const [dlg, setDlg] = useState(null);
  const { data: sum } = useGetPayableSummaryQuery();
  const { data: suppliers = [], isFetching: supFetching } = useGetPayableSuppliersQuery({});
  const bills = useGetSupplierBillsQuery({ view, supplier, q: q.trim(), page, pageSize: PAGE }, { skip: tab !== "bills" });
  const cheques = useGetSupplierChequesQuery({ status: chStatus === "all" ? "" : chStatus, q: q.trim(), page, pageSize: PAGE }, { skip: tab !== "cheques" });
  const [delBill] = useDeleteSupplierBillMutation();
  const [cancelCh] = useCancelSupplierChequeMutation();
  const cur = tab === "bills" ? bills : cheques;
  const rows = cur.data?.rows || [];
  const pages = Math.max(1, Math.ceil((cur.data?.total || 0) / PAGE));
  const go = (t) => { setTab(t); setPage(1); setQ(""); };
  const reset = (fn) => (e) => { fn(e.target.value); setPage(1); };
  const supName = suppliers.find((s) => String(s.id) === supplier)?.name;

  const removeBill = async (b) => {
    const r = await Swal.fire({ icon: "warning", title: "Delete this bill?", text: `${b.supplierName} - ${b.invoiceNo || `#${b.id}`} - ${fmt(b.amount)} LKR`, showCancelButton: true, confirmButtonText: "Yes, delete", confirmButtonColor: "#111" });
    if (!r.isConfirmed) return;
    try { await delBill(b.id).unwrap(); } catch (e) { fail("Could not delete", e); }
  };
  const cancelCheque = async (c) => {
    const r = await Swal.fire({ icon: "warning", title: `Cancel cheque ${c.chequeNo}?`, text: "Use this when the cheque was torn up, replaced or never given. The bill owes the money again.", input: "text", inputPlaceholder: "Reason (optional)", showCancelButton: true, confirmButtonText: "Yes, cancel it", confirmButtonColor: "#111" });
    if (!r.isConfirmed) return;
    try { await cancelCh({ id: c.id, reason: r.value || "" }).unwrap(); } catch (e) { fail("Could not cancel", e); }
  };
  const tiles = [
    { n: "We owe suppliers", v: sum?.outstanding, h: sum ? `${sum.openBills} open bill${sum.openBills === 1 ? "" : "s"}` : "", icon: "mdi:truck-cargo-container", dark: true, on: () => { go("bills"); setView("open"); setSupplier(""); } },
    { n: "Overdue", v: sum?.overdue.v, h: sum ? `${sum.overdue.n} bill${sum.overdue.n === 1 ? "" : "s"} past the due date` : "", icon: "mdi:calendar-alert-outline", on: () => { go("bills"); setView("overdue"); setSupplier(""); } },
    { n: "Due in 7 days", v: sum?.week.v, h: sum ? `${sum.week.n} bill${sum.week.n === 1 ? "" : "s"}` : "", icon: "mdi:calendar-clock-outline" },
    { n: "Cheques with suppliers", v: sum?.cheques.ISSUED.v, h: sum ? (sum.cheques.soon.n ? `${sum.cheques.soon.n} dated within 3 days` : `${sum.cheques.ISSUED.n} not cleared yet`) : "", icon: "mdi:checkbook", on: () => { go("cheques"); setChStatus("ISSUED"); } },
  ];

  return (
    <div className="pb-page">
      <style>{BANK_CSS}{`
        .pb-head { display: flex; align-items: center; gap: 14px; margin-bottom: 16px; flex-wrap: wrap; }
        .pb-head h1 { font-size: 1.35rem; font-weight: 800; margin: 0; color: #111; line-height: 1.15; } .pb-head small { color: #6b7280; }
        .pb-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; margin-bottom: 14px; }
        .pb-tile { text-align: left; padding: 13px 15px; border: 1.5px solid #e3e3e6; background: #fff; border-radius: 16px; display: flex; gap: 12px; align-items: center; }
        .pb-tile[role=button] { cursor: pointer; } .pb-tile[role=button]:hover { border-color: #111; }
        .pb-tile.dark { background: #111; color: #fff; border-color: #111; }
        .pb-tile .ic { width: 40px; height: 40px; border-radius: 12px; background: #f1f5f9; display: inline-flex; align-items: center; justify-content: center; color: #111; flex-shrink: 0; } .pb-tile.dark .ic { background: rgba(255,255,255,.14); color: #fff; }
        .pb-tile .n { font-size: .72rem; font-weight: 800; text-transform: uppercase; letter-spacing: .05em; color: #6b7280; } .pb-tile.dark .n, .pb-tile.dark .h { color: rgba(255,255,255,.72); }
        .pb-tile .v { font-weight: 800; font-size: 1.15rem; line-height: 1.25; font-variant-numeric: tabular-nums; } .pb-tile .h { font-size: .76rem; color: #6b7280; }
        .pb-tabs { display: flex; gap: 6px; overflow-x: auto; padding: 10px 14px 0; border-bottom: 1px solid #e3e3e6; }
        .pb-tabs button { border: 0; background: transparent; padding: 10px 14px; font-weight: 700; color: #64748b; border-bottom: 3px solid transparent; white-space: nowrap; display: inline-flex; gap: 7px; align-items: center; } .pb-tabs button.on { color: #111; border-bottom-color: #111; }
        .pb-tools { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; padding: 12px 14px; }
        .pb-chips { display: inline-flex; gap: 6px; flex-wrap: wrap; } .pb-chips button { min-height: 36px; padding: 0 13px; border: 1.5px solid #cfd3d9; background: #fff; border-radius: 999px; font-weight: 700; font-size: .84rem; } .pb-chips button.on { background: #111; color: #fff; border-color: #111; }
        .pb-pill { display: inline-flex; border-radius: 999px; padding: 2px 10px; font-size: .74rem; font-weight: 800; white-space: nowrap; }
        .pb-pill.slate { background: #eef0f2; color: #334155; } .pb-pill.blue { background: #e0e7ff; color: #1e3a8a; } .pb-pill.dark { background: #111; color: #fff; } .pb-pill.amber { background: #fde68a; color: #111; } .pb-pill.mute { background: #f1f5f9; color: #64748b; }
        .pb-due { display: inline-block; margin-left: 6px; font-size: .72rem; font-weight: 800; color: #64748b; } .pb-due.now { color: #111; } .pb-due.late { color: #111; background: #fde68a; border-radius: 999px; padding: 0 8px; }
        .pb-row { cursor: default; } .pb-row:hover td { background: #f7f8fa; } .pb-scroll { overflow-x: auto; }
        .pb-more { width: 34px; height: 34px; border-radius: 9px; border: 1px solid #cfd3d9; background: #fff; display: inline-flex; align-items: center; justify-content: center; } .pb-more::after { display: none !important; }
        .pb-pager { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 14px; border-top: 1px solid #e3e3e6; font-size: .88rem; color: #475569; }
        .pb-pg { min-width: 36px; height: 36px; border-radius: 9px; border: 1px solid #cfd3d9; background: #fff; font-weight: 700; padding: 0 10px; } .pb-pg:disabled { opacity: .45; } .pb-pg.on { background: #111; color: #fff; border-color: #111; }
        .pb-bill { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px 18px; padding: 12px 14px; background: #f4f5f7; border-radius: 14px; margin-bottom: 18px; } .pb-bill b { font-size: .95rem; }
        .pb-nums { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 14px; } .pb-nums div { border: 1.5px solid #e3e3e6; border-radius: 14px; padding: 10px 14px; } .pb-nums span { display: block; font-size: .7rem; font-weight: 800; text-transform: uppercase; letter-spacing: .05em; color: #6b7280; } .pb-nums b { font-size: 1.1rem; font-variant-numeric: tabular-nums; }
        .pb-nums .dk { background: #111; color: #fff; border-color: #111; } .pb-nums .dk span { color: rgba(255,255,255,.7); }
        .pb-pay { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border: 1px solid #e3e3e6; border-radius: 12px; margin-top: 8px; } .pb-pay.void { opacity: .55; text-decoration: line-through; }
        .pb-seg { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; } .pb-seg button { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 10px 6px; border: 1.5px solid #e3e3e6; background: #fff; border-radius: 14px; font-weight: 700; font-size: .82rem; } .pb-seg button.on { background: #111; color: #fff; border-color: #111; }
        .ex-mb { padding: 22px 28px; } .ex-cols { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 28px; } .ex-left, .ex-right { min-width: 0; }
        .ex-sec { margin-top: 20px; }
        .ex-amount { border: 2px solid #e3e3e6; border-radius: 18px; padding: 14px 18px 12px; background: #fafafb; } .ex-amount:focus-within { border-color: #111; background: #fff; } .ex-amount.bad { border-color: #b91c1c; }
        .ex-amount .lb { font-size: .72rem; font-weight: 800; text-transform: uppercase; letter-spacing: .05em; color: #6b7280; }
        .ex-amount .in { display: flex; align-items: baseline; gap: 10px; } .ex-amount .cu { font-weight: 800; color: #6b7280; font-size: 1.1rem; }
        .ex-amount input { border: 0; outline: 0; background: transparent; width: 100%; font-size: 2.2rem; font-weight: 800; color: #111; font-variant-numeric: tabular-nums; padding: 0; min-width: 0; }
        .ex-date { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
        .ex-date button { min-height: 36px; padding: 0 14px; border: 1.5px solid #cfd3d9; background: #fff; border-radius: 999px; font-weight: 700; font-size: .84rem; } .ex-date button.on { background: #111; color: #fff; border-color: #111; }
        .ex-accs { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; max-height: 300px; overflow-y: auto; padding: 2px; }
        .ex-acc { display: flex; align-items: center; gap: 12px; text-align: left; width: 100%; padding: 10px 12px; border: 1.5px solid #e3e3e6; background: #fff; border-radius: 14px; }
        .ex-acc:hover { border-color: #94a3b8; } .ex-acc.on { border-color: #111; box-shadow: inset 0 0 0 1px #111; }
        .ex-acc .ic { width: 38px; height: 38px; border-radius: 11px; background: #f1f5f9; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; color: #111; } .ex-acc.on .ic { background: #111; color: #fff; }
        .ex-acc .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; } .ex-acc .tx b { font-size: .9rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .ex-acc .tx small { color: #6b7280; font-size: .74rem; }
        .ex-acc .bl { font-weight: 800; font-size: .86rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .ex-acc .rd { width: 18px; height: 18px; border-radius: 50%; border: 2px solid #cbd5e1; flex-shrink: 0; } .ex-acc.on .rd { border: 5px solid #111; }
        .ex-after { margin-top: 8px; display: flex; gap: 6px; align-items: center; font-size: .84rem; color: #334155; background: #f4f5f7; border-radius: 10px; padding: 8px 10px; } .ex-after.bad { background: #fee2e2; color: #991b1b; }
        .ex-two { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
        .ex-drop { display: flex; align-items: center; justify-content: center; gap: 10px; padding: 16px; border: 2px dashed #cbd5e1; border-radius: 14px; cursor: pointer; font-weight: 700; color: #334155; margin: 0; } .ex-drop:hover { border-color: #111; }
        .ex-bill { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; } .ex-bill img { height: 56px; width: 56px; object-fit: cover; border-radius: 10px; border: 1px solid #e3e3e6; }
        .ex-bill .ic { width: 56px; height: 56px; border-radius: 10px; background: #f1f5f9; display: inline-flex; align-items: center; justify-content: center; } .ex-sm { min-height: 34px; padding: 0 11px; font-size: .8rem; }
        .ex-foot { gap: 10px; } .ex-sum { flex: 1; font-size: .9rem; color: #475569; min-width: 0; } .ex-sum b { color: #111; font-size: 1.05rem; }
        @media (max-width: 991px) {
          .pb-tools > * { flex: 1 1 100% !important; max-width: none !important; width: 100% !important; }
          .ex-cols { grid-template-columns: minmax(0, 1fr); gap: 20px; } .ex-mb { padding: 16px; } .ex-amount input { font-size: 1.8rem; } .ex-two { grid-template-columns: 1fr; } .ex-sum { flex: 1 1 100%; }
        }
        @media (max-width: 767px) {
          .pb-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; } .pb-tile { padding: 10px; gap: 8px; } .pb-tile .ic { display: none; } .pb-tile .v { font-size: 1rem; } .pb-tile .h { display: none; }
          .pb-head h1 { font-size: 1.15rem; }
          .pb-scroll { overflow: visible; }
          .pb-table thead { display: none; } .pb-table, .pb-table tbody { display: block; }
          .pb-table tr.pb-row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px; padding: 12px 14px; border-bottom: 1px solid #e3e3e6; }
          .pb-table tr.pb-row td { display: block; padding: 0; border: 0; background: transparent !important; text-align: left !important; min-width: 0; }
          .pb-table td[data-l]::before { content: attr(data-l); display: block; font-size: .66rem; font-weight: 800; text-transform: uppercase; letter-spacing: .05em; color: #6b7280; margin-bottom: 1px; }
          .pb-table td.pb-actcell { grid-column: 1 / -1; padding-top: 8px !important; border-top: 1px dashed #e3e3e6 !important; }
          .pb-table tr:not(.pb-row) td { display: block; }
          .pb-pager { justify-content: center; } .pb-nums { grid-template-columns: 1fr 1fr; }
          .bk-modal .bk-mbody { padding: 16px; } .bk-modal .modal-header, .bk-modal .modal-footer { padding: 12px 16px; }
          .bk-modal .modal-footer { flex-wrap: wrap; } .bk-modal .modal-footer > * { flex: 1 1 140px; justify-content: center; }
        }
      `}</style>

      <div className="pb-head">
        <span className="bk-ic"><Icon icon="mdi:truck-cargo-container" width="26" height="26" /></span>
        <div style={{ flex: 1 }}>
          <h1>Supplier payables</h1>
          <small>What the garage owes its suppliers: bills on credit, payments and the cheques given to suppliers.</small>
        </div>
        {manage && <button type="button" className="bk-btn" onClick={() => setDlg({ type: "bill", bill: null, supplierId: supplier })}><Icon icon="mdi:plus" width="18" height="18" /> Add supplier bill</button>}
      </div>

      <div className="pb-tiles">
        {tiles.map((t) => (
          <div key={t.n} className={`pb-tile ${t.dark ? "dark" : ""}`} role={t.on ? "button" : undefined} onClick={t.on}>
            <span className="ic"><Icon icon={t.icon} width="22" height="22" /></span>
            <div style={{ minWidth: 0 }}>
              <div className="n">{t.n}</div>
              <div className="v">{sum ? fmt(t.v || 0) : "..."} <small style={{ fontSize: ".7rem", fontWeight: 700, opacity: .7 }}>LKR</small></div>
              <div className="h">{t.h}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="bk-card">
        <div className="pb-tabs">
          <button type="button" className={tab === "bills" ? "on" : ""} onClick={() => go("bills")}><Icon icon="mdi:file-document-multiple-outline" width="18" height="18" />Bills</button>
          <button type="button" className={tab === "suppliers" ? "on" : ""} onClick={() => go("suppliers")}><Icon icon="mdi:account-group-outline" width="18" height="18" />Suppliers</button>
          <button type="button" className={tab === "cheques" ? "on" : ""} onClick={() => go("cheques")}><Icon icon="mdi:checkbook" width="18" height="18" />Cheques issued</button>
        </div>

        {tab === "bills" && (
          <div className="pb-tools">
            <span className="pb-chips">
              {[["open", "Open"], ["overdue", "Overdue"], ["paid", "Paid"], ["all", "All"]].map(([k, n]) => <button type="button" key={k} className={view === k ? "on" : ""} onClick={() => { setView(k); setPage(1); }}>{n}</button>)}
            </span>
            <Form.Select style={{ width: 220 }} value={supplier} onChange={reset(setSupplier)}>
              <option value="">All suppliers</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Form.Select>
            <div style={{ position: "relative", flex: "1 1 220px", maxWidth: 320 }}>
              <Icon icon="mdi:magnify" width="18" height="18" style={{ position: "absolute", left: 11, top: 12, color: "#6b7280" }} />
              <Form.Control style={{ paddingLeft: 34 }} placeholder="Search bill no, supplier, GRN" value={q} onChange={reset(setQ)} />
            </div>
            {bills.isFetching && <Spinner size="sm" />}
          </div>
        )}
        {tab === "cheques" && (
          <div className="pb-tools">
            <span className="pb-chips">
              {[["ISSUED", "With supplier"], ["CLEARED", "Cleared"], ["CANCELLED", "Cancelled"], ["all", "All"]].map(([k, n]) => <button type="button" key={k} className={chStatus === k ? "on" : ""} onClick={() => { setChStatus(k); setPage(1); }}>{n}</button>)}
            </span>
            <div style={{ position: "relative", flex: "1 1 220px", maxWidth: 320 }}>
              <Icon icon="mdi:magnify" width="18" height="18" style={{ position: "absolute", left: 11, top: 12, color: "#6b7280" }} />
              <Form.Control style={{ paddingLeft: 34 }} placeholder="Search cheque no, supplier, bill no" value={q} onChange={reset(setQ)} />
            </div>
            {cheques.isFetching && <Spinner size="sm" />}
          </div>
        )}

        {tab === "bills" && (
          <div className="pb-scroll">
            <table className="bk-table pb-table">
              <thead><tr><th>Supplier / bill</th><th>Bill date</th><th>Due</th><th className="bk-num">Amount</th><th className="bk-num">Paid</th><th className="bk-num">Balance due</th><th>Status</th><th style={{ width: 150 }}>Action</th></tr></thead>
              <tbody>
                {bills.isLoading && <tr><td colSpan={8} className="text-center text-muted py-4"><Spinner size="sm" className="me-2" />Loading...</td></tr>}
                {!bills.isLoading && !rows.length && <tr><td colSpan={8} className="text-center text-muted py-5">{view === "open" && !q && !supplier ? "Nothing is due to suppliers." : "No bills match."}{manage ? " Click “Add supplier bill” to record one." : ""}</td></tr>}
                {rows.map((b) => (
                  <tr key={b.id} className="pb-row">
                    <td data-l="Supplier / bill">
                      <div style={{ fontWeight: 700 }}>{b.supplierName}</div>
                      <div className="text-muted small">{b.invoiceNo || `Bill #${b.id}`}{b.grnNo ? ` · ${b.grnNo}` : ""}</div>
                    </td>
                    <td data-l="Bill date" style={{ whiteSpace: "nowrap" }}>{fmtDay(b.billDate)}</td>
                    <td data-l="Due" style={{ whiteSpace: "nowrap" }}>{b.dueDate ? fmtDay(b.dueDate) : "—"}<DueBadge days={b.daysToDue} paid={b.status === "PAID"} /></td>
                    <td data-l="Amount" className="bk-num">{fmt(b.amount)}{b.credited > 0 && <div className="text-muted small">credit −{fmt(b.credited)}</div>}</td>
                    <td data-l="Paid" className="bk-num">{fmt(b.paid)}</td>
                    <td data-l="Balance due" className="bk-num" style={{ fontWeight: 800 }}>{fmt(b.balance)}</td>
                    <td data-l="Status"><Pill map={BILL_ST} s={b.status} /></td>
                    <td className="pb-actcell">
                      <div className="d-flex gap-1 align-items-center">
                        {manage && b.balance > 0.004 && <button type="button" className="bk-btn ex-sm" onClick={() => setDlg({ type: "pay", bill: b })}>Pay</button>}
                        <button type="button" className="bk-btn ghost ex-sm" onClick={() => setDlg({ type: "detail", id: b.id })}>Details</button>
                        {manage && (
                          <Dropdown align="end">
                            <Dropdown.Toggle as="button" className="pb-more" aria-label="Actions"><Icon icon="mdi:dots-vertical" width="18" height="18" /></Dropdown.Toggle>
                            <Dropdown.Menu popperConfig={{ strategy: "fixed" }}>
                              {b.balance > 0.004 && <Dropdown.Item onClick={() => setDlg({ type: "credit", bill: b })}><Icon icon="mdi:file-undo-outline" className="me-2" />Credit note</Dropdown.Item>}
                              <Dropdown.Item onClick={() => setDlg({ type: "bill", bill: b })}><Icon icon="mdi:pencil-outline" className="me-2" />Edit</Dropdown.Item>
                              <Dropdown.Item onClick={() => removeBill(b)}><Icon icon="mdi:trash-can-outline" className="me-2" />Delete</Dropdown.Item>
                            </Dropdown.Menu>
                          </Dropdown>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "suppliers" && (
          <div className="pb-scroll">
            <table className="bk-table pb-table">
              <thead><tr><th>Supplier</th><th>Terms</th><th className="bk-num">Open bills</th><th className="bk-num">Overdue</th><th className="bk-num">We owe</th><th style={{ width: 170 }}>Action</th></tr></thead>
              <tbody>
                {supFetching && !suppliers.length && <tr><td colSpan={6} className="text-center text-muted py-4"><Spinner size="sm" className="me-2" />Loading...</td></tr>}
                {!supFetching && !suppliers.length && <tr><td colSpan={6} className="text-center text-muted py-5">No suppliers yet. Add them in Inventory &gt; Purchasing.</td></tr>}
                {suppliers.map((s) => (
                  <tr key={s.id} className="pb-row">
                    <td data-l="Supplier"><div style={{ fontWeight: 700 }}>{s.name}</div>{s.phone && <div className="text-muted small">{s.phone}</div>}</td>
                    <td data-l="Terms">{s.paymentTerms || "—"}</td>
                    <td data-l="Open bills" className="bk-num">{s.bills}</td>
                    <td data-l="Overdue" className="bk-num">{s.overdue > 0 ? fmt(s.overdue) : "—"}</td>
                    <td data-l="We owe" className="bk-num" style={{ fontWeight: 800 }}>{fmt(s.outstanding)}</td>
                    <td className="pb-actcell">
                      <div className="d-flex gap-1">
                        <button type="button" className="bk-btn ghost ex-sm" onClick={() => { setSupplier(String(s.id)); setView("all"); setTab("bills"); setPage(1); }}>View bills</button>
                        {manage && <button type="button" className="bk-btn ex-sm" onClick={() => setDlg({ type: "bill", bill: null, supplierId: s.id })}>Add bill</button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "cheques" && (
          <div className="pb-scroll">
            <table className="bk-table pb-table">
              <thead><tr><th>Cheque</th><th>Supplier / bill</th><th>Drawn on</th><th>Cheque date</th><th className="bk-num">Amount</th><th>Status</th><th style={{ width: 150 }}>Action</th></tr></thead>
              <tbody>
                {cheques.isLoading && <tr><td colSpan={7} className="text-center text-muted py-4"><Spinner size="sm" className="me-2" />Loading...</td></tr>}
                {!cheques.isLoading && !rows.length && <tr><td colSpan={7} className="text-center text-muted py-5">No cheques here. A cheque is added when a bill is paid by cheque.</td></tr>}
                {rows.map((c) => (
                  <tr key={c.id} className="pb-row">
                    <td data-l="Cheque" style={{ fontWeight: 800 }}>{c.chequeNo}</td>
                    <td data-l="Supplier / bill"><div style={{ fontWeight: 700 }}>{c.supplierName}</div><div className="text-muted small">{c.invoiceNo ? `Bill ${c.invoiceNo}` : `Bill #${c.billId}`}</div></td>
                    <td data-l="Drawn on">{c.accountName}</td>
                    <td data-l="Cheque date" style={{ whiteSpace: "nowrap" }}>{fmtDay(c.chequeDate)}{c.status === "ISSUED" && <DueBadge days={c.daysToDue} />}{c.clearedAt && <div className="text-muted small">Cleared {fmtDay(c.clearedAt)}</div>}</td>
                    <td data-l="Amount" className="bk-num" style={{ fontWeight: 800 }}>{fmt(c.amount)}</td>
                    <td data-l="Status"><Pill map={CH_ST} s={c.status} /></td>
                    <td className="pb-actcell">
                      {manage && c.status === "ISSUED" && (
                        <div className="d-flex gap-1">
                          <button type="button" className="bk-btn ex-sm" onClick={() => setDlg({ type: "clear", cheque: c })}>Cleared</button>
                          <button type="button" className="bk-btn ghost ex-sm" onClick={() => cancelCheque(c)}>Cancel</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab !== "suppliers" && (
          <div className="pb-pager">
            <div>
              {cur.data?.total ? `${(page - 1) * PAGE + 1} to ${Math.min(page * PAGE, cur.data.total)} of ${cur.data.total}` : "No entries"}
              {cur.data?.total ? <> · {tab === "bills" ? "Balance due" : "Total"} <b style={{ color: "#111" }}>{fmt(tab === "bills" ? cur.data.totalBalance : cur.data.totalAmount)} LKR</b></> : null}
              {tab === "bills" && supName ? <> · <button type="button" className="btn btn-link p-0 align-baseline" onClick={() => { setSupplier(""); setPage(1); }}>{supName} ✕</button></> : null}
            </div>
            <div className="d-flex gap-1">
              <button type="button" className="pb-pg" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
              <button type="button" className="pb-pg on">{Math.min(page, pages)}</button>
              <button type="button" className="pb-pg" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          </div>
        )}
      </div>

      {dlg?.type === "bill" && <BillModal bill={dlg.bill} supplierId={dlg.supplierId} suppliers={suppliers} onHide={() => setDlg(null)} />}
      {dlg?.type === "pay" && <PayModal bill={dlg.bill} onHide={() => setDlg(null)} />}
      {dlg?.type === "detail" && <DetailModal id={dlg.id} manage={manage} onHide={() => setDlg(null)} onPay={(b) => setDlg({ type: "pay", bill: b })} onCredit={(b) => setDlg({ type: "credit", bill: b })} />}
      {dlg?.type === "credit" && <CreditModal bill={dlg.bill} onHide={() => setDlg(null)} />}
      {dlg?.type === "clear" && <ClearModal cheque={dlg.cheque} onHide={() => setDlg(null)} />}
    </div>
  );
}