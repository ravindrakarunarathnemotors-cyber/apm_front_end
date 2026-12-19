"use client";

// Every action of the Appointments dashboard (create job, confirm, arrived, remind, no-show, cancel, reassign, reschedule, bulk)
//   ->   src\app\(admin)\crm\components\useAppointmentActions.js
import { useState } from "react";
import Swal from "sweetalert2";
import { useAppointmentActionMutation, useBulkAppointmentsMutation, useStartAppointmentJobMutation, useUpdateAppointmentMutation } from "./appointmentApi";
import { askCancelReason, askConsultant, dateText } from "./appointmentUtils";

const toast = (title, icon = "success") => Swal.fire({ toast: true, position: "top-end", icon, title, showConfirmButton: false, timer: 2400, timerProgressBar: true });
const fail = (ex, fb) => Swal.fire({ title: "Error", text: ex?.data?.message || fb, icon: "error", confirmButtonColor: "#111" });

export default function useAppointmentActions(meta) {
  const [startJob] = useStartAppointmentJobMutation();
  const [act] = useAppointmentActionMutation();
  const [patch] = useUpdateAppointmentMutation();
  const [bulk] = useBulkAppointmentsMutation();
  const [busyId, setBusyId] = useState(null);
  const consultants = meta?.consultants || [];

  const guard = async (a, fn) => { setBusyId(a.id); try { return await fn(); } finally { setBusyId(null); } };

  const createJob = async (a) => {
    const ok = await Swal.fire({ title: "Create the job?", html: `<b>${a.regNo}</b> · ${a.customerName}<br/>The job will start now and ${a.consultantName || "the consultant"} is notified.`, icon: "question", showCancelButton: true, confirmButtonText: "Create job", confirmButtonColor: "#111" });
    if (!ok.isConfirmed) return false;
    return guard(a, async () => {
      try {
        const r = await startJob(a.id).unwrap();
        await Swal.fire({ title: "Job created!", text: `${r.jobs.map((j) => j.jobNo).join(", ")} started for ${a.regNo}.`, icon: "success", confirmButtonColor: "#111" });
        return true;
      } catch (ex) { fail(ex, "Could not create the job."); return false; }
    });
  };

  const MSG = { confirm: "Confirmed", unconfirm: "Confirmation removed", arrived: "Marked as arrived", unarrived: "Arrival removed", reopen: "Appointment reopened", remind: "SMS reminder sent" };
  // confirm | unconfirm | arrived | unarrived | reopen | remind | no_show
  const run = async (a, action) => {
    if (action === "no_show") {
      const ok = await Swal.fire({ title: "Mark as no-show?", html: `<b>${a.regNo}</b> · ${a.customerName} did not come.`, icon: "warning", showCancelButton: true, confirmButtonText: "Mark no-show", confirmButtonColor: "#111" });
      if (!ok.isConfirmed) return false;
    }
    if (action === "remind") {
      const ok = await Swal.fire({ title: "Send an SMS reminder?", html: `To <b>${a.customerName}</b> (${a.phone}) for ${dateText(a.appointmentDate)} ${a.appointmentTime || ""}.`, icon: "question", showCancelButton: true, confirmButtonText: "Send SMS", confirmButtonColor: "#111" });
      if (!ok.isConfirmed) return false;
    }
    return guard(a, async () => {
      try { await act({ id: a.id, action }).unwrap(); toast(MSG[action] || "Marked as no-show"); return true; }
      catch (ex) { fail(ex, "Could not do that."); return false; }
    });
  };

  const cancel = async (a) => {
    const reason = await askCancelReason("Cancel this appointment?", `<b>${a.regNo}</b> · ${a.customerName} · ${dateText(a.appointmentDate)}`);
    if (!reason) return false;
    return guard(a, async () => {
      try { await act({ id: a.id, action: "cancel", reason }).unwrap(); toast("Appointment cancelled"); return true; }
      catch (ex) { fail(ex, "Could not cancel."); return false; }
    });
  };

  const reassign = async (a) => {
    const id = await askConsultant(consultants, `Assign ${a.regNo} to…`);
    if (!id) return false;
    return guard(a, async () => {
      try { await act({ id: a.id, action: "reassign", consultantId: id }).unwrap(); toast("Consultant changed"); return true; }
      catch (ex) { fail(ex, "Could not change the consultant."); return false; }
    });
  };

  // changes: { date?, time?, departmentId?, consultantId?, salesOfficer?, matter?, notes? }
  // confirm = ask first (drag and drop); notify = SMS the customer about the new time
  const reschedule = async (a, changes, { confirm = false, notify = false } = {}) => {
    let tell = notify;
    if (confirm) {
      const r = await Swal.fire({
        title: "Reschedule this appointment?",
        html: `<b>${a.regNo}</b> · ${a.customerName}<br/>${dateText(a.appointmentDate)} ${a.appointmentTime || ""} → <b>${dateText(changes.date ?? a.appointmentDate)} ${changes.time ?? a.appointmentTime ?? ""}</b>`,
        input: "checkbox", inputPlaceholder: "Send an SMS to the customer", showCancelButton: true, confirmButtonText: "Reschedule", confirmButtonColor: "#111",
      });
      if (!r.isConfirmed) return false;
      tell = !!r.value;
    }
    const send = (force) => patch({ id: a.id, ...changes, notify: tell, force }).unwrap();
    return guard(a, async () => {
      try {
        const r = await send(false);
        if (r?.sms && !r.sms.sent) toast(`Saved, but the SMS was not sent: ${r.sms.error || ""}`, "warning"); else toast(r?.message === "Nothing changed" ? "Nothing changed" : "Appointment updated");
        return true;
      } catch (ex) {
        if (ex?.data?.code === "CAPACITY") {
          const r = await Swal.fire({ title: "This hour is full", text: `${ex.data.message}. Book it anyway?`, icon: "warning", showCancelButton: true, confirmButtonText: "Book anyway", confirmButtonColor: "#111" });
          if (!r.isConfirmed) return false;
          try { await send(true); toast("Appointment updated"); return true; } catch (e2) { fail(e2, "Could not update the appointment."); return false; }
        }
        fail(ex, "Could not update the appointment."); return false;
      }
    });
  };

  // ids: appointment ids; action: confirm | no_show | cancel | remind | reassign | reopen
  const bulkRun = async (ids, action) => {
    if (!ids.length) return false;
    const body = { ids, action };
    if (action === "cancel") { const reason = await askCancelReason(`Cancel ${ids.length} appointment${ids.length === 1 ? "" : "s"}?`, "The same reason is saved on all of them."); if (!reason) return false; body.reason = reason; }
    else if (action === "reassign") { const id = await askConsultant(consultants, `Assign ${ids.length} appointment${ids.length === 1 ? "" : "s"} to…`); if (!id) return false; body.consultantId = id; }
    else {
      const label = { confirm: "Confirm", no_show: "Mark as no-show", remind: "Send an SMS reminder for", reopen: "Reopen" }[action];
      const ok = await Swal.fire({ title: `${label} ${ids.length} appointment${ids.length === 1 ? "" : "s"}?`, icon: "question", showCancelButton: true, confirmButtonText: "Yes", confirmButtonColor: "#111" });
      if (!ok.isConfirmed) return false;
    }
    try {
      const r = await bulk(body).unwrap();
      if (r.failed?.length) await Swal.fire({ title: `${r.done} done, ${r.failed.length} skipped`, html: r.failed.slice(0, 8).map((f) => `<div style="text-align:left;font-size:14px"><b>${f.appointmentNo}</b> · ${f.message}</div>`).join(""), icon: r.done ? "warning" : "error", confirmButtonColor: "#111" });
      else toast(`${r.done} done`);
      return true;
    } catch (ex) { fail(ex, "Could not do that."); return false; }
  };

  return { busyId, createJob, run, cancel, reassign, reschedule, bulkRun };
}