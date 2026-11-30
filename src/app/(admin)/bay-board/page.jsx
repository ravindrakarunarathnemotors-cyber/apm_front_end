"use client";

// Bays board (three bays on one screen)   ->   src\app\(admin)\bay-board\page.jsx   (route /bay-board)
// Every column is a full bay screen (Start / Hold / Finish, repairs, spare parts...). Pick the bay of each column in its ribbon;
// the choice is remembered on this laptop. Needs ..\bay-station\BayStationCore.jsx.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@iconify/react";
import { BayPanel, CSS, BAY_KEY, clock, useShell } from "../bay-station/BayStationCore";
import { useGetMyBayQuery, useGetBayStationBaysQuery } from "../crm/components/bayStationApi";

const BOARD_KEY = "bayStationBoardBays";

export default function BayBoardPage() {
  const router = useRouter();
  const { now, soundOn, full, toggleSound, toggleFull } = useShell();
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(true); }, []);
  // a login tied to one bay has no use for this page
  const { data: mine, isLoading: mineLoading } = useGetMyBayQuery();
  const lockedBay = mine?.bayId || null;
  useEffect(() => { if (lockedBay) router.replace("/bay-station"); }, [lockedBay]); // eslint-disable-line react-hooks/exhaustive-deps
  const { data: bays = [] } = useGetBayStationBaysQuery(undefined, { skip: !!lockedBay });
  const activeBays = bays.filter((b) => b.isActive);

  // the three bays (remembered on this laptop; the first time: the bay of the single screen and its neighbours)
  const [boardIds, setBoardIds] = useState([null, null, null]);
  useEffect(() => {
    if (activeBays.length === 0) return;
    let saved = [], last = null;
    try { saved = JSON.parse(window.localStorage.getItem(BOARD_KEY) || "[]"); last = Number(window.localStorage.getItem(BAY_KEY)) || null; } catch (_) { /* ignore */ }
    saved = saved.filter((id) => activeBays.some((b) => b.id === id));
    if (saved.length === 0) {
      const cur = activeBays.find((b) => b.id === last);
      const same = cur ? activeBays.filter((b) => b.departmentId === cur.departmentId) : activeBays;
      saved = (same.length ? same : activeBays).slice(0, 3).map((b) => b.id);
    }
    setBoardIds([...saved, null, null, null].slice(0, 3));
  }, [activeBays.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const pickBoard = (i, id) => setBoardIds((a) => { const n = a.map((x, k) => (k === i ? id : x)); try { window.localStorage.setItem(BOARD_KEY, JSON.stringify(n.filter(Boolean))); } catch (_) { /* ignore */ } return n; });

  // ribbon on top of a board column
  const ribbon = (i) => (data) => {
    const c = data?.current, queue = data?.queue || [], today = data?.today || {};
    return (
      <div className="bs-rib">
        <select className="bs-rib-pick" value={boardIds[i] || ""} onChange={(e) => pickBoard(i, Number(e.target.value) || null)} aria-label="Bay">
          <option value="">Select bay</option>
          {activeBays.map((b) => <option key={b.id} value={b.id}>{b.departmentName} · {b.name}</option>)}
        </select>
        {data?.bay && (
          <div className="bs-rib-row">
            <span className={`bs-rib-st ${c ? "busy" : "free"}`}><span className="bs-rib-dot" />{c ? "Vehicle in bay" : "Bay is free"}</span>
            <span className="bs-rib-n" title="Finished today"><Icon icon="mdi:check-circle-outline" width="15" height="15" /> {today.done ?? 0}</span>
            <span className="bs-rib-n" title="Jobs in the queue"><Icon icon="mdi:clipboard-clock-outline" width="15" height="15" /> {queue.length}</span>
          </div>
        )}
      </div>
    );
  };


  return (
    <div className="bs">
      <style>{CSS}</style>
      <header className="bs-top">
        <span className="bs-bayic"><Icon icon="mdi:view-column-outline" width="30" height="30" /></span>
        <div><div className="bs-bayname">Bays board</div><div className="bs-dept">Pick the bay of every column</div></div>
        <div className="ms-auto d-flex align-items-center gap-2">
          <div className="bs-tools">
            <button type="button" className="bs-tool" onClick={() => router.push("/bay-station")} title="One bay screen" aria-label="One bay"><Icon icon="mdi:view-agenda-outline" width="22" height="22" /></button>
            <button type="button" className="bs-tool" onClick={toggleSound} title={soundOn ? "New-job sound is on" : "New-job sound is off"} aria-label="Sound"><Icon icon={soundOn ? "mdi:volume-high" : "mdi:volume-off"} width="22" height="22" /></button>
            <button type="button" className="bs-tool" onClick={toggleFull} title={full ? "Exit full screen" : "Full screen"} aria-label="Full screen"><Icon icon={full ? "mdi:fullscreen-exit" : "mdi:fullscreen"} width="22" height="22" /></button>
            <button type="button" className="bs-tool" onClick={() => router.push("/welcome_to_client")} title="Leave the bay station" aria-label="Leave the bay station"><Icon icon="mdi:logout-variant" width="20" height="20" /></button>
          </div>
          <div className="bs-clock"><b>{clock(new Date(now))}</b><span>{new Date(now).toLocaleDateString("en-GB", { weekday: "long", day: "2-digit", month: "short", year: "numeric" })}</span></div>
        </div>
      </header>
      <div className="bs-boardgrid">
        {[0, 1, 2].map((i) => <BayPanel key={i} compact bayId={boardIds[i]} now={now} soundOn={soundOn} wait={!ready || mineLoading || !!lockedBay} top={ribbon(i)} />)}
      </div>
    </div>
  );
}