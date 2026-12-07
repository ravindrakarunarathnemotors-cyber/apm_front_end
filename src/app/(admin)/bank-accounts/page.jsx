"use client";

// Finance > "Bank Accounts"   ->   src\app\(admin)\bank-accounts\page.jsx   (route /bank-accounts)
// The bank and cash accounts of the company: add / edit, active / inactive, the default account (receives the invoice payments), balance of each.
// A row opens the account page (bank-accounts/[id]/page.jsx): balance, deposit / withdraw / transfer, transactions and statement.
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Dropdown, Form, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import { useGetBankAccountsQuery, useSetBankAccountStatusMutation, useSetBankAccountDefaultMutation } from "../crm/components/bankAccountApi";   // src/app/(admin)/crm/components/bankAccountApi.js
import { usePermissions } from "../crm/components/permissionsApi";                                                                            // src/app/(admin)/crm/components/permissionsApi.js
import { BANK_CSS, BankAccountFormModal, BankLogo, fmt, showError } from "./BankModals";

export default function BankAccountsPage() {
  const { can } = usePermissions();
  const manage = can("bank.manage");
  const router = useRouter();
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const { data: rows = [], isLoading, isFetching } = useGetBankAccountsQuery({ kind, status, q: q.trim() });
  const [setActive] = useSetBankAccountStatusMutation();
  const [setDefault] = useSetBankAccountDefaultMutation();
  const [form, setForm] = useState({ show: false, account: null });

  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const cur = Math.min(page, pages);
  const shown = useMemo(() => rows.slice((cur - 1) * pageSize, cur * pageSize), [rows, cur, pageSize]);
  const totals = useMemo(() => {
    const t = {};
    rows.filter((r) => r.isActive).forEach((r) => { t[r.currency] = (t[r.currency] || 0) + r.balance; });
    return Object.entries(t);
  }, [rows]);

  const toggle = async (a) => {
    try { await setActive({ id: a.id, isActive: !a.isActive }).unwrap(); } catch (e) { showError(e); }
  };
  const makeDefault = async (a) => {
    try { await setDefault(a.id).unwrap(); } catch (e) { showError(e); }
  };
  const exportCsv = () => {
    const head = ["Account", "Type", "Holder", "Account number", "Account type", "Currency", "Balance", "Status"];
    const body = rows.map((r) => [r.bankName, r.kind === "CASH" ? "Cash" : "Bank", r.holderName || "", r.accountNo || "", r.accountType || "", r.currency, r.balance.toFixed(2), r.isActive ? "Active" : "Inactive"]);
    const csv = [head, ...body].map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = "bank-accounts.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const askToggle = async (a) => {
    if (a.isActive) {
      const r = await Swal.fire({ icon: "question", title: "Make this account inactive?", text: "An inactive account takes no new money.", showCancelButton: true, confirmButtonText: "Yes, make inactive", confirmButtonColor: "#111" });
      if (!r.isConfirmed) return;
    }
    toggle(a);
  };

  return (
    <div className="bk-page">
      <style>{BANK_CSS}{`
        .bk-head { display: flex; align-items: center; gap: 14px; margin-bottom: 16px; flex-wrap: wrap; }
        .bk-head h1 { font-size: 1.35rem; font-weight: 800; margin: 0; color: #111; line-height: 1.15; }
        .bk-head small { color: #6b7280; }
        .bk-tools { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; padding: 12px 14px; border-bottom: 1px solid #e3e3e6; }
        .bk-row { cursor: pointer; }
        .bk-row:hover td { background: #f7f8fa; }
        .bk-tot { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 14px; }
        .bk-tot > div { padding: 10px 16px; }
        .bk-pager { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 14px; border-top: 1px solid #e3e3e6; font-size: .88rem; color: #475569; }
        .bk-pg { min-width: 36px; height: 36px; border-radius: 9px; border: 1px solid #cfd3d9; background: #fff; font-weight: 700; padding: 0 10px; }
        .bk-pg.on { background: #111; color: #fff; border-color: #111; }
        .bk-pg:disabled { opacity: .45; }
        .bk-scroll { overflow-x: auto; }
        .bk-more { width: 34px; height: 34px; border-radius: 9px; border: 1px solid #cfd3d9; background: #fff; display: inline-flex; align-items: center; justify-content: center; }
        .bk-more::after { display: none !important; }
      `}</style>

      <div className="bk-head">
        <span className="bk-ic"><Icon icon="mdi:bank-outline" width="26" height="26" /></span>
        <div style={{ flex: 1 }}>
          <h1>Bank accounts</h1>
          <small>Bank and cash accounts of the company. Invoice payments are credited to the default account.</small>
        </div>
        {manage && <button type="button" className="bk-btn" onClick={() => setForm({ show: true, account: null })}><Icon icon="mdi:plus" width="18" height="18" /> Add bank account</button>}
        <button type="button" className="bk-btn ghost" onClick={exportCsv} disabled={!rows.length}><Icon icon="mdi:file-export-outline" width="18" height="18" /> Export</button>
      </div>

      {totals.length > 0 && (
        <div className="bk-tot">
          {totals.map(([cur2, v]) => (
            <div key={cur2} className="bk-card"><div className="bk-lbl">Total balance (active) · {cur2}</div><div style={{ fontWeight: 800, fontSize: "1.2rem" }}>{fmt(v)}</div></div>
          ))}
        </div>
      )}

      <div className="bk-card">
        <div className="bk-tools">
          <Form.Select style={{ width: 150 }} value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }}>
            <option value="">All types</option>
            <option value="BANK">Bank</option>
            <option value="CASH">Cash</option>
          </Form.Select>
          <Form.Select style={{ width: 150 }} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Form.Select>
          <div style={{ position: "relative", flex: "1 1 240px", maxWidth: 420 }}>
            <Icon icon="mdi:magnify" width="18" height="18" style={{ position: "absolute", left: 11, top: 12, color: "#6b7280" }} />
            <Form.Control style={{ paddingLeft: 34 }} placeholder="Start typing to search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
          </div>
          {isFetching && <Spinner size="sm" />}
        </div>

        <div className="bk-scroll">
          <table className="bk-table">
            <thead>
              <tr><th>Bank account</th><th>Account holder name</th><th>Account type</th><th>Type</th><th>Currency</th><th className="bk-num">Bank balance</th><th>Status</th><th style={{ width: 60 }}>Action</th></tr>
            </thead>
            <tbody>
              {isLoading && <tr><td colSpan={8} className="text-center text-muted py-4"><Spinner size="sm" className="me-2" />Loading...</td></tr>}
              {!isLoading && !shown.length && <tr><td colSpan={8} className="text-center text-muted py-5">No bank accounts yet.{manage ? " Click “Add bank account”." : ""}</td></tr>}
              {shown.map((a) => (
                <tr key={a.id} className="bk-row" onClick={() => router.push(`/bank-accounts/${a.id}`)}>
                  <td>
                    <div className="d-flex align-items-center gap-2">
                      <BankLogo a={a} size={38} />
                      <div>
                        <div style={{ fontWeight: 700 }}>{a.bankName}</div>
                        {a.accountNo && <div className="text-muted small">{a.accountNo}</div>}
                      </div>
                      {a.isDefault && <span className="bk-pill dark">Default</span>}
                    </div>
                  </td>
                  <td>{a.holderName || "—"}</td>
                  <td>{a.accountType || "—"}</td>
                  <td>{a.kind === "CASH" ? "Cash" : "Bank"}</td>
                  <td>{a.currency}</td>
                  <td className="bk-num" style={{ fontWeight: 700 }}>{fmt(a.balance)} {a.currency}</td>
                  <td onClick={(e) => e.stopPropagation()}>
                    {manage ? (
                      <Form.Select size="sm" style={{ width: 120 }} value={a.isActive ? "1" : "0"} onChange={() => askToggle(a)}>
                        <option value="1">Active</option>
                        <option value="0">Inactive</option>
                      </Form.Select>
                    ) : <span className="bk-pill">{a.isActive ? "Active" : "Inactive"}</span>}
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <Dropdown align="end">
                      <Dropdown.Toggle as="button" className="bk-more" aria-label="Actions"><Icon icon="mdi:dots-vertical" width="18" height="18" /></Dropdown.Toggle>
                      <Dropdown.Menu>
                        <Dropdown.Item as={Link} href={`/bank-accounts/${a.id}`}><Icon icon="mdi:eye-outline" className="me-2" />View</Dropdown.Item>
                        {manage && <Dropdown.Item onClick={() => setForm({ show: true, account: a })}><Icon icon="mdi:pencil-outline" className="me-2" />Edit</Dropdown.Item>}
                        {manage && a.isActive && !a.isDefault && <Dropdown.Item onClick={() => makeDefault(a)}><Icon icon="mdi:star-outline" className="me-2" />Make default</Dropdown.Item>}
                      </Dropdown.Menu>
                    </Dropdown>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bk-pager">
          <div className="d-flex align-items-center gap-2">
            Show
            <Form.Select size="sm" style={{ width: 80 }} value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}>
              {[10, 25, 50, 100].map((n) => <option key={n}>{n}</option>)}
            </Form.Select>
            entries
          </div>
          <div>{rows.length ? `Showing ${(cur - 1) * pageSize + 1} to ${Math.min(cur * pageSize, rows.length)} of ${rows.length} entries` : "No entries"}</div>
          <div className="d-flex gap-1">
            <button type="button" className="bk-pg" disabled={cur <= 1} onClick={() => setPage(cur - 1)}>Previous</button>
            <button type="button" className="bk-pg on">{cur}</button>
            <button type="button" className="bk-pg" disabled={cur >= pages} onClick={() => setPage(cur + 1)}>Next</button>
          </div>
        </div>
      </div>

      <BankAccountFormModal show={form.show} account={form.account} onHide={() => setForm({ show: false, account: null })} />
    </div>
  );
}