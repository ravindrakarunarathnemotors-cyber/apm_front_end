"use client";

import { useState } from "react";
import { Alert, Button, Form, FormControl, Modal } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import { useDispatch } from "react-redux";
import { apiSlice } from "@/store/features/apiSlice";
import { useCancelJobMutation } from "./jobCancelApi";

const money = (n) => `Rs. ${Number(n).toLocaleString()}`;

// Cancel a job from the Jobs Dashboard (before the Vehicle Evidence stage is completed).
// Only users who have the "job.cancel" permission see the button; the server checks it again.
export default function JobCancelModal({ job, onHide }) {
  const dispatch = useDispatch();
  const [cancelJob, { isLoading }] = useCancelJobMutation();
  const [reason, setReason] = useState("");
  const [fee, setFee] = useState(null);      // null = not answered yet, false = no fee, true = charge a fee
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");

  const submit = async () => {
    setError("");
    if (reason.trim().length < 3) return setError("Type the reason for cancelling the job.");
    if (fee === null) return setError("Choose whether a cancellation fee is charged (Yes / No).");
    const amt = Number(amount);
    if (fee && !(amt > 0)) return setError("Enter the cancellation fee amount.");
    const ok = await Swal.fire({
      title: "Cancel this job?",
      text: `${job.jobNo} will be cancelled${fee ? ` and a cancellation fee of ${money(amt)} will be invoiced.` : " with no fee."}`,
      icon: "warning", showCancelButton: true, confirmButtonText: "Yes, cancel the job", cancelButtonText: "Keep the job",
    });
    if (!ok.isConfirmed) return;
    try {
      await cancelJob({ jobId: job.id, reason: reason.trim(), inspectionFee: fee ? amt : 0 }).unwrap();
      dispatch(apiSlice.util.invalidateTags(["Jobs", "Complaint", "Evidence"]));
      await Swal.fire({ title: "Job cancelled", text: fee ? `Cancellation fee ${money(amt)} was added to an invoice.` : "No fee was charged.", icon: "success", timer: 1800, showConfirmButton: false });
      onHide();
    } catch (err) {
      setError(err?.data?.message || "Failed to cancel the job.");
    }
  };

  return (
    <Modal show onHide={isLoading ? undefined : onHide} centered>
      <Modal.Header closeButton={!isLoading}>
        <Modal.Title className="fs-6 d-flex align-items-center gap-2">
          <Icon icon="mdi:cancel" width="20" height="20" /> Cancel job {job.jobNo}{job.regNo ? ` · ${job.regNo}` : ""}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <Form.Label className="small fw-semibold mb-1">Reason for cancelling <span className="text-danger">*</span></Form.Label>
        <FormControl as="textarea" rows={2} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} placeholder="Why is the job cancelled?" autoFocus />

        <div className="small fw-semibold mt-3 mb-1">Is a cancellation fee charged? <span className="text-danger">*</span></div>
        <div className="d-flex gap-2" role="radiogroup" aria-label="Cancellation fee">
          <Button type="button" role="radio" aria-checked={fee === false} variant={fee === false ? "dark" : "outline-secondary"} className="flex-fill" onClick={() => { setFee(false); setError(""); }}>No fee</Button>
          <Button type="button" role="radio" aria-checked={fee === true} variant={fee === true ? "dark" : "outline-secondary"} className="flex-fill" onClick={() => { setFee(true); setError(""); }}>Yes, charge a fee</Button>
        </div>
        {fee === true && (
          <div className="mt-3">
            <Form.Label className="small fw-semibold mb-1">Cancellation fee (Rs.)</Form.Label>
            <FormControl type="number" inputMode="decimal" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
            <div className="small text-muted mt-1">An invoice that holds only this fee is created for the customer.</div>
          </div>
        )}
        {error && <Alert variant="danger" className="py-2 small mt-3 mb-0">{error}</Alert>}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="outline-secondary" onClick={onHide} disabled={isLoading}>Keep the job</Button>
        <Button variant="dark" onClick={submit} disabled={isLoading}>{isLoading ? "Cancelling..." : "Confirm cancellation"}</Button>
      </Modal.Footer>
    </Modal>
  );
}