"use client";

// Finance > Bank Accounts > one account   ->   src\app\(admin)\bank-accounts\[id]\page.jsx   (route /bank-accounts/123)
// Balance, Deposit / Withdraw / Bank account transfer, credit vs debit of the last 6 months, recent transactions, statement, all transactions.
import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Form, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import { useGetBankAccountQuery, useGetBankTransactionsQuery, useDeleteBankTransactionMutation } from "../../crm/components/bankAccountApi";   // src/app/(admin)/crm/components/bankAccountApi.js
import { usePermissions } from "../../crm/components/permissionsApi";                                                                           // src/app/(admin)/crm/components/permissionsApi.js
import { BANK_CSS, BankAccountFormModal, BankLogo, MoneyModal, StatementModal, fmt, fmtDay, showError } from "../BankModals";

const KIND_NAME = { DEPOSIT: "Deposit", WITHDRAW: "Withdrawal", TRANSFER_IN: "Transfer in", TRANSFER_OUT: "Transfer out", PAYMENT: "Payment" };

function Chart({ data }) {
  const max = Math.max(1, ...data.flatMap((m) => [m.credit, m.debit]));
  const W = 560, H = 190, pad = 28, bw = 18, gap = (W - pad * 2) / Math.max(1, data.length);
  return (
    <svg viewBox={`0 0 ${W} ${H + 34}`} width="100%" role="img" aria-label="Credit vs debit of the last 6 months">
      {[0, 0.5, 1].map((t) => <line key={t} x1={pad} x2={W - pad} y1={H - t * (H - 20)} y2={H - t * (H - 20)} stroke="#e5e7eb" />)}
      {data.map((m, i) => {
        const cx = pad + gap * i + gap / 2;
        const hc = (m.credit / max) * (H - 20), hd = (m.debit / max) * (H - 20);
        return (
          <g key={m.key}>
            <rect x={cx - bw - 2} y={H - hc} width={bw} height={hc} rx="3" fill="#111"><title>{`${m.month} credit: ${fmt(m.credit)}`}</title></rect>
            <rect x={cx + 2} y={H - hd} width={bw} height={hd} rx="3" fill="#94a3b8"><title>{`${m.month} debit: ${fmt(m.debit)}`}</title></rect>
            <text x={cx} y={H + 18} textAnchor="middle" fontSize="12" fill="#475569">{m.month}</text>
          </g>
        );
      })}
    </svg>
  );
}

