"use client";

import { Dropdown, OverlayTrigger, Tooltip } from "react-bootstrap";
import { Icon } from "@iconify/react";

// "Reports" column of the job lists: one small button for each report that exists for the job.
//   Inspection Sheet · Estimate (before / after the customer confirmation) · Spare parts report (parts the customer provides) · Invoice · Scanner report
// A job made by a department transfer also lists the reports of the job it came from (rep.linked), under a "From JOB-xxxx" label.
// Props: rep (the entry of /job_reports/job-reports for this job), onSheet(), onInvoice()
// The estimate / parts report pages are the public website pages (/estimate/<token>, /parts-report/<token>); ?p= tells the page where the backend routes are mounted.
const APPROVAL_PATH = process.env.NEXT_PUBLIC_APPROVAL_API_PATH ?? "/customer_approval";
const open = (url) => window.open(url, "_blank", "noopener,noreferrer");

const INV = { PAID: ["Paid", "#15803d"], PARTIAL: ["Part paid", "#b45309"], UNPAID: ["Unpaid", "#b91c1c"], CANCELLED: ["Cancelled", "#64748b"] };

// icon + short name (the status, when there is one, in a lighter text; the tooltip repeats it). `dot` = small status colour on the corner, `count` = number badge.
function Chip({ icon, label, sub, dot, count, onClick, id }) {
  const text = sub ? `${label} · ${sub}` : label;
  return (
    <OverlayTrigger placement="top" overlay={<Tooltip id={`jr-tip-${id}`}>{text}</Tooltip>}>
      <button type="button" className="jr-chip" onClick={onClick} aria-label={text}>
        <Icon icon={icon} width="16" height="16" className="flex-shrink-0" />
        <span className="jr-lbl">{label}{sub && <small>{sub}</small>}</span>
        {dot && <span className="jr-dot" style={{ background: dot }} />}
        {count > 1 && <span className="jr-cnt">{count}</span>}
      </button>
    </OverlayTrigger>
  );
}

// the chips of ONE job's reports (own, or those of the job it was transferred from)
function chipsOf(rep, k, onSheet, onInvoice) {
  const items = [];
  if (rep?.sheet) items.push(<Chip key={`${k}sheet`} id={`${k}sheet`} icon="mdi:clipboard-list-outline" label="Inspection sheet" onClick={() => onSheet?.(rep.jobId)} />);
  if (rep?.estimateBefore) items.push(<Chip key={`${k}eb`} icon="mdi:file-document-outline" label="Estimate" sub="before" id={`${k}eb`} onClick={() => open(`/estimate/${rep.estimateBefore}?p=${APPROVAL_PATH}`)} />);
  if (rep?.estimateApproved) items.push(<Chip key={`${k}ea`} icon="mdi:file-check-outline" label="Estimate" sub="approved" dot="#15803d" id={`${k}ea`} onClick={() => open(`/estimate/${rep.estimateApproved}?p=${APPROVAL_PATH}`)} />);
  if (rep?.clientPartsToken) items.push(<Chip key={`${k}cp`} icon="mdi:cog-outline" label="Spare parts" sub="customer" id={`${k}cp`} onClick={() => open(`/spare-parts/${rep.clientPartsToken}?p=${APPROVAL_PATH}`)} />);
  if (rep?.invoice) {
    const [t, c] = INV[rep.invoice.status] || [rep.invoice.status, "#475569"];
    items.push(<Chip key={`${k}inv`} icon="mdi:receipt-text-outline" label="Invoice" sub={t} dot={c} id={`${k}inv`} onClick={() => onInvoice?.(rep.jobId)} />);
  }
  const scan = rep?.scanner || [];
  if (scan.length === 1) items.push(<Chip key={`${k}sc`} icon="mdi:file-search-outline" label="Scanner report" id={`${k}sc`} onClick={() => open(scan[0].url)} />);
  if (scan.length > 1) {
    items.push(
      <Dropdown key={`${k}sc`} align="start">
        <OverlayTrigger placement="top" overlay={<Tooltip id={`jr-tip-${k}sc`}>{`Scanner report · ${scan.length} files`}</Tooltip>}>
          <Dropdown.Toggle as="button" type="button" className="jr-chip" id={`scan-${k}-${scan[0].id}`} aria-label="Scanner report">
            <Icon icon="mdi:file-search-outline" width="16" height="16" className="flex-shrink-0" /><span className="jr-lbl">Scanner report<small>{scan.length} files</small></span>
          </Dropdown.Toggle>
        </OverlayTrigger>
        <Dropdown.Menu popperConfig={{ strategy: "fixed" }} style={{ maxWidth: 300 }}>
          {scan.map((f) => <Dropdown.Item key={f.id} onClick={() => open(f.url)} className="text-truncate"><Icon icon="mdi:file-outline" width="16" height="16" /> {f.name}</Dropdown.Item>)}
        </Dropdown.Menu>
      </Dropdown>
    );
  }
  return items;
}

// onSheet(jobId) / onInvoice(jobId): the id is the job the report belongs to (a transferred job also shows the reports of its source job)
export default function JobReportsCell({ rep, onSheet, onInvoice }) {
  const items = chipsOf(rep, "o", onSheet, onInvoice);
  const linked = (rep?.linked || []).map((l, i) => ({ l, items: chipsOf(l, `l${i}`, onSheet, onInvoice) })).filter((g) => g.items.length > 0);
  return (
    <>
      <style>{`
        .jr-list { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
        .jr-chip { position: relative; display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 9px 0 7px; border: 1px solid #d1d5db; border-radius: 8px; white-space: nowrap; font-size: .78rem; font-weight: 600; background: #fff; color: #334155; }
        .jr-chip::after { display: none !important; }
        .jr-chip:hover { background: #f1f5f9; border-color: #94a3b8; color: #0f172a; }
        .jr-lbl small { font-weight: 500; color: #64748b; margin-left: 5px; }
        .jr-dot { position: absolute; top: -3px; right: -3px; width: 10px; height: 10px; border-radius: 50%; border: 2px solid #fff; }
        .jr-cnt { position: absolute; bottom: -4px; right: -4px; min-width: 15px; height: 15px; padding: 0 3px; border-radius: 8px; background: #111827; color: #fff; font-size: .6rem; font-weight: 700; line-height: 15px; text-align: center; }
        .jr-from { width: 100%; margin-top: 4px; padding-top: 5px; border-top: 1px dashed #d1d5db; font-size: .62rem; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: #6b7280; }
      `}</style>
      {items.length === 0 && linked.length === 0 ? <span className="small text-muted">—</span> : (
        <div className="jr-list">
          {items}
          {linked.map((g, i) => (
            <div key={`g${i}`} className="jr-list w-100">
              <div className="jr-from">From {g.l.jobNo}{g.l.department ? ` · ${g.l.department}` : ""}</div>
              {g.items}
            </div>
          ))}
        </div>
      )}
    </>
  );
}