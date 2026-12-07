"use client";

// Operations > "Repair Types"   ->   src\app\(admin)\repair-types\page.jsx   (route /repair-types)
// Set up what each department repairs and the labour price of each job:  1) pick a department  2) add its parent types and the repair types (with labour price).
// Saved in the same tables as "Manage lists" of the complaint window (the same screen the Jobs Dashboard "Repair Type" button opens).
// The editor is RepairTypeManager.jsx (same folder).
import { useEffect, useMemo, useState } from "react";
import { Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import { useGetDepartmentsQuery } from "@/store/features/apiSlice";
import RepairTypeManager from "./RepairTypeManager";                          // src/app/(admin)/repair-types/RepairTypeManager.jsx
import { getDepartmentUi } from "../crm/components/departmentConfig";     // src/app/(admin)/crm/components/departmentConfig.js
import { usePermissions } from "../crm/components/permissionsApi";        // src/app/(admin)/crm/components/permissionsApi.js

const KEY = "repair-types:department";
const remembered = () => { try { return localStorage.getItem(KEY) || ""; } catch (e) { return ""; } };

export default function RepairTypesPage() {
  const { can } = usePermissions();
  const { data: departments = [], isLoading } = useGetDepartmentsQuery();
  const [departmentId, setDepartmentId] = useState("");
  const [query, setQuery] = useState("");
  const dept = useMemo(() => departments.find((d) => String(d.id) === String(departmentId)), [departments, departmentId]);
  const ui = getDepartmentUi(dept?.name);

  // open the department used last time (or the first one), so the person starts working at once
  useEffect(() => {
    if (departmentId || !departments.length) return;
    const last = remembered();
    setDepartmentId(String((departments.find((d) => String(d.id) === last) || departments[0]).id));
  }, [departments, departmentId]);
  const pick = (id) => { setDepartmentId(String(id)); setQuery(""); try { localStorage.setItem(KEY, String(id)); } catch (e) { /* no storage */ } };

  if (!can("repairtype.manage")) {
    return (
      <div className="text-center text-muted py-5">
        <Icon icon="mdi:lock-outline" width="44" height="44" />
        <div className="mt-2 fw-semibold">You do not have access to Repair Types</div>
      </div>
    );
  }

  return (
    <div className="rt-page">
      <style>{`
        .rt-head { display: flex; align-items: center; gap: 14px; margin-bottom: 16px; }
        .rt-ic { width: 48px; height: 48px; border-radius: 14px; display: inline-flex; align-items: center; justify-content: center; color: #fff; background: #111; flex-shrink: 0; }
        .rt-head h1 { font-size: 1.35rem; font-weight: 800; margin: 0; color: #111; line-height: 1.15; }
        .rt-head small { color: #6b7280; }
        .rt-card { background: #fff; border: 1px solid #e3e3e6; border-radius: 16px; padding: 14px 16px; margin-bottom: 16px; box-shadow: 0 6px 18px -14px rgba(15,23,42,.5); }
        .rt-step { display: flex; align-items: center; gap: 10px; font-size: .78rem; font-weight: 800; text-transform: uppercase; letter-spacing: .06em; color: #475569; margin-bottom: 10px; }
        .rt-step i { width: 24px; height: 24px; border-radius: 50%; background: #111; color: #fff; display: inline-flex; align-items: center; justify-content: center; font-style: normal; font-size: .78rem; letter-spacing: 0; }
        .rt-deps { display: flex; flex-wrap: wrap; gap: 8px; }
        .rt-dep { display: inline-flex; align-items: center; gap: 8px; min-height: 46px; padding: 0 16px; border-radius: 12px; font-weight: 700; background: #fff; color: #334155; border: 1.5px solid #d4d8de; }
        .rt-dep:hover { border-color: #111; color: #111; } .rt-dep.on { background: #111; color: #fff; border-color: #111; }
        .rt-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-bottom: 12px; }
        .rt-bar .rt-step { margin: 0; flex: 1 1 auto; }
        .rt-search { position: relative; flex: 0 1 340px; width: 100%; max-width: 340px; }
        .rt-search svg { position: absolute; left: 12px; top: 13px; color: #6b7280; }
        .rt-search input { width: 100%; min-height: 42px; border: 1.5px solid #d4d8de; border-radius: 11px; padding: 0 36px 0 38px; outline: 0; background: #fff; }
        .rt-search input:focus { border-color: #111; box-shadow: 0 0 0 3px rgba(17,17,17,.08); }
        .rt-search button { position: absolute; right: 6px; top: 6px; width: 30px; height: 30px; border: 0; background: transparent; color: #6b7280; border-radius: 8px; }
        @media (max-width: 640px) { .rt-dep { flex: 1 1 calc(50% - 8px); justify-content: center; } .rt-search { max-width: none; flex-basis: 100%; } .rt-head h1 { font-size: 1.15rem; } }
      `}</style>

      <div className="rt-head">
        <span className="rt-ic"><Icon icon={dept ? ui.icon : "mdi:wrench-cog-outline"} width="28" height="28" /></span>
        <div>
          <h1>Repair types{dept ? <span className="text-muted fw-normal"> / {dept.name}</span> : ""}</h1>
          <small>Set up what each department repairs, and the labour price of each job.</small>
        </div>
      </div>

      <div className="rt-card">
        <div className="rt-step"><i>1</i> Choose a department</div>
        {isLoading ? (
          <div className="text-muted"><Spinner size="sm" className="me-2" /> Loading departments...</div>
        ) : (
          <div className="rt-deps">
            {departments.map((d) => {
              const u = getDepartmentUi(d.name);
              const on = String(d.id) === String(departmentId);
              return (
                <button key={d.id} type="button" className={`rt-dep ${on ? "on" : ""}`} aria-pressed={on} onClick={() => pick(d.id)}>
                  <Icon icon={u.icon} width="22" height="22" /> {d.name}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {dept ? (
        <>
          <div className="rt-bar">
            <div className="rt-step"><i>2</i> Add types and labour prices</div>
            <div className="rt-search">
              <Icon icon="mdi:magnify" width="20" height="20" />
              <input placeholder={`Search ${dept.name} types...`} value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search" />
              {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search"><Icon icon="mdi:close" width="18" height="18" /></button>}
            </div>
          </div>
          <RepairTypeManager departmentId={departmentId} query={query} />
        </>
      ) : !isLoading && (
        <div className="text-center text-muted py-5 bg-white border rounded-4">
          <Icon icon="mdi:gesture-tap" width="40" height="40" />
          <div className="mt-2 fw-semibold">Pick a department above</div>
          <div className="small">Its repair types will show up here.</div>
        </div>
      )}
    </div>
  );
}