export default function BankAccountPage() {
  const { id } = useParams();
  const { can } = usePermissions();
  const manage = can("bank.manage");
  const { data, isLoading, error } = useGetBankAccountQuery(id);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const { data: tx, isFetching } = useGetBankTransactionsQuery({ id, page, pageSize });
  const [remove] = useDeleteBankTransactionMutation();
  const [money, setMoney] = useState(null);       // "deposit" | "withdraw" | "transfer"
  const [stmt, setStmt] = useState(false);
  const [edit, setEdit] = useState(false);

  if (isLoading) return <div className="text-center text-muted py-5"><Spinner size="sm" className="me-2" />Loading...</div>;
  if (error || !data) {
    return (
      <div className="text-center text-muted py-5">
        <Icon icon="mdi:bank-off-outline" width="44" height="44" />
        <div className="mt-2 fw-semibold">{error?.data?.message || "Account not found"}</div>
        <Link href="/bank-accounts" className="d-inline-block mt-3">Back to bank accounts</Link>
      </div>
    );
  }
  const a = data.account;
  const total = tx?.total || 0;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  const del = async (t) => {
    const r = await Swal.fire({ icon: "warning", title: "Remove this transaction?", text: t.transferId ? "The other side of the transfer is removed too." : "The balance changes.", showCancelButton: true, confirmButtonText: "Yes, remove", confirmButtonColor: "#111" });
    if (!r.isConfirmed) return;
    try { await remove({ id, tid: t.id }).unwrap(); } catch (e) { showError(e); }
  };

  return (
    <div className="bk-page">
      <style>{BANK_CSS}{`
        .bk-top { padding: 18px 20px; margin-bottom: 14px; }
        .bk-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; margin-bottom: 14px; }
        .bk-tile { display: flex; align-items: center; gap: 12px; padding: 12px 16px; }
        .bk-grid { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: 14px; margin-bottom: 14px; }
        @media (max-width: 991px) { .bk-grid { grid-template-columns: 1fr; } }
        .bk-sec { padding: 14px 16px; }
        .bk-sec h2 { font-size: 1rem; font-weight: 800; margin: 0 0 10px; }
        .bk-scroll { overflow-x: auto; }
        .bk-pager { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 14px; border-top: 1px solid #e3e3e6; font-size: .88rem; color: #475569; }
        .bk-pg { min-width: 36px; height: 36px; border-radius: 9px; border: 1px solid #cfd3d9; background: #fff; font-weight: 700; padding: 0 10px; }
        .bk-pg.on { background: #111; color: #fff; border-color: #111; }
        .bk-pg:disabled { opacity: .45; }
        .bk-cr { font-weight: 700; color: #111; } .bk-dr { font-weight: 700; color: #475569; }
        .bk-rm { width: 32px; height: 32px; border-radius: 8px; border: 1px solid #cfd3d9; background: #fff; display: inline-flex; align-items: center; justify-content: center; }
      `}</style>

      <div className="mb-2"><Link href="/bank-accounts" className="text-muted small"><Icon icon="mdi:arrow-left" /> Bank accounts</Link></div>

      <div className="bk-card bk-top">
        <div className="d-flex flex-wrap align-items-start justify-content-between gap-3">
          <div className="d-flex align-items-center gap-3">
            <BankLogo a={a} size={52} />
            <div>
              <div style={{ fontWeight: 800, fontSize: "1.2rem" }}>{a.bankName} {a.isDefault && <span className="bk-pill dark ms-1">Default</span>} {!a.isActive && <span className="bk-pill ms-1">Inactive</span>}</div>
              <div className="text-muted small">{[a.holderName, a.accountType, a.accountNo, a.contactNo].filter(Boolean).join(" · ") || (a.kind === "CASH" ? "Cash account" : "")}</div>
            </div>
          </div>
          <div className="text-end">
            <div className="bk-lbl mb-0">{a.kind === "CASH" ? "Cash balance" : "Bank balance"}</div>
            <div style={{ fontWeight: 800, fontSize: "1.55rem", lineHeight: 1.2 }}>{fmt(a.balance)} {a.currency}</div>
          </div>
        </div>
        <hr />
        <div className="d-flex flex-wrap gap-2 justify-content-between">
          <div className="d-flex flex-wrap gap-2">
            {manage && a.isActive && <button type="button" className="bk-btn ghost" onClick={() => setMoney("deposit")}><Icon icon="mdi:plus-circle-outline" width="18" height="18" /> Deposit</button>}
            {manage && a.isActive && <button type="button" className="bk-btn ghost" onClick={() => setMoney("withdraw")}><Icon icon="mdi:minus-circle-outline" width="18" height="18" /> Withdraw</button>}
            {manage && a.isActive && <button type="button" className="bk-btn ghost" onClick={() => setMoney("transfer")}><Icon icon="mdi:swap-horizontal" width="18" height="18" /> Bank account transfer</button>}
          </div>
          <div className="d-flex flex-wrap gap-2">
            <button type="button" className="bk-btn" onClick={() => setStmt(true)}><Icon icon="mdi:file-document-outline" width="18" height="18" /> Generate statement</button>
            {manage && <button type="button" className="bk-btn ghost" onClick={() => setEdit(true)}><Icon icon="mdi:pencil-outline" width="18" height="18" /> Edit</button>}
          </div>
        </div>
      </div>

      <div className="bk-tiles">
        {[["This month · credit", data.thisMonth?.credit, "mdi:arrow-down-bold-circle-outline"], ["This month · debit", data.thisMonth?.debit, "mdi:arrow-up-bold-circle-outline"], ["Opening balance", a.openingBalance, "mdi:flag-outline"]].map(([n, v, ic]) => (
          <div key={n} className="bk-card bk-tile"><Icon icon={ic} width="22" height="22" /><div><div className="bk-lbl mb-0">{n}</div><div style={{ fontWeight: 800 }}>{fmt(v)} {a.currency}</div></div></div>
        ))}
      </div>

      <div className="bk-grid">
        <div className="bk-card bk-sec">
          <h2>Credit vs debit <span className="text-muted fw-normal small">· last 6 months</span></h2>
          <Chart data={data.monthly} />
          <div className="d-flex gap-3 small text-muted justify-content-center">
            <span><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, background: "#111" }} /> Credit</span>
            <span><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, background: "#94a3b8" }} /> Debit</span>
          </div>
        </div>
        <div className="bk-card bk-sec">
          <h2>Recent transactions</h2>
          <div style={{ maxHeight: 280, overflow: "auto" }}>
            <table className="bk-table">
              <tbody>
                {data.recent.map((r) => (
                  <tr key={r.id}>
                    <td><div style={{ fontWeight: 600 }}>{r.title}</div><div className="text-muted small">{fmtDay(r.date)}</div></td>
                    <td className={`bk-num ${r.credit ? "bk-cr" : "bk-dr"}`}>{r.credit ? "+" : "−"} {fmt(r.amount)}</td>
                  </tr>
                ))}
                {!data.recent.length && <tr><td className="text-center text-muted py-4">No transactions yet</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="bk-card">
        <div className="bk-sec pb-0 d-flex align-items-center gap-2"><h2 className="mb-0">All transactions</h2>{isFetching && <Spinner size="sm" />}</div>
        <div className="bk-scroll">
          <table className="bk-table">
            <thead><tr><th>Date</th><th>Title</th><th>Type</th><th className="bk-num">Debit</th><th className="bk-num">Credit</th><th className="bk-num">Bank balance</th>{manage && <th style={{ width: 56 }}>Action</th>}</tr></thead>
            <tbody>
              {(tx?.rows || []).map((t) => (
                <tr key={t.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{fmtDay(t.date)}</td>
                  <td>{t.title}{t.note ? <div className="text-muted small">{t.note}</div> : null}</td>
                  <td><span className={`bk-pill ${t.credit ? "dark" : ""}`}>{KIND_NAME[t.kind] || t.kind}</span></td>
                  <td className="bk-num">{t.credit ? "" : fmt(t.amount)}</td>
                  <td className="bk-num">{t.credit ? fmt(t.amount) : ""}</td>
                  <td className="bk-num">{fmt(t.balance)}</td>
                  {manage && <td>{t.kind !== "PAYMENT" && <button type="button" className="bk-rm" aria-label="Remove" onClick={() => del(t)}><Icon icon="mdi:trash-can-outline" width="17" height="17" /></button>}</td>}
                </tr>
              ))}
              {tx && !tx.rows.length && <tr><td colSpan={7} className="text-center text-muted py-4">No transactions yet</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="bk-pager">
          <div className="d-flex align-items-center gap-2">
            Show
            <Form.Select size="sm" style={{ width: 80 }} value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}>{[10, 25, 50, 100].map((n) => <option key={n}>{n}</option>)}</Form.Select>
            entries
          </div>
          <div>{total ? `Showing ${(page - 1) * pageSize + 1} to ${Math.min(page * pageSize, total)} of ${total} entries` : "No entries"}</div>
          <div className="d-flex gap-1">
            <button type="button" className="bk-pg" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <button type="button" className="bk-pg on">{page}</button>
            <button type="button" className="bk-pg" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </div>
      </div>

      <MoneyModal show={!!money} action={money || "deposit"} account={a} onHide={() => { setMoney(null); setPage(1); }} />
      <StatementModal show={stmt} account={a} onHide={() => setStmt(false)} />
      <BankAccountFormModal show={edit} account={a} onHide={() => setEdit(false)} />
    </div>
  );
}