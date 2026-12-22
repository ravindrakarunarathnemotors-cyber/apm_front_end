"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, Card, Col, FormControl, FormSelect, InputGroup, Pagination, ProgressBar, Row, Spinner, Table } from "react-bootstrap";
import { Icon } from "@iconify/react";
import { useGetJobsPageQuery, useGetJobsSummaryQuery } from "./jobsPageApi";
import { useGetJobBayStatusQuery } from "./bayStationApi";
import JobActionsCell from "./JobActionsCell"; // stage buttons of the job's own department
import JobsTabs from "./JobsTabs";
import RepairTypeModal from "./RepairTypeModal";
import JobReportsCell from "./JobReportsCell"; // "Reports" column
import { useGetJobReportsQuery } from "./jobReportsApi";
import InspectionSheetModal from "./InspectionSheetModal"; // Inspection sheet (opened from the Reports column)
import InvoiceModal from "./InvoiceModal";
import { usePermissions } from "./permissionsApi"; // action permissions (button shown only when allowed)
import { DEPARTMENTS, getDepartmentUi } from "./departmentConfig";

/* ----------------------------- helpers ----------------------------- */
// Tablet / desktop: the quick tabs, the filters and the column titles stay on top while the list scrolls.
// They stop right under the app's fixed top bar: its height is measured on the screen (STICKY_TOP is only the minimum).
const STICKY_TOP = 0;
function useStickyTop() {
  const [top, setTop] = useState(STICKY_TOP);
  useEffect(() => {
    const measure = () => {
      let best = 0;
      const bar = document.querySelector(".da-stickybar");
      for (const x of [Math.floor(window.innerWidth * 0.5), Math.floor(window.innerWidth * 0.1)]) {
        for (const el of document.elementsFromPoint(x, 4)) {
          if (el.closest(".da-stickybar")) continue;
          for (let n = el; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
            if (bar && n.contains(bar)) break; // a wrapper around the whole page is not a top bar
            const pos = getComputedStyle(n).position;
            if (pos !== "fixed" && pos !== "sticky") continue;
            const r = n.getBoundingClientRect();
            // only a real top bar counts: it touches the top of the screen and is short
            if (r.top <= 8 && r.bottom > 20 && r.bottom <= 220) best = Math.max(best, r.bottom);
          }
        }
      }
      setTop(Math.max(STICKY_TOP, best > 0 ? Math.round(best) - 1 : 0));
    };
    measure();
    const t = setTimeout(measure, 800);
    window.addEventListener("resize", measure);
    return () => { clearTimeout(t); window.removeEventListener("resize", measure); };
  }, []);
  return top;
}
const NONE = "__NONE__"; // jobs that have no department yet (waiting at stage 4)
const slugOf = (name) => String(name || "").trim().toLowerCase().replace(/\s+/g, "-"); // "Accident Repair" -> /accident-repair
const isToday = (iso) => !!iso && new Date(iso).toLocaleDateString("sv-SE") === new Date().toLocaleDateString("sv-SE");
const ago = (iso) => {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(mins) || mins < 0) return "-";
  const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${mins % 60}m` : `${mins}m`;
};
const STATUS = {
  IN_PROGRESS: { label: "In progress", bg: "primary" },
  COMPLETED: { label: "Completed", bg: "success" },
  CANCELLED: { label: "Cancelled", bg: "secondary" },
};

// minutes -> "1d 3h" / "4h 10m" / "12m"
const fmtMins = (mins) => {
  if (!Number.isFinite(mins) || mins < 0) return "-";
  const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${mins % 60}m` : `${mins}m`;
};
const minsSince = (iso) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 60000) : NaN);
// Sri Lankan numbers: 0771234567 -> 94771234567 (wa.me needs the country code, digits only)
const waNumber = (n) => {
  const d = String(n || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("94")) return d;
  return d.startsWith("0") ? `94${d.slice(1)}` : `94${d}`;
};

const localToday = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
};
// "today" | "upcoming" | "past" | "" (walk-in): used for the Appointment column and to tint the row
const apptState = (job) => {
  if (!job.appointmentDate) return "";
  const t = localToday();
  return job.appointmentDate === t ? "today" : job.appointmentDate > t ? "upcoming" : "past";
};
const apptRowClass = (j) => (apptState(j) === "upcoming" ? "da-up" : apptState(j) === "today" ? "da-today" : "");

