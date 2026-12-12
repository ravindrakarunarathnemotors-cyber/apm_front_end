"use client";

import { useEffect, useRef, useState } from "react";
import { Alert, Button, Form, Modal, ProgressBar, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import InspectionSheetModal from "./InspectionSheetModal"; // Vehicle Inspection Sheet (can be updated from here, in every department)
import { useCompleteHandoverCheckMutation, useGetHandoverCheckQuery, useSaveHandoverCheckMutation } from "./handoverCheckApi";

// Handover readiness (the stage after "Job Completed"): b. property, c. keys, d. customer awareness,
// then "All above facts are cleared"  Yes / Need to recheck.
// Props: jobId, onHide, onSaved?({ jobId, stageCompleted })
export default function HandoverCheckModal({ jobId, onHide, onSaved }) {
  const { data, isLoading, isError, error: loadError, refetch, isFetching } = useGetHandoverCheckQuery(jobId, { skip: !jobId, refetchOnMountOrArgChange: true });
  const [saveDraft, { isLoading: saving }] = useSaveHandoverCheckMutation();
  const [complete, { isLoading: completing }] = useCompleteHandoverCheckMutation();
  const [ans, setAns] = useState({});   // { B: "YES" | "NO" }
  const [answer, setAnswer] = useState(null);   // "YES" | "RECHECK"
  const [note, setNote] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);   // Vehicle Inspection Sheet window
  const loaded = useRef(false);

  useEffect(() => {
    if (!data || loaded.current) return;
    loaded.current = true;
    setAns(data.header.itemAnswers && Object.keys(data.header.itemAnswers).length ? data.header.itemAnswers : Object.fromEntries((data.header.checks || []).map((k) => [k, "YES"]))); setAnswer(data.header.answer || null); setNote(data.header.note || "");
  }, [data]);

  const job = data?.job;
  const done = Boolean(data?.header?.completedAt);
  const locked = !data?.canRecord;
  const items = data?.items || [];
  const ticked = items.filter((x) => ans[x.key] === "YES").length;
  const answered = items.filter((x) => ans[x.key]).length;
  const choose = (k, v) => !locked && setAns((a) => ({ ...a, [k]: a[k] === v ? undefined : v }));
  const fail = (m) => Swal.fire({ title: "Please check", text: m, icon: "error", confirmButtonColor: "#111" });
  const letter = (n) => String.fromCharCode(98 + n);   // b, c, d ... (a is the invoice)

  const submit = async () => {
    if (!answer) return fail("Select Yes or Need to recheck.");
    if (answer === "RECHECK") {
      if (!note.trim()) return fail("Enter what must be rechecked.");
      try { await saveDraft({ jobId, itemAnswers: ans, answer, note }).unwrap(); Swal.fire({ title: "Saved", text: "The stage stays open until everything is cleared.", icon: "info", timer: 1800, showConfirmButton: false }); } catch (ex) { fail(ex?.data?.message || "Could not save."); }
      return;
    }
    if (answered < items.length) return fail(`Select Yes or No for every item first (${items.length - answered} left).`);
    if (ticked < items.length) return fail(`${items.length - ticked} item(s) are marked No. Select "Need to recheck" and write what must be fixed.`);
    // the invoice status is not live: fetch it again so a payment made a moment ago is seen, then warn when it is still not fully paid
    let inv = data?.invoice;
    try { inv = (await refetch().unwrap())?.invoice; } catch (_) { /* keep the loaded status */ }
    if (!inv || inv.status !== "PAID") {
      const what = !inv ? "No invoice was found for this job." : inv.status === "PARTIAL" ? `The invoice is only partly paid. Balance ${money(inv.balance)}.` : inv.status === "CANCELLED" ? "The invoice is cancelled." : `The invoice is unpaid. Balance ${money(inv.balance)}.`;
      const w = await Swal.fire({ title: "Payment not received", text: `${what} Complete the stage anyway?`, icon: "warning", showCancelButton: true, confirmButtonText: "Complete anyway", cancelButtonText: "Cancel", confirmButtonColor: "#111", reverseButtons: true });
      if (!w.isConfirmed) { refetch(); return; }   // cancelled: check the payment status again
    }
    const c = await Swal.fire({ title: "All the facts are cleared?", text: "The stage completes.", icon: "question", showCancelButton: true, confirmButtonText: "Yes, complete", confirmButtonColor: "#15803d" });
    if (!c.isConfirmed) return;
    try {
      const r = await complete({ jobId, itemAnswers: ans, answer: "YES" }).unwrap();
      onSaved?.({ jobId, stageCompleted: Boolean(r.stageCompleted) });
      onHide();
    } catch (ex) { fail(ex?.data?.message || "Could not complete."); }
  };

  const money = (n) => `Rs. ${Number(n || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const invoiceCard = (inv) => {
    const st = !inv ? "NONE" : inv.status === "PAID" ? "PAID" : inv.status === "CANCELLED" ? "CANCELLED" : inv.status === "PARTIAL" ? "PARTIAL" : "UNPAID";
    const label = { PAID: "Paid", PARTIAL: "Partly paid", UNPAID: "Unpaid", CANCELLED: "Cancelled", NONE: "No invoice yet" }[st];
    const icon = { PAID: "mdi:check-circle", PARTIAL: "mdi:progress-clock", UNPAID: "mdi:alert-circle", CANCELLED: "mdi:cancel", NONE: "mdi:file-question-outline" }[st];
    return (
      <div className={`hc-card hc-pay ${st.toLowerCase()}`}>
        <div className="hc-title"><Icon icon="mdi:receipt-text-outline" width="20" height="20" /> Invoice payment</div>
        <div className="hc-payrow">
          <span className="hc-paybadge"><Icon icon={icon} width="22" height="22" /> {label}</span>
          {!done && <Button size="sm" variant="outline-dark" className="ms-auto" disabled={isFetching} onClick={() => refetch()}>{isFetching ? <Spinner size="sm" /> : <Icon icon="mdi:refresh" />} Check payment</Button>}
        </div>
      </div>
    );
  };

  const body = () => {
    if (isLoading) return <div className="text-center py-5"><Spinner /></div>;
    if (isError) return <Alert variant="danger">{loadError?.data?.message || "Could not load this stage."}</Alert>;
    if (!data) return null;
    return (
      <>
        <div className="hc-job">
          <div><div className="small text-muted">Job</div><b>{job.jobNo}</b></div>
          <div><div className="small text-muted">Vehicle</div><b>{job.regNo}</b></div>
          <div><div className="small text-muted">Customer</div><b>{job.customerName}</b></div>
        </div>
        {done && <Alert variant="success" className="d-flex align-items-center gap-2"><Icon icon="mdi:check-decagram" width="24" height="24" /> Handover Readiness completed · {new Date(data.header.completedAt).toLocaleString()}</Alert>}
        {!done && !data.canRecord && <Alert variant="info">This job has not reached this stage yet.</Alert>}
        {invoiceCard(data.invoice)}
        <div className="hc-sheet">
          <span className="hc-sheet-ic"><Icon icon="mdi:clipboard-list-outline" width="26" height="26" /></span>
          <div className="hc-sheet-tx">
            <div className="hc-sheet-h">Vehicle Inspection Sheet <span className="hc-imp">Important</span></div>
            <div className="small text-muted">Check the vehicle inspection sheet and update it before the vehicle is handed over.</div>
          </div>
          <Button variant="dark" className="hc-sheet-btn" onClick={() => setSheetOpen(true)}><Icon icon="mdi:pencil-outline" /> Open / update</Button>
        </div>
        <div className="d-flex align-items-center gap-3 mb-3">
          <ProgressBar now={items.length ? (ticked / items.length) * 100 : 0} variant="success" style={{ flex: 1, height: 10 }} />
          <span className="small fw-semibold">{ticked} / {items.length} ready</span>
        </div>
        <div className="hc-card">
          <div className="hc-title"><Icon icon="mdi:clipboard-check-outline" width="20" height="20" /> Before handing over the vehicle</div>
          {items.map((x, n) => (
            <div key={x.key} className={`hc-row hc-sel ${ans[x.key] === "YES" ? "on" : ans[x.key] === "NO" ? "bad" : ""} ${locked ? "lock" : ""}`}>
              <span className="hc-l">{letter(n)}.</span><span style={{ flex: 1, minWidth: 140 }}>{x.label}</span>
              <div className="hc-seg">
                {[["YES", "Yes", "mdi:check"], ["NO", "No", "mdi:close"]].map(([v, t, ic]) => (
                  <button key={v} type="button" disabled={locked} className={`hc-segbtn ${ans[x.key] === v ? (v === "YES" ? "yes" : "no") : ""}`} onClick={() => choose(x.key, v)}><Icon icon={ic} width="16" height="16" /> {t}</button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="hc-card">
          <div className="hc-title"><Icon icon="mdi:help-circle-outline" width="20" height="20" /> All above facts are cleared</div>
          <div className="d-flex flex-wrap gap-2">
            {[["YES", "Yes", "mdi:check"], ["RECHECK", "Need to recheck", "mdi:refresh"]].map(([k, label, icon]) => (
              <button key={k} type="button" disabled={locked} className={`hc-choice ${answer === k ? (k === "YES" ? "yes" : "no") : ""}`} onClick={() => setAnswer(k)}><Icon icon={icon} width="18" height="18" /> {label}</button>
            ))}
          </div>
          {answer === "RECHECK" && (
            <div className="mt-3">
              <Form.Label className="small fw-semibold mb-1">What must be rechecked</Form.Label>
              <Form.Control as="textarea" rows={2} disabled={locked} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
            </div>
          )}
        </div>
      </>
    );
  };

  return (
    <>
    <Modal show onHide={onHide} size="lg" centered scrollable fullscreen="sm-down" backdrop="static" enforceFocus={false} backdropClassName="hc-blur" dialogClassName="hc-modal">
      <style>{`
        @media (min-width: 768px) { .modal-dialog.hc-modal { --bs-modal-width: 700px; } }
        .modal-backdrop.hc-blur { background: rgba(15,15,20,.35); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }
        .modal-backdrop.hc-blur.show { opacity: 1; }
        .hc-modal .modal-content { border: 0; border-radius: 18px; overflow: hidden; }
        .hc-modal .hc-head { background: linear-gradient(135deg,#0a0a0a 0%,#7a0a14 55%,#c8102e 100%); color: #fff; border: 0; padding: 16px 22px; }
        .hc-modal .modal-body { background: #f6f6f7; padding: 18px 22px; }
        .hc-modal .modal-footer { background: #f6f6f7; border-top: 1px solid #e3e3e6; }
        .hc-modal .modal-footer .btn { min-height: 44px; border-radius: 12px; padding: 0 22px; }
        .hc-job { display: flex; flex-wrap: wrap; gap: 28px; background: #fff; border: 1px solid #e3e3e6; border-left: 5px solid #c8102e; border-radius: 14px; padding: 12px 16px; margin-bottom: 14px; }
        .hc-sheet { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; background: #fff; border: 2px solid #111; border-left-width: 8px; border-radius: 14px; padding: 14px 16px; margin-bottom: 14px; box-shadow: 0 4px 14px rgba(17,24,39,.12); }
        .hc-sheet-ic { flex: none; width: 46px; height: 46px; border-radius: 12px; background: #111; color: #fff; display: flex; align-items: center; justify-content: center; }
        .hc-sheet-tx { flex: 1; min-width: 200px; }
        .hc-sheet-h { font-weight: 800; font-size: 1.05rem; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .hc-imp { font-size: .62rem; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; background: #111; color: #fff; padding: 2px 8px; border-radius: 999px; }
        .hc-sheet-btn { min-height: 44px; border-radius: 12px; padding: 0 20px; font-weight: 600; }
        .hc-card { background: #fff; border: 1px solid #e3e3e6; border-radius: 14px; padding: 14px 16px; margin-bottom: 14px; }
        .hc-title { font-size: .8rem; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #c8102e; margin-bottom: 10px; display: flex; align-items: center; gap: 8px; }
        .hc-row { display: flex; align-items: center; gap: 10px; padding: 10px 12px; margin-bottom: 6px; border: 1.5px solid #e5e7eb; border-radius: 12px; cursor: pointer; background: #fff; transition: all .15s; }
        .hc-row:hover:not(.lock) { border-color: #9ca3af; }
        .hc-row.on { border-color: #16a34a; background: #f0fdf4; }
        .hc-row.lock { cursor: default; }
        .hc-row .form-check { margin: 0; min-height: 0; }
        .hc-l { width: 20px; color: #6b7280; font-weight: 600; }
        .hc-pay { border-left: 5px solid #9ca3af; }
        .hc-pay.paid { border-left-color: #16a34a; } .hc-pay.unpaid { border-left-color: #dc2626; } .hc-pay.partial { border-left-color: #d97706; }
        .hc-payrow { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 24px; }
        .hc-paybadge { display: inline-flex; align-items: center; gap: 8px; font-weight: 800; padding: 6px 14px; border-radius: 999px; background: #e5e7eb; color: #374151; }
        .hc-pay.paid .hc-paybadge { background: #dcfce7; color: #166534; } .hc-pay.unpaid .hc-paybadge { background: #fee2e2; color: #991b1b; } .hc-pay.partial .hc-paybadge { background: #fef3c7; color: #92400e; }
        .hc-paynums { display: flex; flex-wrap: wrap; gap: 6px 22px; }
        .hc-paynums span { display: block; font-size: .72rem; color: #6b7280; } .hc-paynums b.due { color: #b91c1c; }
        .hc-row.hc-sel { cursor: default; flex-wrap: wrap; }
        .hc-row.bad { border-color: #d97706; background: #fffbeb; }
        .hc-seg { display: inline-flex; gap: 6px; }
        .hc-segbtn { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 16px; border-radius: 10px; border: 1.5px solid #d6d9de; background: #fff; font-weight: 700; }
        .hc-segbtn.yes { border-color: #16a34a; background: #dcfce7; color: #14532d; }
        .hc-segbtn.no { border-color: #d97706; background: #fef3c7; color: #92400e; }
        .hc-segbtn:disabled { opacity: .7; }
        .hc-choice { display: inline-flex; align-items: center; gap: 8px; min-height: 46px; padding: 0 22px; border-radius: 12px; border: 1.5px solid #d6d9de; background: #fff; font-weight: 700; }
        .hc-choice.yes { border-color: #16a34a; background: #f0fdf4; color: #14532d; }
        .hc-choice.no { border-color: #d97706; background: #fffbeb; color: #92400e; }
      `}</style>
      <Modal.Header closeButton closeVariant="white" className="hc-head">
        <Modal.Title className="fs-5 d-flex align-items-center gap-3 text-white">
          <Icon icon="mdi:car-key" width="30" height="30" />
          <span>Handover Readiness{job && <span className="fw-normal" style={{ color: "rgba(255,255,255,.75)" }}>{` / ${job.departmentName} Department`}</span>}</span>
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>{body()}</Modal.Body>
      <Modal.Footer>
        <Button variant="light" onClick={onHide} style={{ border: "1.5px solid #c4c4ca", fontWeight: 600 }}>Close</Button>
        {data?.canRecord && !done && (
          <Button variant={answer === "RECHECK" ? "warning" : "success"} disabled={saving || completing || !answer} onClick={submit}>
            {saving || completing ? <Spinner size="sm" /> : <Icon icon={answer === "RECHECK" ? "mdi:content-save-outline" : "mdi:check-circle-outline"} />} {answer === "RECHECK" ? "Save (recheck)" : "Complete stage"}
          </Button>
        )}
      </Modal.Footer>
    </Modal>
    {sheetOpen && <InspectionSheetModal key={`sh${jobId}`} jobId={jobId} onHide={() => setSheetOpen(false)} />}
    </>
  );
}