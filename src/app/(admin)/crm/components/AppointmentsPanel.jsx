"use client";

// Jobs Dashboard > "Appointments"   ->   src\app\(admin)\crm\components\AppointmentsPanel.jsx   (shown by AllDepartmentsDashboard.jsx)
// Appointments created in the CRM (Customer Registration) wait here. "Create job" starts the job (same as Start Job); "Cancel" cancels the appointment.
import { useState } from "react";
import { Button, FormControl, InputGroup, Spinner, Table } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import { useCancelAppointmentMutation, useGetAppointmentsQuery, useStartAppointmentJobMutation } from "./appointmentApi";

const CANCEL_REASONS = ["Customer cancelled", "Customer did not come", "Customer asked to reschedule", "Vehicle problem solved", "Booked by mistake", "Duplicate appointment"];
const STATUS = [["PENDING", "Waiting"], ["CONVERTED", "Job created"], ["CANCELLED", "Cancelled"], ["ALL", "All"]];
const dateText = (d) => { const x = new Date(`${d}T00:00:00`); return isNaN(x) ? d : x.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }); };
const iso = (d) => d.toLocaleDateString("sv-SE");
const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const DAYS = [["ANY", "Any date"], ["TODAY", "Today"], ["TOMORROW", "Tomorrow"], ["WEEK", "Next 7 days"], ["CUSTOM", "Pick dates"]];
const rangeOf = (k, f, t) => k === "TODAY" ? { from: addDays(0), to: addDays(0) } : k === "TOMORROW" ? { from: addDays(1), to: addDays(1) } : k === "WEEK" ? { from: addDays(0), to: addDays(6) } : k === "CUSTOM" ? { from: f, to: t } : {};
const when = (d) => { const t = new Date().toLocaleDateString("sv-SE"); return d === t ? "today" : d > t ? "upcoming" : "past"; };

