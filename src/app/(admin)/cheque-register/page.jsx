"use client";

// Finance > "Cheque Register"   ->   src\app\(admin)\cheque-register\page.jsx   (route /cheque-register)
// Every cheque a customer paid an invoice with: In hand -> Deposited -> Cleared (the money is in the bank account) or Returned (the invoice is unpaid again).
// The cheque is added automatically when a payment by Cheque is recorded on an invoice (InvoiceModal). The bank account is credited only when the cheque is cleared.
import { useState } from "react";
import { Dropdown, Form, Modal, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import {
  useGetChequesQuery, useGetChequeSummaryQuery, useGetChequeQuery, useUpdateChequeMutation, useChequeActionMutation,
} from "../crm/components/chequeApi";                                   // src/app/(admin)/crm/components/chequeApi.js
import { useGetBankAccountOptionsQuery } from "../crm/components/bankAccountApi";   // src/app/(admin)/crm/components/bankAccountApi.js
import { usePermissions } from "../crm/components/permissionsApi";      // src/app/(admin)/crm/components/permissionsApi.js
import { BANK_CSS, fmt, fmtDay, today, errText } from "../bank-accounts/BankModals";

const ST = {
  PENDING: { name: "In hand", icon: "mdi:wallet-outline", tone: "slate" },
  DEPOSITED: { name: "Deposited", icon: "mdi:bank-transfer-in", tone: "blue" },
  CLEARED: { name: "Cleared", icon: "mdi:check-circle-outline", tone: "dark" },
  RETURNED: { name: "Returned", icon: "mdi:keyboard-return", tone: "alert" },
  CANCELLED: { name: "Cancelled", icon: "mdi:close-circle-outline", tone: "mute" },
};
const TABS = [
  { key: "due", name: "Due now", params: { view: "due" } },
  { key: "PENDING", name: "In hand", params: { status: "PENDING" } },
  { key: "DEPOSITED", name: "Deposited", params: { status: "DEPOSITED" } },
  { key: "CLEARED", name: "Cleared", params: { status: "CLEARED" } },
  { key: "RETURNED", name: "Returned", params: { status: "RETURNED" } },
  { key: "CANCELLED", name: "Cancelled", params: { status: "CANCELLED" } },
  { key: "all", name: "All", params: {} },
];

function Pill({ s }) {
  const t = ST[s] || { name: s, tone: "mute" };
  return <span className={`ch-pill ${t.tone}`}>{t.name}</span>;
}
function DueBadge({ c }) {
  if (c.status !== "PENDING") return null;
  const d = c.daysToDue;
  if (d < 0) return <span className="ch-due late">Overdue {-d}d</span>;
  if (d === 0) return <span className="ch-due now">Due today</span>;
  return <span className="ch-due">In {d} day{d > 1 ? "s" : ""}</span>;
}

export default function ChequeRegisterPage() {
  const { can } = usePermissions();
  const manage = can("cheque.manage");
  const [tab, setTab] = useState("PENDING");
  const [q, setQ] = useState("");
  const [bank, setBank] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [dlg, setDlg] = useState(null);                    // { type: deposit | clear | return | edit | detail, cheque }
  const { data: sum } = useGetChequeSummaryQuery();
  const params = TABS.find((t) => t.key === tab)?.params || {};
  const { data, isLoading, isFetching } = useGetChequesQuery({ ...params, q: q.trim(), bank, from, to, page, pageSize: 20 });
  const [act] = useChequeActionMutation();
  const rows = data?.rows || [];
  const pages = Math.max(1, Math.ceil((data?.total || 0) / 20));
  const count = (k) => (k === "due" ? sum?.due?.n : k === "all" ? null : sum?.[k]?.n);

  const choose = (k) => { setTab(k); setPage(1); };
  const open = (type, cheque) => setDlg({ type, cheque });
  const close = () => setDlg(null);

  const cancel = async (c) => {
    const r = await Swal.fire({ icon: "warning", title: `Cancel cheque ${c.chequeNo}?`, text: "The payment on the invoice is voided: the invoice becomes unpaid again.", input: "text", inputPlaceholder: "Reason (optional)", showCancelButton: true, confirmButtonText: "Yes, cancel the cheque", confirmButtonColor: "#111" });
    if (!r.isConfirmed) return;
    try { await act({ id: c.id, action: "cancel", reason: r.value || "" }).unwrap(); Swal.fire({ icon: "success", title: "Cheque cancelled", timer: 1300, showConfirmButton: false }); } catch (e) { Swal.fire({ icon: "error", title: "Could not cancel", text: errText(e), confirmButtonColor: "#111" }); }
  };
  const undeposit = async (c) => {
    const r = await Swal.fire({ icon: "question", title: "Move back to In hand?", text: "Use this when the cheque was not given to the bank after all, or the wrong account was chosen.", showCancelButton: true, confirmButtonText: "Yes, move back", confirmButtonColor: "#111" });
    if (!r.isConfirmed) return;
    try { await act({ id: c.id, action: "undeposit" }).unwrap(); } catch (e) { Swal.fire({ icon: "error", title: "Could not change", text: errText(e), confirmButtonColor: "#111" }); }
  };

  const tiles = [
    { k: "due", name: "Due to deposit", v: sum?.due, icon: "mdi:calendar-alert-outline", hint: "Date reached, still in hand" },
    { k: "PENDING", name: "In hand", v: sum?.PENDING, icon: "mdi:wallet-outline", hint: sum?.week?.n ? `${sum.week.n} more due in 7 days` : "Not given to the bank yet" },
    { k: "DEPOSITED", name: "Waiting to clear", v: sum?.DEPOSITED, icon: "mdi:bank-transfer-in", hint: "Given to the bank" },
    { k: "CLEARED", name: "Cleared this month", v: sum?.clearedMonth, icon: "mdi:check-circle-outline", hint: "Money in the account" },
    { k: "RETURNED", name: "Returned", v: sum?.RETURNED, icon: "mdi:keyboard-return", hint: "All time" },
  ];

  return (
    <div className="ch-page">
      <style>{BANK_CSS}{`
        .ch-head { display: flex; align-items: center; gap: 14px; margin-bottom: 16px; flex-wrap: wrap; }
        .ch-head h1 { font-size: 1.35rem; font-weight: 800; margin: 0; color: #111; line-height: 1.15; } .ch-head small { color: #6b7280; }
        .ch-total { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 24px; padding: 14px 18px; margin-bottom: 12px; background: #111; color: #fff; border-color: #111; }
        .ch-total .n { display: block; font-size: .72rem; font-weight: 800; text-transform: uppercase; letter-spacing: .06em; opacity: .7; } .ch-total .v { font-size: 1.6rem; font-weight: 800; font-variant-numeric: tabular-nums; line-height: 1.2; }
        .ch-total .parts { display: flex; flex-wrap: wrap; gap: 6px 22px; font-size: .86rem; opacity: .9; } .ch-total .parts b { font-weight: 800; }
        .ch-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; margin-bottom: 14px; }
        .ch-tile { text-align: left; padding: 13px 15px; border: 1.5px solid #e3e3e6; background: #fff; border-radius: 16px; display: flex; gap: 12px; align-items: center; }
        .ch-tile:hover { border-color: #111; } .ch-tile.on { border-color: #111; box-shadow: inset 0 0 0 1px #111; }
        .ch-tile .ic { width: 40px; height: 40px; border-radius: 12px; background: #f1f5f9; display: inline-flex; align-items: center; justify-content: center; color: #111; flex-shrink: 0; }
        .ch-tile .v { font-weight: 800; font-size: 1.08rem; line-height: 1.2; font-variant-numeric: tabular-nums; } .ch-tile .n { font-size: .74rem; font-weight: 800; text-transform: uppercase; letter-spacing: .05em; color: #6b7280; } .ch-tile .h { font-size: .74rem; color: #6b7280; }
        .ch-tabs { display: flex; gap: 6px; overflow-x: auto; padding: 10px 14px 0; border-bottom: 1px solid #e3e3e6; }
        .ch-tabs button { border: 0; background: transparent; padding: 10px 14px; font-weight: 700; color: #64748b; border-bottom: 3px solid transparent; white-space: nowrap; display: inline-flex; gap: 7px; align-items: center; }
        .ch-tabs button.on { color: #111; border-bottom-color: #111; } .ch-tabs b { background: #eef0f2; color: #334155; border-radius: 999px; padding: 0 8px; font-size: .74rem; line-height: 20px; }
        .ch-tabs button.on b { background: #111; color: #fff; }
        .ch-tools { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; padding: 12px 14px; }
        .ch-pill { display: inline-flex; border-radius: 999px; padding: 2px 10px; font-size: .74rem; font-weight: 800; white-space: nowrap; }
        .ch-pill.slate { background: #eef0f2; color: #334155; } .ch-pill.blue { background: #e0e7ff; color: #1e3a8a; } .ch-pill.dark { background: #111; color: #fff; } .ch-pill.alert { background: #fee2e2; color: #991b1b; } .ch-pill.mute { background: #f1f5f9; color: #94a3b8; text-decoration: line-through; }
        .ch-due { display: inline-block; margin-top: 3px; font-size: .72rem; font-weight: 800; color: #64748b; } .ch-due.now { color: #111; } .ch-due.late { color: #111; background: #fde68a; border-radius: 999px; padding: 0 8px; }
        .ch-row { cursor: pointer; } .ch-row:hover td { background: #f7f8fa; }
        .ch-scroll { overflow-x: auto; }
        .ch-act { display: inline-flex; gap: 6px; justify-content: flex-end; align-items: center; }
        .ch-more { width: 34px; height: 34px; border-radius: 9px; border: 1px solid #cfd3d9; background: #fff; display: inline-flex; align-items: center; justify-content: center; } .ch-more::after { display: none !important; }
        .ch-pager { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 14px; border-top: 1px solid #e3e3e6; font-size: .88rem; color: #475569; }
        .ch-pg { min-width: 36px; height: 36px; border-radius: 9px; border: 1px solid #cfd3d9; background: #fff; font-weight: 700; padding: 0 10px; } .ch-pg:disabled { opacity: .45; } .ch-pg.on { background: #111; color: #fff; border-color: #111; }
        .ch-sm { min-height: 34px; padding: 0 11px; font-size: .8rem; }
        .ch-kv { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px 18px; }
        .ch-kv div > span { display: block; } .ch-kv .k { font-size: .7rem; font-weight: 800; text-transform: uppercase; letter-spacing: .05em; color: #6b7280; } .ch-kv .v { font-weight: 700; }
        .ch-tl { list-style: none; margin: 0; padding: 0 0 0 4px; } .ch-tl li { position: relative; padding: 0 0 14px 22px; border-left: 2px solid #e3e3e6; margin-left: 6px; } .ch-tl li:last-child { border-left-color: transparent; padding-bottom: 0; }
        .ch-tl li::before { content: ""; position: absolute; left: -7px; top: 3px; width: 12px; height: 12px; border-radius: 50%; background: #111; border: 2px solid #fff; }
        @media (max-width: 991px) {
          .ch-tools > * { flex: 1 1 100% !important; max-width: none !important; width: 100% !important; }
          .ch-tools .d-flex { flex-wrap: nowrap; } .ch-tools .d-flex input { width: 100% !important; min-width: 0; }
        }
        @media (max-width: 767px) {
          .ch-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
          .ch-tile { padding: 10px; gap: 8px; } .ch-tile .ic { display: none; } .ch-tile .v { font-size: .95rem; } .ch-tile .h { display: none; }
          .ch-head h1 { font-size: 1.15rem; }
          .ch-scroll { overflow: visible; }
          .ch-table thead { display: none; }
          .ch-table, .ch-table tbody { display: block; }
          .ch-table tr.ch-row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px; padding: 12px 14px; border-bottom: 1px solid #e3e3e6; }
          .ch-table tr.ch-row td { display: block; padding: 0; border: 0; background: transparent !important; text-align: left !important; min-width: 0; }
          .ch-table td[data-l]::before { content: attr(data-l); display: block; font-size: .66rem; font-weight: 800; text-transform: uppercase; letter-spacing: .05em; color: #6b7280; margin-bottom: 1px; }
          .ch-table td.ch-actcell { grid-column: 1 / -1; padding-top: 8px !important; border-top: 1px dashed #e3e3e6 !important; }
          .ch-table td.ch-actcell .ch-act { justify-content: flex-start; flex-wrap: wrap; }
          .ch-table tr:not(.ch-row) td { display: block; }
          .ch-pager { justify-content: center; }
          .bk-modal .bk-mbody { padding: 16px; } .bk-modal .modal-header, .bk-modal .modal-footer { padding: 12px 16px; }
          .bk-modal .modal-footer { flex-wrap: wrap; } .bk-modal .modal-footer > * { flex: 1 1 140px; justify-content: center; }
        }
        .ch-note { background: #f4f5f7; border-radius: 12px; padding: 10px 12px; font-size: .86rem; color: #334155; display: flex; gap: 8px; }
      `}</style>

      <div className="ch-head">
        <span className="bk-ic"><Icon icon="mdi:checkbook" width="26" height="26" /></span>
        <div style={{ flex: 1 }}>
          <h1>Cheque register</h1>
          <small>Cheques customers paid with. The bank account is credited when a cheque is cleared.</small>
        </div>
      </div>

      <div className="ch-total bk-card">
        <div><span className="n">Money in cheques, not cleared yet</span><span className="v">Rs. {fmt((sum?.PENDING?.v || 0) + (sum?.DEPOSITED?.v || 0))}</span></div>
        <div className="parts"><span>In hand <b>Rs. {fmt(sum?.PENDING?.v)}</b> ({sum?.PENDING?.n ?? 0})</span><span>Deposited <b>Rs. {fmt(sum?.DEPOSITED?.v)}</b> ({sum?.DEPOSITED?.n ?? 0})</span></div>
      </div>

      <div className="ch-tiles">
        {tiles.map((t) => (
          <button type="button" key={t.k} className={`ch-tile ${tab === t.k ? "on" : ""}`} onClick={() => choose(t.k)}>
            <span className="ic"><Icon icon={t.icon} width="22" height="22" /></span>
            <span><span className="n d-block">{t.name}</span><span className="v d-block">Rs. {fmt(t.v?.v)}</span><span className="h d-block">{t.v?.n ?? 0} cheque{(t.v?.n ?? 0) === 1 ? "" : "s"} · {t.hint}</span></span>
          </button>
        ))}
      </div>

      <div className="bk-card">
        <div className="ch-tabs" role="tablist">
          {TABS.map((t) => (
            <button type="button" key={t.key} role="tab" aria-selected={tab === t.key} className={tab === t.key ? "on" : ""} onClick={() => choose(t.key)}>
              {t.name}{count(t.key) != null && <b>{count(t.key)}</b>}
            </button>
          ))}
        </div>
        <div className="ch-tools">
          <div style={{ position: "relative", flex: "1 1 260px", maxWidth: 420 }}>
            <Icon icon="mdi:magnify" width="18" height="18" style={{ position: "absolute", left: 11, top: 12, color: "#6b7280" }} />
            <Form.Control style={{ paddingLeft: 34 }} placeholder="Cheque no, customer, invoice, job, vehicle" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
          </div>
          <Form.Select style={{ width: 190 }} value={bank} onChange={(e) => { setBank(e.target.value); setPage(1); }} aria-label="Bank of the cheque">
            <option value="">All banks</option>
            {(sum?.banks || []).map((b) => <option key={b}>{b}</option>)}
          </Form.Select>
          <div className="d-flex align-items-center gap-2">
            <Form.Control type="date" style={{ width: 150 }} value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setPage(1); }} aria-label="Cheque date from" />
            <span className="text-muted">to</span>
            <Form.Control type="date" style={{ width: 150 }} value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(1); }} aria-label="Cheque date to" />
          </div>
          {(q || bank || from || to) && <button type="button" className="bk-btn ghost ch-sm" onClick={() => { setQ(""); setBank(""); setFrom(""); setTo(""); setPage(1); }}><Icon icon="mdi:close" width="16" height="16" /> Clear</button>}
          {isFetching && <Spinner size="sm" />}
        </div>

        <div className="ch-scroll">
          <table className="bk-table ch-table">
            <thead><tr><th>Cheque</th><th>Customer / invoice</th><th>Cheque date</th><th className="bk-num">Amount</th><th>Status</th><th style={{ textAlign: "right" }}>Action</th></tr></thead>
            <tbody>
              {isLoading && <tr><td colSpan={6} className="text-center text-muted py-4"><Spinner size="sm" className="me-2" />Loading...</td></tr>}
              {!isLoading && !rows.length && <tr><td colSpan={6} className="text-center text-muted py-5">{tab === "due" ? "Nothing to deposit today." : "No cheques here."}</td></tr>}
              {rows.map((c) => (
                <tr key={c.id} className="ch-row" onClick={() => open("detail", c)}>
                  <td data-l="Cheque"><div style={{ fontWeight: 800 }}>{c.chequeNo}</div><div className="text-muted small">{c.bankName}{c.drawerName ? ` · ${c.drawerName}` : ""}</div></td>
                  <td data-l="Customer"><div style={{ fontWeight: 600 }}>{c.customerName || "Walk-in customer"}</div><div className="text-muted small">{[c.invoiceNo, c.jobNo, c.regNo].filter(Boolean).join(" · ")}</div></td>
                  <td data-l="Cheque date" style={{ whiteSpace: "nowrap" }}><div>{fmtDay(c.chequeDate)}</div><DueBadge c={c} /></td>
                  <td data-l="Amount" className="bk-num" style={{ fontWeight: 800 }}>{fmt(c.amount)}</td>
                  <td data-l="Status">
                    <Pill s={c.status} />
                    {c.status === "DEPOSITED" && <div className="text-muted small mt-1">{c.accountName} · {fmtDay(c.depositedAt)}</div>}
                    {c.status === "CLEARED" && <div className="text-muted small mt-1">{c.accountName} · {fmtDay(c.clearedAt)}</div>}
                    {c.status === "RETURNED" && <div className="text-muted small mt-1">{c.returnReason}</div>}
                  </td>
                  <td className="ch-actcell" onClick={(e) => e.stopPropagation()}>
                    {manage && (
                      <div className="ch-act">
                        {c.status === "PENDING" && <button type="button" className="bk-btn ch-sm" onClick={() => open("deposit", c)}><Icon icon="mdi:bank-transfer-in" width="16" height="16" /> Deposit</button>}
                        {c.status === "DEPOSITED" && <button type="button" className="bk-btn ch-sm" onClick={() => open("clear", c)}><Icon icon="mdi:check" width="16" height="16" /> Cleared</button>}
                        {c.status === "DEPOSITED" && <button type="button" className="bk-btn ghost ch-sm" onClick={() => open("return", c)}><Icon icon="mdi:keyboard-return" width="16" height="16" /> Returned</button>}
                        {["PENDING", "DEPOSITED", "CLEARED"].includes(c.status) && (
                          <Dropdown align="end">
                            <Dropdown.Toggle as="button" className="ch-more" aria-label="More"><Icon icon="mdi:dots-vertical" width="18" height="18" /></Dropdown.Toggle>
                            <Dropdown.Menu popperConfig={{ strategy: "fixed" }}>
                              <Dropdown.Item onClick={() => open("detail", c)}><Icon icon="mdi:eye-outline" className="me-2" />Details</Dropdown.Item>
                              {c.status === "PENDING" && <Dropdown.Item onClick={() => open("edit", c)}><Icon icon="mdi:pencil-outline" className="me-2" />Edit</Dropdown.Item>}
                              {c.status === "PENDING" && <Dropdown.Item onClick={() => cancel(c)}><Icon icon="mdi:close-circle-outline" className="me-2" />Cancel cheque</Dropdown.Item>}
                              {c.status === "DEPOSITED" && <Dropdown.Item onClick={() => undeposit(c)}><Icon icon="mdi:undo" className="me-2" />Move back to In hand</Dropdown.Item>}
                              {c.status === "CLEARED" && <Dropdown.Item onClick={() => open("return", c)}><Icon icon="mdi:keyboard-return" className="me-2" />Mark as Returned</Dropdown.Item>}
                            </Dropdown.Menu>
                          </Dropdown>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="ch-pager">
          <div>{data?.total ? `Showing ${(page - 1) * 20 + 1} to ${Math.min(page * 20, data.total)} of ${data.total} cheques · Total Rs. ${fmt(data.totalAmount)}` : "No cheques"}</div>
          <div className="d-flex gap-1">
            <button type="button" className="ch-pg" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <button type="button" className="ch-pg on">{page}</button>
            <button type="button" className="ch-pg" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </div>
      </div>

      {dlg?.type === "deposit" && <DepositModal c={dlg.cheque} onHide={close} act={act} />}
      {dlg?.type === "clear" && <ClearModal c={dlg.cheque} onHide={close} act={act} />}
      {dlg?.type === "return" && <ReturnModal c={dlg.cheque} reasons={sum?.reasons || []} onHide={close} act={act} />}
      {dlg?.type === "edit" && <EditModal c={dlg.cheque} onHide={close} />}
      {dlg?.type === "detail" && <DetailModal c={dlg.cheque} manage={manage} onHide={close} onAction={(type, c) => open(type, c)} />}
    </div>
  );
}

// ---------- windows ----------
function Shell({ title, icon, onHide, children, footer, size = "lg" }) {
  return (
    <Modal className="bk-modal" show onHide={onHide} centered size={size} backdrop="static">
      <Modal.Header closeButton><Modal.Title style={{ fontSize: "1.15rem", fontWeight: 800 }}><Icon icon={icon} width="24" height="24" className="me-2" />{title}</Modal.Title></Modal.Header>
      <Modal.Body className="bk-mbody">{children}</Modal.Body>
      {footer && <Modal.Footer>{footer}</Modal.Footer>}
    </Modal>
  );
}
function Summary({ c }) {
  return (
    <div className="ch-kv mb-3 p-3" style={{ background: "#f4f5f7", borderRadius: 14 }}>
      <div><span className="k">Cheque</span><span className="v">{c.chequeNo} · {c.bankName}</span></div>
      <div><span className="k">Customer</span><span className="v">{c.customerName || "Walk-in customer"}</span></div>
      <div><span className="k">Invoice</span><span className="v">{c.invoiceNo}</span></div>
      <div><span className="k">Amount</span><span className="v">Rs. {fmt(c.amount)}</span></div>
      <div><span className="k">Date on the cheque</span><span className="v">{fmtDay(c.chequeDate)}</span></div>
    </div>
  );
}
const Err = ({ t }) => (t ? <div className="mt-3 bk-err" style={{ fontSize: ".9rem" }}><Icon icon="mdi:alert-circle-outline" width="18" height="18" /> {t}</div> : null);

function DepositModal({ c, onHide, act }) {
  const { data: opts = [] } = useGetBankAccountOptionsQuery();
  const banks = opts.filter((a) => a.kind === "BANK");
  const [accountId, setAccountId] = useState("");
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const pick = accountId || String((banks.find((a) => a.isDefault) || banks[0])?.id || "");
  const early = date < c.chequeDate;
  const go = async (force) => {
    setErr("");
    if (!pick) return setErr("Select the bank account the cheque is deposited to");
    setBusy(true);
    try { await act({ id: c.id, action: "deposit", accountId: Number(pick), date, force }).unwrap(); onHide(); }
    catch (e) {
      if (e?.data?.code === "EARLY") {
        const r = await Swal.fire({ icon: "warning", title: "Deposit before the cheque date?", text: e.data.message, showCancelButton: true, confirmButtonText: "Deposit anyway", confirmButtonColor: "#111" });
        if (r.isConfirmed) { setBusy(false); return go(true); }
      } else setErr(errText(e));
    }
    setBusy(false);
  };
  return (
    <Shell title="Deposit cheque" icon="mdi:bank-transfer-in" onHide={onHide} footer={<>
      <button type="button" className="bk-btn ghost" onClick={onHide}>Cancel</button>
      <button type="button" className="bk-btn" disabled={busy} onClick={() => go(false)}>{busy ? <Spinner size="sm" /> : <Icon icon="mdi:check" width="18" height="18" />} Mark as deposited</button>
    </>}>
      <Summary c={c} />
      <div className="row g-3">
        <div className="col-md-7">
          <div className="bk-lbl">Deposited to bank account *</div>
          <Form.Select value={pick} onChange={(e) => setAccountId(e.target.value)}>
            {!banks.length && <option value="">No bank account. Add one in Finance &gt; Bank Accounts</option>}
            {banks.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </Form.Select>
        </div>
        <div className="col-md-5"><div className="bk-lbl">Deposit date</div><Form.Control type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></div>
      </div>
      {early && <div className="ch-note mt-3"><Icon icon="mdi:calendar-alert-outline" width="18" height="18" /> The date on this cheque is {fmtDay(c.chequeDate)}. A bank will not clear it before that date.</div>}
      <div className="ch-note mt-3"><Icon icon="mdi:information-outline" width="18" height="18" /> The account balance does not change yet. It is credited when you mark the cheque as Cleared.</div>
      <Err t={err} />
    </Shell>
  );
}

function ClearModal({ c, onHide, act }) {
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = async () => {
    setBusy(true); setErr("");
    try { await act({ id: c.id, action: "clear", date }).unwrap(); onHide(); Swal.fire({ icon: "success", title: "Cheque cleared", text: `Rs. ${fmt(c.amount)} credited to ${c.accountName}`, timer: 1800, showConfirmButton: false }); }
    catch (e) { setErr(errText(e)); }
    setBusy(false);
  };
  return (
    <Shell title="Cheque cleared" icon="mdi:check-circle-outline" size="md" onHide={onHide} footer={<>
      <button type="button" className="bk-btn ghost" onClick={onHide}>Cancel</button>
      <button type="button" className="bk-btn" disabled={busy} onClick={go}>{busy ? <Spinner size="sm" /> : <Icon icon="mdi:check" width="18" height="18" />} Credit Rs. {fmt(c.amount)}</button>
    </>}>
      <Summary c={c} />
      <div className="bk-lbl">Date the money reached the account</div>
      <Form.Control type="date" value={date} min={c.depositedAt || undefined} max={today()} onChange={(e) => setDate(e.target.value)} />
      <div className="ch-note mt-3"><Icon icon="mdi:bank-outline" width="18" height="18" /> Rs. {fmt(c.amount)} is added to <b className="mx-1">{c.accountName}</b> as “Cheque cleared ({c.chequeNo})”.</div>
      <Err t={err} />
    </Shell>
  );
}

function ReturnModal({ c, reasons, onHide, act }) {
  const [reason, setReason] = useState("");
  const [other, setOther] = useState("");
  const [date, setDate] = useState(today());
  const [fee, setFee] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const final = reason === "Other" ? other.trim() : reason;
  const go = async () => {
    setErr("");
    if (!final) return setErr("Select the reason the cheque came back");
    if (fee.trim() !== "" && !(Number(fee.replace(/,/g, "")) >= 0)) return setErr("Enter the return charge as a number");
    setBusy(true);
    try { await act({ id: c.id, action: "return", date, reason: final, fee: fee.replace(/,/g, "") }).unwrap(); onHide(); Swal.fire({ icon: "success", title: "Cheque marked as returned", text: "The invoice is unpaid again.", timer: 1800, showConfirmButton: false }); }
    catch (e) { setErr(errText(e)); }
    setBusy(false);
  };
  return (
    <Shell title="Cheque returned" icon="mdi:keyboard-return" onHide={onHide} footer={<>
      <button type="button" className="bk-btn ghost" onClick={onHide}>Cancel</button>
      <button type="button" className="bk-btn" disabled={busy} onClick={go}>{busy ? <Spinner size="sm" /> : <Icon icon="mdi:check" width="18" height="18" />} Mark as returned</button>
    </>}>
      <Summary c={c} />
      <div className="row g-3">
        <div className="col-md-6">
          <div className="bk-lbl">Reason *</div>
          <Form.Select value={reason} onChange={(e) => setReason(e.target.value)}>
            <option value="">Select a reason</option>
            {reasons.map((r) => <option key={r}>{r}</option>)}
          </Form.Select>
        </div>
        <div className="col-md-3"><div className="bk-lbl">Returned on</div><Form.Control type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></div>
        <div className="col-md-3"><div className="bk-lbl">Bank charge (optional)</div><Form.Control inputMode="decimal" placeholder="0.00" value={fee} onChange={(e) => setFee(e.target.value)} /></div>
        {reason === "Other" && <div className="col-12"><div className="bk-lbl">Describe the reason *</div><Form.Control value={other} onChange={(e) => setOther(e.target.value)} maxLength={200} /></div>}
      </div>
      <div className="ch-note mt-3"><Icon icon="mdi:information-outline" width="18" height="18" /> <span>The payment of Rs. {fmt(c.amount)} on invoice <b>{c.invoiceNo}</b> is voided, so the invoice is unpaid again.{c.status === "CLEARED" ? ` The credit also leaves ${c.accountName}.` : ""}{fee.trim() ? ` The bank charge is taken from ${c.accountName}.` : ""}</span></div>
      <Err t={err} />
    </Shell>
  );
}

function EditModal({ c, onHide }) {
  const [upd, { isLoading }] = useUpdateChequeMutation();
  const [f, setF] = useState({ chequeNo: c.chequeNo, bankName: c.bankName, chequeDate: c.chequeDate, drawerName: c.drawerName || "", note: c.note || "" });
  const [err, setErr] = useState("");
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const go = async () => {
    setErr("");
    try { await upd({ id: c.id, ...f }).unwrap(); onHide(); } catch (e) { setErr(errText(e)); }
  };
  return (
    <Shell title="Edit cheque" icon="mdi:pencil-outline" onHide={onHide} footer={<>
      <button type="button" className="bk-btn ghost" onClick={onHide}>Cancel</button>
      <button type="button" className="bk-btn" disabled={isLoading} onClick={go}>{isLoading ? <Spinner size="sm" /> : <Icon icon="mdi:check" width="18" height="18" />} Save changes</button>
    </>}>
      <div className="row g-3">
        <div className="col-md-4"><div className="bk-lbl">Cheque no *</div><Form.Control value={f.chequeNo} onChange={set("chequeNo")} maxLength={40} /></div>
        <div className="col-md-4"><div className="bk-lbl">Bank *</div><Form.Control value={f.bankName} onChange={set("bankName")} maxLength={80} /></div>
        <div className="col-md-4"><div className="bk-lbl">Date on the cheque *</div><Form.Control type="date" value={f.chequeDate} onChange={set("chequeDate")} /></div>
        <div className="col-md-6"><div className="bk-lbl">Cheque holder</div><Form.Control value={f.drawerName} onChange={set("drawerName")} maxLength={120} /></div>
        <div className="col-md-6"><div className="bk-lbl">Note</div><Form.Control value={f.note} onChange={set("note")} maxLength={500} /></div>
      </div>
      <Err t={err} />
    </Shell>
  );
}

function DetailModal({ c, manage, onHide, onAction }) {
  const { data } = useGetChequeQuery(c.id);
  const x = data?.cheque || c;
  return (
    <Shell title={`Cheque ${x.chequeNo}`} icon="mdi:checkbook" onHide={onHide} footer={manage ? <>
      {x.status === "PENDING" && <button type="button" className="bk-btn" onClick={() => onAction("deposit", x)}><Icon icon="mdi:bank-transfer-in" width="18" height="18" /> Deposit</button>}
      {x.status === "DEPOSITED" && <button type="button" className="bk-btn" onClick={() => onAction("clear", x)}><Icon icon="mdi:check" width="18" height="18" /> Cleared</button>}
      {x.status === "DEPOSITED" && <button type="button" className="bk-btn ghost" onClick={() => onAction("return", x)}><Icon icon="mdi:keyboard-return" width="18" height="18" /> Returned</button>}
      <button type="button" className="bk-btn ghost" onClick={onHide}>Close</button>
    </> : <button type="button" className="bk-btn ghost" onClick={onHide}>Close</button>}>
      <div className="d-flex align-items-center gap-2 mb-3"><Pill s={x.status} /><DueBadge c={x} /></div>
      <div className="ch-kv mb-4">
        <div><span className="k">Amount</span><span className="v">Rs. {fmt(x.amount)}</span></div>
        <div><span className="k">Bank of the cheque</span><span className="v">{x.bankName}</span></div>
        <div><span className="k">Date on the cheque</span><span className="v">{fmtDay(x.chequeDate)}</span></div>
        <div><span className="k">Cheque holder</span><span className="v">{x.drawerName || "—"}</span></div>
        <div><span className="k">Customer</span><span className="v">{x.customerName || "Walk-in customer"}</span></div>
        <div><span className="k">Invoice</span><span className="v">{[x.invoiceNo, x.jobNo, x.regNo].filter(Boolean).join(" · ")}</span></div>
        <div><span className="k">Received</span><span className="v">{fmtDay(x.receivedAt)}</span></div>
        {x.accountName && <div><span className="k">Bank account</span><span className="v">{x.accountName}</span></div>}
        {x.returnReason && <div><span className="k">Returned because</span><span className="v">{x.returnReason}{x.returnFee ? ` · charge Rs. ${fmt(x.returnFee)}` : ""}</span></div>}
      </div>
      <div className="bk-lbl">History</div>
      {!data ? <Spinner size="sm" /> : (
        <ul className="ch-tl">
          {data.events.map((e) => (
            <li key={e.id}>
              <div><Pill s={e.status} /> <span className="text-muted small ms-1">{new Date(e.at).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}{e.byName ? ` · ${e.byName}` : ""}</span></div>
              {e.note && <div className="small mt-1">{e.note}</div>}
            </li>
          ))}
        </ul>
      )}
    </Shell>
  );
}