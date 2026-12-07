"use client";

// Finance > "Expenses"   ->   src\app\(admin)\expenses\page.jsx   (route /expenses)
// The money the garage spends: rent, electricity, salaries, fuel, tea ... Each expense can be paid from a Cash / bank account (the balance goes down) or outside the system.
import { useMemo, useState } from "react";
import { Dropdown, Form, Modal, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import {
  useGetExpensesQuery, useLazyGetExpensesQuery, useGetExpenseSummaryQuery, useGetExpenseCategoriesQuery, useAddExpenseCategoryMutation,
  useUpdateExpenseCategoryMutation, useAddExpenseMutation, useUpdateExpenseMutation, useDeleteExpenseMutation,
} from "../crm/components/expenseApi";                                      // src/app/(admin)/crm/components/expenseApi.js
import { useGetBankAccountOptionsQuery } from "../crm/components/bankAccountApi";   // src/app/(admin)/crm/components/bankAccountApi.js
import { usePermissions } from "../crm/components/permissionsApi";          // src/app/(admin)/crm/components/permissionsApi.js
import { BANK_CSS, fmt, fmtDay, today, errText } from "../bank-accounts/BankModals";

const UPLOAD_URL = `${process.env.NEXT_PUBLIC_BASE_URL}/file/upload`;       // same upload as the item photos
const URL_FIX = ["https://i4i4.fra.idrivee2-52.com", "https://d8y1.c2.e2-9.dev"];
const PAGE = 20;
const monthName = (m) => new Date(`${m}-01T00:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
const shortMonth = (m) => new Date(`${m}-01T00:00:00`).toLocaleDateString("en-GB", { month: "short" });
const shiftMonth = (m, d) => { const [y, mo] = m.split("-").map(Number); const x = new Date(y, mo - 1 + d, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`; };
const lastDay = (m) => `${m}-${String(new Date(Number(m.slice(0, 4)), Number(m.slice(5)), 0).getDate()).padStart(2, "0")}`;
const fail = (title, e) => Swal.fire({ icon: "error", title, text: errText(e), confirmButtonColor: "#111" });

function Field({ label, req, err, hint, children }) {
  return (
    <div>
      <div className="bk-lbl">{label}{req ? " *" : ""}</div>
      {children}
      {err ? <div className="bk-err"><Icon icon="mdi:alert-circle-outline" width="14" height="14" /> {err}</div> : hint ? <div className="bk-hint">{hint}</div> : null}
    </div>
  );
}

/* ---------- add / edit ---------- */
const CAT_ICON = [
  [/rent/i, "mdi:home-city-outline"], [/electric|power/i, "mdi:flash-outline"], [/water/i, "mdi:water-outline"], [/salar|wage|staff/i, "mdi:account-cash-outline"],
  [/fuel|petrol|diesel/i, "mdi:gas-station-outline"], [/tea|meal|food|lunch/i, "mdi:coffee-outline"], [/repair|maint/i, "mdi:wrench-outline"],
  [/supplier/i, "mdi:truck-delivery-outline"], [/advert|market/i, "mdi:bullhorn-outline"], [/bank|charge|fee/i, "mdi:bank-outline"], [/insur/i, "mdi:shield-check-outline"],
  [/transport|deliver/i, "mdi:van-utility"], [/phone|internet|data/i, "mdi:wifi"], [/tax|licen/i, "mdi:file-certificate-outline"],
];
const catIcon = (n) => (CAT_ICON.find(([re]) => re.test(n)) || [0, "mdi:tag-outline"])[1];
const addDays = (d, n) => { const x = new Date(`${d}T00:00:00`); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };

function ExpenseModal({ expense, categories, onHide }) {
  const edit = !!expense;
  const { data: opts = [] } = useGetBankAccountOptionsQuery();
  const accounts = opts.filter((a) => a.currency === "LKR");
  const [add] = useAddExpenseMutation();
  const [upd] = useUpdateExpenseMutation();
  const defaultAcc = accounts.find((a) => a.kind === "CASH" && a.isDefault) || accounts.find((a) => a.kind === "CASH");
  const [f, setF] = useState(() => ({
    date: expense?.date || today(), categoryId: expense ? String(expense.categoryId) : "", amount: expense ? String(expense.amount) : "",
    accountId: expense ? (expense.accountId ? String(expense.accountId) : "") : null,   // null = not chosen yet: the Cash account is picked when the list arrives
    paidTo: expense?.paidTo || "", reference: expense?.reference || "", memo: expense?.memo || "", billUrl: expense?.billUrl || "",
  }));
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [more, setMore] = useState(!!(expense?.reference || expense?.memo || expense?.billUrl));
  const accountId = f.accountId === null ? (defaultAcc ? String(defaultAcc.id) : "") : f.accountId;
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErr((x) => ({ ...x, [k]: undefined })); };
  const cats = categories.filter((c) => c.isActive || String(c.id) === f.categoryId);
  const amt = Number(String(f.amount).replace(/,/g, "")) || 0;
  const acc = accounts.find((a) => String(a.id) === accountId);
  // the money of this expense is given back first when the same account is kept
  const before = acc ? Number(acc.balance || 0) + (edit && String(expense.accountId) === accountId ? expense.amount : 0) : 0;
  const after = before - amt;
  const short = !!acc && amt > 0 && after < -0.001;
  const yesterday = addDays(today(), -1);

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
    if (!f.categoryId) e.categoryId = "Choose a category";
    if (!f.amount || !(amt > 0)) e.amount = "Enter the amount";
    else if (short) e.amount = `Not enough money in ${acc.label}`;
    if (!f.date) e.date = "Choose the date"; else if (f.date > today()) e.date = "The date is in the future";
    setErr(e);
    if (Object.keys(e).length) return;
    const body = { date: f.date, categoryId: Number(f.categoryId), amount: amt, accountId: accountId ? Number(accountId) : null, paidTo: f.paidTo, reference: f.reference, memo: f.memo, billUrl: f.billUrl };
    setBusy(true);
    try {
      if (edit) await upd({ id: expense.id, ...body }).unwrap(); else await add(body).unwrap();
      onHide();
    } catch (ex) { fail("Could not save", ex); } finally { setBusy(false); }
  };
  const isImg = /\.(png|jpe?g|webp|gif)(\?|$)/i.test(f.billUrl);
  const catName = categories.find((c) => String(c.id) === f.categoryId)?.name;
  const AccCard = ({ id, icon, title, sub, bal }) => (
    <button type="button" className={`ex-acc ${accountId === id ? "on" : ""}`} onClick={() => set("accountId", id)}>
      <span className="ic"><Icon icon={icon} width="20" height="20" /></span>
      <span className="tx"><b>{title}</b><small>{sub}</small></span>
      {bal !== undefined && <span className="bl">{fmt(bal)}</span>}
      <span className="rd" />
    </button>
  );

  return (
    <Modal className="bk-modal ex-modal" show onHide={onHide} centered size="xl" backdrop="static">
      <Modal.Header closeButton>
        <Modal.Title style={{ fontSize: "1.15rem", fontWeight: 800 }}><Icon icon="mdi:cash-minus" width="24" height="24" className="me-2" />{edit ? "Edit expense" : "Add expense"}</Modal.Title>
      </Modal.Header>
      <div className="bk-mbody ex-mb">
        <div className="ex-cols">
          <div className="ex-left">
            <div className={`ex-amount ${err.amount ? "bad" : ""}`}>
              <span className="lb">Amount</span>
              <div className="in">
                <span className="cu">LKR</span>
                <input inputMode="decimal" autoFocus placeholder="0.00" value={f.amount} aria-label="Amount" onChange={(e) => set("amount", e.target.value.replace(/[^0-9.,]/g, ""))} />
              </div>
              {err.amount && <div className="bk-err"><Icon icon="mdi:alert-circle-outline" width="14" height="14" /> {err.amount}</div>}
            </div>

            <div className="ex-sec">
              <div className="bk-lbl">Category *</div>
              <div className="ex-cgrid">
                {cats.map((c) => (
                  <button type="button" key={c.id} className={`ex-c ${String(c.id) === f.categoryId ? "on" : ""}`} onClick={() => set("categoryId", String(c.id))}>
                    <Icon icon={catIcon(c.name)} width="22" height="22" /><span>{c.name}</span>
                  </button>
                ))}
              </div>
              {err.categoryId && <div className="bk-err"><Icon icon="mdi:alert-circle-outline" width="14" height="14" /> {err.categoryId}</div>}
            </div>

            <div className="ex-sec">
              <div className="bk-lbl">Date *</div>
              <div className="ex-date">
                <button type="button" className={f.date === today() ? "on" : ""} onClick={() => set("date", today())}>Today</button>
                <button type="button" className={f.date === yesterday ? "on" : ""} onClick={() => set("date", yesterday)}>Yesterday</button>
                <Form.Control type="date" max={today()} value={f.date} onChange={(e) => set("date", e.target.value)} isInvalid={!!err.date} aria-label="Date" />
              </div>
              {err.date && <div className="bk-err"><Icon icon="mdi:alert-circle-outline" width="14" height="14" /> {err.date}</div>}
            </div>
          </div>

          <div className="ex-right">
            <div className="ex-sec">
              <div className="bk-lbl">Paid from</div>
              <div className="ex-accs">
                {accounts.map((a) => <AccCard key={a.id} id={String(a.id)} icon={a.kind === "CASH" ? "mdi:cash" : "mdi:bank-outline"} title={a.label} sub={a.kind === "CASH" ? "Cash" : "Bank account"} bal={a.balance} />)}
                <AccCard id="" icon="mdi:swap-horizontal" title="Outside the system" sub="Nothing moves in any account" />
              </div>
              {acc && amt > 0 && (
                <div className={`ex-after ${short ? "bad" : ""}`}>
                  {short ? <Icon icon="mdi:alert-circle-outline" width="16" height="16" /> : <Icon icon="mdi:information-outline" width="16" height="16" />}
                  <span>{short ? "Not enough money. " : ""}Balance after: <b>{fmt(after)} LKR</b></span>
                </div>
              )}
            </div>

            <div className="ex-sec">
              <div className="bk-lbl">Paid to</div>
              <Form.Control placeholder="Who got the money (optional)" maxLength={120} value={f.paidTo} onChange={(e) => set("paidTo", e.target.value)} />
            </div>

            <button type="button" className="ex-more-btn" onClick={() => setMore(!more)} aria-expanded={more}>
              <Icon icon={more ? "mdi:chevron-up" : "mdi:chevron-down"} width="18" height="18" /> {more ? "Hide" : "Add"} reference, memo and bill photo
            </button>
            {more && (
              <div className="ex-sec">
                <div className="ex-two">
                  <div><div className="bk-lbl">Reference / bill no</div><Form.Control placeholder="Optional" maxLength={80} value={f.reference} onChange={(e) => set("reference", e.target.value)} /></div>
                  <div>
                    <div className="bk-lbl">Bill photo</div>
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
                    {err.bill && <div className="bk-err">{err.bill}</div>}
                  </div>
                </div>
                <div className="bk-lbl mt-3">Memo</div>
                <Form.Control as="textarea" rows={2} maxLength={1000} placeholder="Optional note" value={f.memo} onChange={(e) => set("memo", e.target.value)} />
              </div>
            )}
          </div>
        </div>
      </div>
      <Modal.Footer className="ex-foot">
        <div className="ex-sum">
          {amt > 0 ? <><b>{fmt(amt)} LKR</b><span>{catName ? ` · ${catName}` : ""}{acc ? ` · from ${acc.label}` : ""}</span></> : <span>Enter the amount and choose a category</span>}
        </div>
        <button type="button" className="bk-btn ghost" onClick={onHide}>Cancel</button>
        <button type="button" className="bk-btn" disabled={busy || uploading} onClick={save}>{busy ? <Spinner size="sm" /> : <Icon icon="mdi:check" width="18" height="18" />} {edit ? "Save changes" : "Save expense"}</button>
      </Modal.Footer>
    </Modal>
  );
}

