"use client";

import { useEffect, useRef, useState } from "react";
import { Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import { useLazySearchCustomersQuery } from "@/store/features/apiSlice";

// Search by mobile / name / NIC / vehicle number and show matching customers in a dropdown.
// Calls onSelect(customer) when the user picks one.
export default function CustomerSearch({ onSelect }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(null);
  const boxRef = useRef(null);

  // Real search: GET /api/customers/search?q=...  (name / NIC / mobile / vehicle number)
  const [triggerSearch] = useLazySearchCustomersQuery();

  // Debounced search (300ms)
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setOpen(false);
      return;
    }

    let cancelled = false;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        // always fetch fresh data, so category / approval status changes are never stale
        const data = await triggerSearch(q).unwrap();
        if (!cancelled) {
          setResults(data);
          setOpen(true);
        }
      } catch (err) {
        console.error(err);
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query]);

  // Close the dropdown when clicking outside
  useEffect(() => {
    const onDown = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const pick = (c) => {
    onSelect(c);
    setLoaded(c);
    setQuery("");
    setResults([]);
    setOpen(false);
  };

  return (
    <div ref={boxRef} className="cs-box position-relative">
      <style>{`
        .cs-box { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 18px 22px; margin-bottom: 18px; box-shadow: 0 1px 2px rgba(15,23,42,.04); }
        .cs-head { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
        .cs-head-ic { width: 34px; height: 34px; border-radius: 10px; background: #0f172a; color: #fff; display: grid; place-items: center; flex: none; }
        .cs-head b { font-size: 1.02rem; color: #0f172a; } .cs-head small { color: #94a3b8; font-size: .8rem; margin-left: 4px; }
        .cs-field { position: relative; display: flex; align-items: center; height: 48px; border: 1px solid #cbd5e1; border-radius: 10px; background: #fff; }
        .cs-field:focus-within { border-color: #0f172a; box-shadow: 0 0 0 3px rgba(15,23,42,.12); }
        .cs-field > .cs-lead { padding: 0 12px 0 14px; color: #64748b; display: grid; place-items: center; }
        .cs-field input.cs-input { flex: 1 1 auto; min-width: 0; height: 100%; border: 0; outline: 0; background: transparent; font-size: 1rem; color: #0f172a; padding: 0 4px; }
        .cs-input::placeholder { color: #94a3b8; opacity: 1; }
        .cs-tail { padding: 0 14px; display: grid; place-items: center; color: #64748b; cursor: pointer; background: transparent; border: 0; height: 100%; }
        .cs-pop { position: absolute; left: 22px; width: min(calc(100% - 44px), 820px); z-index: 1050; max-height: 360px; overflow-y: auto; margin-top: 6px; background: #fff; border: 1px solid #cbd5e1; border-radius: 14px; box-shadow: 0 18px 40px -12px rgba(15,23,42,.35); padding: 6px; }
        .cs-row { display: grid; grid-template-columns: 42px minmax(0, 1.1fr) minmax(0, 1fr) 18px; align-items: center; column-gap: 14px; padding: 10px 12px; border-bottom: 1px solid #f1f5f9; border-radius: 10px; cursor: pointer; transition: background .12s; }
        .cs-row:last-child { border-bottom: 0; } .cs-vehs { display: flex; flex-wrap: wrap; gap: 4px; justify-content: flex-end; } .cs-row:hover { background: #f1f5f9; }
        .cs-av { width: 42px; height: 42px; border-radius: 12px; background: #0f172a; color: #fff; display: grid; place-items: center; font-weight: 700; font-size: 1.05rem; flex: none; }
        .cs-name { font-weight: 700; color: #0f172a; font-size: 1rem; }
        .cs-chip { display: inline-block; border-radius: 999px; padding: 1px 10px; font-size: .72rem; font-weight: 600; background: #0f172a; color: #fff; }
        .cs-chip.soft { background: #e2e8f0; color: #334155; }
        .cs-meta { display: flex; flex-wrap: wrap; gap: 2px 14px; margin-top: 3px; color: #64748b; font-size: .82rem; } .cs-meta span { display: inline-flex; align-items: center; gap: 4px; }
        .cs-plate { display: inline-block; font-weight: 700; font-size: .76rem; letter-spacing: .05em; padding: 1px 8px; border-radius: 6px; background: #fef9c3; color: #0f172a; border: 1px solid #0f172a; }
        .cs-empty { padding: 18px; text-align: center; color: #64748b; font-size: .9rem; }
        .cs-ok { display: flex; align-items: flex-start; gap: 8px; margin-top: 12px; padding: 10px 14px; border-radius: 10px; background: #f1f5f9; color: #334155; font-size: .86rem; }
        @media (max-width: 767px) { .cs-row { grid-template-columns: 42px minmax(0, 1fr) 18px; } .cs-vehs { grid-column: 2 / 3; grid-row: 2; justify-content: flex-start; margin-top: 6px; } }
        @media (max-width: 575px) { .cs-box { padding: 14px; } .cs-pop { left: 14px; width: calc(100% - 28px); } }
      `}</style>
      <div className="cs-head">
        <span className="cs-head-ic"><Icon icon="mdi:account-search-outline" width="19" height="19" /></span>
        <div><b>Existing customer?</b><small className="d-none d-sm-inline">Search and the form fills itself</small></div>
      </div>

      <div className="cs-field">
        <span className="cs-lead"><Icon icon="mdi:magnify" width="22" height="22" /></span>
        <input
          className="cs-input"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => results.length > 0 && setOpen(true)}
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
          placeholder="Mobile number, customer name, NIC or vehicle number"
          autoComplete="off"
        />
        {loading && <span className="cs-tail" style={{ cursor: "default" }}><Spinner animation="border" size="sm" /></span>}
        {!loading && query && <button type="button" className="cs-tail" onClick={() => setQuery("")} aria-label="Clear search"><Icon icon="mdi:close" width="18" height="18" /></button>}
      </div>

      {open && (
        <div className="cs-pop">
          {results.length === 0 ? (
            <div className="cs-empty"><Icon icon="mdi:account-search-outline" width="22" height="22" /> No customers found</div>
          ) : (
            results.map((c) => (
              <div key={c.customerId} className="cs-row" onClick={() => pick(c)}>
                <span className="cs-av">{(c.customerName || "?").trim().charAt(0).toUpperCase()}</span>
                <div style={{ minWidth: 0 }}>
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <span className="cs-name">{c.customerName}</span>
                    <span className="cs-chip">{c.customerId}</span>
                    {c.categoryName && <span className="cs-chip soft">{c.categoryName}</span>}
                  </div>
                  <div className="cs-meta">
                    {c.contactNumber && <span><Icon icon="mdi:phone-outline" width="15" height="15" /> {c.contactNumber}</span>}
                    {c.nic && <span><Icon icon="mdi:card-account-details-outline" width="15" height="15" /> {c.nic}</span>}
                    {c.ownReferralCode && <span><Icon icon="mdi:gift-outline" width="15" height="15" /> {c.ownReferralCode}</span>}
                    {c.loyaltyPoints > 0 && <span><Icon icon="mdi:star-circle-outline" width="15" height="15" /> {c.loyaltyPoints} pts</span>}
                  </div>
                </div>
                <div className="cs-vehs">
                  {(c.vehicles || []).map((v) => <span key={v.regNo} className="cs-plate">{v.regNo}</span>)}
                </div>
                <Icon icon="mdi:chevron-right" width="22" height="22" style={{ color: "#94a3b8" }} />
              </div>
            ))
          )}
        </div>
      )}

      {loaded && (
        <div className="cs-ok">
          <Icon icon="mdi:check-circle-outline" width="18" height="18" style={{ flex: "none", marginTop: 1 }} />
          <span>
            Loaded <strong>{loaded.customerName}</strong> ({loaded.customerId}). Details have been auto-filled and can still be edited.
            {loaded.vehicles?.length > 0 && ` ${loaded.vehicles.length} saved vehicle(s) can be selected in the next step.`}
          </span>
        </div>
      )}
    </div>
  );
}