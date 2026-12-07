"use client";

// Finance > Bank Accounts: the windows used by the list page and the account page   ->   src\app\(admin)\bank-accounts\BankModals.jsx
//   BankAccountFormModal  add / edit an account      MoneyModal  deposit / withdraw / transfer      StatementModal  statement of a date range (print)
import { useEffect, useMemo, useState } from "react";
import { Button, Form, Modal, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import {
  useAddBankAccountMutation, useUpdateBankAccountMutation, useMoveBankMoneyMutation, useGetBankAccountsQuery, useGetBankStatementQuery,
} from "../crm/components/bankAccountApi";   // src/app/(admin)/crm/components/bankAccountApi.js

export const fmt = (n) => Number(n || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmtDay = (s) => (s ? new Date(`${s}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "");
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const errText = (e) => e?.data?.message || e?.error || "Something went wrong. Please try again.";
export const showError = (e) => Swal.fire({ icon: "error", title: "Could not save", text: errText(e), confirmButtonColor: "#111" });

export const BANK_CSS = `
  .bk-card { background: #fff; border: 1px solid #e3e3e6; border-radius: 16px; box-shadow: 0 6px 18px -14px rgba(15,23,42,.5); }
  .bk-ic { width: 46px; height: 46px; border-radius: 14px; background: #111; color: #fff; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
  .bk-btn { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 14px; border-radius: 10px; font-weight: 700; font-size: .88rem; border: 1px solid #111; background: #111; color: #fff; }
  .bk-btn:hover { filter: brightness(1.15); color: #fff; }
  .bk-btn.ghost { background: #fff; color: #111; border-color: #cfd3d9; }
  .bk-btn.ghost:hover { background: #f4f5f7; color: #111; filter: none; }
  .bk-btn:disabled { opacity: .5; }
  .bk-table { width: 100%; border-collapse: collapse; font-size: .9rem; }
  .bk-table th { text-align: left; font-size: .72rem; text-transform: uppercase; letter-spacing: .05em; color: #6b7280; font-weight: 800; padding: 10px 12px; border-bottom: 1px solid #e3e3e6; white-space: nowrap; }
  .bk-table td { padding: 11px 12px; border-bottom: 1px solid #eef0f2; vertical-align: middle; }
  .bk-table tbody tr:last-child td { border-bottom: 0; }
  .bk-num { text-align: right !important; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .bk-pill { display: inline-flex; align-items: center; gap: 5px; border-radius: 999px; padding: 2px 10px; font-size: .74rem; font-weight: 800; background: #eef0f2; color: #334155; }
  .bk-pill.dark { background: #111; color: #fff; }
  .bk-modal .modal-dialog.modal-xl { --bs-modal-width: 1100px; } .bk-modal .modal-dialog.modal-lg { --bs-modal-width: 760px; }
  .bk-mbody { padding: 22px 28px; } .bk-modal .modal-header { padding: 16px 28px; } .bk-modal .modal-footer { padding: 14px 28px; }
  .bk-err { color: #b91c1c; font-size: .78rem; font-weight: 600; margin-top: 4px; display: flex; gap: 4px; align-items: center; }
  .bk-hint { color: #6b7280; font-size: .76rem; margin-top: 4px; }
  .bk-lbl { font-size: .72rem; font-weight: 800; text-transform: uppercase; letter-spacing: .05em; color: #6b7280; margin-bottom: 4px; }
`;

const TYPES = ["Saving", "Current", "Other"];
const CURRENCIES = ["LKR", "USD", "EUR", "GBP", "AUD", "AED"];

// ---------- logo + avatar ----------
export function BankLogo({ a, size = 40 }) {
  const box = { width: size, height: size, borderRadius: Math.round(size / 3.2), flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", background: "#f1f5f9", border: "1px solid #e3e3e6", overflow: "hidden", color: "#334155" };
  return (
    <span style={box}>
      {a?.logo ? <img src={a.logo} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : <Icon icon={a?.kind === "CASH" ? "mdi:cash" : "mdi:bank-outline"} width={Math.round(size * 0.55)} height={Math.round(size * 0.55)} />}
    </span>
  );
}
// a picked image is shrunk to 160px (PNG) before it is saved, so the list stays light
const shrink = (file) => new Promise((resolve, reject) => {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return reject(new Error("Choose a PNG or JPG image"));
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const k = Math.min(1, 160 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    resolve(c.toDataURL("image/png"));
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("This image cannot be read")); };
  img.src = url;
});

// one labelled field with its error / hint (a top-level component: defining it inside the form would lose the cursor on every key)
function Field({ label, req, err, hint, children }) {
  return (
    <div>
      <div className="bk-lbl">{label}{req ? " *" : ""}</div>
      {children}
      {err ? <div className="bk-err"><Icon icon="mdi:alert-circle-outline" width="14" height="14" /> {err}</div> : hint ? <div className="bk-hint">{hint}</div> : null}
    </div>
  );
}

// ---------- add / edit ----------
export function BankAccountFormModal({ show, onHide, account }) {
  const edit = !!account;
  const [add, { isLoading: adding }] = useAddBankAccountMutation();
  const [update, { isLoading: updating }] = useUpdateBankAccountMutation();
  const blank = { kind: "BANK", bankName: "", holderName: "", accountNo: "", accountType: "Saving", currency: "LKR", contactNo: "", openingBalance: "", isActive: true, logo: "" };
  const [f, setF] = useState(blank);
  const [errs, setErrs] = useState({});
  const [top, setTop] = useState("");
  useEffect(() => {
    if (!show) return;
    setErrs({}); setTop("");
    setF(account ? { ...blank, ...account, accountType: account.accountType || "Saving", contactNo: account.contactNo || "", holderName: account.holderName || "", accountNo: account.accountNo || "", logo: account.logo || "", openingBalance: String(account.openingBalance ?? "") } : blank);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, account]);
  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setErrs((x) => ({ ...x, [k]: "" })); };
  const cash = f.kind === "CASH";

  const pickLogo = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try { setF((x) => ({ ...x, logo: "" })); const d = await shrink(file); setF((x) => ({ ...x, logo: d })); setErrs((x) => ({ ...x, logo: "" })); } catch (ex) { setErrs((x) => ({ ...x, logo: ex.message })); }
  };

  const validate = () => {
    const e = {};
    if (!f.bankName.trim()) e.bankName = cash ? "Enter the account name" : "Enter the bank name";
    if (!cash && !f.holderName.trim()) e.holderName = "Enter the account holder name";
    if (!cash && !f.accountNo.trim()) e.accountNo = "Enter the account number";
    if (String(f.openingBalance).trim() !== "" && Number.isNaN(Number(String(f.openingBalance).replace(/,/g, "")))) e.openingBalance = "Enter a number";
    setErrs(e);
    return !Object.keys(e).length;
  };
  const save = async () => {
    setTop("");
    if (!validate()) return;
    try {
      const body = { ...f, openingBalance: String(f.openingBalance).replace(/,/g, ""), logo: f.logo || "" };
      if (edit) await update({ id: account.id, ...body }).unwrap();
      else await add(body).unwrap();
      onHide(true);
      Swal.fire({ icon: "success", title: edit ? "Account updated" : "Account added", timer: 1300, showConfirmButton: false });
    } catch (e) { setTop(errText(e)); }
  };
  const busy = adding || updating;
  const inv = (k) => (errs[k] ? { borderColor: "#b91c1c" } : undefined);
  const preview = { ...f, balance: Number(String(f.openingBalance).replace(/,/g, "")) || 0 };

  return (
    <Modal className="bk-modal" show={show} onHide={() => onHide(false)} centered size="xl" backdrop="static" scrollable>
      <style>{`
        .bk-kind { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
        .bk-kind button { display: flex; align-items: center; gap: 12px; text-align: left; padding: 12px 14px; border-radius: 14px; border: 1.5px solid #cfd3d9; background: #fff; color: #111; }
        .bk-kind button:hover:not(:disabled) { border-color: #111; }
        .bk-kind button.on { border-color: #111; background: #111; color: #fff; }
        .bk-kind button:disabled:not(.on) { opacity: .45; }
        .bk-kind b { display: block; font-size: .95rem; } .bk-kind small { opacity: .75; }
        .bk-sect { font-size: .74rem; font-weight: 800; text-transform: uppercase; letter-spacing: .08em; color: #6b7280; margin: 22px 0 10px; display: flex; align-items: center; gap: 8px; }
        .bk-sect::after { content: ""; flex: 1; height: 1px; background: #e3e3e6; }
        .bk-err { color: #b91c1c; font-size: .78rem; font-weight: 600; margin-top: 4px; display: flex; gap: 4px; align-items: center; }
        .bk-hint { color: #6b7280; font-size: .76rem; margin-top: 4px; }
        .bk-pre { border-radius: 16px; padding: 16px 18px; background: linear-gradient(135deg, #0f172a, #334155); color: #fff; display: flex; align-items: center; gap: 14px; min-width: 0; }
        .bk-pre .nm { font-weight: 800; font-size: 1.02rem; line-height: 1.2; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .bk-pre .sub { font-size: .8rem; opacity: .75; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .bk-pre .bal { margin-left: auto; text-align: right; font-weight: 800; white-space: nowrap; }
        .bk-pre .bal small { display: block; opacity: .65; font-weight: 600; font-size: .68rem; text-transform: uppercase; letter-spacing: .06em; }
        .bk-amt { position: relative; } .bk-amt > span { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); font-weight: 800; color: #6b7280; font-size: .82rem; } .bk-amt input { padding-left: 52px; }
        .bk-up { display: flex; align-items: center; gap: 12px; }
        .bk-seg { display: inline-flex; border: 1.5px solid #cfd3d9; border-radius: 10px; overflow: hidden; } .bk-seg button { padding: 8px 16px; font-weight: 700; font-size: .86rem; background: #fff; border: 0; color: #334155; } .bk-seg button.on { background: #111; color: #fff; }
      `}</style>
      <Modal.Header closeButton>
        <Modal.Title style={{ fontSize: "1.15rem", fontWeight: 800 }}>{edit ? "Edit account" : "Add bank account"}</Modal.Title>
      </Modal.Header>
      <Modal.Body className="bk-mbody" onKeyDown={(e) => { if (e.key === "Enter" && e.target.tagName === "INPUT" && !busy) { e.preventDefault(); save(); } }}>
        <div className="bk-pre mb-3">
          <BankLogo a={preview} size={46} />
          <div style={{ minWidth: 0 }}>
            <div className="nm">{f.bankName.trim() || (cash ? "Account name" : "Bank name")}</div>
            <div className="sub">{cash ? "Cash account" : [f.holderName.trim() || "Account holder", f.accountNo.trim() ? `•••• ${f.accountNo.trim().slice(-4)}` : ""].filter(Boolean).join(" · ")}</div>
          </div>
          <div className="bal"><small>Opening balance</small>{fmt(preview.balance)} {f.currency}</div>
        </div>

        <div className="bk-sect">Account type</div>
        <div className="bk-kind">
          {[["BANK", "Bank account", "Savings or current account", "mdi:bank-outline"], ["CASH", "Cash", "Cash in hand / petty cash", "mdi:cash"]].map(([k, n, d, ic]) => (
            <button type="button" key={k} className={f.kind === k ? "on" : ""} disabled={edit && f.kind !== k} onClick={() => !edit && setF((x) => ({ ...x, kind: k }))} aria-pressed={f.kind === k}>
              <Icon icon={ic} width="26" height="26" /><span><b>{n}</b><small>{d}</small></span>
            </button>
          ))}
        </div>

        <div className="bk-sect">Details</div>
        <div className="row g-3">
          <div className="col-md-6"><Field err={errs.bankName} label={cash ? "Account name" : "Bank name"} req><Form.Control style={inv("bankName")} value={f.bankName} onChange={set("bankName")} autoFocus placeholder={cash ? "e.g. Cash in hand" : "e.g. Sampath Bank - Maharagama"} /></Field></div>
          {!cash && <div className="col-md-6"><Field err={errs.holderName} label="Account holder name" req><Form.Control style={inv("holderName")} value={f.holderName} onChange={set("holderName")} placeholder="e.g. Karunarathne Auto Zone" /></Field></div>}
          {!cash && <div className="col-md-6"><Field err={errs.accountNo} label="Account number" req><Form.Control style={inv("accountNo")} inputMode="numeric" value={f.accountNo} onChange={set("accountNo")} placeholder="e.g. 123456789" /></Field></div>}
          {!cash && (
            <div className="col-md-6">
              <Field err={errs.accountType} label="Account type">
                <div className="bk-seg" role="radiogroup">{TYPES.map((t) => <button type="button" key={t} role="radio" aria-checked={f.accountType === t} className={f.accountType === t ? "on" : ""} onClick={() => setF((x) => ({ ...x, accountType: t }))}>{t}</button>)}</div>
              </Field>
            </div>
          )}
          {!cash && <div className="col-md-6"><Field err={errs.contactNo} label="Branch contact number"><Form.Control inputMode="tel" value={f.contactNo} onChange={set("contactNo")} placeholder="e.g. 0112345678" /></Field></div>}
        </div>

        <div className="bk-sect">Money</div>
        <div className="row g-3">
          <div className="col-md-4"><Field err={errs.currency} label="Currency" req hint={edit ? "Cannot change once there are transactions" : null}><Form.Select value={f.currency} onChange={set("currency")}>{CURRENCIES.map((t) => <option key={t}>{t}</option>)}</Form.Select></Field></div>
          <div className="col-md-4"><Field err={errs.openingBalance} label="Opening balance" hint="Money in the account when you start using this system">
            <div className="bk-amt"><span>{f.currency}</span><Form.Control style={inv("openingBalance")} inputMode="decimal" value={f.openingBalance} onChange={set("openingBalance")} placeholder="0.00" /></div>
          </Field></div>
          <div className="col-md-4"><Field err={errs.isActive} label="Status" hint={f.isActive ? "Can receive payments" : "Takes no new money"}>
            <div className="bk-seg" role="radiogroup">{[[true, "Active"], [false, "Inactive"]].map(([v, n]) => <button type="button" key={n} role="radio" aria-checked={f.isActive === v} className={f.isActive === v ? "on" : ""} onClick={() => setF((x) => ({ ...x, isActive: v }))}>{n}</button>)}</div>
          </Field></div>
        </div>

        <div className="bk-sect">Logo (optional)</div>
        <div className="bk-up">
          <BankLogo a={f} size={64} />
          <div>
            <label className="bk-btn ghost mb-1" style={{ cursor: "pointer" }}>
              <Icon icon="mdi:upload" width="18" height="18" /> {f.logo ? "Change logo" : "Upload logo"}
              <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={pickLogo} />
            </label>
            {f.logo && <button type="button" className="bk-btn ghost mb-1 ms-2" onClick={() => setF((x) => ({ ...x, logo: "" }))}><Icon icon="mdi:close" width="16" height="16" /> Remove</button>}
            {errs.logo ? <div className="bk-err">{errs.logo}</div> : <div className="bk-hint">PNG or JPG. It is shrunk automatically.</div>}
          </div>
        </div>

        {top && <div className="mt-3 bk-err" style={{ fontSize: ".9rem" }}><Icon icon="mdi:alert-circle-outline" width="18" height="18" /> {top}</div>}
      </Modal.Body>
      <Modal.Footer>
        <button type="button" className="bk-btn ghost" onClick={() => onHide(false)}>Cancel</button>
        <button type="button" className="bk-btn" onClick={save} disabled={busy}>{busy ? <Spinner size="sm" /> : <Icon icon="mdi:check" width="18" height="18" />} {edit ? "Save changes" : "Add account"}</button>
      </Modal.Footer>
    </Modal>
  );
}

// ---------- deposit / withdraw / transfer ----------
const MONEY = {
  deposit: { title: "Deposit", icon: "mdi:arrow-down-bold-circle-outline", verb: "Deposit", done: "Deposit saved", sign: 1 },
  withdraw: { title: "Withdraw", icon: "mdi:arrow-up-bold-circle-outline", verb: "Withdraw", done: "Withdrawal saved", sign: -1 },
  transfer: { title: "Transfer", icon: "mdi:swap-horizontal-bold", verb: "Transfer", done: "Transfer saved", sign: -1 },
};
export function MoneyModal({ show, onHide, account, action: startAction }) {
  const [move, { isLoading }] = useMoveBankMoneyMutation();
  const [action, setAction] = useState(startAction || "deposit");
  const { data: all = [] } = useGetBankAccountsQuery({ status: "active" }, { skip: !show });
  const [accId, setAccId] = useState(account?.id);                      // the account of Deposit (to) / Withdraw (from) / Transfer (from)
  const [f, setF] = useState({ amount: "", date: today(), note: "", toId: "", rate: "", exName: "", exNo: "" });
  const [errs, setErrs] = useState({});
  const [top, setTop] = useState("");
  useEffect(() => { if (show) { setAction(startAction || "deposit"); setAccId(account?.id); setF({ amount: "", date: today(), note: "", toId: "", rate: "", exName: "", exNo: "" }); setErrs({}); setTop(""); } }, [show, startAction, account?.id]);
  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setErrs((x) => ({ ...x, [k]: "" })); setTop(""); };
  const m = MONEY[action] || MONEY.deposit;
  const list = all.length ? all : account ? [account] : [];
  const acc = list.find((x) => x.id === accId) || account;           // balance from the fresh list
  const others = useMemo(() => list.filter((x) => x.id !== acc?.id), [list, acc]);
  const external = f.toId === "external";
  const to = others.find((x) => String(x.id) === String(f.toId));
  const cross = action === "transfer" && to && acc && to.currency !== acc.currency;
  const num = (v) => Number(String(v).replace(/,/g, ""));
  const amount = num(f.amount), rate = cross ? num(f.rate) : 1;
  const okAmount = Number.isFinite(amount) && amount > 0;
  const okRate = !cross || (Number.isFinite(rate) && rate > 0);
  const after = (acc?.balance || 0) + (okAmount ? m.sign * amount : 0);
  const received = okAmount && okRate ? Math.round(amount * rate * 100) / 100 : 0;
  const heading = action === "deposit" ? "Deposit details" : action === "withdraw" ? "Withdraw details" : "Bank transfer details";

  const save = async () => {
    setTop("");
    const e = {};
    if (!okAmount) e.amount = "Enter the amount";
    else if (action !== "deposit" && amount > (acc?.balance || 0) + 0.001) e.amount = `More than the balance (${fmt(acc.balance)} ${acc.currency})`;
    if (action === "transfer" && !f.toId) e.toId = "Select the bank account to transfer to";
    if (action === "transfer" && external && !f.exName.trim()) e.exName = "Enter the name of the account / person";
    if (cross && !okRate) e.rate = `Enter the exchange rate (1 ${acc.currency} = ? ${to.currency})`;
    setErrs(e);
    if (Object.keys(e).length) return;
    try {
      await move({ id: acc.id, action, amount: String(amount), date: f.date, note: f.note, toId: f.toId && !external ? Number(f.toId) : undefined, external: external ? { name: f.exName.trim(), accountNo: f.exNo.trim() } : undefined, exchangeRate: cross ? String(rate) : undefined }).unwrap();
      onHide(true);
      Swal.fire({ icon: "success", title: m.done, timer: 1400, showConfirmButton: false });
    } catch (ex) { setTop(errText(ex)); }
  };
  const label = (a) => `${a.bankName}${a.accountNo ? ` - ${a.accountNo}` : ""} · ${fmt(a.balance)} ${a.currency}`;
  const Err = ({ k }) => (errs[k] ? <div className="bk-err"><Icon icon="mdi:alert-circle-outline" width="14" height="14" /> {errs[k]}</div> : null);

  return (
    <Modal className="bk-modal" show={show} onHide={() => onHide(false)} centered size="lg" backdrop="static">
      <style>{`
        .bm-tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; padding: 5px; background: #eef0f2; border-radius: 14px; }
        .bm-tabs button { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; border: 0; border-radius: 10px; background: transparent; font-weight: 700; color: #475569; }
        .bm-tabs button.on { background: #111; color: #fff; box-shadow: 0 6px 14px -8px rgba(0,0,0,.6); }
        .bm-acc { border-radius: 16px; padding: 14px 16px; background: linear-gradient(135deg, #0f172a, #334155); color: #fff; display: flex; align-items: center; gap: 12px; min-width: 0; margin-top: 8px; }
        .bm-acc .t { font-size: .68rem; text-transform: uppercase; letter-spacing: .07em; opacity: .65; font-weight: 700; }
        .bm-acc .n { font-weight: 800; line-height: 1.2; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .bm-acc .b { margin-left: auto; text-align: right; font-weight: 800; white-space: nowrap; }
        .bm-sect { font-size: .74rem; font-weight: 800; text-transform: uppercase; letter-spacing: .08em; color: #6b7280; margin: 20px 0 10px; display: flex; align-items: center; gap: 8px; }
        .bm-sect::after { content: ""; flex: 1; height: 1px; background: #e3e3e6; }
        .bm-flow { display: flex; align-items: center; justify-content: center; color: #64748b; padding: 6px 0 0; }
        .bm-big { display: flex; align-items: center; gap: 10px; border: 1.5px solid #cfd3d9; border-radius: 14px; padding: 8px 16px; background: #fff; }
        .bm-big:focus-within { border-color: #111; box-shadow: 0 0 0 3px rgba(17,17,17,.08); }
        .bm-big.bad { border-color: #b91c1c; }
        .bm-big span { font-weight: 800; color: #64748b; }
        .bm-big input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font-size: 2rem; font-weight: 800; text-align: right; font-variant-numeric: tabular-nums; color: #111; }
        .bm-after { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 14px; font-size: .85rem; color: #64748b; margin-top: 8px; padding: 0 4px; }
        .bm-after b { color: #111; }
        .bm-pick { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 8px; }
        .bm-pick button { display: flex; align-items: center; gap: 10px; text-align: left; padding: 10px 12px; border: 1.5px solid #cfd3d9; border-radius: 12px; background: #fff; color: #111; min-width: 0; }
        .bm-pick button:hover { border-color: #111; } .bm-pick button.on { border-color: #111; background: #f4f5f7; box-shadow: inset 0 0 0 1px #111; }
        .bm-pick b { display: block; font-size: .88rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .bm-pick small { color: #64748b; }
        .bm-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; } .bm-chips button { border: 1px solid #cfd3d9; background: #fff; border-radius: 999px; padding: 4px 12px; font-size: .78rem; font-weight: 700; color: #334155; } .bm-chips button:hover { border-color: #111; }
      `}</style>
      <Modal.Header closeButton>
        <Modal.Title style={{ fontSize: "1.15rem", fontWeight: 800 }}><Icon icon={m.icon} width="24" height="24" className="me-2" />{m.title}</Modal.Title>
      </Modal.Header>
      <Modal.Body className="bk-mbody" onKeyDown={(e) => { if (e.key === "Enter" && e.target.tagName === "INPUT" && !isLoading) { e.preventDefault(); save(); } }}>
        <div className="bm-tabs" role="tablist">
          {Object.entries(MONEY).map(([k, v]) => (
            <button type="button" key={k} role="tab" aria-selected={action === k} className={action === k ? "on" : ""} onClick={() => { setAction(k); setErrs({}); setTop(""); }}>
              <Icon icon={v.icon} width="20" height="20" /> {v.title}
            </button>
          ))}
        </div>

        <div className="bm-sect">{heading}</div>

        <div className="bk-lbl">{action === "deposit" ? "To bank account" : "From bank account"} *</div>
        <Form.Select value={acc?.id || ""} onChange={(e) => { setAccId(Number(e.target.value)); setF((x) => ({ ...x, toId: "", rate: "" })); setErrs({}); }}>
          {list.map((x) => <option key={x.id} value={x.id}>{label(x)}</option>)}
        </Form.Select>
        <div className="bm-acc">
          <BankLogo a={acc} size={42} />
          <div style={{ minWidth: 0 }}><div className="t">{action === "deposit" ? "Deposit into" : action === "withdraw" ? "Withdraw from" : "Transfer from"}</div><div className="n">{acc?.bankName}</div></div>
          <div className="b"><div className="t">Balance</div>{fmt(acc?.balance)} {acc?.currency}</div>
        </div>

        {action === "transfer" && (
          <>
            <div className="bm-flow"><Icon icon="mdi:arrow-down" width="22" height="22" /></div>
            <div className="bk-lbl">To bank account *</div>
            {others.length ? (
              <div className="bm-pick" role="radiogroup">
                {others.map((x) => (
                  <button type="button" key={x.id} role="radio" aria-checked={String(x.id) === String(f.toId)} className={String(x.id) === String(f.toId) ? "on" : ""} onClick={() => { setF((v) => ({ ...v, toId: x.id })); setErrs((v) => ({ ...v, toId: "" })); }}>
                    <BankLogo a={x} size={34} />
                    <span style={{ minWidth: 0 }}><b>{x.bankName}</b><small>{x.accountNo || (x.kind === "CASH" ? "Cash" : "")} · {fmt(x.balance)} {x.currency}</small></span>
                  </button>
                ))}
              </div>
            ) : null}
            <div className="bm-pick mt-2">
              <button type="button" role="radio" aria-checked={external} className={external ? "on" : ""} onClick={() => { setF((v) => ({ ...v, toId: "external" })); setErrs((v) => ({ ...v, toId: "" })); }}>
                <BankLogo a={{ kind: "BANK" }} size={34} />
                <span style={{ minWidth: 0 }}><b>Other account</b><small>Not in the system · just save it</small></span>
              </button>
            </div>
            <Err k="toId" />
            {external && (
              <div className="row g-3 mt-1">
                <div className="col-md-6"><div className="bk-lbl">Name / bank *</div><Form.Control value={f.exName} onChange={set("exName")} placeholder="e.g. ABC Suppliers - BOC Nugegoda" style={errs.exName ? { borderColor: "#b91c1c" } : undefined} /><Err k="exName" /></div>
                <div className="col-md-6"><div className="bk-lbl">Account number</div><Form.Control value={f.exNo} onChange={set("exNo")} placeholder="Optional" /></div>
              </div>
            )}
            {cross && (
              <div className="mt-3">
                <div className="bk-lbl">Exchange rate * <span style={{ textTransform: "none", letterSpacing: 0, fontWeight: 600 }}>(1 {acc.currency} = ? {to.currency})</span></div>
                <Form.Control inputMode="decimal" value={f.rate} onChange={set("rate")} placeholder="e.g. 0.0033" style={errs.rate ? { borderColor: "#b91c1c" } : undefined} />
                <Err k="rate" />
              </div>
            )}
          </>
        )}

        <div className="bk-lbl mt-3">Amount * <span style={{ textTransform: "none", letterSpacing: 0, fontWeight: 600 }}>Enter the amount in {acc?.currency}</span></div>
        <div className={`bm-big ${errs.amount ? "bad" : ""}`}>
          <span>{acc?.currency}</span>
          <input inputMode="decimal" autoFocus placeholder="0.00" value={f.amount} onChange={set("amount")} aria-label="Amount" />
        </div>
        <Err k="amount" />
        {action !== "deposit" && acc?.balance > 0 && (
          <div className="bm-chips">
            <button type="button" onClick={() => { setF((x) => ({ ...x, amount: String(acc.balance) })); setErrs((x) => ({ ...x, amount: "" })); }}>All ({fmt(acc.balance)})</button>
          </div>
        )}
        <div className="bm-after">
          <span>Balance after: <b>{fmt(after)} {acc?.currency}</b></span>
          {action === "transfer" && to && <span>{to.bankName} receives: <b>{fmt(received)} {to.currency}</b> → {fmt((to.balance || 0) + received)}</span>}
        </div>

        <div className="row g-3 mt-1">
          <div className="col-md-4"><div className="bk-lbl">Date</div><Form.Control type="date" value={f.date} max={today()} onChange={set("date")} /></div>
          <div className="col-md-8"><div className="bk-lbl">Memo</div><Form.Control value={f.note} onChange={set("note")} placeholder={action === "deposit" ? "e.g. Cash deposit, slip no ..." : action === "withdraw" ? "e.g. Supplier payment ..." : "e.g. Reason, reference ..."} maxLength={500} /></div>
        </div>
        {top && <div className="mt-3 bk-err" style={{ fontSize: ".9rem" }}><Icon icon="mdi:alert-circle-outline" width="18" height="18" /> {top}</div>}
      </Modal.Body>
      <Modal.Footer>
        <button type="button" className="bk-btn ghost" onClick={() => onHide(false)}>Cancel</button>
        <button type="button" className="bk-btn" onClick={save} disabled={isLoading}>
          {isLoading ? <Spinner size="sm" /> : <Icon icon="mdi:check" width="18" height="18" />} {m.verb}{okAmount ? ` ${fmt(amount)} ${acc?.currency}` : ""}
        </button>
      </Modal.Footer>
    </Modal>
  );
}

// ---------- statement ----------
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function printStatement(d) {
  const a = d.account;
  const rows = d.rows.map((r) => `<tr><td>${fmtDay(r.date)}</td><td>${esc(r.title)}${r.note ? `<div class="n">${esc(r.note)}</div>` : ""}</td><td class="r">${r.credit ? "" : fmt(r.amount)}</td><td class="r">${r.credit ? fmt(r.amount) : ""}</td><td class="r">${fmt(r.balance)}</td></tr>`).join("");
  const w = window.open("", "_blank", "width=900,height=700");
  if (!w) return Swal.fire({ icon: "info", title: "Allow pop-ups to print the statement", confirmButtonColor: "#111" });
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Statement - ${esc(a.bankName)}</title><style>
    body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:28px}h1{font-size:20px;margin:0 0 4px}.m{color:#555;font-size:13px;margin-bottom:14px}
    table{width:100%;border-collapse:collapse;font-size:13px}th{text-align:left;border-bottom:2px solid #111;padding:6px}td{border-bottom:1px solid #ddd;padding:6px;vertical-align:top}.r{text-align:right;white-space:nowrap}.n{color:#666;font-size:11px}
    .s{display:flex;gap:28px;margin:12px 0 16px;font-size:13px}.s b{display:block;font-size:15px}
  </style></head><body>
    <h1>Account statement</h1>
    <div class="m">${esc(a.bankName)}${a.holderName ? ` · ${esc(a.holderName)}` : ""}${a.accountNo ? ` · ${esc(a.accountNo)}` : ""} · ${esc(a.currency)}<br>${fmtDay(d.from)} to ${fmtDay(d.to)}</div>
    <div class="s"><div>Opening balance<b>${fmt(d.openingBalance)}</b></div><div>Total debit<b>${fmt(d.totalDebit)}</b></div><div>Total credit<b>${fmt(d.totalCredit)}</b></div><div>Closing balance<b>${fmt(d.closingBalance)}</b></div></div>
    <table><thead><tr><th>Date</th><th>Description</th><th class="r">Debit</th><th class="r">Credit</th><th class="r">Balance</th></tr></thead><tbody>${rows || '<tr><td colspan="5">No transactions in this period</td></tr>'}</tbody></table>
  </body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
  return null;
}

export function StatementModal({ show, onHide, account }) {
  const first = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`; };
  const [from, setFrom] = useState(first());
  const [to, setTo] = useState(today());
  const [ask, setAsk] = useState(null);       // the range that is shown ({ from, to }) after "Generate"
  useEffect(() => { if (show) { setFrom(first()); setTo(today()); setAsk(null); } }, [show]);
  const { data, isFetching, error } = useGetBankStatementQuery({ id: account?.id, ...(ask || {}) }, { skip: !show || !ask || !account });
  const bad = from > to;

  return (
    <Modal className="bk-modal" show={show} onHide={onHide} centered size="xl">
      <Modal.Header closeButton>
        <Modal.Title style={{ fontSize: "1.1rem", fontWeight: 800 }}><Icon icon="mdi:file-document-outline" width="22" height="22" className="me-2" />Statement · {account?.bankName}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <div className="d-flex flex-wrap align-items-end gap-3 mb-3">
          <div><div className="bk-lbl">From</div><Form.Control type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></div>
          <div><div className="bk-lbl">To</div><Form.Control type="date" value={to} min={from} max={today()} onChange={(e) => setTo(e.target.value)} /></div>
          <button type="button" className="bk-btn" disabled={bad || !from || !to} onClick={() => setAsk({ from, to })}><Icon icon="mdi:file-chart-outline" width="18" height="18" /> Generate</button>
          {data && !isFetching && <button type="button" className="bk-btn ghost" onClick={() => printStatement(data)}><Icon icon="mdi:printer-outline" width="18" height="18" /> Print / PDF</button>}
        </div>
        {error && <div style={{ color: "#b91c1c", fontWeight: 600 }}>{errText(error)}</div>}
        {isFetching && <div className="text-muted"><Spinner size="sm" className="me-2" />Loading...</div>}
        {data && !isFetching && (
          <>
            <div className="d-flex flex-wrap gap-4 mb-3">
              {[["Opening balance", data.openingBalance], ["Total debit", data.totalDebit], ["Total credit", data.totalCredit], ["Closing balance", data.closingBalance]].map(([n, v]) => (
                <div key={n}><div className="bk-lbl">{n}</div><div style={{ fontWeight: 800 }}>{fmt(v)} {data.account.currency}</div></div>
              ))}
            </div>
            <div style={{ maxHeight: "46vh", overflow: "auto" }}>
              <table className="bk-table">
                <thead><tr><th>Date</th><th>Description</th><th className="bk-num">Debit</th><th className="bk-num">Credit</th><th className="bk-num">Balance</th></tr></thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.id}>
                      <td style={{ whiteSpace: "nowrap" }}>{fmtDay(r.date)}</td>
                      <td>{r.title}{r.note ? <div className="text-muted small">{r.note}</div> : null}</td>
                      <td className="bk-num">{r.credit ? "" : fmt(r.amount)}</td>
                      <td className="bk-num">{r.credit ? fmt(r.amount) : ""}</td>
                      <td className="bk-num">{fmt(r.balance)}</td>
                    </tr>
                  ))}
                  {!data.rows.length && <tr><td colSpan={5} className="text-center text-muted py-4">No transactions in this period</td></tr>}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Modal.Body>
    </Modal>
  );
}