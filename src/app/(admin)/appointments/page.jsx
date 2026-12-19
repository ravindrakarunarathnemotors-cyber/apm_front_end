"use client";

// Jobs Dashboard > "Appointments" tab   ->   src\app\(admin)\appointments\page.jsx   (route /appointments)
// Appointments created in the CRM wait here until "Create job" starts the job. The whole dashboard is AppointmentsDashboard.
import { Icon } from "@iconify/react";
import JobsTabs from "../crm/components/JobsTabs";                             // src/app/(admin)/crm/components/JobsTabs.jsx
import AppointmentsDashboard from "../crm/components/AppointmentsDashboard";   // src/app/(admin)/crm/components/AppointmentsDashboard.jsx

export default function AppointmentsPage() {
  return (
    <>
      <style>{`
        .apg-head { padding: 4px 0 2px; }
        .apg-ic { width: 44px; height: 44px; border-radius: 12px; background: #fff; border: 1px solid #e5e7eb; color: #c8102e; box-shadow: 0 1px 2px rgba(16,24,40,.05); }
        .apg-title { font-size: 1.4rem; font-weight: 700; color: #111827; letter-spacing: -.01em; margin: 0; }
        @media (max-width: 767.98px) { .apg-title { font-size: 1.2rem; } .apg-ic { width: 38px; height: 38px; } }
      `}</style>
      <div className="apg-head d-flex align-items-center gap-3 mb-3">
        <span className="apg-ic d-inline-flex align-items-center justify-content-center flex-shrink-0"><Icon icon="mdi:calendar-clock" width="26" height="26" /></span>
        <div>
          <h4 className="apg-title">Appointments</h4>
          <small className="text-muted">Booked in the CRM · confirm, reschedule and create the job when the vehicle arrives · refreshes every 30 seconds</small>
        </div>
      </div>
      <JobsTabs />
      <AppointmentsDashboard />
    </>
  );
}