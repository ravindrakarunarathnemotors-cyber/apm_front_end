"use client";

import { useState } from "react";
import { Alert, Badge, Button, Modal, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import JobDetailsModal from "./JobDetailsModal";
import { useConfirmJobCardCopyMutation, useEndJobMutation, useGetJobEndQuery } from "./jobEndApi";

// Job Completed / Copy job card to Account Department (the stage after "Transfer to Other Departments").
//   1) Are you sure that you want to end this job?  Yes -> Job Completed
//   2) Are you sure that you need to copy the job card to the Account Department? (check the soft copy before sending it)  Yes -> Confirmed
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

  const doEnd = async () => {
    const c = await Swal.fire({ title: "End this job?", text: "All the work is finished. The job will be marked as completed.", icon: "question", showCancelButton: true, confirmButtonText: "End job", confirmButtonColor: "#15803d", cancelButtonText: "Not yet" });
    if (!c.isConfirmed) return;
    try { await endJob(jobId).unwrap(); } catch (ex) { fail(ex, "Could not end the job."); }
  };
  const doSend = async () => {
    const c = await Swal.fire({ title: "Send the job card to Accounts?", text: "Please check the soft copy first. Once sent, it cannot be undone.", icon: "question", showCancelButton: true, confirmButtonText: "Send", confirmButtonColor: "#15803d", cancelButtonText: "Cancel" });
    if (!c.isConfirmed) return;
    try {
      const r = await confirmCopy(jobId).unwrap();
      await Swal.fire({ title: "Sent", text: "The job card is copied to the Account Department.", icon: "success", timer: 1800, showConfirmButton: false });
      onSaved?.({ jobId, stageCompleted: Boolean(r.stageCompleted) });
      onHide();
    } catch (ex) { fail(ex, "Could not send the job card."); }
  };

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

        <div className={`je-step ${ended ? "ok" : "now"}`}>
          <div className="je-num">{ended ? <Icon icon="mdi:check" width="20" height="20" /> : 1}</div>
          <div className="je-main">
            <div className="je-h">End this job</div>
            {ended ? (
              <div className="je-sub text-success fw-semibold">Job completed · {new Date(data.header.endedAt).toLocaleString()}{data.header.endedByName ? ` · ${data.header.endedByName}` : ""}</div>
            ) : (
              <>
                <div className="je-sub">All the work is finished and checked.</div>
                <Button variant="dark" disabled={locked || ending} onClick={doEnd}>{ending ? <Spinner size="sm" /> : <Icon icon="mdi:flag-checkered" />} End job</Button>
              </>
            )}
          </div>
        </div>

        <div className={`je-step ${copied ? "ok" : ended ? "now" : "wait"}`}>
          <div className="je-num">{copied ? <Icon icon="mdi:check" width="20" height="20" /> : 2}</div>
          <div className="je-main">
            <div className="je-h">Send the job card to the Account Department</div>
            {copied ? (
              <div className="je-sub text-success fw-semibold">Sent · {new Date(data.header.copiedAt).toLocaleString()}{data.header.copiedByName ? ` · ${data.header.copiedByName}` : ""}</div>
            ) : (
              <>
                <div className="je-sub">{ended ? "Check the soft copy, then send it." : "Available after the job is ended."}</div>
                <div className="d-flex gap-2 flex-wrap">
                  <Button variant="outline-dark" disabled={!ended} onClick={() => setViewCard(true)}><Icon icon="mdi:eye-outline" /> View job card</Button>
                  <Button variant="dark" disabled={!ended || locked || confirming} onClick={doSend}>{confirming ? <Spinner size="sm" /> : <Icon icon="mdi:file-send-outline" />} Send to Accounts</Button>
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