/* ---------- categories ---------- */
function CategoriesModal({ categories, canEdit, onHide }) {
  const [add] = useAddExpenseCategoryMutation();
  const [upd] = useUpdateExpenseCategoryMutation();
  const [name, setName] = useState("");
  const [edit, setEdit] = useState({});          // id -> name being typed
  const run = async (fn) => { try { await fn().unwrap(); return true; } catch (e) { fail("Could not save", e); return false; } };
  const addOne = async () => { if (!name.trim()) return; if (await run(() => add({ name: name.trim() }))) setName(""); };
  const rename = async (c) => {
    const v = (edit[c.id] ?? c.name).trim();
    if (!v || v === c.name) return setEdit((x) => { const y = { ...x }; delete y[c.id]; return y; });
    if (await run(() => upd({ id: c.id, name: v }))) setEdit((x) => { const y = { ...x }; delete y[c.id]; return y; });
  };
  return (
    <Modal className="bk-modal" show onHide={onHide} centered size="lg">
      <Modal.Header closeButton><Modal.Title style={{ fontSize: "1.15rem", fontWeight: 800 }}><Icon icon="mdi:shape-outline" width="24" height="24" className="me-2" />Expense categories</Modal.Title></Modal.Header>
      <div className="bk-mbody">
        {canEdit && (
          <div className="d-flex gap-2 mb-3">
            <Form.Control placeholder="New category, for example Insurance" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addOne()} />
            <button type="button" className="bk-btn" onClick={addOne} disabled={!name.trim()}><Icon icon="mdi:plus" width="18" height="18" /> Add</button>
          </div>
        )}
        <div className="ex-cats">
          {categories.map((c) => (
            <div key={c.id} className={`ex-cat ${c.isActive ? "" : "off"}`}>
              {edit[c.id] !== undefined ? (
                <Form.Control size="sm" autoFocus value={edit[c.id]} maxLength={80} onChange={(e) => setEdit((x) => ({ ...x, [c.id]: e.target.value }))} onKeyDown={(e) => e.key === "Enter" && rename(c)} onBlur={() => rename(c)} />
              ) : <span className="nm">{c.name}</span>}
              <span className="ct">{c.used} expense{c.used === 1 ? "" : "s"}</span>
              {canEdit && (
                <span className="ac">
                  <button type="button" className="bk-btn ghost ex-sm" onClick={() => setEdit((x) => ({ ...x, [c.id]: c.name }))}><Icon icon="mdi:pencil-outline" width="15" height="15" /></button>
                  <button type="button" className="bk-btn ghost ex-sm" onClick={() => run(() => upd({ id: c.id, isActive: !c.isActive }))}>{c.isActive ? "Hide" : "Show"}</button>
                </span>
              )}
            </div>
          ))}
        </div>
        <div className="bk-hint mt-2">A hidden category stays on its old expenses but cannot be chosen for new ones.</div>
      </div>
    </Modal>
  );
}

