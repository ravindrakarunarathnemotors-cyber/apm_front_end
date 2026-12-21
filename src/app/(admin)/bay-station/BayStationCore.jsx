"use client";

// Shared by the two bay pages:  src\app\(admin)\bay-station\BayStationCore.jsx   (NOT a page)
//   /bay-station  = one bay (page.jsx)      /bay-board = three bays side by side (..\bay-board\page.jsx)
// Runs on the laptop at ONE bay: the job working in the bay now + the queue of jobs allocated to this bay.
// Open it once with  /bay-station?bay=<bay id>  (or pick the bay in the top bar); the laptop remembers the bay.
import { useEffect, useRef, useState } from "react";
import { Spinner } from "react-bootstrap";
import Swal from "sweetalert2";
import { Icon } from "@iconify/react";
import JobDetailsModal from "../crm/components/JobDetailsModal";
import VehicleJobCheckModal from "../crm/components/VehicleJobCheckModal";   // Wash: Vehicle Job Inspection (done when the washer presses Start)
import TeamInspectionModal from "../crm/components/TeamInspectionModal";   // Mechanical: Team Self-Inspection (done when Work finished is pressed)
import WashTeamInspectionModal from "../crm/components/WashTeamInspectionModal";   // Wash: Team Self-Inspection (done when the washer presses Work finished)
import InternalInspectionModal from "../crm/components/InternalInspectionModal";   // Internal Inspection - 1 (the stage after Customer Approval)   // src/app/(admin)/crm/components/JobDetailsModal.jsx
import { useGetMyBayQuery, useMarkRepairDoneMutation, useMarkPartUsedMutation, useRemindStoresMutation, useHoldBayJobMutation, useResumeBayJobMutation, useFinishBayJobMutation, useGetBayStationBaysQuery, useGetBayStationQuery, useStartBayJobMutation } from "../crm/components/bayStationApi";   // src/app/(admin)/crm/components/bayStationApi.js

const KEY = "bayStationBay";
const since = (iso, now) => {
  const s = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
};
// time really worked: since the start, without the time the job was on hold
const worked = (c, now) => { const base = new Date(c.startedAt).getTime() + (Number(c.heldSeconds) || 0) * 1000; return new Date(base).toISOString(); };
// has the stock room given this part? (issued - returned = with the technician now)
const gotQty = (p) => Math.max(0, (Number(p.issued) || 0) - (Number(p.returned) || 0));
// spare parts of the job WITHOUT the ones added in the Extra Job Scope window (those are listed in the Extra Job card)
const mainSpares = (c) => { const ids = new Set((c.extraWork?.parts || []).map((x) => x.id)); return (c.spares || []).filter((p) => !ids.has(p.id)); };
const issueBadge = (p) => {
  const got = gotQty(p);
  if (p.byCustomer) return <span className="bs-stock cust"><Icon icon="mdi:account-check-outline" width="13" height="13" /> Customer's part</span>;   // brought by the customer: nothing to issue
  if (got >= p.qty) return <span className="bs-stock in"><Icon icon="mdi:check-circle" width="13" height="13" /> Issued</span>;
  if (got > 0) return <span className="bs-stock part">Issued {got} of {p.qty}</span>;
  if ((Number(p.reserved) || 0) > 0) return <span className="bs-stock res">Reserved · collect from stores</span>;
  if (p.stock === "OUT_OF_STOCK") return <span className="bs-stock out">Out of stock</span>;
  return <span className="bs-stock none">Not issued yet</span>;
};
// two-tone chime (Web Audio, no sound file). Browsers only allow sound after the first click / key press on the page.
let audioCtx = null;
const getCtx = () => { try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); return audioCtx; } catch (_) { return null; } };
const chime = () => {
  const ctx = getCtx(); if (!ctx) return;
  const go = () => [[880, 0], [1175, 0.22], [880, 0.5], [1175, 0.72]].forEach(([f, t]) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), at = ctx.currentTime + t;
    o.type = "sine"; o.frequency.value = f; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.35, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
    o.connect(g); g.connect(ctx.destination); o.start(at); o.stop(at + 0.32);
  });
  if (ctx.state === "suspended") ctx.resume().then(go).catch(() => {}); else go();
};
const HOLD_REASONS = ["Waiting for spare parts", "Waiting for customer approval", "Waiting for another team", "Lunch / break", "Other"];
const estText = (n) => { const m = Math.max(0, Math.round(n)), d = Math.floor(m / 480), h = Math.floor((m % 480) / 60), r = m % 60; return [d ? `${d} Day${d === 1 ? "" : "s"}` : "", h ? `${h} Hrs` : "", r ? `${r} Min` : ""].filter(Boolean).join(" ") || "-"; };
const mins = (n) => (n >= 60 ? `${Math.floor(n / 60)}h ${String(n % 60).padStart(2, "0")}m` : `${n}m`);
const clock = (d) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

export const BAY_KEY = KEY;
export { clock, mins };
// clock, sound (chime unlock + on/off) and full screen, shared by both pages
export function useShell() {
  const [now, setNow] = useState(Date.now());
  const [soundOn, setSoundOn] = useState(true);
  const [full, setFull] = useState(false);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { try { setSoundOn(window.localStorage.getItem("bayStationSound") !== "off"); } catch (_) { /* ignore */ } }, []);
  // the first click / key press unlocks the sound (browser rule)
  useEffect(() => {
    const unlock = () => { const c = getCtx(); if (c?.state === "suspended") c.resume().catch(() => {}); };
    window.addEventListener("pointerdown", unlock); window.addEventListener("keydown", unlock);
    return () => { window.removeEventListener("pointerdown", unlock); window.removeEventListener("keydown", unlock); };
  }, []);
  const toggleSound = () => { const v = !soundOn; setSoundOn(v); try { window.localStorage.setItem("bayStationSound", v ? "on" : "off"); } catch (_) { /* ignore */ } if (v) chime(); };
  useEffect(() => { const f = () => setFull(!!document.fullscreenElement); document.addEventListener("fullscreenchange", f); return () => document.removeEventListener("fullscreenchange", f); }, []);
  const toggleFull = () => { try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); } catch (_) { /* ignore */ } };
  return { now, soundOn, full, toggleSound, toggleFull };
}

