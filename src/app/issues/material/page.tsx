"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ModuleShell } from "@/components/module-shell";
import { SessionGate } from "@/components/session-gate";
import { getSupabaseClient } from "@/lib/supabase";

type Product = { id: string; name: string; plug_pieces_per_bag: number | null; standard_bullets_per_bag: number | null };
type Color = { id: string; name: string };
type Variant = { id: string; product_id: string; color_id: string; with_logo: boolean; quality: string; active: boolean };
type Person = { id: string; name: string; phone: string | null; active: boolean };
type Balance = { stock_type: string; product_variant_id: string | null; bullet_batch_id: string | null; quantity_on_hand: number | string; with_bullet: boolean };
type BulletBatch = { id: string; product_id: string; batch_reference: string | null; actual_bullets: number | string; bullet_bags: number | string | null };
type Issue = { id: string; person_id: string; product_variant_id: string; bullet_batch_id: string; plug_bags_sent: number | string; pieces_per_bag: number; plug_pieces_sent: number | string; bullet_bags_sent: number | string; bullets_per_bag: number; bullet_pieces_sent: number | string; notes: string | null; sent_at: string };
type ReturnEntry = { id: string; issue_id: string; finished_pieces: number | string; unused_plug_pieces: number | string; unused_bullet_pieces: number | string; notes: string | null; received_at: string };
type ReturnForm = { finishedBags: string; piecesPerBag: string; unusedPlugPieces: string; unusedBullets: string; notes: string };

function n(value: number | string | null | undefined) { return Number(value ?? 0); }
function fmt(value: number) { return new Intl.NumberFormat("en-PK", { maximumFractionDigits: 2 }).format(value); }

