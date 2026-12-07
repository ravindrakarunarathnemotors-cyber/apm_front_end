"use client";

// Operations > Repair Types: step 2 "Add types and labour prices".   ->   src\app\(admin)\repair-types\RepairTypeManager.jsx   (NEW)
// Left: the parent types of the department.  Right: the child types of the chosen parent with their labour price.
// Prices and names save by themselves when you leave the box (no Save button). Many child types can be added at once ("Add many").
// Same tables / API as "Manage lists" (ManageOptionsModal.jsx), so nothing changes in the database or the backend.
import { useEffect, useMemo, useRef, useState } from "react";
import { Modal, Spinner } from "react-bootstrap";
import { Icon } from "@iconify/react";
import Swal from "sweetalert2";
import {
  useGetComplaintListsQuery,
  useAddComplaintOptionMutation,
  useUpdateComplaintOptionMutation,
  useRemoveComplaintOptionMutation,
} from "@/store/features/apiSlice";

const errText = (err, fallback) => err?.data?.message || fallback;
const swalErr = (err, fallback) => Swal.fire({ title: "Error", text: errText(err, fallback), icon: "error", confirmButtonColor: "#111" });
const priceLabel = (list) => (/repair/i.test(list.title) ? "Labour price" : "Price");
const num = (v) => (v == null || v === "" ? null : Number(v));
const rs = (n) => (n == null || n === "" || Number.isNaN(Number(n)) ? "—" : `Rs. ${Number(n).toLocaleString("en-LK")}`);
const norm = (s) => String(s || "").trim().toLowerCase();

// the same name cannot be used twice inside the same parent type (upper / lower case ignored); other parents may reuse it
const findDup = (list, name, group, exceptId) => list.options.find((o) => o.id !== exceptId && norm(o.name) === norm(name) && norm(o.groupName) === norm(group));
const dupAlert = (dup) => Swal.fire({
  title: "Already added",
  text: `"${dup.name}" already exists${dup.groupName ? ` under "${dup.groupName}"` : ""}${dup.isActive ? "." : " but it was removed. Restore it instead of adding it again."}`,
  icon: "warning", confirmButtonColor: "#111",
});

// "Oil change 1500", "Oil change - 1,500", "Oil change, 1500", "Oil change<TAB>Rs. 1500" or just "Oil change"
function parseLines(text) {
  return String(text || "").split(/\r?\n/).map((raw) => raw.trim()).filter(Boolean).map((line) => {
    const m = line.match(/^(.*?)[\s,;:\-–—|\t]+(?:rs\.?\s*)?([\d][\d,]*(?:\.\d+)?)\s*(?:\/=|rs\.?)?$/i);
    if (m && m[1].trim()) return { name: m[1].trim(), price: m[2].replace(/,/g, "") };
    return { name: line.replace(/[\s,;:\-–—|\t]+$/, ""), price: "" };
  });
}

