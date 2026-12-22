"use client";

import { useEffect, useState } from "react";
import { useFormContext, useFieldArray, useWatch } from "react-hook-form";
import { Button, Col, Form, FormControl, FormSelect, Row } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Field from "./Field";
import CustomerSearch from "./CustomerSearch";
import { useGetDepartmentsQuery, useGetEmployeesQuery } from "@/store/features/apiSlice";
import { useGetCustomerGroupsQuery, useGetCustomerSourcesQuery, useLazyCheckReferralCodeQuery } from "./customerExtrasApi";

export const VEHICLE_TYPES = ["Car", "SUV", "Van", "Jeep", "Pickup / Cab", "Lorry", "Bus", "Motorbike", "Three-wheeler", "Other"];

// a brand-new, completely empty vehicle form (never reuse an old object, so nothing is carried over)
export const emptyVehicle = {
  regNo: "",
  vehicleType: "",
  year: "",
  mileage: "",
  isAppointment: false, // shows the appointment details below (only for vehicles that come with an appointment)
  appointmentDate: "",
  appointmentTime: "",
  appointmentDepartmentId: "",
  salesOfficer: "",
  chassisNo: "",
  engineNo: "",
  tyreSize: "",
  color: "",
  matter: "",
};

// Navigation is controlled by the wizard's Next / Back buttons.
// part = 0 -> Personal Information, part = 1 -> Vehicle Information
// leaving = true -> plays the exit animation
export const ANIM_MS = 400;

const PERSONAL_KEYS = [
  "customerName",
  "nic",
  "companyName",
  "contactNumber",
  "altContactNumber",
  "email",
  "address",
  "profession",
  "birthDate",
  "sourceId",
  "groupId",
  "referredByCode",
  "ownReferralCode",
  "loyaltyPoints",
];

// A section heading: coloured icon bubble, title and a short line under it
function SectionHead({ icon, color = "#111827", title, subtitle, right }) {
  return (
    <div className="d-flex align-items-center gap-2 mb-1">
      <span className="d-inline-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
        style={{ width: 30, height: 30, color: "#fff", background: color, boxShadow: "0 4px 10px -4px rgba(16,24,40,.4)" }}>
        <Icon icon={icon} width="17" height="17" />
      </span>
      <div className="me-auto lh-sm">
        <div className="fw-bold" style={{ fontSize: ".95rem", color: "#101828", letterSpacing: "-.01em" }}>{title}</div>
        {subtitle && <div style={{ fontSize: ".75rem", color: "#667085" }}>{subtitle}</div>}
      </div>
      {right}
    </div>
  );
}

