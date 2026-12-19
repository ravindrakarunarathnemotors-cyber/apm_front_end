"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";

// Public page  /spare-parts/<token>  - ONE link address for two kinds of token:
//   - the LOGISTIC & STOCK request (check the stock, update the prices, answer the third-party quotation requests)
//   - the SPARE PARTS REPORT of the customer (Customer Approval > "Send report link by SMS"): shown as a printable report
// A link with ?p=/prefix (the report link) tries the report first, any other link tries the logistics request first.
// Put this file at  src/app/spare-parts/[token]/page.jsx  (OUTSIDE the (admin) group, so it needs no login).
// They check the stock, update the prices and answer the third-party quotation requests.
const API = process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_BASE_URL || "";
const CONFIGURED = process.env.NEXT_PUBLIC_EVIDENCE_API_PATH;
// The server prefix the spare part routes are mounted on: the one in the link (?p=...), the configured one, then the usual ones.
const BASE_PREFIXES = [CONFIGURED, "/evidence", "/inspection", "/spare", "/customer_approval", "/api"];
const prefixesFor = (base = BASE_PREFIXES) => {
  let p;
  try { p = new URLSearchParams(window.location.search).get("p") || undefined; } catch (_) { /* ignore */ }
  const fromLink = p && /^\/[A-Za-z0-9_\-/]*$/.test(p) ? p.replace(/\/+$/, "") : undefined;
  return [...new Set([fromLink, ...base].filter((x) => x !== undefined))];
};
const money = (n) => Number(n || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const PHONE_CSS = "<style>@media(max-width:620px){.page{padding:14px 12px!important}.top{flex-wrap:wrap}.top>.doc{max-width:none!important;text-align:left!important}.parties{grid-template-columns:1fr!important}.meta{grid-template-columns:1fr 1fr!important}table{font-size:11px}}</style>";
const STOCK = { IN_STOCK: "In stock", OUT_OF_STOCK: "Out of stock", UNKNOWN: "Not checked" };

function LogisticsView({ onMissing }) {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [items, setItems] = useState({}); // id -> { unitPrice, stockStatus, note }
  const [quotes, setQuotes] = useState({}); // id -> { price, note }
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const prefixRef = useRef("/evidence");


  const load = async () => {
    setError("");
    let notFound = 0, tried = 0;
    for (const p of prefixesFor()) {
      tried += 1;
      try {
        const res = await fetch(`${API}${p}/public/spare-parts/${encodeURIComponent(token)}`, { cache: "no-store" });
        const body = await res.json().catch(() => ({}));
        if (res.status === 404 && body.message !== "Request not found") { notFound += 1; continue; } // wrong prefix: try the next one
        if (!res.ok) { setError(body.message || "Could not load the request."); return; }
        prefixRef.current = p;
        setData(body);
        setItems(Object.fromEntries(body.items.map((i) => [i.id, { unitPrice: String(i.unitPrice), stockStatus: i.stockStatus, note: i.note || "" }])));
        setQuotes(Object.fromEntries(body.quotes.map((q) => [q.id, { price: q.quotedPrice ?? "", note: q.quotedNote || "" }])));
        return;
      } catch (_) { /* try next prefix */ }
    }
    if (notFound === tried) { onMissing(); return; }   // no such request: the parent tries the other kind of link
    setError("Could not reach the server.");
  };
  useEffect(() => { if (token) load(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    setSaving(true); setMsg(""); setError("");
    try {
      const res = await fetch(`${API}${prefixRef.current}/public/spare-parts/${encodeURIComponent(token)}`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: Object.entries(items).map(([id, v]) => ({ id, unitPrice: v.unitPrice === "" ? 0 : v.unitPrice, stockStatus: v.stockStatus, note: v.note })),
          quotes: Object.entries(quotes).map(([id, v]) => ({ id, price: v.price, note: v.note })),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) setError(body.message || "Could not save.");
      else { setMsg(body.message || "Updated."); load(); }
    } catch (_) { setError("Could not reach the server."); } finally { setSaving(false); }
  };

  const box = { maxWidth: 860, margin: "0 auto", padding: "20px 16px 60px", fontFamily: "Inter,system-ui,Segoe UI,Roboto,sans-serif", color: "#1c1917" };
  const inp = { padding: "6px 8px", border: "1px solid #d6d3d1", borderRadius: 8, width: "100%", font: "inherit" };
  return (
    <div style={{ background: "#f6f4f1", minHeight: "100vh" }}>
      <div style={box}>
        <div style={{ letterSpacing: ".28em", fontSize: 12, fontWeight: 600, color: "#78716c" }}>AUTO PRO MAX</div>
        <h1 style={{ fontSize: 26, margin: "6px 0 2px" }}>Spare parts request</h1>
        {data && <div style={{ color: "#78716c" }}>{data.jobNo} · {data.regNo} · {data.departmentName}</div>}
        {error && <div style={{ background: "#fef2f2", color: "#991b1b", padding: 10, borderRadius: 8, margin: "14px 0" }}>{error}</div>}
        {msg && <div style={{ background: "#eaf3ee", color: "#2f6f4f", padding: 10, borderRadius: 8, margin: "14px 0" }}>{msg}</div>}
        {!data && !error && <p>Loading…</p>}
        {data && (
          <>
            <h2 style={{ fontSize: 18, marginTop: 22 }}>Spare parts</h2>
            <div style={{ background: "#fff", border: "1px solid #e7e2dc", borderRadius: 12, overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
                <thead><tr style={{ background: "#faf9f7", textAlign: "left" }}><th style={{ padding: 8 }}>Spare part</th><th>Qty</th><th>Stock</th><th>Unit price (Rs.)</th><th>Note</th></tr></thead>
                <tbody>
                  {data.items.length === 0 && <tr><td colSpan={5} style={{ padding: 10, color: "#78716c" }}>No spare parts in this request.</td></tr>}
                  {data.items.map((i) => (
                    <tr key={i.id} style={{ borderTop: "1px solid #eee" }}>
                      <td style={{ padding: 8 }}>{i.name}<div style={{ color: "#78716c", fontSize: 12 }}>{[i.brand, i.quality].filter(Boolean).join(" · ")}</div></td>
                      <td>{i.qty}</td>
                      <td style={{ minWidth: 130 }}><select style={inp} value={items[i.id]?.stockStatus || "UNKNOWN"} onChange={(e) => setItems({ ...items, [i.id]: { ...items[i.id], stockStatus: e.target.value } })}>{Object.entries(STOCK).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></td>
                      <td style={{ minWidth: 120 }}><input style={inp} type="number" min="0" step="0.01" value={items[i.id]?.unitPrice ?? ""} onChange={(e) => setItems({ ...items, [i.id]: { ...items[i.id], unitPrice: e.target.value } })} /></td>
                      <td style={{ minWidth: 140, paddingRight: 8 }}><input style={inp} maxLength={300} value={items[i.id]?.note ?? ""} onChange={(e) => setItems({ ...items, [i.id]: { ...items[i.id], note: e.target.value } })} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h2 style={{ fontSize: 18, marginTop: 22 }}>Third-party quotation requests</h2>
            {data.quotes.length === 0 && <p style={{ color: "#78716c" }}>None.</p>}
            {data.quotes.map((q) => (
              <div key={q.id} style={{ background: "#fff", border: "1px solid #e7e2dc", borderRadius: 12, padding: 12, marginBottom: 10, display: "flex", gap: 12, flexWrap: "wrap" }}>
                {q.photoUrl && <a href={q.photoUrl} target="_blank" rel="noopener noreferrer"><img src={q.photoUrl} alt="Item" style={{ width: 84, height: 84, objectFit: "cover", borderRadius: 8 }} /></a>}
                <div style={{ flex: 1, minWidth: 200 }}>
                  <div style={{ marginBottom: 8 }}>{q.description} <b style={{ marginLeft: 6, padding: "1px 8px", background: "#f1f5f9", borderRadius: 999, fontSize: 13 }}>Qty {q.qty ?? 1}</b></div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <input style={{ ...inp, width: 210 }} type="number" min="0" step="0.01" placeholder={`Quoted price (Rs.) for qty ${q.qty ?? 1}`} value={quotes[q.id]?.price ?? ""} onChange={(e) => setQuotes({ ...quotes, [q.id]: { ...quotes[q.id], price: e.target.value } })} />
                    <input style={{ ...inp, flex: 1, minWidth: 160 }} maxLength={300} placeholder="Note (supplier, availability…)" value={quotes[q.id]?.note ?? ""} onChange={(e) => setQuotes({ ...quotes, [q.id]: { ...quotes[q.id], note: e.target.value } })} />
                  </div>
                </div>
              </div>
            ))}

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 18, flexWrap: "wrap", gap: 10 }}>
              <div><strong>Total: Rs. {money(data.totalSparePartsValue)}</strong>{data.updatedAt && <div style={{ color: "#78716c", fontSize: 12 }}>Last updated {new Date(data.updatedAt).toLocaleString()}</div>}</div>
              <button onClick={submit} disabled={saving} style={{ background: "#8f0b0b", color: "#fff", border: 0, borderRadius: 10, padding: "10px 22px", fontWeight: 600, cursor: "pointer" }}>{saving ? "Saving…" : "Save update"}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
// the customer's spare parts report (plain HTML page made by the server, shown inside the page)
function ReportView({ onMissing }) {
  const { token } = useParams();
  const [state, setState] = useState({ loading: true, html: "", jobNo: "", error: "" });
  const [height, setHeight] = useState(900);
  const frame = useRef(null);

  useEffect(() => {
    let stop = false;
    (async () => {
      let message = "";
      for (const prefix of prefixesFor(["/customer_approval", "/evidence", "/api"])) {
        try {
          const res = await fetch(`${API}${prefix}/public/client-parts-data/${encodeURIComponent(token)}`, { cache: "no-store" });
          const data = await res.json().catch(() => ({}));
          if (stop) return;
          if (res.ok && data.html) return setState({ loading: false, html: String(data.html).replace("<head>", `<head>${PHONE_CSS}`), jobNo: data.jobNo || "", error: "" });
          if (res.status !== 404) message = data.message || message;   // 404 = this prefix does not have the route: try the next one
        } catch (_) { /* try the next prefix */ }
      }
      if (stop) return;
      if (message) setState({ loading: false, html: "", jobNo: "", error: message });
      else onMissing();
    })();
    return () => { stop = true; };
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  const fit = () => { try { const d = frame.current?.contentDocument; if (d) setHeight(Math.max(600, d.documentElement.scrollHeight + 8)); } catch (_) { /* ignore */ } };
  useEffect(() => { window.addEventListener("resize", fit); return () => window.removeEventListener("resize", fit); }, []);
  const print = () => { try { frame.current?.contentWindow?.focus(); frame.current?.contentWindow?.print(); } catch (_) { window.print(); } };

  return (
    <div style={{ background: "#e9e6e1", minHeight: "100vh", fontFamily: "system-ui, 'Segoe UI', sans-serif" }}>
      <div style={{ maxWidth: 840, margin: "0 auto", padding: "12px 12px 0", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <div style={{ fontWeight: 700, color: "#8f0b0b", letterSpacing: ".04em" }}>Spare parts report{state.jobNo ? ` · ${state.jobNo}` : ""}</div>
        {state.html && <button type="button" onClick={print} style={{ background: "#8f0b0b", color: "#fff", border: 0, borderRadius: 8, padding: "8px 16px", fontWeight: 700, cursor: "pointer" }}>Print / Save as PDF</button>}
      </div>
      <div style={{ maxWidth: 840, margin: "10px auto 24px", padding: "0 12px" }}>
        {state.loading && <div style={{ textAlign: "center", padding: 40, color: "#78716c" }}>Loading...</div>}
        {state.error && <div style={{ background: "#fff", borderRadius: 10, padding: 24, textAlign: "center", color: "#a61b1b" }}>{state.error}</div>}
        {state.html && (
          <iframe ref={frame} title="Spare parts report" srcDoc={state.html} sandbox="allow-same-origin allow-modals" onLoad={fit}
            style={{ width: "100%", height, border: 0, background: "#fff", borderRadius: 8, boxShadow: "0 8px 30px -12px rgba(0,0,0,.35)", display: "block" }} />
        )}
      </div>
    </div>
  );
}

export default function SparePartsPage() {
  const [order, setOrder] = useState(null);   // which kind of link to try first, and then the other one
  const [step, setStep] = useState(0);
  useEffect(() => {
    let hasP = false;
    try { hasP = !!new URLSearchParams(window.location.search).get("p"); } catch (_) { /* ignore */ }
    setOrder(hasP ? ["report", "logistics"] : ["logistics", "report"]);
  }, []);
  if (!order) return null;
  const next = () => setStep((n) => n + 1);
  if (step >= order.length) {
    return (
      <div style={{ background: "#f6f4f1", minHeight: "100vh", fontFamily: "Inter,system-ui,Segoe UI,Roboto,sans-serif", padding: 30, textAlign: "center", color: "#1c1917" }}>
        <div style={{ letterSpacing: ".28em", fontSize: 12, fontWeight: 600, color: "#78716c" }}>AUTO PRO MAX</div>
        <h1 style={{ fontSize: 24, margin: "10px 0" }}>This link could not be found</h1>
        <p style={{ color: "#78716c" }}>The request or report may have been removed, or the link is incomplete. Ask the workshop to send it again.</p>
      </div>
    );
  }
  return order[step] === "report" ? <ReportView key="r" onMissing={next} /> : <LogisticsView key="l" onMissing={next} />;
}