/* ---------- one child type: name and price save by themselves ---------- */
function ChildRow({ list, option }) {
  const [name, setName] = useState(option.name);
  const [price, setPrice] = useState(option.price ?? "");
  const [state, setState] = useState("");        // "", saving, saved
  const [update] = useUpdateComplaintOptionMutation();
  const [remove] = useRemoveComplaintOptionMutation();
  useEffect(() => { setName(option.name); setPrice(option.price ?? ""); }, [option.name, option.price]);
  const dirty = name.trim() !== option.name || String(price) !== String(option.price ?? "");

  const commit = async () => {
    if (!option.isActive || !dirty) return;
    if (!name.trim()) { setName(option.name); return; }
    const dup = findDup(list, name, option.groupName, option.id);
    if (dup) { setName(option.name); return dupAlert(dup); }
    setState("saving");
    try { await update({ id: option.id, name, price }).unwrap(); setState("saved"); setTimeout(() => setState(""), 1600); }
    catch (err) { setState(""); setName(option.name); setPrice(option.price ?? ""); swalErr(err, "Failed to save."); }
  };
  const del = async () => {
    const ok = await Swal.fire({ title: "Remove this repair type?", text: `"${option.name}" will no longer be shown. Jobs that already used it keep their record.`, icon: "warning", showCancelButton: true, confirmButtonText: "Yes, remove", confirmButtonColor: "#111" });
    if (!ok.isConfirmed) return;
    try { await remove(option.id).unwrap(); } catch (err) { swalErr(err, "Failed."); }
  };
  const restore = async () => { try { await update({ id: option.id, isActive: true }).unwrap(); } catch (err) { swalErr(err, "Failed."); } };
  const onKey = (e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setName(option.name); setPrice(option.price ?? ""); e.currentTarget.blur(); } };

  return (
    <div className={`rtm-row ${option.isActive ? "" : "off"}`}>
      <input className="rtm-in" value={name} onChange={(e) => setName(e.target.value)} onBlur={commit} onKeyDown={onKey} disabled={!option.isActive} aria-label="Repair type" />
      <div className="rtm-money">
        <span>Rs.</span>
        <input className="rtm-in" type="number" min="0" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} onBlur={commit} onKeyDown={onKey} disabled={!option.isActive} placeholder="0" aria-label={priceLabel(list)} />
      </div>
      <div className="rtm-act">
        {state === "saving" && <Spinner size="sm" />}
        {state === "saved" && <span className="rtm-ok"><Icon icon="mdi:check-circle" width="18" height="18" /></span>}
        {option.isActive
          ? <button type="button" className="rtm-ic" onClick={del} title="Remove" aria-label="Remove"><Icon icon="mdi:trash-can-outline" width="18" height="18" /></button>
          : <button type="button" className="rtm-btn ghost sm" onClick={restore}><Icon icon="mdi:restore" width="16" height="16" /> Restore</button>}
      </div>
    </div>
  );
}

/* ---------- quick add: type the name, Enter, price, Enter ---------- */
function QuickAdd({ list, parent }) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState(false);
  const nameRef = useRef(null);
  const [add] = useAddComplaintOptionMutation();
  const submit = async () => {
    if (!name.trim() || busy) return;
    const dup = findDup(list, name, parent);
    if (dup) return dupAlert(dup);
    setBusy(true);
    try { await add({ listId: list.id, name, groupName: parent, price }).unwrap(); setName(""); setPrice(""); nameRef.current?.focus(); }
    catch (err) { swalErr(err, "Failed to add."); } finally { setBusy(false); }
  };
  return (
    <div className="rtm-row add">
      <input ref={nameRef} className="rtm-in" value={name} onChange={(e) => setName(e.target.value)} placeholder={`New type under "${parent}"`} aria-label="New repair type"
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.parentElement.querySelector("input[type=number]")?.focus(); } }} />
      <div className="rtm-money">
        <span>Rs.</span>
        <input className="rtm-in" type="number" min="0" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" aria-label={priceLabel(list)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      </div>
      <div className="rtm-act"><button type="button" className="rtm-btn" onClick={submit} disabled={busy || !name.trim()}>{busy ? <Spinner size="sm" /> : <Icon icon="mdi:plus" width="18" height="18" />} Add</button></div>
    </div>
  );
}

