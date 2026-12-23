"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Badge, Button, ButtonGroup, Card, Col, Form, FormControl, InputGroup, ProgressBar, Row, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import JobStartBadge from "./JobStartBadge";
import { useGetJobBayStatusQuery } from "./bayStationApi"; // badge: sent to a bay, not finished yet
import { useGetBayDepartmentQuery, useGetDamageReportDepartmentQuery, useGetEvidenceDepartmentQuery, useGetTeamDepartmentQuery } from "@/store/features/apiSlice";
// Same folder: the View modal (customer + vehicle + job details + timeline) and the department icons / colours.
import JobDetailsModal from "./JobDetailsModal";
import JobsTabs from "./JobsTabs"; // ALL / Mechanical / Wash ... tab links
import ComplaintModal from "./ComplaintModal"; // Stage 5: customer complaint recording / review
import BayAllocationModal from "./BayAllocationModal"; // Stage 6 (Wash): bay allocation without a team
import VehicleEvidenceModal from "./VehicleEvidenceModal";
import VehicleJobInspectionModal from "./VehicleJobInspectionModal"; // Mechanical stage 7
import SparePartsModal from "./SparePartsModal"; // Spare Part Review & Order: Vehicle Job Inspection
import CustomerApprovalModal from "./CustomerApprovalModal"; // Customer Approval
import InternalInspectionModal from "./InternalInspectionModal"; // Internal Inspection - 1
import JobActivationModal from "./JobActivationModal"; // Job Activation
import InspectionSheetModal from "./InspectionSheetModal"; // Inspection sheet (created in Vehicle Job Inspection)
import JobReportsCell from "./JobReportsCell"; // "Reports" column
import { useGetJobReportsQuery } from "./jobReportsApi";
import InvoiceModal from "./InvoiceModal"; // Invoice + payments (created when the Customer Approval is completed)
import FreeInspectionModal from "./FreeInspectionModal"; // Free Inspection Schedule (after Delivery Review)
import DeliveryReviewModal from "./DeliveryReviewModal"; // Delivery Review (after Handover Readiness)
import HandoverCheckModal from "./HandoverCheckModal"; // Handover readiness (after Job Completed)
import JobEndModal from "./JobEndModal"; // Job Completed / copy the job card to the Account Department
import DeptTransferModal from "./DeptTransferModal"; // Transfer to other departments (after the review)
import TeamReviewModal from "./TeamReviewModal"; // Review Team Inspection Sheet (Department Head)
import TeamInspectionModal from "./TeamInspectionModal"; // Team Self-Inspection (after Job Activation)
import ExtraJobScopeModal from "./ExtraJobScopeModal"; // Extra Job Scope (only once the job is activated)
import DamageReportModal from "./DamageReportModal"; // Stage 8: vehicle damages report (can be skipped)
import VehicleJobCheckModal from "./VehicleJobCheckModal"; // Wash: Vehicle Job Inspection checklist (after the damages report)
import { useGetJobCheckDepartmentQuery } from "./jobCheckApi";
import WashTeamInspectionModal from "./WashTeamInspectionModal"; // Wash: Team Self-Inspection (after the job inspection)
import { useGetTeamCheckDepartmentQuery } from "./teamCheckApi";
import WashDryingAreaModal from "./WashDryingAreaModal"; // Wash: Drying Area (after the team self-inspection)
import { useGetDryingCheckDepartmentQuery } from "./dryingCheckApi";
import WashInternalInspectionModal from "./WashInternalInspectionModal"; // Wash: Internal Inspection 2 (after the drying area)
import { useGetInternalCheckDepartmentQuery } from "./internalCheckApi";
import WashDeliveryReviewModal from "./WashDeliveryReviewModal"; // Wash: Delivery Review + OTP (after the delivery arrangement)
import { useGetWashDeliveryDepartmentQuery } from "./washDeliveryApi";
import TeamAllocationModal from "./TeamAllocationModal"; // Stage 6: team allocation (team, bay, team leader, PPE ...)
import { useGetDeptJobCountsQuery, useGetDeptJobsPageQuery } from "./deptJobsApi"; // Completed / Cancelled tabs: loaded page by page
import { usePermissions } from "./permissionsApi"; // action permissions (button shown only when allowed)
import ManageTeamsBaysModal from "./ManageTeamsBaysModal"; // create / edit teams and bays any time (not only at stage 6)
import { getDepartmentUi } from "./departmentConfig";