/* ---------- page ---------- */
export default function ExpensesPage() {
  const { can } = usePermissions();
  const manage = can("expense.manage");
  const [month, setMonth] = useState(today().slice(0, 7));
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [account, setAccount] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [dlg, setDlg] = useState(null);          // { type: form | cats, expense }
  const { data: sum } = useGetExpenseSummaryQuery({ month });
  const { data: cats = [] } = useGetExpenseCategoriesQuery();
  const { data: opts = [] } = useGetBankAccountOptionsQuery();
  const params = { q: q.trim(), category, account, from, to };
  const { data, isLoading, isFetching } = useGetExpensesQuery({ ...params, page, pageSize: PAGE });
  const [del] = useDeleteExpenseMutation();
  const rows = data?.rows || [];
  const pages = Math.max(1, Math.ceil((data?.total || 0) / PAGE));
  const filtered = !!(q.trim() || category || account || from || to);
  const maxMonth = Math.max(1, ...(sum?.months || []).map((m) => m.total));
  const maxCat = Math.max(1, ...(sum?.byCategory || []).map((c) => c.total));
  const change = sum && sum.lastMonth > 0 ? Math.round(((sum.thisMonth - sum.lastMonth) / sum.lastMonth) * 100) : null;
  const isNow = month === today().slice(0, 7);
  const reset = (fn) => (e) => { fn(e.target.value); setPage(1); };

  const remove = async (x) => {
    const r = await Swal.fire({
      icon: "warning", title: "Delete this expense?", showCancelButton: true, confirmButtonText: "Yes, delete", confirmButtonColor: "#111",
      text: `${x.category} - ${fmt(x.amount)} LKR${x.accountName ? `. The money goes back to ${x.accountName}.` : "."}`,
    });
    if (!r.isConfirmed) return;
    try { await del(x.id).unwrap(); } catch (e) { fail("Could not delete", e); }
  };
  // the CSV is built from the rows of the current filter (all pages), fetched once through the same API slice
  const [csvBusy, setCsvBusy] = useState(false);
  const [fetchAll] = useLazyGetExpensesQuery();
  const download = async () => {
    setCsvBusy(true);
    try {
      const res = await fetchAll({ ...params, all: 1 }, false).unwrap();
      const head = ["Date", "Category", "Paid to", "Reference", "Paid from", "Amount (LKR)", "Memo", "Bill"];
      const body = (res.rows || []).map((r) => [r.date, r.category, r.paidTo || "", r.reference || "", r.accountName || "Outside the system", r.amount.toFixed(2), r.memo || "", r.billUrl || ""]);
      body.push(["", "", "", "", "Total", (res.totalAmount || 0).toFixed(2), "", ""]);
      const csv = [head, ...body].map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\r\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
      a.download = `expenses-${today()}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) { fail("Could not export", e); } finally { setCsvBusy(false); }
  };

  const tiles = useMemo(() => [
    { n: "Today", v: sum?.today, icon: "mdi:calendar-today", h: fmtDay(today()) },
    { n: monthName(month), v: sum?.thisMonth, icon: "mdi:calendar-month-outline", h: change === null ? "No expenses last month" : `${change >= 0 ? "Up" : "Down"} ${Math.abs(change)}% from last month`, dark: true },
    { n: "Month before", v: sum?.lastMonth, icon: "mdi:calendar-arrow-left", h: sum ? monthName(shiftMonth(month, -1)) : "" },
    { n: "Biggest category", v: sum?.top?.total, icon: "mdi:trophy-outline", h: sum?.top ? sum.top.name : "Nothing yet", plain: true },
  ], [sum, month, change]);

  return (
    <div className="ex-page">
      <style>{BANK_CSS}{`
        .ex-head { display: flex; align-items: center; gap: 14px; margin-bottom: 16px; flex-wrap: wrap; }
        .ex-head h1 { font-size: 1.35rem; font-weight: 800; margin: 0; color: #111; line-height: 1.15; } .ex-head small { color: #6b7280; }
        .ex-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; margin-bottom: 14px; }
        .ex-tile { padding: 13px 15px; border: 1.5px solid #e3e3e6; background: #fff; border-radius: 16px; display: flex; gap: 12px; align-items: center; }
        .ex-tile.dark { background: #111; color: #fff; border-color: #111; }
        .ex-tile .ic { width: 40px; height: 40px; border-radius: 12px; background: #f1f5f9; display: inline-flex; align-items: center; justify-content: center; color: #111; flex-shrink: 0; }
        .ex-tile.dark .ic { background: rgba(255,255,255,.14); color: #fff; }
        .ex-tile .n { font-size: .72rem; font-weight: 800; text-transform: uppercase; letter-spacing: .05em; color: #6b7280; } .ex-tile.dark .n { color: rgba(255,255,255,.7); }
        .ex-tile .v { font-weight: 800; font-size: 1.15rem; line-height: 1.25; font-variant-numeric: tabular-nums; } .ex-tile .h { font-size: .76rem; color: #6b7280; } .ex-tile.dark .h { color: rgba(255,255,255,.75); }
        .ex-mid { display: grid; grid-template-columns: 1.3fr 1fr; gap: 12px; margin-bottom: 14px; }
        .ex-box { padding: 14px 16px; } .ex-box h2 { font-size: .95rem; font-weight: 800; margin: 0 0 10px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .ex-mnav { margin-left: auto; display: inline-flex; align-items: center; gap: 4px; font-size: .82rem; font-weight: 700; }
        .ex-mnav button { width: 30px; height: 30px; border-radius: 8px; border: 1px solid #cfd3d9; background: #fff; display: inline-flex; align-items: center; justify-content: center; } .ex-mnav button:disabled { opacity: .4; }
        .ex-bar { display: grid; grid-template-columns: 150px 1fr 110px; gap: 10px; align-items: center; padding: 5px 0; font-size: .86rem; }
        .ex-bar .nm { font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .ex-bar .tr { height: 10px; background: #eef0f2; border-radius: 999px; overflow: hidden; } .ex-bar .tr i { display: block; height: 100%; background: #111; border-radius: 999px; }
        .ex-bar .am { text-align: right; font-variant-numeric: tabular-nums; font-weight: 700; }
        .ex-months { display: flex; align-items: flex-end; gap: 10px; height: 150px; }
        .ex-months div { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; height: 100%; gap: 4px; font-size: .72rem; color: #6b7280; }
        .ex-months i { display: block; width: 100%; max-width: 44px; background: #cbd5e1; border-radius: 8px 8px 0 0; min-height: 3px; } .ex-months .on i { background: #111; } .ex-months b { color: #111; font-size: .7rem; font-variant-numeric: tabular-nums; }
        .ex-tools { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; padding: 12px 14px; border-bottom: 1px solid #e3e3e6; }
        .ex-scroll { overflow-x: auto; }
        .ex-row:hover td { background: #f7f8fa; }
        .ex-chip { display: inline-flex; border-radius: 999px; padding: 2px 10px; font-size: .76rem; font-weight: 800; background: #eef0f2; color: #334155; white-space: nowrap; }
        .ex-more { width: 34px; height: 34px; border-radius: 9px; border: 1px solid #cfd3d9; background: #fff; display: inline-flex; align-items: center; justify-content: center; } .ex-more::after { display: none !important; }
        .ex-pager { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 14px; border-top: 1px solid #e3e3e6; font-size: .88rem; color: #475569; }
        .ex-pg { min-width: 36px; height: 36px; border-radius: 9px; border: 1px solid #cfd3d9; background: #fff; font-weight: 700; padding: 0 10px; } .ex-pg:disabled { opacity: .45; } .ex-pg.on { background: #111; color: #fff; border-color: #111; }
        .ex-mb { padding: 22px 28px; }
        .ex-cols { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 28px; } .ex-left, .ex-right { min-width: 0; }
        .ex-sec { margin-top: 20px; } .ex-left > .ex-sec:first-of-type, .ex-right > .ex-sec:first-child { margin-top: 0; }
        .ex-amount { border: 2px solid #e3e3e6; border-radius: 18px; padding: 14px 18px 12px; background: #fafafb; } .ex-amount:focus-within { border-color: #111; background: #fff; } .ex-amount.bad { border-color: #b91c1c; }
        .ex-amount .lb { font-size: .72rem; font-weight: 800; text-transform: uppercase; letter-spacing: .05em; color: #6b7280; }
        .ex-amount .in { display: flex; align-items: baseline; gap: 10px; } .ex-amount .cu { font-weight: 800; color: #6b7280; font-size: 1.1rem; }
        .ex-amount input { border: 0; outline: 0; background: transparent; width: 100%; font-size: 2.2rem; font-weight: 800; color: #111; font-variant-numeric: tabular-nums; padding: 0; min-width: 0; }
        .ex-cgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 8px; }
        .ex-c { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; text-align: center; padding: 11px 6px; min-height: 76px; border: 1.5px solid #e3e3e6; background: #fff; border-radius: 14px; font-size: .78rem; font-weight: 700; color: #334155; line-height: 1.15; }
        .ex-c:hover { border-color: #94a3b8; } .ex-c.on { border-color: #111; background: #111; color: #fff; }
        .ex-date { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; } .ex-date .form-control { width: auto; flex: 1 1 150px; }
        .ex-date button { min-height: 38px; padding: 0 14px; border: 1.5px solid #cfd3d9; background: #fff; border-radius: 999px; font-weight: 700; font-size: .84rem; } .ex-date button.on { background: #111; color: #fff; border-color: #111; }
        .ex-accs { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; max-height: 300px; overflow-y: auto; padding: 2px; }
        .ex-acc { display: flex; align-items: center; gap: 12px; text-align: left; width: 100%; padding: 10px 12px; border: 1.5px solid #e3e3e6; background: #fff; border-radius: 14px; }
        .ex-acc:hover { border-color: #94a3b8; } .ex-acc.on { border-color: #111; box-shadow: inset 0 0 0 1px #111; }
        .ex-acc .ic { width: 38px; height: 38px; border-radius: 11px; background: #f1f5f9; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; color: #111; } .ex-acc.on .ic { background: #111; color: #fff; }
        .ex-acc .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; } .ex-acc .tx b { font-size: .9rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .ex-acc .tx small { color: #6b7280; font-size: .74rem; }
        .ex-acc .bl { font-weight: 800; font-size: .86rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .ex-acc .rd { width: 18px; height: 18px; border-radius: 50%; border: 2px solid #cbd5e1; flex-shrink: 0; } .ex-acc.on .rd { border: 5px solid #111; }
        .ex-after { margin-top: 8px; display: flex; gap: 6px; align-items: center; font-size: .84rem; color: #334155; background: #f4f5f7; border-radius: 10px; padding: 8px 10px; } .ex-after.bad { background: #fee2e2; color: #991b1b; }
        .ex-more-btn { margin-top: 18px; border: 0; background: transparent; font-weight: 700; color: #111; display: inline-flex; gap: 4px; align-items: center; padding: 4px 0; }
        .ex-two { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
        .ex-foot { gap: 10px; } .ex-sum { flex: 1; font-size: .9rem; color: #475569; min-width: 0; } .ex-sum b { color: #111; font-size: 1.05rem; }
        @media (max-width: 991px) { .ex-cols { grid-template-columns: minmax(0, 1fr); gap: 20px; } .ex-mb { padding: 16px; } .ex-amount input { font-size: 1.8rem; } .ex-two { grid-template-columns: 1fr; } .ex-sum { flex: 1 1 100%; } }
        .ex-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px 20px; }
        .ex-drop { display: flex; align-items: center; justify-content: center; gap: 10px; padding: 18px; border: 2px dashed #cbd5e1; border-radius: 14px; cursor: pointer; font-weight: 700; color: #334155; margin: 0; } .ex-drop:hover { border-color: #111; }
        .ex-bill { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; } .ex-bill img { height: 64px; width: 64px; object-fit: cover; border-radius: 10px; border: 1px solid #e3e3e6; }
        .ex-bill .ic { width: 64px; height: 64px; border-radius: 10px; background: #f1f5f9; display: inline-flex; align-items: center; justify-content: center; }
        .ex-cats { display: grid; gap: 8px; } .ex-cat { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border: 1px solid #e3e3e6; border-radius: 12px; } .ex-cat.off { opacity: .55; }
        .ex-cat .nm { font-weight: 700; flex: 1; } .ex-cat .ct { font-size: .78rem; color: #6b7280; white-space: nowrap; } .ex-cat .ac { display: inline-flex; gap: 6px; } .ex-sm { min-height: 32px; padding: 0 10px; font-size: .78rem; }
        @media (max-width: 991px) {
          .ex-mid { grid-template-columns: 1fr; }
          .ex-tools > * { flex: 1 1 100% !important; max-width: none !important; width: 100% !important; }
          .ex-tools .d-flex { flex-wrap: nowrap; } .ex-tools .d-flex input { min-width: 0; }
        }
        @media (max-width: 767px) {
          .ex-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; } .ex-tile { padding: 10px; gap: 8px; } .ex-tile .ic { display: none; } .ex-tile .v { font-size: 1rem; } .ex-tile .h { display: none; }
          .ex-head h1 { font-size: 1.15rem; } .ex-bar { grid-template-columns: 100px 1fr 90px; gap: 8px; }
          .ex-grid { grid-template-columns: 1fr; }
          .ex-scroll { overflow: visible; }
          .ex-table thead { display: none; } .ex-table, .ex-table tbody { display: block; }
          .ex-table tr.ex-row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px; padding: 12px 14px; border-bottom: 1px solid #e3e3e6; }
          .ex-table tr.ex-row td { display: block; padding: 0; border: 0; background: transparent !important; text-align: left !important; min-width: 0; }
          .ex-table td[data-l]::before { content: attr(data-l); display: block; font-size: .66rem; font-weight: 800; text-transform: uppercase; letter-spacing: .05em; color: #6b7280; margin-bottom: 1px; }
          .ex-table td.ex-actcell { grid-column: 1 / -1; padding-top: 8px !important; border-top: 1px dashed #e3e3e6 !important; }
          .ex-table tr:not(.ex-row) td { display: block; }
          .ex-pager { justify-content: center; }
          .bk-modal .bk-mbody { padding: 16px; } .bk-modal .modal-header, .bk-modal .modal-footer { padding: 12px 16px; }
          .bk-modal .modal-footer { flex-wrap: wrap; } .bk-modal .modal-footer > * { flex: 1 1 140px; justify-content: center; }
        }
      `}</style>

      <div className="ex-head">
        <span className="bk-ic"><Icon icon="mdi:cash-minus" width="26" height="26" /></span>
        <div style={{ flex: 1 }}>
          <h1>Expenses</h1>
          <small>Rent, electricity, salaries, fuel and every other cost of the garage.</small>
        </div>
        {manage && <button type="button" className="bk-btn" onClick={() => setDlg({ type: "form", expense: null })}><Icon icon="mdi:plus" width="18" height="18" /> Add expense</button>}
        <button type="button" className="bk-btn ghost" onClick={() => setDlg({ type: "cats" })}><Icon icon="mdi:shape-outline" width="18" height="18" /> Categories</button>
        <button type="button" className="bk-btn ghost" onClick={download} disabled={csvBusy || !data?.total}>{csvBusy ? <Spinner size="sm" /> : <Icon icon="mdi:file-export-outline" width="18" height="18" />} Export</button>
      </div>

      <div className="ex-tiles">
        {tiles.map((t) => (
          <div key={t.n} className={`ex-tile ${t.dark ? "dark" : ""}`}>
            <span className="ic"><Icon icon={t.icon} width="22" height="22" /></span>
            <div style={{ minWidth: 0 }}>
              <div className="n">{t.n}</div>
              <div className="v">{sum ? fmt(t.v || 0) : "..."} <small style={{ fontSize: ".7rem", fontWeight: 700, opacity: .7 }}>LKR</small></div>
              <div className="h">{t.h}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="ex-mid">
        <div className="bk-card ex-box">
          <h2>
            <Icon icon="mdi:chart-bar" width="18" height="18" /> Where the money went
            <span className="ex-mnav">
              <button type="button" aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}><Icon icon="mdi:chevron-left" width="18" height="18" /></button>
              {monthName(month)}
              <button type="button" aria-label="Next month" disabled={isNow} onClick={() => setMonth(shiftMonth(month, 1))}><Icon icon="mdi:chevron-right" width="18" height="18" /></button>
            </span>
          </h2>
          {!sum && <div className="text-muted py-3"><Spinner size="sm" className="me-2" />Loading...</div>}
          {sum && !sum.byCategory.length && <div className="text-muted py-3">No expenses in {monthName(month)}.</div>}
          {sum?.byCategory.map((c) => (
            <div key={c.id} className="ex-bar" role="button" onClick={() => { setCategory(String(c.id)); setFrom(`${month}-01`); setTo(lastDay(month)); setPage(1); }} style={{ cursor: "pointer" }} title="Show these expenses">
              <span className="nm">{c.name}</span>
              <span className="tr"><i style={{ width: `${Math.max(2, (c.total / maxCat) * 100)}%` }} /></span>
              <span className="am">{fmt(c.total)}</span>
            </div>
          ))}
        </div>
        <div className="bk-card ex-box">
          <h2><Icon icon="mdi:chart-timeline-variant" width="18" height="18" /> Last 6 months</h2>
          <div className="ex-months">
            {(sum?.months || []).map((m) => (
              <div key={m.month} className={m.month === month ? "on" : ""}>
                <b>{m.total ? (m.total >= 1000 ? `${Math.round(m.total / 100) / 10}k` : Math.round(m.total)) : ""}</b>
                <i style={{ height: `${(m.total / maxMonth) * 100}%` }} />
                <span>{shortMonth(m.month)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bk-card">
        <div className="ex-tools">
          <div style={{ position: "relative", flex: "1 1 220px", maxWidth: 340 }}>
            <Icon icon="mdi:magnify" width="18" height="18" style={{ position: "absolute", left: 11, top: 12, color: "#6b7280" }} />
            <Form.Control style={{ paddingLeft: 34 }} placeholder="Search paid to, reference, memo" value={q} onChange={reset(setQ)} />
          </div>
          <Form.Select style={{ width: 190 }} value={category} onChange={reset(setCategory)}>
            <option value="">All categories</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Form.Select>
          <Form.Select style={{ width: 210 }} value={account} onChange={reset(setAccount)}>
            <option value="">Paid from: any</option>
            <option value="none">Outside the system</option>
            {opts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </Form.Select>
          <div className="d-flex align-items-center gap-2">
            <Form.Control type="date" style={{ width: 150 }} value={from} max={to || undefined} onChange={reset(setFrom)} aria-label="From" />
            <span className="text-muted">to</span>
            <Form.Control type="date" style={{ width: 150 }} value={to} min={from || undefined} onChange={reset(setTo)} aria-label="To" />
          </div>
          {filtered && <button type="button" className="bk-btn ghost" onClick={() => { setQ(""); setCategory(""); setAccount(""); setFrom(""); setTo(""); setPage(1); }}><Icon icon="mdi:filter-off-outline" width="18" height="18" /> Clear</button>}
          {isFetching && <Spinner size="sm" />}
        </div>

        <div className="ex-scroll">
          <table className="bk-table ex-table">
            <thead><tr><th>Date</th><th>Category</th><th>Paid to</th><th>Paid from</th><th className="bk-num">Amount (LKR)</th><th style={{ width: 90 }}>Action</th></tr></thead>
            <tbody>
              {isLoading && <tr><td colSpan={6} className="text-center text-muted py-4"><Spinner size="sm" className="me-2" />Loading...</td></tr>}
              {!isLoading && !rows.length && <tr><td colSpan={6} className="text-center text-muted py-5">{filtered ? "No expenses match these filters." : `No expenses yet.${manage ? " Click “Add expense”." : ""}`}</td></tr>}
              {rows.map((x) => (
                <tr key={x.id} className="ex-row">
                  <td data-l="Date" style={{ whiteSpace: "nowrap" }}>{fmtDay(x.date)}</td>
                  <td data-l="Category"><span className="ex-chip">{x.category}</span></td>
                  <td data-l="Paid to">
                    <div style={{ fontWeight: 700 }}>{x.paidTo || "—"}</div>
                    {(x.reference || x.memo) && <div className="text-muted small">{[x.reference && `Ref ${x.reference}`, x.memo].filter(Boolean).join(" · ")}</div>}
                  </td>
                  <td data-l="Paid from">{x.accountName ? <span><Icon icon={x.accountKind === "CASH" ? "mdi:cash" : "mdi:bank-outline"} className="me-1" />{x.accountName}</span> : <span className="text-muted">Outside the system</span>}</td>
                  <td data-l="Amount" className="bk-num" style={{ fontWeight: 800 }}>{fmt(x.amount)}</td>
                  <td className="ex-actcell">
                    <div className="d-flex gap-1 align-items-center">
                      {x.billUrl && <a href={x.billUrl} target="_blank" rel="noreferrer" className="ex-more" title="Open the bill" aria-label="Open the bill"><Icon icon="mdi:paperclip" width="18" height="18" /></a>}
                      {manage && (
                        <Dropdown align="end">
                          <Dropdown.Toggle as="button" className="ex-more" aria-label="Actions"><Icon icon="mdi:dots-vertical" width="18" height="18" /></Dropdown.Toggle>
                          <Dropdown.Menu popperConfig={{ strategy: "fixed" }}>
                            <Dropdown.Item onClick={() => setDlg({ type: "form", expense: x })}><Icon icon="mdi:pencil-outline" className="me-2" />Edit</Dropdown.Item>
                            <Dropdown.Item onClick={() => remove(x)}><Icon icon="mdi:trash-can-outline" className="me-2" />Delete</Dropdown.Item>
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

        <div className="ex-pager">
          <div>{data?.total ? `${(page - 1) * PAGE + 1} to ${Math.min(page * PAGE, data.total)} of ${data.total}` : "No entries"}{data?.total ? <> · Total <b style={{ color: "#111" }}>{fmt(data.totalAmount)} LKR</b></> : null}</div>
          <div className="d-flex gap-1">
            <button type="button" className="ex-pg" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <button type="button" className="ex-pg on">{Math.min(page, pages)}</button>
            <button type="button" className="ex-pg" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </div>
      </div>

      {dlg?.type === "form" && <ExpenseModal expense={dlg.expense} categories={cats} onHide={() => setDlg(null)} />}
      {dlg?.type === "cats" && <CategoriesModal categories={cats} canEdit={manage} onHide={() => setDlg(null)} />}
    </div>
  );
}