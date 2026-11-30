"use client";

import { useEffect, useState } from "react";
import { Card, Col, FormControl, FormSelect, InputGroup, Pagination, Row, Spinner, Table, Button } from "react-bootstrap";
import { Icon } from "@iconify/react";
import { useGetCustomersPageQuery } from "./customersPageApi";   // <- place customersPageApi.js next to this file
import EditCustomerModal from "./EditCustomerModal";

// CRM: the registered customers (instead of the jobs). Same look as the Job Dashboard table.
const fmtDate = (iso) => {
  if (!iso) return "-";
  const d = new Date(iso);
  return isNaN(d) ? "-" : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};
const MAX_PLATES = 3;

function useDebounced(v, ms = 350) {
  const [x, setX] = useState(v);
  useEffect(() => { const t = setTimeout(() => setX(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return x;
}

export default function CustomersTable() {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState({ id: null, tab: "customer" });   // the customer open in the edit modal
  const search = useDebounced(query.trim());
  useEffect(() => { setPage(1); }, [search, group, pageSize]);

  const { data, isLoading, isFetching, isError, refetch } = useGetCustomersPageQuery({ page, pageSize, search, group }, { refetchOnMountOrArgChange: true });
  const rows = data?.rows || [], total = data?.total ?? 0, groups = data?.groups || [];
  const current = data?.page ?? page;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const firstShown = total === 0 ? 0 : (current - 1) * pageSize + 1;
  const lastShown = Math.min(total, current * pageSize);
  const hasFilters = !!(query || group);
  const pageNumbers = [...new Set([1, current - 1, current, current + 1, pageCount].filter((n) => n >= 1 && n <= pageCount))].sort((a, b) => a - b);

  return (
    <Card className="ct-card border-0">
      <style>{`
        .ct-card { border: 1px solid #e5e7eb !important; border-radius: 12px !important; box-shadow: 0 1px 2px rgba(16,24,40,.05); overflow: hidden; background: #fff; }
        .ct-head { padding: 14px 16px; border-bottom: 1px solid #e5e7eb; }
        .ct-head h5 { font-size: 1.05rem; font-weight: 700; color: #111827; margin: 0; }
        .ct-count { background: #f3f4f6; color: #374151; border: 1px solid #e5e7eb; border-radius: 999px; padding: 0 9px; font-size: .78rem; font-weight: 600; line-height: 22px; }
        .ct-filters { padding: 12px 16px; border-bottom: 1px solid #e5e7eb; }
        .ct-filters .form-control, .ct-filters .form-select { min-height: 42px; border-radius: 10px; border: 1px solid #d1d5db; font-size: .9rem; }
        .ct-filters .form-control:focus, .ct-filters .form-select:focus { border-color: #9ca3af; box-shadow: 0 0 0 3px rgba(17,24,39,.08); }
        .ct-filters .input-group-text { min-height: 42px; border: 1px solid #d1d5db; border-right: 0; border-radius: 10px 0 0 10px; background: #fff; color: #6b7280; }
        .ct-filters .input-group .form-control { border-left: 0; border-radius: 0 10px 10px 0; }
        .ct-clear { min-height: 42px; border-radius: 10px; border: 1px solid #d1d5db; background: #fff; color: #374151; font-weight: 600; }
        .ct-clear:hover:not(:disabled) { background: #f9fafb; color: #111827; }
        .ct-table { border-collapse: separate; border-spacing: 0; font-size: .88rem; }
        .ct-table thead th { background: #f9fafb; color: #6b7280; font-size: .7rem; letter-spacing: .06em; text-transform: uppercase; font-weight: 600; padding: 10px 14px; border: 0; border-top: 1px solid #e5e7eb; border-bottom: 1px solid #e5e7eb; white-space: nowrap; }
        .ct-table tbody td { padding: 12px 14px; border-bottom: 1px solid #f0f1f3; vertical-align: middle; background: #fff; }
        .ct-table tbody tr:hover td { background: #f9fafb; }
        .ct-id { display: inline-block; background: #f3f4f6; color: #111827; border: 1px solid #e5e7eb; border-radius: 6px; padding: 1px 8px; font-weight: 700; font-size: .76rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .ct-avatar { width: 36px; height: 36px; border-radius: 50%; background: #eef0f3; color: #374151; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
        .ct-plate { display: inline-flex; background: #fde047; color: #111; border: 1px solid #a16207; border-radius: 5px; padding: 0 7px; font-weight: 800; font-size: .76rem; letter-spacing: .05em; white-space: nowrap; }
        .ct-more { color: #6b7280; font-size: .75rem; font-weight: 600; }
        .ct-pill { display: inline-flex; align-items: center; gap: 4px; border-radius: 999px; padding: 1px 9px; font-size: .74rem; font-weight: 600; white-space: nowrap; background: #f3f4f6; color: #374151; border: 1px solid #e5e7eb; }
        .ct-sub { color: #6b7280; font-size: .78rem; }
        .ct-act { min-height: 34px; border-radius: 8px; border: 1px solid #d1d5db; background: #fff; color: #374151; font-weight: 600; font-size: .8rem; padding: 0 10px; display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
        .ct-act:hover { background: #111827; border-color: #111827; color: #fff; }
        .ct-link { color: inherit; text-decoration: none; } .ct-link:hover { color: #111827; text-decoration: underline; }
        .ct-m-card { border: 1px solid #e5e7eb; border-radius: 12px; box-shadow: 0 1px 2px rgba(16,24,40,.05); background: #fff; }
        .ct-card .pagination .page-item.active .page-link { background: #111827; border-color: #111827; color: #fff; }
        .ct-card .pagination .page-link { color: #374151; border-color: #e5e7eb; }
      `}</style>

      <div className="ct-head d-flex flex-wrap justify-content-between align-items-center gap-2">
        <h5 className="d-flex align-items-center gap-2">
          <Icon icon="mdi:account-group-outline" width="22" height="22" style={{ color: "#6b7280" }} />
          Registered customers <span className="ct-count">{total}</span>
          {isFetching && !isLoading && <Spinner animation="border" size="sm" className="ms-1" />}
        </h5>
      </div>

      <div className="ct-filters">
        <Row className="g-2">
          <Col xs={12} md={8} lg={6}>
            <InputGroup>
              <InputGroup.Text><Icon icon="mdi:magnify" width="20" height="20" /></InputGroup.Text>
              <FormControl value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name / customer ID / mobile / NIC / vehicle number" />
            </InputGroup>
          </Col>
          {groups.length > 0 && (
            <Col xs={8} md={4} lg={3}>
              <FormSelect value={group} onChange={(e) => setGroup(e.target.value)}>
                <option value="">All customer groups</option>
                {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </FormSelect>
            </Col>
          )}
          <Col xs={4} md="auto" className="d-grid">
            <Button className="ct-clear" onClick={() => { setQuery(""); setGroup(""); }} disabled={!hasFilters} title="Clear filters">
              <Icon icon="mdi:filter-off-outline" width="20" height="20" /><span className="d-lg-none ms-1">Clear</span>
            </Button>
          </Col>
        </Row>
      </div>

      <Card.Body className="p-0">
        {isLoading ? (
          <div className="text-center text-muted py-5"><Spinner animation="border" size="sm" className="me-2" /> Loading customers...</div>
        ) : isError ? (
          <div className="text-center py-5">
            <div className="text-danger mb-2">Could not load the customers.</div>
            <Button size="sm" variant="outline-dark" onClick={refetch}>Try again</Button>
          </div>
        ) : total === 0 ? (
          <div className="text-center text-muted py-5">
            <Icon icon="mdi:account-off-outline" width="40" height="40" />
            <div className="mt-2">{hasFilters ? "No customers match your search." : "No customers registered yet."}</div>
          </div>
        ) : (
          <>
            {/* Desktop / tablet: table */}
            <div className="d-none d-md-block">
              <Table responsive className="align-middle mb-0 ct-table">
                <thead>
                  <tr><th>Customer</th><th>Contact</th><th>NIC / Company</th><th>Vehicles</th><th>Group</th><th className="text-end">Points</th><th>Jobs</th><th className="text-end">Action</th></tr>
                </thead>
                <tbody>
                  {rows.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <div className="d-flex align-items-center gap-2">
                          <span className="ct-avatar">{(c.customerName || "?").trim().charAt(0).toUpperCase()}</span>
                          <div className="lh-sm">
                            <div className="fw-semibold" style={{ color: "#111827" }}>{c.customerName}</div>
                            {c.customerId && <span className="ct-id mt-1">{c.customerId}</span>}
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="text-nowrap"><Icon icon="mdi:phone-outline" width="14" height="14" style={{ color: "#6b7280" }} /> {c.contactNumber || "-"}</div>
                        {c.altContactNumber && <div className="ct-sub text-nowrap">{c.altContactNumber}</div>}
                        {c.email && <div className="ct-sub text-truncate" style={{ maxWidth: 200 }} title={c.email}>{c.email}</div>}
                      </td>
                      <td>
                        <div>{c.nic || <span className="text-muted">-</span>}</div>
                        {c.companyName && <div className="ct-sub">{c.companyName}</div>}
                      </td>
                      <td>
                        {c.vehicles?.length ? (
                          <div className="d-flex flex-wrap align-items-center gap-1" style={{ maxWidth: 220 }}>
                            {c.vehicles.slice(0, MAX_PLATES).map((r) => <span key={r} className="ct-plate">{r}</span>)}
                            {c.vehicles.length > MAX_PLATES && <span className="ct-more">+{c.vehicles.length - MAX_PLATES}</span>}
                          </div>
                        ) : <span className="text-muted">-</span>}
                      </td>
                      <td>
                        {c.groupName && <span className="ct-pill">{c.groupName}</span>}
                        {c.categoryName && <div className="ct-sub mt-1">{c.categoryName}</div>}
                        {!c.groupName && !c.categoryName && <span className="text-muted">-</span>}
                      </td>
                      <td className="text-end fw-semibold" style={{ fontVariantNumeric: "tabular-nums" }}>{Number(c.loyaltyPoints || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}</td>
                      <td className="text-nowrap">
                        <div className="fw-semibold">{c.jobCount}</div>
                        <div className="ct-sub">{c.lastJobAt ? `Last ${fmtDate(c.lastJobAt)}` : "No jobs yet"}</div>
                      </td>
                      <td className="text-end text-nowrap">
                        <button type="button" className="ct-act me-1" onClick={() => setEdit({ id: c.id, tab: "customer" })} title="Edit the customer details"><Icon icon="mdi:account-edit-outline" width="16" height="16" /> Edit</button>
                        <button type="button" className="ct-act" onClick={() => setEdit({ id: c.id, tab: "vehicles" })} title="Edit the vehicles"><Icon icon="mdi:car-cog" width="16" height="16" /> Vehicles</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>

            {/* Phone: cards */}
            <div className="d-md-none p-2 d-flex flex-column gap-2">
              {rows.map((c) => (
                <div key={c.id} className="ct-m-card p-3">
                  <div className="d-flex align-items-center gap-2">
                    <span className="ct-avatar">{(c.customerName || "?").trim().charAt(0).toUpperCase()}</span>
                    <div className="lh-sm me-auto">
                      <div className="fw-semibold" style={{ color: "#111827" }}>{c.customerName}</div>
                      {c.customerId && <span className="ct-id mt-1">{c.customerId}</span>}
                    </div>
                    {c.groupName && <span className="ct-pill">{c.groupName}</span>}
                  </div>
                  <div className="mt-2 small"><Icon icon="mdi:phone-outline" width="14" height="14" style={{ color: "#6b7280" }} /> {c.contactNumber || "-"}{c.altContactNumber ? ` · ${c.altContactNumber}` : ""}</div>
                  {(c.nic || c.companyName) && <div className="ct-sub">{[c.nic, c.companyName].filter(Boolean).join(" · ")}</div>}
                  {c.vehicles?.length > 0 && (
                    <div className="d-flex flex-wrap gap-1 mt-2">
                      {c.vehicles.slice(0, MAX_PLATES).map((r) => <span key={r} className="ct-plate">{r}</span>)}
                      {c.vehicles.length > MAX_PLATES && <span className="ct-more">+{c.vehicles.length - MAX_PLATES}</span>}
                    </div>
                  )}
                  <div className="d-flex justify-content-between ct-sub mt-2">
                    <span>{c.jobCount} job{c.jobCount === 1 ? "" : "s"}{c.lastJobAt ? ` · last ${fmtDate(c.lastJobAt)}` : ""}</span>
                    <span>{Number(c.loyaltyPoints || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })} pts</span>
                  </div>
                  <div className="d-flex gap-2 mt-2">
                    <button type="button" className="ct-act flex-fill justify-content-center" onClick={() => setEdit({ id: c.id, tab: "customer" })}><Icon icon="mdi:account-edit-outline" width="16" height="16" /> Edit</button>
                    <button type="button" className="ct-act flex-fill justify-content-center" onClick={() => setEdit({ id: c.id, tab: "vehicles" })}><Icon icon="mdi:car-cog" width="16" height="16" /> Vehicles</button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card.Body>

      {!isLoading && !isError && total > 0 && (
        <Card.Footer className="d-flex flex-wrap justify-content-between align-items-center gap-2" style={{ background: "#fff", borderTop: "1px solid #e5e7eb" }}>
          <div className="d-flex align-items-center gap-2 small text-muted">
            <span>Rows</span>
            <FormSelect size="sm" style={{ width: 80 }} value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))}>
              {[10, 25].map((n) => <option key={n} value={n}>{n}</option>)}
            </FormSelect>
            <span>Showing {firstShown}-{lastShown} of {total}</span>
          </div>
          {pageCount > 1 && (
            <Pagination size="sm" className="mb-0">
              <Pagination.Prev disabled={current === 1} onClick={() => setPage(current - 1)} />
              {pageNumbers.map((n, i) => (
                <span key={n} className="d-inline-flex">
                  {i > 0 && n - pageNumbers[i - 1] > 1 && <Pagination.Ellipsis disabled />}
                  <Pagination.Item active={n === current} onClick={() => setPage(n)}>{n}</Pagination.Item>
                </span>
              ))}
              <Pagination.Next disabled={current === pageCount} onClick={() => setPage(current + 1)} />
            </Pagination>
          )}
        </Card.Footer>
      )}
      <EditCustomerModal customerId={edit.id} tab={edit.tab} groups={groups} onHide={() => setEdit((x) => ({ ...x, id: null }))} />
    </Card>
  );
}