// standalone = the Appointments page (always open, no collapse header)
export default function AppointmentsPanel({ standalone = false }) {
  const [status, setStatus] = useState("PENDING");
  const [q, setQ] = useState("");
  const [day, setDay] = useState("ANY");
  const [df, setDf] = useState(""), [dt, setDt] = useState("");
  const [openState, setOpen] = useState(true);
  const open = standalone || openState;
  const { data, isLoading, isFetching, isError, refetch } = useGetAppointmentsQuery({ status, search: q.trim(), ...rangeOf(day, df, dt) }, { pollingInterval: 30000 });
  const [startJob] = useStartAppointmentJobMutation();
  const [cancel] = useCancelAppointmentMutation();
  const [busyId, setBusyId] = useState(null);
  const rows = data?.rows || [], c = data?.counts || {};
  const fail = (ex, fb) => Swal.fire({ title: "Error", text: ex?.data?.message || fb, icon: "error", confirmButtonColor: "#111" });

  const create = async (a) => {
    const ok = await Swal.fire({ title: "Create the job?", html: `<b>${a.regNo}</b> · ${a.customerName}<br/>The job will start now and ${a.consultantName || "the consultant"} is notified.`, icon: "question", showCancelButton: true, confirmButtonText: "Create job", confirmButtonColor: "#111" });
    if (!ok.isConfirmed) return;
    setBusyId(a.id);
    try {
      const r = await startJob(a.id).unwrap();
      await Swal.fire({ title: "Job created!", text: `${r.jobs.map((j) => j.jobNo).join(", ")} started for ${a.regNo}.`, icon: "success", confirmButtonColor: "#111" });
    } catch (ex) { fail(ex, "Could not create the job."); } finally { setBusyId(null); }
  };
  const cancelIt = async (a) => {
    const ok = await Swal.fire({
      title: "Cancel this appointment?",
      html: `<div style="margin-bottom:10px"><b>${a.regNo}</b> · ${a.customerName} · ${dateText(a.appointmentDate)}</div>
        <select id="ap-reason" class="swal2-select" style="width:90%;margin:0 auto;font-size:15px"><option value="">Select a reason…</option>${CANCEL_REASONS.map((r) => `<option>${r}</option>`).join("")}<option value="__other">Other</option></select>
        <textarea id="ap-reason-text" class="swal2-textarea" maxlength="300" placeholder="Type the reason" style="display:none;width:90%;margin:10px auto 0;font-size:15px"></textarea>`,
      icon: "warning", showCancelButton: true, confirmButtonText: "Cancel appointment", cancelButtonText: "Keep", confirmButtonColor: "#b91c1c",
      didOpen: () => {
        const sel = document.getElementById("ap-reason"), tx = document.getElementById("ap-reason-text");
        sel.addEventListener("change", () => { tx.style.display = sel.value === "__other" ? "block" : "none"; if (sel.value === "__other") tx.focus(); });
      },
      preConfirm: () => {
        const v = document.getElementById("ap-reason").value, t = document.getElementById("ap-reason-text").value.trim();
        if (!v) { Swal.showValidationMessage("Select a reason"); return false; }
        if (v === "__other" && !t) { Swal.showValidationMessage("Type the reason"); return false; }
        return v === "__other" ? t : v;
      },
    });
    if (!ok.isConfirmed) return;
    setBusyId(a.id);
    try { await cancel({ id: a.id, reason: ok.value }).unwrap(); } catch (ex) { fail(ex, "Could not cancel."); } finally { setBusyId(null); }
  };

  return (
    <div className="ap-card mb-3">
      <style>{`
        /* neutral surfaces, slate text, brand red only as the accent (badges / today), same system as the Jobs Dashboard */
        .ap-card { background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; box-shadow: 0 1px 2px rgba(16,24,40,.05); }
        .ap-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 14px 16px; cursor: pointer; }
        .ap-head h6 { margin: 0; font-weight: 700; color: #111827; display: flex; align-items: center; gap: 8px; }
        .ap-pill { display: inline-flex; align-items: center; gap: 4px; border-radius: 999px; padding: 1px 10px; font-size: .74rem; font-weight: 600; }
        .ap-body { padding: 0 16px 16px; }
        .ap-seg { display: inline-flex; gap: 6px; flex-wrap: wrap; }
        .ap-seg button { border: 1px solid #e5e7eb; background: #fff; color: #374151; border-radius: 999px; min-height: 34px; padding: 0 12px; font-size: .84rem; font-weight: 500; transition: background .15s, border-color .15s; }
        .ap-seg button:hover { background: #f9fafb; border-color: #d1d5db; }
        .ap-seg button.on { background: #111827; border-color: #111827; color: #fff; }
        .ap-search .form-control, .ap-search .input-group-text { min-height: 38px; border: 1px solid #d1d5db; background: #fff; }
        .ap-search .input-group-text { border-right: 0; border-radius: 10px 0 0 10px; color: #6b7280; } .ap-search .form-control { border-left: 0; border-radius: 0 10px 10px 0; font-size: .9rem; }
        .ap-search .form-control:focus { border-color: #d1d5db; box-shadow: none; } .ap-search:focus-within .input-group-text, .ap-search:focus-within .form-control { border-color: #9ca3af; }
        .ap-table { border-collapse: separate; border-spacing: 0; }
        .ap-table thead th { background: #f9fafb; color: #6b7280; font-size: .7rem; letter-spacing: .06em; text-transform: uppercase; font-weight: 600; padding: 10px 10px; border: 0; border-top: 1px solid #e5e7eb; border-bottom: 1px solid #e5e7eb; white-space: nowrap; }
        .ap-table thead th:first-child { border-left: 1px solid #e5e7eb; border-top-left-radius: 10px; } .ap-table thead th:last-child { border-right: 1px solid #e5e7eb; border-top-right-radius: 10px; }
        .ap-table td { padding: 12px 10px; vertical-align: middle; font-size: .86rem; border-bottom: 1px solid #f0f1f3; background: #fff; }
        .ap-table tbody tr:hover td { background: #f9fafb; }
        .ap-table tr.today td { background: #fffbeb; } .ap-table tr.today:hover td { background: #fef3c7; } .ap-table tr.today td:first-child { box-shadow: inset 3px 0 0 #c8102e; }
        .ap-table tr.past td:first-child { box-shadow: inset 3px 0 0 #d97706; }
        .ap-no { display: inline-block; white-space: nowrap; background: #f3f4f6; color: #111827; border: 1px solid #e5e7eb; border-radius: 6px; padding: 2px 8px; font-weight: 700; font-size: .8rem; font-variant-numeric: tabular-nums; }
        .ap-plate { display: inline-flex; background: #fde047; color: #111; border: 1px solid #a16207; border-radius: 5px; padding: 0 7px; font-weight: 800; font-size: .76rem; letter-spacing: .05em; }
        .ap-go { border: 0; border-radius: 8px; color: #fff; font-weight: 600; font-size: .8rem; padding: 7px 12px; background: #111827; display: inline-flex; align-items: center; gap: 5px; transition: background .15s; }
        .ap-go:hover:not(:disabled) { background: #1f2937; } .ap-go:disabled { opacity: .55; }
        .ap-x { border-radius: 8px; border: 1px solid #e5e7eb; background: #fff; color: #6b7280; padding: 6px 8px; line-height: 1; } .ap-x:hover:not(:disabled) { color: #b91c1c; border-color: #fecaca; background: #fff5f5; }
        @media (max-width: 767.98px) { .ap-head { padding: 12px; } .ap-body { padding: 0 12px 12px; } }
      `}</style>
      <div className="ap-head" onClick={standalone ? undefined : () => setOpen((o) => !o)} role={standalone ? undefined : "button"} aria-expanded={open} style={standalone ? { cursor: "default" } : undefined}>
        <h6><Icon icon="mdi:calendar-clock" width="20" height="20" style={{ color: "#6b7280" }} /> Waiting for a job</h6>
        <span className="ap-pill" style={{ background: "#111827", color: "#fff" }}>{c.pending ?? 0} waiting</span>
        {c.today > 0 && <span className="ap-pill" style={{ background: "#fde8ea", color: "#c8102e" }}>{c.today} today</span>}
        {c.late > 0 && <span className="ap-pill" style={{ background: "#fef3c7", color: "#b45309" }}>{c.late} late</span>}
        <span className="ms-auto text-muted small d-flex align-items-center gap-1">{isFetching && <Spinner size="sm" />}{!standalone && <Icon icon={open ? "mdi:chevron-up" : "mdi:chevron-down"} width="22" height="22" />}</span>
      </div>
      {open && (
        <div className="ap-body">
          <div className="d-flex flex-wrap gap-2 align-items-center mb-2">
            <div className="ap-seg" role="tablist" aria-label="Status">{STATUS.map(([k, l]) => <button key={k} type="button" className={status === k ? "on" : ""} onClick={() => setStatus(k)}>{l}</button>)}</div>
            <InputGroup className="ap-search" style={{ maxWidth: 300 }}>
              <InputGroup.Text className="bg-white"><Icon icon="mdi:magnify" width="16" height="16" /></InputGroup.Text>
              <FormControl value={q} onChange={(e) => setQ(e.target.value)} placeholder="Plate, customer or phone" />
            </InputGroup>
            <Button variant="outline-secondary" className="ap-x" onClick={refetch} title="Refresh"><Icon icon="mdi:refresh" width="18" height="18" /></Button>
          </div>
          <div className="d-flex flex-wrap gap-2 align-items-center mb-2">
            <div className="ap-seg" role="tablist" aria-label="Day">{DAYS.map(([k, l]) => <button key={k} type="button" className={day === k ? "on" : ""} onClick={() => setDay(k)}>{l}</button>)}</div>
            {day === "CUSTOM" && (
              <div className="d-flex align-items-center gap-1">
                <FormControl type="date" size="sm" value={df} max={dt || undefined} onChange={(e) => setDf(e.target.value)} style={{ width: 150 }} aria-label="From date" />
                <span className="text-muted small">to</span>
                <FormControl type="date" size="sm" value={dt} min={df || undefined} onChange={(e) => setDt(e.target.value)} style={{ width: 150 }} aria-label="To date" />
              </div>
            )}
            {day !== "ANY" && <button type="button" className="btn btn-link btn-sm p-0 text-muted" onClick={() => { setDay("ANY"); setDf(""); setDt(""); }}>Clear</button>}
          </div>
          {isLoading ? <div className="text-center py-4"><Spinner size="sm" /></div>
            : isError ? <div className="alert alert-danger py-2 mb-0">Could not load the appointments. <Button size="sm" variant="link" onClick={refetch}>Try again</Button></div>
            : rows.length === 0 ? <div className="text-center text-muted py-4"><Icon icon="mdi:calendar-check-outline" width="34" height="34" /><div>{status === "PENDING" ? "No appointments waiting" : "No appointments"}</div></div>
            : (
              <div style={{ overflowX: "auto" }}>
                <Table size="sm" className="ap-table align-middle mb-0">
                  <thead><tr><th>Appointment</th><th>Date &amp; time</th><th>Customer</th><th>Vehicle</th><th>Department</th><th>Consultant</th><th>Matter</th><th /></tr></thead>
                  <tbody>
                    {rows.map((a) => {
                      const w = a.status === "PENDING" ? when(a.appointmentDate) : "";
                      return (
                        <tr key={a.id} className={w === "today" ? "today" : w === "past" ? "past" : ""}>
                          <td><span className="ap-no">{a.appointmentNo}</span></td>
                          <td className="text-nowrap">{w === "today" ? <span className="ap-pill" style={{ background: "#fde8ea", color: "#c8102e" }}>Today</span> : dateText(a.appointmentDate)}{a.appointmentTime ? ` · ${a.appointmentTime}` : ""}{w === "past" && <div className="small fw-semibold" style={{ color: "#b45309" }}>Late</div>}</td>
                          <td>{a.customerName}<div className="small text-muted">{a.phone}</div></td>
                          <td><span className="ap-plate">{a.regNo}</span></td>
                          <td>{a.departmentName || "-"}{a.salesOfficer && <div className="small text-muted">{a.salesOfficer}</div>}</td>
                          <td>{a.consultantName || "-"}</td>
                          <td style={{ maxWidth: 220 }} className="text-truncate" title={a.matter || ""}>{a.matter || "-"}</td>
                          <td className="text-end text-nowrap">
                            {a.status === "PENDING" ? (
                              <>
                                <button type="button" className="ap-go me-1" disabled={busyId === a.id} onClick={() => create(a)}>{busyId === a.id ? <Spinner size="sm" /> : <Icon icon="mdi:play-circle-outline" width="16" height="16" />} Create job</button>
                                <Button variant="light" className="ap-x d-inline-flex align-items-center gap-1 fw-semibold" style={{ padding: "6px 10px", fontSize: 13 }} disabled={busyId === a.id} onClick={() => cancelIt(a)} title="Cancel the appointment"><Icon icon="mdi:close" width="16" height="16" /> Cancel</Button>
                              </>
                            ) : a.status === "CONVERTED" ? <span className="ap-pill" style={{ background: "#dcfce7", color: "#15803d" }}>{a.jobNo || "Job created"}</span> : <><span className="ap-pill" style={{ background: "#f3f4f6", color: "#6b7280" }}>Cancelled</span>{a.cancelReason && <div className="small text-muted text-truncate ms-auto" style={{ maxWidth: 200 }} title={a.cancelReason}>{a.cancelReason}</div>}</>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </Table>
              </div>
            )}
        </div>
      )}
    </div>
  );
}