"use client";

import { useEffect, useRef, useState } from "react";
import { Alert, Button, Collapse, Form, FormControl, Modal, ProgressBar, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import {
  useCompleteInternalInspectionMutation,
  useGetInternalInspectionQuery,
  useSaveInternalInspectionMutation,
  useSendInternalReminderMutation,
} from "./internalInspectionApi";

// Internal Inspection - 1 (the stage after "Customer Approval"): a confirmation checklist.
// Props: jobId, onHide, onSaved?({ jobId, stageCompleted })
const SECTION_UI = {
  PRE_REPAIR: { icon: "mdi:clipboard-check-outline", color: "#2563eb" },
  PPE: { icon: "mdi:shield-account-outline", color: "#dc2626" },
  VEHICLE_PROTECTION: { icon: "mdi:car-seat", color: "#7c3aed" },
  SPARE_PARTS: { icon: "mdi:cog-transfer-outline", color: "#ea580c" },
};
const letter = (n) => String.fromCharCode(97 + (n % 26));
const when = (v) => (v ? new Date(v).toLocaleString() : "");
const toWaNumber = (raw) => {
  const d = String(raw || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("94")) return d;
  return d.startsWith("0") ? `94${d.slice(1)}` : d;
};

// estimate time is saved as decimal hours (1.5 = 1 hr 30 min)
const fmtTime = (hours, days) => {
  const t = Number(hours) || 0; let h = Math.floor(t + 1e-6); let m = Math.round((t - h) * 60); if (m >= 60) { h += 1; m = 0; }
  const d = Number(days) || 0;
  return [d > 0 ? `${d} Day${d === 1 ? "" : "s"}` : "", h > 0 ? `${h} Hrs` : "", m > 0 ? `${m} Min` : ""].filter(Boolean).join(" ");
};

function Card({ title, icon, color: _sectionColor, summary, done, right, children, className = "mb-3", defaultOpen = true }) {
  const color = "#c8102e"; // one theme colour for every section (black + red)
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`bg-white rounded-3 ${className}`} style={{ border: "1px solid #e2e8f0", boxShadow: "0 1px 4px rgba(15,23,42,.07)", borderLeft: `4px solid ${color}` }}>
      <div className="d-flex flex-wrap align-items-center gap-2 py-1 px-3" role="button" aria-expanded={open} onClick={() => setOpen(!open)}
        style={{ background: open ? `color-mix(in srgb, ${color} 7%, white)` : "#fff", borderRadius: open ? "0.45rem 0.45rem 0 0" : "0.45rem" }}>
        <span className="d-inline-flex align-items-center justify-content-center rounded-circle flex-shrink-0" style={{ width: 36, height: 36, color, background: `color-mix(in srgb, ${color} 14%, white)` }}>
          <Icon icon={icon} width="20" height="20" />
        </span>
        <div className="me-auto" style={{ minWidth: 150 }}>
          <div className="fw-bold d-flex align-items-center gap-2">{title}{done && <Icon icon="mdi:check-circle" width="18" height="18" className="text-success" />}</div>
          {summary && <div className="small text-muted">{summary}</div>}
        </div>
        {right && <div onClick={(e) => e.stopPropagation()}>{right}</div>}
        <Icon icon={open ? "mdi:chevron-up" : "mdi:chevron-down"} width="22" height="22" className="text-muted flex-shrink-0" />
      </div>
      <Collapse in={open}><div><div className="p-2 px-3 border-top">{children}</div></div></Collapse>
    </div>
  );
}

