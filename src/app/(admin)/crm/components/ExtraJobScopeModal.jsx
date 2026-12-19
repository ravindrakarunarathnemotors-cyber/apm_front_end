"use client";

import { useRef, useState } from "react";
import { Modal, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import { useGetExtraScopesQuery } from "./extraScopeApi";
import InvoiceItemsPanel from "./InvoiceItemsPanel";
import { useNotifyInventoryMutation } from "./invoiceEditApi";

// Extra Job Scope: only the items of the job invoice (repairs, inventory items): see what is on the invoice, change a quantity, add new ones.
// A repair is a line of the invoice; an inventory item is an order for Inventory & Spare Parts.
// (The old Extra Job Scope window with root causes, evidence, estimate and customer confirmation is kept as ExtraJobScopeModal.full.jsx in the delivery.)
// When spare parts were changed here and Inventory was not told with the "Notify Inventory" button, it is told automatically when the window is closed.
// Props: jobId, onHide
export default function ExtraJobScopeModal({ jobId, onHide }) {
  const { data, isLoading, isFetching: jobFetching, isError, refetch: refetchJob } = useGetExtraScopesQuery(jobId, { refetchOnMountOrArgChange: true, keepUnusedDataFor: 0 });   // every opening loads from the server
  const [refreshKey, setRefreshKey] = useState(0);
  const [panelBusy, setPanelBusy] = useState(false);
  const refresh = () => { refetchJob(); setRefreshKey((k) => k + 1); };
  const busy = jobFetching || panelBusy;
  const job = data?.job;
  const pend = useRef(0);
  const [notifyInv] = useNotifyInventoryMutation();
  const close = () => { if (pend.current > 0 && job?.id) { pend.current = 0; notifyInv({ jobId: job.id }); } onHide(); };   // sent in the background: the window closes at once
  return (
    <Modal show onHide={close} size="xl" centered scrollable fullscreen="xl-down" backdrop="static" enforceFocus={false} dialogClassName="xs-modal" backdropClassName="xs-blur">
      <style>{`
        .modal-backdrop.xs-blur { background: rgba(15,23,42,.45); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); } .modal-backdrop.xs-blur.show { opacity: 1; }
        @media (min-width: 992px) { .modal-dialog.xs-modal { --bs-modal-width: 1060px; } }
        .xs-modal .modal-content { border: 0; border-radius: 18px; overflow: hidden; background: #f1f5f9; font-family: Inter, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #0f172a; }
        @media (max-width: 1199.98px) { .xs-modal .modal-content { border-radius: 0; } }
        .xs-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 16px 24px; background: #fff; border-bottom: 1px solid #e2e8f0; }
        .xs-head-l { display: flex; align-items: center; gap: 12px; min-width: 0; } .xs-ic { width: 42px; height: 42px; border-radius: 12px; background: #0f172a; color: #fff; display: grid; place-items: center; flex: none; }
        .xs-title { font-weight: 700; font-size: 1.15rem; line-height: 1.2; } .xs-sub { color: #64748b; font-size: .84rem; display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: center; }
        .xs-plate { border: 1px solid #0f172a; border-radius: 6px; padding: 0 7px; font-weight: 700; color: #0f172a; font-size: .8rem; }
        .xs-x { width: 38px; height: 38px; border: 1px solid #cbd5e1; border-radius: 10px; background: #fff; display: grid; place-items: center; cursor: pointer; flex: none; } .xs-x:hover { background: #f1f5f9; }
        .xs-rf { height: 38px; padding: 0 14px; border: 1px solid #cbd5e1; border-radius: 10px; background: #fff; display: inline-flex; align-items: center; gap: 6px; font-weight: 600; color: #0f172a; } .xs-rf:hover:not(:disabled) { background: #f1f5f9; } .xs-rf:disabled { opacity: .7; }
        .xs-modal .modal-body { padding: 20px 24px; }
        .xs-foot { display: flex; justify-content: flex-end; padding: 12px 24px; background: #fff; border-top: 1px solid #e2e8f0; }
        .xs-close { height: 40px; padding: 0 22px; border: 1px solid #cbd5e1; border-radius: 10px; background: #fff; font-weight: 600; color: #0f172a; } .xs-close:hover { background: #f1f5f9; }
      `}</style>
      <div className="xs-head">
        <div className="xs-head-l">
          <span className="xs-ic"><Icon icon="mdi:playlist-plus" width="22" height="22" /></span>
          <div style={{ minWidth: 0 }}>
            <div className="xs-title">Extra Job Scope</div>
            <div className="xs-sub">{job ? <><b style={{ color: "#0f172a" }}>{job.jobNo}</b>{job.regNo && <span className="xs-plate">{job.regNo}</span>}<span>{job.customerName}</span></> : "Loading..."}</div>
          </div>
        </div>
        <div className="d-flex align-items-center gap-2">
          <button type="button" className="xs-rf" onClick={refresh} disabled={busy} title="Load the latest data from the server">{busy ? <Spinner size="sm" /> : <Icon icon="mdi:refresh" width="18" height="18" />}<span>Refresh</span></button>
          <button type="button" className="xs-x" onClick={close} aria-label="Close"><Icon icon="mdi:close" width="20" height="20" /></button>
        </div>
      </div>
      <Modal.Body>
        {isLoading && <div className="text-center p-4"><Spinner /></div>}
        {isError && <div className="text-danger">Could not load the job.</div>}
        {job && <InvoiceItemsPanel jobId={job.id} refreshKey={refreshKey} onFetching={setPanelBusy} onPendingChange={(n) => { pend.current = n; }} />}
      </Modal.Body>
      <div className="xs-foot"><button type="button" className="xs-close" onClick={close}>Close</button></div>
    </Modal>
  );
}