"use client";

import { useEffect, useState } from "react";
import { Button, FormControl, FormSelect, Modal, Row, Spinner } from "react-bootstrap";
import Swal from "sweetalert2";
import { Icon } from "@iconify/react";
import Field from "./Field";
import { useGetCustomerForEditQuery, useUpdateCustomerDetailsMutation, useUpdateCustomerVehicleMutation } from "./customersPageApi";

// CRM: edit a registered customer's details and his vehicles.
// Props: customerId (db id, null = closed), tab ("customer" | "vehicles"), groups [{ id, name }], onHide
const PHONE_RE = /^\d{10,11}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const thisYear = new Date().getFullYear();

const customerErrors = (f) => {
  const e = {};
  if (!f.customerName.trim()) e.customerName = "Customer name is required";
  if (!PHONE_RE.test(f.contactNumber.trim())) e.contactNumber = "Phone number must be between 10 and 11 digits";
  if (f.altContactNumber.trim() && !PHONE_RE.test(f.altContactNumber.trim())) e.altContactNumber = "Phone number must be between 10 and 11 digits";
  if (f.email.trim() && !EMAIL_RE.test(f.email.trim())) e.email = "Invalid email";
  if (f.birthDate && (f.birthDate > new Date().toISOString().slice(0, 10) || f.birthDate < "1900-01-01")) e.birthDate = "Invalid birthday";
  return e;
};
const vehicleErrors = (v) => {
  const e = {};
  if (!v.regNo.trim()) e.regNo = "Registration number is required";
  if (v.year !== "" && (!/^\d{4}$/.test(String(v.year)) || v.year < 1950 || v.year > thisYear + 1)) e.year = "Year is invalid";
  if (v.mileage !== "" && (!/^\d+$/.test(String(v.mileage)))) e.mileage = "Enter a valid mileage";
  return e;
};

