// Shared helpers of the Appointments dashboard   ->   src\app\(admin)\crm\components\appointmentUtils.js
import Swal from "sweetalert2";

/* ----------------------------- dates (local time, yyyy-mm-dd) ----------------------------- */
export const iso = (d) => d.toLocaleDateString("sv-SE");
export const todayIso = () => iso(new Date());
export const shiftIso = (s, n) => { const d = new Date(`${s}T00:00:00`); d.setDate(d.getDate() + n); return iso(d); };
export const mondayOf = (s) => { const d = new Date(`${s}T00:00:00`); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(d); };
export const dateText = (s) => { const x = new Date(`${s}T00:00:00`); return Number.isNaN(x.getTime()) ? String(s || "") : x.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }); };
export const shortDate = (s) => { const x = new Date(`${s}T00:00:00`); return Number.isNaN(x.getTime()) ? String(s || "") : x.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }); };
export const weekday = (s) => { const x = new Date(`${s}T00:00:00`); return Number.isNaN(x.getTime()) ? "" : x.toLocaleDateString("en-GB", { weekday: "short" }); };
export const dayHeading = (s) => { const t = todayIso(); return `${s === t ? "Today" : s === shiftIso(t, 1) ? "Tomorrow" : s === shiftIso(t, -1) ? "Yesterday" : weekday(s)} · ${dateText(s)}`; };
export const stamp = (v) => { const x = v ? new Date(v) : null; return x && !Number.isNaN(x.getTime()) ? x.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : ""; };
export const mins = (n) => { if (!Number.isFinite(n)) return ""; const a = Math.abs(Math.round(n)), d = Math.floor(a / 1440), h = Math.floor((a % 1440) / 60); return d ? `${d}d ${h}h` : h ? `${h}h ${a % 60}m` : `${a}m`; };
export const apptTime = (a) => new Date(`${a.appointmentDate}T${a.appointmentTime || "23:59"}:00`);
export const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
export const hh = (h) => `${String(h).padStart(2, "0")}:00`;

/* ----------------------------- status / flow ----------------------------- */
// Booked -> Confirmed -> Arrived -> Job created (or Cancelled / No-show)
export const FLOW = {
  BOOKED: { label: "Booked", bg: "#f1f5f9", fg: "#475569", bar: "#cbd5e1" },
  CONFIRMED: { label: "Confirmed", bg: "#e2e8f0", fg: "#1e293b", bar: "#64748b" },
  ARRIVED: { label: "Arrived", bg: "#dcfce7", fg: "#15803d", bar: "#16a34a" },
  CONVERTED: { label: "Job created", bg: "#dcfce7", fg: "#15803d", bar: "#16a34a" },
  CANCELLED: { label: "Cancelled", bg: "#f3f4f6", fg: "#6b7280", bar: "#d1d5db" },
  NO_SHOW: { label: "No-show", bg: "#fef3c7", fg: "#92400e", bar: "#d97706" },
};
export const flowOf = (a) => (a.status !== "PENDING" ? a.status : a.arrivedAt ? "ARRIVED" : a.confirmedAt ? "CONFIRMED" : "BOOKED");

// the time chip of a waiting appointment: Late / Today / Tomorrow / in N days
export function whenChip(a) {
  if (a.status !== "PENDING") return null;
  const t = todayIso(), ms = apptTime(a) - Date.now();
  if (a.late) return { text: `Late · ${mins(-ms / 60000)}`, bg: "#fef3c7", fg: "#92400e" };
  if (a.appointmentDate === t) return { text: ms < 6 * 3600e3 ? `Today · in ${mins(ms / 60000)}` : "Today", bg: "#111827", fg: "#fff" };
  if (a.appointmentDate === shiftIso(t, 1)) return { text: "Tomorrow", bg: "#e2e8f0", fg: "#1e293b" };
  return null;
}

/* ----------------------------- phone ----------------------------- */
export const telOf = (n) => String(n || "").replace(/[^\d+]/g, "");
export const waOf = (n) => { const d = String(n || "").replace(/\D/g, ""); return !d ? "" : d.startsWith("94") ? d : d.startsWith("0") ? `94${d.slice(1)}` : `94${d}`; };

