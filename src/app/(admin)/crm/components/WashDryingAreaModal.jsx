"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Badge, Button, FormControl, Modal, ProgressBar, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import {
  useAddDryingFluidMutation,
  useAddDryingItemMutation,
  useGetDryingCheckQuery,
  useGetDryingItemsQuery,
  useGetDryingPricesQuery,
  useLazySearchDryingFilterPartsQuery,
  useLazySearchDryingFluidPartsQuery,
  useSaveDryingCheckMutation,
  useSaveDryingDraftMutation,
  useReceiveDryingRequestMutation,
  useUpdateDryingFilterTypeMutation,
  useUpdateDryingFluidMutation,
  useUpdateDryingItemMutation,
} from "./dryingCheckApi";
import { usePermissions } from "./permissionsApi";

// "Not in stock / manual price" for a replacement filter is switched off for now (set true to bring it back)
const SHOW_MANUAL_FILTER = false;

// Wash "Drying Area": exterior drying inspection, fluid level inspection (price is generated from litres x price per litre),
// filters (cleaned / replace from the stock / not in stock = photo + request), "Go to Inspection" Yes / Not Yet.
// Props: jobId (null = closed), onHide, onSaved?({ jobId, stageCompleted })

const money = (n) => `Rs. ${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// loose = litres x price; in packs = whole packs x price (1 L top up of a 5 L pack = the 5 L)
const fluidAmount = (f, litres) => {
  const l = Number(litres) || 0;
  if (!(l > 0)) return 0;
  const pack = Number(f.packLitres) > 0 ? Number(f.packLitres) : 5;
  const billed = f.soldLoose === false ? Math.ceil(l / pack - 1e-9) * pack : l;
  return Math.round(billed * f.pricePerLitre * 100) / 100;
};

// price of a fluid taken from an ITEM (brand): an item sold per litre = litres x price; per can / bottle / piece = whole packs (pack size of the fluid) x price
const isLitreUnit = (u) => /^(l|ltr|ltrs|lt|litre|litres|liter|liters)$/i.test(String(u || "").trim());
const fluidCost = (f, v) => {
  const l = Number(v?.litres) || 0;
  if (v?.partId && v.itemPrice != null && l > 0 && v.action && v.action !== "None") {
    const pack = Number(f.packLitres) > 0 ? Number(f.packLitres) : 5;
    const units = isLitreUnit(v.itemUnit) ? l : Math.ceil(l / pack - 1e-9);
    return Math.round(units * Number(v.itemPrice) * 100) / 100;
  }
  return fluidAmount(f, l);
};

const groupItems = (items) => {
  const groups = [];
  items.forEach((i) => {
    const name = i.groupName || "";
    let g = groups.find((x) => x.name === name);
    if (!g) { g = { name, items: [] }; groups.push(g); }
    g.items.push(i);
  });
  return groups;
};

/* ----------------------------- edit the checklist (add / rename / remove) ----------------------------- */
// small photo of a stock item in the search lists (click to enlarge)
function PartThumb({ p }) {
  const open = (e) => { e.preventDefault(); e.stopPropagation(); if (p.imageUrl) Swal.fire({ title: p.name, imageUrl: p.imageUrl, imageAlt: p.name, imageWidth: 420, showConfirmButton: false, showCloseButton: true }); };
  return p.imageUrl
    ? <img src={p.imageUrl} alt="" width="48" height="48" className="rounded border flex-shrink-0" style={{ objectFit: "cover", cursor: "zoom-in" }} onClick={open} title="Click to enlarge" />
    : <span className="d-inline-flex align-items-center justify-content-center rounded border bg-light text-muted flex-shrink-0" style={{ width: 48, height: 48 }} title="No photo"><Icon icon="mdi:image-off-outline" width="22" height="22" /></span>;
}

function ManageItems({ department, onHide }) {
  const { data, isLoading, isError, error } = useGetDryingItemsQuery(department.id, { refetchOnMountOrArgChange: true });
  const [addItem, { isLoading: adding }] = useAddDryingItemMutation();
  const [updateItem] = useUpdateDryingItemMutation();
  const [name, setName] = useState("");
  const [group, setGroup] = useState("");
  const [busy, setBusy] = useState(false);
  const items = data?.items || [];
  const groups = [...new Set(items.map((i) => i.groupName).filter(Boolean))];

  const fail = (ex, msg) => Swal.fire({ title: "Failed", text: ex?.data?.message || msg, icon: "error" });
  const add = async () => {
    if (!name.trim()) return;
    try {
      await addItem({ departmentId: department.id, name, groupName: group }).unwrap();
      setName("");
    } catch (ex) { fail(ex, "Could not add the item."); }
  };

  return (
    <Modal show onHide={onHide} centered scrollable size="lg" backdrop="static" style={{ zIndex: 1065 }}>
      <Modal.Header closeButton>
        <Modal.Title className="fs-5"><Icon icon="mdi:playlist-edit" width="24" height="24" /> Edit checklist · {department.name}</Modal.Title>
      </Modal.Header>
      <Modal.Body className="bg-light">
        <div className="bg-white border rounded-3 p-3 mb-3">
          <div className="fw-bold mb-2">Add an item</div>
          <div className="d-flex flex-wrap gap-2">
            <FormControl style={{ flex: "2 1 220px" }} placeholder="Item (e.g. Door sills dry)" value={name} maxLength={300}
              onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
            <FormControl style={{ flex: "1 1 160px" }} placeholder="Group (optional)" list="dc-groups" value={group} maxLength={100} onChange={(e) => setGroup(e.target.value)} />
            <datalist id="dc-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
            <Button variant="dark" onClick={add} disabled={adding || !name.trim()}>
              <Icon icon="mdi:plus" width="20" height="20" /> {adding ? "Adding..." : "Add"}
            </Button>
          </div>
        </div>

        {isLoading && <div className="text-center text-muted py-3"><Spinner animation="border" size="sm" className="me-2" />Loading...</div>}
        {isError && <Alert variant="danger">{error?.data?.message || "Could not load the checklist."}</Alert>}
        <div className="d-grid gap-2">
          {items.map((i) => (
            <ItemRow key={`${i.id}-${i.name}-${i.groupName}-${i.isActive}`} item={i} busy={busy} setBusy={setBusy} updateItem={updateItem} fail={fail} />
          ))}
        </div>
        <div className="small text-muted mt-3">
          Rename = alternate an item. Remove hides it from new inspections (jobs already inspected keep what was ticked).
        </div>
      </Modal.Body>
      <Modal.Footer><Button variant="light" onClick={onHide}>Close</Button></Modal.Footer>
    </Modal>
  );
}

function ItemRow({ item, busy, setBusy, updateItem, fail }) {
  const [name, setName] = useState(item.name);
  const [group, setGroup] = useState(item.groupName || "");
  const dirty = name.trim() !== item.name || group.trim() !== (item.groupName || "");
  const run = async (patch, msg) => {
    setBusy(true);
    try { await updateItem({ id: item.id, ...patch }).unwrap(); } catch (ex) { fail(ex, msg); } finally { setBusy(false); }
  };
  return (
    <div className={`d-flex flex-wrap align-items-center gap-2 bg-white border rounded-3 p-2 px-3 ${item.isActive ? "" : "opacity-75"}`}>
      <FormControl size="sm" style={{ flex: "2 1 220px" }} value={name} maxLength={300} disabled={!item.isActive} onChange={(e) => setName(e.target.value)} aria-label="Item" />
      <FormControl size="sm" style={{ flex: "1 1 140px" }} value={group} maxLength={100} disabled={!item.isActive} placeholder="Group" onChange={(e) => setGroup(e.target.value)} aria-label="Group" />
      {item.isActive ? (
        <>
          <Button size="sm" variant="dark" disabled={!dirty || busy || !name.trim()} onClick={() => run({ name, groupName: group }, "Could not save.")}>Save</Button>
          <Button size="sm" variant="outline-danger" disabled={busy} onClick={() => run({ isActive: false }, "Could not remove.")}><Icon icon="mdi:delete-outline" width="18" height="18" /> Remove</Button>
        </>
      ) : (
        <>
          <Badge bg="secondary">Removed</Badge>
          <Button size="sm" variant="outline-secondary" disabled={busy} onClick={() => run({ isActive: true }, "Could not restore.")}>Add back</Button>
        </>
      )}
    </div>
  );
}

/* ----------------------------- prices (fluids per litre, cleaning of the filters) ----------------------------- */
function PriceRow({ label, value, onSave, extra }) {
  const [v, setV] = useState(String(value ?? 0));
  const dirty = Number(v) !== Number(value);
  return (
    <div className="d-flex flex-wrap align-items-center gap-2 bg-white border rounded-3 p-2 px-3">
      <div className="flex-grow-1 fw-semibold" style={{ minWidth: 160 }}>{label}</div>
      <div className="input-group" style={{ maxWidth: 190 }}>
        <span className="input-group-text">Rs.</span>
        <FormControl type="number" min="0" step="0.01" value={v} onChange={(e) => setV(e.target.value)} aria-label={label} />
      </div>
      <Button size="sm" variant="dark" disabled={!dirty || v === "" || Number(v) < 0} onClick={() => onSave(Number(v))}>Save</Button>
      {extra}
    </div>
  );
}

// loose / pack setting of one fluid
function FluidPack({ f, onSave }) {
  const [pack, setPack] = useState(String(f.packLitres ?? 5));
  const loose = f.soldLoose !== false;
  return (
    <>
      <select className="form-select form-select-sm" style={{ width: 130 }} value={loose ? "loose" : "pack"} onChange={(e) => onSave({ soldLoose: e.target.value === "loose" })} aria-label="Sold as">
        <option value="loose">Sold loose</option>
        <option value="pack">In packs</option>
      </select>
      {!loose && (
        <div className="input-group input-group-sm" style={{ width: 150 }}>
          <FormControl type="number" min="0.25" step="0.25" value={pack} onChange={(e) => setPack(e.target.value)} aria-label="Pack size" />
          <span className="input-group-text">L pack</span>
          <Button variant="dark" disabled={Number(pack) === Number(f.packLitres) || !(Number(pack) > 0)} onClick={() => onSave({ packLitres: Number(pack) })}>Save</Button>
        </div>
      )}
    </>
  );
}

function ManagePrices({ onHide }) {
  const { data, isLoading, isError, error } = useGetDryingPricesQuery(undefined, { refetchOnMountOrArgChange: true });
  const [addFluid, { isLoading: adding }] = useAddDryingFluidMutation();
  const [updFluid] = useUpdateDryingFluidMutation();
  const [updFilter] = useUpdateDryingFilterTypeMutation();
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const fail = (ex, msg) => Swal.fire({ title: "Failed", text: ex?.data?.message || msg, icon: "error" });
  const run = async (fn, msg) => { try { await fn().unwrap(); } catch (ex) { fail(ex, msg); } };

  return (
    <Modal show onHide={onHide} centered scrollable size="lg" backdrop="static" style={{ zIndex: 1065 }}>
      <Modal.Header closeButton><Modal.Title className="fs-5"><Icon icon="mdi:cash-edit" width="24" height="24" /> Prices · Drying Area</Modal.Title></Modal.Header>
      <Modal.Body className="bg-light">
        {isLoading && <div className="text-center text-muted py-3"><Spinner animation="border" size="sm" className="me-2" />Loading...</div>}
        {isError && <Alert variant="danger">{error?.data?.message || "Could not load the prices."}</Alert>}
        {data && (
          <>
            <div className="fw-bold mb-2">Fluids · price per litre</div>
            <div className="d-grid gap-2 mb-3">
              {data.fluids.map((f) => (
                <PriceRow key={`${f.id}-${f.pricePerLitre}`} label={f.name} value={f.pricePerLitre}
                  onSave={(p) => run(() => updFluid({ id: f.id, pricePerLitre: p }), "Could not save.")}
                  extra={f.isActive
                    ? <><FluidPack key={`${f.soldLoose}-${f.packLitres}`} f={f} onSave={(patch) => run(() => updFluid({ id: f.id, ...patch }), "Could not save.")} /><Button size="sm" variant="outline-danger" onClick={() => run(() => updFluid({ id: f.id, isActive: false }), "Could not remove.")}><Icon icon="mdi:delete-outline" width="18" height="18" /> Remove</Button></>
                    : <><Badge bg="secondary">Removed</Badge><Button size="sm" variant="outline-secondary" onClick={() => run(() => updFluid({ id: f.id, isActive: true }), "Could not restore.")}>Add back</Button></>}
                />
              ))}
            </div>
            <div className="bg-white border rounded-3 p-3 mb-4">
              <div className="fw-bold mb-2">Add a fluid</div>
              <div className="d-flex flex-wrap gap-2">
                <FormControl style={{ flex: "2 1 200px" }} placeholder="Fluid (e.g. Brake fluid)" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
                <FormControl style={{ flex: "1 1 140px" }} type="number" min="0" step="0.01" placeholder="Rs. per litre" value={price} onChange={(e) => setPrice(e.target.value)} />
                <Button variant="dark" disabled={adding || !name.trim()} onClick={async () => { await run(() => addFluid({ name, pricePerLitre: Number(price || 0) }), "Could not add."); setName(""); setPrice(""); }}>
                  <Icon icon="mdi:plus" width="20" height="20" /> Add
                </Button>
              </div>
            </div>
            <div className="fw-bold mb-2">Filters · price of “Cleaned”</div>
            <div className="d-grid gap-2">
              {data.filters.map((f) => (
                <PriceRow key={`${f.kind}-${f.cleanPrice}`} label={f.label} value={f.cleanPrice} onSave={(p) => run(() => updFilter({ kind: f.kind, cleanPrice: p }), "Could not save.")} />
              ))}
            </div>
            <div className="small text-muted mt-3">A new price is used from the next save. Jobs already saved keep the price they had.</div>
          </>
        )}
      </Modal.Body>
      <Modal.Footer><Button variant="light" onClick={onHide}>Close</Button></Modal.Footer>
    </Modal>
  );
}

/* ----------------------------- fluid level inspection ----------------------------- */
function FluidRow({ f, opt, value, onChange, disabled }) {
  const set = (k, v) => onChange({ ...value, [k]: v });
  const setAction = (a) => onChange({ ...value, action: a, litres: a ? (opt.defaultLitres[a] ?? 0) : 0, ...(a === "None" || !a ? { partId: null, partName: "", itemPrice: null, itemUnit: "" } : {}) });
  const amount = fluidCost(f, value);
  const inPacks = f.soldLoose === false;
  const fromItem = Boolean(value.partId);
  const canPick = Boolean(value.action) && value.action !== "None";
  const [search, { isFetching }] = useLazySearchDryingFluidPartsQuery();
  const [pickOpen, setPickOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState(null);
  useEffect(() => {
    if (!pickOpen) return undefined;
    const t = setTimeout(async () => { try { setResults(await search({ fluidId: f.id, q }).unwrap()); } catch (_) { setResults([]); } }, 300);
    return () => clearTimeout(t);
  }, [q, pickOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  const pickItem = (p) => { onChange({ ...value, partId: p.id, partName: p.name, itemPrice: p.price, itemUnit: p.unit || "" }); setPickOpen(false); setQ(""); };
  const clearItem = () => onChange({ ...value, partId: null, partName: "", itemPrice: null, itemUnit: "" });
  const Seg = ({ label, k, list, onPick }) => (
    <div className="dc-cell">
      <div className="dc-lbl">{label}</div>
      <div className="dc-seg" role="radiogroup" aria-label={label}>
        {list.map((x) => (
          <button key={x} type="button" role="radio" aria-checked={value[k] === x} disabled={disabled} className={value[k] === x ? "on" : ""} onClick={() => (onPick ? onPick(x) : set(k, value[k] === x ? "" : x))}>{x}</button>
        ))}
      </div>
    </div>
  );
  const litresOn = !disabled && Boolean(value.action) && value.action !== "None";
  const stepL = (d) => { const n = Math.round(((Number(value.litres) || 0) + d) * 100) / 100; set("litres", Math.min(opt.maxLitres || 100, Math.max(0, n))); };
  const complete = Boolean(value.quality && value.level && value.action);
  return (
    <div className={`dc-fluid ${complete ? "done" : ""}`}>
      <div className="dc-fhead">
        <span className="dc-dot" aria-hidden="true">{complete ? <Icon icon="mdi:check-bold" width="14" height="14" /> : null}</span>
        <div className="me-auto">
          <div className="dc-fname">{f.name}</div>
          <div className="dc-fsub">{money(f.pricePerLitre)} / litre · {inPacks ? `sold in ${f.packLitres} L packs` : "sold loose"}</div>
        </div>
        <div className="dc-amt"><small>Charge</small><b>{money(amount)}</b></div>
      </div>
      <div className="dc-segs">
        <Seg label="Quality" k="quality" list={opt.quality} />
        <Seg label="Fluid level" k="level" list={opt.level} />
        <Seg label="Action" k="action" list={opt.action} onPick={setAction} />
      </div>
      <div className={`dc-litres ${litresOn ? "" : "off"}`}>
        <div className="dc-lbl mb-0">Litres</div>
        <div className="dc-step">
          <button type="button" disabled={!litresOn} onClick={() => stepL(-0.5)} aria-label="Less"><Icon icon="mdi:minus" width="18" height="18" /></button>
          <input type="number" min="0" max={opt.maxLitres || 100} step="0.25" inputMode="decimal" disabled={!litresOn} value={value.litres ?? 0} onChange={(e) => set("litres", e.target.value === "" ? "" : Number(e.target.value))} aria-label="Litres" />
          <button type="button" disabled={!litresOn} onClick={() => stepL(0.5)} aria-label="More"><Icon icon="mdi:plus" width="18" height="18" /></button>
        </div>
        {inPacks && Number(value.litres) > 0 && <span className="small text-muted">Billed {Math.ceil(Number(value.litres) / (Number(f.packLitres) || 5) - 1e-9) * (Number(f.packLitres) || 5)} L (whole pack)</span>}
      </div>

      {canPick && (
        <div className="mt-2">
          {fromItem ? (
            <div className="dc-picked">
              <Icon icon="mdi:check-circle" width="20" height="20" />
              <span className="me-auto"><strong>{value.partName}</strong> <span className="small">· {money(value.itemPrice)}{value.itemUnit ? ` / ${value.itemUnit}` : ""}{!isLitreUnit(value.itemUnit) ? ` · ${Number(f.packLitres) || 5} L pack` : ""}</span></span>
              {!disabled && <><Button size="sm" variant="outline-dark" onClick={() => setPickOpen(true)}>Change</Button><Button size="sm" variant="outline-secondary" onClick={clearItem} aria-label="Use the price per litre"><Icon icon="mdi:close" width="16" height="16" /></Button></>}
            </div>
          ) : (
            !disabled && <Button size="sm" variant="outline-dark" onClick={() => setPickOpen(!pickOpen)}><Icon icon="mdi:magnify" width="18" height="18" /> Select the brand / item (price of the item){f.pricePerLitre > 0 ? "" : " — no per-litre price set"}</Button>
          )}
          {pickOpen && !disabled && (
            <div className="mt-2">
              <div className="input-group mb-2">
                <span className="input-group-text bg-white"><Icon icon="mdi:magnify" width="20" height="20" /></span>
                <FormControl autoFocus placeholder={`Search ${f.name.toLowerCase()} (name, brand, part no)`} value={q} onChange={(e) => setQ(e.target.value)} />
                {isFetching && <span className="input-group-text bg-white"><Spinner animation="border" size="sm" /></span>}
                <Button variant="outline-secondary" onClick={() => setPickOpen(false)} aria-label="Close"><Icon icon="mdi:close" width="18" height="18" /></Button>
              </div>
              <div className="dc-list">
                {results && results.length === 0 && <div className="p-3 text-muted small">No item found. Type another name or brand.</div>}
                {(results || []).map((p) => (
                  <button key={p.id} type="button" className={`dc-part ${value.partId === p.id ? "on" : ""}`} onClick={() => pickItem(p)}>
                    <PartThumb p={p} />
                    <span className="flex-grow-1 text-start">
                      <span className="d-block fw-semibold lh-sm">{p.name}</span>
                      <span className="small text-muted">{[p.brand, p.partNo].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="fw-bold">{money(p.price)}{p.unit ? <span className="small fw-normal text-muted"> / {p.unit}</span> : null}</span>
                    <Badge bg={p.stockQty > 0 ? "success" : "secondary"}>{p.stockQty > 0 ? `${p.stockQty} in stock` : "Out of stock"}</Badge>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ----------------------------- filters ----------------------------- */
// downsize a photo in the browser so the request stays small
function readPhoto(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, 1024 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("bad image")); };
    img.src = url;
  });
}

function FilterCard({ f, value, onChange, disabled }) {
  const [search, { isFetching }] = useLazySearchDryingFilterPartsQuery();
  const [q, setQ] = useState("");
  const [results, setResults] = useState(null);
  const [listOpen, setListOpen] = useState(!value.partId);          // the list closes after an item is picked (opens again when the search box is used)
  const [mode, setMode] = useState(value.partId ? "STOCK" : value.priceSource === "MANUAL" ? "MANUAL" : "STOCK");
  const set = (patch) => onChange({ ...value, ...patch });
  const stash = useRef(null);   // the item / price of the last Replace: it comes back when Replace is pressed again after Cleaned
  const chooseCleaned = () => {
    if (value.action === "REPLACE" && (value.partId || value.partName || Number(value.price) > 0)) stash.current = { partId: value.partId, partName: value.partName, price: value.price, priceSource: value.priceSource, description: value.description, photo: value.photo };
    set({ action: "CLEANED", partId: null, partName: "", price: "", priceSource: "SERVICE", description: "", photo: "" });   // Cleaned: no item and no old price are kept
  };
  const chooseReplace = () => {
    if (value.action === "REPLACE") return;
    const b = stash.current;
    if (b) { setMode(b.partId ? "STOCK" : b.priceSource === "MANUAL" ? "MANUAL" : "STOCK"); setListOpen(!b.partId); set({ action: "REPLACE", ...b }); }
    else { setMode("STOCK"); setListOpen(true); set({ action: "REPLACE", partId: null, partName: "", price: "", priceSource: "", description: "", photo: "" }); }   // nothing picked yet: no price either
  };

  useEffect(() => {
    if (value.action !== "REPLACE" || mode !== "STOCK") return undefined;
    const t = setTimeout(async () => {
      try { setResults(await search({ kind: f.kind, q }).unwrap()); } catch (_) { setResults([]); }
    }, 300);
    return () => clearTimeout(t);
  }, [q, mode, value.action]); // eslint-disable-line react-hooks/exhaustive-deps

  const price = value.action === "CLEANED" ? f.cleanPrice : Number(value.price || 0);
  const pickPart = (p) => { set({ partId: p.id, partName: p.name, price: p.price, priceSource: "CATALOG", requested: false, photo: "", description: "" }); setListOpen(false); setQ(""); };
  const onPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try { set({ photo: await readPhoto(file) }); } catch (_) { Swal.fire({ title: "Photo", text: "Could not read this image.", icon: "error" }); }
  };

  return (
    <div className={`dc-fluid ${value.action ? "done" : ""}`}>
      <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
        <span className="dc-dot" aria-hidden="true">{value.action ? <Icon icon="mdi:check-bold" width="14" height="14" /> : null}</span>
        <div className="dc-fname me-auto">{f.label}</div>
        <div className="dc-yn">
          <button type="button" disabled={disabled} className={value.action === "CLEANED" ? "on" : ""} onClick={chooseCleaned}>Cleaned</button>
          <button type="button" disabled={disabled} className={value.action === "REPLACE" ? "on" : ""} onClick={chooseReplace}>Replace</button>
        </div>
        <div className="dc-amt"><small>Charge</small><b>{value.action ? money(price) : "—"}</b></div>
      </div>


      {value.action === "REPLACE" && (
        <div className="mt-2">
          {SHOW_MANUAL_FILTER && <div className="dc-tabs mb-2">
            <button type="button" disabled={disabled} className={mode === "STOCK" ? "on" : ""} onClick={() => setMode("STOCK")}><Icon icon="mdi:warehouse" width="18" height="18" /> Search in stock</button>
            <button type="button" disabled={disabled} className={mode === "MANUAL" ? "on" : ""} onClick={() => { setMode("MANUAL"); set({ partId: null, priceSource: "MANUAL" }); }}><Icon icon="mdi:cash-edit" width="18" height="18" /> Not in stock / manual price</button>
          </div>}

          {(!SHOW_MANUAL_FILTER || mode === "STOCK") && (
            <>
              {value.partId && (
                <div className="dc-picked mb-2"><Icon icon="mdi:check-circle" width="20" height="20" /> <strong className="me-auto">{value.partName}</strong> {money(value.price)}</div>
              )}
              <div className="input-group mb-2">
                <span className="input-group-text bg-white"><Icon icon="mdi:magnify" width="20" height="20" /></span>
                <FormControl disabled={disabled} placeholder={`Search ${f.label.toLowerCase()} (name, brand, part no)`} value={q} onFocus={() => setListOpen(true)} onChange={(e) => { setQ(e.target.value); setListOpen(true); }} />
                {isFetching && <span className="input-group-text bg-white"><Spinner animation="border" size="sm" /></span>}
              </div>
              {listOpen && <div className="dc-list">
                {results && results.length === 0 && <div className="p-3 text-muted small">No filter found in the stock list.{SHOW_MANUAL_FILTER ? " Use “Not in stock / manual price”." : ""}</div>}
                {(results || []).map((p) => (
                  <button key={p.id} type="button" disabled={disabled || p.stockQty <= 0} className={`dc-part ${value.partId === p.id ? "on" : ""}`} onClick={() => pickPart(p)}>
                    <PartThumb p={p} />
                    <span className="flex-grow-1 text-start">
                      <span className="d-block fw-semibold lh-sm">{p.name}</span>
                      <span className="small text-muted">{[p.brand, p.quality, p.partNo].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="fw-bold">{money(p.price)}</span>
                    <Badge bg={p.stockQty > 0 ? "success" : "secondary"}>{p.stockQty > 0 ? `${p.stockQty} in stock` : "Out of stock"}</Badge>
                  </button>
                ))}
              </div>}
            </>
          )}

          {SHOW_MANUAL_FILTER && mode === "MANUAL" && (
            <div className="d-grid gap-2">
              <FormControl disabled={disabled} placeholder="Filter name / part no" maxLength={200} value={value.partName || ""} onChange={(e) => set({ partName: e.target.value, partId: null, priceSource: "MANUAL" })} />
              <div className="input-group" style={{ maxWidth: 260 }}>
                <span className="input-group-text">Rs.</span>
                <FormControl disabled={disabled} type="number" min="0" step="0.01" placeholder="Price" value={value.price ?? ""} onChange={(e) => set({ price: e.target.value, partId: null, priceSource: "MANUAL" })} />
              </div>
              <FormControl as="textarea" rows={2} disabled={disabled} placeholder="Description" maxLength={1000} value={value.description || ""} onChange={(e) => set({ description: e.target.value })} />
              <div className="d-flex flex-wrap align-items-center gap-2">
                <label className={`btn btn-outline-dark ${disabled ? "disabled" : ""}`}>
                  <Icon icon="mdi:camera-plus-outline" width="20" height="20" /> {value.photo ? "Change photo" : "Upload photo"}
                  <input type="file" accept="image/*" hidden disabled={disabled} onChange={onPhoto} />
                </label>
                {value.photo && (
                  <>
                    <img src={value.photo} alt="Filter" style={{ height: 64, borderRadius: 8, border: "1px solid #e3e3e6" }} />
                    {!disabled && <Button size="sm" variant="outline-secondary" onClick={() => set({ photo: "" })}><Icon icon="mdi:close" width="16" height="16" /></Button>}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const blankFilter = (f) => {
  const s = f.saved;
  return s
    ? { action: s.action || "", partId: s.partId || null, partName: s.partName || "", price: s.price ?? "", priceSource: s.priceSource || "", description: s.description || "", photo: s.photo || "", requested: Boolean(s.requestedAt), requestedAt: s.requestedAt || null }
    : { action: "", partId: null, partName: "", price: "", priceSource: "", description: "", photo: "", requested: false, requestedAt: null };
};

/* ----------------------------- the form ----------------------------- */
function DryingForm({ data, onHide, onSaved }) {
  const { job, items, fluids, filters, options, saved, canRecord, locked } = data;
  const requests = data.requests || { lines: [], canReceive: false, pending: 0 };
  const [sent, setSent] = useState(false);                       // "Send request" was pressed in this window: closed at once, before the server answer arrives
  useEffect(() => { if (sent && requests.lines.length > 0 && requests.pending === 0) setSent(false); }, [sent, requests.lines.length, requests.pending]);
  const { can } = usePermissions();
  const canEdit = can("dryingcheck.manage");

  // a live draft (typed but not saved yet) wins over the saved values; what was REQUESTED from the stock always comes from the saved record
  const draft = data.draft && !locked ? data.draft : null;
  const [checked, setChecked] = useState(() => (draft?.checked ? draft.checked : items.filter((i) => i.checked).map((i) => i.id)));
  const [fluidVals, setFluidVals] = useState(() => Object.fromEntries(fluids.map((f) => [f.id, { quality: f.quality, level: f.level, action: f.action, litres: f.litres, partId: f.partId || null, partName: f.partName || "", itemPrice: f.itemPrice ?? null, itemUnit: f.itemUnit || "", requested: Boolean(f.requestedAt), requestedAt: f.requestedAt || null, ...(draft?.fluids?.[f.id] ? { ...draft.fluids[f.id], requested: Boolean(f.requestedAt), requestedAt: f.requestedAt || null } : {}) }])));
  const [filterVals, setFilterVals] = useState(() => Object.fromEntries(filters.map((f) => { const b = blankFilter(f); const dv = draft?.filters?.[f.kind]; return [f.kind, dv ? { ...b, ...dv, requested: b.requested, requestedAt: b.requestedAt } : b]; })));
  const [goInspection, setGoInspection] = useState(draft && draft.goInspection !== undefined && draft.goInspection !== null ? draft.goInspection : saved?.goInspection === true ? true : saved?.goInspection === false ? false : null);
  const [showEdit, setShowEdit] = useState(false);
  const [showPrices, setShowPrices] = useState(false);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const [save, { isLoading: saving }] = useSaveDryingCheckMutation();
  const [saveDraft] = useSaveDryingDraftMutation();
  const [live, setLive] = useState(draft ? { state: "restored", at: draft.updatedAt } : { state: "idle", at: null });   // idle | saving | saved | error | restored
  const liveFirst = useRef(true);
  const [receive, { isLoading: receiving }] = useReceiveDryingRequestMutation();
  const errRef = useRef(null);

  const validIds = useMemo(() => new Set(items.map((i) => i.id)), [items]);
  const done = checked.filter((id) => validIds.has(id)).length;
  const total = items.length;
  const all = total > 0 && done === total;
  const readOnly = !canRecord;
  // ONE request for everything that was added (fluids + filters): the stage is saved as a draft and the lines go to Logistic & Stock together
  const reqFluids = fluids.filter((f) => ["Top up", "Replace"].includes(fluidVals[f.id]?.action) && fluidVals[f.id]?.partId);   // only a fluid with an item picked from the stock is requested (no item = nothing to take from the stock)
  const reqFilters = filters.filter((f) => filterVals[f.kind]?.action === "REPLACE");
  const reqCount = reqFluids.length + reqFilters.length;
  // the request list follows the form LIVE: what the form asks for now (with its status if it was already sent), and what will be removed when the request is sent again
  const liveLines = [
    ...reqFluids.map((f) => { const v = fluidVals[f.id] || {}; return { key: `f${f.id}`, name: `${v.partName || f.name} - ${v.action} ${v.litres} L`.slice(0, 200) }; }),
    ...reqFilters.map((f) => { const v = filterVals[f.kind] || {}; return { key: `k${f.kind}`, name: String(v.partName || v.description || `${f.kind} filter`).slice(0, 200) }; }),
  ];
  const sentByName = new Map(requests.lines.map((l) => [l.name, l]));
  const liveNames = new Set(liveLines.map((x) => x.name));
  const dropped = requests.lines.filter((l) => !liveNames.has(l.name) && l.status === "WAITING");   // sent earlier, not issued yet, not in the form any more
  // everything that needs a part from the stock must be requested, issued by Inventory and received here: the rest of the stage (charges, Go to Inspection, Complete) stays closed until then
  const received = requests.lines.length >= reqCount && requests.pending === 0 && !sent;
  const blocked = reqCount > 0 && !received;
  const lockNote = reqCount === 0 ? "" : sent || requests.lines.length > 0 ? (requests.canReceive ? "Check the items, then press Receive." : "Waiting until Inventory issues the items.") : "Press “Send request” first, then wait until Inventory issues the items and press Receive.";
  const fluidSet = fluids.filter((f) => { const v = fluidVals[f.id] || {}; return v.quality && v.level && v.action; }).length;
  const filterSet = filters.filter((f) => filterVals[f.kind]?.action).length;
  const refs = { ext: useRef(null), fluid: useRef(null), filter: useRef(null), review: useRef(null) };
  const go = (k) => refs[k].current?.scrollIntoView({ behavior: "smooth", block: "start" });
  const steps = [
    { key: "ext", label: "Exterior", cap: `${done} / ${total} done`, ok: all },
    { key: "fluid", label: "Fluids", cap: `${fluidSet} / ${fluids.length} checked`, ok: fluids.length > 0 && fluidSet === fluids.length },
    { key: "filter", label: "Filters", cap: `${filterSet} / ${filters.length} checked`, ok: filters.length > 0 && filterSet === filters.length },
    { key: "review", label: "Review", cap: blocked ? "Waiting for parts" : goInspection === true ? "Ready" : "Choose next step", ok: goInspection === true && !blocked },
  ];

  const charge = useMemo(() => {
    const fl = fluids.reduce((s, f) => s + fluidCost(f, fluidVals[f.id]), 0);
    const fi = filters.reduce((s, f) => {
      const v = filterVals[f.kind];
      return s + (v?.action === "CLEANED" ? f.cleanPrice : v?.action === "REPLACE" ? Number(v.price || 0) : 0);
    }, 0);
    return { fl, fi, sum: fl + fi };
  }, [fluids, filters, fluidVals, filterVals]);

  useEffect(() => { if (tick) errRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }, [tick]);
  const fail = (m) => { setError(m); setTick((t) => t + 1); };
  const toggle = (id) => { setError(""); setChecked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id])); };
  const setAll = (on) => { setError(""); setChecked(on ? items.map((i) => i.id) : []); };

  const buildBody = (complete, fOv = {}, flOv = {}) => ({

        jobId: job.id,

        checkedItemIds: checked.filter((id) => validIds.has(id)),

        fluids: fluids.map((f) => { const v = ({ ...(fluidVals[f.id] || {}), ...(fOv[f.id] || {}) }); return { fluidId: f.id, quality: v.quality, level: v.level, action: v.action, litres: v.litres, partId: v.partId || undefined, requested: v.requested === true }; }),

        filters: filters.map((f) => {

          const v = ({ ...filterVals[f.kind], ...(flOv[f.kind] || {}) });

          return { kind: f.kind, action: v.action || undefined, partId: v.partId || undefined, partName: v.partName || undefined, price: v.priceSource === "MANUAL" ? v.price : undefined, priceSource: v.priceSource || undefined, description: v.description || undefined, photo: v.photo || undefined, requested: v.requested };

        }),

        goInspection: goInspection === true,

        complete,

      });


  // LIVE SAVE: everything typed here is stored on the server about a second after the last change (this stage takes a long time).
  // It is only a draft: stock, requests and the invoice change when the stage is saved / sent / completed, as before.
  useEffect(() => {
    if (liveFirst.current) { liveFirst.current = false; return undefined; }
    if (readOnly || locked) return undefined;
    setLive((p) => ({ ...p, state: "saving" }));
    const t = setTimeout(async () => {
      try {
        const r = await saveDraft({ jobId: job.id, draft: { checked: checked.filter((id) => validIds.has(id)), fluids: fluidVals, filters: filterVals, goInspection } }).unwrap();
        setLive({ state: "saved", at: r?.savedAt || new Date().toISOString() });
      } catch { setLive((p) => ({ ...p, state: "error" })); }
    }, 1000);
    return () => clearTimeout(t);
  }, [checked, fluidVals, filterVals, goInspection]); // eslint-disable-line react-hooks/exhaustive-deps

  const doReceive = async () => {
    setError("");
    try {
      const res = await receive(job.id).unwrap();
      if (!res?.requests || res.requests.pending === 0) setSent(false);
      Swal.fire({ title: "Items received", icon: "success", timer: 1400, showConfirmButton: false });
    } catch (ex) { fail(ex?.data?.message || "Could not confirm the receipt."); }
  };
  const sendAll = async () => {
    setError("");
    // the request goes to Inventory only when the customer has approved the extra charges
    const ask = reqCount === 0 ? { isConfirmed: true } : await Swal.fire({   // nothing left to request (only removing the old lines): no customer question
      title: "Customer approval",
      html: `Has the customer approved these extra items?<div class="mt-2 fw-bold">${money(charge.sum)}</div><div class="small text-muted mt-1">${[...reqFluids.map((f) => f.name), ...reqFilters.map((f) => f.label)].join(", ")}</div>`,
      icon: "question", showCancelButton: true, confirmButtonText: "Yes, approved", cancelButtonText: "No", confirmButtonColor: "#111", cancelButtonColor: "#6b7280", reverseButtons: true,
    });
    if (!ask.isConfirmed) return;
    try {
      await save({ ...buildBody(false, Object.fromEntries(reqFluids.map((f) => [f.id, { requested: true }])), Object.fromEntries(reqFilters.map((f) => [f.kind, { requested: true }]))), customerApproved: true }).unwrap();   // "Yes, approved" is recorded on the request lines: Inventory can issue only after it
      const now = new Date().toISOString();
      setFluidVals((p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, { ...v, requested: reqFluids.some((f) => String(f.id) === k), requestedAt: reqFluids.some((f) => String(f.id) === k) ? now : null }])));
      setFilterVals((p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, { ...v, requested: reqFilters.some((f) => f.kind === k), requestedAt: reqFilters.some((f) => f.kind === k) ? now : null }])));
      if (reqCount) setSent(true);
      Swal.fire({ title: reqCount ? `Request sent to Logistic & Stock (${reqCount} item${reqCount === 1 ? "" : "s"})` : "Saved", icon: "success", timer: 1600, showConfirmButton: false });
    } catch (ex) {
      fail(ex?.data?.message || "Could not send the request.");
    }
  };

  const submit = async (complete) => {
    setError("");
    if (complete) {
      if (!all) return fail("Tick every item of the exterior drying inspection.");
      for (const f of fluids) {
        const v = fluidVals[f.id] || {};
        if (!v.quality || !v.level || !v.action) return fail(`Select the quality, fluid level and action of ${f.name}.`);
      }
      for (const f of filters) {
        const v = filterVals[f.kind];
        if (!v?.action) return fail(`Select Cleaned or Replace for ${f.label}.`);
        if (v.action === "REPLACE" && !v.partId && !(v.partName?.trim() && Number(v.price) > 0)) return fail(`${f.label}: select the filter from the stock, or enter its name and price.`);
      }
      if (goInspection !== true) return fail("Select Yes for “Go to Inspection”.");
    }
    try {
      const res = await save(buildBody(complete)).unwrap();
      await Swal.fire({
        title: complete ? "Drying area completed!" : "Saved",
        text: complete ? (res.stageCompleted ? `${job.jobNo} moved to the next stage.` : "Updated.") : "You can complete it later.",
        icon: "success", timer: 1600, showConfirmButton: false,
      });
      onSaved?.({ jobId: job.id, stageCompleted: Boolean(res.stageCompleted) });
      onHide();
    } catch (ex) {
      fail(ex?.data?.message || "Failed to save.");
    }
  };

  return (
    <>
      <style>{`
        .jc-card { background: #fff; border: 1px solid #e3e3e6; border-left: 5px solid #c8102e; border-radius: 14px; padding: 14px 16px; margin-bottom: 14px; box-shadow: 0 4px 14px -10px rgba(15,23,42,.45); }
        .jc-title { font-weight: 800; letter-spacing: .04em; text-transform: uppercase; font-size: .85rem; color: #111; display: flex; align-items: center; gap: 8px; }
        .jc-title svg { color: #c8102e; }
        .jc-group { font-weight: 700; font-size: .78rem; text-transform: uppercase; color: #6b7280; letter-spacing: .05em; margin: 12px 0 6px; }
        .jc-row { display: flex; align-items: center; gap: 12px; width: 100%; text-align: left; min-height: 52px; padding: 8px 14px; margin-bottom: 8px; border: 2px solid #e3e3e6; border-radius: 12px; background: #fff; transition: all .12s; }
        .jc-row:hover:not(:disabled) { border-color: #111; }
        .jc-row.on { border-color: #16a34a; background: #f0fdf4; }
        /* the exterior drying items: 3 per row (2 on a tablet, 1 on a phone) */
        .dc-checks { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0 10px; }
        .dc-checks .jc-row { min-height: 48px; padding: 6px 12px; }
        @media (max-width: 767.98px) { .dc-checks { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        @media (max-width: 420px) { .dc-checks { grid-template-columns: minmax(0, 1fr); } }
        .jc-box { width: 26px; height: 26px; border-radius: 8px; border: 2px solid #9ca3af; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; color: #fff; }
        .jc-row.on .jc-box { background: #16a34a; border-color: #16a34a; }
        .jc-label { font-weight: 600; color: #111; flex: 1; }
        .dc-fluid { border: 1.5px solid #e3e3e6; border-radius: 12px; padding: 12px 14px; margin-bottom: 10px; background: #fafafa; }
        .dc-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; }
        /* tablet: 3 per row, phone: 2 per row; the last cell (price) always takes the rest of its row */
        .dc-cell { min-width: 0; }
        .dc-cell .form-select { min-width: 0; }
        @media (max-width: 991.98px) { .dc-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } .dc-grid .dc-cell:last-child { grid-column: span 2; } }
        @media (max-width: 575.98px) {
          .dc-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .dc-fluid { padding: 10px; }
          .dc-yn { width: 100%; }
          .dc-yn button { flex: 1; padding: 0 10px; justify-content: center; }
          .dc-tabs button { flex: 1 1 100%; justify-content: center; }
          .dc-fluid .dc-price { min-width: 0 !important; width: 100%; }
          .dc-part { flex-wrap: wrap; }
          .dc-part > .flex-grow-1 { flex: 1 1 calc(100% - 64px); }
        }
        .dc-lbl { display: block; font-size: .7rem; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; color: #6b7280; margin-bottom: 3px; }
        .dc-price { min-height: 46px; display: flex; align-items: center; justify-content: center; border-radius: 12px; background: #111; color: #fff; font-weight: 800; box-shadow: inset 0 -3px 0 #c8102e; padding: 0 12px; white-space: nowrap; }
        .dc-yn { display: flex; gap: 8px; }
        .dc-yn button, .dc-tabs button { min-height: 44px; padding: 0 18px; border-radius: 12px; border: 2px solid #d4d4d8; background: #fff; font-weight: 700; display: inline-flex; align-items: center; gap: 6px; }
        .dc-yn button.on, .dc-tabs button.on { background: #16a34a; border-color: #16a34a; color: #fff; }
        .dc-yn button.on.red { background: #c8102e; border-color: #c8102e; }
        .dc-tabs { display: flex; flex-wrap: wrap; gap: 8px; }
        .dc-tabs button.on { background: #111; border-color: #111; }
        .dc-list { max-height: 240px; overflow-y: auto; border: 1px solid #e3e3e6; border-radius: 12px; background: #fff; }
        .dc-part { display: flex; align-items: center; gap: 10px; width: 100%; border: 0; border-bottom: 1px solid #f1f1f3; background: #fff; padding: 8px 12px; }
        .dc-part:hover:not(:disabled) { background: #f4f4f5; }
        .dc-part:disabled { opacity: .55; }
        .dc-part.on { background: #f0fdf4; }
        .dc-picked { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-radius: 12px; border: 2px solid #16a34a; background: #f0fdf4; color: #166534; }
        .tc-yn { display: flex; gap: 10px; }
        .tc-yn button { flex: 1; min-height: 52px; border-radius: 12px; border: 2px solid #d4d4d8; background: #fff; font-weight: 800; letter-spacing: .04em; display: flex; align-items: center; justify-content: center; gap: 8px; }
        .tc-yn button:hover:not(:disabled) { border-color: #111; }
        .tc-yn button.yes.on { background: #16a34a; border-color: #16a34a; color: #fff; }
        .tc-yn button.no.on { background: #f59e0b; border-color: #f59e0b; color: #111; }

        /* ---- Drying Area redesign ---- */
        .dc-steps { position: sticky; top: -18px; z-index: 6; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin: -4px -4px 14px; padding: 10px 4px; background: rgba(246,246,247,.92); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }
        .dc-step { display: flex; align-items: center; gap: 10px; text-align: left; padding: 8px 10px; border-radius: 12px; border: 1.5px solid #e3e3e6; background: #fff; min-width: 0; }
        .dc-step:hover { border-color: #111; }
        .dc-step .n { width: 28px; height: 28px; border-radius: 50%; background: #e5e7eb; color: #374151; display: inline-flex; align-items: center; justify-content: center; font-weight: 800; font-size: .85rem; flex-shrink: 0; }
        .dc-step.ok .n { background: #111; color: #fff; }
        .dc-step b { display: block; font-size: .82rem; line-height: 1.1; color: #111; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .dc-step small { color: #6b7280; font-size: .72rem; }
        @media (max-width: 575.98px) {
          .dc-steps { top: -14px; gap: 6px; margin-bottom: 10px; padding: 8px 2px; }
          .dc-step { flex-direction: column; justify-content: center; gap: 3px; padding: 6px 2px; text-align: center; }
          .dc-step .n { width: 24px; height: 24px; font-size: .78rem; }
          .dc-step b { font-size: .72rem; }
          .dc-step small { display: none; }
        }
        .dc-job { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; background: #fff; border: 1px solid #e3e3e6; border-radius: 16px; padding: 12px 16px; margin-bottom: 14px; }
        .dc-sec { background: #fff; border: 1px solid #e3e3e6; border-radius: 16px; margin-bottom: 14px; box-shadow: 0 6px 18px -14px rgba(15,23,42,.5); scroll-margin-top: 78px; }
        .dc-sec > .hd { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 12px; padding: 14px 16px; border-bottom: 1px solid #eef0f2; }
        .dc-sec > .bd { padding: 14px 16px; }
        .dc-sec > .hd > .me-auto { flex: 1 1 220px; min-width: 0; }
        .dc-sec .num { width: 30px; height: 30px; border-radius: 50%; background: #111; color: #fff; display: inline-flex; align-items: center; justify-content: center; font-weight: 800; font-size: .9rem; flex-shrink: 0; }
        .dc-sec .num.ok { background: #16a34a; }
        .dc-sec .ttl { font-weight: 800; font-size: 1rem; color: #111; line-height: 1.15; }
        .dc-sec .sub { font-size: .78rem; color: #6b7280; }
        .dc-pill { display: inline-flex; align-items: center; gap: 4px; font-size: .75rem; font-weight: 700; padding: 3px 10px; border-radius: 999px; background: #eef0f2; color: #374151; white-space: nowrap; }
        .dc-pill.ok { background: #dcfce7; color: #166534; }
        .dc-pill.wait { background: #fef3c7; color: #92400e; }
        .dc-fluid { border: 1.5px solid #e3e3e6; border-radius: 14px; padding: 12px 14px; margin-bottom: 10px; background: #fff; transition: border-color .15s; }
        .dc-fluid.done { border-color: #cfd4da; background: #fcfcfd; }
        .dc-fhead { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
        .dc-dot { width: 22px; height: 22px; border-radius: 50%; border: 2px solid #cbd5e1; display: inline-flex; align-items: center; justify-content: center; color: #fff; flex-shrink: 0; }
        .dc-fluid.done .dc-dot { background: #16a34a; border-color: #16a34a; }
        .dc-fname { font-weight: 800; color: #111; line-height: 1.15; }
        .dc-fsub { font-size: .76rem; color: #6b7280; }
        .dc-amt { text-align: right; min-width: 104px; }
        .dc-amt small { display: block; font-size: .66rem; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; color: #6b7280; }
        .dc-amt b { font-size: 1.05rem; color: #111; white-space: nowrap; }
        .dc-segs { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap: 10px; }   /* as many groups per row as fit; a group never gets narrower than 320px */
        .dc-seg { display: flex; background: #f1f2f4; border-radius: 12px; padding: 3px; gap: 3px; }
        .dc-seg button { flex: 1 1 auto; min-width: 0; min-height: 40px; white-space: nowrap; border: 0; border-radius: 9px; background: transparent; color: #374151; font-weight: 600; font-size: .86rem; padding: 0 6px; }
        .dc-seg button:hover:not(:disabled):not(.on) { background: #e5e7eb; }
        .dc-seg button.on { background: #111; color: #fff; box-shadow: 0 2px 6px -2px rgba(0,0,0,.5); }
        .dc-seg button:disabled { opacity: .6; }
        .dc-litres { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin-top: 10px; padding-top: 10px; border-top: 1px dashed #e3e3e6; }
        .dc-litres.off { opacity: .55; }
        .dc-step-ctl, .dc-litres .dc-step { display: inline-flex; align-items: center; border: 1.5px solid #c4c4ca; border-radius: 12px; overflow: hidden; background: #fff; }
        .dc-litres .dc-step button { width: 42px; height: 42px; border: 0; background: #f1f2f4; display: inline-flex; align-items: center; justify-content: center; color: #111; }
        .dc-litres .dc-step button:hover:not(:disabled) { background: #e5e7eb; }
        .dc-litres .dc-step input { width: 78px; height: 42px; border: 0; text-align: center; font-weight: 700; outline: none; background: #fff; }
        .dc-yn { background: #f1f2f4; border-radius: 12px; padding: 3px; gap: 3px; }
        .dc-yn button { min-height: 40px; border: 0; background: transparent; border-radius: 9px; padding: 0 16px; font-weight: 600; color: #374151; }
        .dc-yn button.on, .dc-yn button.on.red { background: #111; color: #fff; border: 0; }
        .dc-tabs button { min-height: 42px; border-width: 1.5px; font-weight: 600; }
        .dc-tabs button.on { background: #111; border-color: #111; color: #fff; }
        .dc-picked { border-color: #cfd4da; background: #f8fafc; color: #111; }
        .dc-picked svg { color: #16a34a; }
        .dc-part.on { background: #f1f5f9; }
        .dc-checks .jc-row { border-width: 1.5px; border-radius: 12px; }
        .dc-checks .jc-row.on { border-color: #111; background: #f8fafc; }
        .dc-checks .jc-row.on .jc-box { background: #111; border-color: #111; }
        .dc-sumrow { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #eef0f2; }
        .dc-tot { display: flex; justify-content: space-between; align-items: center; padding: 12px 14px; margin-top: 8px; border-radius: 12px; background: #111; color: #fff; }
        .dc-tot b { font-size: 1.25rem; }
        .dc-reqline { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border: 1.5px solid #e3e3e6; border-radius: 12px; margin-bottom: 8px; background: #fff; }
        .dc-foot-total { margin-right: auto; line-height: 1.1; }
        .dc-foot-total small { display: block; font-size: .68rem; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; color: #6b7280; }
        .dc-foot-total b { font-size: 1.15rem; color: #111; }
        @media (max-width: 575.98px) {
          .cm-modal .modal-footer { padding: 8px 12px; gap: 8px; flex-wrap: wrap; }
          .cm-modal .modal-footer > * { margin: 0; }
          .dc-foot-total { flex: 1 1 100%; display: flex; justify-content: space-between; align-items: baseline; }
          .cm-modal .modal-footer .btn { min-height: 44px; padding: 0 12px; }
          .cm-modal .modal-footer .cm-cancel { flex: 0 0 auto; }
          .cm-modal .modal-footer .btn-outline-success { flex: 1 1 0; }
          .cm-modal .modal-footer .btn-success { flex: 2 1 0; }
        }
      `}</style>
      <Modal.Body className="bg-light">
        <div className="dc-job">
          <span className="d-inline-flex px-3 py-1 fw-bolder" style={{ background: "#facc15", border: "2px solid #111", borderRadius: 8, letterSpacing: ".08em", fontSize: "1.1rem" }}>{job.regNo}</span>
          <div className="me-auto">
            <div className="fw-bold">{job.jobNo}</div>
            <div className="small text-muted">{job.customerName}</div>
          </div>
          {saved?.completedAt && <span className="dc-pill ok"><Icon icon="mdi:check-decagram" width="16" height="16" /> Completed</span>}
          {canEdit && <Button size="sm" variant="outline-dark" onClick={() => setShowPrices(true)}><Icon icon="mdi:cash-edit" width="18" height="18" /> Prices</Button>}
        </div>

        <div className="dc-steps" role="navigation" aria-label="Drying area steps">
          {steps.map((x, n) => (
            <button key={x.key} type="button" className={`dc-step ${x.ok ? "ok" : ""}`} onClick={() => go(x.key)}>
              <span className="n">{x.ok ? <Icon icon="mdi:check-bold" width="16" height="16" /> : n + 1}</span>
              <span style={{ minWidth: 0 }}><b>{x.label}</b><small>{x.cap}</small></span>
            </button>
          ))}
        </div>

        {locked && <Alert variant="info" className="py-2">This stage is completed. Only the administrator can change it.</Alert>}
        {!locked && !canRecord && <Alert variant="info" className="py-2">This job has not reached this stage yet.</Alert>}
        {error && <Alert ref={errRef} variant="danger" className="py-2" dismissible onClose={() => setError("")}>{error}</Alert>}

        {/* 1. Exterior drying inspection */}
        <section className="dc-sec" ref={refs.ext}>
          <div className="hd">
            <span className={`num ${all ? "ok" : ""}`}>{all ? <Icon icon="mdi:check-bold" width="16" height="16" /> : 1}</span>
            <div className="me-auto"><div className="ttl">Exterior Drying Inspection</div><div className="sub">Tap each area once it is dry and clean</div></div>
            <span className={`dc-pill ${all ? "ok" : ""}`}>{done} / {total}</span>
            {!readOnly && (
              <>
                <Button size="sm" variant="outline-dark" onClick={() => setAll(!all)}>{all ? "Clear all" : "Tick all"}</Button>
                {canEdit && <Button size="sm" variant="dark" onClick={() => setShowEdit(true)}><Icon icon="mdi:playlist-edit" width="18" height="18" /> Edit checklist</Button>}
              </>
            )}
          </div>
          <div className="bd">
            {total === 0 && <Alert variant="warning" className="py-2 small mb-0">No items in the checklist yet.{canEdit ? " Use “Edit checklist” to add them." : ""}</Alert>}
            {groupItems(items).map((g) => (
              <div key={g.name || "_"}>
                {g.name && <div className="jc-group">{g.name}</div>}
                <div className="dc-checks">
                  {g.items.map((i) => {
                    const on = checked.includes(i.id);
                    return (
                      <button key={i.id} type="button" className={`jc-row ${on ? "on" : ""}`} disabled={readOnly} onClick={() => toggle(i.id)} aria-pressed={on}>
                        <span className="jc-box">{on && <Icon icon="mdi:check-bold" width="18" height="18" />}</span>
                        <span className="jc-label">{i.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 2. Fluid level inspection */}
        <section className="dc-sec" ref={refs.fluid}>
          <div className="hd">
            <span className={`num ${steps[1].ok ? "ok" : ""}`}>{steps[1].ok ? <Icon icon="mdi:check-bold" width="16" height="16" /> : 2}</span>
            <div className="me-auto"><div className="ttl">Fluid Level Inspection</div><div className="sub">Quality, level and action for each fluid. The charge is worked out from the litres.</div></div>
            <span className={`dc-pill ${steps[1].ok ? "ok" : ""}`}>{fluidSet} / {fluids.length} checked</span>
          </div>
          <div className="bd">
            {fluids.length === 0 && <Alert variant="warning" className="py-2 small mb-0">No fluids set up.</Alert>}
            {fluids.map((f) => (
              <FluidRow key={f.id} f={f} opt={options} disabled={readOnly} value={fluidVals[f.id]} onChange={(v) => { setError(""); setFluidVals((p) => ({ ...p, [f.id]: v })); }} />
            ))}
          </div>
        </section>

        {/* 3. Filters */}
        <section className="dc-sec" ref={refs.filter}>
          <div className="hd">
            <span className={`num ${steps[2].ok ? "ok" : ""}`}>{steps[2].ok ? <Icon icon="mdi:check-bold" width="16" height="16" /> : 3}</span>
            <div className="me-auto"><div className="ttl">Check Filters</div><div className="sub">Cleaned, or replace from the stock</div></div>
            <span className={`dc-pill ${steps[2].ok ? "ok" : ""}`}>{filterSet} / {filters.length} checked</span>
          </div>
          <div className="bd">
            {filters.map((f) => (
              <FilterCard key={f.kind} f={f} disabled={readOnly} value={filterVals[f.kind]} onChange={(v) => { setError(""); setFilterVals((p) => ({ ...p, [f.kind]: v })); }} />
            ))}
          </div>
        </section>

        {/* Parts from Logistic & Stock */}
        {!readOnly && (
          <section className="dc-sec">
            <div className="hd">
              <span className="num" style={{ background: "#475569" }}><Icon icon="mdi:package-variant" width="16" height="16" /></span>
              <div className="me-auto"><div className="ttl">Parts from Logistic &amp; Stock</div><div className="sub">Send the fluids and filters you need in one request</div></div>
              {reqCount + requests.lines.length > 0 && <span className={`dc-pill ${blocked ? "wait" : "ok"}`}>{blocked ? (requests.lines.length ? `${requests.pending} pending` : "Not sent yet") : "All received"}</span>}
            </div>
            <div className="bd">
              <div className="small text-muted mb-2">{reqCount ? `${reqCount} item${reqCount === 1 ? "" : "s"} will be requested: ${[...reqFluids.map((f) => f.name), ...reqFilters.map((f) => f.label)].join(", ")}` : "Pick Top up / Replace on the fluids and Replace on the filters, then send them all together to the Logistic and Stock department."}</div>
              {liveLines.map((x) => {
                const l = sentByName.get(x.name);
                return (
                  <div key={x.key} className="dc-reqline">
                    <span className="me-auto fw-semibold">{x.name}{l && l.qty > 1 ? ` × ${l.qty}` : ""}</span>
                    {l ? <span className={`dc-pill ${l.status === "RECEIVED" ? "ok" : l.status === "ISSUED" ? "" : "wait"}`}>{l.status === "RECEIVED" ? "Received" : l.status === "ISSUED" ? "Issued - ready to receive" : "Waiting for Inventory"}</span>
                      : <span className="dc-pill wait">Not sent yet</span>}
                  </div>
                );
              })}
              {/* sent earlier and already issued / received: they stay (the stock moved) */}
              {requests.lines.filter((l) => !liveNames.has(l.name) && l.status !== "WAITING").map((l) => (
                <div key={`s${l.id}`} className="dc-reqline">
                  <span className="me-auto fw-semibold">{l.name}{l.qty > 1 ? ` × ${l.qty}` : ""}</span>
                  <span className={`dc-pill ${l.status === "RECEIVED" ? "ok" : ""}`}>{l.status === "RECEIVED" ? "Received" : "Issued - ready to receive"}</span>
                </div>
              ))}
              {dropped.map((l) => (
                <div key={`d${l.id}`} className="dc-reqline" style={{ opacity: 0.7 }}>
                  <span className="me-auto" style={{ textDecoration: "line-through" }}>{l.name}{l.qty > 1 ? ` × ${l.qty}` : ""}</span>
                  <span className="dc-pill wait">Removed when you press Send request</span>
                </div>
              ))}
              <div className="d-flex flex-wrap align-items-center gap-2 mt-2">
                <Button variant="dark" disabled={saving || (reqCount === 0 && dropped.length === 0)} onClick={sendAll}>
                  <Icon icon="mdi:send-outline" width="20" height="20" /> {saving ? "Sending..." : reqCount ? `Send request (${reqCount})` : dropped.length ? "Update request" : "Send request"}
                </Button>
                {requests.lines.length > 0 && (
                  <Button variant="outline-dark" disabled={!requests.canReceive || receiving} onClick={doReceive}>
                    <Icon icon="mdi:package-down" width="20" height="20" /> {receiving ? "Saving..." : "Receive"}
                  </Button>
                )}
                {blocked && <span className="small text-muted">{lockNote}</span>}
              </div>
            </div>
          </section>
        )}

        {/* 4. Review: extra charges + go to inspection (closed until the requested items are received) */}
        <section className="dc-sec" ref={refs.review} style={blocked ? { opacity: 0.55, pointerEvents: "none", userSelect: "none" } : undefined} aria-disabled={blocked}>
          <div className="hd">
            <span className={`num ${steps[3].ok ? "ok" : ""}`}>{steps[3].ok ? <Icon icon="mdi:check-bold" width="16" height="16" /> : 4}</span>
            <div className="me-auto"><div className="ttl">Extra charges &amp; next step</div><div className="sub">{blocked ? "Locked until the requested items are issued and received" : "Check the charges, then choose what happens next"}</div></div>
            {blocked && <span className="dc-pill wait"><Icon icon="mdi:lock-outline" width="14" height="14" /> Locked</span>}
          </div>
          <div className="bd">
            <div className="dc-sumrow"><span className="text-muted">Fluids</span><strong>{money(charge.fl)}</strong></div>
            <div className="dc-sumrow"><span className="text-muted">Filters</span><strong>{money(charge.fi)}</strong></div>
            <div className="dc-tot"><span className="fw-semibold">Total extra charges</span><b>{money(charge.sum)}</b></div>

            <div className="dc-lbl mt-3">Go to Inspection</div>
            <div className="tc-yn">
              <button type="button" className={`yes ${goInspection === true ? "on" : ""}`} disabled={readOnly} onClick={() => { setError(""); setGoInspection(true); }}><Icon icon="mdi:check-circle-outline" width="22" height="22" /> YES</button>
              <button type="button" className={`no ${goInspection === false ? "on" : ""}`} disabled={readOnly} onClick={() => { setError(""); setGoInspection(false); }}><Icon icon="mdi:clock-outline" width="22" height="22" /> NOT YET</button>
            </div>
            {goInspection === false && <div className="small text-muted mt-2">The job stays in the drying area. Save now and complete it when it is ready for the inspection.</div>}
          </div>
        </section>
      </Modal.Body>

      <Modal.Footer>
        <div className="dc-foot-total"><small>Extra charges</small><b>{money(charge.sum)}</b></div>
        {!readOnly && live.state !== "idle" && (
          <span className="small me-auto d-inline-flex align-items-center gap-1" style={{ color: live.state === "error" ? "#b91c1c" : "#4b5563" }} aria-live="polite">
            {live.state === "saving" ? <><Spinner animation="border" size="sm" /> Saving...</>
              : live.state === "error" ? <><Icon icon="mdi:cloud-off-outline" width="16" height="16" /> Not saved yet. It will retry when you change something</>
              : <><Icon icon="mdi:cloud-check-outline" width="16" height="16" /> {live.state === "restored" ? "Your earlier entries were restored" : "Saved"}{live.at ? ` · ${new Date(live.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : ""}</>}
          </span>
        )}
        <Button variant="light" className="cm-cancel" onClick={onHide} disabled={saving}>Cancel</Button>
        {!readOnly && (
          <>
            <Button variant="outline-success" onClick={() => submit(false)} disabled={saving}><Icon icon="mdi:content-save-outline" width="20" height="20" /> {saving ? "Saving..." : "Save"}</Button>
            <Button variant="success" onClick={() => submit(true)} disabled={saving || blocked} title={blocked ? "Send the request and receive the items first" : undefined}><Icon icon="mdi:check-circle-outline" width="20" height="20" /> Complete<span className="d-none d-sm-inline"> &amp; go to Inspection</span></Button>
          </>
        )}
      </Modal.Footer>

      {showEdit && <ManageItems department={{ id: job.departmentId, name: job.departmentName }} onHide={() => setShowEdit(false)} />}
      {showPrices && <ManagePrices onHide={() => setShowPrices(false)} />}
    </>
  );
}

/* ----------------------------- the window ----------------------------- */
export default function WashDryingAreaModal({ jobId, onHide, onSaved }) {
  // The window checks the server again only while something requested from Inventory is still not received (every 15 s, and not while the tab is hidden), so it stays light; the Refresh button does it at once
  const [pollMs, setPollMs] = useState(0);
  const { data, isLoading, isError, error, refetch, isFetching } = useGetDryingCheckQuery(jobId, { skip: !jobId, refetchOnMountOrArgChange: true, pollingInterval: pollMs, skipPollingIfUnfocused: true, refetchOnFocus: true, refetchOnReconnect: true });
  const waitingParts = Boolean(data?.requests?.lines?.length) && (data.requests.pending || 0) > 0;
  useEffect(() => { setPollMs(jobId && waitingParts ? 15000 : 0); }, [jobId, waitingParts]);
  return (
    <Modal show={Boolean(jobId)} onHide={onHide} size="xl" fullscreen="xl-down" scrollable centered backdrop="static" dialogClassName="cm-modal">
      <style>{`
        @media (min-width: 992px) { .modal-dialog.cm-modal { --bs-modal-width: 860px; } }
        .cm-modal .modal-content { border: 0; border-radius: 18px; overflow: hidden; box-shadow: 0 24px 60px -18px rgba(0,0,0,.6); }
        .cm-modal .cm-head { background: linear-gradient(135deg,#0a0a0a 0%,#7a0a14 55%,#c8102e 100%); color: #fff; border: 0; padding: 16px 22px; }
        .cm-modal .modal-body { background: #f6f6f7 !important; padding: 18px 22px; }
        .cm-modal .modal-footer { background: #f6f6f7; border-top: 1px solid #e3e3e6; padding: 12px 22px; }
        .cm-modal .btn-outline-success { color: #111; border: 1.5px solid #111; border-radius: 12px; font-weight: 600; background: #fff; min-height: 46px; padding: 0 20px; }
        .cm-modal .btn-outline-success:hover { color: #fff; background: #111; border-color: #111; }
        .cm-modal .modal-footer .btn-success { color: #fff !important; border: 0 !important; border-radius: 12px; font-weight: 700; min-height: 46px; padding: 0 22px; background: linear-gradient(135deg,#000000 0%,#1c1c1c 50%,#3d3d3d 100%); box-shadow: inset 0 -3px 0 #c8102e, 0 8px 18px -8px rgba(0,0,0,.6); }
        .cm-modal .cm-cancel { border-radius: 12px; min-height: 46px; padding: 0 20px; font-weight: 600; background: #fff; color: #111; border: 1.5px solid #c4c4ca; }
        .cm-modal .form-control { border-radius: 12px; border: 1.5px solid #c4c4ca; min-height: 46px; }
        .cm-modal .form-control:focus { border-color: #c8102e; box-shadow: 0 0 0 4px rgba(200,16,46,.15); }
        .cm-modal .form-check-input:checked { background-color: #16a34a; border-color: #16a34a; }
        @keyframes dr-spin { to { transform: rotate(360deg); } } .dr-spin { animation: dr-spin .8s linear infinite; }
      `}</style>
      <Modal.Header closeButton closeVariant="white" className="cm-head">
        <Modal.Title className="fs-5 d-flex align-items-center gap-2 text-white">
          <Icon icon="mdi:car-wash" width="28" height="28" />
          Drying Area
          {data && <span className="fw-normal small" style={{ color: "rgba(255,255,255,.75)" }}>· {data.job.departmentName}</span>}
          {data && (
            <button type="button" onClick={() => refetch()} disabled={isFetching} title="Refresh (checks what Inventory has issued)" aria-label="Refresh"
              style={{ marginLeft: 6, display: "inline-flex", alignItems: "center", gap: 6, border: "1px solid rgba(255,255,255,.45)", background: "rgba(255,255,255,.12)", color: "#fff", borderRadius: 10, padding: "4px 10px", fontSize: ".82rem", fontWeight: 600 }}>
              <Icon icon="mdi:refresh" width="17" height="17" className={isFetching ? "dr-spin" : ""} /> Refresh
            </button>
          )}
        </Modal.Title>
      </Modal.Header>

      {isLoading && <Modal.Body className="text-center text-muted py-5"><Spinner animation="border" size="sm" className="me-2" /> Loading...</Modal.Body>}
      {isError && (
        <Modal.Body>
          <Alert variant="danger" className="d-flex justify-content-between align-items-center mb-0">
            <span>{error?.data?.message || "Failed to load the drying area stage."}</span>
            <Button size="sm" variant="outline-danger" onClick={refetch}>Retry</Button>
          </Alert>
        </Modal.Body>
      )}
      {data && <DryingForm key={data.job.id} data={data} onHide={onHide} onSaved={onSaved} />}
    </Modal>
  );
}