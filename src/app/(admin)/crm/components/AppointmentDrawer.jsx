"use client";

// Appointment details window (opens from the right)   ->   src\app\(admin)\crm\components\AppointmentDrawer.jsx
// Flow, actions, edit / reschedule (with the slot load), customer contact and the history of one appointment.
import { useEffect, useState } from "react";
import { Alert, Button, Col, Form, Offcanvas, Row, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import { useGetAppointmentCapacityQuery, useGetAppointmentHistoryQuery, useGetAppointmentsQuery } from "./appointmentApi";
import { FLOW, dateText, flowOf, stamp, telOf, waOf, whenChip } from "./appointmentUtils";

const STEPS = [["BOOKED", "Booked", "mdi:calendar-plus"], ["CONFIRMED", "Confirmed", "mdi:phone-check-outline"], ["ARRIVED", "Arrived", "mdi:car-clock"], ["CONVERTED", "Job created", "mdi:wrench-check-outline"]];
const ACTION_ICON = { BOOKED: "mdi:calendar-plus", CONFIRMED: "mdi:phone-check-outline", UNCONFIRMED: "mdi:phone-remove-outline", ARRIVED: "mdi:car-clock", ARRIVED_UNDONE: "mdi:undo", NO_SHOW: "mdi:account-off-outline", REOPENED: "mdi:restore", CANCELLED: "mdi:close-circle-outline", JOB_CREATED: "mdi:wrench-check-outline", RESCHEDULED: "mdi:calendar-edit", EDITED: "mdi:pencil-outline", REASSIGNED: "mdi:account-switch-outline", REMINDER_SENT: "mdi:message-text-outline", AUTO_REMINDER: "mdi:message-text-clock-outline", SMS_SENT: "mdi:message-text-outline" };
const ACTION_TEXT = { BOOKED: "Booked", CONFIRMED: "Confirmed", UNCONFIRMED: "Confirmation removed", ARRIVED: "Arrived", ARRIVED_UNDONE: "Arrival removed", NO_SHOW: "No-show", REOPENED: "Reopened", CANCELLED: "Cancelled", JOB_CREATED: "Job created", RESCHEDULED: "Rescheduled", EDITED: "Edited", REASSIGNED: "Consultant changed", REMINDER_SENT: "SMS reminder", AUTO_REMINDER: "Automatic reminder", SMS_SENT: "Customer informed" };

function Field({ label, children }) {
  return <div className="apd-f"><div className="apd-fl">{label}</div><div className="apd-fv">{children || <span className="text-muted">-</span>}</div></div>;
}

export default function AppointmentDrawer({ apptNo, startEdit = false, meta, actions, onClose }) {
  // the row is read again by its number, so the window stays up to date after every action (whatever filter the list has)
  const { data, isFetching } = useGetAppointmentsQuery({ status: "ALL", search: apptNo || "" }, { skip: !apptNo });
  const a = (data?.rows || []).find((r) => r.appointmentNo === apptNo) || null;
  const { data: hist, isFetching: histBusy } = useGetAppointmentHistoryQuery(a?.id, { skip: !a?.id });

  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({});
  const [notify, setNotify] = useState(false);
  useEffect(() => { setEdit(!!startEdit); }, [apptNo, startEdit]);
  useEffect(() => {
    if (a) setF({ date: a.appointmentDate || "", time: a.appointmentTime || "", departmentId: a.departmentId ?? "", consultantId: a.consultantId ?? "", salesOfficer: a.salesOfficer || "", matter: a.matter || "", notes: a.notes || "" });
    setNotify(false);
  }, [a?.id, a?.appointmentDate, a?.appointmentTime, a?.departmentId, a?.consultantId, a?.salesOfficer, a?.matter, a?.notes, edit]); // eslint-disable-line react-hooks/exhaustive-deps

  const waiting = a?.status === "PENDING";
  const moved = a && (f.date !== a.appointmentDate || f.time !== (a.appointmentTime || ""));
  const { data: slot } = useGetAppointmentCapacityQuery(
    { date: f.date, time: f.time, department: f.departmentId === "" ? "" : f.departmentId, exclude: a?.id },
    { skip: !edit || !f.date || !/^\d{2}:\d{2}$/.test(f.time || "") });
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const busy = actions.busyId === a?.id;

  const save = async () => {
    const ok = await actions.reschedule(a, {
      date: f.date, time: f.time, departmentId: f.departmentId === "" ? null : Number(f.departmentId), consultantId: Number(f.consultantId),
      salesOfficer: f.salesOfficer, matter: f.matter, notes: f.notes,
    }, { notify: moved && notify });
    if (ok) setEdit(false);
  };

  const flow = a ? flowOf(a) : "BOOKED";
  const stepIdx = a ? (a.status === "CONVERTED" ? 3 : flow === "ARRIVED" ? 2 : flow === "CONFIRMED" ? 1 : 0) : 0;
  const chip = a ? whenChip(a) : null;

  return (
    <Offcanvas show={!!apptNo} onHide={onClose} placement="end" style={{ width: 480, maxWidth: "100vw" }}>
      <style>{`
        .apd .apd-sec { border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px 14px; margin-bottom: 12px; background: #fff; }
        .apd .apd-h { font-size: .7rem; letter-spacing: .06em; text-transform: uppercase; font-weight: 700; color: #6b7280; margin-bottom: 8px; display: flex; align-items: center; gap: 6px; }
        .apd-f { margin-bottom: 8px; } .apd-fl { font-size: .68rem; text-transform: uppercase; letter-spacing: .05em; color: #9ca3af; font-weight: 600; } .apd-fv { font-size: .9rem; color: #111827; overflow-wrap: anywhere; }
        .apd-steps { display: flex; align-items: center; gap: 0; }
        .apd-step { display: flex; flex-direction: column; align-items: center; gap: 4px; flex: 1; position: relative; font-size: .68rem; color: #9ca3af; font-weight: 600; text-align: center; }
        .apd-dot { width: 30px; height: 30px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; background: #f3f4f6; color: #9ca3af; border: 2px solid #e5e7eb; z-index: 1; }
        .apd-step.done .apd-dot { background: #111827; color: #fff; border-color: #111827; } .apd-step.done { color: #111827; }
        .apd-step:not(:last-child)::after { content: ""; position: absolute; top: 14px; left: 55%; width: 90%; height: 2px; background: #e5e7eb; }
        .apd-step.done:not(:last-child)::after { background: #111827; }
        .apd-btn { border-radius: 9px; font-weight: 600; font-size: .84rem; display: inline-flex; align-items: center; gap: 5px; min-height: 38px; }
        .apd-tl { position: relative; padding-left: 26px; } .apd-tl::before { content: ""; position: absolute; left: 10px; top: 4px; bottom: 4px; width: 2px; background: #e5e7eb; }
        .apd-ev { position: relative; margin-bottom: 12px; } .apd-ev .ic { position: absolute; left: -26px; top: 0; width: 22px; height: 22px; border-radius: 50%; background: #fff; border: 2px solid #e5e7eb; display: inline-flex; align-items: center; justify-content: center; color: #475569; }
        .apd-contact { display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px; border-radius: 50%; color: #fff !important; text-decoration: none; } .apd-call { background: #374151; } .apd-wa { background: #16a34a; }
        .apd .form-control, .apd .form-select { border-radius: 9px; border-color: #d1d5db; font-size: .9rem; } .apd .form-label { font-size: .72rem; font-weight: 600; color: #6b7280; text-transform: uppercase; letter-spacing: .04em; margin-bottom: 3px; }
      `}</style>
      <Offcanvas.Header closeButton className="border-bottom">
        <Offcanvas.Title className="d-flex align-items-center gap-2 flex-wrap" style={{ fontSize: "1.05rem" }}>
          <span className="fw-bold">{apptNo}</span>
          {a && <span className="rounded-pill px-2 fw-semibold" style={{ fontSize: ".74rem", background: FLOW[flow].bg, color: FLOW[flow].fg }}>{FLOW[flow].label}</span>}
          {chip && <span className="rounded-pill px-2 fw-semibold" style={{ fontSize: ".74rem", background: chip.bg, color: chip.fg }}>{chip.text}</span>}
          {isFetching && <Spinner size="sm" />}
        </Offcanvas.Title>
      </Offcanvas.Header>
      <Offcanvas.Body className="apd" style={{ background: "#f8fafc" }}>
        {!a ? (isFetching ? <div className="text-center py-5"><Spinner /></div> : <Alert variant="secondary">This appointment could not be found.</Alert>) : (
          <>
            <div className="apd-sec">
              <div className="apd-steps">
                {STEPS.map(([k, l, ic], i) => (
                  <div key={k} className={`apd-step ${i <= stepIdx && !["CANCELLED", "NO_SHOW"].includes(a.status) ? "done" : ""}`}>
                    <span className="apd-dot"><Icon icon={ic} width="16" height="16" /></span>{l}
                  </div>
                ))}
              </div>
              {(a.status === "CANCELLED" || a.status === "NO_SHOW") && (
                <div className="mt-3 small rounded-3 px-2 py-1" style={{ background: FLOW[a.status].bg, color: FLOW[a.status].fg }}>
                  <b>{FLOW[a.status].label}</b>{a.cancelReason ? ` · ${a.cancelReason}` : ""}{a.noShowAt ? ` · ${stamp(a.noShowAt)}` : ""}
                </div>
              )}
              {a.status === "CONVERTED" && <div className="mt-3 small rounded-3 px-2 py-1" style={{ background: "#dcfce7", color: "#15803d" }}>Job <b>{a.jobNo}</b> was created from this appointment.</div>}
            </div>

            <div className="apd-sec d-flex flex-wrap gap-2">
              {waiting && <Button variant="dark" className="apd-btn" disabled={busy} onClick={() => actions.createJob(a)}>{busy ? <Spinner size="sm" /> : <Icon icon="mdi:play-circle-outline" width="18" height="18" />} Create job</Button>}
              {waiting && !a.confirmedAt && <Button variant="outline-dark" className="apd-btn" disabled={busy} onClick={() => actions.run(a, "confirm")}><Icon icon="mdi:phone-check-outline" width="18" height="18" /> Confirm</Button>}
              {waiting && !a.arrivedAt && <Button variant="outline-dark" className="apd-btn" disabled={busy} onClick={() => actions.run(a, "arrived")}><Icon icon="mdi:car-clock" width="18" height="18" /> Arrived</Button>}
              {waiting && a.arrivedAt && <Button variant="outline-secondary" className="apd-btn" disabled={busy} onClick={() => actions.run(a, "unarrived")}><Icon icon="mdi:undo" width="18" height="18" /> Undo arrived</Button>}
              {waiting && <Button variant="outline-secondary" className="apd-btn" disabled={busy} onClick={() => actions.run(a, "remind")}><Icon icon="mdi:message-text-outline" width="18" height="18" /> SMS reminder</Button>}
              {waiting && !edit && <Button variant="outline-secondary" className="apd-btn" disabled={busy} onClick={() => setEdit(true)}><Icon icon="mdi:calendar-edit" width="18" height="18" /> Reschedule / edit</Button>}
              {waiting && meta?.scope === "all" && <Button variant="outline-secondary" className="apd-btn" disabled={busy} onClick={() => actions.reassign(a)}><Icon icon="mdi:account-switch-outline" width="18" height="18" /> Change consultant</Button>}
              {waiting && <Button variant="outline-secondary" className="apd-btn" disabled={busy} onClick={() => actions.run(a, "no_show")}><Icon icon="mdi:account-off-outline" width="18" height="18" /> No-show</Button>}
              {waiting && <Button variant="outline-secondary" className="apd-btn" disabled={busy} onClick={() => actions.cancel(a)}><Icon icon="mdi:close" width="18" height="18" /> Cancel</Button>}
              {(a.status === "NO_SHOW" || a.status === "CANCELLED") && <Button variant="outline-dark" className="apd-btn" disabled={busy} onClick={() => actions.run(a, "reopen")}><Icon icon="mdi:restore" width="18" height="18" /> Reopen</Button>}
            </div>

            <div className="apd-sec">
              <div className="apd-h"><Icon icon="mdi:account-outline" width="15" height="15" /> Customer &amp; vehicle</div>
              <div className="d-flex align-items-center gap-2 mb-2">
                <div className="flex-grow-1" style={{ minWidth: 0 }}>
                  <div className="fw-bold">{a.customerName}</div>
                  <div className="small text-muted">{a.phone}</div>
                </div>
                {telOf(a.phone) && <><a className="apd-contact apd-call" href={`tel:${telOf(a.phone)}`} title="Call" aria-label="Call"><Icon icon="mdi:phone" width="18" height="18" /></a>
                  <a className="apd-contact apd-wa" href={`https://wa.me/${waOf(a.phone)}`} target="_blank" rel="noopener noreferrer" title="WhatsApp" aria-label="WhatsApp"><Icon icon="mdi:whatsapp" width="18" height="18" /></a></>}
              </div>
              <span className="d-inline-flex rounded-1 px-2 fw-bold" style={{ background: "#fde047", border: "1px solid #a16207", fontSize: ".8rem", letterSpacing: ".05em" }}>{a.regNo}</span>
              {a.vehicleType && <span className="ms-2 small text-muted">{a.vehicleType}</span>}
            </div>

            <div className="apd-sec">
              <div className="apd-h"><Icon icon="mdi:calendar-clock" width="15" height="15" /> Appointment {waiting && edit && <span className="ms-auto text-capitalize" style={{ letterSpacing: 0 }}>editing</span>}</div>
              {!edit ? (
                <Row>
                  <Col xs={6}><Field label="Date">{dateText(a.appointmentDate)}</Field></Col>
                  <Col xs={6}><Field label="Time">{a.appointmentTime}</Field></Col>
                  <Col xs={6}><Field label="Department">{a.departmentName}</Field></Col>
                  <Col xs={6}><Field label="Consultant">{a.consultantName}</Field></Col>
                  <Col xs={6}><Field label="Sales officer">{a.salesOfficer}</Field></Col>
                  <Col xs={6}><Field label="Booked by">{a.createdByName ? `${a.createdByName} · ${stamp(a.createdAt)}` : stamp(a.createdAt)}</Field></Col>
                  <Col xs={12}><Field label="Customer matter">{a.matter}</Field></Col>
                  <Col xs={12}><Field label="Notes">{a.notes}</Field></Col>
                  {(a.rescheduleCount > 0 || a.reminderAt) && <Col xs={12} className="small text-muted">{a.rescheduleCount > 0 && `Rescheduled ${a.rescheduleCount} time${a.rescheduleCount === 1 ? "" : "s"}`}{a.rescheduleCount > 0 && a.reminderAt ? " · " : ""}{a.reminderAt && `Last SMS reminder ${stamp(a.reminderAt)}`}</Col>}
                </Row>
              ) : (
                <>
                  <Row className="g-2">
                    <Col xs={6}><Form.Label>Date</Form.Label><Form.Control type="date" value={f.date || ""} min={undefined} onChange={set("date")} /></Col>
                    <Col xs={6}><Form.Label>Time</Form.Label><Form.Control type="time" value={f.time || ""} min={meta?.openTime} max={meta?.closeTime} onChange={set("time")} /></Col>
                    <Col xs={12}>
                      {slot && (
                        <div className="small rounded-3 px-2 py-1" style={slot.full ? { background: "#fef3c7", color: "#92400e" } : { background: "#f1f5f9", color: "#475569" }}>
                          <Icon icon={slot.full ? "mdi:alert-outline" : "mdi:account-group-outline"} width="14" height="14" /> This hour: {slot.count} of {slot.capacity} booked{slot.full ? " · full (you can still book it)" : ""}
                        </div>
                      )}
                    </Col>
                    <Col xs={6}><Form.Label>Department</Form.Label>
                      <Form.Select value={f.departmentId} onChange={set("departmentId")}><option value="">No department</option>{(meta?.departments || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Form.Select></Col>
                    <Col xs={6}><Form.Label>Consultant</Form.Label>
                      <Form.Select value={f.consultantId} onChange={set("consultantId")} disabled={meta?.scope !== "all"}>{(meta?.consultants || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Form.Select></Col>
                    <Col xs={12}><Form.Label>Sales officer</Form.Label><Form.Control value={f.salesOfficer} maxLength={100} onChange={set("salesOfficer")} /></Col>
                    <Col xs={12}><Form.Label>Customer matter</Form.Label><Form.Control as="textarea" rows={2} maxLength={1000} value={f.matter} onChange={set("matter")} /></Col>
                    <Col xs={12}><Form.Label>Internal notes</Form.Label><Form.Control as="textarea" rows={2} maxLength={1000} value={f.notes} onChange={set("notes")} placeholder="Only staff see this" /></Col>
                  </Row>
                  {moved && <Form.Check className="mt-2" id="apd-notify" type="checkbox" label="Send an SMS to the customer about the new time" checked={notify} onChange={(e) => setNotify(e.target.checked)} />}
                  <div className="d-flex gap-2 mt-3">
                    <Button variant="dark" className="apd-btn" disabled={busy || !f.date || !f.time} onClick={save}>{busy ? <Spinner size="sm" /> : <Icon icon="mdi:check" width="18" height="18" />} Save</Button>
                    <Button variant="outline-secondary" className="apd-btn" disabled={busy} onClick={() => setEdit(false)}>Cancel</Button>
                  </div>
                </>
              )}
            </div>

            <div className="apd-sec">
              <div className="apd-h"><Icon icon="mdi:history" width="15" height="15" /> History {histBusy && <Spinner size="sm" />}</div>
              {(hist?.rows || []).length === 0 ? <div className="small text-muted">No history yet.</div> : (
                <div className="apd-tl">
                  {hist.rows.map((h) => (
                    <div key={h.id} className="apd-ev">
                      <span className="ic"><Icon icon={ACTION_ICON[h.action] || "mdi:circle-small"} width="13" height="13" /></span>
                      <div className="fw-semibold" style={{ fontSize: ".86rem" }}>{ACTION_TEXT[h.action] || h.action}</div>
                      {h.detail && <div className="small" style={{ color: "#374151", overflowWrap: "anywhere" }}>{h.detail}</div>}
                      <div className="small text-muted">{stamp(h.createdAt)}{h.userName ? ` · ${h.userName}` : ""}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </Offcanvas.Body>
    </Offcanvas>
  );
}