function OutsourceManager() {
  const supabase = getSupabaseClient();
  const [products, setProducts] = useState<Product[]>([]);
  const [colors, setColors] = useState<Color[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [batches, setBatches] = useState<BulletBatch[]>([]);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [returns, setReturns] = useState<ReturnEntry[]>([]);
  const [personName, setPersonName] = useState("");
  const [personPhone, setPersonPhone] = useState("");
  const [personId, setPersonId] = useState("");
  const [variantId, setVariantId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [plugBags, setPlugBags] = useState("");
  const [piecesPerBag, setPiecesPerBag] = useState("");
  const [bulletBags, setBulletBags] = useState("");
  const [bulletsPerBag, setBulletsPerBag] = useState("");
  const [issueNotes, setIssueNotes] = useState("");
  const [returnForms, setReturnForms] = useState<Record<string, ReturnForm>>({});
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    if (!supabase) { setLoading(false); return; }
    const [productResult, colorResult, variantResult, personResult, balanceResult, batchResult, issueResult, returnResult] = await Promise.all([
      supabase.from("products").select("id,name,plug_pieces_per_bag,standard_bullets_per_bag").eq("active", true).order("name"),
      supabase.from("colors").select("id,name").eq("active", true).order("name"),
      supabase.from("product_variants").select("id,product_id,color_id,with_logo,quality,active").eq("active", true),
      supabase.from("outsource_people").select("id,name,phone,active").order("name"),
      supabase.from("stock_balances").select("stock_type,product_variant_id,bullet_batch_id,quantity_on_hand,with_bullet"),
      supabase.from("bullet_batches").select("id,product_id,batch_reference,actual_bullets,bullet_bags"),
      supabase.from("outsource_issues").select("id,person_id,product_variant_id,bullet_batch_id,plug_bags_sent,pieces_per_bag,plug_pieces_sent,bullet_bags_sent,bullets_per_bag,bullet_pieces_sent,notes,sent_at").order("sent_at", { ascending: false }),
      supabase.from("outsource_returns").select("id,issue_id,finished_pieces,unused_plug_pieces,unused_bullet_pieces,notes,received_at").order("received_at", { ascending: false }),
    ]);
    const failed = ([["products", productResult.error], ["colors", colorResult.error], ["product_variants", variantResult.error], ["outsource people", personResult.error], ["stock balances", balanceResult.error], ["bullet batches", batchResult.error], ["outsource issues", issueResult.error], ["outsource returns", returnResult.error]] as const).find((row) => row[1]);
    if (failed) { setError(`Could not load ${failed[0]}: ${failed[1]?.message}`); setLoading(false); return; }
    const nextProducts = (productResult.data ?? []) as Product[];
    const nextVariants = (variantResult.data ?? []) as Variant[];
    const nextPeople = (personResult.data ?? []) as Person[];
    const nextBatches = (batchResult.data ?? []) as BulletBatch[];
    setProducts(nextProducts); setColors((colorResult.data ?? []) as Color[]); setVariants(nextVariants); setPeople(nextPeople);
    setBalances((balanceResult.data ?? []) as Balance[]); setBatches(nextBatches); setIssues((issueResult.data ?? []) as Issue[]); setReturns((returnResult.data ?? []) as ReturnEntry[]);
    setPersonId((current) => current || nextPeople.find((person) => person.active)?.id || "");
    setVariantId((current) => current || nextVariants[0]?.id || "");
    setBatchId((current) => current || nextBatches[0]?.id || "");
    setLoading(false);
  }

  useEffect(() => { void load(); }, [supabase]);

  const variantLabel = (variant: Variant) => {
    const product = products.find((item) => item.id === variant.product_id);
    const color = colors.find((item) => item.id === variant.color_id);
    return `${product?.name ?? "Product"} - ${color?.name ?? "Color"} - ${variant.with_logo ? "With logo" : "Without logo"} - ${variant.quality === "export" ? "Export" : "Regular"}`;
  };
  const availablePlugs = (id: string) => balances.filter((item) => item.stock_type === "raw_plug" && item.product_variant_id === id && !item.with_bullet).reduce((sum, item) => sum + n(item.quantity_on_hand), 0);
  const availableBatchBullets = (id: string) => balances.filter((item) => item.stock_type === "bullet" && item.bullet_batch_id === id).reduce((sum, item) => sum + n(item.quantity_on_hand), 0);
  const activePeople = people.filter((person) => person.active);
  const selectedVariant = variants.find((item) => item.id === variantId);
  const selectedProduct = products.find((item) => item.id === selectedVariant?.product_id);
  const selectedBatch = batches.find((item) => item.id === batchId);
  const plugPiecesToSend = n(plugBags) * n(piecesPerBag);
  const bulletPiecesToSend = n(bulletBags) * n(bulletsPerBag);
  const plugAvailable = availablePlugs(variantId);
  const bulletAvailable = availableBatchBullets(batchId);
  const productStockRows = variants.map((variant) => ({ variant, product: products.find((item) => item.id === variant.product_id), available: availablePlugs(variant.id) }));

  function selectVariant(id: string) {
    setVariantId(id);
    const variant = variants.find((item) => item.id === id);
    const product = products.find((item) => item.id === variant?.product_id);
    setPiecesPerBag(product?.plug_pieces_per_bag ? String(product.plug_pieces_per_bag) : "");
  }
  function selectBatch(id: string) {
    setBatchId(id);
    const batch = batches.find((item) => item.id === id);
    const product = products.find((item) => item.id === batch?.product_id);
    setBulletsPerBag(product?.standard_bullets_per_bag ? String(product.standard_bullets_per_bag) : "");
  }

  async function addPerson(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !personName.trim()) return;
    setBusy(true); setError(""); setMessage("");
    const { data, error: rpcError } = await supabase.rpc("create_outsource_person", { p_name: personName.trim(), p_phone: personPhone.trim() || null });
    setBusy(false);
    if (rpcError) { setError(rpcError.message); return; }
    setPersonName(""); setPersonPhone(""); await load();
    if (typeof data === "string") setPersonId(data);
    setMessage("Outsource person added.");
  }

  async function removePerson(person: Person) {
    if (!supabase || !window.confirm(`Remove ${person.name} from the active list? Their issue and return history will stay saved.`)) return;
    setBusy(true); setError(""); setMessage("");
    const { error: rpcError } = await supabase.rpc("archive_outsource_person", { p_person_id: person.id });
    setBusy(false);
    if (rpcError) { setError(rpcError.message); return; }
    setMessage(`${person.name} was removed from the active list.`); await load();
  }

  async function issueStock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage("");
    if (!supabase) return;
    if (plugPiecesToSend > plugAvailable) { setError(`Not enough plug stock. Available: ${fmt(plugAvailable)} pieces.`); return; }
    if (bulletPiecesToSend > bulletAvailable) { setError(`Not enough bullets in this batch. Available: ${fmt(bulletAvailable)} bullets.`); return; }
    setBusy(true);
    const { error: rpcError } = await supabase.rpc("create_outsource_issue", {
      p_person_id: personId, p_product_variant_id: variantId, p_bullet_batch_id: batchId,
      p_plug_bags: Number(plugBags), p_pieces_per_bag: Number(piecesPerBag),
      p_bullet_bags: Number(bulletBags), p_bullets_per_bag: Number(bulletsPerBag), p_notes: issueNotes.trim() || null,
    });
    setBusy(false);
    if (rpcError) { setError(rpcError.message); return; }
    setMessage(`${fmt(plugPiecesToSend)} plug pieces and ${fmt(bulletPiecesToSend)} bullets issued to ${people.find((item) => item.id === personId)?.name ?? "outsource person"}.`);
    setPlugBags(""); setBulletBags(""); setIssueNotes(""); await load();
  }

  function getReturnForm(issue: Issue): ReturnForm {
    return returnForms[issue.id] ?? { finishedBags: "", piecesPerBag: String(issue.pieces_per_bag), unusedPlugPieces: "", unusedBullets: "", notes: "" };
  }
  function changeReturn(issue: Issue, key: keyof ReturnForm, value: string) {
    setReturnForms((current) => ({ ...current, [issue.id]: { ...(current[issue.id] ?? { finishedBags: "", piecesPerBag: String(issue.pieces_per_bag), unusedPlugPieces: "", unusedBullets: "", notes: "" }), [key]: value } }));
  }
  function returnTotals(issueId: string) {
    return returns.filter((item) => item.issue_id === issueId).reduce((total, item) => ({
      finished: total.finished + n(item.finished_pieces),
      plugs: total.plugs + n(item.unused_plug_pieces),
      bullets: total.bullets + n(item.unused_bullet_pieces),
    }), { finished: 0, plugs: 0, bullets: 0 });
  }

  async function recordReturn(issue: Issue) {
    if (!supabase) return;
    const form = getReturnForm(issue);
    const finishedPieces = n(form.finishedBags) * n(form.piecesPerBag);
    const remainingPlugs = n(issue.plug_pieces_sent) - returnTotals(issue.id).finished - returnTotals(issue.id).plugs;
    const remainingBullets = n(issue.bullet_pieces_sent) - returnTotals(issue.id).finished - returnTotals(issue.id).bullets;
    if (finishedPieces > Math.min(remainingPlugs, remainingBullets)) { setError("Finished pieces exceed the remaining plugs or bullets with this person."); return; }
    if (n(form.unusedPlugPieces) > remainingPlugs - finishedPieces || n(form.unusedBullets) > remainingBullets - finishedPieces) { setError("Returned quantities exceed the remaining stock with this person."); return; }
    setBusy(true); setError(""); setMessage("");
    const { error: rpcError } = await supabase.rpc("record_outsource_return", {
      p_issue_id: issue.id, p_finished_pieces: finishedPieces,
      p_unused_plug_pieces: n(form.unusedPlugPieces), p_unused_bullet_pieces: n(form.unusedBullets),
      p_notes: form.notes.trim() || null,
    });
    setBusy(false);
    if (rpcError) { setError(rpcError.message); return; }
    setReturnForms((current) => ({ ...current, [issue.id]: { finishedBags: "", piecesPerBag: String(issue.pieces_per_bag), unusedPlugPieces: "", unusedBullets: "", notes: "" } }));
    setMessage("Partial return recorded and inventory balances updated."); await load();
  }

  return <div className="outsource-page">
    {error && <p className="form-error outsource-feedback">{error}</p>}{message && <p className="form-success outsource-feedback">{message}</p>}
    <section className="module-card"><div className="panel-heading"><div><h2>Available stock</h2><p>Without-bullet plugs and bullet batches currently available to issue</p></div><button type="button" className="text-button" onClick={() => { setLoading(true); void load(); }}>Refresh</button></div><div className="outsource-stock-grid"><div><h3>Plug stock by product</h3><div className="outsource-table-wrap"><table className="outsource-table"><thead><tr><th>Product</th><th>Variant</th><th>Without bullet</th></tr></thead><tbody>{productStockRows.map(({ variant, product, available }) => <tr key={variant.id}><td>{product?.name ?? "Product"}</td><td>{variantLabel(variant)}</td><td>{fmt(available)} pcs</td></tr>)}</tbody></table></div>{productStockRows.length === 0 && <p className="empty-copy">Create products first.</p>}</div><div><h3>Bullet stock by batch</h3><div className="outsource-table-wrap"><table className="outsource-table"><thead><tr><th>Product</th><th>Batch</th><th>Available</th></tr></thead><tbody>{batches.map((batch) => <tr key={batch.id}><td>{products.find((item) => item.id === batch.product_id)?.name ?? "Product"}</td><td>{batch.batch_reference || "Batch"}</td><td>{fmt(availableBatchBullets(batch.id))} bullets</td></tr>)}</tbody></table></div>{batches.length === 0 && <p className="empty-copy">Receive a bullet batch in Inventory first.</p>}</div></div></section>

    <div className="outsource-forms"><section className="module-card"><div className="panel-heading"><div><h2>Outsource people</h2><p>Add people who receive stock for outsourced work.</p></div></div><form className="outsource-person-form" onSubmit={addPerson}><label>Name<input required value={personName} onChange={(event) => setPersonName(event.target.value)} placeholder="e.g. Ahmed" /></label><label>Phone <span className="optional">Optional</span><input value={personPhone} onChange={(event) => setPersonPhone(event.target.value)} placeholder="Phone number" /></label><button className="primary-button" disabled={!supabase || busy || !personName.trim()}>{busy ? "Saving…" : "Add outsource person"}</button></form><div className="outsource-person-list"><h3>Active people</h3>{activePeople.map((person) => <div className="outsource-person-row" key={person.id}><span><b>{person.name}</b><small>{person.phone || "No phone added"}</small></span><button type="button" className="text-button danger-text" disabled={busy} onClick={() => void removePerson(person)}>Delete</button></div>)}{activePeople.length === 0 && <p className="empty-copy">Add your first outsource person above.</p>}</div></section>

    <section className="module-card"><div className="panel-heading"><div><h2>Issue stock</h2><p>Send plugs and bullets to an outsource person.</p></div><span className="form-step">ONE BULLET PER FINISHED PIECE</span></div><form className="form-grid" onSubmit={issueStock}><label>Outsource person<select required value={personId} onChange={(event) => setPersonId(event.target.value)}><option value="">Select a person</option>{activePeople.map((person) => <option value={person.id} key={person.id}>{person.name}</option>)}</select>{activePeople.length === 0 && <small className="field-hint">Add an outsource person first.</small>}</label><label>Product<select required value={variantId} onChange={(event) => selectVariant(event.target.value)}><option value="">Select a product</option>{variants.map((variant) => <option value={variant.id} key={variant.id}>{variantLabel(variant)}</option>)}</select></label><label>Plug bags to send<input required type="number" min="0.001" step="0.001" value={plugBags} onChange={(event) => setPlugBags(event.target.value)} placeholder="Number of bags" /></label><label>Pieces per plug bag<input required type="number" min="1" step="1" value={piecesPerBag} onChange={(event) => setPiecesPerBag(event.target.value)} placeholder="Pieces in each bag" /></label><p className="field-note">Plug total: <b>{fmt(plugPiecesToSend)} pieces</b> · Available without bullet: <b>{fmt(plugAvailable)} pieces</b></p><label>Bullet batch<select required value={batchId} onChange={(event) => selectBatch(event.target.value)}><option value="">Select a batch for this product</option>{batches.filter((batch) => batch.product_id === selectedProduct?.id).map((batch) => <option value={batch.id} key={batch.id}>{batch.batch_reference || "Batch"} · {fmt(availableBatchBullets(batch.id))} bullets</option>)}</select></label><label>Bullet bags to send<input required type="number" min="0.001" step="0.001" value={bulletBags} onChange={(event) => setBulletBags(event.target.value)} placeholder="Number of bullet bags" /></label><label>Bullets per bag<input required type="number" min="1" step="1" value={bulletsPerBag} onChange={(event) => setBulletsPerBag(event.target.value)} placeholder="Actual bullets in each bag" /></label><p className="field-note">Bullet total: <b>{fmt(bulletPiecesToSend)} bullets</b> · Selected batch available: <b>{fmt(bulletAvailable)} bullets</b></p><label className="outsource-wide">Notes <span className="optional">Optional</span><input value={issueNotes} onChange={(event) => setIssueNotes(event.target.value)} placeholder="Issue note" /></label><button className="primary-button" disabled={!supabase || busy || !personId || !variantId || !batchId || !plugBags || !piecesPerBag || !bulletBags || !bulletsPerBag || plugPiecesToSend > plugAvailable || bulletPiecesToSend > bulletAvailable}>{busy ? "Posting…" : "Issue stock to outsource"}</button></form></section></div>

    <section className="module-card"><div className="panel-heading"><div><h2>Outsource jobs & partial returns</h2><p>Record returns one batch at a time; remaining stock stays with the person.</p></div></div>{loading ? <p className="empty-copy">Loading outsource ledger…</p> : issues.length === 0 ? <p className="empty-copy">No stock has been issued for outsourced work yet.</p> : <div className="outsource-job-list">{issues.map((issue) => {
      const person = people.find((item) => item.id === issue.person_id);
      const variant = variants.find((item) => item.id === issue.product_variant_id);
      const totals = returnTotals(issue.id);
      const plugLeft = Math.max(0, n(issue.plug_pieces_sent) - totals.finished - totals.plugs);
      const bulletLeft = Math.max(0, n(issue.bullet_pieces_sent) - totals.finished - totals.bullets);
      const isOpen = plugLeft > 0 || bulletLeft > 0;
      const form = getReturnForm(issue);
      const finishedForForm = n(form.finishedBags) * n(form.piecesPerBag);
      return <article className="outsource-job" key={issue.id}><div className="outsource-job-head"><div><h3>{person?.name ?? "Removed person"} · {variant ? variantLabel(variant) : "Product"}</h3><p>Sent {new Date(issue.sent_at).toLocaleDateString("en-PK")} · {fmt(n(issue.plug_bags_sent))} plug bags ({fmt(n(issue.plug_pieces_sent))} pcs) · {fmt(n(issue.bullet_bags_sent))} bullet bags ({fmt(n(issue.bullet_pieces_sent))} bullets)</p></div><span className={isOpen ? "outsource-status open" : "outsource-status complete"}>{isOpen ? "Open" : "Complete"}</span></div><div className="outsource-balance-row"><span>Finished received <b>{fmt(totals.finished)} pcs</b></span><span>Plug pieces left <b>{fmt(plugLeft)} pcs</b></span><span>Bullets left <b>{fmt(bulletLeft)}</b></span></div>
        {returns.filter((item) => item.issue_id === issue.id).length > 0 && <div className="outsource-returns"><h4>Return entries</h4>{returns.filter((item) => item.issue_id === issue.id).map((item) => <div className="outsource-return-row" key={item.id}><span>{new Date(item.received_at).toLocaleDateString("en-PK")}</span><span>Finished {fmt(n(item.finished_pieces))} pcs</span><span>Unused plugs {fmt(n(item.unused_plug_pieces))} pcs</span><span>Unused bullets {fmt(n(item.unused_bullet_pieces))}</span><span>{item.notes || ""}</span></div>)}</div>}
        {isOpen && <form className="outsource-return-form" onSubmit={(event) => { event.preventDefault(); void recordReturn(issue); }}><h4>Add partial return</h4><label>Finished bags received<input type="number" min="0" step="0.001" value={form.finishedBags} onChange={(event) => changeReturn(issue, "finishedBags", event.target.value)} placeholder="e.g. 1, then 2, then 2" /></label><label>Pieces per finished bag<input type="number" min="1" step="1" value={form.piecesPerBag} onChange={(event) => changeReturn(issue, "piecesPerBag", event.target.value)} /></label><label>Unused plugs returned (pieces)<input type="number" min="0" step="1" value={form.unusedPlugPieces} onChange={(event) => changeReturn(issue, "unusedPlugPieces", event.target.value)} placeholder="Optional" /></label><label>Unused bullets returned<input type="number" min="0" step="1" value={form.unusedBullets} onChange={(event) => changeReturn(issue, "unusedBullets", event.target.value)} placeholder="Optional" /></label><label className="outsource-wide">Return notes<input value={form.notes} onChange={(event) => changeReturn(issue, "notes", event.target.value)} placeholder="Optional" /></label><p className="field-note outsource-wide">This entry will add {fmt(finishedForForm)} finished pieces to inventory and update the balances left with this person.</p><button type="submit" className="secondary-button" disabled={busy || (!form.finishedBags && !form.unusedPlugPieces && !form.unusedBullets)}>Save partial return</button></form>}
      </article>;
    })}</div>}</section>
  </div>;
}

export default function MaterialIssuancePage() {
  return <ModuleShell title="Material issuance" eyebrow="OUTSOURCED WORK"><SessionGate><OutsourceManager /></SessionGate></ModuleShell>;
}
