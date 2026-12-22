"use client";

import { useState } from "react";
import { Alert, Button, FormControl, InputGroup, Modal, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import { useDispatch } from "react-redux";
import { apiSlice, useGetConsultantsQuery } from "@/store/features/apiSlice";

// Change the consultant of a job (any time before the job is completed). The new consultant gets a push notification.
const jobConsultantApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    changeJobConsultant: builder.mutation({
      query: ({ jobId, consultantId }) => ({ url: `/invoice/jobs/${jobId}/consultant`, method: "PUT", body: { consultantId } }),
      invalidatesTags: ["Jobs", "Evidence", "Complaint"],
    }),
  }),
  overrideExisting: false,
});
const { useChangeJobConsultantMutation } = jobConsultantApi;

const initialsOf = (name) => String(name || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

export default function ChangeConsultantModal({ job, onHide }) {
  const dispatch = useDispatch();
  const { data: consultants = [], isLoading, isError, refetch } = useGetConsultantsQuery();
  const [change, { isLoading: saving }] = useChangeJobConsultantMutation();
  const [pick, setPick] = useState(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");

  const q = search.trim().toLowerCase();
  const visible = consultants.filter((c) => !q || [c.name, c.username, c.mobile].some((v) => String(v ?? "").toLowerCase().includes(q)));
  const current = consultants.find((c) => c.name === job.consultantName);

  const submit = async () => {
    setError("");
    if (!pick) return setError("Select the new consultant.");
    const ok = await Swal.fire({
      title: "Change the consultant?",
      text: `${job.jobNo} will be assigned to ${pick.name}${job.consultantName ? ` instead of ${job.consultantName}` : ""}. ${pick.name} gets a notification.`,
      icon: "question", showCancelButton: true, confirmButtonText: "Yes, change", cancelButtonText: "No",
    });
    if (!ok.isConfirmed) return;
    try {
      const r = await change({ jobId: job.id, consultantId: pick.id }).unwrap();
      dispatch(apiSlice.util.invalidateTags(["Jobs", "Evidence", "Complaint"]));
      await Swal.fire({ title: "Consultant changed", text: `${job.jobNo} is now assigned to ${pick.name}.${r?.pushed ? "" : " (The notification could not be sent.)"}`, icon: "success", timer: 1800, showConfirmButton: false });
      onHide();
    } catch (err) {
      setError(err?.data?.message || "Failed to change the consultant.");
    }
  };

  return (
    <Modal show onHide={saving ? undefined : onHide} centered scrollable>
      <Modal.Header closeButton={!saving}>
        <Modal.Title className="fs-6 d-flex align-items-center gap-2">
          <Icon icon="mdi:account-switch-outline" width="20" height="20" /> Change consultant · {job.jobNo}{job.regNo ? ` · ${job.regNo}` : ""}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <div className="small text-muted mb-2">Current consultant: <strong className="text-dark">{job.consultantName || "-"}</strong></div>
        {consultants.length > 6 && (
          <InputGroup className="mb-2">
            <InputGroup.Text className="bg-white"><Icon icon="mdi:magnify" width="18" height="18" /></InputGroup.Text>
            <FormControl value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name / username / mobile" />
          </InputGroup>
        )}
        {isLoading && <div className="text-center text-muted py-3"><Spinner animation="border" size="sm" className="me-2" /> Loading consultants...</div>}
        {isError && <Alert variant="danger" className="py-2 d-flex justify-content-between align-items-center"><span>Failed to load consultants.</span><Button size="sm" variant="outline-danger" onClick={refetch}>Retry</Button></Alert>}
        <div className="d-flex flex-column gap-2">
          {visible.map((c) => {
            const isCurrent = current && current.id === c.id;
            const on = pick?.id === c.id;
            return (
              <button key={c.id} type="button" disabled={isCurrent} onClick={() => { setPick(c); setError(""); }}
                className="d-flex align-items-center gap-3 text-start rounded-3 p-2 px-3 bg-white"
                style={{ border: `1.5px solid ${on ? "#111827" : "#e4e7ec"}`, boxShadow: on ? "0 0 0 3px rgba(17,24,39,.1)" : "none", opacity: isCurrent ? 0.55 : 1 }}>
                <span className="rounded-circle fw-bold d-inline-flex align-items-center justify-content-center flex-shrink-0" style={{ width: 36, height: 36, background: on ? "#111827" : "#f2f4f7", color: on ? "#fff" : "#344054", fontSize: ".85rem" }}>{initialsOf(c.name)}</span>
                <span className="flex-grow-1" style={{ minWidth: 0 }}>
                  <span className="d-block fw-semibold text-truncate" style={{ color: "#101828" }}>{c.name}</span>
                  <small className="text-muted">{[c.username, c.mobile].filter(Boolean).join(" · ")}</small>
                </span>
                {isCurrent ? <small className="text-muted">Current</small> : on && <Icon icon="mdi:check-circle" width="22" height="22" color="#111827" />}
              </button>
            );
          })}
          {!isLoading && !isError && visible.length === 0 && <Alert variant="warning" className="py-2 mb-0">No consultants found.</Alert>}
        </div>
        {error && <Alert variant="danger" className="py-2 small mt-3 mb-0">{error}</Alert>}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="outline-secondary" onClick={onHide} disabled={saving}>Close</Button>
        <Button variant="dark" onClick={submit} disabled={saving || !pick}>{saving ? "Saving..." : "Change consultant"}</Button>
      </Modal.Footer>
    </Modal>
  );
}