/* ---------- appointment date and time: quick day buttons + time slots, nothing in the past ---------- */
const pad2 = (n) => String(n).padStart(2, "0");
const ymdLocal = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const todayStr = () => ymdLocal(new Date());
const nowHm = () => { const d = new Date(); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const dayChip = (n) => {
  const d = new Date(); d.setDate(d.getDate() + n);
  return { value: ymdLocal(d), label: n === 0 ? "Today" : n === 1 ? "Tomorrow" : d.toLocaleDateString("en-GB", { weekday: "short" }), sub: d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) };
};
const DAY_CHIPS = [0, 1, 2, 3, 4];
const slotLabel = (t) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}:${pad2(m)} ${h >= 12 ? "PM" : "AM"}`; };
const OPEN_H = 8, CLOSE_H = 18;                                    // office hours: 8:00 AM to 6:00 PM
const HOURS = [8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6];                // every hour has only one possible AM/PM
const apOf = (h) => (h >= 8 && h <= 11 ? "AM" : "PM");
const MINUTES = Array.from({ length: 12 }, (_, i) => pad2(i * 5));   // 00, 05 ... 55
const to24 = (h12, ap) => (ap === "AM" ? h12 % 12 : (h12 % 12) + 12);

function ApptWhen({ date, time, errDate, errTime, onDate, onTime }) {
  const today = todayStr();
  const isToday = date === today;
  const now = nowHm();
  const [part, setPart] = useState({ h: "", m: "", ap: "AM" });        // AM is the default; what is chosen so far, before all three are set
  const cur = time ? { h: String((Number(time.slice(0, 2)) % 12) || 12), m: time.slice(3, 5), ap: Number(time.slice(0, 2)) >= 12 ? "PM" : "AM" } : part;
  const set = (k, v) => {
    const n = { ...cur, [k]: v };
    if (k === "h") n.ap = apOf(Number(v));                                 // 8-11 are AM, 12-6 are PM
    if (k === "ap" && n.h && apOf(Number(n.h)) !== v) n.h = "";            // that hour is outside office hours for this AM/PM
    if (to24(Number(n.h || 0), n.ap) >= CLOSE_H && n.m !== "" && n.m !== "00") n.m = "00";   // closes at 6:00 PM sharp
    setPart(n);
    onTime(n.h && n.m !== "" && n.ap ? `${pad2(to24(Number(n.h), n.ap))}:${n.m}` : "");
  };
  // today: an hour is greyed out when all of it has passed
  const hourPassed = (h, ap) => isToday && ap && to24(h, ap) < Number(now.slice(0, 2));
  const pickDate = (v) => { onDate(v); if (v === today && time && time <= now) setPart({ h: "", m: "", ap: "AM" }); };
  const chosenLabel = date && time ? new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "2-digit", month: "long" }) + ` at ${slotLabel(time)}` : "";
  return (
    <div className="aw">
      <div className="aw-lbl">Appointment date <span className="text-danger">*</span></div>
      <div className="aw-days">
        {DAY_CHIPS.map((n) => { const c = dayChip(n); return (
          <button type="button" key={c.value} className={`aw-day ${date === c.value ? "on" : ""}`} onClick={() => pickDate(c.value)}>
            <b>{c.label}</b><small>{c.sub}</small>
          </button>
        ); })}
        <label className={`aw-day aw-pick ${date && !DAY_CHIPS.some((n) => dayChip(n).value === date) ? "on" : ""}`}>
          <b>Other date</b>
          <input type="date" min={today} value={date || ""} onChange={(e) => pickDate(e.target.value && e.target.value < today ? today : e.target.value)} aria-label="Other appointment date" />
        </label>
      </div>
      {errDate && <div className="aw-err">{errDate}</div>}

      <div className="aw-lbl mt-3">Appointment time <span className="text-danger">*</span> <span className="aw-hrs">Open 8:00 AM to 6:00 PM</span></div>
      <div className="aw-time">
        <select className="aw-sel" value={cur.h} onChange={(e) => set("h", e.target.value)} aria-label="Hour">
          <option value="">Hour</option>
          {HOURS.map((h) => <option key={h} value={h} disabled={hourPassed(h, apOf(h))}>{h}</option>)}
        </select>
        <span className="aw-colon">:</span>
        <select className="aw-sel" value={cur.m} onChange={(e) => set("m", e.target.value)} aria-label="Minutes">
          <option value="">Min</option>
          {MINUTES.filter((m) => !(cur.h && to24(Number(cur.h), apOf(Number(cur.h))) >= CLOSE_H && m !== "00")).map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <div className="aw-ap" role="radiogroup" aria-label="AM or PM">
          {["AM", "PM"].map((ap) => <button type="button" key={ap} role="radio" aria-checked={cur.ap === ap} className={cur.ap === ap ? "on" : ""} onClick={() => set("ap", ap)}>{ap}</button>)}
        </div>
      </div>
      {errTime && <div className="aw-err">{errTime}</div>}
      {chosenLabel && <div className="aw-sum"><Icon icon="mdi:calendar-check" width="18" height="18" /> {chosenLabel}</div>}
    </div>
  );
}

/* ---------- Sales Officer: type to search the employees, then pick one ---------- */
function OfficerPicker({ value, onChange }) {
  const { data: rows = [], isLoading } = useGetEmployeesQuery();
  const people = rows
    .filter((p) => p.status !== "Resigned")
    .map((p) => ({ key: p.dbId ?? p.id, name: String(p.name || ""), no: p.id, designation: p.designation }))
    .filter((p) => p.name)
    .sort((a, b) => a.name.localeCompare(b.name));
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const term = q.trim().toLowerCase();
  const list = people.filter((p) => !term || `${p.name} ${p.no || ""} ${p.designation || ""}`.toLowerCase().includes(term)).slice(0, 50);
  const pick = (p) => { onChange(p.name); setQ(""); setOpen(false); };
  const clear = () => { onChange(""); setQ(""); setHi(0); };
  const onKey = (ev) => {
    if (ev.key === "ArrowDown") { ev.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, list.length - 1)); }
    else if (ev.key === "ArrowUp") { ev.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
    else if (ev.key === "Enter" && open) { ev.preventDefault(); if (list[hi]) pick(list[hi]); }
    else if (ev.key === "Escape") setOpen(false);
  };
  return (
    <div className="op-wrap">
      {value && !open ? (
        <div className="op-chip">
          <span className="op-av">{value.trim().charAt(0).toUpperCase()}</span>
          <span className="op-name">{value}</span>
          <button type="button" className="op-x" onClick={clear} aria-label="Change sales officer"><Icon icon="mdi:close" width="16" height="16" /></button>
        </div>
      ) : (
        <>
          <input
            className="op-in" type="text" autoComplete="off" value={q}
            placeholder={isLoading ? "Loading employees..." : "Type a name to search"}
            onChange={(ev) => { setQ(ev.target.value); setOpen(true); setHi(0); }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={onKey}
          />
          {open && (
            <div className="op-list" role="listbox">
              {list.length === 0 && <div className="op-none">{people.length ? "No employee matches" : "No employees found"}</div>}
              {list.map((p, i) => (
                <button type="button" key={p.key} role="option" aria-selected={i === hi} className={`op-item ${i === hi ? "on" : ""}`} onMouseDown={(ev) => ev.preventDefault()} onClick={() => pick(p)}>
                  <span className="op-av">{p.name.charAt(0).toUpperCase()}</span>
                  <span className="op-txt"><b>{p.name}</b><small>{[p.no, p.designation].filter(Boolean).join(" · ")}</small></span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function StageOneForm({
  part = 0,
  leaving = false,
  savedVehicles = [],
  onSavedVehicles = () => {},
}) {
  const {
    register,
    control,
    setValue,
    clearErrors,
    formState: { errors },
  } = useFormContext();

  const { fields, append, remove, replace, update } = useFieldArray({ control, name: "vehicles" });

  const { data: departments = [] } = useGetDepartmentsQuery();
  const customerName = useWatch({ control, name: "customerName" });
  const currentVehicles = useWatch({ control, name: "vehicles" }) || [];

  // "How did you find us?" + the friend's referral code
  const { data: sources = [] } = useGetCustomerSourcesQuery();
  const { data: groups = [] } = useGetCustomerGroupsQuery();
  const sourceId = useWatch({ control, name: "sourceId" });
  const referredByCode = useWatch({ control, name: "referredByCode" });
      const needsReferral = Boolean(sources.find((x) => String(x.id) === String(sourceId))?.requiresReferral);
  const [checkCode] = useLazyCheckReferralCodeQuery();
  const [refState, setRefState] = useState(null); // null | "checking" | { valid, customerName }

  useEffect(() => { setValue("sourceRequiresReferral", needsReferral); }, [needsReferral, setValue]);
  // the "Does this vehicle come with an appointment?" buttons: Yes shows the date / time fields, No clears them
  const setAppointment = (i, on) => {
    const n = (k) => `vehicles.${i}.${k}`;
    setValue(n("isAppointment"), on, { shouldDirty: true, shouldValidate: true });
    if (!on) ["appointmentDate", "appointmentTime", "appointmentDepartmentId", "salesOfficer"].forEach((k) => setValue(n(k), ""));
  };
  useEffect(() => {
    const code = String(referredByCode || "").trim();
    if (!needsReferral || code.length < 4) { setRefState(null); return undefined; }
    let cancelled = false;
    setRefState("checking");
    const t = setTimeout(async () => {
      try {
        const r = await checkCode(code, false).unwrap();
        if (!cancelled) setRefState(r);
      } catch { if (!cancelled) setRefState(null); }
    }, 400);
    return () => { cancelled = true; clearTimeout(t); };
  }, [referredByCode, needsReferral]); // eslint-disable-line react-hooks/exhaustive-deps

  const normReg = (v) => String(v ?? "").toLowerCase().replace(/[\s-]/g, "");
  const isAdded = (v) =>
    currentVehicles.some((x) => normReg(x?.regNo) && normReg(x?.regNo) === normReg(v.regNo));

  // Auto-fill the form when a customer is selected from the search dropdown
  const handleSelectCustomer = (c) => {
    const opts = { shouldDirty: true };
    setValue("customerId", c.customerId || "", opts);
    PERSONAL_KEYS.forEach((key) => setValue(key, c[key] ?? "", opts));
    // Category of the existing customer is auto-selected in Stage 2.
    // If its status is APPROVED, Stage 2 shows only that category and locks it.
    setValue("category", c.categoryName ? c.categoryName.toUpperCase() : "", opts);
    setValue("categoryApprovalStatus", c.categoryApprovalStatus || "", opts);
    // Vehicles are NOT filled automatically. They are offered in the Vehicle Information step.
    onSavedVehicles(c.vehicles || []);
    replace([{ ...emptyVehicle }]);
    clearErrors();
  };

  // Fill the vehicle form from a saved vehicle: use the first empty form, otherwise add a new one
  const fillFromSaved = (v) => {
    // appointment details and the customer matter belong to ONE visit, so they are never copied from the saved vehicle
    const filled = { ...emptyVehicle, ...v, isAppointment: false, appointmentDate: "", appointmentTime: "", appointmentDepartmentId: "", salesOfficer: "", matter: "" };
    const emptyIdx = currentVehicles.findIndex(
      (x) => !x?.regNo && !x?.chassisNo && !x?.engineNo
    );
    if (emptyIdx >= 0) update(emptyIdx, filled);
    else append(filled);
    clearErrors("vehicles");
  };

  const panelClass = `step-panel ${leaving ? "step-exit" : "step-enter"}`;

  return (
    <div className="step-wrapper">
      <style>{`
        .step-wrapper { overflow-x: hidden; }
        .mf-card { background: #fff; border: 1px solid #e4e7ec; border-radius: 12px; padding: 12px 18px 6px; margin-bottom: 10px; box-shadow: 0 1px 2px rgba(16,24,40,.04), 0 8px 24px -16px rgba(16,24,40,.16); }
        .mf-card.mf-vehicle { --mf-card: #111827; }
        @media (max-width: 575.98px) { .mf-card { padding: 16px 14px 4px; border-radius: 14px; } }
        .ap-box { border: 1px solid #e5e7eb; border-radius: 12px; background: #fff; transition: border-color .2s, box-shadow .2s; }
        .ap-box.on { border-color: #9ca3af; box-shadow: 0 0 0 3px rgba(17,24,39,.06); }
        .ap-head { display: flex; align-items: center; gap: 12px; padding: 10px 14px; }
        .ap-ic { width: 36px; height: 36px; border-radius: 10px; background: #f3f4f6; color: #6b7280; display: inline-flex; align-items: center; justify-content: center; flex: none; }
        .ap-box.on .ap-ic { background: #e5e7eb; color: #111827; }
        .ap-box.on .ap-head { background: #f3f4f6; border-radius: 12px 12px 0 0; }
        .ap-title { font-weight: 600; color: #111827; font-size: .95rem; }
        .ap-sub { color: #6b7280; font-size: .8rem; }
        .ap-head { flex-wrap: wrap; padding: 14px 16px; }
        .ap-title { font-size: 1rem; font-weight: 700; }
        .aw { padding: 12px 0 4px; width: 100%; }
        .aw-lbl { font-size: .78rem; font-weight: 700; color: #374151; margin-bottom: 8px; }
        .aw-days { display: flex; flex-wrap: wrap; gap: 8px; }
        .op-wrap { position: relative; }
        .op-in { width: 100%; min-height: 46px; border: 1.5px solid #d1d5db; border-radius: 11px; padding: 0 14px; background: #fff; font-size: 1rem; color: #111827; }
        .op-in:focus { outline: 0; border-color: #111827; box-shadow: 0 0 0 3px rgba(17,24,39,.1); }
        .op-list { position: absolute; z-index: 30; left: 0; right: 0; top: calc(100% + 4px); max-height: 260px; overflow-y: auto; background: #fff; border: 1.5px solid #e5e7eb; border-radius: 12px; box-shadow: 0 12px 28px rgba(0,0,0,.14); padding: 4px; }
        .op-item { display: flex; align-items: center; gap: 10px; width: 100%; border: 0; background: transparent; text-align: left; padding: 8px 10px; border-radius: 9px; min-width: 0; }
        .op-item.on, .op-item:hover { background: #f3f4f6; }
        .op-txt { display: flex; flex-direction: column; min-width: 0; line-height: 1.2; }
        .op-txt b { font-size: .95rem; color: #111827; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .op-txt small { color: #6b7280; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .op-av { flex: 0 0 30px; width: 30px; height: 30px; border-radius: 50%; background: #111827; color: #fff; display: inline-flex; align-items: center; justify-content: center; font-weight: 800; font-size: .85rem; }
        .op-none { padding: 12px; color: #6b7280; text-align: center; }
        .op-chip { display: flex; align-items: center; gap: 10px; min-height: 46px; border: 1.5px solid #111827; border-radius: 11px; padding: 6px 8px 6px 8px; background: #fff; min-width: 0; }
        .op-name { flex: 1 1 auto; min-width: 0; font-weight: 700; color: #111827; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .op-x { flex: 0 0 auto; width: 30px; height: 30px; border: 0; border-radius: 50%; background: #f3f4f6; color: #374151; display: inline-flex; align-items: center; justify-content: center; }
        .aw-hrs { font-weight: 500; color: #6b7280; margin-left: 6px; font-size: 12px; }
        .aw-day { display: inline-flex; flex-direction: column; align-items: center; justify-content: center; min-width: 78px; flex: 1 1 78px; max-width: 150px; min-height: 58px; padding: 6px 12px; border: 1.5px solid #d1d5db; border-radius: 12px; background: #fff; color: #374151; margin: 0; cursor: pointer; line-height: 1.15; }
        .aw-day small { color: #6b7280; font-size: .74rem; } .aw-day:hover { border-color: #111827; }
        .aw-day.on { background: #111827; border-color: #111827; color: #fff; } .aw-day.on small { color: rgba(255,255,255,.75); }
        .aw-pick input { border: 0; outline: 0; background: transparent; color: inherit; font-size: .8rem; width: 100%; min-width: 0; padding: 0; color-scheme: light; } .aw-pick.on input { color-scheme: dark; }
        .aw-time { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .aw-sel { min-height: 46px; min-width: 0; flex: 0 1 100px; border: 1.5px solid #d1d5db; border-radius: 11px; padding: 0 34px 0 14px; -webkit-appearance: none; appearance: none; background: #fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%23374151' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E") no-repeat right 12px center / 14px; font-weight: 700; font-size: 1rem; color: #111827; }
        .aw-sel:focus { outline: 0; border-color: #111827; box-shadow: 0 0 0 3px rgba(17,24,39,.1); }
        .aw-colon { font-weight: 800; font-size: 1.2rem; color: #6b7280; }
        .aw-ap { display: inline-flex; gap: 4px; padding: 4px; background: #f3f4f6; border-radius: 12px; margin-left: 4px; }
        .aw-ap button { min-height: 38px; min-width: 56px; border: 0; border-radius: 9px; background: transparent; color: #4b5563; font-weight: 800; } .aw-ap button.on { background: #111827; color: #fff; }
        .aw-err { color: #b91c1c; font-size: .8rem; margin-top: 6px; }
        .aw-sum { margin-top: 10px; display: inline-flex; align-items: center; gap: 8px; padding: 8px 12px; border-radius: 10px; background: #f3f4f6; color: #111827; font-weight: 600; font-size: .9rem; }
        @media (max-width: 575px) { .aw-day { flex: 1 1 calc(33% - 8px); max-width: none; } .aw-sel { flex: 1 1 0; } .aw-ap { margin-left: 0; width: 100%; } .aw-ap button { flex: 1; } }
        .ap-seg { display: flex; gap: 6px; padding: 4px; background: #f3f4f6; border-radius: 14px; flex: 1 1 340px; min-width: 0; max-width: 100%; }
        .ap-seg button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; flex: 1 1 0; min-width: 0; min-height: 46px; padding: 6px 12px; border: 0; border-radius: 11px; background: transparent; color: #4b5563; font-weight: 700; font-size: .92rem; white-space: normal; text-align: center; line-height: 1.15; transition: background .15s, color .15s; }
        .ap-seg button:hover { color: #111827; background: #e5e7eb; }
        .ap-seg button.on { background: #111827; color: #fff; box-shadow: 0 4px 10px -6px rgba(17,24,39,.6); }
        .ap-seg button:focus-visible { outline: 3px solid rgba(17,24,39,.25); outline-offset: 2px; }
        .ap-head .flex-grow-1 { flex: 1 1 220px; min-width: 0; }
        @media (max-width: 575px) { .ap-seg { flex-direction: column; } }
        .ap-fields .form-control:focus, .ap-fields .form-select:focus { border-color: #374151; box-shadow: 0 0 0 .2rem rgba(17,24,39,.1); }
        .ap-fields { padding: 4px 14px 10px; border-top: 1px solid #f3f4f6; background: #fafafa; border-radius: 0 0 12px 12px; }
        .step-panel { animation-duration: ${ANIM_MS}ms; animation-fill-mode: both; animation-timing-function: ease; }
        .step-enter { animation-name: stepEnter; }
        .step-exit  { animation-name: stepExit; }
        @keyframes stepEnter {
          from { opacity: 0; transform: translateX(24px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        @keyframes stepExit {
          from { opacity: 1; transform: translateX(0); }
          to   { opacity: 0; transform: translateX(-24px); }
        }
        .mf-group { display:flex; align-items:center; gap:6px; margin:8px 0 6px; padding-bottom:4px; border-bottom:1.5px solid #e5e7eb; color:#111827; font-weight:800; font-size:.8rem; letter-spacing:.06em; text-transform:uppercase; }
        .row > .mf-group:first-child { margin-top:0; }
        /* Personal Information: everything fits on one screen, no scrolling */
        .mf-compact .mf-group { margin: 8px 0 4px; padding-bottom: 3px; font-size: .68rem; font-weight: 700; letter-spacing: .12em; color: #667085; border-bottom: 1px solid #eaecf0; }
        .mf-compact .mf-group svg { color: #98a2b3; }
        .mf-compact .row > .mf-group:first-child { margin-top: 2px; }
        .mf-compact .form-control, .mf-compact .form-select { min-height: 36px; height: 36px; padding-top: 2px; padding-bottom: 2px; font-size: .88rem; color: #101828; background-color: #fff; border: 1px solid #d0d5dd; border-radius: 8px; box-shadow: 0 1px 2px rgba(16,24,40,.04); transition: border-color .15s, box-shadow .15s; }
        .mf-compact .form-control::placeholder { color: #98a2b3; }
        .mf-compact .form-control:hover:not(:focus):not([readonly]), .mf-compact .form-select:hover:not(:focus) { border-color: #98a2b3; }
        .mf-compact .form-control:focus, .mf-compact .form-select:focus { border-color: #344054; box-shadow: 0 0 0 4px rgba(52,64,84,.1); }
        .mf-compact .form-control[readonly] { background: #f9fafb; color: #667085; }
        .mf-compact textarea.form-control { height: 36px; min-height: 36px; resize: none; padding-top: 7px; }
        .mf-compact label, .mf-compact .form-label { margin-bottom: 2px; font-size: .74rem; font-weight: 600; letter-spacing: .02em; color: #344054; }
        .mf-compact .row > [class*="col"] { margin-bottom: 2px !important; }
        .mf-compact .mb-3, .mf-compact .mb-2 { margin-bottom: 4px !important; }
        .mf-vehicle .ap-head { padding: 6px 12px; gap: 10px; }
        .mf-vehicle .ap-ic { width: 30px; height: 30px; }
        .mf-vehicle .ap-title { font-size: .92rem; }
        .mf-vehicle .ap-sub { font-size: .74rem; }
        .mf-vehicle .ap-seg { padding: 3px; }
        .mf-vehicle .ap-seg button { min-height: 34px; padding: 3px 10px; font-size: .86rem; }
        @media (prefers-reduced-motion: reduce) {
          .step-panel { animation: none; }
        }
      `}</style>

      {/* PERSONAL INFORMATION */}
      {part === 0 && (
        <div className={panelClass}>
          <CustomerSearch onSelect={handleSelectCustomer} />

          <div className="mf-card mf-compact" style={{ "--mf-accent": "#111827" }}>
            <SectionHead icon="mdi:account-circle-outline" color="#111827" title="Personal Information" subtitle="Who is the customer? Name and contact number are required." />
<Row>
              <Col xs={12} className="mf-group"><Icon icon="mdi:account-outline" width="17" height="17" /> Customer details</Col>
              <Field md="3" label="Customer ID (ERP System)" icon="mdi:identifier">
                <FormControl
                  type="text"
                  {...register("customerId")}
                  placeholder="Auto-generated by ERP"
                  readOnly
                  tabIndex={-1}
                />
              </Field>
              <Field md="3" label="Customer Name" required icon="mdi:account-outline" error={errors.customerName?.message}>
                <FormControl type="text" {...register("customerName")} placeholder="Enter customer name" />
              </Field>
              <Field md="3" label="NIC / Passport No." icon="mdi:card-account-details-outline" error={errors.nic?.message}>
                <FormControl type="text" {...register("nic")} placeholder="Enter NIC / Passport number" />
              </Field>
              <Field md="3" label="Date of Birth" icon="mdi:cake-variant-outline" error={errors.birthDate?.message}>
                <FormControl type="date" max={new Date().toISOString().slice(0, 10)} {...register("birthDate")} />
              </Field>
              <Col xs={12} className="mf-group"><Icon icon="mdi:phone-outline" width="17" height="17" /> Contact</Col>
              <Field md="3" label="Contact Number" required icon="mdi:phone-outline" error={errors.contactNumber?.message}>
                <FormControl type="tel" {...register("contactNumber")} placeholder="07XXXXXXXX" />
              </Field>
              <Field md="3" label="WhatsApp Number" icon="mdi:whatsapp" error={errors.altContactNumber?.message}>
                <FormControl type="tel" {...register("altContactNumber")} placeholder="07XXXXXXXX" />
              </Field>
              <Field md="3" label="Email Address" icon="mdi:email-outline" error={errors.email?.message}>
                <FormControl type="email" {...register("email")} placeholder="name@example.com" />
              </Field>
              <Field md="3" label="Company Name" icon="mdi:domain" error={errors.companyName?.message}>
                <FormControl type="text" {...register("companyName")} placeholder="Enter company name" />
              </Field>
              <Col xs={12} className="mf-group"><Icon icon="mdi:account-group-outline" width="17" height="17" /> Customer profile</Col>
              <Field md="3" label="Customer Category" icon="mdi:account-group-outline" error={errors.groupId?.message}>
                <FormSelect {...register("groupId")}>
                  <option value="">Select</option>
                  {groups.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </FormSelect>
              </Field>
              <Field md="3" label="Profession" icon="mdi:briefcase-outline" error={errors.profession?.message}>
                <FormControl type="text" {...register("profession")} placeholder="Enter profession" />
              </Field>
              <Field md="3" label="How did you find us?" icon="mdi:bullhorn-outline" error={errors.sourceId?.message}>
                <FormSelect {...register("sourceId")}>
                  <option value="">Select</option>
                  {sources.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </FormSelect>
              </Field>
              {needsReferral && (
                <Field
                  md="3" label="Friend's Referral Code (optional)" icon="mdi:ticket-percent-outline" error={errors.referredByCode?.message}
                  hint={
                    refState === "checking" ? "Checking..." :
                    refState && refState.valid ? <span className="text-success fw-semibold">✓ {refState.customerName} ({refState.customerId})</span> :
                    refState && !refState.valid ? <span className="text-danger fw-semibold">This referral code was not found</span> :
                    "Ask your friend for his / her code (e.g. KAZ-7H3QPM)"
                  }
                >
                  <FormControl type="text" autoComplete="off" style={{ textTransform: "uppercase", letterSpacing: ".06em" }} {...register("referredByCode")} placeholder="KAZ-XXXXXX" />
                </Field>
              )}
              <Field md="12" label="Address" icon="mdi:map-marker-outline" error={errors.address?.message}>
                <FormControl as="textarea" rows={1} maxLength={250} {...register("address")} placeholder="House no, street, town (printed on the tax invoice)" />
              </Field>
            </Row>
          </div>
        </div>
      )}

      {/* VEHICLE INFORMATION */}
      {part === 1 && (
        <div className={panelClass}>
          <SectionHead icon="mdi:car-outline" color="#111827" title="Vehicle Information" subtitle="Only the registration number is required." />

          {savedVehicles.length > 0 && (
            <div className="rounded-4 p-2 mb-2" style={{ background: "#f3f4f6", border: "1px solid #d1d5db", boxShadow: "0 8px 20px -12px rgba(17,24,39,.12)" }}>
              <div className="fw-bold small mb-1" style={{ color: "#450a0a" }}>
                <Icon icon="mdi:car-search-outline" width="20" height="20" /> Saved vehicles
                {customerName ? ` of ${customerName}` : ""} (select to fill the form)
              </div>
              <div className="d-flex flex-wrap gap-2">
                {savedVehicles.map((v) => {
                  const added = isAdded(v);
                  return (
                    <div
                      key={v.regNo}
                      className="d-flex flex-wrap justify-content-between align-items-center gap-2 rounded-3 bg-white py-1 px-2"
                      style={{ border: added ? "1.5px solid #111827" : "1.5px solid #d1d5db" }}
                    >
                      <div>
                        <span className="d-inline-block fw-bold px-2 rounded" style={{ fontSize: ".92rem", letterSpacing: ".06em", background: "#fef9c3", border: "1.5px solid #1e293b", color: "#0f172a", lineHeight: 1.35 }}>{v.regNo}</span>
                        <div className="small text-muted mt-1">
                          {[v.vehicleType, v.year, v.color, v.mileage && `${v.mileage} km`].filter(Boolean).join(" · ")}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant={added ? "success" : undefined}
                        style={added ? undefined : { background: "#ea580c", borderColor: "#ea580c", color: "#fff" }}
                        disabled={added}
                        onClick={() => fillFromSaved(v)}
                      >
                        {added ? (
                          <>
                            <Icon icon="mdi:check" width="16" height="16" /> Added
                          </>
                        ) : (
                          "Use this vehicle"
                        )}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {fields.map((field, index) => {
            const e = errors.vehicles?.[index] || {};
            const name = (key) => `vehicles.${index}.${key}`;

            return (
              <div key={field.id} className="mf-card mf-vehicle mf-compact" style={{ "--mf-accent": "#111827" }}>
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-1">
                  <div className="d-flex align-items-center gap-2">
                    <span className="d-inline-flex align-items-center justify-content-center rounded-circle fw-bold text-white" style={{ width: 26, height: 26, background: "#111827", fontSize: ".85rem" }}>{index + 1}</span>
                    <span className="fw-bold">Vehicle {index + 1}</span>
                  </div>
                  {fields.length > 1 && (
                    <Button variant="outline-danger" size="sm" className="rounded-pill" onClick={() => remove(index)}>
                      <Icon icon="mdi:delete-outline" width="18" height="18" /> Remove
                    </Button>
                  )}
                </div>

                <Row>
                  <Field md="3" label="Vehicle Registration Number" required icon="mdi:card-text-outline" error={e.regNo?.message}>
                    <FormControl autoComplete="off" type="text" {...register(name("regNo"))} placeholder="e.g. CAB-1234" />
                  </Field>
                  <Field md="3" label="Vehicle Type" icon="mdi:car-estate" error={e.vehicleType?.message}>
                    <FormSelect autoComplete="off" {...register(name("vehicleType"))}>
                      <option value="">Select vehicle type</option>
                      {VEHICLE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </FormSelect>
                  </Field>
                  <Field md="3" label="Year of Manufacture" icon="mdi:calendar-outline" error={e.year?.message}>
                    <FormControl autoComplete="off" type="number" {...register(name("year"))} placeholder="e.g. 2018" />
                  </Field>
                  <Field md="3" label="Mileage (km)" icon="mdi:speedometer" error={e.mileage?.message}>
                    <FormControl autoComplete="off" type="number" {...register(name("mileage"))} placeholder="Enter mileage" />
                  </Field>
                  <Field md="3" label="Colour" icon="mdi:palette-outline" error={e.color?.message}>
                    <FormControl autoComplete="off" type="text" {...register(name("color"))} placeholder="Enter colour" />
                  </Field>
                  <Field md="3" label="Chassis Number" icon="mdi:numeric" error={e.chassisNo?.message}>
                    <FormControl autoComplete="off" type="text" {...register(name("chassisNo"))} placeholder="Enter chassis number" />
                  </Field>
                  <Field md="3" label="Engine Number" icon="mdi:engine-outline" error={e.engineNo?.message}>
                    <FormControl autoComplete="off" type="text" {...register(name("engineNo"))} placeholder="Enter engine number" />
                  </Field>
                  <Field md="3" label="Tyre Size" icon="mdi:tire" error={e.tyreSize?.message}>
                    <FormControl autoComplete="off" type="text" {...register(name("tyreSize"))} placeholder="e.g. 205/55 R16" />
                  </Field>
                  <Col md="12" className="mb-2">
                    <div className={`ap-box ${currentVehicles[index]?.isAppointment ? "on" : ""}`}>
                      <div className="ap-head">
                        <span className="ap-ic"><Icon icon="mdi:calendar-clock" width="20" height="20" /></span>
                        <div className="flex-grow-1">
                          <div className="ap-title">Does this vehicle come with an appointment?</div>
                          <div className="ap-sub">{currentVehicles[index]?.isAppointment ? "Date and time are required. No job is started now; the appointment is listed in Appointments." : "Choose “Yes” if the customer booked a visit. Otherwise the job starts when you finish."}</div>
                        </div>
                        <div className="ap-seg" role="radiogroup" aria-label="Does this vehicle come with an appointment?">
                          <button type="button" role="radio" aria-checked={!currentVehicles[index]?.isAppointment} className={!currentVehicles[index]?.isAppointment ? "on" : ""}
                            onClick={() => setAppointment(index, false)}>
                            <Icon icon="mdi:car-wrench" width="20" height="20" /> No, start the job now
                          </button>
                          <button type="button" role="radio" aria-checked={!!currentVehicles[index]?.isAppointment} className={currentVehicles[index]?.isAppointment ? "on" : ""}
                            onClick={() => setAppointment(index, true)}>
                            <Icon icon="mdi:calendar-check" width="20" height="20" /> Yes, it has an appointment
                          </button>
                        </div>
                      </div>
                      {currentVehicles[index]?.isAppointment && (
                        <Row className="ap-fields g-0">
                          <Col md="12" className="mb-2">
                            <ApptWhen
                              date={currentVehicles[index]?.appointmentDate || ""} time={currentVehicles[index]?.appointmentTime || ""}
                              errDate={e.appointmentDate?.message} errTime={e.appointmentTime?.message}
                              onDate={(v) => {
                                setValue(name("appointmentDate"), v, { shouldDirty: true, shouldValidate: true });
                                const t = currentVehicles[index]?.appointmentTime;
                                if (v === todayStr() && t && t <= nowHm()) setValue(name("appointmentTime"), "", { shouldDirty: true });   // that time has passed today
                              }}
                              onTime={(v) => setValue(name("appointmentTime"), v, { shouldDirty: true, shouldValidate: true })}
                            />
                          </Col>
                          <Field label="Department" icon="mdi:domain" error={e.appointmentDepartmentId?.message}>
                            <FormSelect autoComplete="off" {...register(name("appointmentDepartmentId"))}>
                              <option value="">Select department</option>
                              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                            </FormSelect>
                          </Field>
                          <Field label="Sales Officer" icon="mdi:account-tie-outline" error={e.salesOfficer?.message}>
                            <OfficerPicker value={currentVehicles[index]?.salesOfficer || ""} onChange={(v) => setValue(name("salesOfficer"), v, { shouldDirty: true, shouldValidate: true })} />
                          </Field>
                        </Row>
                      )}
                    </div>
                  </Col>
                  <Field label="Customer Matter in Brief" md="12" icon="mdi:message-text-outline">
                    <FormControl
                      as="textarea"
                      rows={1}
                      {...register(name("matter"))}
                      placeholder="Describe the customer's matter briefly"
                    />
                  </Field>
                </Row>
              </div>
            );
          })}

          {typeof errors.vehicles?.message === "string" && (
            <p className="text-danger">{errors.vehicles.message}</p>
          )}

          <div className="d-grid d-sm-block">
            <Button variant="dark" className="rounded-pill px-4 fw-bold border-0" style={{ minHeight: 46, background: "#111827", boxShadow: "0 6px 14px -8px rgba(17,24,39,.4)" }} onClick={() => append({ ...emptyVehicle })}>
              <Icon icon="mdi:car-plus" width="20" height="20" /> Add a Vehicle
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}