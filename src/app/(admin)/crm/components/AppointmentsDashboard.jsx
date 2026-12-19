"use client";

// Appointments dashboard (Jobs Dashboard > Appointments)   ->   src\app\(admin)\crm\components\AppointmentsDashboard.jsx   (shown by app\(admin)\appointments\page.jsx)
// KPI cards, List / Day / Week / Agenda / Analytics views, filters, bulk actions, detail window, CSV export and a printable day sheet.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button, Form, FormControl, FormSelect, InputGroup, Modal, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import { useGetAppointmentMetaQuery, useGetAppointmentStatsQuery, useGetAppointmentsQuery, useSaveAppointmentSettingsMutation } from "./appointmentApi";
import useAppointmentActions from "./useAppointmentActions";
import AppointmentDrawer from "./AppointmentDrawer";
import AppointmentCalendar from "./AppointmentCalendar";
import AppointmentAnalytics from "./AppointmentAnalytics";
import NewAppointmentModal from "./NewAppointmentModal";
import { FLOW, dateText, dayHeading, downloadCsv, flowOf, mondayOf, printSheet, shiftIso, shortDate, telOf, todayIso, waOf, whenChip } from "./appointmentUtils";

const VIEWS = [["list", "List", "mdi:format-list-bulleted"], ["day", "Day", "mdi:calendar-today"], ["week", "Week", "mdi:calendar-week"], ["agenda", "Agenda", "mdi:timeline-clock-outline"], ["analytics", "Analytics", "mdi:chart-box-outline"]];
const STATUS = [["PENDING", "Waiting"], ["CONVERTED", "Job created"], ["CANCELLED", "Cancelled"], ["NO_SHOW", "No-show"], ["ALL", "All"]];
const FLOWS = [["", "Any stage"], ["UNCONFIRMED", "Not confirmed"], ["CONFIRMED", "Confirmed"], ["ARRIVED", "Arrived"], ["LATE", "Late"]];
const DAYS = [["ANY", "Any date"], ["TODAY", "Today"], ["TOMORROW", "Tomorrow"], ["WEEK", "Next 7 days"], ["CUSTOM", "Pick dates"]];
const rangeOf = (k, f, t) => { const d = todayIso(); return k === "TODAY" ? { from: d, to: d } : k === "TOMORROW" ? { from: shiftIso(d, 1), to: shiftIso(d, 1) } : k === "WEEK" ? { from: d, to: shiftIso(d, 6) } : k === "CUSTOM" ? { from: f, to: t } : {}; };

function Kpi({ icon, label, value, sub, on, onClick, warn }) {
  return (
    <button type="button" className={`adb-kpi ${on ? "on" : ""}`} onClick={onClick}>
      <span className="adb-kpi-ic" style={warn ? { background: "#fef3c7", color: "#92400e" } : undefined}><Icon icon={icon} width="20" height="20" /></span>
      <span style={{ minWidth: 0, textAlign: "left" }}><span className="adb-kpi-l">{label}</span><span className="adb-kpi-v">{value}</span>{sub && <span className="adb-kpi-s">{sub}</span>}</span>
    </button>
  );
}

function Contact({ phone }) {
  if (!telOf(phone)) return null;
  const stop = (e) => e.stopPropagation();
  return (
    <span className="d-inline-flex gap-1 ms-1">
      <a href={`tel:${telOf(phone)}`} onClick={stop} className="adb-ct adb-call" title={`Call ${phone}`} aria-label="Call"><Icon icon="mdi:phone" width="13" height="13" /></a>
      <a href={`https://wa.me/${waOf(phone)}`} target="_blank" rel="noopener noreferrer" onClick={stop} className="adb-ct adb-wa" title="WhatsApp" aria-label="WhatsApp"><Icon icon="mdi:whatsapp" width="13" height="13" /></a>
    </span>
  );
}

function StageChip({ a }) {
  const f = FLOW[flowOf(a)];
  return <span className="adb-pill" style={{ background: f.bg, color: f.fg }}>{a.status === "CONVERTED" && a.jobNo ? a.jobNo : f.label}</span>;
}