/* ----------------------------- dialogs ----------------------------- */
export const CANCEL_REASONS = ["Customer cancelled", "Customer did not come", "Customer asked to reschedule", "Vehicle problem solved", "Booked by mistake", "Duplicate appointment"];
// asks for the cancel reason; returns the text or null
export async function askCancelReason(title, line) {
  const ok = await Swal.fire({
    title,
    html: `<div style="margin-bottom:10px">${line || ""}</div>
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
  return ok.isConfirmed ? ok.value : null;
}
// asks which consultant; returns the id or null
export async function askConsultant(consultants, title = "Assign to which consultant?") {
  const options = Object.fromEntries(consultants.map((c) => [String(c.id), c.name]));
  const r = await Swal.fire({ title, input: "select", inputOptions: options, inputPlaceholder: "Select a consultant", showCancelButton: true, confirmButtonText: "Assign", confirmButtonColor: "#111", inputValidator: (v) => (v ? undefined : "Select a consultant") });
  return r.isConfirmed ? Number(r.value) : null;
}

/* ----------------------------- export / print ----------------------------- */
const csvCell = (v) => { const s = String(v ?? ""); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function downloadCsv(name, rows) {
  const head = ["Appointment", "Date", "Time", "Status", "Stage", "Customer", "Phone", "Vehicle", "Vehicle type", "Department", "Consultant", "Sales officer", "Matter", "Notes", "Job", "Cancel reason"];
  const lines = rows.map((a) => [a.appointmentNo, a.appointmentDate, a.appointmentTime, FLOW[a.status]?.label || a.status, FLOW[flowOf(a)].label, a.customerName, a.phone, a.regNo, a.vehicleType, a.departmentName, a.consultantName, a.salesOfficer, a.matter, a.notes, a.jobNo, a.cancelReason].map(csvCell).join(","));
  const blob = new Blob(["﻿" + [head.join(","), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob), el = document.createElement("a");
  el.href = url; el.download = `${name}.csv`; document.body.appendChild(el); el.click(); el.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export function printSheet(title, rows) {
  const w = window.open("", "_blank");
  if (!w) { Swal.fire({ title: "Allow pop-ups", text: "Allow pop-ups for this site to print the sheet.", icon: "info", confirmButtonColor: "#111" }); return; }
  const byDate = {};
  rows.forEach((a) => { (byDate[a.appointmentDate] ||= []).push(a); });
  const body = Object.keys(byDate).sort().map((d) => `<h3>${esc(dayHeading(d))}</h3><table><thead><tr><th>Time</th><th>No</th><th>Vehicle</th><th>Customer</th><th>Phone</th><th>Department</th><th>Consultant</th><th>Matter</th><th>Status</th><th>Arrived</th></tr></thead><tbody>${
    byDate[d].sort((x, y) => String(x.appointmentTime).localeCompare(String(y.appointmentTime))).map((a) => `<tr><td>${esc(a.appointmentTime)}</td><td>${esc(a.appointmentNo)}</td><td><b>${esc(a.regNo)}</b></td><td>${esc(a.customerName)}</td><td>${esc(a.phone)}</td><td>${esc(a.departmentName || "-")}</td><td>${esc(a.consultantName || "-")}</td><td>${esc(a.matter || "")}</td><td>${esc(FLOW[flowOf(a)].label)}</td><td style="width:60px"></td></tr>`).join("")}</tbody></table>`).join("");
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
    body{font:12px/1.4 Arial,sans-serif;color:#111;margin:20px} h2{margin:0 0 2px} h3{margin:18px 0 6px;font-size:13px} .sub{color:#666;margin-bottom:6px}
    table{width:100%;border-collapse:collapse} th,td{border:1px solid #bbb;padding:4px 6px;text-align:left;vertical-align:top} th{background:#f1f1f1;font-size:11px;text-transform:uppercase}
    @media print{body{margin:8mm}}</style></head><body><h2>${esc(title)}</h2><div class="sub">Printed ${esc(new Date().toLocaleString("en-GB"))} · ${rows.length} appointment${rows.length === 1 ? "" : "s"}</div>${body || "<p>No appointments.</p>"}</body></html>`);
  w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
}