export default function EditCustomerModal({ customerId, tab = "customer", groups = [], onHide }) {
  const show = customerId != null;
  const { data, isLoading, isError, refetch } = useGetCustomerForEditQuery(customerId, { skip: !show, refetchOnMountOrArgChange: true });
  const [saveCustomer, { isLoading: savingC }] = useUpdateCustomerDetailsMutation();
  const [saveVehicle] = useUpdateCustomerVehicleMutation();

  const [active, setActive] = useState("customer");
  const [form, setForm] = useState(null);
  const [errs, setErrs] = useState({});
  const [vehicles, setVehicles] = useState([]);
  const [vErrs, setVErrs] = useState({});
  const [busyV, setBusyV] = useState(null);
  const lookups = data?.lookups || { sources: [], categories: [], departments: [] };
  const needsReferral = Boolean(lookups.sources.find((x) => String(x.id) === String(form?.sourceId))?.requiresReferral);

  useEffect(() => { if (show) setActive(tab); }, [show, tab]);
  useEffect(() => {
    if (data) { setForm(data.customer); setVehicles(data.vehicles); setErrs({}); setVErrs({}); }
  }, [data]);
  useEffect(() => { if (!show) { setForm(null); setVehicles([]); } }, [show]);

  const fail = (ex, fb) => Swal.fire({ title: "Error", text: ex?.data?.message || fb, icon: "error", confirmButtonColor: "#111" });
  const ok = (text) => Swal.fire({ title: "Saved", text, icon: "success", timer: 1400, showConfirmButton: false });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setV = (id, k) => (e) => setVehicles((vs) => vs.map((v) => (v.id === id ? { ...v, [k]: e.target.value } : v)));

  const submitCustomer = async () => {
    const e = customerErrors(form);
    setErrs(e);
    if (Object.keys(e).length) return;
    try { await saveCustomer({ id: customerId, ...form }).unwrap(); ok("Customer details updated."); } catch (ex) { fail(ex, "Could not save the customer."); }
  };
  const submitVehicle = async (v) => {
    const e = vehicleErrors(v);
    setVErrs((x) => ({ ...x, [v.id]: e }));
    if (Object.keys(e).length) return;
    setBusyV(v.id);
    try { await saveVehicle({ customerId, vehicleId: v.id, ...v }).unwrap(); ok(`${v.regNo.toUpperCase()} updated.`); } catch (ex) { fail(ex, "Could not save the vehicle."); } finally { setBusyV(null); }
  };

  return (
    <Modal show={show} onHide={onHide} size="xl" scrollable centered dialogClassName="ec-modal" contentClassName="border-0" enforceFocus={false}>
      <style>{`
        .ec-modal .modal-content { border-radius: 12px; overflow: hidden; }
        .ec-head { padding: 14px 18px; border-bottom: 1px solid #e5e7eb; display: flex; align-items: center; gap: 12px; }
        .ec-ic { width: 36px; height: 36px; border-radius: 10px; background: #111827; color: #fff; display: inline-flex; align-items: center; justify-content: center; flex: none; }
        .ec-title { font-weight: 700; color: #111827; font-size: 1.02rem; line-height: 1.2; } .ec-sub { color: #6b7280; font-size: .78rem; }
        .ec-x { margin-left: auto; width: 32px; height: 32px; border: 0; border-radius: 50%; background: #f3f4f6; color: #4b5563; display: inline-flex; align-items: center; justify-content: center; }
        .ec-x:hover { background: #e5e7eb; color: #111827; }
        .ec-tabs { display: flex; gap: 6px; padding: 10px 18px 0; border-bottom: 1px solid #e5e7eb; }
        .ec-tab { border: 0; background: none; padding: 8px 14px; font-weight: 600; font-size: .88rem; color: #6b7280; border-bottom: 2px solid transparent; margin-bottom: -1px; display: inline-flex; align-items: center; gap: 6px; }
        .ec-tab:hover { color: #111827; } .ec-tab.on { color: #111827; border-bottom-color: #111827; }
        .ec-n { background: #f3f4f6; border: 1px solid #e5e7eb; border-radius: 999px; padding: 0 7px; font-size: .72rem; line-height: 18px; color: #374151; }
        .ec-body { padding: 14px 18px; background: #f9fafb; }
        .ec-card { background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px 14px 4px; margin-bottom: 12px; }
        .ec-card-h { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
        .ec-strip { display: flex; flex-wrap: wrap; gap: 8px 18px; background: #fff; border: 1px solid #e5e7eb; border-radius: 10px; padding: 8px 14px; margin-bottom: 12px; font-size: .82rem; color: #374151; }
        .ec-strip b { color: #6b7280; font-weight: 600; margin-right: 4px; }
        .ec-sec { font-size: .74rem; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #6b7280; margin-bottom: 8px; }
        .ec-note { background: #f3f4f6; border: 1px solid #e5e7eb; border-radius: 8px; padding: 6px 10px; font-size: .8rem; color: #374151; margin-bottom: 8px; }
        .ec-st { border-radius: 999px; padding: 0 9px; font-size: .7rem; line-height: 20px; font-weight: 600; letter-spacing: 0; text-transform: none; }
        .ec-st.ok { background: #dcfce7; color: #15803d; } .ec-st.wait { background: #fef3c7; color: #b45309; }
        .ec-plate { background: #fde047; color: #111; border: 1px solid #a16207; border-radius: 5px; padding: 0 8px; font-weight: 800; font-size: .8rem; letter-spacing: .05em; }
        .ec-foot { padding: 12px 18px; border-top: 1px solid #e5e7eb; background: #fff; display: flex; justify-content: flex-end; gap: 8px; }
        .ec-btn { min-height: 40px; border-radius: 10px; font-weight: 600; padding: 0 18px; display: inline-flex; align-items: center; gap: 6px; }
        .ec-btn.dark { background: #111827; border: 1px solid #111827; color: #fff; } .ec-btn.dark:hover:not(:disabled) { background: #1f2937; color: #fff; }
        .ec-btn.light { background: #fff; border: 1px solid #d1d5db; color: #374151; } .ec-btn.light:hover { background: #f9fafb; }
      `}</style>

      <div className="ec-head">
        <span className="ec-ic"><Icon icon="mdi:account-edit-outline" width="20" height="20" /></span>
        <div>
          <div className="ec-title">{form?.customerName || "Edit customer"}</div>
          <div className="ec-sub">{form?.customerId ? `${form.customerId} · ` : ""}Edit the customer details and vehicles</div>
        </div>
        <button type="button" className="ec-x" onClick={onHide} aria-label="Close"><Icon icon="mdi:close" width="18" height="18" /></button>
      </div>
      <div className="ec-tabs">
        <button type="button" className={`ec-tab ${active === "customer" ? "on" : ""}`} onClick={() => setActive("customer")}><Icon icon="mdi:account-outline" width="18" height="18" /> Customer details</button>
        <button type="button" className={`ec-tab ${active === "vehicles" ? "on" : ""}`} onClick={() => setActive("vehicles")}><Icon icon="mdi:car-outline" width="18" height="18" /> Vehicles <span className="ec-n">{vehicles.length}</span></button>
      </div>

      <Modal.Body className="p-0">
        <div className="ec-body">
          {isLoading || (!form && !isError) ? (
            <div className="text-center text-muted py-5"><Spinner animation="border" size="sm" className="me-2" /> Loading...</div>
          ) : isError ? (
            <div className="text-center py-4"><div className="text-danger mb-2">Could not load the customer.</div><Button size="sm" variant="outline-dark" onClick={refetch}>Try again</Button></div>
          ) : active === "customer" ? (
            <>
            <div className="ec-strip">
              <span><b>Customer ID</b> {form.customerId || "-"}</span>
              <span><b>Referral code</b> {form.ownReferralCode || "-"}</span>
              <span><b>Points</b> {Number(form.loyaltyPoints || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}</span>
            </div>
            <div className="ec-card">
              <div className="ec-sec">Personal information</div>
              <Row className="g-2">
                <Field label="Customer Name" required icon="mdi:account-outline" error={errs.customerName}>
                  <FormControl autoComplete="off" value={form.customerName} onChange={set("customerName")} isInvalid={!!errs.customerName} />
                </Field>
                <Field label="Contact Number" required icon="mdi:phone-outline" error={errs.contactNumber}>
                  <FormControl autoComplete="off" inputMode="numeric" value={form.contactNumber} onChange={set("contactNumber")} isInvalid={!!errs.contactNumber} />
                </Field>
                <Field label="WhatsApp / Alt Number" icon="mdi:whatsapp" error={errs.altContactNumber}>
                  <FormControl autoComplete="off" inputMode="numeric" value={form.altContactNumber} onChange={set("altContactNumber")} isInvalid={!!errs.altContactNumber} />
                </Field>
                <Field label="Email" icon="mdi:email-outline" error={errs.email}>
                  <FormControl autoComplete="off" type="email" value={form.email} onChange={set("email")} isInvalid={!!errs.email} />
                </Field>
                <Field label="NIC / Passport" icon="mdi:card-account-details-outline">
                  <FormControl autoComplete="off" value={form.nic} onChange={set("nic")} />
                </Field>
                <Field md="12" label="Address" icon="mdi:map-marker-outline">
                  <FormControl as="textarea" rows={2} maxLength={250} autoComplete="off" value={form.address ?? ""} onChange={set("address")} placeholder="House no, street, town (printed on the tax invoice)" />
                </Field>
                <Field label="Company" icon="mdi:domain">
                  <FormControl autoComplete="off" value={form.companyName} onChange={set("companyName")} />
                </Field>
                <Field label="Profession" icon="mdi:briefcase-outline">
                  <FormControl autoComplete="off" value={form.profession} onChange={set("profession")} />
                </Field>
                <Field label="Birthday" icon="mdi:cake-variant-outline" error={errs.birthDate}>
                  <FormControl autoComplete="off" type="date" max={new Date().toISOString().slice(0, 10)} value={form.birthDate} onChange={set("birthDate")} isInvalid={!!errs.birthDate} />
                </Field>
                {groups.length > 0 && (
                  <Field label="Customer Group" icon="mdi:account-group-outline">
                    <FormSelect value={form.groupId} onChange={set("groupId")}>
                      <option value="">No group</option>
                      {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                    </FormSelect>
                  </Field>
                )}
                {lookups.sources.length > 0 && (
                  <Field label="How did you find us?" icon="mdi:bullhorn-outline">
                    <FormSelect value={form.sourceId} onChange={set("sourceId")}>
                      <option value="">Select</option>
                      {lookups.sources.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                    </FormSelect>
                  </Field>
                )}
                {needsReferral && (
                  <Field label="Friend's Referral Code" icon="mdi:ticket-percent-outline" hint="Optional. Must be a valid customer referral code.">
                    <FormControl autoComplete="off" value={form.referredByCode} onChange={set("referredByCode")} placeholder="KAZ-XXXXXX" style={{ textTransform: "uppercase", letterSpacing: ".06em" }} />
                  </Field>
                )}
              </Row>
            </div>
            <div className="ec-card">
              <div className="ec-sec d-flex align-items-center gap-2">Customer category
                {form.categoryApprovalStatus && <span className={`ec-st ${form.categoryApprovalStatus === "APPROVED" ? "ok" : "wait"}`}>{form.categoryApprovalStatus === "APPROVED" ? "Approved by HR D." : "Pending HR D. approval"}</span>}
              </div>
              {form.categoryLocked && <div className="ec-note">This category has already been approved by HR D. and cannot be changed.</div>}
              <Row className="g-2">
                <Field label="Category" icon="mdi:medal-outline" hint={!form.categoryLocked ? "A new or changed category is sent to HR D. as Pending Approval." : undefined}>
                  <FormSelect value={form.categoryId} onChange={set("categoryId")} disabled={form.categoryLocked}>
                    <option value="">No category</option>
                    {lookups.categories.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                  </FormSelect>
                </Field>
                <Field label="HR D. Remarks" icon="mdi:message-text-outline" hint="Reason for the category selection / switch (optional).">
                  <FormControl autoComplete="off" value={form.hrRemarks} onChange={set("hrRemarks")} disabled={form.categoryLocked} />
                </Field>
              </Row>
            </div>
            </>
          ) : vehicles.length === 0 ? (
            <div className="text-center text-muted py-4">This customer has no vehicles.</div>
          ) : (
            vehicles.map((v) => {
              const e = vErrs[v.id] || {};
              return (
                <div className="ec-card" key={v.id}>
                  <div className="ec-card-h">
                    <span className="ec-plate">{v.regNo || "-"}</span>
                    <Button className="ec-btn dark ms-auto" disabled={busyV === v.id} onClick={() => submitVehicle(v)}>
                      {busyV === v.id ? <Spinner size="sm" /> : <Icon icon="mdi:content-save-outline" width="18" height="18" />} Save vehicle
                    </Button>
                  </div>
                  <Row className="g-2">
                    <Field label="Registration Number" required icon="mdi:card-text-outline" error={e.regNo}>
                      <FormControl autoComplete="off" value={v.regNo} onChange={setV(v.id, "regNo")} isInvalid={!!e.regNo} style={{ textTransform: "uppercase" }} />
                    </Field>
                    <Field label="Vehicle Type" icon="mdi:car-side">
                      <FormControl autoComplete="off" value={v.vehicleType} onChange={setV(v.id, "vehicleType")} maxLength={30} />
                    </Field>
                    <Field label="Year of Manufacture" icon="mdi:calendar-outline" error={e.year}>
                      <FormControl autoComplete="off" inputMode="numeric" value={v.year} onChange={setV(v.id, "year")} isInvalid={!!e.year} />
                    </Field>
                    <Field label="Mileage (km)" icon="mdi:speedometer" error={e.mileage}>
                      <FormControl autoComplete="off" inputMode="numeric" value={v.mileage} onChange={setV(v.id, "mileage")} isInvalid={!!e.mileage} />
                    </Field>
                    <Field label="Colour" icon="mdi:palette-outline">
                      <FormControl autoComplete="off" value={v.color} onChange={setV(v.id, "color")} />
                    </Field>
                    <Field label="Tyre Size" icon="mdi:tire">
                      <FormControl autoComplete="off" value={v.tyreSize} onChange={setV(v.id, "tyreSize")} />
                    </Field>
                    <Field label="Chassis Number" icon="mdi:numeric">
                      <FormControl autoComplete="off" value={v.chassisNo} onChange={setV(v.id, "chassisNo")} />
                    </Field>
                    <Field label="Engine Number" icon="mdi:engine-outline">
                      <FormControl autoComplete="off" value={v.engineNo} onChange={setV(v.id, "engineNo")} />
                    </Field>
                    <Field label="Customer Matter in Brief" md="12" icon="mdi:message-text-outline">
                      <FormControl as="textarea" rows={2} value={v.matter} onChange={setV(v.id, "matter")} />
                    </Field>
                  </Row>
                </div>
              );
            })
          )}
        </div>
      </Modal.Body>

      <div className="ec-foot">
        <Button className="ec-btn light" onClick={onHide}>Close</Button>
        {active === "customer" && form && (
          <Button className="ec-btn dark" disabled={savingC} onClick={submitCustomer}>
            {savingC ? <Spinner size="sm" /> : <Icon icon="mdi:content-save-outline" width="18" height="18" />} Save customer
          </Button>
        )}
      </div>
    </Modal>
  );
}