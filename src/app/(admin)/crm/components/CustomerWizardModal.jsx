"use client";
// Customer Registration in a pop-up (modal), styled like the Item Master "Add item" window. Put this file next to CustomerWizard.jsx.
// Use:  <CustomerWizardModal show={open} onHide={() => setOpen(false)} onDone={(result) => { ...same code you ran when the page closed the form... }} />
// The wizard is unmounted when the modal is closed, so every time it opens the form starts empty.
import { Modal } from "react-bootstrap";
import Swal from "sweetalert2";
import { Icon } from "@iconify/react";
import CustomerWizard from "./CustomerWizard";

const CW_CSS = `
.modal-backdrop.im-blur { background: rgba(15,23,42,.45); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); } .modal-backdrop.im-blur.show { opacity: 1; }
.modal-dialog.im-dialog { max-width: min(1500px, 97vw); width: 97vw; margin: 1rem auto; }
.im-dialog .modal-content { height: calc(100vh - 2rem); border: 0; border-radius: 18px; overflow: hidden; background: #f1f5f9; }
.im-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 16px 28px; background: #fff; border-bottom: 1px solid #e2e8f0; flex: none; }
.im-head-l { display: flex; align-items: center; gap: 12px; min-width: 0; }
.im-ic { width: 42px; height: 42px; border-radius: 12px; background: #0f172a; color: #fff; display: grid; place-items: center; flex: none; }
.im-title { font-weight: 700; font-size: 1.2rem; color: #0f172a; } .im-sub { color: #64748b; font-size: .82rem; }
.im-x { width: 38px; height: 38px; border: 1px solid #cbd5e1; border-radius: 10px; background: #fff; display: grid; place-items: center; cursor: pointer; flex: none; } .im-x:hover { background: #f1f5f9; }
.im-dialog .modal-body.im-body { padding: 20px 28px 0; overflow-y: auto; background: #f1f5f9; }

/* the wizard itself: no card chrome, same field look as the Add item window */
.im-dialog .cw-card { background: transparent !important; box-shadow: none !important; border: 0 !important; }
.im-dialog .cw-card > .card-body { padding: 0 !important; }
.im-dialog .cw-card .mf-card { background: #fff; border: 1px solid #e2e8f0 !important; border-radius: 16px !important; padding: 22px 26px !important; box-shadow: 0 1px 2px rgba(15,23,42,.04) !important; margin-bottom: 18px; }
.im-dialog .form-control, .im-dialog .form-select { height: 46px; border-radius: 10px; border-color: #cbd5e1; font-size: 1rem; box-shadow: none; }
.im-dialog textarea.form-control { height: auto; }
.im-dialog .form-control:focus, .im-dialog .form-select:focus { border-color: #0f172a; box-shadow: 0 0 0 3px rgba(15,23,42,.12); }
.im-dialog .form-control[readonly] { background: #f8fafc; }
.im-dialog .form-label, .im-dialog label.form-label { font-size: .74rem; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #64748b; margin-bottom: 6px; }
.im-dialog .input-group > .form-control, .im-dialog .input-group > .btn, .im-dialog .input-group-text { height: 46px; }

/* fields: 3 per row (the Field component defaults to 2); full-width fields (md=12) stay full width */
@media (min-width: 768px) { .im-dialog .cw-card .mf-card .row > .col-md-6 { flex: 0 0 auto; width: 33.3333%; } }
@media (min-width: 768px) and (max-width: 991px) { .im-dialog .cw-card .mf-card .row > .col-md-6 { width: 50%; } }
.im-dialog .cw-card .mf-card .row { --bs-gutter-x: 1.1rem; --bs-gutter-y: .6rem; }
.im-dialog .mf-label { font-size: .74rem; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #64748b; margin-bottom: 6px; }
.im-dialog .mf-wrap .form-control, .im-dialog .mf-wrap .form-select { min-height: 46px; font-size: 1rem; }
.im-dialog .mf-wrap .mf-icon-box { width: 42px; }
.im-dialog .mf-wrap.mf-has-icon .form-control, .im-dialog .mf-wrap.mf-has-icon .form-select { padding-left: 3rem; }

/* stepper as pills */
.im-dialog .cw-card > .card-body > div:first-of-type { background: #fff !important; border: 1px solid #e2e8f0 !important; border-radius: 999px !important; padding: 8px 18px !important; margin-bottom: 18px !important; }

/* footer bar (Back / Next / Save) */
.im-dialog .cw-actions { position: sticky; bottom: 0; z-index: 5; background: #fff; border-top: 1px solid #e2e8f0 !important; margin: 18px -28px 0 !important; padding: 14px 28px !important; }
.im-dialog .cw-actions .btn { height: 46px; border-radius: 10px !important; padding: 0 26px !important; font-size: 1rem; font-weight: 600; }
.im-dialog .cw-actions .cw-main, .im-dialog .cw-actions .cw-save { background: #0f172a !important; color: #fff; box-shadow: none; }
.im-dialog .cw-actions .cw-back { background: #fff !important; color: #334155; border: 1px solid #cbd5e1 !important; }
@media (max-width: 575px) {
  .modal-dialog.im-dialog { width: 100vw; margin: 0; max-width: none; } .im-dialog .modal-content { height: 100vh; border-radius: 0; }
  .im-head { padding: 12px 14px; } .im-dialog .modal-body.im-body { padding: 12px 12px 0; }
  .im-dialog .cw-card .mf-card { padding: 16px !important; } .im-dialog .cw-actions { margin: 14px -12px 0 !important; padding: 12px !important; }
  .im-dialog .cw-actions .btn { padding: 0 16px !important; }
}
`;

export default function CustomerWizardModal({ show, onHide, onDone }) {
  // closing with the X / Esc asks first, so a half-filled form is not lost by a mis-click
  const askClose = async () => {
    const r = await Swal.fire({ title: "Close the registration?", text: "Anything you typed will be lost.", icon: "question", showCancelButton: true, confirmButtonText: "Close", cancelButtonText: "Keep editing", confirmButtonColor: "#0f172a" });
    if (r.isConfirmed) onHide?.();
  };
  return (
    <Modal show={show} onHide={askClose} size="xl" centered scrollable backdrop="static" enforceFocus={false} dialogClassName="im-dialog" backdropClassName="im-blur">
      <style>{CW_CSS}</style>
      <div className="im-head">
        <div className="im-head-l">
          <span className="im-ic"><Icon icon="mdi:account-plus-outline" width="22" height="22" /></span>
          <div><div className="im-title">Customer Registration</div><div className="im-sub">Add the customer and vehicle, then start the job or book an appointment</div></div>
        </div>
        <button type="button" className="im-x" onClick={askClose} aria-label="Close"><Icon icon="mdi:close" width="20" height="20" /></button>
      </div>
      <Modal.Body className="im-body">
        {show && <CustomerWizard showHeader={false} onDone={(result) => { onDone?.(result); onHide?.(); }} />}
      </Modal.Body>
    </Modal>
  );
}