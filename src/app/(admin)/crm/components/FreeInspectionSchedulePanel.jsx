"use client";

import { useMemo, useState } from "react";
import { Badge, Button, Form, FormControl, FormSelect, InputGroup, Modal, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import { useGetScheduledFreeInspectionsQuery } from "./freeInspectionApi";

// Job Dashboard: the free inspections the customers agreed to (Free Inspection Schedule stage, Mechanical and Wash).
// A button on the dashboard opens a window with the full details (read only). Refreshes every minute.
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const dayLabel = (iso) => {
  if (iso === addDays(0)) return "Today";
  if (iso === addDays(1)) return "Tomorrow";
  return new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short", year: "numeric" });
};
const hm = (t) => {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
};
const fmt = (v) => (v ? new Date(v).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "");
const digits = (n) => String(n || "").replace(/[^\d]/g, "");
const waNumber = (n) => { const d = digits(n); return d.startsWith("0") ? `94${d.slice(1)}` : d; }; // 07x… -> 947x… (Sri Lanka)

function Fact({ icon, label, children }) {
  if (!children) return null;
  return (
    <div className="fis-fact">
      <Icon icon={icon} width="15" height="15" className="text-muted flex-shrink-0" />
      <span className="text-muted">{label}</span>
      <span className="fw-semibold text-break">{children}</span>
    </div>
  );
}

export default function FreeInspectionSchedulePanel() {
  const { data = [], isLoading, isError } = useGetScheduledFreeInspectionsQuery(60, { pollingInterval: 60000, refetchOnMountOrArgChange: true });
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("");
  const [range, setRange] = useState("ALL"); // ALL | TODAY | TOMORROW | WEEK

  const today = addDays(0), tomorrow = addDays(1), weekEnd = addDays(6);
  const todayCount = data.filter((x) => x.schedDate === today).length;
  const tomorrowCount = data.filter((x) => x.schedDate === tomorrow).length;
  const weekCount = data.filter((x) => x.schedDate <= weekEnd).length;
  const depts = useMemo(() => [...new Set(data.map((x) => x.scheduleDepartment).filter(Boolean))].sort(), [data]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase().replace(/[\s-]/g, "");
    return data.filter((x) => {
      if (dept && x.scheduleDepartment !== dept) return false;
      if (range === "TODAY" && x.schedDate !== today) return false;
      if (range === "TOMORROW" && x.schedDate !== tomorrow) return false;
      if (range === "WEEK" && x.schedDate > weekEnd) return false;
      if (!s) return true;
      return [x.regNo, x.customerName, x.jobNo, x.contactNumber, x.consultantName, x.salesOfficer].some((v) => String(v ?? "").toLowerCase().replace(/[\s-]/g, "").includes(s));
    });
  }, [data, q, dept, range, today, tomorrow, weekEnd]);

  const groups = useMemo(() => {
    const m = new Map();
    filtered.forEach((x) => { if (!m.has(x.schedDate)) m.set(x.schedDate, []); m.get(x.schedDate).push(x); });
    return [...m.entries()];
  }, [filtered]);

  const tiles = [
    ["ALL", "All scheduled", data.length, "#111827"],
    ["TODAY", "Today", todayCount, "#c8102e"],
    ["TOMORROW", "Tomorrow", tomorrowCount, "#d97706"],
    ["WEEK", "Next 7 days", weekCount, "#2563eb"],
  ];

  return (
    <>
      <style>{`
        .fis-tile { flex: 1 1 0; min-width: 0; text-align: left; border: 1px solid #e5e7eb; background: #fff; border-radius: 12px; padding: 10px 12px; border-left: 4px solid var(--k); cursor: pointer; transition: background .15s, box-shadow .15s; }
        .fis-tile:hover { background: #f3f4f6; }
        .fis-tile.on { background: color-mix(in srgb, var(--k) 8%, white); box-shadow: 0 0 0 1.5px var(--k); }
        .fis-tile b { display: block; font-size: 1.4rem; line-height: 1.1; color: #111827; }
        .fis-tile span { font-size: .75rem; color: #6b7280; }
        .fis-day { position: sticky; top: 0; z-index: 3; background: #f9fafb; border-top: 1px solid #e5e7eb; border-bottom: 1px solid #e5e7eb; margin: 14px -1rem 8px; padding: 6px 1rem; font-weight: 700; font-size: .8rem; letter-spacing: .03em; text-transform: uppercase; color: #374151; display: flex; align-items: center; gap: 8px; }
        .fis-card { border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px; margin-bottom: 8px; background: #fff; display: grid; grid-template-columns: 92px minmax(0, 1fr) auto; gap: 12px; align-items: start; }
        .fis-card.today { border-left: 4px solid #c8102e; }
        .fis-time { background: #111827; color: #fff; border-radius: 10px; text-align: center; padding: 8px 4px; font-weight: 700; line-height: 1.15; }
        .fis-time small { display: block; font-weight: 500; opacity: .75; font-size: .68rem; }
        .fis-reg { background: #facc15; border: 2px solid #111; border-radius: 6px; padding: 0 8px; font-weight: 800; letter-spacing: .06em; font-size: .85rem; white-space: nowrap; }
        .fis-facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 4px 16px; margin-top: 8px; font-size: .82rem; }
        .fis-fact { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
        .fis-matter { margin-top: 8px; padding: 6px 10px; background: #f9fafb; border-left: 3px solid #d1d5db; border-radius: 6px; font-size: .82rem; font-style: italic; color: #374151; }
        .fis-act { width: 40px; height: 40px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; color: #fff !important; text-decoration: none; }
        @media (max-width: 575.98px) {
          .fis-card { grid-template-columns: 1fr; }
          .fis-time { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 6px; }
          .fis-time small { display: inline; }
          .fis-actions { justify-content: flex-start !important; }
        }
      `}</style>

      <button type="button" className="btn da-tile w-100 d-flex align-items-center gap-2 text-start px-3" style={{ minHeight: 56 }} onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Icon icon="mdi:calendar-check-outline" width="22" height="22" className="da-tile-icon" />
        <span className="fw-semibold">Scheduled Free Inspections</span>
        <Badge bg="dark" pill>{data.length}</Badge>
        {todayCount > 0 && <Badge bg="danger" pill>{todayCount} today</Badge>}
        <Icon icon="mdi:open-in-new" width="18" height="18" className="ms-auto text-muted" />
      </button>

      <Modal show={open} onHide={() => setOpen(false)} size="xl" centered scrollable fullscreen="sm-down">
        <Modal.Header closeButton style={{ borderBottom: "3px solid #c8102e" }}>
          <Modal.Title as="h5" className="d-flex align-items-center gap-2">
            <Icon icon="mdi:calendar-check-outline" width="24" height="24" style={{ color: "#c8102e" }} /> Scheduled Free Inspections
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="px-3 pt-3">
          {/* summary tiles (tap = filter) */}
          <div className="d-flex gap-2 flex-wrap flex-md-nowrap mb-3">
            {tiles.map(([k, l, n, c]) => (
              <button key={k} type="button" className={`fis-tile ${range === k ? "on" : ""}`} style={{ "--k": c, flexBasis: "calc(50% - 8px)" }} onClick={() => setRange(k)}>
                <b>{n}</b><span>{l}</span>
              </button>
            ))}
          </div>
          {/* search + department */}
          <div className="d-flex gap-2 flex-wrap mb-1">
            <InputGroup style={{ flex: "1 1 260px" }}>
              <InputGroup.Text><Icon icon="mdi:magnify" width="18" height="18" /></InputGroup.Text>
              <FormControl placeholder="Search plate, customer, job no, phone, consultant…" value={q} onChange={(e) => setQ(e.target.value)} />
            </InputGroup>
            <FormSelect style={{ flex: "0 1 220px" }} value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Inspection department">
              <option value="">All departments</option>
              {depts.map((d) => <option key={d} value={d}>{d}</option>)}
            </FormSelect>
            {(q || dept || range !== "ALL") && <Button variant="link" onClick={() => { setQ(""); setDept(""); setRange("ALL"); }}>Clear</Button>}
          </div>

          {isLoading && <div className="text-center py-4"><Spinner animation="border" size="sm" /></div>}
          {isError && <div className="text-danger small py-2">Could not load the scheduled free inspections.</div>}
          {!isLoading && !isError && filtered.length === 0 && (
            <div className="text-center text-muted py-5">
              <Icon icon="mdi:calendar-blank-outline" width="40" height="40" />
              <div className="fw-semibold mt-1">{data.length === 0 ? "No free inspections scheduled." : "Nothing matches your filters."}</div>
            </div>
          )}

          {groups.map(([day, rows]) => (
            <div key={day}>
              <div className="fis-day">
                <Icon icon="mdi:calendar" width="16" height="16" /> {dayLabel(day)} <Badge bg={day === today ? "danger" : "secondary"} pill>{rows.length}</Badge>
              </div>
              {rows.map((x) => {
                const tel = digits(x.contactNumber);
                return (
                  <div key={x.jobId} className={`fis-card ${day === today ? "today" : ""}`}>
                    <div className="fis-time">{hm(x.schedTime) || "—"}<small>{x.scheduleDepartment || ""}</small></div>
                    <div style={{ minWidth: 0 }}>
                      <div className="d-flex flex-wrap align-items-center gap-2">
                        <span className="fis-reg">{x.regNo}</span>
                        <span className="fw-bold text-break">{x.customerName}</span>
                        <Badge bg="light" text="dark" className="border">{x.jobNo}</Badge>
                      </div>
                      <div className="fis-facts">
                        <Fact icon="mdi:phone-outline" label="Phone">{x.contactNumber}</Fact>
                        <Fact icon="mdi:source-branch" label="Booked from">{x.fromDepartment}</Fact>
                        <Fact icon="mdi:domain" label="Inspection at">{x.scheduleDepartment}</Fact>
                        <Fact icon="mdi:account-tie-outline" label="Consultant">{x.consultantName}{x.consultantMobile ? ` · ${x.consultantMobile}` : ""}</Fact>
                        <Fact icon="mdi:handshake-outline" label="Sales officer">{x.salesOfficer}</Fact>
                        <Fact icon="mdi:draw-pen" label="Agreed by">{x.signedByName}</Fact>
                        <Fact icon="mdi:clock-check-outline" label="Booked on">{fmt(x.bookedAt)}</Fact>
                        <Fact icon="mdi:briefcase-clock-outline" label="Job created">{fmt(x.jobCreatedAt)}</Fact>
                      </div>
                      {x.customerMatter && <div className="fis-matter">“{x.customerMatter}”</div>}
                    </div>
                    <div className="fis-actions d-flex gap-2 justify-content-end">
                      {tel && <a className="fis-act" style={{ background: "#111827" }} href={`tel:${tel}`} aria-label={`Call ${x.customerName}`} title="Call"><Icon icon="mdi:phone" width="20" height="20" /></a>}
                      {tel && <a className="fis-act" style={{ background: "#16a34a" }} href={`https://wa.me/${waNumber(x.contactNumber)}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${x.customerName}`} title="WhatsApp"><Icon icon="mdi:whatsapp" width="20" height="20" /></a>}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </Modal.Body>
        <Modal.Footer className="justify-content-between">
          <small className="text-muted">Showing {filtered.length} of {data.length} · refreshes every minute</small>
          <Button variant="outline-secondary" onClick={() => setOpen(false)}>Close</Button>
        </Modal.Footer>
      </Modal>
    </>
  );
}