/* ----------------------------- helpers ----------------------------- */
const fmtDate = (iso) => {
  const d = new Date(iso);
  return isNaN(d) ? "-" : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

// "2h 15m" since a given time
const since = (iso) => {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "-";
  const mins = Math.floor(ms / 60000);
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  return `${m}m`;
};

// "today" | "upcoming" | "past" | "" (no appointment): used for the Appointment column and the row tint
const apptState = (job) => {
  if (!job.appointmentDate) return "";
  const t = todayStr();
  return job.appointmentDate === t ? "today" : job.appointmentDate > t ? "upcoming" : "past";
};
const apptRowClass = (j) => (apptState(j) === "upcoming" ? "dd-up" : apptState(j) === "today" ? "dd-today" : "");

// "5m" / "2h 10m" / "3d 4h" since a time (Updated column)
const agoText = (iso) => (iso ? `${since(iso)} ago` : "-");

const todayStr = () => new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD in local time

// A live job whose current stage has been open longer than this is "overdue" (red badge + Overdue chip). Same as the Jobs Dashboard.
const OVERDUE_HOURS = 24;
const stageMins = (j) => (j.status === "IN_PROGRESS" && j.stageStartedAt ? Math.floor((Date.now() - new Date(j.stageStartedAt).getTime()) / 60000) : NaN);
const isOverdue = (j) => stageMins(j) >= OVERDUE_HOURS * 60;
// Sri Lankan numbers: 0771234567 -> 94771234567 (wa.me needs the country code, digits only)
const waNumber = (n) => {
  const d = String(n || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("94")) return d;
  return d.startsWith("0") ? `94${d.slice(1)}` : `94${d}`;
};

// One tap: call or WhatsApp the customer
function ContactButtons({ job, size = 40 }) {
  const tel = String(job.contactNumber || "").replace(/[^\d+]/g, "");
  if (!tel) return null;
  const stop = (e) => e.stopPropagation();
  const style = { width: size, height: size };
  return (
    <span className="d-inline-flex gap-1 flex-shrink-0">
      <a href={`tel:${tel}`} onClick={stop} className="da-contact da-call" style={style} title={`Call ${job.contactNumber}`} aria-label="Call customer">
        <Icon icon="mdi:phone" width="20" height="20" />
      </a>
      <a href={`https://wa.me/${waNumber(job.contactNumber)}`} target="_blank" rel="noopener noreferrer" onClick={stop} className="da-contact da-wa" style={style} title="WhatsApp" aria-label="WhatsApp customer">
        <Icon icon="mdi:whatsapp" width="20" height="20" />
      </a>
    </span>
  );
}

// "in stage 3h 10m", or a red "Overdue · 1d 3h" once the stage is open longer than OVERDUE_HOURS
function StageTime({ job }) {
  const mins = stageMins(job);
  if (!Number.isFinite(mins) || mins < 0) return null;
  const text = since(job.stageStartedAt);
  return isOverdue(job) ? (
    <span className="da-stuck d-inline-flex align-items-center gap-1" title="This stage has been open for a long time">
      <Icon icon="mdi:alert-circle" width="14" height="14" /> Overdue · {text}
    </span>
  ) : (
    <span className="small text-muted d-inline-flex align-items-center gap-1"><Icon icon="mdi:timer-sand" width="14" height="14" /> in stage {text}</span>
  );
}

// left bar of a job card: red = this stage is open too long, green = completed, grey = cancelled (appointment colours win)
const toneOf = (j) => (j.status === "COMPLETED" ? "dd-done" : j.status === "CANCELLED" ? "dd-off" : isOverdue(j) ? "dd-late" : "");
const cardClass = (j) => apptRowClass(j) || toneOf(j);
const initialOf = (n) => (n || "?").trim().charAt(0).toUpperCase();

// The filters and the column titles stay on top while the list scrolls. They stop right under the app's fixed top bar:
// its height is measured on the screen (only a short fixed / sticky element that touches the top of the screen counts).
function useStickyTop() {
  const [top, setTop] = useState(0);
  useEffect(() => {
    const measure = () => {
      let best = 0;
      const bar = document.querySelector(".dd-stickybar");
      for (const x of [Math.floor(window.innerWidth * 0.5), Math.floor(window.innerWidth * 0.1)]) {
        for (const el of document.elementsFromPoint(x, 4)) {
          if (el.closest(".dd-stickybar")) continue;
          for (let n = el; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
            if (bar && n.contains(bar)) break; // a wrapper around the whole page is not a top bar
            const pos = getComputedStyle(n).position;
            if (pos !== "fixed" && pos !== "sticky") continue;
            const r = n.getBoundingClientRect();
            if (r.top <= 8 && r.bottom > 20 && r.bottom <= 220) best = Math.max(best, r.bottom);
          }
        }
      }
      setTop(best > 0 ? Math.round(best) - 1 : 0);
    };
    measure();
    const t = setTimeout(measure, 800);
    window.addEventListener("resize", measure);
    return () => { clearTimeout(t); window.removeEventListener("resize", measure); };
  }, []);
  return top;
}

// the Reports chips can be many: show about two rows, "Show all" opens the rest
function ReportsBox({ children }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  const [over, setOver] = useState(false);
  useEffect(() => { const el = ref.current; if (el) setOver(el.scrollHeight > 64); });
  return (
    <div>
      <div ref={ref} className={`dd-rep-in ${open ? "open" : ""}`}>{children}</div>
      {(over || open) && <button type="button" className="dd-rep-t" onClick={() => setOpen((v) => !v)}>{open ? "Show less" : "Show all"}<Icon icon={open ? "mdi:chevron-up" : "mdi:chevron-down"} width="14" height="14" /></button>}
    </div>
  );
}

/* ----------------------------- small components ----------------------------- */
// Appointment column (same as the Jobs Dashboard "All" tab): date / time chip + sales officer + appointment department
function AppointmentCell({ job }) {
  const st = apptState(job);
  if (!st) return <span className="small text-muted">Walk-in</span>;
  const color = st === "today" ? "#c8102e" : st === "past" ? "#64748b" : "#15803d";
  return (
    <div style={{ minWidth: 0 }}>
      <span className="d-inline-flex align-items-center gap-1 rounded-pill px-2 py-1 fw-semibold small text-nowrap"
        style={{ color, background: `color-mix(in srgb, ${color} 10%, white)`, border: `1px solid color-mix(in srgb, ${color} 35%, white)` }}>
        <Icon icon="mdi:calendar-check-outline" width="15" height="15" />
        {st === "today" ? "Today" : fmtDate(job.appointmentDate)}{job.appointmentTime ? ` · ${job.appointmentTime}` : ""}
      </span>
      {(job.salesOfficer || job.appointmentDepartmentName) && (
        <div className="small text-muted mt-1 lh-sm">
          {job.salesOfficer && <div><Icon icon="mdi:account-tie-outline" width="13" height="13" style={{ color: "#c8102e" }} /> {job.salesOfficer}</div>}
          {job.appointmentDepartmentName && <div><Icon icon="mdi:domain" width="13" height="13" style={{ color: "#c8102e" }} /> {job.appointmentDepartmentName}</div>}
        </div>
      )}
    </div>
  );
}

function StatCard({ icon, label, value, color }) {
  // phones: smaller icon / number / padding and the label stays on one line
  return (
    <Card className="h-100 dd-stat" style={{ borderRadius: 12, border: "1px solid #e5e7eb", boxShadow: "0 1px 2px rgba(16,24,40,.05)" }}>
      <style>{`
        .dd-stat-body { gap: 10px; padding: .85rem 1rem; }
        .dd-stat-icon { width: 40px; height: 40px; }
        .dd-stat-val { font-size: 1.7rem; color: #111827; font-variant-numeric: tabular-nums; }
        .dd-stat-label { font-size: .72rem; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: #6b7280; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        @media (max-width: 575.98px) {
          .dd-stat-body { gap: 8px; padding: .6rem .7rem; }
          .dd-stat-icon { width: 34px; height: 34px; }
          .dd-stat-icon svg { width: 18px; height: 18px; }
          .dd-stat-val { font-size: 1.35rem; }
          .dd-stat-label { font-size: .64rem; letter-spacing: .03em; }
        }
      `}</style>
      <Card.Body className="d-flex align-items-center justify-content-between dd-stat-body">
        <div style={{ minWidth: 0 }}>
          <div className="dd-stat-label">{label}</div>
          <div className="dd-stat-val fw-bold lh-1 mt-1">{value}</div>
        </div>
        <span
          className="dd-stat-icon rounded-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
          style={{ color, backgroundColor: `color-mix(in srgb, ${color} 10%, white)` }}
        >
          <Icon icon={icon} width="22" height="22" />
        </span>
      </Card.Body>
    </Card>
  );
}

// Stage column: a coloured status chip with the stage name, and (for departments that use the Job Activation stage)
// whether the job is activated. No progress bar.
const tintOf = (c, a) => `color-mix(in srgb, ${c} ${a}%, white)`;
// "Transferred from Mechanical · JOB-00031": shown on a job that was created by "Transfer to other departments" in another department
function TransferTag({ job }) {
  if (!job?.transferredFromJobNo) return null;
  return (
    <div className="mt-1" style={{ maxWidth: "100%" }}>
      <span className="d-inline-flex align-items-start gap-1 fw-semibold" style={{ maxWidth: "100%", color: "#334155", background: "#e2e8f0", border: "1px solid #cbd5e1", borderRadius: 8, padding: "2px 7px", fontSize: ".72rem", lineHeight: 1.25, whiteSpace: "normal" }}
        title={`Transferred from ${job.transferredFromDept || "another department"} (${job.transferredFromJobNo})`}>
        <Icon icon="mdi:swap-horizontal" width="13" height="13" className="flex-shrink-0" style={{ marginTop: 1 }} />
        <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>From {job.transferredFromDept || "another dept"}<br /><span className="fw-normal">{job.transferredFromJobNo}</span></span>
      </span>
    </div>
  );
}

// Sent to a bay and the bay has not finished yet: WAITING (sent, not started) / WORKING / HOLD
function BayBadge({ info }) {
  const m = info && { WAITING: ["mdi:timer-sand", "Sent to bay · not started", "#92400e", "#fef3c7"], WORKING: ["mdi:wrench-clock", "Working in bay", "#1e293b", "#e2e8f0"], HOLD: ["mdi:pause-circle-outline", "On hold in bay", "#92400e", "#fef3c7"] }[info.state];
  if (!m) return null;
  const t = info.since ? new Date(info.since) : null;
  const when = t && !isNaN(t) ? t.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "";
  return (
    <div className="mt-1" title={`${info.bayName || "Bay"}${info.holdReason ? ` · ${info.holdReason}` : ""}`}>
      <span className="d-inline-flex align-items-start gap-1 small fw-semibold rounded-3 px-2 py-1 lh-sm" style={{ color: m[2], background: m[3] }}>
        <Icon icon={m[0]} width="14" height="14" className="flex-shrink-0 mt-1" />
        <span>{m[1]}{info.bayName ? ` · ${info.bayName}` : ""}{when ? ` · ${when}` : ""}</span>
      </span>
    </div>
  );
}

function StageCell({ job, bay }) {
  const done = job.status === "COMPLETED", cancelled = job.status === "CANCELLED";
  const live = !done && !cancelled;
  const color = done ? "#16a34a" : cancelled ? "#64748b" : getDepartmentUi(job.departmentName).color;
  const icon = done ? "mdi:check-circle" : cancelled ? "mdi:close-circle" : "mdi:progress-clock";
  const name = done ? "Completed" : cancelled ? "Cancelled" : (job.stageName ?? "-");
  return (
    <div style={{ minWidth: 0, maxWidth: "100%" }}>
      {/* 1. the stage name (wraps inside its own box) */}
      <div className="d-flex align-items-start gap-2 rounded-3 px-2 py-1 fw-semibold small lh-sm" style={{ color, background: tintOf(color, 11), border: `1px solid ${tintOf(color, 28)}` }}>
        <Icon icon={icon} width="16" height="16" className="flex-shrink-0 mt-1" />
        <span className="text-break">{name}</span>
      </div>
      {/* 2. small facts, one per line */}
      {live && (
        <div className="d-flex flex-column gap-1 mt-1 align-items-start">
          <span className="small text-muted">Stage {job.stageNo}</span>
          <StageTime job={job} />
        </div>
      )}
      {job.activationEnabled && (job.activatedAt ? (
        <span className="d-inline-flex align-items-center gap-1 small fw-semibold rounded-pill px-2 mt-1" title={new Date(job.activatedAt).toLocaleString()} style={{ color: "#15803d", background: "#dcfce7" }}>
          <Icon icon="mdi:rocket-launch" width="14" height="14" /> Job activated
        </span>
      ) : live ? (
        <span className="d-inline-flex align-items-center gap-1 small rounded-pill px-2 mt-1" style={{ color: "#92400e", background: "#fef3c7" }}>
          <Icon icon="mdi:rocket-launch-outline" width="14" height="14" /> Not activated
        </span>
      ) : null)}
      <JobStartBadge job={job} />
      {live && <BayBadge info={bay} />}
    </div>
  );
}

/* ----------------------------- job cards ----------------------------- */
const MoreBtn = ({ open, onClick, cls = "" }) => (
  <button type="button" className={`dd-more-btn ${cls}`} aria-expanded={open} aria-label={open ? "Hide the details" : "Show the details"} onClick={onClick}>
    <Icon icon={open ? "mdi:chevron-up" : "mdi:chevron-down"} width="24" height="24" />
  </button>
);

// Tablet / desktop card. On a tablet (below 1200px) it shows the basics + the action buttons; the arrow opens the rest.
function DeptJobCard({ j, bay, rep, onSheet, onInvoice, actions }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`dd-jc ${open ? "dd-open" : ""} ${cardClass(j)}`}>
      <div>
        <div className="dd-id">
          <span className="dd-jobno">{j.jobNo}</span>
          <span className="dd-when" title={j.updatedAt ? `Last updated ${since(j.updatedAt)} ago` : ""}>{j.createdAt ? new Date(j.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) : "-"}{j.updatedAt ? ` · upd ${since(j.updatedAt)} ago` : ""}</span>
        </div>
        <div className="dd-cust">
          <span className="dd-avatar">{initialOf(j.customerName)}</span>
          <div className="dd-cust-t">
            <div className="dd-cust-n">{j.customerName}</div>
            {j.regNo ? <span className="dd-plate">{j.regNo}</span> : <small className="text-muted">-</small>}
          </div>
          <ContactButtons job={j} size={32} />
        </div>
        {j.customerMatter && <div className="dd-matter small text-muted fst-italic text-truncate mt-1" title={j.customerMatter}>“{j.customerMatter}”</div>}
        <TransferTag job={j} />
      </div>
      <div className="dd-c2"><span className="dd-lbl">Stage</span><StageCell job={j} bay={bay} /></div>
      <div className="dd-c3">
        <span className="dd-lbl">Appointment &amp; team</span>
        <div className="dd-people">
          <AppointmentCell job={j} />
          <div className="dd-ln"><Icon icon="mdi:account-tie-outline" width="15" height="15" /><span className="text-break">{j.consultantName || "-"}{j.consultantMobile ? <span className="text-muted"> · {j.consultantMobile}</span> : null}</span></div>
          {(j.teamName || j.bayName) && <div className="dd-ln sub"><Icon icon="mdi:account-group-outline" width="15" height="15" /><span className="text-break">{[j.teamName, j.bayName].filter(Boolean).join(" · ")}</span></div>}
        </div>
      </div>
      <div className="dd-c4"><span className="dd-lbl">Reports</span><ReportsBox><JobReportsCell rep={rep} onSheet={(id) => onSheet(id || j.id)} onInvoice={(id) => onInvoice(id || j.id)} /></ReportsBox></div>
      <div className="dd-act">{actions}</div>
      <MoreBtn open={open} onClick={() => setOpen(!open)} cls="dd-jc-more" />
    </div>
  );
}