// "..." menu of a row. It is drawn on the page itself (position: fixed), so the scrolling table never cuts it off.
function RowMenu({ a, meta, actions, onOpen }) {
  const [pos, setPos] = useState(null);
  const btn = useRef(null), menu = useRef(null);
  const waiting = a.status === "PENDING", busy = actions.busyId === a.id;
  const close = () => setPos(null);
  const toggle = (e) => {
    e.stopPropagation();
    if (pos) return close();
    const r = btn.current.getBoundingClientRect();
    setPos({ top: r.bottom + 4, right: window.innerWidth - r.right, above: r.top });
  };
  useLayoutEffect(() => {   // flip above the button when there is no room below
    if (pos && menu.current) {
      const h = menu.current.offsetHeight;
      if (pos.top + h > window.innerHeight - 8 && pos.above - h - 4 > 8) setPos((p) => (p.flipped ? p : { ...p, top: p.above - h - 4, flipped: true }));
    }
  }, [pos]);
  useEffect(() => {
    if (!pos) return undefined;
    const off = () => setPos(null), key = (e) => e.key === "Escape" && setPos(null);
    window.addEventListener("scroll", off, true); window.addEventListener("resize", off); window.addEventListener("keydown", key);
    return () => { window.removeEventListener("scroll", off, true); window.removeEventListener("resize", off); window.removeEventListener("keydown", key); };
  }, [pos]);
  const Item = ({ icon, children, onClick, danger }) => (
    <button type="button" className={`adb-mi ${danger ? "danger" : ""}`} onClick={(e) => { e.stopPropagation(); close(); onClick(); }}><Icon icon={icon} width="16" height="16" />{children}</button>
  );
  return (
    <>
      <button ref={btn} type="button" className="adb-x" disabled={busy} onClick={toggle} aria-label="More actions" aria-expanded={!!pos}><Icon icon="mdi:dots-vertical" width="18" height="18" /></button>
      {pos && createPortal(
        <>
          <div className="adb-mback" onClick={(e) => { e.stopPropagation(); close(); }} />
          <div ref={menu} className="adb-menu" role="menu" style={{ top: pos.top, right: pos.right }}>
            <Item icon="mdi:open-in-new" onClick={() => onOpen(a)}>Details &amp; history</Item>
            {waiting && <>
              {!a.confirmedAt && <Item icon="mdi:phone-check-outline" onClick={() => actions.run(a, "confirm")}>Confirm</Item>}
              {!a.arrivedAt ? <Item icon="mdi:car-clock" onClick={() => actions.run(a, "arrived")}>Mark as arrived</Item> : <Item icon="mdi:undo" onClick={() => actions.run(a, "unarrived")}>Undo arrived</Item>}
              <Item icon="mdi:message-text-outline" onClick={() => actions.run(a, "remind")}>Send SMS reminder</Item>
              <Item icon="mdi:calendar-edit" onClick={() => onOpen(a, true)}>Reschedule / edit</Item>
              {meta?.scope === "all" && <Item icon="mdi:account-switch-outline" onClick={() => actions.reassign(a)}>Change consultant</Item>}
              <div className="adb-msep" />
              <Item icon="mdi:account-off-outline" onClick={() => actions.run(a, "no_show")}>Mark as no-show</Item>
              <Item icon="mdi:close" danger onClick={() => actions.cancel(a)}>Cancel appointment</Item>
            </>}
            {(a.status === "NO_SHOW" || a.status === "CANCELLED") && <Item icon="mdi:restore" onClick={() => actions.run(a, "reopen")}>Reopen</Item>}
          </div>
        </>, document.body)}
    </>
  );
}

function CreateButton({ a, actions }) {
  if (a.status !== "PENDING") return null;
  const busy = actions.busyId === a.id;
  return (
    <button type="button" className="adb-go" disabled={busy} onClick={(e) => { e.stopPropagation(); actions.createJob(a); }}>
      {busy ? <Spinner size="sm" /> : <Icon icon="mdi:play-circle-outline" width="16" height="16" />} Create job
    </button>
  );
}

// one appointment as a card (Agenda view and phones)
function ApptCard({ a, meta, actions, onOpen, picked, onPick }) {
  const chip = whenChip(a), f = FLOW[flowOf(a)];
  return (
    <div className={`adb-card ${a.late ? "late" : ""}`} style={{ borderLeftColor: a.late ? "#d97706" : f.bar }} onClick={() => onOpen(a)}>
      <div className="d-flex align-items-start gap-2">
        {onPick && <Form.Check type="checkbox" checked={picked} onClick={(e) => e.stopPropagation()} onChange={() => onPick(a.id)} aria-label={`Select ${a.appointmentNo}`} />}
        <div className="flex-grow-1" style={{ minWidth: 0 }}>
          <div className="d-flex flex-wrap align-items-center gap-2">
            <b style={{ fontVariantNumeric: "tabular-nums" }}>{a.appointmentTime || "--:--"}</b><span className="adb-plate">{a.regNo}</span><StageChip a={a} />
            {chip && <span className="adb-pill" style={{ background: chip.bg, color: chip.fg }}>{chip.text}</span>}
          </div>
          <div className="fw-semibold mt-1">{a.customerName}<Contact phone={a.phone} /></div>
          <div className="small text-muted">{[a.departmentName, a.consultantName].filter(Boolean).join(" · ")}</div>
          {a.matter && <div className="small text-truncate" style={{ color: "#4b5563" }}>{a.matter}</div>}
        </div>
        <div className="d-flex flex-column align-items-end gap-1"><span className="small text-muted text-nowrap">{a.appointmentNo}</span><RowMenu a={a} meta={meta} actions={actions} onOpen={onOpen} /></div>
      </div>
      {a.status === "PENDING" && <div className="mt-2"><CreateButton a={a} actions={actions} /></div>}
    </div>
  );
}

