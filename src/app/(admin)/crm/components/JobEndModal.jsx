"use client";

import { useEffect, useRef, useState } from "react";
import { Alert, Badge, Button, Modal, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import JobDetailsModal from "./JobDetailsModal";
import { useConfirmJobCardCopyMutation, useEndJobMutation, useGetJobEndQuery } from "./jobEndApi";

// Job Completed / Copy job card to Account Department (the stage after "Transfer to Other Departments").
// ONE button: "End job & send to Accounts" -> the job is completed AND the job card is copied to the Account Department (the soft copy can be checked first with "View job card").
// If the job was ended earlier but the job card was not sent (older flow / a failed send), the job card is sent automatically when this window opens (no extra button).
// Props: jobId, onHide, onSaved?({ jobId, stageCompleted })
export default function JobEndModal({ jobId, onHide, onSaved }) {
  const { data, isLoading, isError, error: loadError } = useGetJobEndQuery(jobId, { skip: !jobId, refetchOnMountOrArgChange: true });
  const [endJob, { isLoading: ending }] = useEndJobMutation();
  const [confirmCopy, { isLoading: confirming }] = useConfirmJobCardCopyMutation();
  const [viewCard, setViewCard] = useState(false);  // soft copy of the job card

  const job = data?.job;
  const ended = Boolean(data?.header?.endedAt);
  const copied = Boolean(data?.header?.copiedAt);
  const fail = (ex, fb) => Swal.fire({ title: "Please check", text: ex?.data?.message || fb, icon: "error", confirmButtonColor: "#111" });

  const [sendError, setSendError] = useState("");
  const autoRef = useRef(false);
  const finishSend = async () => {
    const r = await confirmCopy(jobId).unwrap();
    await Swal.fire({ title: "Done", text: "The job is completed and the job card is sent to the Account Department.", icon: "success", timer: 1800, showConfirmButton: false });
    onSaved?.({ jobId, stageCompleted: Boolean(r.stageCompleted) });
    onHide();
  };
  // one click: end the job, then send the job card
  const doEndAndSend = async () => {
    const c = await Swal.fire({ title: "End the job and send the job card?", text: "All the work is finished. The job will be marked as completed and the job card will be sent to the Account Department. Please check the soft copy first. This cannot be undone.", icon: "question", showCancelButton: true, confirmButtonText: "End & send", confirmButtonColor: "#15803d", cancelButtonText: "Not yet" });
    if (!c.isConfirmed) return;
    if (!ended) {
      try { await endJob(jobId).unwrap(); } catch (ex) { return fail(ex, "Could not end the job."); }
    }
    autoRef.current = true;
    try { await finishSend(); } catch (ex) { setSendError(ex?.data?.message || "Could not send the job card."); }
  };

  // job already ended but the job card not sent yet -> send it now, by itself
  useEffect(() => {
    if (!data || autoRef.current) return;
    if (data.header?.endedAt && !data.header?.copiedAt && data.canRecord) {
      autoRef.current = true;
      setSendError("");
      finishSend().catch((ex) => setSendError(ex?.data?.message || "Could not send the job card."));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const retrySend = () => { setSendError(""); finishSend().catch((ex) => setSendError(ex?.data?.message || "Could not send the job card.")); };

  const body = () => {
    if (isLoading) return <div className="text-center py-5"><Spinner /></div>;
    if (isError) return <Alert variant="danger">{loadError?.data?.message || "Could not load this stage."}</Alert>;
    if (!data) return null;
    const locked = !data.canRecord;
    return (
      <>
        <div className="je-job">
          <div><div className="small text-muted">Job</div><b>{job.jobNo}</b></div>
          <div><div className="small text-muted">Vehicle</div><b>{job.regNo}</b></div>
          <div><div className="small text-muted">Customer</div><b>{job.customerName}</b></div>
        </div>
        {!copied && !data.canRecord && <Alert variant="info">This job has not reached this stage yet.</Alert>}

        <div className={`je-step ${copied ? "ok" : "now"}`}>
          <div className="je-num">{copied ? <Icon icon="mdi:check" width="20" height="20" /> : <Icon icon="mdi:flag-checkered" width="20" height="20" />}</div>
          <div className="je-main">
            <div className="je-h">{copied ? "Job completed and job card sent" : "End this job and send the job card to the Account Department"}</div>
            {copied ? (
              <div className="je-sub text-success fw-semibold mb-0">
                Job completed · {new Date(data.header.endedAt).toLocaleString()}{data.header.endedByName ? ` · ${data.header.endedByName}` : ""}
                <br />Sent to Accounts · {new Date(data.header.copiedAt).toLocaleString()}{data.header.copiedByName ? ` · ${data.header.copiedByName}` : ""}
              </div>
            ) : (
              <>
                <div className="je-sub">
                  {ended
                    ? "The job is already completed. The job card is being sent to the Account Department."
                    : "All the work is finished and checked. Check the soft copy first, then end the job. The job card is sent to the Account Department at the same time."}
                </div>
                {sendError && (
                  <Alert variant="danger" className="py-2 d-flex align-items-center gap-2">
                    <span className="flex-fill">{sendError}</span>
                    <Button size="sm" variant="outline-dark" disabled={confirming} onClick={retrySend}>Try again</Button>
                  </Alert>
                )}
                <div className="d-flex gap-2 flex-wrap">
                  <Button variant="outline-dark" onClick={() => setViewCard(true)}><Icon icon="mdi:eye-outline" /> View job card</Button>
                  {!ended && (
                    <Button variant="dark" disabled={locked || ending || confirming} onClick={doEndAndSend}>
                      {ending || confirming ? <Spinner size="sm" /> : <Icon icon="mdi:flag-checkered" />} End job
                    </Button>
                  )}
                  {ended && !sendError && <span className="d-inline-flex align-items-center gap-2 text-muted"><Spinner size="sm" /> Sending…</span>}
                </div>
              </>
            )}
          </div>
        </div>
      </>
    );
  };

  return (
    <>
      <Modal show onHide={onHide} size="lg" centered scrollable fullscreen="sm-down" backdrop="static" enforceFocus={false} backdropClassName="je-blur" dialogClassName="je-modal">
        <style>{`
          @media (min-width: 768px) { .modal-dialog.je-modal { --bs-modal-width: 680px; } }
          .modal-backdrop.je-blur { background: rgba(15,15,20,.35); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }
          .modal-backdrop.je-blur.show { opacity: 1; }
          .je-modal .modal-content { border: 0; border-radius: 18px; overflow: hidden; }
          .je-modal .je-head { background: linear-gradient(135deg,#0a0a0a 0%,#7a0a14 55%,#c8102e 100%); color: #fff; border: 0; padding: 16px 22px; }
          .je-modal .modal-body { background: #f6f6f7; padding: 18px 22px; }
          .je-modal .modal-footer { background: #f6f6f7; border-top: 1px solid #e3e3e6; }
          .je-modal .modal-footer .btn { min-height: 44px; border-radius: 12px; padding: 0 22px; }
          .je-job { display: flex; flex-wrap: wrap; gap: 28px; background: #fff; border: 1px solid #e3e3e6; border-left: 5px solid #c8102e; border-radius: 14px; padding: 12px 16px; margin-bottom: 14px; }
          .je-step { display: flex; gap: 14px; background: #fff; border: 1.5px solid #e3e3e6; border-radius: 14px; padding: 16px 18px; margin-bottom: 12px; }
          .je-step.now { border-color: #111; }
          .je-step.ok { border-color: #16a34a; background: #f0fdf4; }
          .je-step.wait { opacity: .55; }
          .je-num { flex: none; width: 34px; height: 34px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 800; background: #e5e7eb; color: #374151; }
          .je-step.now .je-num { background: #111; color: #fff; }
          .je-step.ok .je-num { background: #16a34a; color: #fff; }
          .je-main { flex: 1; }
          .je-h { font-weight: 700; font-size: 1.05rem; }
          .je-sub { color: #6b7280; margin: 2px 0 12px; font-size: .92rem; }
        `}</style>
        <Modal.Header closeButton closeVariant="white" className="je-head">
          <Modal.Title className="fs-5 d-flex align-items-center gap-3 text-white">
            <Icon icon="mdi:flag-checkered" width="30" height="30" />
            <span>Job Completed{job && <span className="fw-normal" style={{ color: "rgba(255,255,255,.75)" }}>{` / ${job.departmentName} Department`}</span>}</span>
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>{body()}</Modal.Body>
        <Modal.Footer><Button variant="light" onClick={onHide} style={{ border: "1.5px solid #c4c4ca", fontWeight: 600 }}>Close</Button></Modal.Footer>
      </Modal>
      {viewCard && <JobDetailsModal jobId={jobId} onHide={() => setViewCard(false)} />}
    </>
  );
}