// Phone card: only the basics and the action buttons; the rest opens with the arrow (so a card is not tall)
function DeptMobileCard({ j, bay, rep, onSheet, onInvoice, actions }) {
  const [open, setOpen] = useState(false);
  const done = j.status === "COMPLETED", cancelled = j.status === "CANCELLED";
  const ui = getDepartmentUi(j.departmentName);
  const color = done ? "#16a34a" : cancelled ? "#64748b" : ui.color;
  const stageName = done ? "Completed" : cancelled ? "Cancelled" : (j.stageName ?? "-");
  const hasReports = !!rep && (rep.sheet || rep.estimateBefore || rep.estimateApproved || rep.clientPartsToken || rep.invoice || rep.scanner?.length > 0);
  return (
    <div className={`dd-m-card p-2 ${cardClass(j)}`}>
      <div className="d-flex align-items-center gap-2">
        <div className="d-flex align-items-center gap-2 flex-wrap flex-grow-1" style={{ minWidth: 0 }}>
          <span className="dd-jobno">{j.jobNo}</span>
          <TransferTag job={j} />
          {j.regNo && <span className="dd-plate">{j.regNo}</span>}
        </div>
        <MoreBtn open={open} onClick={() => setOpen(!open)} />
      </div>
      <div className="d-flex align-items-center justify-content-between gap-2 mt-2">
        <div className="fw-bold text-truncate" style={{ color: "#0f172a", minWidth: 0 }}>{j.customerName}</div>
        <ContactButtons job={j} size={40} />
      </div>
      <div className="mt-1 d-flex align-items-center gap-2" style={{ minWidth: 0 }}>
        <span className="d-inline-flex align-items-center gap-1 rounded-pill px-2 py-1 small fw-semibold text-truncate" style={{ color, background: tintOf(color, 11), border: `1px solid ${tintOf(color, 28)}`, maxWidth: "100%" }}>
          <Icon icon={ui.icon} width="14" height="14" className="flex-shrink-0" /> <span className="text-truncate">{stageName}</span>
        </span>
        {!done && !cancelled && <span className="flex-shrink-0"><StageTime job={j} /></span>}
      </div>
      <div className="mt-2">{actions}</div>
      {open && (
        <div className="mt-2 pt-2 border-top d-flex flex-column gap-2">
          <small className="text-muted">{fmtDate(j.createdAt)}{j.updatedAt ? ` · upd. ${since(j.updatedAt)} ago` : ""}</small>
          {j.appointmentDate && <AppointmentCell job={j} />}
          {(j.consultantName || j.teamName || j.bayName) && (
            <div className="small lh-sm">
              {j.consultantName && <div className="d-flex align-items-start gap-1"><Icon icon="mdi:account-tie-outline" width="15" height="15" className="text-muted mt-1 flex-shrink-0" /><span className="text-break">{j.consultantName}</span></div>}
              {(j.teamName || j.bayName) && <div className="d-flex align-items-start gap-1 mt-1 text-muted"><Icon icon="mdi:account-group-outline" width="15" height="15" className="mt-1 flex-shrink-0" /><span className="text-break">{[j.teamName, j.bayName].filter(Boolean).join(" · ")}</span></div>}
            </div>
          )}
          {j.customerMatter && <div className="small fst-italic">“{j.customerMatter}”</div>}
          <StageCell job={j} bay={bay} />
          {hasReports && <div><div className="small fw-semibold text-muted text-uppercase mb-1" style={{ fontSize: ".66rem", letterSpacing: ".06em" }}>Reports</div><JobReportsCell rep={rep} onSheet={(id) => onSheet(id || j.id)} onInvoice={(id) => onInvoice(id || j.id)} /></div>}
        </div>
      )}
    </div>
  );
}

