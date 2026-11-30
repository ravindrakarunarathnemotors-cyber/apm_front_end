"use client";

// Bay station (one bay)   ->   src\app\(admin)\bay-station\page.jsx   (route /bay-station)
// Runs on the laptop at ONE bay. The shared parts are in BayStationCore.jsx (same folder). The 3-bay screen is the page /bay-board.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@iconify/react";
import { BayPanel, CSS, BAY_KEY, clock, mins, useShell } from "./BayStationCore";
import { useGetMyBayQuery, useGetBayStationBaysQuery } from "../crm/components/bayStationApi";

export default function BayStationPage() {
  const [bayId, setBayId] = useState(null);
  const [ready, setReady] = useState(false);
  const router = useRouter();
  const { now, soundOn, full, toggleSound, toggleFull } = useShell();
  // the bay: ?bay=<id>, else the one this laptop used last
  useEffect(() => {
    let id = null;
    try { id = new URLSearchParams(window.location.search).get("bay") || window.localStorage.getItem(BAY_KEY); } catch (_) { /* ignore */ }
    if (id && /^\d+$/.test(id)) setBayId(Number(id));
    setReady(true);
  }, []);
  const pick = (id) => { setBayId(id || null); try { if (id) window.localStorage.setItem(BAY_KEY, String(id)); } catch (_) { /* ignore */ } };

  // a user tied to one bay (User Management) always gets that bay: no picker, nothing else can be opened
  const { data: mine, isLoading: mineLoading } = useGetMyBayQuery();
  const lockedBay = mine?.bayId || null;
  useEffect(() => { if (lockedBay) setBayId(lockedBay); }, [lockedBay]);
  const { data: bays = [] } = useGetBayStationBaysQuery(undefined, { skip: !!lockedBay });

  const tools = (
    <div className="bs-tools">
      {!lockedBay && <button type="button" className="bs-tool" onClick={() => router.push("/bay-board")} title="Open the 3-bay screen" aria-label="Bays board"><Icon icon="mdi:view-column-outline" width="22" height="22" /></button>}
      <button type="button" className="bs-tool" onClick={toggleSound} title={soundOn ? "New-job sound is on" : "New-job sound is off"} aria-label="Sound"><Icon icon={soundOn ? "mdi:volume-high" : "mdi:volume-off"} width="22" height="22" /></button>
      <button type="button" className="bs-tool" onClick={toggleFull} title={full ? "Exit full screen" : "Full screen"} aria-label="Full screen"><Icon icon={full ? "mdi:fullscreen-exit" : "mdi:fullscreen"} width="22" height="22" /></button>
      <button type="button" className="bs-tool" onClick={() => router.push("/welcome_to_client")} title="Leave the bay station" aria-label="Leave the bay station"><Icon icon="mdi:logout-variant" width="20" height="20" /></button>
    </div>
  );
  const clockEl = <div className="bs-clock"><b>{clock(new Date(now))}</b><span>{new Date(now).toLocaleDateString("en-GB", { weekday: "long", day: "2-digit", month: "short", year: "numeric" })}</span></div>;

  const singleTop = (data) => {
    const c = data?.current, queue = data?.queue || [], today = data?.today || {};
    return (
      <header className="bs-top">
        <span className="bs-bayic"><Icon icon="mdi:garage-variant" width="30" height="30" /></span>
        <div>
          <div className="bs-bayname">{data?.bay?.name || "Bay station"}</div>
          <div className="bs-dept">{data?.bay ? `${data.bay.departmentName} · Bay station` : "Select this laptop's bay"}</div>
        </div>
        {data?.bay && <span className={`bs-state ${c ? "busy" : "free"}`}><span className="bs-dot" /> {c ? "Vehicle in bay" : "Bay is free"}</span>}
        {lockedBay ? <span className="bs-lock" title="This login is tied to this bay"><Icon icon="mdi:lock-outline" width="16" height="16" /> Your bay</span> : (
        <select className="bs-pick" value={bayId || ""} onChange={(e) => pick(Number(e.target.value))} aria-label="Bay">
          <option value="">Select bay</option>
          {bays.filter((b) => b.isActive).map((b) => <option key={b.id} value={b.id}>{b.departmentName} · {b.name}</option>)}
        </select>)}
        {data?.bay && (
          <div className="bs-hstats">
            <div title="Jobs finished in this bay today"><Icon icon="mdi:check-circle-outline" width="20" height="20" style={{ color: "#4ade80" }} /><b>{today.done ?? 0}</b><span>done</span></div>
            <div title="Average time worked per finished job"><Icon icon="mdi:timer-outline" width="20" height="20" style={{ color: "#9ca3af" }} /><b>{today.done ? mins(today.avgMinutes || 0) : "-"}</b><span>avg/job</span></div>
            <div title="Jobs waiting in the queue"><Icon icon="mdi:clipboard-clock-outline" width="20" height="20" style={{ color: "#fbbf24" }} /><b>{queue.length}</b><span>queue</span></div>
          </div>
        )}
        {tools}
        {clockEl}
      </header>
    );
  };

  return (
    <div className="bs">
      <style>{CSS}</style>
      <BayPanel bayId={bayId} now={now} soundOn={soundOn} wait={!ready || mineLoading} top={singleTop} />
    </div>
  );
}