// "Transferred from Mechanical · JOB-00031": shown on a job that was created by "Transfer to other departments" in another department
function TransferTag({ job, compact }) {
  if (!job?.transferredFromJobNo) return null;
  if (compact) {
    return (
      <div className="da-from" title={`Transferred from ${job.transferredFromDept || "another department"} (${job.transferredFromJobNo})`}>
        <Icon icon="mdi:swap-horizontal" width="13" height="13" /> From {job.transferredFromDept || "another dept"} · {job.transferredFromJobNo}
      </div>
    );
  }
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

/* ----------------------------- small components ----------------------------- */
function AppointmentCell({ job }) {
  const st = apptState(job);
  if (!st) return <span className="da-walk"><Icon icon="mdi:walk" width="14" height="14" /> Walk-in</span>;
  const color = st === "today" ? "#c8102e" : st === "past" ? "#64748b" : "#15803d";
  const d = new Date(`${job.appointmentDate}T00:00:00`);
  const dateText = isNaN(d) ? job.appointmentDate : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  return (
    <div style={{ minWidth: 0 }}>
      <span className="d-inline-flex align-items-center gap-1 rounded-pill px-2 py-1 fw-semibold small text-nowrap"
        style={{ color, background: `color-mix(in srgb, ${color} 10%, white)`, border: `1px solid color-mix(in srgb, ${color} 35%, white)` }}>
        <Icon icon="mdi:calendar-check-outline" width="15" height="15" />
        {st === "today" ? "Today" : dateText}{job.appointmentTime ? ` · ${job.appointmentTime}` : ""}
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

// "In stage 3h 10m"; turns red once the stage is open longer than overdueHours (set by the server, 24h)
function StageTime({ job, overdueHours }) {
  if (job.status !== "IN_PROGRESS" || !job.stageStartedAt) return null;
  const mins = minsSince(job.stageStartedAt);
  if (!Number.isFinite(mins) || mins < 0) return null;
  const late = mins >= (overdueHours || 24) * 60;
  return late ? (
    <span className="da-stuck d-inline-flex align-items-center gap-1" title="This stage has been open for a long time">
      <Icon icon="mdi:alert-circle" width="14" height="14" /> Overdue · {fmtMins(mins)}
    </span>
  ) : (
    <span className="d-inline-flex align-items-center gap-1"><Icon icon="mdi:timer-sand" width="14" height="14" /> {fmtMins(mins)} in stage</span>
  );
}

function Kpi({ icon, label, value, color, active, onClick }) {
  return (
    <Card
      className="h-100 da-kpi"
      role="button"
      onClick={onClick}
      style={{ cursor: "pointer", borderRadius: 12, border: `1px solid ${active ? color : "#e5e7eb"}`, boxShadow: active ? `0 0 0 3px color-mix(in srgb, ${color} 16%, white)` : "0 1px 2px rgba(16,24,40,.05)", background: "#fff" }}
    >
      <Card.Body className="d-flex align-items-center justify-content-between gap-2 py-2 py-md-3 px-3">
        <div style={{ minWidth: 0 }}>
          <div className="da-kpi-label">{label}</div>
          <div className="da-kpi-value fw-bold lh-1 mt-1">{value}</div>
        </div>
        <span
          className="da-kpi-icon rounded-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
          style={{ color, backgroundColor: `color-mix(in srgb, ${color} 10%, white)` }}
        >
          <Icon icon={icon} width="22" height="22" />
        </span>
      </Card.Body>
    </Card>
  );
}

function DepartmentCard({ name, stat, selected, onSelect, onOpen }) {
  const ui = getDepartmentUi(name);
  const s0 = stat || { active: 0, done: 0, avgProgress: 0, stages: [] };
  const active = { length: s0.active };
  const done = s0.done;
  const avg = s0.avgProgress;
  const stages = (s0.stages || []).map((x) => ({ no: x.stageNo, name: x.stageName ?? "-", n: x.n }));

  return (
    <Card className="h-100" style={{ borderRadius: 12, border: `1px solid ${selected ? ui.color : "#e5e7eb"}`, boxShadow: selected ? `0 0 0 3px color-mix(in srgb, ${ui.color} 16%, white)` : "0 1px 2px rgba(16,24,40,.05)" }}>
      <Card.Body className="d-flex flex-column gap-2">
        <div className="d-flex align-items-center gap-2" role="button" onClick={onSelect}>
          <span
            className="rounded-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
            style={{ width: 40, height: 40, color: ui.color, backgroundColor: `color-mix(in srgb, ${ui.color} 12%, white)` }}
          >
            <Icon icon={ui.icon} width="22" height="22" />
          </span>
          <div className="flex-grow-1 fw-semibold text-truncate">{name}</div>
          <Button size="sm" variant="link" className="p-0 text-muted" title={`Open ${name} dashboard`} onClick={(e) => { e.stopPropagation(); onOpen(); }}>
            <Icon icon="mdi:open-in-new" width="18" height="18" />
          </Button>
        </div>

        <div className="d-flex gap-3 align-items-end">
          <div><div className="fs-2 fw-bold lh-1">{active.length}</div><div className="text-muted small">Active</div></div>
          <div><div className="fs-5 fw-semibold lh-1 text-success">{done}</div><div className="text-muted small">Done</div></div>
          <div className="ms-auto text-end"><div className="fw-semibold">{avg}%</div><div className="text-muted small">Avg progress</div></div>
        </div>
        <ProgressBar now={avg} style={{ height: 6 }} className="da-bar" />

        <div className="d-flex flex-wrap gap-1 mt-1" style={{ minHeight: 24 }}>
          {stages.length === 0 && <span className="text-muted small">No active jobs</span>}
          {stages.map((s) => (
            <Badge key={s.no} bg="light" text="dark" className="border fw-normal" title={`Stage ${s.no}`}>
              {s.name} <strong className="ms-1" style={{ color: ui.color }}>{s.n}</strong>
            </Badge>
          ))}
        </div>
      </Card.Body>
    </Card>
  );
}

function DeptBadge({ name }) {
  const ui = getDepartmentUi(name);
  return (
    <span className="d-inline-flex align-items-center gap-1 fw-semibold small" style={{ color: ui.color }}>
      <Icon icon={ui.icon} width="16" height="16" /> {name || "-"}
    </span>
  );
}

// Stage column: a coloured status chip with the stage name, and (for departments that use the Job Activation stage)
// whether the job is activated. No progress bar.
const tintOf = (c, a) => `color-mix(in srgb, ${c} ${a}%, white)`;
// Sent to a bay and the bay has not finished yet: WAITING (sent, not started) / WORKING / HOLD
function BayBadge({ info }) {
  const m = info && { WAITING: ["mdi:timer-sand", "Sent to bay · not started", "#92400e", "#fef3c7"], WORKING: ["mdi:wrench-clock", "Working in bay", "#1e293b", "#e2e8f0"], HOLD: ["mdi:pause-circle-outline", "On hold in bay", "#92400e", "#fef3c7"] }[info.state];
  if (!m) return null;
  const t = info.since ? new Date(info.since) : null;
  const when = t && !isNaN(t) ? t.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "";
  return (
    <div title={`${info.bayName || "Bay"}${info.holdReason ? ` · ${info.holdReason}` : ""}`}>
      <span className="d-inline-flex align-items-start gap-1 fw-semibold rounded-3 px-2 py-1 lh-sm" style={{ color: m[2], background: m[3], fontSize: ".74rem" }}>
        <Icon icon={m[0]} width="14" height="14" className="flex-shrink-0 mt-1" />
        <span>{m[1]}{info.bayName ? ` · ${info.bayName}` : ""}{when ? ` · ${when}` : ""}</span>
      </span>
    </div>
  );
}

function StageCell({ job, overdueHours, bay, showDept }) {
  const done = job.status === "COMPLETED", cancelled = job.status === "CANCELLED";
  const live = !done && !cancelled;
  const color = done ? "#16a34a" : cancelled ? "#64748b" : getDepartmentUi(job.departmentName).color;
  const icon = done ? "mdi:check-circle" : cancelled ? "mdi:close-circle" : "mdi:progress-clock";
  const name = done ? "Completed" : cancelled ? "Cancelled" : (job.stageName ?? "-");
  return (
    <div className="da-stage" style={{ minWidth: 0, maxWidth: "100%" }}>
      {showDept && <div className="mb-1"><DeptBadge name={job.departmentName} /></div>}
      {/* the stage name in its own box, then ONE line with the stage number and the time in the stage */}
      <div className="d-flex align-items-start gap-2 rounded-3 px-2 py-1 fw-semibold small lh-sm" style={{ color, background: tintOf(color, 11), border: `1px solid ${tintOf(color, 28)}` }}>
        <Icon icon={icon} width="16" height="16" className="flex-shrink-0 mt-1" />
        <span className="text-break">{name}</span>
      </div>
      {live && (
        <div className="da-meta">
          <span>Stage {job.stageNo}</span>
          <StageTime job={job} overdueHours={overdueHours} />
        </div>
      )}
      <div className="da-badges">
        {job.activationEnabled && (job.activatedAt ? (
          <span className="da-b da-b-ok" title={new Date(job.activatedAt).toLocaleString()}><Icon icon="mdi:rocket-launch" width="13" height="13" /> Activated</span>
        ) : live ? (
          <span className="da-b da-b-warn"><Icon icon="mdi:rocket-launch-outline" width="13" height="13" /> Not activated</span>
        ) : null)}
        {live && <BayBadge info={bay} />}
      </div>
    </div>
  );
}

// the Reports chips can be many: show about two rows, "Show all" opens the rest (works with any chips inside)
function ReportsBox({ children }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  const [over, setOver] = useState(false);
  useEffect(() => { const el = ref.current; if (el) setOver(el.scrollHeight > 64); });
  return (
    <div className="da-rep">
      <div ref={ref} className={`da-rep-in ${open ? "open" : ""}`}>{children}</div>
      {(over || open) && <button type="button" className="da-rep-t" onClick={() => setOpen((v) => !v)}>{open ? "Show less" : "Show all"}<Icon icon={open ? "mdi:chevron-up" : "mdi:chevron-down"} width="14" height="14" /></button>}
    </div>
  );
}
// left bar of the row: red = this stage is open too long, green = completed, grey = cancelled (appointment colours win)
const toneOf = (j, overdueHours) => {
  if (apptState(j) === "upcoming" || apptState(j) === "today") return "";
  if (j.status === "COMPLETED") return "da-done";
  if (j.status === "CANCELLED") return "da-off";
  const m = minsSince(j.stageStartedAt);
  return Number.isFinite(m) && m >= (overdueHours || 24) * 60 ? "da-late" : "";
};
const initialOf = (n) => (n || "?").trim().charAt(0).toUpperCase();

// Tablet / desktop job card. On a tablet (below 1200px) it shows only the basics + the action buttons; the arrow opens the rest.
function JobCard({ j, overdueHours, bay, rep, onSheet, onInvoice }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`da-jc ${open ? "da-open" : ""} ${apptRowClass(j)} ${toneOf(j, overdueHours)}`}>
      <div>
        <div className="da-id">
          <span className="da-jobno">{j.jobNo}</span>
          <span className="da-when" title={j.updatedAt ? `Last updated ${ago(j.updatedAt)} ago` : ""}>{j.createdAt ? new Date(j.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) : "-"}{j.updatedAt ? ` · upd ${ago(j.updatedAt)} ago` : ""}</span>
        </div>
        <div className="da-cust">
          <span className="da-avatar">{initialOf(j.customerName)}</span>
          <div className="da-cust-t">
            <div className="da-cust-n">{j.customerName}</div>
            {j.regNo ? <span className="da-plate">{j.regNo}</span> : <small className="text-muted">-</small>}
          </div>
          <ContactButtons job={j} size={32} />
        </div>
        <TransferTag job={j} compact />
      </div>
      <div className="da-c2"><span className="da-lbl">Stage</span><StageCell job={j} showDept overdueHours={overdueHours} bay={bay} /></div>
      <div className="da-c3">
        <span className="da-lbl">Appointment &amp; team</span>
        <div className="da-people">
          <AppointmentCell job={j} />
          <div className="da-ln"><Icon icon="mdi:account-tie-outline" width="15" height="15" /><span className="text-break">{j.consultantName || "-"}</span></div>
          {(j.teamName || j.bayName) && <div className="da-ln sub"><Icon icon="mdi:account-group-outline" width="15" height="15" /><span className="text-break">{[j.teamName, j.bayName].filter(Boolean).join(" · ")}</span></div>}
        </div>
      </div>
      <div className="da-c4"><span className="da-lbl">Reports</span><ReportsBox><JobReportsCell rep={rep} onSheet={(id) => onSheet(id || j.id)} onInvoice={(id) => onInvoice(id || j.id)} /></ReportsBox></div>
      <div className="da-act"><JobActionsCell job={j} /></div>
      <button type="button" className="da-more-btn da-jc-more" aria-expanded={open} aria-label={open ? "Hide the details" : "Show the details"} onClick={() => setOpen(!open)}>
        <Icon icon={open ? "mdi:chevron-up" : "mdi:chevron-down"} width="24" height="24" />
      </button>
    </div>
  );
}

// Phone job card: only the basics and the action buttons; the rest opens with the arrow (so a card is not tall)
function MobileJobCard({ j, overdueHours, bay, apptClass, toneClass, rep, onSheet, onInvoice }) {
  const [open, setOpen] = useState(false);
  const done = j.status === "COMPLETED", cancelled = j.status === "CANCELLED";
  const color = done ? "#16a34a" : cancelled ? "#64748b" : getDepartmentUi(j.departmentName).color;
  const stageName = done ? "Completed" : cancelled ? "Cancelled" : (j.stageName ?? "-");
  const hasReports = !!rep && (rep.sheet || rep.estimateBefore || rep.estimateApproved || rep.clientPartsToken || rep.invoice || rep.scanner?.length > 0);
  return (
    <Card className={`da-m-card ${apptClass} ${toneClass}`}>
      <Card.Body className="py-2">
        <div className="d-flex align-items-center gap-2">
          <div className="d-flex align-items-center gap-2 flex-wrap flex-grow-1" style={{ minWidth: 0 }}>
            <span className="da-jobno">{j.jobNo}</span>
            <TransferTag job={j} />
            {j.regNo && <span className="da-plate">{j.regNo}</span>}
          </div>
          <button type="button" className="da-more-btn" aria-expanded={open} aria-label={open ? "Hide the details" : "Show the details"} onClick={() => setOpen(!open)}>
            <Icon icon={open ? "mdi:chevron-up" : "mdi:chevron-down"} width="24" height="24" />
          </button>
        </div>
        <div className="d-flex align-items-center justify-content-between gap-2 mt-2">
          <div className="fw-bold text-truncate" style={{ color: "#0f172a", minWidth: 0 }}>{j.customerName}</div>
          <ContactButtons job={j} size={40} />
        </div>
        <div className="mt-1 d-flex align-items-center gap-2" style={{ minWidth: 0 }}>
          <span className="d-inline-flex align-items-center gap-1 rounded-pill px-2 py-1 small fw-semibold text-truncate" style={{ color, background: tintOf(color, 11), border: `1px solid ${tintOf(color, 28)}`, maxWidth: "100%" }}>
            <Icon icon={getDepartmentUi(j.departmentName).icon} width="14" height="14" className="flex-shrink-0" /> <span className="text-truncate">{stageName}</span>
          </span>
          {!done && !cancelled && <span className="flex-shrink-0"><StageTime job={j} overdueHours={overdueHours} /></span>}
        </div>
        <div className="mt-2"><JobActionsCell job={j} block /></div>
        {open && (
          <div className="mt-2 pt-2 border-top d-flex flex-column gap-2">
            <div className="d-flex flex-wrap align-items-center gap-2">
              <Badge bg={(STATUS[j.status] || STATUS.IN_PROGRESS).bg}>{(STATUS[j.status] || {}).label || j.status}</Badge>
              <DeptBadge name={j.departmentName} />
              <small className="text-muted ms-auto">{j.createdAt ? new Date(j.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) : ""}{j.updatedAt ? ` · upd. ${ago(j.updatedAt)} ago` : ""}</small>
            </div>
            {j.appointmentDate && <AppointmentCell job={j} />}
            {(j.consultantName || j.teamName || j.bayName) && (
              <div className="small lh-sm">
                {j.consultantName && <div className="d-flex align-items-start gap-1"><Icon icon="mdi:account-tie-outline" width="15" height="15" className="text-muted mt-1 flex-shrink-0" /><span className="text-break">{j.consultantName}</span></div>}
                {(j.teamName || j.bayName) && <div className="d-flex align-items-start gap-1 mt-1 text-muted"><Icon icon="mdi:account-group-outline" width="15" height="15" className="mt-1 flex-shrink-0" /><span className="text-break">{[j.teamName, j.bayName].filter(Boolean).join(" · ")}</span></div>}
              </div>
            )}
            <StageCell job={j} overdueHours={overdueHours} bay={bay} />
            {hasReports && <div><div className="small fw-semibold text-muted text-uppercase mb-1" style={{ fontSize: ".66rem", letterSpacing: ".06em" }}>Reports</div><JobReportsCell rep={rep} onSheet={(id) => onSheet(id || j.id)} onInvoice={(id) => onInvoice(id || j.id)} /></div>}
          </div>
        )}
      </Card.Body>
    </Card>
  );
}

/* ----------------------------- dashboard ----------------------------- */
// Overview of every department in one page. Counts: GET /jobs/summary. Table: GET /jobs/page (one page at a time).
export default function AllDepartmentsDashboard() {
  const router = useRouter();
  const stickyTop = useStickyTop();
  const [dept, setDept] = useState("ALL");     // department filter ("ALL" or a department name)
  const [status, setStatus] = useState("ALL"); // ALL | IN_PROGRESS | COMPLETED | CANCELLED | TODAY
  const [appointment, setAppointment] = useState(""); // "" | ANY | TODAY | UPCOMING | PAST | NONE
  const [overdue, setOverdue] = useState(false);       // only jobs whose current stage is open too long
  const [showFilters, setShowFilters] = useState(false); // phone: the filter selects are hidden behind the Filters button
  const [, setTick] = useState(0);                       // re-renders "updated 2 min ago"
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const { can } = usePermissions();
  const [showRepairTypes, setShowRepairTypes] = useState(false);
  const [sheetJobId, setSheetJobId] = useState(null);     // Reports column: inspection sheet window
  const [invoiceJobId, setInvoiceJobId] = useState(null); // Reports column: invoice window
  const [showDepts, setShowDepts] = useState(false); // department cards: closed by default, open with the arrow
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  useEffect(() => { const t = setTimeout(() => setDebouncedQ(q.trim()), 350); return () => clearTimeout(t); }, [q]);
  useEffect(() => { setPage(1); }, [dept, status, appointment, overdue, debouncedQ, pageSize]);
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 30000); return () => clearInterval(t); }, []);

  // Counts (KPIs, department cards) come from GET /jobs/summary; the table loads ONE page at a time from GET /jobs/page
  const { data: summary, isLoading, isError: summaryError, refetch: refetchSummary } = useGetJobsSummaryQuery(undefined, { pollingInterval: 30000 });
  const { data: pageData, isFetching, isError: pageError, refetch: refetchPage, fulfilledTimeStamp } = useGetJobsPageQuery(
    { page, pageSize, search: debouncedQ, department: dept === "ALL" ? "" : dept === NONE ? "__none__" : dept, status: status === "ALL" ? "" : status, appointment, overdue: overdue ? "1" : "" },
    { pollingInterval: 30000 }
  );
  const isError = summaryError || pageError;
  const refetch = () => { refetchSummary(); refetchPage(); };

  const loadingFirst = !pageData && isFetching;             // first load: show skeletons instead of an empty table
  const overdueHours = pageData?.overdueHours ?? summary?.overdueHours ?? 24;
  const ownJobsOnly = pageData?.scope === "own";             // a consultant sees only his / her own jobs
  const updatedText = fulfilledTimeStamp ? (Date.now() - fulfilledTimeStamp < 60000 ? "just now" : `${fmtMins(Math.floor((Date.now() - fulfilledTimeStamp) / 60000))} ago`) : "";
  const rows = pageData?.rows ?? [];
  const bayIds = rows.filter((j) => j.status === "IN_PROGRESS").map((j) => j.id).join(",");
  const { data: bayStatus } = useGetJobBayStatusQuery(bayIds, { skip: !bayIds, pollingInterval: 30000 });
  const reportIds = rows.map((j) => j.id).join(",");
  const { data: reports } = useGetJobReportsQuery(reportIds, { skip: !reportIds });   // which reports exist for the jobs of this page
  const total = pageData?.total ?? 0;
  const pageRows = rows;

  // departments: the known ones first, then any other department found in the data
  const deptNames = useMemo(() => {
    const found = (summary?.departments ?? []).map((d) => d.name).filter(Boolean);
    const known = DEPARTMENTS.map((d) => d.label);
    return [...known, ...found.filter((n) => !known.some((k) => k.toLowerCase() === n.toLowerCase()))];
  }, [summary]);
  const statOf = (n) => (summary?.departments ?? []).find((d) => (d.name || "").toLowerCase() === n.toLowerCase());

  const kpi = { total: summary?.total ?? 0, active: summary?.active ?? 0, done: summary?.done ?? 0, today: summary?.today ?? 0, noDept: summary?.noDept ?? 0, overdue: summary?.overdue ?? 0 };

  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(page, pageCount);
  const firstShown = total === 0 ? 0 : (current - 1) * pageSize + 1;
  const lastShown = Math.min(current * pageSize, total);
  const pageNumbers = useMemo(() => {
    const out = [];
    for (let n = 1; n <= pageCount; n++) if (n === 1 || n === pageCount || Math.abs(n - current) <= 1) out.push(n);
    return out;
  }, [pageCount, current]);

  const reset = () => { setDept("ALL"); setStatus("ALL"); setAppointment(""); setOverdue(false); setQ(""); };
  const activeFilters = (dept !== "ALL" ? 1 : 0) + (status !== "ALL" ? 1 : 0) + (appointment ? 1 : 0) + (overdue ? 1 : 0);
  // quick tabs: one tap sets the filters
  const quick = [
    { key: "all", label: "All", icon: "mdi:format-list-bulleted", on: status === "ALL" && !appointment && !overdue, go: () => { setStatus("ALL"); setAppointment(""); setOverdue(false); } },
    { key: "live", label: "In progress", icon: "mdi:progress-wrench", count: kpi.active, on: status === "IN_PROGRESS" && !appointment && !overdue, go: () => { setStatus("IN_PROGRESS"); setAppointment(""); setOverdue(false); } },
    { key: "late", label: "Overdue", icon: "mdi:alert-circle-outline", count: kpi.overdue, danger: true, on: overdue, go: () => { setStatus("ALL"); setAppointment(""); setOverdue(true); } },
    { key: "appt", label: "Appointment today", icon: "mdi:calendar-check-outline", on: appointment === "TODAY" && !overdue, go: () => { setStatus("ALL"); setAppointment("TODAY"); setOverdue(false); } },
    { key: "walk", label: "Walk-in", icon: "mdi:walk", on: appointment === "NONE" && !overdue, go: () => { setStatus("ALL"); setAppointment("NONE"); setOverdue(false); } },
  ];

  return (
    <>
      <style>{`
        /* Jobs Dashboard: neutral surfaces, slate text, ONE accent (brand red) for the current selection, semantic colours for status only */
        .da-title { font-size: 1.35rem; font-weight: 700; color: #101828; letter-spacing: -.02em; }
        .da-head { padding: 4px 0 2px; }
        .da-head-ic { width: 44px; height: 44px; border-radius: 12px; background: #111827; border: 0; color: #fff; box-shadow: 0 6px 14px -6px rgba(16,24,40,.45); }
        .da-kpi { transition: box-shadow .15s, border-color .15s; } .da-kpi:hover { border-color: #cbd5e1 !important; }
        .da-kpi-label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: .68rem; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: #667085; }
        .da-kpi-value { font-size: 1.65rem; color: #101828; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
        .da-kpi-icon { width: 40px; height: 40px; }
        .da-bar .progress-bar { background: #111827; } .da-bar { background: #eef0f3; }
        .da-toggle { min-height: 46px; background: #fff; color: #101828; border: 1px solid #e4e7ec; border-radius: 12px; box-shadow: 0 1px 2px rgba(16,24,40,.05); font-weight: 600; }
        .da-toggle:hover { background: #f9fafb; border-color: #d1d5db; }
        .da-filters .form-control, .da-filters .form-select { min-height: 40px; border-radius: 8px; border: 1px solid #d0d5dd; background-color: #fff; font-size: .88rem; color: #101828; box-shadow: 0 1px 2px rgba(16,24,40,.04); }
        .da-filters .form-control::placeholder { color: #98a2b3; }
        .da-filters .form-control:focus, .da-filters .form-select:focus { border-color: #344054; box-shadow: 0 0 0 4px rgba(52,64,84,.1); }
        .da-filters .input-group-text { min-height: 40px; border: 1px solid #d0d5dd; border-right: 0; border-radius: 8px 0 0 8px; background: #fff; color: #6b7280; }
        .da-filters .input-group .form-control { border-left: 0; border-radius: 0 8px 8px 0; }
        .da-table { border-collapse: separate; border-spacing: 0; width: 100%; font-size: .86rem; table-layout: fixed; }
        .da-table td { overflow-wrap: anywhere; }
        .da-id { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; margin-bottom: 8px; }
        .da-when { color: #6b7280; font-size: .74rem; white-space: nowrap; }
        .da-cust { display: flex; align-items: center; gap: 10px; }
        .da-cust-t { min-width: 0; flex: 1; line-height: 1.25; } .da-cust-n { font-weight: 700; color: #0f172a; overflow-wrap: anywhere; margin-bottom: 2px; }
        .da-from { margin-top: 8px; display: flex; align-items: center; gap: 4px; font-size: .72rem; font-weight: 600; color: #475569; background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 6px; padding: 2px 7px; width: fit-content; max-width: 100%; }
        .da-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 10px; margin-top: 6px; font-size: .78rem; color: #6b7280; }
        .da-badges { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; } .da-badges:empty { display: none; }
        .da-b { display: inline-flex; align-items: center; gap: 4px; border-radius: 999px; padding: 1px 8px; font-size: .74rem; font-weight: 600; }
        .da-b-ok { color: #15803d; background: #dcfce7; } .da-b-warn { color: #92400e; background: #fef3c7; }
        .da-walk { display: inline-flex; align-items: center; gap: 4px; color: #9ca3af; font-size: .8rem; }
        .da-people { display: flex; flex-direction: column; gap: 6px; font-size: .82rem; line-height: 1.3; }
        .da-people .da-ln { display: flex; align-items: flex-start; gap: 6px; color: #374151; } .da-people .da-ln svg { margin-top: 2px; color: #9ca3af; flex: none; } .da-people .da-ln.sub { color: #6b7280; }
        .da-rep-in { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 4px; max-height: 62px; overflow: hidden; }
        .da-rep-in > div { display: flex !important; flex-direction: row !important; flex-wrap: wrap; gap: 4px; }
        .da-rep-in.open { max-height: none; overflow: visible; }
        .da-rep-t { border: 0; background: none; padding: 2px 0 0; color: #374151; font-size: .76rem; font-weight: 600; display: inline-flex; align-items: center; gap: 2px; } .da-rep-t:hover { text-decoration: underline; }
        .da-table tbody tr.da-late td:first-child { box-shadow: inset 3px 0 0 #dc2626; }
        .da-table tbody tr.da-done td:first-child { box-shadow: inset 3px 0 0 #16a34a; }
        .da-table tbody tr.da-off td { color: #6b7280; } .da-table tbody tr.da-off td:first-child { box-shadow: inset 3px 0 0 #9ca3af; }
        .da-m-card.da-late { border-left: 3px solid #dc2626 !important; } .da-m-card.da-done { border-left: 3px solid #16a34a !important; } .da-m-card.da-off { border-left: 3px solid #9ca3af !important; }
        .da-table td.da-act > div { justify-content: flex-end; }
        /* desktop: every job is its own card (same five columns as the header line) */
        .da-jh, .da-jc { display: grid; grid-template-columns: minmax(0, 27fr) minmax(0, 22fr) minmax(0, 17fr) minmax(0, 17fr) minmax(170px, 14fr); column-gap: 16px; }
        @media (min-width: 768px) { .da-stickybar { position: sticky; top: var(--da-top, 0px); z-index: 15; background: #fff; margin: 0 -8px 8px; padding: 8px 8px 0; box-shadow: 0 8px 10px -8px rgba(15,23,42,.28); } }
        .da-stickybar .da-chips { padding-bottom: 8px; } .da-stickybar .row { margin-bottom: 8px !important; }
        .da-jh { padding: 0 18px 8px; color: #667085; font-size: .66rem; letter-spacing: .12em; text-transform: uppercase; font-weight: 600; }
        .da-jc { background: #e6ecf5; border: 1.5px solid #111827; border-left: 5px solid #111827; border-radius: 12px; padding: 16px 18px 16px 16px; box-shadow: 0 2px 6px rgba(15,23,42,.10), 0 6px 16px -6px rgba(15,23,42,.18); transition: box-shadow .15s, border-color .15s; font-size: .86rem; overflow-wrap: anywhere; }
        .da-jc:hover { box-shadow: 0 4px 10px rgba(15,23,42,.14), 0 10px 24px -8px rgba(15,23,42,.25); }
        .da-jc.da-up { border-left-color: #16a34a; } .da-jc.da-today { background: #fdf5dc; border-left-color: #c8102e; }
        .da-jc.da-late { border-left-color: #dc2626; } .da-jc.da-done { border-left-color: #16a34a; } .da-jc.da-off { border-left-color: #9ca3af; color: #6b7280; }
        .da-more-btn { flex: none; width: 44px; height: 44px; border: 1px solid #cbd5e1; border-radius: 12px; background: #fff; color: #0f172a; display: grid; place-items: center; } .da-more-btn:active { background: #f1f5f9; }
        .da-jc { position: relative; } .da-jc-more { display: none; }
        .da-lbl { display: none; color: #9ca3af; font-size: .64rem; letter-spacing: .06em; text-transform: uppercase; font-weight: 700; margin-bottom: 4px; }
        @media (max-width: 1199.98px) {
          .da-jh { display: none; }
          .da-lbl { display: block; }
          .da-jc { grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr) minmax(0, .9fr); column-gap: 14px; row-gap: 8px; padding: 12px 14px 12px 12px; }
          .da-jc > div:nth-child(4) { grid-column: 1 / span 2; }
          .da-jc > div:nth-child(4) { grid-column: 1 / -1; }
          .da-jc > div:nth-child(5) { grid-column: 1 / -1; align-self: stretch; border-top: 1px solid #dde2ea; padding-top: 12px; margin-top: 2px; }
          .da-jc > div:nth-child(5) .da-act, .da-jc .da-act { justify-content: flex-start; }
          .da-jc .da-act .jac { justify-content: flex-start !important; gap: 8px !important; width: 100%; }
          .da-jc .da-id { margin-bottom: 6px; }
          /* tablet: the card is short; the arrow opens the appointment / team and the reports */
          .da-jc { padding-right: 66px; }
          .da-jc-more { display: grid; position: absolute; top: 10px; right: 10px; }
          .da-jc:not(.da-open) > .da-c3, .da-jc:not(.da-open) > .da-c4 { display: none; }
          .da-jc:not(.da-open) > .da-c2 { grid-column: span 2; }
          /* collapsed = as short as possible */
          .da-jc:not(.da-open) { padding-top: 8px; padding-bottom: 8px; row-gap: 4px; }
          .da-jc:not(.da-open) .da-id { margin-bottom: 3px; }
          .da-jc:not(.da-open) .da-from { margin-top: 4px; }
          .da-jc:not(.da-open) > .da-c2 .da-lbl { display: none; }
          .da-jc:not(.da-open) > .da-c2 .da-meta { margin-top: 3px; }
          .da-jc:not(.da-open) > .da-c2 .da-badges { display: none; }
          .da-jc:not(.da-open) > div:nth-child(5) { padding-top: 6px; margin-top: 0; }
          .da-jc .da-act .btn, .da-jc .da-act .dropdown-toggle { min-height: 40px; }
        }
        /* action buttons: easy to hit with a finger (min 44px high), readable text, clear icons */
        @media (max-width: 1199.98px), (pointer: coarse) {
          .da-jc .da-act .btn, .da-jc .da-act .dropdown-toggle { min-height: 44px; min-width: 44px; padding: 0 16px; font-size: .92rem; font-weight: 600; border-radius: 10px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
          .da-jc .da-act .btn svg { width: 20px; height: 20px; }
          .da-jc .da-act .dropdown-item { min-height: 44px; display: flex; align-items: center; gap: 8px; font-size: .92rem; }
        }
        @media (min-width: 1200px) and (pointer: fine) {
          .da-jc .da-act .btn { min-height: 36px; font-weight: 600; border-radius: 8px; }
        }
        .da-jc .da-act { display: flex; justify-content: flex-end; align-items: flex-start; } .da-jc .da-act > div { justify-content: flex-end; flex-wrap: wrap; }
        .da-table td:last-child > div { flex-wrap: wrap; }   /* action buttons wrap instead of overflowing */
        .da-table thead th { background: #f9fafb; color: #6b7280; font-size: .7rem; letter-spacing: .06em; text-transform: uppercase; font-weight: 600; padding: 10px 12px; border: 0; border-top: 1px solid #e5e7eb; border-bottom: 1px solid #e5e7eb; white-space: nowrap; }
        .da-table thead th:first-child { border-left: 1px solid #e5e7eb; border-top-left-radius: 10px; } .da-table thead th:last-child { border-right: 1px solid #e5e7eb; border-top-right-radius: 10px; }
        .da-table tbody td { padding: 14px 12px; border-bottom: 1px solid #f0f1f3; vertical-align: top !important; background: #fff; }
        .da-table tbody tr:hover td { background: #f9fafb; }
        .da-table tbody tr.da-up td:first-child { box-shadow: inset 3px 0 0 #16a34a; }
        .da-table tbody tr.da-today td { background: #fffbeb; } .da-table tbody tr.da-today:hover td { background: #fef3c7; }
        .da-table tbody tr.da-today td:first-child { box-shadow: inset 3px 0 0 #c8102e; }
        .da-m-card { background: #e6ecf5 !important; border: 1.5px solid #111827 !important; border-radius: 12px !important; box-shadow: 0 2px 6px rgba(15,23,42,.10), 0 6px 16px -6px rgba(15,23,42,.18); }
        .da-m-card.da-up { border-left: 3px solid #16a34a !important; }
        .da-m-card.da-today { background: #fffbeb !important; border-left: 3px solid #c8102e !important; }
        .da-jobno { white-space: nowrap; display: inline-block; background: #111827; color: #fff; border: 0; border-radius: 6px; padding: 2px 9px; font-weight: 700; font-size: .78rem; font-variant-numeric: tabular-nums; letter-spacing: .01em; }
        .da-plate { display: inline-flex; background: #fde047; color: #111; border: 1px solid #a16207; border-radius: 5px; padding: 0 7px; font-weight: 800; font-size: .76rem; letter-spacing: .05em; white-space: nowrap; }
        .da-avatar { width: 32px; height: 32px; border-radius: 50%; background: #fff; border: 1px solid #cbd5e1; color: #344054; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
        .da-page .pagination .page-item.active .page-link { background: #111827; border-color: #111827; color: #fff; }
        .da-page .pagination .page-link { color: #374151; border-color: #e5e7eb; }
        .da-contact { display: inline-flex; align-items: center; justify-content: center; border-radius: 50%; color: #fff !important; text-decoration: none; }
        .da-call { background: #374151; } .da-wa { background: #16a34a; }
        .da-stuck { color: #b91c1c; background: #fee2e2; border: 1px solid #fecaca; border-radius: 999px; padding: 0 8px; font-size: .75rem; font-weight: 600; }
        .da-chips { display: flex; gap: 6px; overflow-x: auto; padding: 2px 2px 12px; scrollbar-width: none; }
        .da-chips::-webkit-scrollbar { display: none; }
        .da-chip { flex: 0 0 auto; display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 0 14px; border-radius: 999px; border: 1px solid #d0d5dd; background: #fff; color: #374151; font-weight: 500; font-size: .84rem; white-space: nowrap; transition: background .15s, border-color .15s; }
        .da-chip:hover { background: #f9fafb; border-color: #d1d5db; }
        .da-chip.on { background: #111827; color: #fff; border-color: #111827; }
        .da-chip.danger:not(.on) { color: #b91c1c; border-color: #fecaca; background: #fff; }
        .da-chip.danger .da-n { background: #dc2626; }
        .da-chip .da-n, .da-n { background: #111827; color: #fff; border-radius: 999px; padding: 0 7px; font-size: .7rem; line-height: 17px; font-weight: 600; }
        .da-skel { position: relative; overflow: hidden; background: #eef0f3; border-radius: 8px; }
        .da-skel::after { content: ""; position: absolute; inset: 0; transform: translateX(-100%); background: linear-gradient(90deg, transparent, rgba(255,255,255,.7), transparent); animation: da-shimmer 1.2s infinite; }
        @keyframes da-shimmer { 100% { transform: translateX(100%); } }
        .da-sticky { background: #fff; }
        @media (prefers-reduced-motion: reduce) { .da-skel::after { animation: none; } }
        @media (max-width: 767.98px) {
          .da-sticky { position: sticky; top: var(--da-top, 0px); z-index: 6; padding: 8px 0; margin-top: -8px; box-shadow: 0 6px 10px -8px rgba(15,23,42,.25); }
          .da-m-card .btn, .da-m-card .dropdown-toggle { min-height: 44px; font-weight: 600; }
          .da-filter-btn { min-height: 42px; border-radius: 10px; white-space: nowrap; }
          .da-kpi-icon { width: 34px; height: 34px; } .da-kpi-icon svg { width: 18px; height: 18px; }
          .da-kpi-value { font-size: 1.4rem; }
          .da-kpi-label { font-size: .64rem; letter-spacing: .03em; }
          .da-title { font-size: 1.2rem; }
          .da-head-ic { width: 38px; height: 38px; }
          .da-count { text-align: left !important; }
          .da-footer { justify-content: center !important; }
        }
      `}</style>
      {/* Header */}
      <div className="da-head d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div className="d-flex align-items-center gap-3">
          <span className="da-head-ic d-inline-flex align-items-center justify-content-center"><Icon icon="mdi:view-dashboard-outline" width="26" height="26" /></span>
          <div>
            <h4 className="da-title mb-0">Jobs Dashboard</h4>
            <small className="text-muted">{ownJobsOnly ? "Your jobs" : "All departments"} · refreshes every 30 seconds{updatedText ? ` · updated ${updatedText}` : ""}</small>
          </div>
        </div>
        <div className="d-flex gap-2">
          {can("repairtype.manage") && (
            <Button size="sm" variant="outline-dark" className="d-inline-flex align-items-center gap-1 px-3 fw-semibold" style={{ minHeight: 40, borderRadius: 8 }} onClick={() => setShowRepairTypes(true)}>
              <Icon icon="mdi:wrench-cog-outline" width="18" height="18" /> Repair Type
            </Button>
          )}
          <Button variant="dark" size="sm" className="d-inline-flex align-items-center gap-1 px-3 fw-semibold" style={{ minHeight: 40, borderRadius: 8 }} onClick={refetch} disabled={isFetching}>
            {isFetching ? <Spinner size="sm" /> : <Icon icon="mdi:refresh" width="18" height="18" />} <span className="d-none d-sm-inline">Refresh</span>
          </Button>
        </div>
      </div>

      {showRepairTypes && can("repairtype.manage") && <RepairTypeModal onHide={() => setShowRepairTypes(false)} />}

      <JobsTabs />

      {isError && <div className="alert alert-danger py-2">Could not load the jobs. <Button size="sm" variant="link" onClick={refetch}>Try again</Button></div>}

      {/* KPI row (click to filter the table) */}
      <Row className="g-2 g-md-3 mb-3">
        <Col xs={6} md={3}><Kpi icon="mdi:clipboard-list-outline" label="All jobs" value={kpi.total} color="#111111" active={status === "ALL"} onClick={() => setStatus("ALL")} /></Col>
        <Col xs={6} md={3}><Kpi icon="mdi:progress-wrench" label="In progress" value={kpi.active} color="#334155" active={status === "IN_PROGRESS"} onClick={() => setStatus("IN_PROGRESS")} /></Col>
        <Col xs={6} md={3}><Kpi icon="mdi:check-circle-outline" label="Completed" value={kpi.done} color="#16a34a" active={status === "COMPLETED"} onClick={() => setStatus("COMPLETED")} /></Col>
        <Col xs={6} md={3}><Kpi icon="mdi:calendar-today" label="Created today" value={kpi.today} color="#475569" active={status === "TODAY"} onClick={() => setStatus("TODAY")} /></Col>
      </Row>

      {/* One card per department (closed by default) */}
      <button
        type="button"
        className="btn da-toggle w-100 d-flex align-items-center gap-2 mb-3 text-start px-3"
        style={{ minHeight: 48 }}
        aria-expanded={showDepts}
        onClick={() => setShowDepts((v) => !v)}
      >
        <Icon icon="mdi:domain" width="20" height="20" />
        <span className="fw-semibold text-nowrap">Departments overview</span>
        <span className="small text-muted text-nowrap d-none d-sm-inline">{deptNames.length} departments</span>
        <Icon icon={showDepts ? "mdi:chevron-up" : "mdi:chevron-down"} width="22" height="22" className="ms-auto" />
      </button>
      {!showDepts ? null : isLoading ? (
        <div className="text-center py-5"><Spinner /></div>
      ) : (
        <Row className="g-3 mb-4">
          {deptNames.map((n) => (
            <Col key={n} xs={12} md={6} xl={4} xxl>
              <DepartmentCard
                name={n}
                stat={statOf(n)}
                selected={dept.toLowerCase() === n.toLowerCase()}
                onSelect={() => setDept((cur) => (cur.toLowerCase() === n.toLowerCase() ? "ALL" : n))}
                onOpen={() => router.push(`/${slugOf(n)}`)}
              />
            </Col>
          ))}
        </Row>
      )}

      {kpi.noDept > 0 && (
        <div className="alert alert-warning d-flex flex-wrap align-items-center gap-2 py-2">
          <Icon icon="mdi:domain-off" width="20" height="20" />
          <span><strong>{kpi.noDept}</strong> job{kpi.noDept === 1 ? " has" : "s have"} no department yet.</span>
          <Button size="sm" variant="warning" className="ms-auto" onClick={() => { setDept(NONE); setStatus("ALL"); }}>Show them &amp; select a department</Button>
        </div>
      )}

      {/* Filters */}
      <Card className="da-page" style={{ borderRadius: 14, border: "1px solid #e4e7ec", boxShadow: "0 1px 2px rgba(16,24,40,.04), 0 8px 24px -16px rgba(16,24,40,.16)" }}>
        <Card.Body className="p-2 p-md-3 da-filters">
          <div className="da-stickybar" style={{ "--da-top": `${stickyTop}px` }}>
          {/* quick tabs: one tap sets the filters (swipe sideways on a phone) */}
          <div className="da-chips" role="tablist" aria-label="Quick filters">
            {quick.map((c) => (
              <button key={c.key} type="button" role="tab" aria-selected={c.on} className={`da-chip ${c.on ? "on" : ""} ${c.danger ? "danger" : ""}`} onClick={c.go}>
                <Icon icon={c.icon} width="18" height="18" /> {c.label}
                {c.count > 0 && <span className="da-n">{c.count}</span>}
              </button>
            ))}
          </div>
          <Row className="g-2 align-items-center mb-3">
            <Col xs={12} md={3}>
              <div className="da-sticky d-flex gap-2">
                <InputGroup>
                  <InputGroup.Text><Icon icon="mdi:magnify" width="18" height="18" /></InputGroup.Text>
                  <FormControl placeholder="Search job no, customer, vehicle, consultant, team, bay…" value={q} onChange={(e) => setQ(e.target.value)} />
                </InputGroup>
                <Button variant={showFilters || activeFilters ? "dark" : "outline-dark"} className="d-md-none da-filter-btn d-inline-flex align-items-center gap-1" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}>
                  <Icon icon="mdi:filter-variant" width="20" height="20" />
                  {activeFilters > 0 && <span className="da-n">{activeFilters}</span>}
                </Button>
              </div>
            </Col>
            <Col xs={6} md={2} className={showFilters ? "" : "d-none d-md-block"}>
              <FormSelect value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Department">
                <option value="ALL">All departments</option>
                {deptNames.map((n) => <option key={n} value={n}>{n}</option>)}
                <option value={NONE}>No department yet ({kpi.noDept})</option>
              </FormSelect>
            </Col>
            <Col xs={6} md={2} className={showFilters ? "" : "d-none d-md-block"}>
              <FormSelect value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
                <option value="ALL">Any status</option>
                <option value="IN_PROGRESS">In progress</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
                <option value="TODAY">Created today</option>
              </FormSelect>
            </Col>
            <Col xs={12} md={3} className={showFilters ? "" : "d-none d-md-block"}>
              <FormSelect value={appointment} onChange={(e) => setAppointment(e.target.value)} aria-label="Appointments" style={appointment ? { borderColor: "#111827", fontWeight: 600 } : undefined}>
                <option value="">Appointments: all jobs</option>
                <option value="ANY">With appointment</option>
                <option value="TODAY">Appointment today</option>
                <option value="UPCOMING">Upcoming appointments</option>
                <option value="PAST">Past appointments</option>
                <option value="NONE">Walk-in (no appointment)</option>
              </FormSelect>
            </Col>
            <Col xs={12} md={2} className="da-count text-md-end">
              <span className="text-muted small me-2">{total} job{total === 1 ? "" : "s"}</span>
              {(dept !== "ALL" || status !== "ALL" || appointment || overdue || q) && <Button size="sm" variant="link" onClick={reset}>Clear</Button>}
            </Col>
          </Row>
          <div className="da-jh"><span>Job &amp; Customer</span><span>Department &amp; Stage</span><span>Appointment &amp; Team</span><span>Reports</span><span className="text-end">Action</span></div>
          </div>

          {/* Tablet + desktop: one card per job (3 columns on a tablet, 5 on a desktop) */}
          <div className="d-none d-md-block">
            <div className="d-flex flex-column gap-3">
              {loadingFirst && [0, 1, 2, 3].map((n) => (
                <div key={`sk${n}`} className="da-jc">{[150, 130, 100, 110, 110].map((w, i) => <div key={i}><div className="da-skel" style={{ height: 16, width: w, maxWidth: "100%" }} /></div>)}</div>
              ))}
              {!loadingFirst && rows.length === 0 && <div className="text-center text-muted py-4">No jobs match the filters</div>}
              {!loadingFirst && pageRows.map((j) => <JobCard key={j.id} j={j} overdueHours={overdueHours} bay={bayStatus?.[j.id]} rep={reports?.[j.id]} onSheet={setSheetJobId} onInvoice={setInvoiceJobId} />)}
            </div>
          </div>

          {/* Mobile / tablet cards: job no + plate + stage + time in stage, one tap to call / WhatsApp, one main action button */}
          <div className="d-md-none d-flex flex-column gap-2">
            {loadingFirst && [0, 1, 2].map((n) => (
              <Card key={`msk${n}`} className="da-m-card"><Card.Body className="d-flex flex-column gap-2">
                <div className="da-skel" style={{ height: 20, width: "55%" }} />
                <div className="da-skel" style={{ height: 16, width: "75%" }} />
                <div className="da-skel" style={{ height: 28, width: "40%" }} />
                <div className="da-skel" style={{ height: 44, width: "100%" }} />
              </Card.Body></Card>
            ))}
            {!loadingFirst && rows.length === 0 && <div className="text-center text-muted py-4">No jobs match the filters</div>}
            {!loadingFirst && pageRows.map((j) => <MobileJobCard key={j.id} j={j} overdueHours={overdueHours} bay={bayStatus?.[j.id]} apptClass={apptRowClass(j)} toneClass={toneOf(j, overdueHours)} rep={reports?.[j.id]} onSheet={setSheetJobId} onInvoice={setInvoiceJobId} />)}
          </div>

          {total > 0 && (
            <div className="da-footer d-flex flex-wrap justify-content-between align-items-center gap-2 mt-3">
              <div className="d-flex flex-wrap align-items-center gap-2 small text-muted">
                <span>Rows</span>
                <FormSelect size="sm" style={{ width: 80 }} value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))} aria-label="Rows per page">
                  {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
                </FormSelect>
                <span>Showing {firstShown}-{lastShown} of {total}</span>
              </div>
              {pageCount > 1 && (
                <Pagination size="sm" className="mb-0">
                  <Pagination.Prev disabled={current === 1} onClick={() => setPage(current - 1)} />
                  {pageNumbers.map((n, i) => (
                    <span key={n} className="d-inline-flex">
                      {i > 0 && n - pageNumbers[i - 1] > 1 && <Pagination.Ellipsis disabled />}
                      <Pagination.Item active={n === current} onClick={() => setPage(n)}>{n}</Pagination.Item>
                    </span>
                  ))}
                  <Pagination.Next disabled={current === pageCount} onClick={() => setPage(current + 1)} />
                </Pagination>
              )}
            </div>
          )}
        </Card.Body>
      </Card>

      {sheetJobId && <InspectionSheetModal key={`sh${sheetJobId}`} jobId={sheetJobId} onHide={() => setSheetJobId(null)} />}
      {invoiceJobId && <InvoiceModal key={`inv${invoiceJobId}`} jobId={invoiceJobId} onHide={() => setInvoiceJobId(null)} />}
    </>
  );
}