/* ----------------------------- dashboard ----------------------------- */
// One dashboard for every department. `department` must match department.name in the database
// (e.g. "Mechanical", "Wash", "Detailing", "Accident Repair", "Tyre Center").
// "More actions" menu. The list is drawn on <body> (position: fixed) right under the ⋮ button, so the
// scrolling table never clips it or moves it to the top of the page.
export function ActionMenu({ id, actions, label, icon, variant = "outline-secondary", busy = false, block = false }) {
  const btnRef = useRef(null);
  const [pos, setPos] = useState(null); // { top, right } or null = closed

  const toggle = () => {
    if (pos) return setPos(null);
    const r = btnRef.current.getBoundingClientRect();
    // a long list (many stages) must stay inside the screen: open upwards when there is more room above, and scroll inside the menu
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    const up = below < 240 && above > below;
    const right = Math.max(8, window.innerWidth - r.right);
    const small = window.innerWidth < 576;   // phones: smaller tiles
    setPos(up ? { bottom: window.innerHeight - r.top + 4, right, maxHeight: Math.max(120, above), small } : { top: r.bottom + 4, right, maxHeight: Math.max(120, below), small });
  };

  useEffect(() => {
    if (!pos) return undefined;
    const close = () => setPos(null);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [pos]);

  const grid = actions.length > 4;   // many stages: 3 columns (icon on top, label below) so the menu stays short
  return (
    <>
      <Button ref={btnRef} size="sm" variant={variant} className={label ? `text-nowrap ${block ? "w-100" : ""}` : "px-2"} disabled={busy} aria-label={label || "More actions"} aria-expanded={Boolean(pos)} id={`more-${id}`} onClick={toggle}>
        {label ? <>{busy ? <Spinner animation="border" size="sm" /> : <Icon icon={icon || "mdi:menu-down"} width="18" height="18" />} {label}</> : <Icon icon="mdi:dots-vertical" width="18" height="18" />}
      </Button>
      {pos &&
        createPortal(
          <>
            <div style={{ position: "fixed", inset: 0, zIndex: 1999 }} onClick={() => setPos(null)} />
            <div className={`bg-white border rounded-3 shadow ${grid ? "" : "py-1"}`} style={{ position: "fixed", top: pos.top, bottom: pos.bottom, right: pos.right, zIndex: 2000, minWidth: grid ? undefined : 180, width: grid ? (pos.small ? "min(calc(100vw - 16px), 264px)" : "min(calc(100vw - 16px), 340px)") : undefined, maxWidth: "calc(100vw - 16px)", maxHeight: pos.maxHeight, ...(grid ? { display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: pos.small ? 3 : 4, padding: pos.small ? 4 : 6 } : {}), overflowY: "auto", overscrollBehavior: "contain" }} role="menu">
              {actions.map((a) => (
                <button
                  key={a.key}
                  type="button"
                  role="menuitem"
                  className={grid
                    ? "btn btn-light text-decoration-none text-dark d-flex flex-column align-items-center justify-content-center gap-1 w-100 text-center px-1 py-2 border"
                    : "btn btn-link text-decoration-none text-dark d-flex align-items-center gap-2 w-100 text-start px-3 py-2 rounded-0"}
                  style={grid ? (pos.small ? { fontSize: ".66rem", lineHeight: 1.1, minHeight: 46, overflowWrap: "anywhere" } : { fontSize: ".74rem", lineHeight: 1.15, minHeight: 64, overflowWrap: "anywhere" }) : undefined}
                  onClick={() => { setPos(null); a.run(); }}
                >
                  <Icon icon={a.icon} width={grid ? (pos.small ? 17 : 22) : 18} height={grid ? (pos.small ? 17 : 22) : 18} /> {a.label}
                </button>
              ))}
            </div>
          </>,
          document.body
        )}
    </>
  );
}

export default function DepartmentDashboard({ department }) {
  const { can } = usePermissions();
  const stickyTop = useStickyTop();
  const ui = getDepartmentUi(department); // icon + colour of the department
  const COLOR = ui.color;

  // Only jobs whose department is this one. Refreshes itself every minute.

  const [viewJobId, setViewJobId] = useState(null);
  const [complaintJobId, setComplaintJobId] = useState(null);
  const [complaintStartNow, setComplaintStartNow] = useState(false); // opened with "Start Job"
  const [teamJobId, setTeamJobId] = useState(null);
  const [evidenceJobId, setEvidenceJobId] = useState(null);
  const [inspJobId, setInspJobId] = useState(null);
  const [spareJobId, setSpareJobId] = useState(null);
  const [approvalJobId, setApprovalJobId] = useState(null);
  const [internalJobId, setInternalJobId] = useState(null);
  const [activationJobId, setActivationJobId] = useState(null);
  const [teamInspJobId, setTeamInspJobId] = useState(null);
  const [teamReviewJobId, setTeamReviewJobId] = useState(null);
  const [transferJobId, setTransferJobId] = useState(null);
  const [jobEndJobId, setJobEndJobId] = useState(null);
  const [handoverJobId, setHandoverJobId] = useState(null);
  const [deliveryJobId, setDeliveryJobId] = useState(null);
  const [freeInspJobId, setFreeInspJobId] = useState(null);
  const [invoiceJobId, setInvoiceJobId] = useState(null);
  const [sheetJobId, setSheetJobId] = useState(null);
  const [extraJobId, setExtraJobId] = useState(null);
  const [preEvJobId, setPreEvJobId] = useState(null); // stage 4 "Vehicle Evidence" (view / customer link)
  const [bayJobId, setBayJobId] = useState(null);
  const [reportJobId, setReportJobId] = useState(null);
  const [checkJobId, setCheckJobId] = useState(null); // Wash: Vehicle Job Inspection checklist
  const { data: jcDept } = useGetJobCheckDepartmentQuery(department);
  const [washTeamJobId, setWashTeamJobId] = useState(null); // Wash: Team Self-Inspection
  const { data: tcDept } = useGetTeamCheckDepartmentQuery(department);
  const [dryJobId, setDryJobId] = useState(null); // Wash: Drying Area
  const { data: dcDept } = useGetDryingCheckDepartmentQuery(department);
  const [intJobId, setIntJobId] = useState(null); // Wash: Internal Inspection 2
  const { data: icDept } = useGetInternalCheckDepartmentQuery(department);
  const [washDelJobId, setWashDelJobId] = useState(null); // Wash: Delivery Review
  const { data: wdDept } = useGetWashDeliveryDepartmentQuery(department);
  const { data: drDept } = useGetDamageReportDepartmentQuery(department); // Mechanical: stage 8 damages report
  const [managingBays, setManagingBays] = useState(false);
  const { data: bayDept } = useGetBayDepartmentQuery(department); // Wash: bays only, no teams
  const { data: evDept } = useGetEvidenceDepartmentQuery(department); // does this department use Stage 7?
  const [managingTeams, setManagingTeams] = useState(false);

  // Does this department use teams and bays (Mechanical)?  Then the "Teams & Bays" button is shown.
  const { data: teamDept } = useGetTeamDepartmentQuery(department);
  const hasTeams = Boolean(teamDept?.hasTeamAllocation);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("IN_PROGRESS"); // IN_PROGRESS (default, all running jobs) | COMPLETED | CANCELLED | ALL (the last three page by page from the server)
  const [page, setPage] = useState(1);
  const [PAGE_SIZE, setPageSize] = useState(10); // rows per page (10 / 25 / 50 / 100)
  const [dq, setDq] = useState("");
  const [from, setFrom] = useState(""); // created from (yyyy-mm-dd)
  const [to, setTo] = useState("");     // created to (yyyy-mm-dd)
  const [stage, setStage] = useState(""); // stage no as string
  const [appointment, setAppointment] = useState(""); // "" | ANY | TODAY | UPCOMING | PAST | NONE
  const [overdue, setOverdue] = useState(false);       // only jobs whose current stage is open too long
  const [showFilters, setShowFilters] = useState(false); // phone: appointment + status filters hide behind the Filters button

  useEffect(() => { const h = setTimeout(() => { setDq(query.trim()); setPage(1); }, 350); return () => clearTimeout(h); }, [query]);
  useEffect(() => { setPage(1); }, [stage, appointment, overdue, status, from, to, PAGE_SIZE]);
  const { data: counts } = useGetDeptJobCountsQuery(department, { pollingInterval: 60000 });
  // every tab is loaded one page at a time (server side): the dashboard never downloads all the jobs
  const { data: pageData, isLoading, isFetching, isError, refetch, fulfilledTimeStamp } = useGetDeptJobsPageQuery(
    { department, status, page, pageSize: PAGE_SIZE, search: dq, stage, appointment, overdue, from, to },
    { pollingInterval: 60000, refetchOnMountOrArgChange: true }
  );
  const jobs = pageData?.rows || []; // the jobs of the current page
  const bayIds = jobs.filter((j) => j.status === "IN_PROGRESS").map((j) => j.id).join(",");
  const { data: bayStatus } = useGetJobBayStatusQuery(bayIds, { skip: !bayIds, pollingInterval: 30000 });
  const reportIds = jobs.map((j) => j.id).join(",");
  const { data: reports } = useGetJobReportsQuery(reportIds, { skip: !reportIds });   // which reports exist for the jobs of this page
  const sz = pageData?.pageSize ?? PAGE_SIZE; // the page size the SERVER used
  const totalPages = Math.max(1, Math.ceil((pageData?.total || 0) / sz));

  // ---- stats ----
  const stats = {
    total: counts ? counts.active + counts.completed + counts.cancelled : 0,
    inProgress: counts?.active ?? 0,
    completed: counts?.completed ?? 0,
    today: counts?.today ?? 0,
    overdue: counts?.overdue ?? 0,
  };

  const shown = jobs; // already filtered + paged by the server
  const activeFilters = (appointment ? 1 : 0) + (overdue ? 1 : 0) + (stage ? 1 : 0) + (from || to ? 1 : 0);
  const updatedText = fulfilledTimeStamp ? (Date.now() - fulfilledTimeStamp < 60000 ? "just now" : `${since(new Date(fulfilledTimeStamp).toISOString())} ago`) : "";

  // departments with team allocation (Mechanical): from the department lookup or the job row
  const hasTeam = (job) => Boolean(job.requiresTeam || teamDept?.hasTeamAllocation);
  const hasBay = (job) => Boolean(job.requiresBay || bayDept?.hasBayAllocation);

  // All actions of a job. Table: only the current-stage action (blue/green) + View + a "More" menu, so the
  // Action column stays narrow however many stages a department has. Cards: every action as a button.
  const actionsOf = (job) => {
    const list = [];
    const live = job.status !== "CANCELLED";
    // Wash: complaint saved earlier, job not started yet -> "Start Job"
    if (job.status === "IN_PROGRESS" && job.requiresStart && job.complaintSaved && job.bayAllocated && !job.startedAt) {
      list.push({ key: "start", label: "Start Job", icon: "mdi:play-circle-outline", current: true, variant: "success",
        run: () => { setComplaintStartNow(true); setComplaintJobId(job.id); } });
    }
    // Stage 5 = customer complaint
    if (job.stageNo >= 5 && live) {
      const open = job.stageNo === 5 && !job.complaintSaved;
      list.push({ key: "complaint", label: open ? "Record Complaint" : "Complaint", icon: "mdi:message-alert-outline", current: open,
        run: () => { setComplaintStartNow(false); setComplaintJobId(job.id); } });
    }
    // Stage 6 = team allocation (Mechanical)
    if (hasTeam(job) && job.stageNo >= 6 && live) {
      const open = job.stageNo === 6 && !job.teamAllocated;
      list.push({ key: "team", label: open ? "Allocate Team" : "Team", icon: "mdi:account-group-outline", current: open, run: () => setTeamJobId(job.id) });
    }
    // Stage 4 = common Vehicle Evidence (recorded before the department was chosen)
    if (job.stageNo >= 5 && live) {
      list.push({ key: "stage4", label: "Vehicle Evidence", icon: "mdi:car-search-outline", current: false, run: () => setPreEvJobId(job.id) });
    }
    // Stage 6 = bay allocation (Wash: a bay, no team)
    if (hasBay(job) && job.stageNo >= 6 && live) {
      const open = job.stageNo === 6 && !job.bayAllocated;
      list.push({ key: "bay", label: open ? "Allocate Bay" : "Bay", icon: "mdi:garage-variant", current: open, run: () => setBayJobId(job.id) });
    }
    // Stage 7 = Vehicle Job Inspection (Mechanical)
    const inspStage = evDept?.jobInspectionStageNo ?? 7;
    if (evDept?.hasJobInspection && job.stageNo >= inspStage && live) {
      const open = job.stageNo === inspStage;
      list.push({ key: "inspection", label: open ? "Job Inspection" : "Inspection", icon: "mdi:clipboard-check-outline", current: open, run: () => setInspJobId(job.id) });
    }
    // Stage 7 = vehicle evidence of damages (other departments)
    const evStage = evDept?.evidenceStageNo ?? 7; // Mechanical / Wash 7, Detailing 6
    if (evDept?.hasVehicleEvidence && job.stageNo >= evStage && live) {
      const open = job.stageNo === evStage;
      list.push({ key: "evidence", label: open ? "Record Evidence" : "Evidence", icon: "mdi:car-search-outline", current: open, run: () => setEvidenceJobId(job.id) });
    }
    // Stage 8 = vehicle damages report (Mechanical; can be skipped)
    const repStage = drDept?.damageReportStageNo ?? 8;
    if (drDept?.hasDamageReport && job.stageNo >= repStage && live) {
      const open = job.stageNo === repStage;
      list.push({ key: "report", label: open ? "Damages Report" : "Report", icon: "mdi:file-alert-outline", current: open, run: () => setReportJobId(job.id) });
    }
    // Wash: Vehicle Job Inspection checklist (the stage right after the damages report)
    const checkStage = jcDept?.jobCheckStageNo ?? 8;
    if (jcDept?.hasJobCheck && job.stageNo >= checkStage && live) {
      const open = job.stageNo === checkStage;
      list.push({ key: "jobcheck", label: open ? "Job Inspection" : "Inspection", icon: "mdi:clipboard-check-outline", current: open, run: () => setCheckJobId(job.id) });
    }
    // Wash: Team Self-Inspection (the stage right after the job inspection)
    const teamStage = tcDept?.teamCheckStageNo ?? 9;
    if (tcDept?.hasTeamCheck && job.stageNo >= teamStage && live) {
      const open = job.stageNo === teamStage;
      // the open Team Self-Inspection is done on the Bay board (when the bay presses "Work finished"), so no button here; a finished one can still be viewed
      if (!open) list.push({ key: "teamcheck", label: "Team Check", icon: "mdi:account-group-outline", current: false, run: () => setWashTeamJobId(job.id) });
    }
    // Wash: Drying Area (the stage right after the team self-inspection)
    const dryStage = dcDept?.dryingCheckStageNo ?? 10;
    if (dcDept?.hasDryingCheck && job.stageNo >= dryStage && live) {
      const open = job.stageNo === dryStage;
      list.push({ key: "dryingcheck", label: open ? "Drying Area" : "Drying", icon: "mdi:car-wash", current: open, run: () => setDryJobId(job.id) });
    }
    // Wash: Internal Inspection 2 (the stage right after the drying area)
    const intStage = icDept?.internalCheckStageNo ?? 11;
    if (icDept?.hasInternalCheck && job.stageNo >= intStage && live) {
      const open = job.stageNo === intStage;
      list.push({ key: "internalcheck", label: open ? "Internal Inspection" : "Interior", icon: "mdi:car-seat", current: open, run: () => setIntJobId(job.id) });
    }
    // Spare Part Review & Order: the spare parts are part of the Vehicle Job Inspection window, so this stage has no button of its own.
    // It is only offered for a job that is still waiting at this stage (saved earlier), so that it can be completed.
    if (evDept?.hasSpareParts && evDept.spareStageNo && job.stageNo === evDept.spareStageNo && live) {
      const open = job.stageNo === evDept.spareStageNo;
      list.push({ key: "spare", label: open ? "Spare Parts" : "Parts", icon: "mdi:cog-transfer-outline", current: open, run: () => setSpareJobId(job.id) });
    }
    // Customer Approval (departments that use it: right after the spare parts stage)
    if (evDept?.hasCustomerApproval && evDept.approvalStageNo && job.stageNo >= evDept.approvalStageNo && live) {
      const open = job.stageNo === evDept.approvalStageNo;
      list.push({ key: "approval", label: open ? "Customer Approval" : "Approval", icon: "mdi:account-check-outline", current: open, run: () => setApprovalJobId(job.id) });
    }
    // Internal Inspection - 1 (after Customer Approval)
    if (evDept?.hasInternalInspection && evDept.internalStageNo && job.stageNo >= evDept.internalStageNo && live) {
      const open = job.stageNo === evDept.internalStageNo;
      list.push({ key: "internal", label: open ? "Internal Inspection" : "Inspection 1", icon: "mdi:clipboard-list-outline", current: open, run: () => setInternalJobId(job.id) });
    }
    // Job Activation (after Internal Inspection - 1)
    if (evDept?.hasJobActivation && evDept.activationStageNo && job.stageNo >= evDept.activationStageNo && live) {
      const open = job.stageNo === evDept.activationStageNo;
      list.push({ key: "activation", label: open ? "Job Activation" : "Activation", icon: "mdi:rocket-launch-outline", current: open, run: () => setActivationJobId(job.id) });
    }
    // Team Self-Inspection (after Job Activation)
    if (evDept?.hasTeamInspection && evDept.teamInspectionStageNo && job.stageNo >= evDept.teamInspectionStageNo && live) {
      const open = job.stageNo === evDept.teamInspectionStageNo;
      // the open Team Self-Inspection is done on the Bay board (when the bay presses "Work finished"), so no button here; a finished one can still be viewed
      if (!open) list.push({ key: "teaminsp", label: "Self-Inspection", icon: "mdi:clipboard-check-multiple-outline", current: false, run: () => setTeamInspJobId(job.id) });
    }
    // Review Team Inspection Sheet (Department Head: Approved Yes / No)
    if (evDept?.hasTeamReview && evDept.teamReviewStageNo && job.stageNo >= evDept.teamReviewStageNo && live) {
      const open = job.stageNo === evDept.teamReviewStageNo;
      list.push({ key: "teamreview", label: open ? "Review Inspection" : "Review", icon: "mdi:clipboard-text-search-outline", current: open, run: () => setTeamReviewJobId(job.id) });
    }
    // Transfer to other departments (Wash / Detail), after the review
    if (evDept?.hasDeptTransfer && evDept.deptTransferStageNo && job.stageNo >= evDept.deptTransferStageNo && live) {
      const open = job.stageNo === evDept.deptTransferStageNo;
      list.push({ key: "transfer", label: open ? "Transfer Department" : "Transfer", icon: "mdi:swap-horizontal-bold", current: open, run: () => setTransferJobId(job.id) });
    }
    // Job Completed / copy the job card to the Account Department (after the transfer stage)
    if (evDept?.hasJobEnd && evDept.jobEndStageNo && job.stageNo >= evDept.jobEndStageNo && live) {
      const open = job.stageNo === evDept.jobEndStageNo;
      list.push({ key: "jobend", label: open ? "End Job" : "Job End", icon: "mdi:flag-checkered", current: open, run: () => setJobEndJobId(job.id) });
    }
    // Handover readiness (after Job Completed)
    if (evDept?.hasHandoverCheck && evDept.handoverCheckStageNo && job.stageNo >= evDept.handoverCheckStageNo && live) {
      const open = job.stageNo === evDept.handoverCheckStageNo;
      list.push({ key: "handover", label: open ? (/wash/i.test(department) ? "Delivery Arrangement" : "Handover Check") : (/wash/i.test(department) ? "Delivery" : "Handover"), icon: "mdi:car-key", current: open, run: () => setHandoverJobId(job.id) });
    }
    // Wash: Delivery Review + OTP (the stage right after the delivery arrangement)
    const washDelStage = wdDept?.washDeliveryStageNo ?? 14;
    if (wdDept?.hasWashDelivery && job.stageNo >= washDelStage && live) {
      const open = job.stageNo === washDelStage;
      list.push({ key: "washdelivery", label: "Delivery Review", icon: "mdi:car-key", current: open, run: () => setWashDelJobId(job.id) });
    }
    // Delivery Review (after Handover Readiness)
    if (evDept?.hasDeliveryReview && evDept.deliveryReviewStageNo && job.stageNo >= evDept.deliveryReviewStageNo && live) {
      const open = job.stageNo === evDept.deliveryReviewStageNo;
      list.push({ key: "delivery", label: open ? "Delivery Review" : "Delivery", icon: "mdi:truck-check-outline", current: open, run: () => setDeliveryJobId(job.id) });
    }
    // Free Inspection Schedule (after Delivery Review)
    if (evDept?.hasFreeInspection && evDept.freeInspectionStageNo && job.stageNo >= evDept.freeInspectionStageNo && live) {
      const open = job.stageNo === evDept.freeInspectionStageNo;
      list.push({ key: "freeinsp", label: open ? "Free Inspection" : "Free Insp.", icon: "mdi:calendar-check-outline", current: open, run: () => setFreeInspJobId(job.id) });
    }
    // Invoice (created when the Customer Approval stage is completed)
    if (evDept?.hasCustomerApproval && evDept.approvalStageNo && job.stageNo > evDept.approvalStageNo && live) {
      list.push({ key: "invoice", label: "Invoice", icon: "mdi:receipt-text-outline", current: false, run: () => setInvoiceJobId(job.id) });
    }
    // Wash: the invoice is created when the job is started, and the charges are added to it as the stages go on
    if (/wash/i.test(department) && !evDept?.hasCustomerApproval && job.startedAt && live) {
      list.push({ key: "invoice", label: "Invoice", icon: "mdi:receipt-text-outline", current: false, run: () => setInvoiceJobId(job.id) });
    }
    // Extra Job Scope: only after the job is activated
    if (job.activationEnabled && job.activatedAt && live && !(job.status === "COMPLETED" || (evDept?.hasJobEnd && evDept?.jobEndStageNo && Number(job.stageNo) > Number(evDept.jobEndStageNo)))) {  // not once the job is completed
      list.push({ key: "extra", label: "Extra Job Scope", icon: "mdi:playlist-plus", current: false, run: () => setExtraJobId(job.id) });
    }
    return list;
  };

  const ViewButton = ({ job, block }) => {
    const actions = actionsOf(job);
    const current = actions.find((a) => a.current);
    const extra = actions.find((a) => a.key === "extra"); // shown as its own button, not inside the menu
    const others = actions.filter((a) => a !== current && a !== extra);
    const atBay = Boolean((tcDept?.hasTeamCheck && job.status === "IN_PROGRESS" && job.stageNo === (tcDept.teamCheckStageNo ?? 9)) || (evDept?.hasTeamInspection && evDept.teamInspectionStageNo && job.status === "IN_PROGRESS" && job.stageNo === evDept.teamInspectionStageNo));   // Team Self-Inspection is done on the Bay board
    const bayNote = atBay ? <span className="small text-muted d-inline-flex align-items-center gap-1 px-1" title="The team completes the Team Self-Inspection on the Bay board"><Icon icon="mdi:garage-variant" width="16" height="16" /> Done on the Bay board</span> : null;

    if (block) {
      return (
        <div className="d-flex flex-wrap gap-2">
          {bayNote && <div className="w-100">{bayNote}</div>}
          {/* phone: only the current stage, Extra Job Scope and View are outside; the buttons of the completed stages are in "More" */}
          {current && (
            <Button size="sm" variant={current.variant || "primary"} className="flex-fill" onClick={current.run}>
              <Icon icon={current.icon} width="18" height="18" /> {current.label}
            </Button>
          )}
          {extra && (
            <Button size="sm" variant="outline-dark" className="flex-fill" onClick={extra.run}>
              <Icon icon={extra.icon} width="18" height="18" /> {extra.label}
            </Button>
          )}
          <Button size="sm" variant="outline-primary" className="flex-fill" onClick={() => setViewJobId(job.id)}>
            <Icon icon="mdi:eye-outline" width="18" height="18" /> View
          </Button>
          {others.length > 0 && <ActionMenu id={`m-${job.id}`} actions={others} label="More" icon="mdi:dots-horizontal" block />}
        </div>
      );
    }

    return (
      <div className="d-flex gap-1 justify-content-end align-items-center">
        {bayNote}
        {current && (
          <Button size="sm" variant={current.variant || "primary"} className="text-nowrap" onClick={current.run}>
            <Icon icon={current.icon} width="18" height="18" /> {current.label}
          </Button>
        )}
        {extra && (
          <Button size="sm" variant="outline-dark" className="text-nowrap" onClick={extra.run}>
            <Icon icon={extra.icon} width="18" height="18" /> {extra.label}
          </Button>
        )}
        <ActionMenu
          id={job.id}
          actions={[...others, { key: "view", label: "View", icon: "mdi:eye-outline", run: () => setViewJobId(job.id) }]}
        />
      </div>
    );
  };

  const dateRow = (cls) => (
    <Row className={`g-2 align-items-end mt-1 ${cls}`}>
            <Col xs={6} md={3} lg={2}>
              <label className="form-label small fw-semibold text-muted mb-1">From date</label>
              <FormControl type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} aria-label="From date" title="From date (job created)" /></Col>
            <Col xs={6} md={3} lg={2}>
              <label className="form-label small fw-semibold text-muted mb-1">To date</label>
              <FormControl type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} aria-label="To date" title="To date (job created)" /></Col>
            <Col xs={12} md="auto" className="d-flex flex-wrap gap-1">
              {[["Today", 0], ["7 days", 6], ["30 days", 29]].map(([l, d]) => {
                const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
                const t = new Date(); const f = new Date(); f.setDate(t.getDate() - d);
                const on = from === iso(f) && to === iso(t);
                return <Button key={l} size="sm" variant={on ? "dark" : "outline-secondary"} style={{ minHeight: 40, borderRadius: 8 }} onClick={() => { setFrom(iso(f)); setTo(iso(t)); }}>{l}</Button>;
              })}
              {(from || to) && <Button size="sm" variant="link" onClick={() => { setFrom(""); setTo(""); }}>Clear dates</Button>}
            </Col>
    </Row>
  );

  return (
    <div className="dd-root">
      <style>{`
        /* Department pages: same system as the Jobs Dashboard (neutral surfaces, slate text, brand red only as an accent, semantic colours for status) */
        .dd-root .btn-primary, .dd-root .dd-dark { color: #fff !important; border: 0 !important; border-radius: 10px; font-weight: 600; background: #111827; box-shadow: none; }
        .dd-root .btn-primary:hover, .dd-root .dd-dark:hover { background: #1f2937; filter: none; }
        .dd-root .btn-outline-primary { color: #111827; border-color: #d1d5db; border-radius: 10px; font-weight: 600; }
        .dd-root .btn-outline-primary:hover { background: #f3f4f6; color: #111827; border-color: #9ca3af; }
        .dd-root .form-control { min-height: 42px; border-radius: 0 10px 10px 0; border: 1px solid #d1d5db; border-left: 0; font-size: .9rem; }
        .dd-root .form-control:focus { border-color: #9ca3af; box-shadow: none; }
        .dd-root .input-group:focus-within .input-group-text, .dd-root .input-group:focus-within .form-control { border-color: #9ca3af; }
        .dd-root .input-group-text { min-height: 42px; border: 1px solid #d1d5db; border-right: 0; border-radius: 10px 0 0 10px; background: #fff; color: #6b7280; }
        .dd-root .form-select { min-height: 42px; border-radius: 10px; border: 1px solid #d1d5db; font-size: .9rem; }
        .dd-root .form-select:focus { border-color: #9ca3af; box-shadow: 0 0 0 3px rgba(17,24,39,.08); }
        .dd-head-ic { width: 44px; height: 44px; border-radius: 12px; background: #fff; border: 1px solid #e5e7eb; box-shadow: 0 1px 2px rgba(16,24,40,.05); }
        .dd-title { font-size: 1.4rem; font-weight: 700; color: #111827; letter-spacing: -.01em; line-height: 1.15; }
        .dd-chip { border-radius: 999px; font-weight: 500; border: 1px solid #e5e7eb; background: #fff; color: #374151; }
        .dd-chip:hover { border-color: #d1d5db; background: #f9fafb; color: #111827; }
        .dd-chip.on { color: #fff !important; border-color: #111827; background: #111827; box-shadow: none; }
        .dd-table { border-collapse: separate; border-spacing: 0; }
        .dd-table { width: 100%; font-size: .86rem; }
        .dd-table thead th { background: #f9fafb; color: #6b7280; font-size: .7rem; letter-spacing: .06em; text-transform: uppercase; font-weight: 600; padding: 10px 10px; border: 0; border-top: 1px solid #e5e7eb; border-bottom: 1px solid #e5e7eb; white-space: nowrap; }
        .dd-table thead th:first-child { border-left: 1px solid #e5e7eb; border-top-left-radius: 10px; } .dd-table thead th:last-child { border-right: 1px solid #e5e7eb; border-top-right-radius: 10px; }
        .dd-table tbody td { padding: 12px 10px; border-bottom: 1px solid #f0f1f3; vertical-align: middle; background: #fff; }
        .dd-table tbody tr:hover td { background: #f9fafb; }
        .dd-table tbody tr.dd-up td:first-child { box-shadow: inset 3px 0 0 #16a34a; }
        .dd-table tbody tr.dd-today td { background: #fffbeb; } .dd-table tbody tr.dd-today:hover td { background: #fef3c7; }
        .dd-table tbody tr.dd-today td:first-child { box-shadow: inset 3px 0 0 #c8102e; }
        .dd-jobno { white-space: nowrap; display: inline-block; background: #f3f4f6; color: #111827; border: 1px solid #e5e7eb; border-radius: 6px; padding: 2px 8px; font-weight: 700; font-size: .8rem; font-variant-numeric: tabular-nums; }
        .dd-plate { display: inline-flex; background: #fde047; color: #111; border: 1px solid #a16207; border-radius: 5px; padding: 0 7px; font-weight: 800; font-size: .76rem; letter-spacing: .05em; white-space: nowrap; }
        .dd-avatar { width: 32px; height: 32px; border-radius: 50%; background: #eef0f3; color: #374151; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
        .dd-m-card { border: 1.5px solid #111827; border-radius: 12px; box-shadow: 0 2px 6px rgba(15,23,42,.10), 0 6px 16px -6px rgba(15,23,42,.18); }
        .dd-m-card.dd-up { border-left: 3px solid #16a34a; }
        .dd-m-card.dd-today { background: #fffbeb !important; border-left: 3px solid #c8102e; }
        .dd-table { table-layout: fixed; }
        .dd-table td { overflow-wrap: anywhere; }
        .dd-table tbody td { vertical-align: top !important; }
        .dd-table td:last-child > div { flex-wrap: wrap; }
        .da-contact { display: inline-flex; align-items: center; justify-content: center; border-radius: 50%; color: #fff !important; text-decoration: none; }
        .da-call { background: #374151; }
        .da-wa { background: #16a34a; }
        .da-stuck { color: #b91c1c; background: #fee2e2; border: 1px solid #fecaca; border-radius: 999px; padding: 0 8px; font-size: .75rem; font-weight: 600; }
        .dd-chip.late:not(.on) { color: #b91c1c; border-color: #fecaca; background: #fff; }
        .dd-skel { position: relative; overflow: hidden; background: #eef0f3; border-radius: 8px; }
        .dd-skel::after { content: ""; position: absolute; inset: 0; transform: translateX(-100%); background: linear-gradient(90deg, transparent, rgba(255,255,255,.7), transparent); animation: dd-shimmer 1.2s infinite; }
        @keyframes dd-shimmer { 100% { transform: translateX(100%); } }
        @media (prefers-reduced-motion: reduce) { .dd-skel::after { animation: none; } }
        /* one card per job: five columns on a desktop (same as the header line), three on a tablet, the old cards on a phone */
        .dd-stickybar { position: sticky; top: var(--dd-top, 0px); z-index: 15; background: #fff; padding: 8px 8px 8px; box-shadow: 0 8px 10px -8px rgba(15,23,42,.28); }
        @media (min-width: 768px) { .dd-stickybar { padding: 12px 16px 0; margin-bottom: 8px; } }
        .dd-jh, .dd-jc { display: grid; grid-template-columns: minmax(0, 27fr) minmax(0, 22fr) minmax(0, 17fr) minmax(0, 17fr) minmax(170px, 14fr); column-gap: 16px; }
        .dd-jh { padding: 10px 18px 8px; color: #6b7280; font-size: .7rem; letter-spacing: .06em; text-transform: uppercase; font-weight: 600; }
        .dd-jc { position: relative; background: #e6ecf5; border: 1.5px solid #111827; border-left: 5px solid #111827; border-radius: 12px; padding: 16px 18px 16px 16px; box-shadow: 0 2px 6px rgba(15,23,42,.10), 0 6px 16px -6px rgba(15,23,42,.18); transition: box-shadow .15s, border-color .15s; font-size: .86rem; overflow-wrap: anywhere; }
        .dd-jc:hover { box-shadow: 0 4px 10px rgba(15,23,42,.14), 0 10px 24px -8px rgba(15,23,42,.25); }
        .dd-jc.dd-up { border-left-color: #16a34a; } .dd-jc.dd-today { background: #fdf5dc; border-left-color: #c8102e; }
        .dd-jc.dd-late { border-left-color: #dc2626; } .dd-jc.dd-done { border-left-color: #16a34a; } .dd-jc.dd-off { border-left-color: #9ca3af; color: #6b7280; }
        .dd-m-card { background: #e6ecf5; }
        .dd-more-btn { flex: none; width: 44px; height: 44px; border: 1px solid #cbd5e1; border-radius: 12px; background: #fff; color: #0f172a; display: grid; place-items: center; } .dd-more-btn:active { background: #f1f5f9; }
        .dd-jc-more { display: none; }
        .dd-m-card.dd-late { border-left: 3px solid #dc2626 !important; } .dd-m-card.dd-done { border-left: 3px solid #16a34a !important; } .dd-m-card.dd-off { border-left: 3px solid #9ca3af !important; }
        .dd-lbl { display: none; color: #9ca3af; font-size: .64rem; letter-spacing: .06em; text-transform: uppercase; font-weight: 700; margin-bottom: 4px; }
        @media (max-width: 1199.98px) {
          .dd-jh { display: none; }
          .dd-lbl { display: block; }
          .dd-jc { grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr) minmax(0, .9fr); column-gap: 14px; row-gap: 8px; padding: 12px 14px 12px 12px; }
          .dd-jc { padding-right: 66px; }
          .dd-jc > div:nth-child(4) { grid-column: 1 / -1; }
          .dd-jc > div:nth-child(5) { grid-column: 1 / -1; align-self: stretch; border-top: 1px solid #b9c4d6; padding-top: 10px; }
          .dd-jc .dd-act, .dd-jc .dd-act > div { justify-content: flex-start; }
          .dd-jc .dd-id { margin-bottom: 6px; }
          /* tablet: the card is short; the arrow opens the appointment / team and the reports */
          .dd-jc-more { display: grid; position: absolute; top: 10px; right: 10px; }
          .dd-jc:not(.dd-open) > .dd-c3, .dd-jc:not(.dd-open) > .dd-c4 { display: none; }
          .dd-jc:not(.dd-open) > .dd-c2 { grid-column: span 2; }
          .dd-jc:not(.dd-open) { padding-top: 8px; padding-bottom: 8px; row-gap: 4px; }
          .dd-jc:not(.dd-open) .dd-id { margin-bottom: 3px; }
          .dd-jc:not(.dd-open) > .dd-c2 .dd-lbl { display: none; }
          .dd-jc:not(.dd-open) > div:nth-child(5) { padding-top: 6px; }
          .dd-jc .dd-act .btn, .dd-jc .dd-act .dropdown-toggle { min-height: 40px; }
        }
        .dd-id { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; margin-bottom: 8px; }
        .dd-when { color: #6b7280; font-size: .74rem; white-space: nowrap; }
        .dd-cust { display: flex; align-items: center; gap: 10px; }
        .dd-cust-t { min-width: 0; flex: 1; line-height: 1.25; } .dd-cust-n { font-weight: 700; color: #0f172a; overflow-wrap: anywhere; margin-bottom: 2px; }
        .dd-people { display: flex; flex-direction: column; gap: 6px; font-size: .82rem; line-height: 1.3; }
        .dd-people .dd-ln { display: flex; align-items: flex-start; gap: 6px; color: #374151; } .dd-people .dd-ln svg { margin-top: 2px; color: #9ca3af; flex: none; } .dd-people .dd-ln.sub { color: #6b7280; }
        .dd-rep-in { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 4px; max-height: 62px; overflow: hidden; }
        .dd-rep-in > div { display: flex !important; flex-direction: row !important; flex-wrap: wrap; gap: 4px; }
        .dd-rep-in.open { max-height: none; overflow: visible; }
        .dd-rep-t { border: 0; background: none; padding: 2px 0 0; color: #374151; font-size: .76rem; font-weight: 600; display: inline-flex; align-items: center; gap: 2px; } .dd-rep-t:hover { text-decoration: underline; }
        .dd-jc .dd-act { display: flex; justify-content: flex-end; align-items: flex-start; } .dd-jc .dd-act > div { justify-content: flex-end; flex-wrap: wrap; }
        .dd-sticky { background: #fff; }
        .dd-tabs { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; padding-bottom: 2px; }
        .dd-tabs::-webkit-scrollbar { display: none; }
        .dd-tab { flex: 1 1 0; white-space: nowrap; min-height: 44px; padding: 0 14px; border-radius: 10px !important; }
        @media (max-width: 575.98px) { .dd-tab { flex: 0 0 auto; } .dd-title { font-size: 1.2rem; } .dd-head-ic { width: 38px; height: 38px; } }
        @media (max-width: 767.98px) {
          .dd-m-card .btn, .dd-m-card .dropdown-toggle { min-height: 44px; font-weight: 600; }
          .dd-chips-row { flex-wrap: nowrap !important; overflow-x: auto; scrollbar-width: none; padding-bottom: 6px; }
          .dd-chips-row::-webkit-scrollbar { display: none; }
          .dd-chips-row .dd-chip { flex: 0 0 auto; min-height: 38px; white-space: nowrap; }
        }
      `}</style>
      {/* Header */}
      <div
        className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3"
        style={{ padding: "4px 0 2px" }}
      >
        <h4 className="mb-0 d-flex align-items-center gap-3" style={{ minWidth: 0 }}>
          <span className="dd-head-ic d-inline-flex align-items-center justify-content-center flex-shrink-0" style={{ color: ui.color }}><Icon icon={ui.icon} width="26" height="26" /></span>
          <span>
            <span className="dd-title d-block">{department}</span>
            <small className="d-block fw-normal text-muted" style={{ fontSize: ".78rem" }}>refreshes every minute{updatedText ? ` · updated ${updatedText}` : ""}</small>
          </span>
        </h4>
        <div className="d-flex gap-2">
          {bayDept?.hasBayAllocation && can("bay.manage") && (
            <Button variant="primary" className="d-inline-flex align-items-center gap-1" onClick={() => setManagingBays(true)}>
              <Icon icon="mdi:garage-variant" width="20" height="20" />
              <span className="d-none d-sm-inline">Bays</span>
            </Button>
          )}
          {hasTeams && (can("team.manage") || can("bay.manage")) && (
            <Button variant="primary" className="d-inline-flex align-items-center gap-1" onClick={() => setManagingTeams(true)}>
              <Icon icon="mdi:account-group-outline" width="20" height="20" />
              <span className="d-none d-sm-inline">Teams &amp; Bays</span>
            </Button>
          )}
          <Button variant="dark" className="d-inline-flex align-items-center gap-1 px-3 fw-semibold" style={{ minHeight: 40, borderRadius: 10 }} onClick={refetch} disabled={isFetching}>
            {isFetching ? <Spinner animation="border" size="sm" /> : <Icon icon="mdi:refresh" width="20" height="20" />}
            <span className="d-none d-sm-inline">Refresh</span>
          </Button>
        </div>
      </div>

      <JobsTabs />

      {/* Stats */}
      <Row className="g-3 mb-3">
        <Col xs={6} lg={3}><StatCard icon="mdi:clipboard-list-outline" label="Total jobs" value={stats.total} color="#111111" /></Col>
        <Col xs={6} lg={3}><StatCard icon="mdi:progress-wrench" label="In progress" value={stats.inProgress} color="#c8102e" /></Col>
        <Col xs={6} lg={3}><StatCard icon="mdi:check-circle-outline" label="Completed" value={stats.completed} color="#16a34a" /></Col>
        <Col xs={6} lg={3}><StatCard icon="mdi:calendar-today" label="Appointments today" value={stats.today} color="#d97706" /></Col>
      </Row>

      <Card style={{ borderRadius: 12, border: "1px solid #e5e7eb", boxShadow: "0 1px 2px rgba(16,24,40,.05)" }}>
        <Card.Header className={`border-0 ${(stats.overdue > 0 || overdue) ? "" : "d-none d-md-block"}`} style={{ background: "#fff", borderBottom: "1px solid #e5e7eb", borderRadius: "12px 12px 0 0" }}>
          {/* Overdue chip only (the per-stage count badges were removed) */}
          {(stats.overdue > 0 || overdue) && (
            <div className="d-flex flex-wrap gap-2 mb-3 dd-chips-row">
              <Button size="sm" variant="light" className={`dd-chip late ${overdue ? "on" : ""}`} onClick={() => setOverdue((v) => !v)}>
                <Icon icon="mdi:alert-circle-outline" width="16" height="16" /> Overdue {stats.overdue > 0 && <Badge bg={overdue ? "light" : "danger"} text={overdue ? "dark" : undefined} pill>{stats.overdue}</Badge>}
              </Button>
            </div>
          )}

          {dateRow("d-none d-md-flex")}
        </Card.Header>

        <Card.Body className="p-0">
          <div className="dd-stickybar" style={{ "--dd-top": `${stickyTop}px` }}>
          {/* Search + status */}
          <Row className="g-2 align-items-center">
            <Col xs={12} md={7}>
              <div className="dd-sticky d-flex gap-2">
                <InputGroup>
                  <InputGroup.Text>
                    <Icon icon="mdi:magnify" width="22" height="22" />
                  </InputGroup.Text>
                  <FormControl
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search job no / customer / mobile / vehicle / sales officer"
                  />
                </InputGroup>
                <Button variant={showFilters || activeFilters ? "dark" : "outline-dark"} className="d-md-none d-inline-flex align-items-center gap-1" style={{ minHeight: 42, borderRadius: 10 }} onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}>
                  <Icon icon="mdi:filter-variant" width="20" height="20" />
                  {activeFilters > 0 && <span style={{ background: "#c8102e", color: "#fff", borderRadius: 999, padding: "0 7px", fontSize: ".7rem", fontWeight: 600 }}>{activeFilters}</span>}
                </Button>
              </div>
            </Col>
            <Col xs={12} md={5} className={showFilters ? "" : "d-none d-md-block"}>
              <Form.Select value={appointment} onChange={(e) => setAppointment(e.target.value)} aria-label="Appointments" style={{ minHeight: 42, borderRadius: 10, border: "1px solid #d1d5db", ...(appointment ? { borderColor: "#111827", fontWeight: 600 } : {}) }}>
                <option value="">Appointments: all jobs</option>
                <option value="ANY">With appointment</option>
                <option value="TODAY">Appointment today</option>
                <option value="UPCOMING">Upcoming appointments</option>
                <option value="PAST">Past appointments</option>
                <option value="NONE">Walk-in (no appointment)</option>
              </Form.Select>
            </Col>
          </Row>
          {showFilters && dateRow("d-md-none")}
          {/* Status tabs: always visible, one row; swipe sideways when the screen is narrow */}
          <div className="dd-tabs mt-2" role="tablist" aria-label="Job status">
            {[
              ["IN_PROGRESS", "In progress", counts ? counts.active : jobs.length],
              ["COMPLETED", "Completed", counts?.completed],
              ["CANCELLED", "Cancelled", counts?.cancelled],
              ["ALL", "All", counts ? counts.active + counts.completed + counts.cancelled : undefined],
            ].map(([key, label, n]) => (
              <Button key={key} role="tab" aria-selected={status === key} variant={status === key ? "primary" : "outline-primary"} className="dd-tab" onClick={() => { setStatus(key); setPage(1); const t = new Date(); const iso = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; setFrom(key === "IN_PROGRESS" ? "" : iso); setTo(key === "IN_PROGRESS" ? "" : iso); }}>
                {label}{n !== undefined && n !== null && <span className="ms-1 opacity-75">({n})</span>}
              </Button>
            ))}
          </div>
            <div className="dd-jh"><span>Job &amp; Customer</span><span>Stage</span><span>Appointment &amp; Team</span><span>Reports</span><span className="text-end">Action</span></div>
          </div>

          <div className="p-2 p-md-3 pt-md-0">
          {isLoading ? (
            <div className="p-3 d-flex flex-column gap-3" aria-busy="true">
              {[0, 1, 2, 3, 4].map((n) => (
                <div key={n} className="d-flex gap-3 align-items-center">
                  <div className="dd-skel" style={{ height: 26, width: 80 }} />
                  <div className="dd-skel" style={{ height: 18, flex: 1 }} />
                  <div className="dd-skel d-none d-md-block" style={{ height: 18, width: 160 }} />
                </div>
              ))}
            </div>
          ) : isError ? (
            <div className="text-center text-danger py-5">
              Failed to load jobs. <Button size="sm" variant="outline-danger" className="ms-2" onClick={refetch}>Retry</Button>
            </div>
          ) : shown.length === 0 ? (
            <div className="text-center text-muted py-5">
              <Icon icon="mdi:clipboard-text-off-outline" width="40" height="40" />
              <div className="mt-2">
                {(dq || status !== "IN_PROGRESS") ? (dq ? "No jobs match your search." : status === "ALL" ? `No ${department} jobs yet.` : `No ${status === "COMPLETED" ? "completed" : "cancelled"} ${department} jobs.`) : activeFilters === 0 ? `No running ${department} jobs.` : "No jobs match your filters."}
              </div>
            </div>
          ) : (
            <>
              {/* Tablet + desktop: one card per job (3 columns on a tablet, 5 on a desktop) */}
              <div className="d-none d-md-flex flex-column gap-3">
                {shown.map((j) => <DeptJobCard key={j.id} j={j} bay={bayStatus?.[j.id]} rep={reports?.[j.id]} onSheet={setSheetJobId} onInvoice={setInvoiceJobId} actions={<ViewButton job={j} />} />)}
              </div>

              {/* Phone: cards */}
              <div className="d-md-none d-flex flex-column gap-2">
                {shown.map((j) => <DeptMobileCard key={j.id} j={j} bay={bayStatus?.[j.id]} rep={reports?.[j.id]} onSheet={setSheetJobId} onInvoice={setInvoiceJobId} actions={<ViewButton job={j} block />} />)}
              </div>
            </>
          )}
          </div>
          {!isLoading && !isError && (pageData?.total || 0) > 0 && (
            <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap p-3 border-top">
              <small className="text-muted d-inline-flex align-items-center gap-2">
                Rows
                <Form.Select size="sm" style={{ width: 76 }} value={sz} onChange={(e) => setPageSize(Number(e.target.value))} aria-label="Rows per page">
                  {[10, 25].map((n) => <option key={n} value={n}>{n}</option>)}
                </Form.Select>
                {(page - 1) * sz + 1}–{Math.min(page * sz, pageData.total)} of {pageData.total}{isFetching ? " · loading…" : ""}
              </small>
              <div className="d-flex align-items-center gap-2">
                <Button size="sm" variant="outline-secondary" style={{ minHeight: 40 }} disabled={page <= 1 || isFetching} onClick={() => setPage((p) => Math.max(1, p - 1))}>‹ Prev</Button>
                <span className="small">Page {page} / {totalPages}</span>
                <Button size="sm" variant="outline-secondary" style={{ minHeight: 40 }} disabled={page >= totalPages || isFetching} onClick={() => setPage((p) => p + 1)}>Next ›</Button>
              </div>
            </div>
          )}
        </Card.Body>
      </Card>

      <JobDetailsModal jobId={viewJobId} onHide={() => setViewJobId(null)} />
      {managingTeams && teamDept && <ManageTeamsBaysModal department={teamDept} onHide={() => setManagingTeams(false)} />}
      {teamJobId && <TeamAllocationModal key={teamJobId} jobId={teamJobId} onHide={() => setTeamJobId(null)} onSaved={({ jobId, stageCompleted }) => { if (stageCompleted && evDept?.hasJobInspection) setInspJobId(jobId); }} />}
      {bayJobId && <BayAllocationModal key={bayJobId} jobId={bayJobId} onHide={() => setBayJobId(null)} onSaved={({ jobId, stageCompleted }) => {
        if (!stageCompleted) return;
        if (evDept?.hasJobInspection) { setInspJobId(jobId); return; }
        // Wash: bay allocated -> the Start Job window (approval Yes / No + confirmation) opens by itself
        const j = jobs.find((x) => x.id === jobId);
        if (j?.requiresStart && !j?.startedAt) { setComplaintStartNow(true); setComplaintJobId(jobId); }
      }} />}
      {managingBays && bayDept && <ManageTeamsBaysModal baysOnly department={bayDept} onHide={() => setManagingBays(false)} />}
      {spareJobId && <SparePartsModal key={spareJobId} jobId={spareJobId} onHide={() => setSpareJobId(null)} onSaved={({ jobId, stageCompleted }) => { if (stageCompleted) { if (evDept?.hasCustomerApproval) setApprovalJobId(jobId); else if (drDept?.hasDamageReport) setReportJobId(jobId); } }} />}
      {approvalJobId && <CustomerApprovalModal key={`ca${approvalJobId}`} jobId={approvalJobId} onHide={() => setApprovalJobId(null)} onSaved={({ jobId, stageCompleted }) => { if (stageCompleted && evDept?.hasInternalInspection) setInternalJobId(jobId); }} />}
      {internalJobId && <InternalInspectionModal key={`ii${internalJobId}`} jobId={internalJobId} onHide={() => setInternalJobId(null)} onSaved={({ jobId, stageCompleted }) => { if (stageCompleted && evDept?.hasJobActivation) setActivationJobId(jobId); }} />}
      {activationJobId && <JobActivationModal key={`ja${activationJobId}`} jobId={activationJobId} onHide={() => setActivationJobId(null)} onSaved={() => { /* the Team Self-Inspection is done on the Bay board */ }} />}
      {teamInspJobId && <TeamInspectionModal key={`ti${teamInspJobId}`} jobId={teamInspJobId} onHide={() => setTeamInspJobId(null)} onSaved={({ jobId, stageCompleted }) => { if (stageCompleted && evDept?.hasTeamReview) setTeamReviewJobId(jobId); }} />}
      {teamReviewJobId && <TeamReviewModal key={`tr${teamReviewJobId}`} jobId={teamReviewJobId} onHide={() => setTeamReviewJobId(null)} onSaved={({ jobId, reopened, stageCompleted }) => { if (reopened) setTeamInspJobId(jobId); else if (stageCompleted && evDept?.hasDeptTransfer) setTransferJobId(jobId); }} />}
      {transferJobId && <DeptTransferModal key={`dt${transferJobId}`} jobId={transferJobId} onHide={() => setTransferJobId(null)} onSaved={({ jobId, stageCompleted, jobEnded, noAutoNext }) => { if (!stageCompleted || jobEnded || noAutoNext) return; /* jobEnded: the job ended with the transfer (Wash), nothing opens by itself */ if (evDept?.hasJobEnd) setJobEndJobId(jobId); else if (evDept?.hasHandoverCheck) setHandoverJobId(jobId); }} />}
      {jobEndJobId && <JobEndModal key={`je${jobEndJobId}`} jobId={jobEndJobId} onHide={() => setJobEndJobId(null)} onSaved={() => { /* the Handover Check is NOT opened by itself: the consultant opens it from the actions when the vehicle is to be handed over */ }} />}
      {handoverJobId && <HandoverCheckModal key={`hc${handoverJobId}`} jobId={handoverJobId} onHide={() => setHandoverJobId(null)} onSaved={({ jobId, stageCompleted }) => { if (!stageCompleted) return; if (evDept?.hasDeliveryReview) setDeliveryJobId(jobId); else if (wdDept?.hasWashDelivery) setWashDelJobId(jobId); }} />}
      {washDelJobId && <WashDeliveryReviewModal key={`wd${washDelJobId}`} jobId={washDelJobId} onHide={() => setWashDelJobId(null)} onSaved={({ jobId, stageCompleted }) => { if (stageCompleted && evDept?.hasFreeInspection) setFreeInspJobId(jobId); }} />}
      {deliveryJobId && <DeliveryReviewModal key={`dr${deliveryJobId}`} jobId={deliveryJobId} onHide={() => setDeliveryJobId(null)} onSaved={({ jobId, stageCompleted }) => { if (stageCompleted && evDept?.hasFreeInspection) setFreeInspJobId(jobId); }} />}
      {sheetJobId && <InspectionSheetModal key={`sh${sheetJobId}`} jobId={sheetJobId} onHide={() => setSheetJobId(null)} />}
      {invoiceJobId && <InvoiceModal key={`inv${invoiceJobId}`} jobId={invoiceJobId} onHide={() => setInvoiceJobId(null)} />}
      {freeInspJobId && <FreeInspectionModal key={`fi${freeInspJobId}`} jobId={freeInspJobId} onHide={() => setFreeInspJobId(null)} />}
      {extraJobId && <ExtraJobScopeModal key={`ex${extraJobId}`} jobId={extraJobId} onHide={() => setExtraJobId(null)} />}
      {inspJobId && <VehicleJobInspectionModal key={inspJobId} jobId={inspJobId} onHide={() => setInspJobId(null)} onSaved={({ jobId, stageCompleted, spareCompleted }) => { if (!stageCompleted) return; /* spare parts are part of the inspection window now */ if (spareCompleted) { if (evDept?.hasCustomerApproval) setApprovalJobId(jobId); else if (drDept?.hasDamageReport) setReportJobId(jobId); } else if (evDept?.hasSpareParts) setSpareJobId(jobId); else if (drDept?.hasDamageReport) setReportJobId(jobId); }} />}
      {preEvJobId && <VehicleEvidenceModal key={`pre${preEvJobId}`} jobId={preEvJobId} preDepartment onHide={() => setPreEvJobId(null)} />}
      {evidenceJobId && (
        <VehicleEvidenceModal key={evidenceJobId} jobId={evidenceJobId} onHide={() => setEvidenceJobId(null)} onSaved={({ jobId, stageCompleted }) => { if (stageCompleted && drDept?.hasDamageReport) setReportJobId(jobId); }} />
      )}
      {reportJobId && <DamageReportModal key={reportJobId} jobId={reportJobId} onHide={() => setReportJobId(null)} onSaved={({ jobId, stageCompleted }) => { if (stageCompleted && jcDept?.hasJobCheck) setCheckJobId(jobId); }} />}
      {checkJobId && <VehicleJobCheckModal key={`jc${checkJobId}`} jobId={checkJobId} onHide={() => setCheckJobId(null)} onSaved={({ jobId, stageCompleted }) => { /* the Team Self-Inspection is done on the Bay board */ }} />}
      {washTeamJobId && <WashTeamInspectionModal key={`tc${washTeamJobId}`} jobId={washTeamJobId} onHide={() => setWashTeamJobId(null)} onSaved={({ jobId, stageCompleted }) => { if (stageCompleted && dcDept?.hasDryingCheck) setDryJobId(jobId); }} />}
      {dryJobId && <WashDryingAreaModal key={`dc${dryJobId}`} jobId={dryJobId} onHide={() => setDryJobId(null)} onSaved={({ jobId, stageCompleted }) => { if (stageCompleted && icDept?.hasInternalCheck) setIntJobId(jobId); }} />}
      {intJobId && <WashInternalInspectionModal key={`ic${intJobId}`} jobId={intJobId} onHide={() => setIntJobId(null)} onSaved={({ jobId, stageCompleted }) => { if (stageCompleted && evDept?.hasDeptTransfer) setTransferJobId(jobId); }} />}
      {complaintJobId && (
      <ComplaintModal
        key={`cm${complaintJobId}`}
        jobId={complaintJobId}
        startNow={complaintStartNow}
        onSaved={({ jobId, stageCompleted, started }) => {
          setComplaintJobId(null); setComplaintStartNow(false);   // make sure the Concern window is gone before the next stage window opens
          // Wash: the job has just been started -> the Vehicle Damages Report window opens by itself
          if (started && drDept?.hasDamageReport) { setReportJobId(jobId); return; }
          // Complaint recording finished -> Team Allocation starts (departments with teams only)
          const j = jobs.find((x) => x.id === jobId);
          if (!stageCompleted) return;
          if (teamDept?.hasTeamAllocation || j?.requiresTeam) setTeamJobId(jobId);
          else if (bayDept?.hasBayAllocation || j?.requiresBay) setBayJobId(jobId); // Wash: Start Job confirmed -> Bay Allocation
          else if (evDept?.hasVehicleEvidence && (evDept.evidenceStageNo ?? 7) <= 6) setEvidenceJobId(jobId); // Detailing: complaint saved -> Vehicle Evidence
        }}
        onHide={() => {
          setComplaintJobId(null);
          setComplaintStartNow(false);
        }}
      />
      )}
    </div>
  );
}