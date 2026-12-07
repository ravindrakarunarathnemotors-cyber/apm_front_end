"use client";

// Dismissible alert cards at the top right for the Inventory users: "New spare part request" (Drying Area).
// Mount it ONCE in the admin layout (so it shows on every page):   <StoresRequestToast />
// It polls every 8 seconds. Only users whose role has the Inventory page get anything (the server decides). Clicking a card opens the job's spare part order.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@iconify/react";
import { useGetStoresAlertsQuery } from "./storesAlertApi";

const KEY = "storesAlertLastId";

export default function StoresRequestToast() {
  const router = useRouter();
  const [after, setAfter] = useState(null);          // null until the first answer (the first answer only sets the starting point: old events are not shown again)
  const [cards, setCards] = useState([]);
  const started = useRef(false);

  useEffect(() => {
    try { const v = Number(window.localStorage.getItem(KEY)); if (Number.isInteger(v) && v > 0) setAfter(v); } catch (_) { /* ignore */ }
  }, []);

  const [denied, setDenied] = useState(false);   // the server says this user has no Inventory access: stop asking
  const { data } = useGetStoresAlertsQuery(after, { pollingInterval: denied ? 0 : 8000, skip: denied, refetchOnFocus: !denied, refetchOnReconnect: !denied });

  useEffect(() => {
    if (!data) return;
    if (data.allowed === false) { setDenied(true); return; }
    if (after === null && !started.current) {          // first run on this browser: start from now
      started.current = true;
      setAfter(data.last || 0);
      try { window.localStorage.setItem(KEY, String(data.last || 0)); } catch (_) { /* ignore */ }
      return;
    }
    if (data.items?.length) {
      setCards((p) => [...p, ...data.items.filter((x) => !p.some((c) => c.id === x.id))].slice(-6));
      const top = data.items[data.items.length - 1].id;
      setAfter(top);
      try { window.localStorage.setItem(KEY, String(top)); } catch (_) { /* ignore */ }
    }
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = (id) => setCards((p) => p.filter((c) => c.id !== id));
  const open = (c) => { close(c.id); router.push(`/inventory?tab=jobcards&sub=orders&job=${c.jobId}`); };
  if (cards.length === 0) return null;

  return (
    <div style={{ position: "fixed", top: 76, right: 16, zIndex: 2000, display: "flex", flexDirection: "column", gap: 10, width: "min(360px, calc(100vw - 32px))" }} aria-live="polite">
      {cards.map((c) => (
        <div key={c.id} role="alert" style={{ background: "#f97316", color: "#111", border: "1px solid #ea580c", borderRadius: 14, boxShadow: "0 12px 28px rgba(194,65,12,.4)", padding: "12px 14px", display: "flex", gap: 12, alignItems: "flex-start" }}>
          <span style={{ flex: "0 0 36px", width: 36, height: 36, borderRadius: "50%", background: "rgba(0,0,0,.14)", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
            <Icon icon="mdi:package-variant" width="20" height="20" />
          </span>
          <button type="button" onClick={() => open(c)} style={{ flex: "1 1 auto", minWidth: 0, background: "transparent", border: 0, color: "inherit", textAlign: "left", padding: 0 }}>
            <div style={{ fontWeight: 800 }}>{c.updated ? "Spare part request updated" : "New spare part request"}</div>
            <div style={{ fontSize: ".85rem", color: "#111" }}>{c.regNo} ({c.jobNo})</div>
            <div style={{ fontSize: ".85rem", color: "#1f1307", overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical" }}>{c.body}</div>
            <div style={{ fontSize: ".78rem", marginTop: 4, textDecoration: "underline" }}>Open the order</div>
          </button>
          <button type="button" onClick={() => close(c.id)} aria-label="Dismiss" style={{ flex: "0 0 auto", width: 30, height: 30, borderRadius: "50%", border: 0, background: "rgba(0,0,0,.14)", color: "#111", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
            <Icon icon="mdi:close" width="16" height="16" />
          </button>
        </div>
      ))}
    </div>
  );
}