// The details that belong to a checklist item, shown right under it (what the person has to check). The labels come from the
// checklist settings, so the item is recognised by its words. Returns null when nothing fits.
const LI = ({ items }) => (items?.length ? <ul className="mb-0 ps-3">{items.map((x, n) => <li key={n}>{x}</li>)}</ul> : <span className="text-muted">-</span>);
const KV = ({ k, children }) => <div className="d-flex gap-2"><span className="text-muted flex-shrink-0" style={{ minWidth: 118 }}>{k}</span><div className="flex-grow-1">{children}</div></div>;
function itemDetail(label, section, data) {
  const l = String(label || "").toLowerCase();
  const ap = data.approval, d = data.details || {}, c = d.card || {}, dg = d.diagnosis || {}, parts = data.parts || [];
  const vehicle = [c.vehicleType, c.year, c.colour, c.mileage != null ? `${Number(c.mileage).toLocaleString()} km` : ""].filter(Boolean).join(" · ");
  const partsBy = ap?.partsBy === "CLIENT" ? "the customer" : ap?.partsBy === "COMPANY" ? "the company" : "-";
  if (section === "SPARE_PARTS") {
    if (/provided|customer|company/.test(l)) {
      const mine = parts.filter((p) => p.byCustomer), ours = parts.filter((p) => !p.byCustomer);
      return (<>
        <KV k="Provided by">{partsBy}</KV>
        <KV k="Customer brings">{mine.length ? <LI items={mine.map((p) => `${p.name} × ${p.qty}`)} /> : <span className="text-muted">-</span>}</KV>
        <KV k="Company supplies">{ours.length ? <LI items={ours.map((p) => `${p.name}${p.brand ? ` (${p.brand})` : ""} × ${p.qty}`)} /> : <span className="text-muted">-</span>}</KV>
      </>);
    }
    if (/list|part/.test(l)) {
      return parts.length ? (
        <table className="table table-sm mb-0 align-middle" style={{ background: "transparent" }}>
          <thead><tr className="text-muted"><th>Part</th><th>Brand · Quality</th><th className="text-end">Qty</th><th>From</th></tr></thead>
          <tbody>{parts.map((p) => (
            <tr key={p.id}><td className="fw-semibold">{p.name}</td><td>{[p.brand, p.quality].filter(Boolean).join(" · ") || "-"}</td><td className="text-end">{p.qty}</td>
              <td><span className={`badge ${p.byCustomer ? "text-bg-warning" : "text-bg-light border"}`}>{p.byCustomer ? "Customer" : "Company"}</span></td></tr>
          ))}</tbody>
        </table>
      ) : <span className="text-muted">No spare parts on this job</span>;
    }
    return null;
  }
  if (/additional|extra|note/.test(l)) {
    return (<>
      <KV k="Extra note">{ap?.extraNote || <span className="text-muted">-</span>}</KV>
      <KV k="Job card note">{c.jobCardNote || <span className="text-muted">-</span>}</KV>
      <KV k="Customer matter">{c.matter || <span className="text-muted">-</span>}</KV>
    </>);
  }
  if (/estimat|time/.test(l)) {
    return (<>
      <KV k="Estimated time"><b>{fmtTime(ap?.estHours, ap?.estDays) || "-"}</b></KV>
      <KV k="Confirmation">{ap?.decision === "TOTAL" ? "Total approved" : ap?.decision === "PARTIAL" ? "Agreed scope only" : "-"}</KV>
    </>);
  }
  if (/diagnos/.test(l)) {
    return (<>
      <KV k="Faults reported"><LI items={dg.faults} /></KV>
      <KV k="Identified faults"><LI items={dg.identified} /></KV>
      <KV k="Root causes"><LI items={dg.rootCauses} /></KV>
    </>);
  }
  if (/approval|agreed|scope/.test(l)) {
    return (<>
      <KV k="Confirmation"><b>{ap?.decision === "TOTAL" ? "Total approved" : ap?.decision === "PARTIAL" ? "Agreed scope only" : "-"}</b></KV>
      {ap?.decision === "PARTIAL" && <KV k="Agreed scope"><LI items={ap.agreedScope} /></KV>}
      <KV k="Repairs"><LI items={(d.repairs || []).map((r) => `${r.description}${r.qty > 1 ? ` × ${r.qty}` : ""}`)} /></KV>
    </>);
  }
  if (/manual/.test(l)) {
    return (<>
      <KV k="Vehicle">{vehicle || "-"}</KV>
      <KV k="Chassis no">{c.chassisNo || "-"}</KV>
      <KV k="Engine no">{c.engineNo || "-"}</KV>
    </>);
  }
  if (/job card|detail/.test(l)) {
    return (<>
      <KV k="Vehicle">{vehicle || "-"}</KV>
      <KV k="Customer matter">{c.matter || <span className="text-muted">-</span>}</KV>
      <KV k="Repair jobs"><LI items={(d.repairs || []).map((r) => `${r.description}${r.qty > 1 ? ` × ${r.qty}` : ""}`)} /></KV>
      <KV k="Consultant">{c.consultant || "-"}</KV>
    </>);
  }
  return null;
}

