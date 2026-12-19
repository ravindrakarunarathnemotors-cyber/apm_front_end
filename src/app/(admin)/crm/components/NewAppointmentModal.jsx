"use client";

// "New appointment" window of the Appointments dashboard   ->   src\app\(admin)\crm\components\NewAppointmentModal.jsx
// Search a registered customer, pick (or type) the vehicle, choose the date / time / department / consultant and book it.
// A new customer is still registered in the CRM (Customer Registration).
import { useEffect, useState } from "react";
import { Alert, Button, Col, Form, FormControl, InputGroup, Modal, Row, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import { useBookAppointmentMutation, useGetAppointmentCapacityQuery, useGetAppointmentCustomersQuery } from "./appointmentApi";
import { todayIso } from "./appointmentUtils";

const blank = (initial) => ({ date: initial?.date || todayIso(), time: initial?.time || "", departmentId: initial?.departmentId ?? "", consultantId: initial?.consultantId ?? "", salesOfficer: "", matter: "", notes: "" });

export default function NewAppointmentModal({ show, meta, initial, onHide, onCreated }) {
  const [q, setQ] = useState(""), [qd, setQd] = useState("");
  const [customer, setCustomer] = useState(null);
  const [vehicle, setVehicle] = useState("");      // vehicle id, or "new"
  const [reg, setReg] = useState("");
  const [f, setF] = useState(blank(initial));
  const [notify, setNotify] = useState(true);
  const [error, setError] = useState("");
  const [book, { isLoading: saving }] = useBookAppointmentMutation();

  useEffect(() => { if (show) { setQ(""); setQd(""); setCustomer(null); setVehicle(""); setReg(""); setF(blank(initial)); setNotify(true); setError(""); } }, [show]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setTimeout(() => setQd(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  const { data: found, isFetching } = useGetAppointmentCustomersQuery({ q: qd }, { skip: !show || qd.length < 2 || !!customer });
  const { data: slot } = useGetAppointmentCapacityQuery({ date: f.date, time: f.time, department: f.departmentId === "" ? "" : f.departmentId }, { skip: !show || !f.date || !/^\d{2}:\d{2}$/.test(f.time || "") });
  const set = (k) => (e) => { setError(""); setF((p) => ({ ...p, [k]: e.target.value })); };
  const scopeAll = meta?.scope === "all";

  const pick = (c) => { setCustomer(c); setVehicle(c.vehicles.length === 1 ? String(c.vehicles[0].id) : c.vehicles.length ? "" : "new"); setReg(""); setError(""); };

  const submit = async (e) => {
    e.preventDefault();
    if (!customer) return setError("Select the customer");
    if (!vehicle) return setError("Select the vehicle");
    if (vehicle === "new" && !reg.trim()) return setError("Type the vehicle registration number");
    if (scopeAll && !f.consultantId) return setError("Select the consultant");
    if (!f.date) return setError("Select the date");
    if (!f.time) return setError("Select the time");
    const body = { customerId: customer.id, consultantId: f.consultantId ? Number(f.consultantId) : undefined, date: f.date, time: f.time, departmentId: f.departmentId === "" ? null : Number(f.departmentId), salesOfficer: f.salesOfficer, matter: f.matter, notes: f.notes, notify };
    if (vehicle === "new") body.regNo = reg.trim(); else body.vehicleId = Number(vehicle);
    const send = (force) => book({ ...body, force }).unwrap();
    try {
      let r;
      try { r = await send(false); }
      catch (ex) {
        if (ex?.data?.code !== "CAPACITY") throw ex;
        const ok = await Swal.fire({ title: "This hour is full", text: `${ex.data.message}. Book it anyway?`, icon: "warning", showCancelButton: true, confirmButtonText: "Book anyway", confirmButtonColor: "#111" });
        if (!ok.isConfirmed) return;
        r = await send(true);
      }
      Swal.fire({ toast: true, position: "top-end", icon: r.sms && !r.sms.sent ? "warning" : "success", title: r.sms && !r.sms.sent ? `${r.appointment.appointmentNo} booked. SMS not sent: ${r.sms.error || ""}` : `${r.appointment.appointmentNo} booked`, showConfirmButton: false, timer: 3000 });
      onHide(); onCreated?.(r.appointment.appointmentNo);
    } catch (ex) { setError(ex?.data?.message || "Could not book the appointment."); }
  };

  return (
    <Modal show={show} onHide={onHide} size="lg" centered backdrop="static">
      <style>{`
        .nap .form-label { font-size: .72rem; font-weight: 600; color: #6b7280; text-transform: uppercase; letter-spacing: .04em; margin-bottom: 3px; }
        .nap .form-control, .nap .form-select, .nap .input-group-text { border-color: #d1d5db; border-radius: 9px; font-size: .9rem; }
        .nap-res { border: 1px solid #e5e7eb; border-radius: 10px; max-height: 230px; overflow-y: auto; margin-top: 6px; }
        .nap-res button { display: block; width: 100%; text-align: left; background: #fff; border: 0; border-bottom: 1px solid #f0f1f3; padding: 8px 12px; } .nap-res button:last-child { border-bottom: 0; } .nap-res button:hover { background: #f1f5f9; }
        .nap-plate { display: inline-flex; background: #fde047; border: 1px solid #a16207; border-radius: 5px; padding: 0 6px; font-weight: 800; font-size: .72rem; letter-spacing: .04em; }
        .nap-veh { display: flex; align-items: center; gap: 8px; border: 1px solid #e5e7eb; border-radius: 10px; padding: 7px 10px; cursor: pointer; background: #fff; } .nap-veh.on { border-color: #111827; background: #f8fafc; box-shadow: 0 0 0 2px rgba(17,24,39,.08); }
      `}</style>
      <Form onSubmit={submit} className="nap">
        <Modal.Header closeButton><Modal.Title style={{ fontSize: "1.1rem" }}><Icon icon="mdi:calendar-plus" width="22" height="22" className="me-2" />New appointment</Modal.Title></Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger" className="py-2">{error}</Alert>}

          <Form.Label>Customer</Form.Label>
          {customer ? (
            <div className="d-flex align-items-center gap-2 rounded-3 px-3 py-2" style={{ background: "#f8fafc", border: "1px solid #e5e7eb" }}>
              <div className="flex-grow-1"><b>{customer.name}</b> <span className="text-muted small">· {customer.phone} · {customer.customerId}</span></div>
              <Button variant="outline-secondary" size="sm" onClick={() => { setCustomer(null); setVehicle(""); }}>Change</Button>
            </div>
          ) : (
            <>
              <InputGroup>
                <InputGroup.Text className="bg-white"><Icon icon="mdi:magnify" width="18" height="18" /></InputGroup.Text>
                <FormControl autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Customer name, phone, NIC or vehicle number" />
                {isFetching && <InputGroup.Text className="bg-white"><Spinner size="sm" /></InputGroup.Text>}
              </InputGroup>
              {qd.length >= 2 && !isFetching && (found?.rows || []).length === 0 && <div className="small text-muted mt-2">No customer found. Register the customer in the CRM first (Customer Registration), then book here.</div>}
              {(found?.rows || []).length > 0 && (
                <div className="nap-res">
                  {found.rows.map((c) => (
                    <button key={c.id} type="button" onClick={() => pick(c)}>
                      <b>{c.name}</b> <span className="text-muted small">· {c.phone}</span>
                      <div className="mt-1 d-flex flex-wrap gap-1">{c.vehicles.map((v) => <span key={v.id} className="nap-plate">{v.regNo}</span>)}{c.vehicles.length === 0 && <span className="small text-muted">no vehicle yet</span>}</div>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          {customer && (
            <div className="mt-3">
              <Form.Label>Vehicle</Form.Label>
              <div className="d-flex flex-wrap gap-2">
                {customer.vehicles.map((v) => (
                  <label key={v.id} className={`nap-veh ${vehicle === String(v.id) ? "on" : ""}`}>
                    <Form.Check type="radio" name="nap-v" checked={vehicle === String(v.id)} onChange={() => { setVehicle(String(v.id)); setError(""); }} className="mb-0" />
                    <span className="nap-plate">{v.regNo}</span>{v.vehicleType && <span className="small text-muted">{v.vehicleType}</span>}
                  </label>
                ))}
                <label className={`nap-veh ${vehicle === "new" ? "on" : ""}`}>
                  <Form.Check type="radio" name="nap-v" checked={vehicle === "new"} onChange={() => { setVehicle("new"); setError(""); }} className="mb-0" />
                  <span className="small fw-semibold">Another vehicle</span>
                </label>
              </div>
              {vehicle === "new" && <FormControl className="mt-2" style={{ maxWidth: 240 }} value={reg} maxLength={20} onChange={(e) => { setReg(e.target.value.toUpperCase()); setError(""); }} placeholder="Registration number" />}
            </div>
          )}

          <Row className="g-2 mt-2">
            <Col xs={6} md={3}><Form.Label>Date</Form.Label><Form.Control type="date" min={todayIso()} value={f.date} onChange={set("date")} required /></Col>
            <Col xs={6} md={3}><Form.Label>Time</Form.Label><Form.Control type="time" min={meta?.openTime} max={meta?.closeTime} value={f.time} onChange={set("time")} required /></Col>
            <Col xs={12} md={3}><Form.Label>Department</Form.Label>
              <Form.Select value={f.departmentId} onChange={set("departmentId")}><option value="">No department</option>{(meta?.departments || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Form.Select></Col>
            {scopeAll && <Col xs={12} md={3}><Form.Label>Consultant</Form.Label>
              <Form.Select value={f.consultantId} onChange={set("consultantId")}><option value="">Select…</option>{(meta?.consultants || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Form.Select></Col>}
            {slot && (
              <Col xs={12}>
                <div className="small rounded-3 px-2 py-1" style={slot.full ? { background: "#fef3c7", color: "#92400e" } : { background: "#f1f5f9", color: "#475569" }}>
                  <Icon icon={slot.full ? "mdi:alert-outline" : "mdi:account-group-outline"} width="14" height="14" /> This hour: {slot.count} of {slot.capacity} booked{slot.full ? " · full (you can still book it)" : ""}
                </div>
              </Col>
            )}
            <Col xs={12} md={4}><Form.Label>Sales officer</Form.Label><Form.Control value={f.salesOfficer} maxLength={100} onChange={set("salesOfficer")} /></Col>
            <Col xs={12} md={8}><Form.Label>Customer matter</Form.Label><Form.Control value={f.matter} maxLength={1000} onChange={set("matter")} placeholder="What the customer wants done" /></Col>
            <Col xs={12}><Form.Label>Internal notes</Form.Label><Form.Control value={f.notes} maxLength={1000} onChange={set("notes")} placeholder="Only staff see this" /></Col>
          </Row>
          <Form.Check className="mt-3" id="nap-sms" type="checkbox" label="Send a confirmation SMS to the customer" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={onHide} disabled={saving}>Close</Button>
          <Button variant="dark" type="submit" disabled={saving}>{saving ? <Spinner size="sm" /> : <Icon icon="mdi:check" width="18" height="18" />} Book appointment</Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}