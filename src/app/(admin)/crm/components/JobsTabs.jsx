"use client";

import { useMemo } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@iconify/react";
import { useGetDepartmentsQuery } from "@/store/features/apiSlice";
import { useGetJobsSummaryQuery } from "./jobsPageApi";
import { useGetScheduledFreeInspectionsQuery } from "./freeInspectionApi";
import { useGetAppointmentsQuery } from "./appointmentApi";   // appointments waiting for a job

// Tab bar shared by the Jobs Dashboard (ALL) and every department page. Each tab is a link to that page.
// Each tab shows the number of jobs still in progress (a calm grey count, no blinking).
// `match` = department.name in the database (used to count the jobs). ALL counts every job.
export const JOB_TABS = [
  { href: "/job-dashboard", label: "ALL", match: null, icon: "mdi:view-dashboard-outline", color: "#475569" },
  { href: "/mechanical", label: "Mechanical", match: "mechanical", icon: "mdi:engine-outline", color: "#2563eb" },
  { href: "/wash", label: "Wash", match: "wash", icon: "mdi:car-wash", color: "#0891b2" },
  { href: "/detailing", label: "Detailing", match: "detailing", icon: "mdi:auto-fix", color: "#7c3aed" },
  { href: "/accident-repair", label: "Accident Repairs", match: "accident repair", icon: "mdi:car-emergency", color: "#dc2626" },
  { href: "/tyre-center", label: "Tyre Center", match: "tyre center", icon: "mdi:tire", color: "#d97706" },
];
// Extra tab (not a department): the scheduled free inspections. Its number = how many are scheduled.
const FREE_TAB = { href: "/free-inspections", label: "Free Inspections", match: null, key: "fi", icon: "mdi:calendar-check-outline", color: "#c8102e" };

// Extra tab (not a department): the appointments created in the CRM that still wait for a job. Its number = how many are waiting. Shown right after ALL.
const APPT_TAB = { href: "/appointments", label: "Appointments", match: null, key: "ap", icon: "mdi:calendar-clock", color: "#c8102e" };

const SHORT = { "Accident Repairs": "Accident", "Tyre Center": "Tyre", "Free Inspections": "Free Insp.", Appointments: "Appts" }; // shorter labels on a phone

const CSS = `
.jt-nav { border-bottom: 1px solid #e5e7eb; background: #fff; border-radius: 12px 12px 0 0; padding: 0 8px; }
.jt-list { display: flex; flex-wrap: nowrap; gap: 4px; overflow-x: auto; scrollbar-width: none; -webkit-overflow-scrolling: touch; margin: 0; padding: 0; list-style: none; }
.jt-list::-webkit-scrollbar { display: none; }
.jt-list .nav-item { flex: 0 0 auto; }
.jt-link { display: inline-flex; align-items: center; gap: 8px; padding: 14px 14px; font-size: .92rem; font-weight: 500; color: #6b7280 !important; background: transparent !important; border: 0 !important; border-bottom: 2px solid transparent !important; border-radius: 0 !important; margin-bottom: -1px; white-space: nowrap; text-decoration: none; transition: color .15s, border-color .15s; }
.jt-link:hover, .jt-link:focus { color: #111827 !important; background: #f3f4f6 !important; border-bottom-color: #d1d5db !important; }
.jt-link:hover .jt-ico { color: #4b5563; }
.jt-link.on:hover .jt-ico { color: #c8102e; }
.jt-link.on:hover { border-bottom-color: #c8102e !important; }
.jt-link.on { color: #111827 !important; font-weight: 600; border-bottom-color: #c8102e !important; }
.jt-link .jt-ico { color: #9ca3af; }
.jt-link.on .jt-ico { color: #c8102e; }
.jt-count { min-width: 24px; height: 22px; padding: 0 7px; font-size: .75rem; font-weight: 600; background: #f3f4f6; color: #4b5563; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center; }
.jt-link.on .jt-count { background: #111827; color: #fff; }
@media (max-width: 767.98px) { .jt-link { padding: 12px 10px; font-size: .85rem; gap: 6px; min-height: 46px; } .jt-link .jt-ico { width: 18px; height: 18px; } }
`;

function Count({ value, unit = "job in progress" }) {
  return <span className="jt-count" title={unit === "appointment" ? `${value} appointment${value === 1 ? "" : "s"} waiting` : `${value} job${value === 1 ? "" : "s"} in progress`}>{value}</span>;
}

export default function JobsTabs() {
  const pathname = usePathname() || "";
  // counts only (GET /jobs/summary), refreshed every 30 seconds
  const { data: summary } = useGetJobsSummaryQuery(undefined, { pollingInterval: 30000 });

  // any other active department (added later in the department master) also gets its own tab, so no tab goes missing
  const { data: depts = [] } = useGetDepartmentsQuery();
  const tabs = useMemo(() => {
    const known = new Set(JOB_TABS.map((t) => t.match).filter(Boolean));
    const extra = (Array.isArray(depts) ? depts : [])
      .filter((d) => d?.name && !known.has(String(d.name).trim().toLowerCase()) && d.isActive !== false && d.is_active !== false)
      .map((d) => ({
        href: `/${String(d.name).trim().toLowerCase().replace(/\s+/g, "-")}`,
        label: d.name, match: String(d.name).trim().toLowerCase(), icon: "mdi:domain", color: "#0f766e",
      }));
    const [all, ...rest] = JOB_TABS;
    return [all, APPT_TAB, ...rest, ...extra, FREE_TAB];
  }, [depts]);

  const { data: freeList } = useGetScheduledFreeInspectionsQuery(60, { pollingInterval: 60000 });
  const freeCount = Array.isArray(freeList) ? freeList.length : 0;
  const { data: appts } = useGetAppointmentsQuery({ status: "PENDING" }, { pollingInterval: 30000 });
  const apptCount = appts?.counts?.pending ?? 0;
  const counts = useMemo(() => {
    const deps = summary?.departments ?? [];
    return tabs.map((t) => (t.key === "fi" ? freeCount : t.key === "ap" ? apptCount : t.match ? (deps.find((d) => (d.name || "").toLowerCase() === t.match)?.active ?? 0) : (summary?.active ?? 0)));
  }, [summary, tabs, freeCount, apptCount]);

  return (
    <nav className="jt-nav mb-3" aria-label="Departments">
      <style>{CSS}</style>
      <ul className="jt-list nav">
        {tabs.map((t, i) => {
          const active = pathname === t.href || pathname.startsWith(`${t.href}/`);
          return (
            <li className="nav-item" key={t.href}>
              <Link href={t.href} className={`jt-link nav-link ${active ? "on" : ""}`} aria-current={active ? "page" : undefined}>
                <Icon icon={t.icon} width="20" height="20" className="jt-ico" />
                <span className="d-none d-md-inline">{t.label}</span>
                <span className="d-md-none">{SHORT[t.label] || t.label}</span>
                <Count value={counts[i]} unit={t.key === "ap" ? "appointment" : undefined} />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}