// One tick row (big tap target)
function Row({ n, label, checked, onChange, disabled, onRemove, onView, viewing }) {
  return (
    <label className={`ii-row d-flex align-items-center gap-3 border rounded-3 px-2 py-1 w-100 ${checked ? "on" : "bg-white"}`} style={{ cursor: disabled ? "default" : "pointer", minHeight: 40 }}>
      <Form.Check.Input type="checkbox" className="mt-0 flex-shrink-0" style={{ width: 20, height: 20 }} checked={checked} disabled={disabled} onChange={onChange} />
      <span className="text-muted">{letter(n)}.</span>
      <span className="flex-grow-1">{label}</span>
      {onView && <button type="button" className={`btn btn-sm ${viewing ? "btn-dark" : "btn-outline-dark"} d-inline-flex align-items-center gap-1`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); onView(); }}><Icon icon={viewing ? "mdi:eye-off-outline" : "mdi:eye-outline"} width="16" height="16" />{viewing ? "Hide" : "View"}</button>}
      {onRemove && !disabled && <button type="button" className="btn btn-sm btn-outline-danger" onClick={(e) => { e.preventDefault(); onRemove(); }}><Icon icon="mdi:delete-outline" width="16" height="16" /></button>}
    </label>
  );
}

export default function InternalInspectionModal({ jobId, onHide, onSaved }) {
  const { data, isLoading, isError, error: loadError, refetch, isFetching } = useGetInternalInspectionQuery(jobId, { skip: !jobId, refetchOnMountOrArgChange: true });
  const [save, { isLoading: saving }] = useSaveInternalInspectionMutation();
  const [complete, { isLoading: completing }] = useCompleteInternalInspectionMutation();
  const [remind, { isLoading: reminding }] = useSendInternalReminderMutation();

  const [checked, setChecked] = useState(null);     // array of item ids
  const [extras, setExtras] = useState([]);          // [{ section, label, checked }]
  const [notes, setNotes] = useState("");
  const [viewIds, setViewIds] = useState([]);          // checklist items whose details are open
  const [drafts, setDrafts] = useState({});          // new "more option" text per section
  const [error, setErrorState] = useState("");
  const setError = (m) => { setErrorState(m); if (m) Swal.fire({ title: "Please check", text: m, icon: "error", confirmButtonText: "OK", confirmButtonColor: "#111" }); };
  const snapRef = useRef("");

  const job = data?.job;
  const readOnly = data && !data.canRecord;
  const snap = (c, e, n) => JSON.stringify({ c: [...c].sort(), e, n });

  useEffect(() => {
    if (!data || checked) return;
    const c = data.sections.flatMap((s) => s.items.filter((i) => i.checked).map((i) => i.id));
    const e = data.sections.flatMap((s) => s.extras.map((x) => ({ section: s.key, label: x.label, checked: x.checked })));
    setChecked(c); setExtras(e); setNotes(data.header.notes || "");
    snapRef.current = snap(c, e, data.header.notes || "");
  }, [data, checked]);

  const dirty = checked && snap(checked, extras, notes) !== snapRef.current;
  const toggleItem = (id) => setChecked((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const toggleExtra = (i) => setExtras((x) => x.map((e, n) => (n === i ? { ...e, checked: !e.checked } : e)));
  const addExtra = (section) => {
    const t = (drafts[section] || "").trim();
    if (!t) return;
    setExtras((x) => [...x, { section, label: t, checked: false }]);
    setDrafts((d) => ({ ...d, [section]: "" }));
  };
  const selectAll = (s) => {
    const ids = s.items.map((i) => i.id);
    const all = ids.every((id) => checked.includes(id));
    setChecked((c) => (all ? c.filter((x) => !ids.includes(x)) : [...new Set([...c, ...ids])]));
    setExtras((x) => x.map((e) => (e.section === s.key ? { ...e, checked: !all } : e)));
  };

  const doSave = async () => {
    await save({ jobId, checkedItemIds: checked, extras, notes }).unwrap();
    snapRef.current = snap(checked, extras, notes);
  };
  const saveClick = async () => {
    setError("");
    try { await doSave(); Swal.fire({ title: "Saved", icon: "success", timer: 900, showConfirmButton: false }); } catch (ex) { setError(ex?.data?.message || "Could not save."); }
  };

  const total = data ? data.sections.reduce((n, s) => n + s.items.length, 0) + extras.length : 0;
  const done = checked ? data.sections.reduce((n, s) => n + s.items.filter((i) => checked.includes(i.id)).length, 0) + extras.filter((e) => e.checked).length : 0;

  const finish = async () => {
    setError("");
    const left = total - done;
    const ok = await Swal.fire({
      title: left ? `${left} item(s) are not confirmed` : "Complete Internal Inspection?",
      text: left ? "Complete the stage anyway?" : `${job.jobNo} moves to the next stage. The checklist can no longer be changed.`,
      icon: left ? "warning" : "question", showCancelButton: true, confirmButtonText: "Complete",
    });
    if (!ok.isConfirmed) return;
    try {
      await doSave();
      const r = await complete(jobId).unwrap();
      await Swal.fire({ title: "Done!", icon: "success", timer: 1200, showConfirmButton: false });
      onSaved?.({ jobId, stageCompleted: Boolean(r.stageCompleted) });
      onHide();
    } catch (ex) { setError(ex?.data?.message || "Could not complete the stage."); }
  };

  const tryClose = async () => {
    if (!dirty) return onHide();
    const r = await Swal.fire({ title: "Save your changes?", text: "You have changes that are not saved yet.", icon: "warning", showCancelButton: true, showDenyButton: true, confirmButtonText: "Save & close", denyButtonText: "Close without saving", cancelButtonText: "Stay" });
    if (r.isConfirmed) { try { await doSave(); onHide(); } catch (ex) { setError(ex?.data?.message || "Could not save."); } }
    else if (r.isDenied) onHide();
  };

  const logisticsReminder = async () => {
    setError("");
    try {
      await doSave();
      const r = await remind({ jobId, kind: "LOGISTICS" }).unwrap();
      Swal.fire({ title: "Reminder sent", text: r.sms?.sent ? "Sent to the Logistic & Spare parts division by SMS." : "Recorded for the Logistic & Spare parts division.", icon: "success", timer: 1800, showConfirmButton: false });
    } catch (ex) { setError(ex?.data?.message || "Could not send the reminder."); }
  };
  const customerReminder = async () => {
    setError("");
    try {
      await doSave();
      const phone = toWaNumber(job.contactNumber);
      const text = `Dear ${job.customerName}, please bring the spare parts for your vehicle ${job.regNo} (${job.jobNo}) so that we can continue the repair. Thank you.`;
      if (phone) window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
      await remind({ jobId, kind: "CUSTOMER" }).unwrap();
      if (!phone) Swal.fire({ title: "Recorded", text: "The customer has no mobile number, so WhatsApp was not opened. Remind the customer manually.", icon: "info" });
    } catch (ex) { setError(ex?.data?.message || "Could not send the reminder."); }
  };

  const body = () => {
    if (isLoading || (data && !checked)) return <div className="text-center py-5"><Spinner /></div>;
    if (isError) return <Alert variant="danger">{loadError?.data?.message || "Could not load the Internal Inspection."}</Alert>;
    if (!data) return null;
    const ap = data.approval;
    return (
      <>
        <div className="bg-white rounded-3 p-2 px-3 mb-2" style={{ border: "1px solid #e3e3e6", borderLeft: "5px solid #c8102e", boxShadow: "0 4px 14px -10px rgba(15,23,42,.45)" }}>
          <div className="d-flex flex-wrap gap-4 align-items-center">
            <div><div className="small text-muted">Job</div><span className="ii-jobno">{job.jobNo}</span></div>
            <div><div className="small text-muted">Vehicle</div><span className="ii-plate">{job.regNo}</span></div>
            <div><div className="small text-muted">Customer</div><div className="fw-bold">{job.customerName}</div></div>
            <div className="ms-auto text-end" style={{ minWidth: 160 }}>
              <div className="small text-muted">{done} / {total} confirmed</div>
              <ProgressBar now={total ? (done / total) * 100 : 0} className="ii-prog" style={{ height: 10 }} />
            </div>
          </div>
        </div>
        {readOnly && <Alert variant="info" className="py-2">{data.header.completedAt ? "This stage is completed. The checklist is read only." : "This job has not reached this stage yet."}</Alert>}

        <div className="row g-2 mb-2">
        {data.sections.map((s) => {
          const ui = SECTION_UI[s.key] || { icon: "mdi:clipboard-text-outline", color: "#2563eb" };
          const extra = extras.map((e, i) => ({ ...e, i })).filter((e) => e.section === s.key);
          const count = s.items.filter((i) => checked.includes(i.id)).length + extra.filter((e) => e.checked).length;
          const all = s.items.length + extra.length;
          return (
            <div key={s.key} className="col-12">
            <Card className="mb-0" defaultOpen={false} title={s.title} icon={ui.icon} color={ui.color} summary={`${count} / ${all} confirmed`} done={all > 0 && count === all}
              right={!readOnly && s.items.length > 0 && <Button size="sm" variant="outline-secondary" onClick={() => selectAll(s)}>{s.items.every((i) => checked.includes(i.id)) ? "Clear all" : "Confirm all"}</Button>}>
              {s.key === "PRE_REPAIR" && ap && (
                <div className="rounded-3 p-2 px-3 mb-3 small" style={{ background: "#fff1f2", border: "1px dashed #c8102e" }}>
                  <div className="fw-semibold mb-1">From Customer Approval</div>
                  <div>Estimated time: <b>{fmtTime(ap.estHours, ap.estDays) || "-"}</b></div>
                  <div>Confirmation: <b>{ap.decision === "TOTAL" ? "Total approved" : ap.decision === "PARTIAL" ? "Agreed scope only" : "-"}</b></div>
                  {ap.decision === "PARTIAL" && ap.agreedScope?.length > 0 && <ul className="mb-0 ps-3">{ap.agreedScope.map((x, n) => <li key={n}>{x}</li>)}</ul>}
                  {ap.extraNote && <div>Extra note: {ap.extraNote}</div>}
                </div>
              )}
              <div className="row g-1 mb-1 row-cols-1">
                {s.items.map((i, n) => {
                  const det = itemDetail(i.label, s.key, data);
                  return (
                    <div className="col" key={i.id}>
                      <div className="d-flex flex-column">
                      <Row n={n} label={i.label} checked={checked.includes(i.id)} disabled={readOnly} onChange={() => toggleItem(i.id)}
                        onView={det ? () => setViewIds((v) => (v.includes(i.id) ? v.filter((x) => x !== i.id) : [...v, i.id])) : null} viewing={viewIds.includes(i.id)} />
                      {det && viewIds.includes(i.id) && <div className="ii-det">{det}</div>}
                      </div>
                    </div>
                  );
                })}
                {extra.map((e, n) => (
                  <div className="col" key={`x${e.i}`}><Row n={s.items.length + n} label={<>{e.label} <span className="badge text-bg-light border ms-1">added</span></>} checked={e.checked} disabled={readOnly}
                    onChange={() => toggleExtra(e.i)} onRemove={() => setExtras((x) => x.filter((_, k) => k !== e.i))} /></div>
                ))}
              </div>
              {!readOnly && (
                <div className="d-flex gap-2 mt-1">
                  <FormControl size="sm" maxLength={200} placeholder="Add another option" value={drafts[s.key] || ""} onChange={(e) => setDrafts({ ...drafts, [s.key]: e.target.value })} onKeyDown={(e) => e.key === "Enter" && addExtra(s.key)} />
                  <Button size="sm" variant="outline-primary" onClick={() => addExtra(s.key)}><Icon icon="mdi:plus" width="16" height="16" /> Add</Button>
                </div>
              )}

              {s.key === "SPARE_PARTS" && (
                <div className="border rounded-3 p-3 mt-3" style={{ background: "#fafafa" }}>
                  <div className="small mb-2">
                    Spare parts provided by: <b>{ap?.partsBy === "CLIENT" ? "the customer" : ap?.partsBy === "COMPANY" ? "the company" : "-"}</b>
                    {data.parts.length > 0 && <> · {data.parts.length} part(s) in the list</>}
                  </div>
                  {!readOnly && (
                    <div className="d-flex flex-wrap gap-2 align-items-center">
                      <Button size="sm" variant="primary" disabled={reminding} onClick={logisticsReminder}><Icon icon="mdi:bell-ring-outline" width="16" height="16" /> Send reminder to Logistic and Spare parts division</Button>
                      {data.header.logisticsReminderAt && <span className="small text-success"><Icon icon="mdi:check-circle" width="16" height="16" /> Sent {when(data.header.logisticsReminderAt)}</span>}
                    </div>
                  )}
                  {ap?.partsBy === "CLIENT" && (
                    <div className="border-top mt-3 pt-3">
                      <div className="fw-semibold small mb-2">The customer brings the spare parts</div>
                      {!readOnly && (
                        <div className="d-flex flex-wrap gap-2 align-items-center">
                          <Button size="sm" variant="success" disabled={reminding} onClick={customerReminder}><Icon icon="mdi:whatsapp" width="16" height="16" /> Send customer reminder to bring spare parts</Button>
                          {data.header.customerReminderAt && <span className="small text-success"><Icon icon="mdi:check-circle" width="16" height="16" /> Sent {when(data.header.customerReminderAt)}</span>}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </Card>
            </div>
          );
        })}
        </div>

        <Card className="mb-2" defaultOpen={false} title="Notes" icon="mdi:note-text-outline" color="#64748b" summary="Optional">
          <FormControl as="textarea" rows={1} maxLength={1000} disabled={readOnly} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Card>
        {error && <Alert variant="danger" className="py-2 mb-0">{error}</Alert>}
      </>
    );
  };

  return (
    <Modal show onHide={tryClose} size="xl" centered scrollable fullscreen="lg-down" backdrop="static" enforceFocus={false} dialogClassName="ii-modal">
      <style>{`
        @media (min-width: 992px) { .modal-dialog.ii-modal { --bs-modal-width: 1060px; } }
        .ii-modal .modal-content { border: 0; border-radius: 18px; overflow: hidden; box-shadow: 0 24px 60px -18px rgba(0,0,0,.6); }
        .ii-modal .ii-head { background: linear-gradient(135deg,#0a0a0a 0%,#7a0a14 55%,#c8102e 100%); color: #fff; border: 0; padding: 12px 20px; }
        .ii-modal .modal-body { background: #f6f6f7 !important; padding: 14px 20px; }
        .ii-modal .form-control, .ii-modal .form-select { border-radius: 12px; border: 1.5px solid #c4c4ca; min-height: 44px; }
        .ii-modal textarea.form-control { min-height: 0; }
        .ii-modal .form-control:focus, .ii-modal .form-select:focus { border-color: #c8102e; box-shadow: 0 0 0 4px rgba(200,16,46,.15); }
        .ii-modal .form-check-input:checked { background-color: #16a34a; border-color: #16a34a; }
        .ii-modal .form-check-input:focus { border-color: #16a34a; box-shadow: 0 0 0 4px rgba(22,163,74,.18); }
        .ii-modal .ii-row { transition: background .15s, border-color .15s; }
        .ii-modal .ii-row:hover { border-color: #c8102e !important; }
        .ii-modal .ii-row.on { background: #e8f8ee; border-color: #16a34a !important; }
        .ii-modal .ii-row.on .flex-grow-1 { font-weight: 600; }
        .ii-modal .ii-det { margin: 2px 0 6px 34px; padding: 8px 12px; background: #fff; border: 1px solid #e3e3e6; border-left: 3px solid #94a3b8; border-radius: 8px; font-size: .85rem; display: grid; gap: 3px; }
        .ii-modal .ii-prog { background: #e3e3e6; border-radius: 999px; }
        .ii-modal .ii-prog .progress-bar { background: linear-gradient(135deg,#0a0a0a 0%,#7a0a14 55%,#c8102e 100%); }
        .ii-modal .btn-outline-primary, .ii-modal .btn-outline-secondary { color: #111; border: 1.5px solid #c4c4ca; border-radius: 10px; font-weight: 600; background: #fff; }
        .ii-modal .btn-outline-primary:hover, .ii-modal .btn-outline-secondary:hover { color: #fff; background: #111; border-color: #111; }
        .ii-modal .btn-outline-danger { border-radius: 10px; border-width: 1.5px; }
        .ii-modal .btn-success, .ii-modal .btn-primary { color: #fff !important; border: 0 !important; border-radius: 10px; font-weight: 700; background: linear-gradient(135deg,#000000 0%,#1c1c1c 50%,#3d3d3d 100%); box-shadow: inset 0 -3px 0 #c8102e; }
        .ii-modal .btn-success:hover, .ii-modal .btn-primary:hover { filter: brightness(1.25); }
        .ii-modal .modal-footer { background: #f6f6f7; border-top: 1px solid #e3e3e6; padding: 12px 22px; }
        .ii-modal .modal-footer .btn { min-height: 46px; padding: 0 22px; border-radius: 12px; }
        .ii-modal .ii-jobno { display: inline-block; background: #111; color: #fff; border-radius: 8px; padding: 3px 10px; font-weight: 700; font-size: .85rem; box-shadow: inset 3px 0 0 #c8102e; }
        .ii-modal .ii-plate { display: inline-flex; background: #facc15; color: #111; border: 1.5px solid #111; border-radius: 6px; padding: 1px 9px; font-weight: 800; font-size: .82rem; letter-spacing: .05em; }
      `}</style>
      <Modal.Header closeButton closeVariant="white" className="ii-head">
        <Modal.Title className="fs-5 d-flex align-items-center gap-3 text-white">
          <Icon icon="mdi:clipboard-list-outline" width="30" height="30" />
          <span>Internal Inspection - 1{job && <span className="fw-normal" style={{ color: "rgba(255,255,255,.75)" }}>{` / ${job.departmentName} Department`}</span>}</span>
        </Modal.Title>
      </Modal.Header>
      <Modal.Body style={{ backgroundColor: "#f6f6f7" }}>{body()}</Modal.Body>
      <Modal.Footer>
        <Button variant="outline-secondary" className="me-auto" disabled={isFetching} onClick={refetch}><Icon icon="mdi:refresh" width="16" height="16" /> Refresh</Button>
        <Button variant="light" onClick={tryClose} style={{ border: "1.5px solid #c4c4ca", color: "#111", fontWeight: 600 }}>Close</Button>
        {data && !readOnly && checked && (
          <>
            <Button variant="outline-primary" disabled={saving || !dirty} onClick={saveClick}>{saving ? <Spinner size="sm" /> : <Icon icon="mdi:content-save-outline" width="18" height="18" />} Save</Button>
            <Button variant="success" disabled={completing || saving} onClick={finish}>{completing ? <Spinner size="sm" /> : <Icon icon="mdi:check-circle-outline" width="18" height="18" />} Complete stage</Button>
          </>
        )}
      </Modal.Footer>
    </Modal>
  );
}