/* ---------- add many child types at once ---------- */
function BulkModal({ list, parent, onHide }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [add] = useAddComplaintOptionMutation();
  const rows = useMemo(() => {
    const seen = new Set();
    return parseLines(text).map((r) => {
      const key = norm(r.name);
      const dup = findDup(list, r.name, parent);
      const again = seen.has(key);
      seen.add(key);
      return { ...r, skip: dup ? (dup.isActive ? "Already added" : "Removed before: restore it") : again ? "Repeated line" : "" };
    });
  }, [text, list, parent]);
  const todo = rows.filter((r) => !r.skip);
  const run = async () => {
    setBusy(true); setDone(0);
    try { for (const r of todo) { await add({ listId: list.id, name: r.name, groupName: parent, price: r.price }).unwrap(); setDone((d) => d + 1); } onHide(); }
    catch (err) { swalErr(err, "Failed to add. The ones before it were saved."); } finally { setBusy(false); }
  };
  return (
    <Modal className="rtm-modal" show onHide={busy ? undefined : onHide} centered size="lg" backdrop="static">
      <Modal.Header closeButton={!busy}><Modal.Title style={{ fontSize: "1.1rem", fontWeight: 800 }}><Icon icon="mdi:playlist-plus" width="24" height="24" className="me-2" />Add many types to “{parent}”</Modal.Title></Modal.Header>
      <div className="rtm-mb">
        <div className="rtm-cap">One repair type on each line, then the labour price. You can paste from Excel or a list.</div>
        <textarea className="rtm-ta" rows={7} autoFocus value={text} onChange={(e) => setText(e.target.value)} disabled={busy}
          placeholder={"Engine oil change 3500\nBrake pad replace - 1,800\nWheel alignment, 2500\nAir filter clean"} />
        {rows.length > 0 && (
          <div className="rtm-prev">
            <div className="rtm-cap mb-1">{todo.length} will be added{rows.length - todo.length ? `, ${rows.length - todo.length} skipped` : ""}</div>
            {rows.map((r, i) => (
              <div key={i} className={`rtm-pv ${r.skip ? "skip" : ""}`}>
                <span className="n">{r.name}</span>
                <span className="p">{r.price ? rs(r.price) : "No price"}</span>
                <span className="s">{r.skip || "New"}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <Modal.Footer>
        <button type="button" className="rtm-btn ghost" onClick={onHide} disabled={busy}>Cancel</button>
        <button type="button" className="rtm-btn" onClick={run} disabled={busy || !todo.length}>{busy ? <><Spinner size="sm" /> {done} / {todo.length}</> : <><Icon icon="mdi:check" width="18" height="18" /> Add {todo.length || ""} type{todo.length === 1 ? "" : "s"}</>}</button>
      </Modal.Footer>
    </Modal>
  );
}

/* ---------- one list (for example "Repair Type"): parents on the left, children on the right ---------- */
function ListManager({ list, query }) {
  const [selected, setSelected] = useState(null);
  const [mobileDetail, setMobileDetail] = useState(false);
  const [showRemoved, setShowRemoved] = useState(false);
  const [newParent, setNewParent] = useState("");
  const [pendingName, setPendingName] = useState("");
  const [bulk, setBulk] = useState(false);
  const [editName, setEditName] = useState(null);     // null = not renaming
  const [add, { isLoading: adding }] = useAddComplaintOptionMutation();
  const [update, { isLoading: renaming }] = useUpdateComplaintOptionMutation();
  const [remove] = useRemoveComplaintOptionMutation();
  const needle = norm(query);

  const blocks = useMemo(() => {
    const parents = list.options.filter((o) => !(o.groupName || "").trim());
    const kidsOf = (name) => list.options.filter((o) => norm(o.groupName) === norm(name));
    const known = new Set(parents.map((p) => norm(p.name)));
    const orphan = [...new Set(list.options.map((o) => (o.groupName || "").trim()).filter((g) => g && !known.has(norm(g))))];
    return [
      ...parents.map((p) => ({ key: `p${p.id}`, name: p.name, option: p, kids: kidsOf(p.name) })),
      ...orphan.map((g) => ({ key: `g${g}`, name: g, option: null, kids: kidsOf(g) })),
    ];
  }, [list.options]);
  const shown = blocks.filter((b) => (showRemoved || !b.option || b.option.isActive) && (!needle || norm(b.name).includes(needle) || b.kids.some((k) => norm(k.name).includes(needle))));
  const cur = blocks.find((b) => b.key === selected) || null;

  // choose the first parent when nothing is chosen; choose a parent that was just added
  useEffect(() => {
    if (pendingName) { const b = blocks.find((x) => norm(x.name) === norm(pendingName)); if (b) { setSelected(b.key); setPendingName(""); setMobileDetail(true); } return; }
    if ((!selected || !blocks.some((b) => b.key === selected)) && shown.length) setSelected(shown[0].key);
  }, [blocks, selected, pendingName]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setEditName(null); }, [selected]);

  const addParent = async () => {
    const nm = newParent.trim();
    if (!nm || adding) return;
    const dup = findDup(list, nm, "");
    if (dup) return dupAlert(dup);
    try { await add({ listId: list.id, name: nm }).unwrap(); setPendingName(nm); setNewParent(""); }
    catch (err) { swalErr(err, "Failed to add."); }
  };
  const rename = async () => {
    const nm = (editName || "").trim();
    if (!nm || nm === cur.name) return setEditName(null);
    const dup = findDup(list, nm, "", cur.option?.id);
    if (dup) return dupAlert(dup);
    try {
      if (cur.option) await update({ id: cur.option.id, name: nm }).unwrap();
      for (const c of cur.kids) await update({ id: c.id, groupName: nm }).unwrap();   // the child types follow the new parent name
      setEditName(null);
    } catch (err) { swalErr(err, "Failed to rename."); }
  };
  const activeKids = cur ? cur.kids.filter((k) => k.isActive) : [];
  const removeParent = async () => {
    const ok = await Swal.fire({
      title: "Remove this parent type?",
      text: `"${cur.name}"${activeKids.length ? ` and its ${activeKids.length} repair type${activeKids.length === 1 ? "" : "s"}` : ""} will no longer be shown. Jobs that already used them keep their record.`,
      icon: "warning", showCancelButton: true, confirmButtonText: "Yes, remove", confirmButtonColor: "#111",
    });
    if (!ok.isConfirmed) return;
    try { for (const c of activeKids) await remove(c.id).unwrap(); if (cur.option) await remove(cur.option.id).unwrap(); setMobileDetail(false); }
    catch (err) { swalErr(err, "Failed."); }
  };
  const restoreParent = async () => { try { await update({ id: cur.option.id, isActive: true }).unwrap(); } catch (err) { swalErr(err, "Failed."); } };
  const range = (b) => {
    const p = b.kids.filter((k) => k.isActive).map((k) => num(k.price)).filter((v) => v != null);
    if (!p.length) return "";
    const lo = Math.min(...p), hi = Math.max(...p);
    return lo === hi ? rs(lo) : `${rs(lo)} - ${rs(hi)}`;
  };
  const parentActive = cur ? (cur.option ? cur.option.isActive : true) : true;
  const kids = cur ? cur.kids.filter((k) => (showRemoved || k.isActive) && (!needle || norm(cur.name).includes(needle) || norm(k.name).includes(needle))) : [];

  return (
    <div className={`rtm ${mobileDetail ? "show-detail" : ""}`}>
      <aside className="rtm-side">
        <div className="rtm-side-h">
          <b>{list.title}</b>
          <span className="rtm-chip">{list.selection === "SINGLE" ? "select one" : "select many"}</span>
        </div>
        <div className="rtm-newp">
          <input className="rtm-in" value={newParent} onChange={(e) => setNewParent(e.target.value)} placeholder="New parent type, e.g. Engine Overhaul" onKeyDown={(e) => e.key === "Enter" && addParent()} aria-label="New parent type" />
          <button type="button" className="rtm-btn" onClick={addParent} disabled={adding || !newParent.trim()} aria-label="Add parent type"><Icon icon="mdi:plus" width="18" height="18" /></button>
        </div>
        <div className="rtm-plist">
          {shown.map((b) => {
            const off = b.option && !b.option.isActive;
            const n = b.kids.filter((k) => k.isActive).length;
            return (
              <button type="button" key={b.key} className={`rtm-p ${b.key === selected ? "on" : ""} ${off ? "off" : ""}`} onClick={() => { setSelected(b.key); setMobileDetail(true); }}>
                <span className="ic"><Icon icon="mdi:folder-outline" width="18" height="18" /></span>
                <span className="tx"><b>{b.name}</b><small>{off ? "Removed" : `${n} type${n === 1 ? "" : "s"}${range(b) ? ` · ${range(b)}` : ""}`}</small></span>
                <Icon icon="mdi:chevron-right" width="18" height="18" className="go" />
              </button>
            );
          })}
          {!shown.length && <div className="rtm-empty">{needle ? "No types match your search." : "No parent types yet. Add the first one above."}</div>}
        </div>
        <label className="rtm-sw"><input type="checkbox" checked={showRemoved} onChange={(e) => setShowRemoved(e.target.checked)} /> Show removed</label>
      </aside>

      <section className="rtm-main">
        {!cur ? (
          <div className="rtm-empty big"><Icon icon="mdi:gesture-tap" width="40" height="40" /><div className="mt-2 fw-semibold">Choose a parent type</div><div className="small">Its repair types and labour prices show up here.</div></div>
        ) : (
          <>
            <div className="rtm-main-h">
              <button type="button" className="rtm-back" onClick={() => setMobileDetail(false)} aria-label="Back"><Icon icon="mdi:arrow-left" width="22" height="22" /></button>
              {editName === null ? (
                <>
                  <h3>{cur.name}</h3>
                  {!parentActive && <span className="rtm-chip">Removed</span>}
                  {parentActive && cur.option && <button type="button" className="rtm-ic" onClick={() => setEditName(cur.name)} title="Rename" aria-label="Rename"><Icon icon="mdi:pencil-outline" width="18" height="18" /></button>}
                </>
              ) : (
                <>
                  <input className="rtm-in rtm-rename" autoFocus value={editName} onChange={(e) => setEditName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") rename(); if (e.key === "Escape") setEditName(null); }} aria-label="Parent type name" />
                  <button type="button" className="rtm-btn sm" onClick={rename} disabled={renaming}>{renaming ? <Spinner size="sm" /> : "Save"}</button>
                  <button type="button" className="rtm-btn ghost sm" onClick={() => setEditName(null)}>Cancel</button>
                </>
              )}
              <div className="ms-auto d-flex gap-2">
                {parentActive && <button type="button" className="rtm-btn ghost" onClick={() => setBulk(true)}><Icon icon="mdi:playlist-plus" width="18" height="18" /> Add many</button>}
                {cur.option && (parentActive
                  ? <button type="button" className="rtm-ic" onClick={removeParent} title="Remove parent type" aria-label="Remove parent type"><Icon icon="mdi:trash-can-outline" width="18" height="18" /></button>
                  : <button type="button" className="rtm-btn ghost" onClick={restoreParent}><Icon icon="mdi:restore" width="18" height="18" /> Restore</button>)}
              </div>
            </div>

            <div className="rtm-cols"><span>Repair type</span><span>{priceLabel(list)}</span><span /></div>
            <div className="rtm-rows">
              {kids.map((k) => <ChildRow key={k.id} list={list} option={k} />)}
              {!kids.length && <div className="rtm-empty">{needle ? "No repair types match your search." : "No repair types yet. Type a name and a price below, or use “Add many”."}</div>}
            </div>
            {parentActive && <QuickAdd list={list} parent={cur.name} />}
            <div className="rtm-foot">{activeKids.length} repair type{activeKids.length === 1 ? "" : "s"}{range(cur) ? ` · ${range(cur)}` : ""} · Changes save when you leave the box</div>
          </>
        )}
      </section>

      {bulk && cur && <BulkModal list={list} parent={cur.name} onHide={() => setBulk(false)} />}
    </div>
  );
}

export const RTM_CSS = `
  .rtm { display: grid; grid-template-columns: 340px minmax(0, 1fr); gap: 16px; align-items: start; margin-bottom: 20px; }
  .rtm-side, .rtm-main { background: #fff; border: 1px solid #e3e3e6; border-radius: 16px; box-shadow: 0 6px 18px -14px rgba(15,23,42,.5); }
  .rtm-side { padding: 14px; position: sticky; top: 12px; }
  .rtm-side-h { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; flex-wrap: wrap; } .rtm-side-h b { font-size: 1rem; font-weight: 800; color: #111; }
  .rtm-chip { display: inline-flex; border-radius: 999px; padding: 2px 10px; font-size: .72rem; font-weight: 700; background: #eef0f2; color: #475569; }
  .rtm-newp { display: flex; gap: 8px; margin-bottom: 10px; }
  .rtm-in { width: 100%; min-height: 42px; border: 1.5px solid #d4d8de; border-radius: 11px; padding: 0 12px; background: #fff; color: #111; font-size: .94rem; outline: 0; min-width: 0; }
  .rtm-in:focus { border-color: #111; box-shadow: 0 0 0 3px rgba(17,17,17,.08); } .rtm-in:disabled { background: #f4f5f7; color: #64748b; }
  .rtm-btn { min-height: 42px; padding: 0 16px; border-radius: 11px; border: 1.5px solid #111; background: #111; color: #fff; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap; }
  .rtm-btn:disabled { opacity: .45; } .rtm-btn.ghost { background: #fff; color: #111; border-color: #cfd3d9; } .rtm-btn.sm { min-height: 36px; padding: 0 12px; font-size: .85rem; }
  .rtm-ic { width: 38px; height: 38px; border-radius: 10px; border: 1px solid #cfd3d9; background: #fff; color: #334155; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; } .rtm-ic:hover { border-color: #111; color: #111; }
  .rtm-plist { display: grid; gap: 6px; max-height: 62vh; overflow-y: auto; padding: 2px; }
  .rtm-p { display: flex; align-items: center; gap: 10px; text-align: left; width: 100%; padding: 9px 10px; border: 1.5px solid transparent; background: #f7f8fa; border-radius: 12px; }
  .rtm-p:hover { background: #eef0f2; } .rtm-p.on { background: #fff; border-color: #111; box-shadow: inset 0 0 0 1px #111; } .rtm-p.off { opacity: .6; }
  .rtm-p .ic { width: 34px; height: 34px; border-radius: 10px; background: #e8eaee; display: inline-flex; align-items: center; justify-content: center; color: #111; flex-shrink: 0; } .rtm-p.on .ic { background: #111; color: #fff; }
  .rtm-p .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; } .rtm-p .tx b { font-size: .92rem; color: #111; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .rtm-p .tx small { color: #6b7280; font-size: .75rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rtm-p .go { color: #94a3b8; flex-shrink: 0; }
  .rtm-sw { display: flex; align-items: center; gap: 8px; margin: 12px 0 0; font-size: .84rem; color: #475569; cursor: pointer; }
  .rtm-main { padding: 0; overflow: hidden; }
  .rtm-main-h { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 14px 16px; border-bottom: 1px solid #e3e3e6; } .rtm-main-h h3 { font-size: 1.15rem; font-weight: 800; margin: 0; color: #111; }
  .rtm-rename { max-width: 320px; font-weight: 700; } .rtm-back { display: none; border: 0; background: transparent; padding: 0; color: #111; }
  .rtm-cols, .rtm-row { display: grid; grid-template-columns: minmax(0, 1fr) 190px 96px; gap: 10px; align-items: center; padding: 0 16px; }
  .rtm-cols { padding-top: 10px; padding-bottom: 6px; font-size: .7rem; font-weight: 800; text-transform: uppercase; letter-spacing: .06em; color: #6b7280; }
  .rtm-row { padding-top: 5px; padding-bottom: 5px; } .rtm-row:hover { background: #fafafb; } .rtm-row.off .rtm-in { text-decoration: line-through; }
  .rtm-row.add { margin-top: 6px; padding-top: 12px; padding-bottom: 14px; background: #f7f8fa; border-top: 1px dashed #cfd3d9; } .rtm-row.add:hover { background: #f7f8fa; }
  .rtm-money { display: flex; align-items: center; gap: 8px; } .rtm-money > span { font-weight: 700; color: #6b7280; font-size: .85rem; }
  .rtm-money .rtm-in { text-align: right; font-variant-numeric: tabular-nums; font-weight: 700; }
  .rtm-act { display: flex; gap: 6px; align-items: center; justify-content: flex-end; } .rtm-ok { color: #111; display: inline-flex; }
  .rtm-foot { padding: 10px 16px; font-size: .78rem; color: #6b7280; border-top: 1px solid #e3e3e6; }
  .rtm-empty { text-align: center; color: #6b7280; padding: 22px 12px; font-size: .9rem; } .rtm-empty.big { padding: 60px 12px; }
  .rtm-mb { padding: 18px 22px; } .rtm-cap { font-size: .84rem; color: #6b7280; margin-bottom: 8px; }
  .rtm-ta { width: 100%; border: 1.5px solid #d4d8de; border-radius: 12px; padding: 12px; font-size: .95rem; outline: 0; resize: vertical; } .rtm-ta:focus { border-color: #111; }
  .rtm-prev { margin-top: 14px; max-height: 240px; overflow-y: auto; border: 1px solid #e3e3e6; border-radius: 12px; padding: 8px 12px; }
  .rtm-pv { display: grid; grid-template-columns: minmax(0, 1fr) 110px 150px; gap: 8px; padding: 5px 0; font-size: .88rem; border-bottom: 1px solid #f1f5f9; } .rtm-pv:last-child { border: 0; }
  .rtm-pv .p { text-align: right; font-variant-numeric: tabular-nums; } .rtm-pv .s { color: #475569; font-weight: 700; font-size: .78rem; } .rtm-pv.skip { opacity: .55; text-decoration: line-through; } .rtm-pv.skip .s { text-decoration: none; display: inline-block; }
  @media (max-width: 991px) {
    .rtm { grid-template-columns: minmax(0, 1fr); }
    .rtm-side { position: static; } .rtm-plist { max-height: none; }
    .rtm .rtm-main { display: none; } .rtm.show-detail .rtm-side { display: none; } .rtm.show-detail .rtm-main { display: block; }
    .rtm-back { display: inline-flex; }
  }
  @media (max-width: 640px) {
    .rtm-cols { display: none; }
    .rtm-row { grid-template-columns: minmax(0, 1fr) auto; gap: 8px; padding: 10px 14px; border-bottom: 1px solid #f1f5f9; }
    .rtm-row .rtm-in:first-child { grid-column: 1 / -1; } .rtm-row .rtm-money { min-width: 0; } .rtm-row .rtm-money .rtm-in { text-align: left; }
    .rtm-rename { max-width: none; flex: 1 1 100%; } .rtm-mb { padding: 14px; }
    .rtm-pv { grid-template-columns: minmax(0, 1fr) 90px; } .rtm-pv .s { grid-column: 1 / -1; }
  }
`;

// All lists of a department (normally just "Repair Type")
export default function RepairTypeManager({ departmentId, query = "" }) {
  const { data: lists = [], isLoading, isError, error, refetch } = useGetComplaintListsQuery(departmentId, { skip: !departmentId });
  return (
    <>
      <style>{RTM_CSS}</style>
      {isLoading && <div className="text-center text-muted py-4"><Spinner size="sm" className="me-2" /> Loading...</div>}
      {isError && (
        <div className="alert alert-danger d-flex justify-content-between align-items-center">
          <span>{error?.data?.message || "Failed to load the lists."}</span>
          <button type="button" className="rtm-btn ghost sm" onClick={refetch}>Retry</button>
        </div>
      )}
      {lists.map((list) => <ListManager key={list.id} list={list} query={query} />)}
      {!isLoading && !isError && lists.length === 0 && <div className="alert alert-warning mb-0">No lists for this department yet.</div>}
    </>
  );
}