export default function AppointmentsDashboard() {
  const [view, setView] = useState("list");
  const [status, setStatus] = useState("PENDING");
  const [flow, setFlow] = useState("");
  const [q, setQ] = useState(""), [qd, setQd] = useState("");
  const [day, setDay] = useState("ANY"), [df, setDf] = useState(""), [dt, setDt] = useState("");
  const [dept, setDept] = useState(""), [cons, setCons] = useState("");
  const [anchor, setAnchor] = useState(todayIso());
  const [groupBy, setGroupBy] = useState("department");
  const [showCancelled, setShowCancelled] = useState(false);
  const [selected, setSelected] = useState([]);
  const [drawerNo, setDrawerNo] = useState(null), [drawerEdit, setDrawerEdit] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [newAppt, setNewAppt] = useState(null);   // null = closed, or { date?, time?, departmentId? } to start the form with
  const [days, setDays] = useState(30);
  const [, setTick] = useState(0);
  useEffect(() => { const t = setTimeout(() => setQd(q.trim()), 350); return () => clearTimeout(t); }, [q]);
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 60000); return () => clearInterval(t); }, []);

  const { data: meta } = useGetAppointmentMetaQuery();
  const actions = useAppointmentActions(meta);
  const calendar = view === "day" || view === "week";
  const args = useMemo(() => {
    const base = { search: qd, department: dept, consultant: cons };
    if (calendar) return { ...base, status: "ALL", from: view === "day" ? anchor : mondayOf(anchor), to: view === "day" ? anchor : shiftIso(mondayOf(anchor), 6), sort: "asc" };
    return { ...base, status, flow, ...rangeOf(day, df, dt), sort: view === "agenda" ? "asc" : "" };
  }, [calendar, view, anchor, qd, dept, cons, status, flow, day, df, dt]);
  const { data, isLoading, isFetching, isError, refetch } = useGetAppointmentsQuery(args, { skip: view === "analytics", pollingInterval: 30000 });
  const today = todayIso();
  const { data: stats, isFetching: statsBusy } = useGetAppointmentStatsQuery({ from: shiftIso(today, -(days - 1)), to: today }, { pollingInterval: 60000 });
  const [saveSettings, { isLoading: saving }] = useSaveAppointmentSettingsMutation();
  useEffect(() => { setSelected([]); }, [JSON.stringify(args)]); // eslint-disable-line react-hooks/exhaustive-deps

  const all = data?.rows || [];
  const rows = calendar && !showCancelled ? all.filter((r) => r.status !== "CANCELLED") : all;
  const live = stats?.live || {}, rg = stats?.range || {};
  const scopeAll = meta?.scope === "all";
  const open = (a, edit) => { setDrawerEdit(!!edit); setDrawerNo(a.appointmentNo); };
  const pick = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const allPicked = rows.length > 0 && rows.every((r) => selected.includes(r.id));

  const kpi = (k) => {
    setSelected([]);
    if (["today", "tomorrow", "late", "waiting", "arrived", "unconfirmed"].includes(k) && (view === "day" || view === "week" || view === "analytics")) setView("list");
    setStatus("PENDING"); setFlow(""); setDay("ANY"); setDf(""); setDt("");
    if (k === "today") setDay("TODAY");
    else if (k === "tomorrow") setDay("TOMORROW");
    else if (k === "late") setFlow("LATE");
    else if (k === "arrived") setFlow("ARRIVED");
    else if (k === "unconfirmed") { setFlow("UNCONFIRMED"); setDay("CUSTOM"); setDf(today); setDt(shiftIso(today, 1)); }
    else if (k === "analytics") setView("analytics");
  };
  const kpiOn = (k) => !calendar && view !== "analytics" && status === "PENDING" && (
    k === "today" ? day === "TODAY" && !flow : k === "tomorrow" ? day === "TOMORROW" && !flow : k === "late" ? flow === "LATE" : k === "arrived" ? flow === "ARRIVED"
      : k === "unconfirmed" ? flow === "UNCONFIRMED" : k === "waiting" ? day === "ANY" && !flow : false);

  const move = (a, change) => actions.reschedule(a, change, { confirm: true });
  const nav = (n) => setAnchor((d) => shiftIso(d, n * (view === "week" ? 7 : 1)));
  const calLabel = view === "day" ? dayHeading(anchor) : `${shortDate(mondayOf(anchor))} – ${shortDate(shiftIso(mondayOf(anchor), 6))} ${new Date(`${anchor}T00:00:00`).getFullYear()}`;
  const filtersOn = !!(dept || cons || q || (!calendar && (flow || day !== "ANY" || status !== "PENDING")));
  const clearAll = () => { setDept(""); setCons(""); setQ(""); setFlow(""); setDay("ANY"); setDf(""); setDt(""); setStatus("PENDING"); };

  const groups = useMemo(() => {
    if (view !== "agenda") return [];
    const m = new Map();
    rows.forEach((r) => { if (!m.has(r.appointmentDate)) m.set(r.appointmentDate, []); m.get(r.appointmentDate).push(r); });
    return [...m.entries()];
  }, [rows, view]);

  const exportCsv = () => downloadCsv(`appointments-${todayIso()}`, rows);
  const printIt = () => printSheet(calendar ? (view === "day" ? `Appointments · ${dayHeading(anchor)}` : `Appointments · ${calLabel}`) : "Appointments", rows);
  const saveCfg = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try { await saveSettings({ slotCapacity: Number(fd.get("cap")), autoRemind: fd.get("auto") === "on" }).unwrap(); setShowSettings(false); Swal.fire({ toast: true, position: "top-end", icon: "success", title: "Settings saved", showConfirmButton: false, timer: 2000 }); }
    catch (ex) { Swal.fire({ title: "Error", text: ex?.data?.message || "Could not save.", icon: "error", confirmButtonColor: "#111" }); }
  };

  return (
    <div className="adb">
      <style>{`
        .adb-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 14px; }
        @media (max-width: 991.98px) { .adb-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        .adb-kpi { display: flex; align-items: center; gap: 10px; background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 10px 12px; box-shadow: 0 1px 2px rgba(16,24,40,.05); transition: border-color .15s, box-shadow .15s; }
        .adb-kpi:hover { border-color: #cbd5e1; } .adb-kpi.on { border-color: #111827; box-shadow: 0 0 0 3px rgba(17,24,39,.1); }
        .adb-kpi-ic { width: 38px; height: 38px; border-radius: 10px; background: #f1f5f9; color: #334155; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
        .adb-kpi-l { display: block; font-size: .68rem; letter-spacing: .06em; text-transform: uppercase; color: #6b7280; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .adb-kpi-v { display: block; font-size: 1.5rem; font-weight: 700; color: #111827; line-height: 1.1; font-variant-numeric: tabular-nums; } .adb-kpi-s { display: block; font-size: .7rem; color: #9ca3af; }
        .adb-box { background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; box-shadow: 0 1px 2px rgba(16,24,40,.05); padding: 12px; }
        .adb-seg { display: inline-flex; gap: 6px; flex-wrap: wrap; } .adb-views { display: inline-flex; gap: 4px; overflow-x: auto; max-width: 100%; padding: 3px; background: #f1f5f9; border-radius: 12px; }
        .adb-seg button, .adb-views button { border: 1px solid #e5e7eb; background: #fff; color: #374151; border-radius: 999px; min-height: 34px; padding: 0 12px; font-size: .84rem; font-weight: 500; white-space: nowrap; display: inline-flex; align-items: center; gap: 5px; transition: background .15s, border-color .15s; }
        .adb-views button { border-color: transparent; background: transparent; border-radius: 9px; } .adb-views button.on { background: #111827; color: #fff; }
        .adb-seg button:hover { background: #f9fafb; border-color: #d1d5db; } .adb-seg button.on { background: #111827; border-color: #111827; color: #fff; }
        .adb .form-control, .adb .form-select, .adb .input-group-text { min-height: 38px; border-color: #d1d5db; font-size: .88rem; } .adb .form-control:focus, .adb .form-select:focus { border-color: #9ca3af; box-shadow: 0 0 0 3px rgba(17,24,39,.08); }
        .adb-tb { border-collapse: separate; border-spacing: 0; width: 100%; }
        .adb-tb thead th { background: #f9fafb; color: #6b7280; font-size: .7rem; letter-spacing: .06em; text-transform: uppercase; font-weight: 600; padding: 10px 10px; border-top: 1px solid #e5e7eb; border-bottom: 1px solid #e5e7eb; white-space: nowrap; }
        .adb-tb td { padding: 11px 10px; vertical-align: middle; font-size: .86rem; border-bottom: 1px solid #f0f1f3; background: #fff; } .adb-tb tbody tr { cursor: pointer; } .adb-tb tbody tr:hover td { background: #f9fafb; }
        .adb-tb tr.late td:first-child { box-shadow: inset 3px 0 0 #d97706; } .adb-tb tr.today td:first-child { box-shadow: inset 3px 0 0 #111827; } .adb-tb tr.arrived td:first-child { box-shadow: inset 3px 0 0 #16a34a; }
        .adb-tb tr.sel td { background: #f1f5f9; }
        .adb-no { display: inline-block; white-space: nowrap; background: #f3f4f6; color: #111827; border: 1px solid #e5e7eb; border-radius: 6px; padding: 2px 8px; font-weight: 700; font-size: .78rem; font-variant-numeric: tabular-nums; }
        .adb-plate { display: inline-flex; background: #fde047; color: #111; border: 1px solid #a16207; border-radius: 5px; padding: 0 7px; font-weight: 800; font-size: .76rem; letter-spacing: .05em; white-space: nowrap; }
        .adb-pill { display: inline-flex; align-items: center; gap: 4px; border-radius: 999px; padding: 1px 9px; font-size: .72rem; font-weight: 600; white-space: nowrap; }
        .adb-go { border: 0; border-radius: 8px; color: #fff; font-weight: 600; font-size: .8rem; padding: 7px 12px; background: #111827; display: inline-flex; align-items: center; gap: 5px; } .adb-go:hover:not(:disabled) { background: #1f2937; } .adb-go:disabled { opacity: .55; }
        .adb .adb-x { border: 1px solid #e5e7eb; border-radius: 8px; background: #fff; color: #6b7280; padding: 5px 7px; line-height: 1; } .adb .adb-x:hover:not(:disabled) { background: #f3f4f6; color: #111827; } .adb .adb-x:disabled { opacity: .55; }
        .adb-acts { display: inline-flex; align-items: center; gap: 6px; }
        .adb-mback { position: fixed; inset: 0; z-index: 1999; }
        .adb-menu { position: fixed; z-index: 2000; min-width: 220px; background: #fff; border: 1px solid #e5e7eb; border-radius: 10px; box-shadow: 0 12px 30px rgba(15,23,42,.18); padding: 6px; font-size: .86rem; }
        .adb-mi { display: flex; align-items: center; gap: 9px; width: 100%; border: 0; background: none; text-align: left; padding: 7px 10px; border-radius: 7px; color: #1f2937; } .adb-mi:hover { background: #f1f5f9; } .adb-mi.danger { color: #b91c1c; } .adb-mi.danger:hover { background: #fef2f2; }
        .adb-msep { height: 1px; background: #eef0f3; margin: 5px 4px; }
        .adb-ct { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 50%; color: #fff !important; text-decoration: none; } .adb-call { background: #374151; } .adb-wa { background: #16a34a; }
        .adb-card { background: #fff; border: 1px solid #e5e7eb; border-left: 4px solid #cbd5e1; border-radius: 12px; padding: 10px 12px; cursor: pointer; box-shadow: 0 1px 2px rgba(16,24,40,.05); } .adb-card.late { background: #fffbeb; }
        .adb-day { font-size: .78rem; letter-spacing: .05em; text-transform: uppercase; font-weight: 700; color: #475569; margin: 14px 2px 6px; display: flex; align-items: center; gap: 8px; } .adb-day span { background: #e2e8f0; color: #334155; border-radius: 999px; padding: 0 8px; font-size: .7rem; }
        .adb-bulk { position: sticky; bottom: 12px; z-index: 20; margin-top: 12px; background: #111827; color: #fff; border-radius: 12px; padding: 8px 12px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; box-shadow: 0 10px 25px rgba(15,23,42,.35); }
        .adb-bulk .btn { border-radius: 8px; font-size: .82rem; font-weight: 600; }
      `}</style>

      {/* KPI cards: click one to filter the list */}
      <div className="adb-kpis">
        <Kpi icon="mdi:calendar-today" label="Today" value={live.today ?? 0} sub="waiting today" on={kpiOn("today")} onClick={() => kpi("today")} />
        <Kpi icon="mdi:calendar-arrow-right" label="Tomorrow" value={live.tomorrow ?? 0} on={kpiOn("tomorrow")} onClick={() => kpi("tomorrow")} />
        <Kpi icon="mdi:clock-alert-outline" label="Late" value={live.late ?? 0} sub="time has passed" warn={live.late > 0} on={kpiOn("late")} onClick={() => kpi("late")} />
        <Kpi icon="mdi:timer-sand" label="Waiting" value={live.pending ?? 0} sub="all dates" on={kpiOn("waiting")} onClick={() => kpi("waiting")} />
        <Kpi icon="mdi:car-clock" label="Arrived" value={live.arrived ?? 0} sub="not yet a job" on={kpiOn("arrived")} onClick={() => kpi("arrived")} />
        <Kpi icon="mdi:phone-alert-outline" label="Not confirmed" value={live.unconfirmed ?? 0} sub="today & tomorrow" warn={live.unconfirmed > 0} on={kpiOn("unconfirmed")} onClick={() => kpi("unconfirmed")} />
        <Kpi icon="mdi:check-decagram-outline" label="Converted" value={rg.conversionRate == null ? "-" : `${rg.conversionRate}%`} sub={`last ${days} days`} on={view === "analytics"} onClick={() => kpi("analytics")} />
        <Kpi icon="mdi:account-off-outline" label="No-show" value={rg.noShowRate == null ? "-" : `${rg.noShowRate}%`} sub={`last ${days} days`} on={false} onClick={() => kpi("analytics")} />
      </div>

      {/* view switch + tools */}
      <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
        <div className="adb-views" role="tablist" aria-label="View">{VIEWS.map(([k, l, ic]) => <button key={k} type="button" role="tab" aria-selected={view === k} className={view === k ? "on" : ""} onClick={() => setView(k)}><Icon icon={ic} width="17" height="17" />{l}</button>)}</div>
        <div className="ms-auto d-flex gap-2 align-items-center">
          {(isFetching || statsBusy) && <Spinner size="sm" />}
          <Button variant="dark" size="sm" className="d-inline-flex align-items-center gap-1 fw-semibold" style={{ minHeight: 36, borderRadius: 9 }} onClick={() => setNewAppt({})}><Icon icon="mdi:calendar-plus" width="17" height="17" />New appointment</Button>
          {view !== "analytics" && <>
            <Button variant="outline-dark" size="sm" className="d-inline-flex align-items-center gap-1 fw-semibold" style={{ minHeight: 36, borderRadius: 9 }} onClick={exportCsv} disabled={!rows.length} title="Download as CSV (opens in Excel)"><Icon icon="mdi:file-excel-outline" width="17" height="17" /><span className="d-none d-md-inline">Export</span></Button>
            <Button variant="outline-dark" size="sm" className="d-inline-flex align-items-center gap-1 fw-semibold" style={{ minHeight: 36, borderRadius: 9 }} onClick={printIt} disabled={!rows.length} title="Print the sheet"><Icon icon="mdi:printer-outline" width="17" height="17" /><span className="d-none d-md-inline">Print</span></Button>
          </>}
          {meta?.isAdmin && <Button variant="outline-dark" size="sm" className="d-inline-flex align-items-center" style={{ minHeight: 36, borderRadius: 9 }} onClick={() => setShowSettings(true)} title="Appointment settings" aria-label="Settings"><Icon icon="mdi:cog-outline" width="18" height="18" /></Button>}
          <Button variant="dark" size="sm" className="d-inline-flex align-items-center gap-1 fw-semibold" style={{ minHeight: 36, borderRadius: 9 }} onClick={refetch} disabled={isFetching}><Icon icon="mdi:refresh" width="17" height="17" /><span className="d-none d-md-inline">Refresh</span></Button>
        </div>
      </div>

      {view === "analytics" ? <AppointmentAnalytics stats={stats} loading={statsBusy} days={days} onDays={setDays} /> : (
        <div className="adb-box">
          {/* filters */}
          <div className="d-flex flex-wrap gap-2 align-items-center mb-2">
            {calendar ? (
              <>
                <div className="d-inline-flex align-items-center gap-1">
                  <Button variant="outline-dark" size="sm" style={{ minHeight: 36, borderRadius: 9 }} onClick={() => nav(-1)} aria-label="Previous"><Icon icon="mdi:chevron-left" width="18" height="18" /></Button>
                  <Button variant="outline-dark" size="sm" className="fw-semibold" style={{ minHeight: 36, borderRadius: 9 }} onClick={() => setAnchor(today)}>Today</Button>
                  <Button variant="outline-dark" size="sm" style={{ minHeight: 36, borderRadius: 9 }} onClick={() => nav(1)} aria-label="Next"><Icon icon="mdi:chevron-right" width="18" height="18" /></Button>
                </div>
                <FormControl type="date" value={anchor} onChange={(e) => e.target.value && setAnchor(e.target.value)} style={{ width: 150 }} aria-label="Go to date" />
                <b className="me-1">{calLabel}</b>
                {view === "day" && scopeAll && <div className="adb-seg"><button type="button" className={groupBy === "department" ? "on" : ""} onClick={() => setGroupBy("department")}>By department</button><button type="button" className={groupBy === "consultant" ? "on" : ""} onClick={() => setGroupBy("consultant")}>By consultant</button></div>}
                <Form.Check type="switch" id="adb-showc" label="Show cancelled" checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)} className="ms-1" />
              </>
            ) : (
              <>
                <div className="adb-seg" role="tablist" aria-label="Status">{STATUS.map(([k, l]) => <button key={k} type="button" className={status === k ? "on" : ""} onClick={() => setStatus(k)}>{l}{k === "PENDING" && live.pending > 0 ? ` (${live.pending})` : ""}</button>)}</div>
                <FormSelect value={flow} onChange={(e) => setFlow(e.target.value)} style={{ width: 150 }} aria-label="Stage" disabled={status !== "PENDING" && status !== "ALL"}>{FLOWS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</FormSelect>
              </>
            )}
            <InputGroup style={{ maxWidth: 280 }}>
              <InputGroup.Text className="bg-white"><Icon icon="mdi:magnify" width="16" height="16" /></InputGroup.Text>
              <FormControl value={q} onChange={(e) => setQ(e.target.value)} placeholder="Plate, customer, phone, APT no" />
            </InputGroup>
            <FormSelect value={dept} onChange={(e) => setDept(e.target.value)} style={{ width: 160 }} aria-label="Department"><option value="">All departments</option>{(meta?.departments || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}<option value="none">No department</option></FormSelect>
            {scopeAll && <FormSelect value={cons} onChange={(e) => setCons(e.target.value)} style={{ width: 170 }} aria-label="Consultant"><option value="">All consultants</option>{(meta?.consultants || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</FormSelect>}
            {filtersOn && <button type="button" className="btn btn-link btn-sm p-0 text-muted" onClick={clearAll}>Clear</button>}
          </div>
          {!calendar && (
            <div className="d-flex flex-wrap gap-2 align-items-center mb-3">
              <div className="adb-seg" role="tablist" aria-label="Day">{DAYS.map(([k, l]) => <button key={k} type="button" className={day === k ? "on" : ""} onClick={() => setDay(k)}>{l}</button>)}</div>
              {day === "CUSTOM" && (
                <div className="d-flex align-items-center gap-1">
                  <FormControl type="date" size="sm" value={df} max={dt || undefined} onChange={(e) => setDf(e.target.value)} style={{ width: 150 }} aria-label="From date" /><span className="text-muted small">to</span>
                  <FormControl type="date" size="sm" value={dt} min={df || undefined} onChange={(e) => setDt(e.target.value)} style={{ width: 150 }} aria-label="To date" />
                </div>
              )}
              <span className="ms-auto small text-muted">{rows.length} appointment{rows.length === 1 ? "" : "s"}{rows.length >= 1000 ? " (first 1000)" : ""}</span>
            </div>
          )}

          {isLoading ? <div className="text-center py-5"><Spinner /></div>
            : isError ? <div className="alert alert-danger py-2 mb-0">Could not load the appointments. <Button size="sm" variant="link" onClick={refetch}>Try again</Button></div>
            : calendar ? <>
              <AppointmentCalendar rows={rows} mode={view} anchor={anchor} groupBy={groupBy} meta={meta} onOpen={open} onMove={move} onNew={setNewAppt} />
              <div className="small text-muted mt-2"><Icon icon="mdi:cursor-move" width="14" height="14" /> Click an empty space to book one there. Drag a waiting appointment to another time{view === "week" ? " or day" : groupBy === "consultant" ? " or consultant" : " or department"} to reschedule it. Amber cells are full.</div>
            </>
            : rows.length === 0 ? <div className="text-center text-muted py-5"><Icon icon="mdi:calendar-check-outline" width="38" height="38" /><div>{status === "PENDING" ? "No appointments waiting" : "No appointments"}{filtersOn ? " for these filters" : ""}</div></div>
            : view === "agenda" ? (
              <div>{groups.map(([d, list]) => (
                <div key={d}><div className="adb-day">{dayHeading(d)} <span>{list.length}</span></div>
                  <div className="d-flex flex-column gap-2">{list.map((a) => <ApptCard key={a.id} a={a} meta={meta} actions={actions} onOpen={open} picked={selected.includes(a.id)} onPick={pick} />)}</div></div>
              ))}</div>
            ) : (
              <>
                <div className="d-md-none d-flex flex-column gap-2">{rows.map((a) => <ApptCard key={a.id} a={a} meta={meta} actions={actions} onOpen={open} picked={selected.includes(a.id)} onPick={pick} />)}</div>
                <div className="d-none d-md-block" style={{ overflowX: "auto" }}>
                  <table className="adb-tb">
                    <thead><tr>
                      <th style={{ width: 34 }}><Form.Check type="checkbox" checked={allPicked} onChange={() => setSelected(allPicked ? [] : rows.map((r) => r.id))} aria-label="Select all" /></th>
                      <th>Appointment</th><th>Date &amp; time</th><th>Customer</th><th>Vehicle</th><th>Department</th><th>Consultant</th><th>Matter</th><th />
                    </tr></thead>
                    <tbody>
                      {rows.map((a) => {
                        const chip = whenChip(a), cls = a.status !== "PENDING" ? "" : a.late ? "late" : a.arrivedAt ? "arrived" : a.appointmentDate === today ? "today" : "";
                        return (
                          <tr key={a.id} className={`${cls} ${selected.includes(a.id) ? "sel" : ""}`} onClick={() => open(a)}>
                            <td onClick={(e) => e.stopPropagation()}><Form.Check type="checkbox" checked={selected.includes(a.id)} onChange={() => pick(a.id)} aria-label={`Select ${a.appointmentNo}`} /></td>
                            <td><span className="adb-no">{a.appointmentNo}</span><div className="mt-1"><StageChip a={a} /></div></td>
                            <td className="text-nowrap">{dateText(a.appointmentDate)}{a.appointmentTime ? ` · ${a.appointmentTime}` : ""}{chip && <div className="mt-1"><span className="adb-pill" style={{ background: chip.bg, color: chip.fg }}>{chip.text}</span></div>}{a.rescheduleCount > 0 && <div className="small text-muted">moved {a.rescheduleCount}×</div>}</td>
                            <td>{a.customerName}<Contact phone={a.phone} /><div className="small text-muted">{a.phone}</div></td>
                            <td><span className="adb-plate">{a.regNo}</span>{a.vehicleType && <div className="small text-muted">{a.vehicleType}</div>}</td>
                            <td>{a.departmentName || "-"}{a.salesOfficer && <div className="small text-muted">{a.salesOfficer}</div>}</td>
                            <td>{a.consultantName || "-"}</td>
                            <td style={{ maxWidth: 200 }} className="text-truncate" title={[a.matter, a.notes && `Note: ${a.notes}`].filter(Boolean).join("\n")}>{a.matter || "-"}{a.notes && <Icon icon="mdi:note-text-outline" width="14" height="14" className="ms-1 text-muted" />}</td>
                            <td className="text-end text-nowrap" onClick={(e) => e.stopPropagation()}><span className="adb-acts"><CreateButton a={a} actions={actions} /><RowMenu a={a} meta={meta} actions={actions} onOpen={open} /></span></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

          {selected.length > 0 && !calendar && (
            <div className="adb-bulk">
              <b>{selected.length} selected</b>
              {(status === "PENDING" || status === "ALL") && <>
                <Button size="sm" variant="light" onClick={async () => { if (await actions.bulkRun(selected, "confirm")) setSelected([]); }}>Confirm</Button>
                <Button size="sm" variant="light" onClick={async () => { if (await actions.bulkRun(selected, "remind")) setSelected([]); }}>SMS reminder</Button>
                {scopeAll && <Button size="sm" variant="light" onClick={async () => { if (await actions.bulkRun(selected, "reassign")) setSelected([]); }}>Change consultant</Button>}
                <Button size="sm" variant="light" onClick={async () => { if (await actions.bulkRun(selected, "no_show")) setSelected([]); }}>No-show</Button>
                <Button size="sm" variant="light" onClick={async () => { if (await actions.bulkRun(selected, "cancel")) setSelected([]); }}>Cancel</Button>
              </>}
              {(status === "NO_SHOW" || status === "CANCELLED" || status === "ALL") && <Button size="sm" variant="light" onClick={async () => { if (await actions.bulkRun(selected, "reopen")) setSelected([]); }}>Reopen</Button>}
              <Button size="sm" variant="outline-light" className="ms-auto" onClick={() => setSelected([])}>Clear</Button>
            </div>
          )}
        </div>
      )}

      <NewAppointmentModal show={!!newAppt} initial={newAppt || undefined} meta={meta} onHide={() => setNewAppt(null)} onCreated={(no) => { setDrawerEdit(false); setDrawerNo(no); }} />
      <AppointmentDrawer apptNo={drawerNo} startEdit={drawerEdit} meta={meta} actions={actions} onClose={() => setDrawerNo(null)} />

      <Modal show={showSettings} onHide={() => setShowSettings(false)} centered>
        <Form onSubmit={saveCfg}>
          <Modal.Header closeButton><Modal.Title style={{ fontSize: "1.05rem" }}>Appointment settings</Modal.Title></Modal.Header>
          <Modal.Body>
            <Form.Group className="mb-3">
              <Form.Label className="fw-semibold">Appointments per hour (one department)</Form.Label>
              <Form.Control name="cap" type="number" min={1} max={50} defaultValue={meta?.settings?.slotCapacity ?? 3} required />
              <Form.Text>When an hour already holds this many waiting appointments of the same department, the calendar turns amber and a new booking asks for confirmation.</Form.Text>
            </Form.Group>
            <Form.Check name="auto" type="switch" id="adb-auto" label="Send automatic SMS reminders" defaultChecked={!!meta?.settings?.autoRemind} />
            <Form.Text>One reminder about a day before and one about 2 hours before the appointment (only for waiting appointments with a time). Off by default; every SMS costs credit.</Form.Text>
          </Modal.Body>
          <Modal.Footer><Button variant="outline-secondary" onClick={() => setShowSettings(false)}>Close</Button><Button variant="dark" type="submit" disabled={saving}>{saving ? <Spinner size="sm" /> : "Save"}</Button></Modal.Footer>
        </Form>
      </Modal>
    </div>
  );
}