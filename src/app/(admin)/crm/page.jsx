"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "react-bootstrap";
import { Icon } from "@iconify/react";
import { useGetConsultantsQuery } from "@/store/features/apiSlice";
import CustomerWizardModal from "./components/CustomerWizardModal";
import CustomersTable from "./components/CustomersTable";

// Where a consultant goes when he / she closes the Customer Registration window (the Jobs Dashboard page of the app)
const JOBS_DASHBOARD_URL = "/job-dashboard";

// The CRM page uses the same look as the Job Dashboard: white surfaces, slate text, 1px grey borders, light-grey table header, dark buttons.
const CrmPage = () => {
  const [showForm, setShowForm] = useState(false);
  const router = useRouter();
  const [reload, setReload] = useState(0); // bumped after a customer is saved, so the list reloads
  const [formKey, setFormKey] = useState(0); // consultant: bumped to start a fresh (empty) form

  // A vehicle consultant (the logged-in user is in the consultants list: role 2) does not get the customers table:
  // the Customer Registration window stays open and the form is reset after every save.
  const { data: consultants, isLoading: checking } = useGetConsultantsQuery(undefined, { refetchOnMountOrArgChange: true });
  const isConsultant = Boolean(consultants?.some((c) => c.isMe));

  return (
    <div className="crm-page">
      <style>{`
        .crm-title { font-size: 1.4rem; font-weight: 700; color: #111827; letter-spacing: -.01em; line-height: 1.2; }
        .crm-sub { color: #6b7280; font-size: .85rem; }
        .crm-head-ic { width: 44px; height: 44px; border-radius: 12px; background: #fff; border: 1px solid #e5e7eb; color: #111827; box-shadow: 0 1px 2px rgba(16,24,40,.05); display: inline-flex; align-items: center; justify-content: center; flex: none; }
        .crm-add { min-height: 46px; padding: 0 20px; border-radius: 12px; background: #111827; color: #fff; border: 1px solid #111827; font-weight: 600; box-shadow: 0 1px 2px rgba(16,24,40,.1); display: inline-flex; align-items: center; gap: 8px; white-space: nowrap; transition: background .15s; }
        .crm-add:hover, .crm-add:focus { background: #1f2937; color: #fff; border-color: #1f2937; }
      `}</style>

      {/* Header: icon chip + title on the left, the Add button on the right */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
        <div className="d-flex align-items-center gap-3">
          <span className="crm-head-ic"><Icon icon="mdi:account-group-outline" width="24" height="24" /></span>
          <div>
            <div className="crm-title">CRM</div>
            <div className="crm-sub">Registered customers, new jobs and appointments</div>
          </div>
        </div>
        {!isConsultant && !checking && (
          <Button className="crm-add" onClick={() => setShowForm(true)} aria-haspopup="dialog">
            <Icon icon="mdi:account-plus-outline" width="20" height="20" />
            <span className="d-none d-sm-inline">Add Customer / Create Job</span>
            <span className="d-sm-none">Add Customer</span>
          </Button>
        )}
      </div>

      {checking ? null : isConsultant ? (
        // consultant: the registration window is open (closing it goes to the Jobs Dashboard; after a save the form is reset); no customers table
        <CustomerWizardModal key={formKey} show onHide={() => router.push(JOBS_DASHBOARD_URL)} onDone={() => setFormKey((n) => n + 1)} />
      ) : (
        <>
          {/* Customer Registration opens in a pop-up; the form is mounted only while it is open, so it starts fresh every time */}
          <CustomerWizardModal show={showForm} onHide={() => setShowForm(false)} onDone={() => setReload((n) => n + 1)} />

          {/* The registered customers */}
          <CustomersTable key={reload} />
        </>
      )}
    </div>
  );
};

export default CrmPage;