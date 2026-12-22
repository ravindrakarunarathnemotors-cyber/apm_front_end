"use client";

import { useFormContext, useFieldArray } from "react-hook-form";
import { Alert, Badge, Button, Col, FormControl, Row, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import { useGetCustomerCategoriesQuery } from "@/store/features/apiSlice";

// The category name IS the colour (Blue, Silver, Gold, Platinum).
// Plain CSS names like "silver" / "gold" are too pale for text, so we use stronger shades for them.
const NAME_COLORS = {
  blue: "#111111",
  silver: "#64748b",
  gold: "#d97706",
  platinum: "#7c3aed",
};

const colorFromName = (name) => {
  const n = String(name).trim().toLowerCase();
  if (NAME_COLORS[n]) return NAME_COLORS[n];
  // Any other category named after a valid CSS colour (e.g. "Red", "Green") uses that colour directly
  if (typeof CSS !== "undefined" && CSS.supports("color", n)) return n;
  return "#111111";
};

// Pick an icon for a feature line coming from the DB
const iconFor = (line) => {
  if (/^notify/i.test(line)) return "mdi:bell-outline";
  if (/^category switch/i.test(line)) return "mdi:shield-check-outline";
  if (line.includes(" · ")) return "mdi:cash-multiple"; // spend band line: "Rs. ... · 2% off the bill"
  return "mdi:check-circle-outline";
};

function FeatureLine({ line }) {
  // "+ More options to be added"
  if (line.startsWith("+")) {
    return <div className="sc-more">{line}</div>;
  }

  // "Rs. 500,000 – 2,500,000 · 2% off the bill" -> discount part in bold
  const [main, ...rest] = line.split(" · ");
  return (
    <div className="sc-line">
      <Icon icon={iconFor(line)} width="14" height="14" className="sc-ic" /><span>{main}
      {rest.length > 0 && (
        <>
          {" · "}
          <strong>{rest.join(" · ")}</strong>
        </>
      )}
      </span>
    </div>
  );
}

export default function StageTwoCategory() {
  const {
    register,
    control,
    watch,
    formState: { errors },
  } = useFormContext();

  const { fields, append, remove } = useFieldArray({ control, name: "extraBenefits" });

  // Categories (id, name, features[]) come from the database
  const {
    data: categories = [],
    isLoading,
    isError,
    refetch,
  } = useGetCustomerCategoriesQuery();

  const selected = watch("category");
  const existingCustomerId = watch("customerId");
  const approvalStatus = watch("categoryApprovalStatus");

  // Existing customer whose category is already APPROVED -> show only that category, no changes allowed
  const locked = Boolean(existingCustomerId && selected && approvalStatus === "APPROVED");

  const visibleCategories = locked
    ? categories.filter((c) => c.name.toUpperCase() === selected)
    : categories;

  // Any category chosen here is sent to HR D. as Pending Approval (same rule as the backend)
  const needsApproval = !locked && Boolean(selected);
  const isPendingFromDb = Boolean(existingCustomerId && approvalStatus === "PENDING");

  return (
    <>
      <style>{`
        .sc-head { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
        .sc-head .sc-bub { width: 30px; height: 30px; border-radius: 9px; background: #111827; color: #fff; display: inline-flex; align-items: center; justify-content: center; box-shadow: 0 4px 10px -4px rgba(16,24,40,.4); }
        .sc-head b { display: block; font-size: .95rem; color: #101828; letter-spacing: -.01em; }
        .sc-head small { color: #667085; font-size: .75rem; }
        .sc-card { position: relative; display: block; height: 100%; margin: 0; padding: 10px 12px 8px; border: 1px solid #e4e7ec; border-top: 3px solid var(--cc); border-radius: 12px; background: #fff; box-shadow: 0 1px 2px rgba(16,24,40,.04); transition: border-color .15s, box-shadow .15s, transform .15s; }
        .sc-card.can { cursor: pointer; }
        .sc-card.can:hover { box-shadow: 0 8px 20px -12px rgba(16,24,40,.28); transform: translateY(-1px); }
        .sc-card.on { border-color: var(--cc); box-shadow: 0 0 0 3px color-mix(in srgb, var(--cc) 16%, white), 0 8px 20px -12px rgba(16,24,40,.3); background: color-mix(in srgb, var(--cc) 4%, white); }
        .sc-top { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
        .sc-name { font-weight: 800; font-size: 1rem; color: var(--cc); letter-spacing: -.01em; }
        .sc-tick { margin-left: auto; width: 20px; height: 20px; border-radius: 50%; border: 1.5px solid #d0d5dd; display: inline-flex; align-items: center; justify-content: center; color: transparent; background: #fff; flex: none; }
        .sc-card.on .sc-tick { background: var(--cc); border-color: var(--cc); color: #fff; }
        .sc-card input[type=radio] { position: absolute; opacity: 0; pointer-events: none; }
        .sc-card input[type=radio]:focus-visible ~ .sc-top .sc-tick { box-shadow: 0 0 0 3px rgba(52,64,84,.25); }
        .sc-feat { font-size: .74rem; color: #344054; line-height: 1.3; }
        .sc-line { display: flex; gap: 6px; padding: 3px 0; border-top: 1px solid #f2f4f7; }
        .sc-line:first-child { border-top: 0; }
        .sc-line strong { color: #101828; }
        .sc-ic { flex: none; margin-top: 2px; color: #98a2b3; }
        .sc-more { font-size: .72rem; color: #98a2b3; font-style: italic; padding-top: 3px; }
        .sc-pane { background: #fff; border: 1px solid #e4e7ec; border-radius: 12px; padding: 10px 14px; height: 100%; box-shadow: 0 1px 2px rgba(16,24,40,.04); }
        .sc-pane h6 { font-size: .68rem; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #667085; margin: 0 0 6px; }
        .sc-pane .form-control { font-size: .88rem; border: 1px solid #d0d5dd; border-radius: 8px; box-shadow: 0 1px 2px rgba(16,24,40,.04); }
        .sc-pane .form-control:focus { border-color: #344054; box-shadow: 0 0 0 4px rgba(52,64,84,.1); }
        .sc-note { display: flex; align-items: center; gap: 8px; margin: 8px 0; padding: 6px 12px; border-radius: 10px; background: #fffaeb; border: 1px solid #fedf89; color: #93370d; font-size: .8rem; }
        .sc-ok { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; padding: 6px 12px; border-radius: 10px; background: #ecfdf3; border: 1px solid #abefc6; color: #067647; font-size: .8rem; }
        .sc-pend { margin-left: auto; font-size: .68rem; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: #fffaeb; color: #b54708; border: 1px solid #fedf89; white-space: nowrap; }
      `}</style>

      <div className="sc-head">
        <span className="sc-bub"><Icon icon="mdi:shield-star-outline" width="17" height="17" /></span>
        <div className="lh-sm"><b>Customer Category</b><small>Select the package for this customer. HR D. approves it.</small></div>
      </div>

      {locked && (
        <div className="sc-ok">
          <Icon icon="mdi:check-decagram-outline" width="18" height="18" />
          <span>This customer&apos;s category has already been approved by <strong>HR D.</strong> and cannot be changed.</span>
        </div>
      )}

      {isLoading && (
        <div className="text-center text-muted py-4">
          <Spinner animation="border" size="sm" className="me-2" /> Loading categories...
        </div>
      )}

      {isError && (
        <Alert variant="danger" className="d-flex justify-content-between align-items-center">
          <span>Failed to load customer categories.</span>
          <Button size="sm" variant="outline-danger" onClick={refetch}>
            Retry
          </Button>
        </Alert>
      )}

      <Row className="g-2">
        {visibleCategories.map((cat) => {
          const key = cat.name.toUpperCase(); // BLUE, SILVER, GOLD, PLATINUM (value saved in the form)
          const color = colorFromName(cat.name);
          const isSelected = selected === key;

          return (
            <Col xs={12} md={6} xl={locked ? 12 : 3} key={cat.id}>
              <label className={`sc-card ${locked ? "" : "can"} ${isSelected ? "on" : ""}`} style={{ "--cc": color }}>
                {!locked && <input type="radio" value={key} checked={isSelected} {...register("category")} />}
                <div className="sc-top">
                  <strong className="sc-name">{cat.name}</strong>
                  {isSelected && isPendingFromDb && <span className="sc-pend">Pending HR D. approval</span>}
                  {locked ? (
                    <Badge bg="success" className="ms-auto d-inline-flex align-items-center gap-1">
                      <Icon icon="mdi:check" width="14" height="14" /> Approved
                    </Badge>
                  ) : (
                    <span className="sc-tick" style={isSelected && isPendingFromDb ? { marginLeft: 0 } : undefined}><Icon icon="mdi:check" width="14" height="14" /></span>
                  )}
                </div>
                <div className="sc-feat">
                  {cat.features.map((line, i) => (
                    <FeatureLine key={i} line={line} />
                  ))}
                </div>
              </label>
            </Col>
          );
        })}
      </Row>

      {errors.category && <p className="text-danger small mt-1 mb-0">{errors.category.message}</p>}

      {needsApproval && (
        <div className="sc-note">
          <Icon icon="mdi:clock-alert-outline" width="18" height="18" />
          <span>The selected category will be sent to <strong>HR D.</strong> as <strong>Pending Approval</strong>.</span>
        </div>
      )}

      <Row className="g-2 mt-0">
        {!locked && (
          <Col md={6}>
            <div className="sc-pane">
              <h6>HR D. Remarks</h6>
              <FormControl
                as="textarea"
                rows={2}
                style={{ resize: "none" }}
                {...register("hrRemarks")}
                placeholder="Reason for category selection / switch (optional)"
              />
            </div>
          </Col>
        )}
        <Col md={locked ? 12 : 6}>
          <div className="sc-pane">
            <div className="d-flex align-items-center justify-content-between">
              <h6 className="mb-0">Additional Benefits</h6>
              <Button variant="outline-dark" size="sm" className="py-0 px-2" style={{ borderRadius: 8, fontSize: ".78rem" }} onClick={() => append({ text: "" })}>
                <Icon icon="mdi:plus" width="16" height="16" /> Add Benefit
              </Button>
            </div>
            {fields.length === 0 && <div className="text-muted mt-1" style={{ fontSize: ".78rem" }}>No extra benefits added.</div>}
            {fields.map((field, index) => (
              <div key={field.id} className="d-flex gap-2 mt-2">
                <FormControl
                  size="sm"
                  type="text"
                  {...register(`extraBenefits.${index}.text`)}
                  placeholder="Describe the extra benefit"
                />
                <Button variant="outline-secondary" size="sm" style={{ borderRadius: 8 }} onClick={() => remove(index)} aria-label="Remove benefit">
                  <Icon icon="mdi:delete-outline" width="16" height="16" />
                </Button>
              </div>
            ))}
          </div>
        </Col>
      </Row>
    </>
  );
}