// One bay: the job working now, its queue, all the buttons. Used once (single bay laptop) or three times side by side (bays board).
// "top(data)" gives the header of this bay (the page makes it: the full top bar for one bay, a ribbon for a board column).
export function BayPanel({ bayId, now, soundOn, compact, wait, top }) {
  const [detailId, setDetailId] = useState(null);
  const [busy, setBusy] = useState(null);
  const panelRef = useRef(null);                            // the bay column (Bays board): the inspection window opens inside it
  const [checkJob, setCheckJob] = useState(null);            // Wash: job whose Vehicle Job Inspection window is open (Start pressed)
  const [teamInspJob, setTeamInspJob] = useState(null);    // Mechanical: job whose Team Self-Inspection window is open
  const [teamJob, setTeamJob] = useState(null);            // Wash: job whose Team Self-Inspection window is open (Work finished pressed)
  const [inspJob, setInspJob] = useState(null);              // job whose Internal Inspection - 1 window is open (Start pressed)
  const [alerts, setAlerts] = useState([]);                 // "new job for this bay" cards (top right)
  const seen = useRef({ bay: null, ids: new Set() });
  const apprSeen = useRef(new Map());                          // job id -> approved? (to see the moment the customer approves)
  const partsSeen = useRef({ jobId: null, map: new Map() });
  const extraSeen = useRef({ jobId: null, ids: new Set() });   // the extra work (approved in the Extra Job Scope window) the screen already knows   // part id -> quantity with the technician
  const { data, isLoading, isError, refetch } = useGetBayStationQuery(bayId, { skip: !bayId, pollingInterval: 5000, refetchOnFocus: true, refetchOnReconnect: true });
  const [startJob] = useStartBayJobMutation();
  const [finishJob] = useFinishBayJobMutation();
  const [holdJob] = useHoldBayJobMutation();
  const [remind] = useRemindStoresMutation();
  const [markRepair] = useMarkRepairDoneMutation();
  const [markPart] = useMarkPartUsedMutation();
  const [resumeJob] = useResumeBayJobMutation();

  // Bays board: the pop-ups (Start this job? etc.) open inside THIS bay's column only
  const swal = (opts) => {
    if (!compact || !panelRef.current) return Swal.fire(opts);
    panelRef.current.scrollTo?.({ top: 0 });
    return Swal.fire({ ...opts, target: panelRef.current, heightAuto: false, scrollbarPadding: false });
  };
  const fail = (ex, fb) => swal({ title: "Error", text: ex?.data?.message || fb, icon: "error", confirmButtonColor: "#111" });
  const doStart = async (q) => {
    setBusy(q.jobId);
    try { await startJob(q.jobId).unwrap(); } catch (ex) { fail(ex, "Could not start the job."); } finally { setBusy(null); }
  };
  const start = async (q) => {
    if (q.approved === false) { swal({ title: q.waitingFor === "start" ? "Job not started yet" : q.waitingFor === "activation" ? "Waiting for Job Activation" : "Waiting for customer approval", text: q.waitingFor === "start" ? "This job can start in the bay after \"Yes, start the job\" is confirmed in the Customer Concern recording." : q.waitingFor === "activation" ? "This job can start after the consultant completes the Job Activation stage." : "This job can start after the Customer Approval stage is completed.", icon: "info", confirmButtonColor: "#111" }); return; }
    const next = (data?.queue || []).find((x) => x.approved !== false);   // the first job that is allowed to start
    const skip = next && next.jobId !== q.jobId;   // not the first job of the queue
    const ok = await swal(skip
      ? { title: "Not the next job in the queue", html: `<b>${next.regNo}</b> · ${next.customerName} is next in the queue.<br/>Do you really want to start <b>${q.regNo}</b> · ${q.customerName} first?`, icon: "warning", showCancelButton: true, confirmButtonText: "Yes, start this one", cancelButtonText: "No", confirmButtonColor: "#111" }
      : { title: "Start this job?", html: `<b>${q.regNo}</b> · ${q.customerName}<br/>It starts working in ${data?.bay?.name || "this bay"} now.`, icon: "question", showCancelButton: true, confirmButtonText: "Start work", confirmButtonColor: "#111" });
    if (!ok.isConfirmed) return;
    if (q.needsJobCheck) { panelRef.current?.scrollTo?.({ top: 0 }); setCheckJob(q); return; }   // Wash: Vehicle Job Inspection first; the work starts when it is completed
    if (q.needsInspection) { setInspJob(q); return; }   // Internal Inspection - 1 first; the work starts when it is completed (see onSaved below)
    await doStart(q);
  };
  const remindStores = async (c) => {
    const ok = await swal({ title: "Remind the stores?", html: `A push notification goes to the stores (Inventory users): the spare parts of <b>${c.regNo}</b> are not issued yet.`, icon: "question", showCancelButton: true, confirmButtonText: "Send reminder", confirmButtonColor: "#111" });
    if (!ok.isConfirmed) return;
    setBusy(`r${c.jobId}`);
    try { const r = await remind(c.jobId).unwrap(); swal({ title: "Reminder sent", text: r.message, icon: "success", confirmButtonColor: "#111" }); }
    catch (ex) { fail(ex, "Could not send the reminder."); } finally { setBusy(null); }
  };
  const hold = async (c) => {
    const r = await swal({
      title: "Put this job on hold?", icon: "question", showCancelButton: true, confirmButtonText: "Put on hold", confirmButtonColor: "#111",
      html: `<b>${c.regNo}</b> · ${c.customerName}<br/>The bay becomes free for another job. You can resume this job later.`,
      input: "select", inputOptions: Object.fromEntries(HOLD_REASONS.map((x) => [x, x])), inputPlaceholder: "Select the reason",
      inputValidator: (v) => (v ? undefined : "Select a reason"),
    });
    if (!r.isConfirmed) return;
    let reason = r.value;
    if (reason === "Other") {
      const o = await swal({ title: "Reason", input: "text", inputPlaceholder: "Type the reason", showCancelButton: true, confirmButtonText: "Put on hold", confirmButtonColor: "#111", inputValidator: (v) => (String(v || "").trim() ? undefined : "Type the reason") });
      if (!o.isConfirmed) return;
      reason = String(o.value).trim();
    }
    setBusy(c.jobId);
    try { await holdJob({ jobId: c.jobId, reason }).unwrap(); } catch (ex) { fail(ex, "Could not put the job on hold."); } finally { setBusy(null); }
  };
  const resume = async (h) => {
    const ok = await swal({ title: "Resume this job?", html: `<b>${h.regNo}</b> · ${h.customerName}<br/>It works in ${data?.bay?.name || "this bay"} again.`, icon: "question", showCancelButton: true, confirmButtonText: "Resume work", confirmButtonColor: "#111" });
    if (!ok.isConfirmed) return;
    setBusy(h.jobId);
    try { await resumeJob(h.jobId).unwrap(); } catch (ex) { fail(ex, "Could not resume the job."); } finally { setBusy(null); }
  };
  const toggleRepair = async (c, r) => {
    setBusy(`rp${r.id}`);
    try { await markRepair({ jobId: c.jobId, itemId: r.id, done: !r.done }).unwrap(); } catch (ex) { fail(ex, "Could not save."); } finally { setBusy(null); }
  };
  const setUsed = async (c, p, used) => {
    setBusy(`pt${p.id}`);
    try { await markPart({ jobId: c.jobId, partId: p.id, used }).unwrap(); } catch (ex) { fail(ex, "Could not save."); } finally { setBusy(null); }
  };
  const finish = async (c) => {
    const unmarked = (c.spares || []).filter((p) => gotQty(p) > 0 && p.used == null).length;
    if (unmarked > 0) { swal({ title: "Spare parts not marked", text: `Mark the ${unmarked} issued spare part${unmarked === 1 ? "" : "s"} as Used or Not used first.`, icon: "warning", confirmButtonColor: "#111" }); return; }
    const undone = (c.repairs || []).filter((r) => !r.done).length;
    if (undone > 0) {
      const w = await swal({ title: `${undone} repair job${undone === 1 ? " is" : "s are"} not marked done`, text: "Do you still want to finish the work in this bay?", icon: "warning", showCancelButton: true, confirmButtonText: "Yes, continue", cancelButtonText: "No, go back", confirmButtonColor: "#111" });
      if (!w.isConfirmed) return;
    }
    if (c.needsTeamInsp) {   // Mechanical: Team Self-Inspection first; the work is finished when it is completed
      const ti = await swal({ title: "Team Self-Inspection", html: `<b>${c.regNo}</b> · ${c.customerName}<br/>Complete the Team Self-Inspection to finish the work.`, icon: "info", showCancelButton: true, confirmButtonText: "Open Team Self-Inspection", confirmButtonColor: "#111" });
      if (!ti.isConfirmed) return;
      panelRef.current?.scrollTo?.({ top: 0 });
      setTeamInspJob(c);
      return;
    }
    if (c.needsTeamCheck) {   // Wash: Team Self-Inspection first; the work is finished when it is completed (see onSaved below)
      const ti = await swal({ title: "Team Self-Inspection", html: `<b>${c.regNo}</b> · ${c.customerName}<br/>Complete the Team Self-Inspection to finish the work.`, icon: "info", showCancelButton: true, confirmButtonText: "Open Team Self-Inspection", confirmButtonColor: "#111" });
      if (!ti.isConfirmed) return;
      panelRef.current?.scrollTo?.({ top: 0 });
      setTeamJob(c);
      return;
    }
    const ok = await swal({ title: "Work finished?", html: `<b>${c.regNo}</b> · ${c.customerName}<br/>The bay becomes free.`, icon: "question", showCancelButton: true, confirmButtonText: "Yes, finished", confirmButtonColor: "#111" });
    if (!ok.isConfirmed) return;
    await doFinish(c);
  };
  const doFinish = async (c) => {
    setBusy(c.jobId);
    try { await finishJob(c.jobId).unwrap(); } catch (ex) { fail(ex, "Could not finish the job."); } finally { setBusy(null); }
  };

  // a job that appears in the queue after the first load = a new job for this bay -> card + sound
  useEffect(() => {
    if (!data || !bayId) return;
    const all = [...(data.queue || []), ...(data.held || []), ...(data.current ? [data.current] : [])];
    const sv = seen.current;
    if (sv.bay !== bayId) { sv.bay = bayId; sv.ids = new Set(all.map((x) => x.jobId)); apprSeen.current = new Map((data.queue || []).map((x) => [x.jobId, x.approved !== false])); setAlerts([]); return; }   // first load of this bay: no alert
    const fresh = (data.queue || []).filter((x) => !sv.ids.has(x.jobId));
    // a waiting job whose customer approval has just been completed -> "ready to start"
    const approvedNow = (data.queue || []).filter((x) => !fresh.includes(x) && x.approved !== false && apprSeen.current.get(x.jobId) === false);
    apprSeen.current = new Map((data.queue || []).map((x) => [x.jobId, x.approved !== false]));
    all.forEach((x) => sv.ids.add(x.jobId));
    if (fresh.length || approvedNow.length) {
      setAlerts((a) => [
        ...approvedNow.map((x) => ({ key: `ok${x.jobId}-${Date.now()}`, type: "approved", ...x })),
        ...fresh.map((x) => ({ key: `${x.jobId}-${Date.now()}`, ...x })), ...a].slice(0, 5));
      if (soundOn) chime();
    }
  }, [data, bayId]); // eslint-disable-line react-hooks/exhaustive-deps
  // the stores issue a spare part of the working job -> green card + sound (the list itself updates by itself, no refresh)
  useEffect(() => {
    const c0 = data?.current; const ps = partsSeen.current;
    if (!c0) { ps.jobId = null; ps.map = new Map(); return; }
    const now0 = new Map((c0.spares || []).map((p) => [p.id, Math.max(0, (Number(p.issued) || 0) - (Number(p.returned) || 0))]));
    if (ps.jobId !== c0.jobId) { ps.jobId = c0.jobId; ps.map = now0; return; }   // first look at this job: no alert
    const gained = (c0.spares || []).filter((p) => now0.get(p.id) > (ps.map.get(p.id) ?? 0));
    ps.map = now0;
    if (gained.length) {
      setAlerts((a) => [{ key: `p${c0.jobId}-${Date.now()}`, type: "parts", jobId: c0.jobId, regNo: c0.regNo, jobNo: c0.jobNo, names: gained.map((p) => p.name).join(", ") }, ...a].slice(0, 5));
      if (soundOn) chime();
    }
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  // the customer approved extra work (Extra Job Scope) for the working job -> toast + sound; the card below lists it
  useEffect(() => {
    const c0 = data?.current; const es = extraSeen.current;
    if (!c0) { es.jobId = null; es.ids = new Set(); return; }
    const ids = [...(c0.extraWork?.repairs || []).map((x) => `r${x.id}`), ...(c0.extraWork?.parts || []).map((x) => `p${x.id}`)];
    if (es.jobId !== c0.jobId) { es.jobId = c0.jobId; es.ids = new Set(ids); return; }   // first look at this job: no alert
    const fresh = [...(c0.extraWork?.repairs || []).filter((x) => !es.ids.has(`r${x.id}`)).map((x) => x.description), ...(c0.extraWork?.parts || []).filter((x) => !es.ids.has(`p${x.id}`)).map((x) => `${x.name} x ${x.qty}`)];
    es.ids = new Set(ids);
    if (fresh.length) {
      setAlerts((a) => [{ key: `x${c0.jobId}-${Date.now()}`, type: "extra", jobId: c0.jobId, regNo: c0.regNo, jobNo: c0.jobNo, names: fresh.join(", ") }, ...a].slice(0, 5));
      if (soundOn) chime();
    }
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const dismiss = (key) => setAlerts((a) => a.filter((x) => x.key !== key));
  const c = data?.current, queue = data?.queue || [], held = data?.held || [], today = data?.today || {};
  const vehicleSub = c ? [c.colour, c.year, c.mileage != null && c.mileage !== "" ? `${Number(c.mileage).toLocaleString("en-US")} km` : null].filter(Boolean).join(" · ") : "";

  const content = (
    <>
      {top(data)}

      <div className="bs-toasts" aria-live="polite">
        {alerts.filter((a) => a.type === "parts" || a.type === "extra" ? data?.current?.jobId === a.jobId : (data?.queue || []).some((q) => q.jobId === a.jobId)).map((a) => (
          <div key={a.key} className={`bs-toast ${a.type === "approved" ? "appr" : ""}`}>
            <span className="bs-toast-ic"><Icon icon={a.type === "parts" ? "mdi:package-variant-closed-check" : a.type === "extra" ? "mdi:playlist-plus" : a.type === "approved" ? "mdi:check-decagram-outline" : "mdi:bell-ring-outline"} width="22" height="22" /></span>
            <div className="bs-toast-b">
              <div className="bs-toast-t">{a.type === "parts" ? "Spare parts issued" : a.type === "extra" ? "Extra work approved" : a.type === "approved" ? "Approved · ready to start" : "New job for this bay"}</div>
              <div><span className="bs-qplate">{a.regNo}</span> <b>{a.jobNo}</b></div>
              {a.type === "parts" || a.type === "extra"
                ? <div className="bs-toast-s">{a.names}</div>
                : <><div className="bs-toast-s">{a.customerName}{a.teamName ? ` · ${a.teamName}` : ""}</div>{a.matter ? <div className="bs-toast-m">{a.matter}</div> : null}</>}
            </div>
            <button type="button" className="bs-toast-x" onClick={() => dismiss(a.key)} aria-label="Dismiss" title="Dismiss"><Icon icon="mdi:close" width="20" height="20" /></button>
          </div>
        ))}
      </div>

      {wait ? null : !bayId ? (
        <div className="bs-msg"><Icon icon="mdi:garage-open-variant" width="56" height="56" /><div>Select the bay of this laptop from the top bar.</div><small>It is remembered on this laptop.</small></div>
      ) : isLoading ? (
        <div className="bs-msg"><Spinner animation="border" /></div>
      ) : isError || !data ? (
        <div className="bs-msg"><Icon icon="mdi:alert-circle-outline" width="56" height="56" /><div>Could not load this bay.</div><button type="button" className="bs-btn" onClick={refetch}>Try again</button></div>
      ) : (
        <>
          <div className="bs-main">
            {/* ---- the job working in this bay now ---- */}
            {c ? (
              <section className="bs-card d-flex flex-column">
                <div className="bs-now-head">
                  <span className="bs-label me-1">Working now</span>
                  <span className="bs-plate">{c.regNo}</span>
                  <span className="bs-jobno">{c.jobNo}</span>
                  <div className="bs-timer"><b>{since(worked(c, now), now)}</b><span>worked in this bay · started {clock(new Date(c.startedAt))}</span>{!c.isWash && c.estMinutes > 0 && <span className="bs-est"><Icon icon="mdi:timer-outline" width="15" height="15" /> Estimated time: <b>{estText(c.estMinutes)}</b></span>}</div>
                </div>
                <div className="bs-body">
                  <div className="bs-info bs-wide">
                  <div><div className="bs-k">Customer</div><div className="bs-v">{c.customerName}<small>{c.contactNumber}</small></div></div>
                  <div><div className="bs-k">Vehicle</div><div className="bs-v">{c.vehicleType || "Vehicle"}<small>{vehicleSub || "-"}</small></div></div>
                  <div><div className="bs-k">Consultant</div><div className="bs-v">{c.consultantName || "-"}<small>{c.consultantMobile || ""}</small></div></div>
                  <div><div className="bs-k">Team</div><div className="bs-v">{c.teamName || "-"}<small>{c.leaderName ? `Leader · ${c.leaderName}` : ""}</small></div></div>
                  <div><div className="bs-k">Current stage</div><div className="bs-v">{c.stageName || `Stage ${c.stageNo}`}<small>{c.doneStages} of {c.totalStages} stages done</small></div></div>
                  <div>
                    <div className="bs-k">Safety checks</div>
                    {c.ppe == null ? <div className="bs-v">-</div> : (
                      <div className="bs-v">
                        <span style={{ color: c.ppe ? "#15803d" : "#b91c1c" }}><Icon icon={c.ppe ? "mdi:check-circle" : "mdi:close-circle"} width="18" height="18" /> PPE {c.ppe ? "used" : "not used"}</span>
                        <small style={{ color: c.protection ? "#15803d" : "#b91c1c" }}><Icon icon={c.protection ? "mdi:check-circle" : "mdi:close-circle"} width="14" height="14" /> Protection {c.protection ? "applied" : "not applied"}</small>
                      </div>
                    )}
                  </div>
                  </div>
                  <div className="bs-wide"><div className="bs-k">Customer matter</div><div className="bs-matter">{c.matter || <span className="text-muted">No matter noted</span>}</div></div>
                  {c.jobCardNote && <div className="bs-wide"><div className="bs-k">Job card note</div><div className="bs-note">{c.jobCardNote}</div></div>}
                  {c.concern && (
                    <div className="bs-wide">
                      <div className="bs-k">Customer concern</div>
                      <div className="bs-insp">
                        <div className="bs-insp-top">
                          {c.concern.approval != null && <span className="bs-chip"><Icon icon={c.concern.approval ? "mdi:check-circle-outline" : "mdi:close-circle-outline"} width="15" height="15" /> Customer approval: {c.concern.approval ? "Yes" : "No"}</span>}
                          {c.concern.vehiclePass && <span className="bs-chip"><Icon icon="mdi:card-account-details-outline" width="15" height="15" /> Vehicle pass issued</span>}
                        </div>
                        {c.concern.complaint && <div className="bs-concern-t">{c.concern.complaint}</div>}
                        {c.concern.remarks && <div className="bs-concern-r"><b>Remarks:</b> {c.concern.remarks}</div>}
                        {(() => {
                          // "Estimated Time to Wash", "Estimated Time to Drying and Vacuum" ... are shown as big time tiles
                          const isTime = (x) => /(time|dry)/i.test(x.list || "") && /\d/.test(x.name || "");
                          const hm = (n) => `${n >= 60 ? `${Math.floor(n / 60)} Hrs` : ""}${n >= 60 && n % 60 ? " " : ""}${n % 60 ? `${n % 60} Min` : ""}`;
                          // the times saved in the Customer Concern recording (est_wash_hours / est_dry_hours); old jobs: times typed as options
                          const times = c.concern.washMin > 0 || c.concern.dryMin > 0
                            ? [{ list: "Estimated Time to Wash", name: hm(c.concern.washMin || 0) || "Not set" }, { list: "Estimated Time to Drying and Vacuum", name: hm(c.concern.dryMin || 0) || "Not set" }]
                            : (c.concern.options || []).filter(isTime);
                          return times.length ? (
                            <div className="bs-times">
                              {times.map((x, i) => <div key={i} className="bs-time"><span>{x.list}</span><b>{x.name}</b></div>)}
                              {c.concern.estMinutes > 0 && <div className="bs-time tot"><span>Total estimated time</span><b>{c.concern.estMinutes >= 60 ? `${Math.floor(c.concern.estMinutes / 60)} Hrs` : ""}{c.concern.estMinutes >= 60 && c.concern.estMinutes % 60 ? " " : ""}{c.concern.estMinutes % 60 ? `${c.concern.estMinutes % 60} Min` : ""}</b></div>}
                            </div>
                          ) : null;
                        })()}
                        {(c.concern.options || []).filter((x) => !(/(time|dry)/i.test(x.list || "") && /\d/.test(x.name || ""))).length > 0 && (
                          <div className="bs-insp-cols mt-2">
                            {Object.entries((c.concern.options || []).filter((x) => !(/(time|dry)/i.test(x.list || "") && /\d/.test(x.name || ""))).reduce((m, o) => { (m[o.list] ||= []).push(o.group ? `${o.group} › ${o.name}` : o.name); return m; }, {})).map(([t, a]) => (
                              <div key={t}><div className="bs-insp-h">{t}</div><ul>{a.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                  {c.inspection && (
                    <div className="bs-wide">
                      <div className="bs-k">Vehicle inspection</div>
                      <div className="bs-insp">
                        <div className="bs-insp-top">
                          {c.inspection.testRun && <span className="bs-chip"><Icon icon="mdi:car-speed-limiter" width="15" height="15" /> Test run {c.inspection.testRun === "NECESSARY" ? "necessary" : "not necessary"}</span>}
                          {c.inspection.faultsFound === false && <span className="bs-chip"><Icon icon="mdi:check-circle-outline" width="15" height="15" /> No faults found</span>}
                          {(c.inspection.scannerFiles || []).map((f, i) => <a key={i} className="bs-chip bs-chip-a" href={f.fileUrl} target="_blank" rel="noreferrer"><Icon icon="mdi:file-document-outline" width="15" height="15" /> {f.fileName || "Scanner report"}</a>)}
                        </div>
                        <div className="bs-insp-cols">
                          {[["Recorded faults", c.inspection.faults], ["Identified faults", c.inspection.identifiedFaults], ["Root cause", c.inspection.rootCauses]].filter(([, a]) => a && a.length).map(([t, a]) => (
                            <div key={t}><div className="bs-insp-h">{t}</div><ul>{a.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                  {!c.isWash && (
                  <div className="bs-wide bs-two">
                  <div>
                    <div className="bs-k">Repair jobs to do ({(c.repairs || []).filter((r) => r.done).length}/{(c.repairs || []).length} done)</div>
                    {(c.repairs || []).length === 0 ? <div className="bs-none">No repair items on this job</div> : (
                      <ul className="bs-list">
                        {c.repairs.map((r) => (
                          <li key={r.id} className={`bs-rep ${r.done ? "done" : ""}`} onClick={() => busy !== `rp${r.id}` && toggleRepair(c, r)} role="checkbox" aria-checked={!!r.done} tabIndex={0}
                              onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggleRepair(c, r); } }}>
                            {busy === `rp${r.id}` ? <Spinner size="sm" /> : <Icon icon={r.done ? "mdi:check-circle" : "mdi:circle-outline"} width="26" height="26" className="bs-chk" />}
                            <span className="bs-li-t"><span className="bs-desc">{r.description}</span>{r.repairType ? <small>{r.repairType}</small> : null}{r.done && r.doneAt ? <small className="bs-doneat">Done {clock(new Date(r.doneAt))}</small> : null}</span>
                            {r.qty > 1 ? <span className="bs-qty">× {r.qty}</span> : null}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div>
                    <div className="bs-k d-flex align-items-center">Spare parts to use ({mainSpares(c).length})
                      {(c.spares || []).some((p) => !p.byCustomer && Math.max(0, (Number(p.issued) || 0) - (Number(p.returned) || 0)) < p.qty) && (
                        <button type="button" className="bs-remind ms-auto" disabled={busy === `r${c.jobId}`} onClick={() => remindStores(c)} title="Send a push notification to the stores">
                          {busy === `r${c.jobId}` ? <Spinner size="sm" /> : <Icon icon="mdi:bell-ring-outline" width="15" height="15" />} Remind stores{c.reminderAt ? ` · sent ${clock(new Date(c.reminderAt))}` : ""}
                        </button>
                      )}
                    </div>
                    {mainSpares(c).length === 0 ? <div className="bs-none">{(c.extraWork?.parts || []).length ? "No other spare parts (see Extra Job)" : "No spare parts on this job"}</div> : (
                      <ul className="bs-list">
                        {mainSpares(c).map((p, i) => (
                          <li key={p.id ?? i} className="bs-part">
                            <div className="bs-part-top">
                              <Icon icon="mdi:cog-outline" width="20" height="20" /><span className="bs-li-t">{p.name || "Spare part"}{[p.brand, p.quality].filter(Boolean).length ? <small>{[p.brand, p.quality].filter(Boolean).join(" · ")}</small> : null}{p.note ? <small>{p.note}</small> : null}</span>
                              {issueBadge(p)}
                              <span className="bs-qty">× {p.qty}</span>
                            </div>
                            {gotQty(p) > 0 && (
                              <div className="bs-use">
                                {p.used == null ? (
                                  <>
                                    <span className="bs-use-q">Did you use it?</span>
                                    <button type="button" className="bs-use-b yes" disabled={busy === `pt${p.id}`} onClick={() => setUsed(c, p, true)}><Icon icon="mdi:check" width="16" height="16" /> Used</button>
                                    <button type="button" className="bs-use-b no" disabled={busy === `pt${p.id}`} onClick={() => setUsed(c, p, false)}><Icon icon="mdi:close" width="16" height="16" /> Not used</button>
                                  </>
                                ) : (
                                  <>
                                    <span className={`bs-use-r ${p.used ? "yes" : "no"}`}><Icon icon={p.used ? "mdi:check-circle" : "mdi:undo-variant"} width="16" height="16" /> {p.used ? "Used" : "Not used · return to stores"}</span>
                                    <button type="button" className="bs-use-chg" disabled={busy === `pt${p.id}`} onClick={() => setUsed(c, p, null)}>Change</button>
                                  </>
                                )}
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  </div>
                  )}
                {((c.extraWork?.repairs || []).length > 0 || (c.extraWork?.parts || []).length > 0) && (
                  <div className="bs-wide bs-xw">
                    <div className="bs-k"><span className="bs-xw-chip"><Icon icon="mdi:playlist-plus" width="16" height="16" /> EXTRA JOB</span> {(c.extraWork.repairs || []).length + (c.extraWork.parts || []).length} item{(c.extraWork.repairs || []).length + (c.extraWork.parts || []).length === 1 ? "" : "s"}{c.isWash ? " · approved by the customer" : ""}</div>
                    <ul className="bs-list">
                      {(c.extraWork.repairs || []).map((r) => (
                        <li key={`r${r.id}`}><Icon icon="mdi:wrench-outline" width="20" height="20" /><span className="bs-li-t">{r.description}</span>{r.qty > 1 ? <span className="bs-qty">× {r.qty}</span> : null}</li>
                      ))}
                      {(c.extraWork.parts || []).map((p) => (
                        <li key={`p${p.id}`} className="bs-part"><div className="bs-part-top"><Icon icon="mdi:cog-outline" width="20" height="20" /><span className="bs-li-t">{p.name}{[p.brand, p.quality].filter(Boolean).length ? <small>{[p.brand, p.quality].filter(Boolean).join(" · ")}</small> : null}</span>{issueBadge(p)}<span className="bs-qty">× {p.qty}</span></div>
                          {gotQty(p) > 0 && (c.spares || []).some((x) => x.id === p.id) && (() => {
                            const used = (c.spares || []).find((x) => x.id === p.id)?.used;   // Wash: the spare part list is hidden, so Used / Not used is marked here
                            return (
                              <div className="bs-use">
                                {used == null ? (
                                  <>
                                    <span className="bs-use-q">Did you use it?</span>
                                    <button type="button" className="bs-use-b yes" disabled={busy === `pt${p.id}`} onClick={() => setUsed(c, p, true)}><Icon icon="mdi:check" width="16" height="16" /> Used</button>
                                    <button type="button" className="bs-use-b no" disabled={busy === `pt${p.id}`} onClick={() => setUsed(c, p, false)}><Icon icon="mdi:close" width="16" height="16" /> Not used</button>
                                  </>
                                ) : (
                                  <>
                                    <span className={`bs-use-r ${used ? "yes" : "no"}`}><Icon icon={used ? "mdi:check-circle" : "mdi:undo-variant"} width="16" height="16" /> {used ? "Used" : "Not used · return to stores"}</span>
                                    <button type="button" className="bs-use-chg" disabled={busy === `pt${p.id}`} onClick={() => setUsed(c, p, null)}>Change</button>
                                  </>
                                )}
                              </div>
                            );
                          })()}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                </div>
                <div className="bs-actions mt-auto">
                  <button type="button" className="bs-btn" onClick={() => setDetailId(c.jobId)}><Icon icon="mdi:file-document-outline" width="22" height="22" /> Full job details</button>
                  {c.consultantMobile ? <a className="bs-btn" href={`tel:${String(c.consultantMobile).replace(/\s/g, "")}`}><Icon icon="mdi:phone-outline" width="22" height="22" /> Call consultant</a> : null}
                  <button type="button" className="bs-btn" disabled={busy === c.jobId} onClick={() => hold(c)}><Icon icon="mdi:pause-circle-outline" width="22" height="22" /> Put on hold</button>
                  <button type="button" className="bs-btn dark" disabled={busy === c.jobId} onClick={() => finish(c)}>{busy === c.jobId ? <Spinner size="sm" /> : <Icon icon="mdi:check-circle-outline" width="24" height="24" />} Work finished</button>
                </div>
              </section>
            ) : (
              <section className="bs-card bs-idle">
                <Icon icon={queue.length || held.length ? "mdi:car-clock" : "mdi:check-circle-outline"} width="64" height="64" />
                <div className="bs-idle-t">{queue.length || held.length ? "Bay is free" : "No jobs for this bay"}</div>
                <div className="bs-idle-s">{queue.length ? "Press Start work on the next job in the queue." : held.length ? "Resume a job that is on hold." : "New jobs appear here after Team Allocation / Bay Allocation names this bay."}</div>
                {queue[0] && <button type="button" className="bs-btn dark" style={{ flex: "none" }} disabled={busy === queue[0].jobId} onClick={() => start(queue[0])}>{busy === queue[0].jobId ? <Spinner size="sm" /> : <Icon icon="mdi:play-circle-outline" width="24" height="24" />} Start {queue[0].regNo}</button>}
              </section>
            )}

            {/* ---- the queue of this bay ---- */}
            <aside className="bs-card bs-qcard">
              <div className="bs-q-head"><span className="bs-label">Up next in this bay</span><span className="bs-q-n ms-auto">{queue.length}</span></div>
              <div className="bs-q">
                {held.length > 0 && <div className="bs-hl"><Icon icon="mdi:pause-circle-outline" width="16" height="16" /> On hold ({held.length})</div>}
                {held.map((h) => (
                  <div key={h.jobId} className="bs-qi held">
                    <div style={{ minWidth: 0 }} className="me-auto">
                      <span className="bs-qplate">{h.regNo}</span>
                      <div className="bs-qc text-truncate">{h.customerName}</div>
                      <div className="bs-qm"><span>{h.jobNo}</span>{h.estMinutes > 0 && <span><Icon icon="mdi:timer-outline" width="14" height="14" /> {estText(h.estMinutes)}</span>}<span className="bs-hr">{h.holdReason}</span></div>
                    </div>
                    <div className="bs-wait"><b>{since(h.holdAt, now)}</b><span>on hold</span>
                      <button type="button" className="bs-mini" disabled={!!c || busy === h.jobId} onClick={() => resume(h)} title={c ? "Put the current job on hold or finish it first" : "Resume work"}>Resume</button>
                    </div>
                  </div>
                ))}
                {held.length > 0 && queue.length > 0 && <div className="bs-hl">Waiting ({queue.length})</div>}
                {queue.length === 0 && held.length === 0 && <div className="bs-qempty">The queue is empty</div>}
                {queue.map((q, i) => (
                  <div key={q.jobId} className={`bs-qi ${i === 0 ? "first" : ""} ${q.approved === false ? "wait" : ""}`}>
                    <span className="bs-pos">{i + 1}</span>
                    <div style={{ minWidth: 0 }} className="me-auto">
                      <span className="bs-qplate">{q.regNo}</span>
                      <div className="bs-qc text-truncate">{q.customerName}</div>
                      <div className="bs-qm"><span>{q.jobNo}</span>{q.estMinutes > 0 && <span><Icon icon="mdi:timer-outline" width="14" height="14" /> {estText(q.estMinutes)}</span>}{q.teamName && <span>{q.teamName}</span>}{q.matter && <span className="text-truncate" style={{ maxWidth: 170 }}>{q.matter}</span>}</div>
                      {q.approved === false && <div className="bs-appr"><Icon icon="mdi:clock-alert-outline" width="14" height="14" /> {q.waitingFor === "start" ? "Awaiting job start (Yes, start the job)" : q.waitingFor === "activation" ? "Awaiting activation" : "Awaiting approval"}</div>}
                      {q.needsJobCheck && <div className="bs-appr insp"><Icon icon="mdi:clipboard-check-outline" width="14" height="14" /> Vehicle Job Inspection pending</div>}
                      {q.needsInspection && <div className="bs-appr insp"><Icon icon="mdi:clipboard-check-outline" width="14" height="14" /> Inspection 1 pending</div>}
                    </div>
                    <div className="bs-wait"><b>{since(q.allocatedAt, now)}</b><span>waiting</span>
                      <button type="button" className="bs-mini" disabled={!!c || busy === q.jobId || q.approved === false} onClick={() => start(q)} title={q.approved === false ? (q.waitingFor === "start" ? "The job is not started yet" : "Waiting for customer approval") : c ? "Finish the job in the bay first" : "Start work"}>Start</button>
                    </div>
                  </div>
                ))}
              </div>
            </aside>
          </div>

        </>
      )}

      {checkJob && (
        <VehicleJobCheckModal key={`vc${checkJob.jobId}`} jobId={checkJob.jobId} container={compact ? panelRef.current : undefined} onHide={() => setCheckJob(null)}
          onSaved={({ stageCompleted }) => { const q = checkJob; setCheckJob(null); if (stageCompleted) doStart(q); }} />
      )}
      {teamInspJob && (
        <TeamInspectionModal key={`ti${teamInspJob.jobId}`} jobId={teamInspJob.jobId} container={compact ? panelRef.current : undefined} onHide={() => setTeamInspJob(null)}
          onSaved={({ stageCompleted }) => { const c = teamInspJob; setTeamInspJob(null); if (stageCompleted) doFinish(c); }} />
      )}
      {teamJob && (
        <WashTeamInspectionModal key={`tc${teamJob.jobId}`} jobId={teamJob.jobId} container={compact ? panelRef.current : undefined} onHide={() => setTeamJob(null)}
          onSaved={({ stageCompleted }) => { const c = teamJob; setTeamJob(null); if (stageCompleted) doFinish(c); }} />
      )}
      {inspJob && (
        <InternalInspectionModal key={`ii${inspJob.jobId}`} jobId={inspJob.jobId} onHide={() => setInspJob(null)}
          onSaved={({ stageCompleted }) => { const q = inspJob; setInspJob(null); if (stageCompleted !== false) doStart(q); }} />
      )}

      <JobDetailsModal jobId={detailId} onHide={() => setDetailId(null)} />
    </>
  );
  return compact ? <section className="bs-panel" ref={panelRef}>{content}</section> : content;
}


export const CSS = `
  /* covers the whole screen (above the sidebar and the top bar of the admin layout): this laptop only shows its bay.
     z-index 1050 is under the Bootstrap modals (1055) and SweetAlert (1060), so the job details window and the confirm boxes open on top. */
  .bs { position: fixed; inset: 0; z-index: 1050; background: #f4f5f7; color: #111827; display: flex; flex-direction: column; font-size: 16px; overflow-y: auto; }
  .bs-top { background: #111827; color: #fff; display: flex; align-items: center; gap: 10px; padding: 12px 16px; flex-wrap: wrap; }
  .bs-bayic { width: 52px; height: 52px; border-radius: 14px; background: rgba(255,255,255,.12); display: inline-flex; align-items: center; justify-content: center; }
  .bs-bayname { font-size: 1.7rem; font-weight: 800; letter-spacing: .01em; line-height: 1.05; }
  .bs-dept { color: #9ca3af; font-size: .95rem; font-weight: 500; }
  .bs-state { margin-left: 4px; font-size: .95rem; display: inline-flex; align-items: center; gap: 8px; border-radius: 999px; padding: 6px 16px; font-weight: 700; color: #111827; }
  .bs-state.busy { background: #f59e0b; } .bs-state.free { background: #4ade80; }
  .bs-dot { width: 10px; height: 10px; border-radius: 50%; background: #111827; animation: bs-pulse 1.6s infinite; }
  @keyframes bs-pulse { 50% { opacity: .35; } }
  .bs-pick { background: rgba(255,255,255,.1); color: #fff; border: 1px solid rgba(255,255,255,.25); border-radius: 10px; padding: 8px 8px; font-size: .85rem; width: 160px; max-width: 160px; text-overflow: ellipsis; }
  .bs-lock { display: inline-flex; align-items: center; gap: 6px; color: #d1d5db; font-size: .8rem; font-weight: 600; border: 1px solid rgba(255,255,255,.2); border-radius: 999px; padding: 4px 12px; }
  .bs-pick option { color: #111827; }
  .bs-hstats { margin-left: auto; display: flex; gap: 6px; }
  .bs-hstats > div { display: flex; align-items: center; gap: 7px; background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.14); border-radius: 10px; padding: 4px 9px; white-space: nowrap; }
  .bs-hstats b { font-size: 1.15rem; font-variant-numeric: tabular-nums; } .bs-hstats span { color: #9ca3af; font-size: .72rem; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; }
  .bs-tools { display: flex; gap: 6px; }
  .bs-tool { width: 38px; height: 38px; border-radius: 10px; border: 1px solid rgba(255,255,255,.25); background: rgba(255,255,255,.1); color: #fff; display: inline-flex; align-items: center; justify-content: center; }
  .bs-tool:hover { background: rgba(255,255,255,.2); }
  .bs-clock { margin-left: 4px; text-align: right; line-height: 1.1; } .bs-clock b { font-size: 1.7rem; font-variant-numeric: tabular-nums; } .bs-clock span { display: block; color: #9ca3af; font-size: .85rem; }
  .bs-msg { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; color: #6b7280; text-align: center; padding: 60px 20px; font-size: 1.15rem; }
  .bs-main { flex: 1; display: grid; grid-template-columns: minmax(0, 1fr) clamp(290px, 22vw, 360px); gap: 20px; padding: 20px 28px; }
  .bs-card { background: #fff; border: 1px solid #e5e7eb; border-radius: 16px; box-shadow: 0 1px 2px rgba(16,24,40,.05); }
  .bs-label { font-size: .78rem; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #6b7280; }
  .bs-now-head { display: flex; align-items: center; gap: 14px; padding: 20px 24px 16px; border-bottom: 1px solid #f0f1f3; flex-wrap: wrap; }
  .bs-plate { display: inline-flex; background: #fde047; color: #111; border: 2px solid #a16207; border-radius: 10px; padding: 2px 18px; font-weight: 800; font-size: 2.4rem; letter-spacing: .08em; line-height: 1.25; }
  .bs-jobno { background: #f3f4f6; border: 1px solid #e5e7eb; border-radius: 8px; padding: 2px 12px; font-weight: 700; font-size: 1.05rem; }
  .bs-timer { margin-left: auto; text-align: right; } .bs-timer b { display: block; font-size: 2.1rem; font-weight: 800; font-variant-numeric: tabular-nums; line-height: 1; } .bs-timer span { color: #6b7280; font-size: .85rem; }
  .bs-body { padding: 14px 24px 16px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 24px; }
  .bs-k { font-size: .74rem; font-weight: 700; letter-spacing: .07em; text-transform: uppercase; color: #6b7280; margin-bottom: 3px; }
  .bs-v { font-size: 1.15rem; font-weight: 600; color: #111827; } .bs-v small { display: block; font-size: .88rem; font-weight: 500; color: #6b7280; }
  .bs-wide { grid-column: 1 / -1; }
  /* compact details panel: 6 small cells, 3 per row */
  .bs-info { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0; border: 1px solid #e5e7eb; border-radius: 12px; background: #fafafa; overflow: hidden; }
  .bs-info > div { padding: 6px 12px; border-top: 1px solid #e5e7eb; border-left: 1px solid #e5e7eb; min-width: 0; }
  .bs-info > div:nth-child(-n+3) { border-top: 0; } .bs-info > div:nth-child(3n+1) { border-left: 0; }
  .bs-info .bs-k { font-size: .66rem; margin-bottom: 1px; }
  .bs-info .bs-v { font-size: .95rem; line-height: 1.25; overflow-wrap: anywhere; } .bs-info .bs-v small { font-size: .78rem; line-height: 1.25; }
  .bs-two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
  .bs-two > div { min-width: 0; }
  .bs-insp { border: 1px solid #e5e7eb; border-radius: 12px; background: #fff; padding: 8px 12px; }
  .bs-times { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; margin: 8px 0 2px; }
  .bs-time { border: 1px solid #e2e8f0; background: #f8fafc; border-radius: 10px; padding: 6px 10px; display: flex; flex-direction: column; }
  .bs-time span { font-size: .66rem; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: #64748b; line-height: 1.2; }
  .bs-time b { font-size: 1.15rem; color: #0f172a; } .bs-time.tot { background: #0f172a; border-color: #0f172a; } .bs-time.tot span { color: #cbd5e1; } .bs-time.tot b { color: #fff; }
  .bs-timer .bs-est { display: inline-flex; align-items: center; gap: 4px; margin-top: 3px; padding: 1px 10px; border-radius: 999px; background: #f1f5f9; color: #334155; font-size: .82rem; } .bs-timer .bs-est b, .bs-panel .bs-timer .bs-est b { display: inline; font-size: .82rem; font-weight: 700; color: #0f172a; line-height: 1.2; }
  .bs-concern-t { font-size: 1rem; line-height: 1.4; white-space: pre-wrap; } .bs-concern-r { font-size: .88rem; color: #475569; margin-top: 4px; white-space: pre-wrap; }
  .bs-insp-top { display: flex; flex-wrap: wrap; gap: 6px; } .bs-insp-top:not(:empty) { margin-bottom: 6px; }
  .bs-chip { display: inline-flex; align-items: center; gap: 5px; padding: 2px 10px; border-radius: 999px; background: #f1f5f9; color: #334155; font-size: .8rem; font-weight: 600; text-decoration: none; }
  .bs-chip-a:hover { background: #e2e8f0; color: #0f172a; }
  .bs-insp-cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 8px 18px; }
  .bs-insp-h { font-size: .66rem; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #64748b; margin-bottom: 2px; }
  .bs-insp ul { margin: 0; padding-left: 16px; font-size: .92rem; line-height: 1.3; } .bs-insp li { overflow-wrap: anywhere; }
  .bs-matter { background: #fffbeb; border: 1px solid #fde68a; border-radius: 12px; padding: 8px 14px; font-size: 1.05rem; line-height: 1.45; white-space: pre-wrap; }
  .bs-note { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 12px; padding: 10px 16px; font-size: 1.02rem; white-space: pre-wrap; }
  .bs-list { list-style: none; margin: 0; padding: 0; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden; }
  .bs-list li { display: flex; align-items: center; gap: 10px; padding: 7px 12px; font-size: 1rem; font-weight: 600; border-top: 1px solid #f0f1f3; } .bs-list li:first-child { border-top: 0; }
  .bs-list li > svg { color: #6b7280; flex: none; }
  .bs-li-t { flex: 1; min-width: 0; } .bs-li-t small { display: block; font-size: .85rem; font-weight: 500; color: #6b7280; }
  .bs-qty { background: #111827; color: #fff; border-radius: 8px; padding: 1px 10px; font-weight: 700; flex: none; }
  .bs-remind { display: inline-flex; align-items: center; gap: 5px; border: 1px solid #d1d5db; background: #fff; color: #111827; border-radius: 8px; padding: 2px 10px; font-size: .72rem; font-weight: 700; letter-spacing: 0; text-transform: none; } .bs-remind:hover { background: #f3f4f6; } .bs-remind:disabled { opacity: .6; }
  .bs-rep { cursor: pointer; user-select: none; } .bs-rep:hover { background: #f9fafb; } .bs-rep .bs-chk { color: #9ca3af; flex: none; }
  .bs-rep.done { background: #f0fdf4; } .bs-rep.done .bs-chk { color: #16a34a; } 
  .bs-doneat { color: #15803d !important; font-weight: 600 !important; }
  .bs-list li.bs-part { display: block; padding: 0; } .bs-part-top { display: flex; align-items: center; gap: 10px; padding: 7px 12px; font-size: 1rem; font-weight: 600; } .bs-part-top > svg { color: #6b7280; flex: none; }
  .bs-use { display: flex; align-items: center; gap: 8px; padding: 0 12px 9px 42px; flex-wrap: wrap; }
  .bs-use-q { color: #6b7280; font-size: .85rem; font-weight: 600; margin-right: auto; }
  .bs-use-b { display: inline-flex; align-items: center; gap: 4px; border-radius: 8px; padding: 4px 14px; min-height: 34px; font-weight: 700; font-size: .9rem; border: 1px solid #d1d5db; background: #fff; color: #111827; }
  .bs-use-b.yes { background: #16a34a; border-color: #16a34a; color: #fff; } .bs-use-b.no { background: #fff; border-color: #b45309; color: #92400e; } .bs-use-b:disabled { opacity: .6; }
  .bs-use-r { display: inline-flex; align-items: center; gap: 5px; font-weight: 700; font-size: .9rem; border-radius: 999px; padding: 2px 12px; } .bs-use-r.yes { background: #dcfce7; color: #166534; } .bs-use-r.no { background: #fef3c7; color: #92400e; }
  .bs-use-chg { margin-left: auto; border: 0; background: none; color: #6b7280; text-decoration: underline; font-size: .82rem; font-weight: 600; }
  .bs-stock { border-radius: 999px; padding: 1px 10px; font-size: .78rem; font-weight: 700; flex: none; } .bs-stock.in { background: #dcfce7; color: #166534; } .bs-stock.part { background: #fef3c7; color: #92400e; } .bs-stock.res { background: #dbeafe; color: #1e40af; } .bs-stock.none { background: #f3f4f6; color: #4b5563; } .bs-stock.in svg { vertical-align: -2px; } .bs-stock.out { background: #fee2e2; color: #991b1b; }
  .bs-stock.cust { background: #eff6ff; color: #1d4ed8; border-color: #bfdbfe; }
  /* Extra Job (Extra Job Scope window): a soft amber panel, so it stands out from the normal repair list and spare parts */
  .bs-xw { margin-top: 10px; background: #fffbeb; border: 2px solid #f59e0b; border-radius: 14px; padding: 10px 12px 12px; box-shadow: 0 0 0 4px rgba(245,158,11,.12); }
  .bs-xw .bs-list { border-color: #fcd34d; background: #fff; } .bs-xw .bs-k { color: #92400e; display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-bottom: 6px; text-transform: none; letter-spacing: 0; font-weight: 600; font-size: .82rem; }
  .bs-xw-chip { display: inline-flex; align-items: center; gap: 4px; background: #f59e0b; color: #1f1300; border-radius: 999px; padding: 2px 10px; font-weight: 800; font-size: .74rem; letter-spacing: .06em; }
  .bs-none { color: #9ca3af; font-size: 1rem; border: 1px dashed #d1d5db; border-radius: 12px; padding: 10px 14px; }
  .bs-seg { display: flex; gap: 4px; } .bs-seg span { flex: 1; height: 10px; border-radius: 99px; background: #e5e7eb; } .bs-seg span.on { background: #111827; } .bs-seg span.cur { background: #f59e0b; }
  .bs-actions { display: flex; gap: 12px; padding: 16px 24px; border-top: 1px solid #f0f1f3; background: #fafafa; border-radius: 0 0 16px 16px; }
  .bs-btn { min-height: 54px; border-radius: 12px; font-weight: 700; font-size: 1.05rem; padding: 0 24px; display: inline-flex; align-items: center; gap: 10px; border: 1px solid #d1d5db; background: #fff; color: #111827; text-decoration: none; justify-content: center; }
  .bs-btn:hover { background: #f9fafb; color: #111827; } .bs-btn.dark { background: #111827; border-color: #111827; color: #fff; flex: 1; } .bs-btn.dark:hover { background: #1f2937; color: #fff; } .bs-btn:disabled { opacity: .6; }
  .bs-idle { align-items: center; justify-content: center; display: flex; flex-direction: column; gap: 10px; text-align: center; padding: 40px 24px; color: #6b7280; }
  .bs-idle-t { font-size: 1.8rem; font-weight: 800; color: #111827; } .bs-idle-s { font-size: 1.1rem; max-width: 420px; margin-bottom: 8px; }
  /* the queue never makes the page taller: the column is as tall as the "Working now" card and the list scrolls inside it */
  .bs-qcard { position: relative; min-height: 360px; }
  .bs-q-head { display: flex; align-items: center; padding: 0 20px; height: 58px; border-bottom: 1px solid #f0f1f3; gap: 10px; }
  .bs-q-n { background: #111827; color: #fff; border-radius: 999px; padding: 0 11px; font-weight: 700; line-height: 26px; }
  .bs-q { position: absolute; top: 58px; left: 0; right: 0; bottom: 0; padding: 12px; display: flex; flex-direction: column; gap: 10px; overflow-y: auto; }
  .bs-qempty { text-align: center; color: #9ca3af; padding: 30px 0; }
  .bs-qi { border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px 14px; display: flex; gap: 14px; align-items: center; background: #fff; }
  .bs-qi.first { border-color: #111827; box-shadow: 0 0 0 3px rgba(17,24,39,.07); }
  .bs-pos { width: 38px; height: 38px; border-radius: 50%; background: #f3f4f6; color: #374151; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; flex: none; font-size: 1.05rem; }
  .bs-qi.first .bs-pos { background: #111827; color: #fff; }
  .bs-qplate { display: inline-flex; background: #fde047; color: #111; border: 1px solid #a16207; border-radius: 6px; padding: 0 9px; font-weight: 800; font-size: 1rem; letter-spacing: .05em; }
  .bs-qc { font-weight: 600; margin-top: 3px; } .bs-qm { color: #6b7280; font-size: .85rem; display: flex; gap: 10px; flex-wrap: wrap; }
  .bs-wait { text-align: right; flex: none; display: flex; flex-direction: column; align-items: flex-end; gap: 2px; } .bs-wait b { font-size: 1.05rem; } .bs-wait span { color: #6b7280; font-size: .75rem; }
  .bs-mini { margin-top: 4px; min-height: 36px; border-radius: 8px; border: 1px solid #111827; background: #111827; color: #fff; font-weight: 700; font-size: .85rem; padding: 0 14px; } .bs-mini:disabled { background: #e5e7eb; border-color: #e5e7eb; color: #9ca3af; }
  /* "new job for this bay" cards: top right, above the page and the job window, under the confirm boxes (1060) */
  .bs-tool.on { background: #fff; color: #111; }
  .bs-toasts { position: fixed; top: 84px; right: 20px; z-index: 1056; display: flex; flex-direction: column; gap: 10px; width: min(380px, calc(100vw - 40px)); pointer-events: none; }
  .bs-toast { pointer-events: auto; display: flex; gap: 12px; align-items: flex-start; background: #16a34a; color: #fff; border: 1px solid #15803d; border-left: 5px solid #14532d; border-radius: 14px; padding: 12px 10px 12px 14px; box-shadow: 0 12px 30px rgba(22,101,52,.4); animation: bs-in .25s ease-out; }
  .bs-toast.appr { background: #2563eb; border-color: #1d4ed8; border-left-color: #1e3a8a; box-shadow: 0 12px 30px rgba(30,64,175,.4); }
  .bs-toast.appr .bs-toast-t, .bs-toast.appr .bs-toast-m { color: #dbeafe; }
  @keyframes bs-in { from { transform: translateX(30px); opacity: 0; } }
  .bs-toast-ic { width: 38px; height: 38px; border-radius: 50%; background: rgba(255,255,255,.2); color: #fff; display: inline-flex; align-items: center; justify-content: center; flex: none; }
  .bs-toast-b { flex: 1; min-width: 0; line-height: 1.35; } .bs-toast-t { font-size: .72rem; font-weight: 700; letter-spacing: .07em; text-transform: uppercase; color: #dcfce7; margin-bottom: 3px; }
  .bs-toast-s { font-weight: 600; } .bs-toast-m { color: #dcfce7; font-size: .85rem; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .bs-toast-x { border: 0; background: rgba(255,255,255,.2); color: #fff; width: 32px; height: 32px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; flex: none; } .bs-toast-x:hover { background: rgba(255,255,255,.35); }
  .bs-appr { white-space: nowrap; display: inline-flex; align-items: center; gap: 4px; margin-top: 3px; background: #fef3c7; color: #92400e; border-radius: 999px; padding: 1px 9px; font-size: .74rem; font-weight: 700; }
  .bs-appr.insp { background: #dbeafe; color: #1e40af; }
  .bs-qi.wait { background: #fafafa; }
  .bs-hl { display: flex; align-items: center; gap: 6px; font-size: .75rem; font-weight: 700; letter-spacing: .07em; text-transform: uppercase; color: #6b7280; padding: 2px 4px 0; }
  .bs-qi.held { background: #fffbeb; border-color: #fde68a; } .bs-hr { color: #92400e; font-weight: 600; }
  .bs-foot { display: flex; gap: 14px; padding: 0 28px 18px; }
  .bs-stat { flex: 1; background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 10px 16px; display: flex; align-items: center; gap: 12px; }
  .bs-stat b { font-size: 1.5rem; font-variant-numeric: tabular-nums; } .bs-stat span { color: #6b7280; font-size: .82rem; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; }

  /* ---- bays board: three bays side by side, each column is a full working bay ---- */
  .bs-boardgrid { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 26px; padding: 14px 20px 18px; background: #eef0f2; align-items: stretch; overflow: hidden; }
  /* every bay scrolls on its own (the ribbon with the bay name stays on top) */
  .bs-panel { position: relative; background: #fff; box-shadow: 6px 6px 0 #e1e3e6; min-width: 0; min-height: 0; padding-bottom: 14px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
  .bs-rib { position: sticky; top: 0; z-index: 4; margin: 0; padding: 14px 22px 40px; background: #111827; color: #fff; clip-path: polygon(0 0, 100% 0, 100% 80%, 50% 100%, 0 80%); display: flex; flex-direction: column; gap: 8px; }
  .bs-rib-pick { width: 100%; background: #fff; color: #111827; border: 0; border-radius: 10px; padding: 8px 10px; font-weight: 800; font-size: 1.55rem; box-shadow: 0 2px 0 rgba(0,0,0,.35); line-height: 1.2; letter-spacing: .01em; } .bs-rib-pick option { font-size: 1rem; } .bs-rib-pick option { color: #111; }
  .bs-rib-row { display: flex; align-items: center; gap: 12px; font-size: .9rem; font-weight: 600; color: #e5e7eb; }
  .bs-rib-st { display: inline-flex; align-items: center; gap: 6px; margin-right: auto; } .bs-rib-n { display: inline-flex; align-items: center; gap: 4px; }
  .bs-rib-dot { width: 9px; height: 9px; border-radius: 50%; } .bs-rib-st.busy .bs-rib-dot { background: #f59e0b; } .bs-rib-st.free .bs-rib-dot { background: #4ade80; }
  .bs-panel .bs-msg { padding: 30px 12px; font-size: 1rem; }
  .bs-panel .bs-main { grid-template-columns: 1fr; padding: 4px 12px 8px; gap: 12px; margin-top: -10px; }
  .bs-panel .bs-card { box-shadow: none; }
  .bs-panel .bs-now-head { padding: 12px 14px 10px; gap: 8px; } .bs-panel .bs-plate { font-size: 1.7rem; padding: 0 10px; }
  .bs-panel .bs-timer { margin-left: 0; text-align: left; flex-basis: 100%; } .bs-panel .bs-timer b { font-size: 1.5rem; }
  .bs-panel .bs-body { padding: 10px 14px 12px; grid-template-columns: 1fr; gap: 10px; }
  .bs-panel .bs-info { grid-template-columns: repeat(2, minmax(0, 1fr)); } .bs-panel .bs-info > div:nth-child(3n+1) { border-left: 1px solid #e5e7eb; } .bs-panel .bs-info > div:nth-child(odd) { border-left: 0; } .bs-panel .bs-info > div:nth-child(3) { border-top: 1px solid #e5e7eb; }
  /* the details panel is smaller in a board column: tight cells, small text */
  .bs-panel .bs-info > div { padding: 4px 9px; }
  .bs-panel .bs-info .bs-k { font-size: .58rem; margin-bottom: 0; letter-spacing: .05em; }
  .bs-panel .bs-info .bs-v { font-size: .82rem; line-height: 1.18; } .bs-panel .bs-info .bs-v small { font-size: .7rem; line-height: 1.15; }
  .bs-panel .bs-info .bs-v svg { width: 13px; height: 13px; }
  .bs-panel .bs-matter, .bs-panel .bs-note { font-size: .9rem; line-height: 1.35; padding: 6px 10px; }
  .bs-panel .bs-now-head { padding: 8px 12px 6px; } .bs-panel .bs-body { padding: 8px 12px 10px; gap: 8px; }
  .bs-panel .bs-two { grid-template-columns: 1fr; }
  .bs-panel .bs-actions { flex-wrap: wrap; padding: 12px 14px; gap: 8px; } .bs-panel .bs-btn { min-height: 44px; padding: 0 12px; font-size: .92rem; flex: 1 1 140px; }
  .bs-panel .bs-qcard { min-height: 0; } .bs-panel .bs-q { position: static; max-height: 420px; } .bs-panel .bs-q-head { height: 48px; }
  .bs-panel .bs-idle { padding: 24px 12px; } .bs-panel .bs-idle-t { font-size: 1.3rem; }
  .bs-panel > .swal2-container { position: absolute !important; inset: 0; height: 100%; padding: 10px; }
  .bs-panel > .swal2-container .swal2-popup { width: min(32em, 100%); font-size: .92rem; }
  .bs-panel > .modal, .bs-panel > .modal-backdrop { position: absolute !important; }
  .bs-panel > .modal .modal-dialog { width: 100% !important; max-width: none !important; height: 100%; margin: 0 !important; }
  .bs-panel > .modal .modal-dialog.cm-modal { --bs-modal-width: 100%; }
  .bs-panel > .modal .modal-dialog.ti-modal { --bs-modal-width: 100%; }
  .bs-panel > .modal .modal-content { height: 100%; border-radius: 0 !important; }
  .bs-panel .bs-toasts { position: sticky; top: 112px; height: 0; overflow: visible; width: auto; margin: 0 8px; z-index: 6; }
  @media (max-width: 1000px) { .bs-boardgrid { grid-template-columns: 1fr; overflow: visible; } .bs-panel { overflow: visible; } .bs-rib { position: static; } }
  /* big screens: larger text, the bay laptop is read from a distance */
  @media (min-width: 1600px) { .bs-plate { font-size: 3.2rem; } .bs-info .bs-v { font-size: 1.1rem; } .bs-info .bs-v small { font-size: .88rem; } .bs-matter { font-size: 1.4rem; } .bs-note { font-size: 1.2rem; } .bs-timer b { font-size: 2.8rem; } .bs-bayname { font-size: 2.3rem; } .bs-body { gap: 16px 28px; padding: 18px 28px 20px; } .bs-seg span { height: 14px; } .bs-qplate { font-size: 1.2rem; } .bs-qc { font-size: 1.2rem; } .bs-btn { min-height: 62px; font-size: 1.2rem; } }
  @media (max-width: 1100px) { .bs-main { grid-template-columns: 1fr; } .bs-qcard { min-height: 0; } .bs-q { position: static; max-height: 60vh; } .bs-info { grid-template-columns: repeat(2, minmax(0, 1fr)); } .bs-info > div:nth-child(3n+1) { border-left: 1px solid #e5e7eb; } .bs-info > div:nth-child(odd) { border-left: 0; } .bs-info > div:nth-child(3) { border-top: 1px solid #e5e7eb; } .bs-two { grid-template-columns: 1fr; } .bs-plate { font-size: 1.9rem; } .bs-foot { flex-wrap: wrap; } }
`;