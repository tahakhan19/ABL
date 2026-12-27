"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ModuleShell } from "@/components/module-shell";
import { SessionGate } from "@/components/session-gate";
import { getSupabaseClient } from "@/lib/supabase";

type Product = { id: string; code: string; name: string };
type Color = { id: string; name: string };
type Variant = { id: string; product_id: string; color_id: string; with_logo: boolean; quality: string; active: boolean };
type Vendor = { id: string; name: string };
type Balance = { stock_type: string; product_variant_id: string | null; bullet_batch_id: string | null; unit: string; quantity_on_hand: number; with_bullet: boolean };
type ReceiptLine = { receipt_id: string; product_variant_id: string; pieces_per_bag: number; plug_bags: number; pieces_received: number; notes: string | null; created_at: string };
type PlugTransaction = { source_id: string; product_variant_id: string | null; with_bullet: boolean; quantity_change: number; posted_at: string };
type Receipt = { id: string; vendor_id: string | null; received_on: string };
type Batch = { id: string; product_id: string; receipt_id: string; batch_reference: string | null; actual_bullets: number };

function InventoryManager() {
  const supabase = getSupabaseClient();
  const [products, setProducts] = useState<Product[]>([]);
  const [colors, setColors] = useState<Color[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [plugLines, setPlugLines] = useState<ReceiptLine[]>([]);
  const [plugTransactions, setPlugTransactions] = useState<PlugTransaction[]>([]);
  const [materialReceipts, setMaterialReceipts] = useState<Receipt[]>([]);
  const [bulletReceipts, setBulletReceipts] = useState<Receipt[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [mode, setMode] = useState<"plugs" | "bullets">("plugs");
  const [variantId, setVariantId] = useState("");
  const [productId, setProductId] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [piecesPerBag, setPiecesPerBag] = useState("");
  const [bagCount, setBagCount] = useState("");
  const [quantity, setQuantity] = useState("");
  const [batchRef, setBatchRef] = useState("");
  const [notes, setNotes] = useState("");
  const [withBullet, setWithBullet] = useState(false);
  const [newVendor, setNewVendor] = useState("");
  const [addingVendor, setAddingVendor] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    if (!supabase) return;
    const [productResult, colorResult, variantResult, vendorResult, balanceResult, lineResult, materialResult, bulletResult, batchResult, transactionResult] = await Promise.all([
      supabase.from("products").select("id,code,name").eq("active", true).order("name"),
      supabase.from("colors").select("id,name").eq("active", true).order("name"),
      supabase.from("product_variants").select("id,product_id,color_id,with_logo,quality,active").eq("active", true),
      supabase.from("vendors").select("id,name").eq("active", true).order("name"),
      supabase.from("stock_balances").select("stock_type,product_variant_id,bullet_batch_id,unit,quantity_on_hand,with_bullet"),
      supabase.from("material_receipt_lines").select("receipt_id,product_variant_id,pieces_per_bag,plug_bags,pieces_received,notes,created_at").order("created_at", { ascending: false }),
      supabase.from("material_receipts").select("id,vendor_id,received_on").eq("status", "posted").order("received_on", { ascending: false }),
      supabase.from("bullet_receipts").select("id,vendor_id,received_on").eq("status", "posted").order("received_on", { ascending: false }),
      supabase.from("bullet_batches").select("id,product_id,receipt_id,batch_reference,actual_bullets"),
      supabase.from("stock_transactions").select("source_id,product_variant_id,with_bullet,quantity_change,posted_at").eq("source_table", "material_receipts").eq("stock_type", "raw_plug").order("posted_at", { ascending: false }),
    ]);
    const failedQuery = ([
      ["products", productResult.error], ["colors", colorResult.error], ["product_variants", variantResult.error],
      ["vendors", vendorResult.error], ["stock_balances", balanceResult.error], ["material_receipt_lines", lineResult.error],
      ["material_receipts", materialResult.error], ["bullet_receipts", bulletResult.error], ["bullet_batches", batchResult.error],
      ["stock_transactions", transactionResult.error],
    ] as const).find((entry) => entry[1] !== null);
    if (failedQuery) { setError(`Inventory could not load ${failedQuery[0]}: ${failedQuery[1]?.message ?? "unknown database error"}`); return; }
    const nextProducts = (productResult.data ?? []) as Product[];
    const nextVariants = (variantResult.data ?? []) as Variant[];
    const nextVendors = (vendorResult.data ?? []) as Vendor[];
    setProducts(nextProducts); setColors((colorResult.data ?? []) as Color[]); setVariants(nextVariants); setVendors(nextVendors);
    setBalances((balanceResult.data ?? []) as Balance[]); setPlugLines((lineResult.data ?? []) as ReceiptLine[]);
    setPlugTransactions((transactionResult.data ?? []) as PlugTransaction[]);
    setMaterialReceipts((materialResult.data ?? []) as Receipt[]); setBulletReceipts((bulletResult.data ?? []) as Receipt[]); setBatches((batchResult.data ?? []) as Batch[]);
    setVariantId((current) => current || nextVariants[0]?.id || ""); setProductId((current) => current || nextProducts[0]?.id || ""); setVendorId((current) => current || nextVendors[0]?.id || "");
  }

  useEffect(() => { void load(); }, []);
  const variantName = (variant: Variant) => {
    const product = products.find((item) => item.id === variant.product_id);
    const color = colors.find((item) => item.id === variant.color_id);
    return `${product?.name ?? "Product"} - ${color?.name ?? "Color"} - ${variant.with_logo ? "With logo" : "Without logo"} - ${variant.quality === "export" ? "Export" : "Regular"}`;
  };
  const plugBalances = balances.filter((balance) => balance.stock_type === "raw_plug");
  const bulletBalances = balances.filter((balance) => balance.stock_type === "bullet");
  const sum = (rows: Balance[]) => rows.reduce((total, row) => total + Number(row.quantity_on_hand), 0);
  const totalPlugPieces = (Number(piecesPerBag) || 0) * (Number(bagCount) || 0);
  const vendorName = (id: string | null | undefined) => vendors.find((vendor) => vendor.id === id)?.name ?? "Not recorded";
  const plugSource = (variantIdValue: string) => {
    const line = plugLines.find((item) => item.product_variant_id === variantIdValue);
    const receipt = materialReceipts.find((item) => item.id === line?.receipt_id);
    if (!line || !receipt) return "Source details unavailable";
    return `${vendorName(receipt.vendor_id)} - ${line.plug_bags} bags x ${line.pieces_per_bag.toLocaleString()} pcs`;
  };
  const bulletSource = (batchId: string | null) => {
    const batch = batches.find((item) => item.id === batchId);
    const receipt = bulletReceipts.find((item) => item.id === batch?.receipt_id);
    return receipt ? `From ${vendorName(receipt.vendor_id)}${batch?.batch_reference ? ` - ${batch.batch_reference}` : ""}` : "Source details unavailable";
  };

  async function addVendor() {
    if (!supabase) return;
    if (!newVendor.trim()) return;
    setBusy(true); setError(""); setMessage("");
    const { data, error: rpcError } = await supabase.rpc("create_vendor", { p_name: newVendor.trim() });
    setBusy(false);
    if (rpcError) { setError(rpcError.message); return; }
    const createdId = typeof data === "string" ? data : "";
    setNewVendor(""); setAddingVendor(false); await load(); if (createdId) setVendorId(createdId); setMessage("Vendor added to the list.");
  }

  async function addStock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    if (!supabase) { setBusy(false); setError("Connect Supabase before posting inventory."); return; }
    if (!vendorId) { setBusy(false); setError("Select the vendor this stock came from."); return; }
    const confirmed = mode === "plugs"
      ? window.confirm(`Post ${Number(bagCount).toLocaleString()} bags x ${Number(piecesPerBag).toLocaleString()} pieces per bag (${totalPlugPieces.toLocaleString()} total pieces, ${withBullet ? "with bullet" : "without bullet"}) to inventory from ${vendorName(vendorId)}?`)
      : window.confirm(`Post an actual batch of ${Number(quantity).toLocaleString()} bullets from ${vendorName(vendorId)}?`);
    if (!confirmed) { setBusy(false); return; }
    const rpc = mode === "plugs"
      ? await supabase.rpc("receive_plug_stock", { p_product_variant_id: variantId, p_pieces_per_bag: Number(piecesPerBag), p_bag_count: Number(bagCount), p_vendor_id: vendorId, p_notes: notes || null, p_with_bullet: withBullet })
      : await supabase.rpc("receive_bullet_batch", { p_product_id: productId, p_actual_bullets: Number(quantity), p_batch_reference: batchRef || null, p_notes: notes || null, p_vendor_id: vendorId });
    setBusy(false);
    if (rpc.error) { setError(rpc.error.message); return; }
    setMessage(mode === "plugs" ? `${totalPlugPieces.toLocaleString()} plug pieces (${withBullet ? "with bullet" : "without bullet"}) were added from ${vendorName(vendorId)}.` : `Bullet batch added from ${vendorName(vendorId)} with its actual quantity.`);
    setQuantity(""); setBagCount(""); setBatchRef(""); setNotes(""); await load();
  }

  return <div className="module-layout"><section className="module-card inventory-entry"><div className="panel-heading"><div><h2>Add stock</h2><p>Record product, bag count and source in one entry.</p></div><span className="form-step">LEDGER POSTING</span></div><div className="mode-tabs" role="tablist" aria-label="Stock type"><button role="tab" aria-selected={mode === "plugs"} className={mode === "plugs" ? "selected" : ""} onClick={() => { setMode("plugs"); setQuantity(""); }}>Plug product</button><button role="tab" aria-selected={mode === "bullets"} className={mode === "bullets" ? "selected" : ""} onClick={() => { setMode("bullets"); setQuantity(""); }}>Bullet batch</button></div><form className="form-grid" onSubmit={addStock}>{mode === "plugs" ? <><label>Product<select required disabled={!supabase} value={variantId} onChange={(event) => setVariantId(event.target.value)}><option value="" disabled>Select a product</option>{variants.map((variant) => <option value={variant.id} key={variant.id}>{variantName(variant)}</option>)}</select>{variants.length === 0 && <small className="field-hint">Create a product first. <Link href="/products">Create product</Link></small>}</label><label>Bullet status<select value={withBullet ? "with" : "without"} onChange={(event) => setWithBullet(event.target.value === "with")}><option value="without">Without bullet</option><option value="with">With bullet</option></select><small className="field-hint">This labels the plug stock only. Bullet processing is recorded separately.</small></label><label>Pieces per bag<input type="number" min="1" step="1" inputMode="numeric" required value={piecesPerBag} onChange={(event) => setPiecesPerBag(event.target.value)} placeholder="How many pieces in one bag?" /></label><label>Number of bags<input type="number" min="1" step="1" inputMode="numeric" required value={bagCount} onChange={(event) => setBagCount(event.target.value)} placeholder="How many bags arrived?" /></label><div className="calculated-total"><span>Total pieces</span><strong>{totalPlugPieces.toLocaleString()}</strong></div></> : <><label>Product<select required disabled={!supabase} value={productId} onChange={(event) => setProductId(event.target.value)}><option value="" disabled>Select a product</option>{products.map((product) => <option value={product.id} key={product.id}>{product.name}</option>)}</select></label><label>Actual bullet quantity<input type="number" min="1" step="1" inputMode="numeric" required value={quantity} onChange={(event) => setQuantity(event.target.value)} placeholder="Enter actual bullet count" /></label><label>Batch / challan reference <span className="optional">Optional</span><input value={batchRef} onChange={(event) => setBatchRef(event.target.value)} placeholder="Supplier batch number" /></label><p className="field-note">Enter the actual count for this batch. ZL quantity is never assumed from a fixed bag size.</p></>}
    <label>Vendor<select required disabled={!supabase} value={vendorId} onChange={(event) => setVendorId(event.target.value)}><option value="" disabled>Select where this came from</option>{vendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}</select></label><label>Notes <span className="optional">Optional</span><input value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Receipt note" /></label><div className="vendor-add"><button type="button" className="text-button" disabled={!supabase} onClick={() => setAddingVendor((value) => !value)}>{addingVendor ? "Cancel add vendor" : "+ Add a vendor"}</button>{addingVendor && <div className="inline-form"><input aria-label="Vendor name" value={newVendor} onChange={(event) => setNewVendor(event.target.value)} placeholder="e.g. Sattar Bhai" /><button type="button" className="secondary-button" disabled={!supabase || busy || !newVendor.trim()} onClick={() => void addVendor()}>Save vendor</button></div>}</div>{error && <p className="form-error">{error}</p>}{message && <p className="form-success">{message}</p>}<button className="primary-button" disabled={!supabase || busy || !vendorId || (mode === "plugs" ? !variantId || !piecesPerBag || !bagCount : !productId || !quantity)}>{!supabase ? "Connect Supabase to save" : busy ? "Posting..." : mode === "plugs" ? "Add bags to inventory" : "Add bullet batch"}</button></form></section>
    <section className="module-card"><div className="panel-heading"><div><h2>Current stock</h2><p>Calculated from posted stock transactions</p></div><button className="text-button" onClick={() => void load()}>Refresh</button></div><div className="stock-totals"><article><span>Raw plugs</span><strong>{sum(plugBalances).toLocaleString()}</strong><small>pieces on hand</small></article><article><span>Bullets</span><strong>{sum(bulletBalances).toLocaleString()}</strong><small>bullets on hand</small></article></div><div className="stock-list"><h3>Plug products</h3>{plugBalances.length ? plugBalances.map((balance) => { const variant = variants.find((item) => item.id === balance.product_variant_id); return <div className="stock-row" key={`${balance.product_variant_id}-${balance.with_bullet}`}><span>{variant ? variantName(variant) : "Unknown product"}<small>{balance.with_bullet ? "With bullet" : "Without bullet"} - {plugSource(balance.product_variant_id ?? "")}</small></span><b>{Number(balance.quantity_on_hand).toLocaleString()} pcs</b></div>; }) : <p className="empty-copy">No plug stock has been posted yet.</p>}<h3>Bullet batches</h3>{bulletBalances.length ? bulletBalances.map((balance) => { const batch = batches.find((item) => item.id === balance.bullet_batch_id); const product = products.find((item) => item.id === batch?.product_id); return <div className="stock-row" key={balance.bullet_batch_id}><span>{product?.name ?? "Bullet batch"}<small>{bulletSource(batch?.id ?? null)}</small></span><b>{Number(balance.quantity_on_hand).toLocaleString()} bullets</b></div>; }) : <p className="empty-copy">No bullet batches have been posted yet.</p>}</div></section>
    <section className="module-card inventory-details"><div className="panel-heading"><div><h2>Stock receipt details</h2><p>Detailed history of plug stock received into inventory</p></div></div><div className="inventory-table-wrap"><table className="inventory-table"><thead><tr><th>Received</th><th>Product</th><th>Bullet status</th><th>Bags</th><th>Pieces / bag</th><th>Total pieces</th><th>Vendor</th><th>Notes</th></tr></thead><tbody>{plugLines.map((line) => { const receipt = materialReceipts.find((item) => item.id === line.receipt_id); const variant = variants.find((item) => item.id === line.product_variant_id); const transaction = plugTransactions.find((item) => item.source_id === line.receipt_id && item.product_variant_id === line.product_variant_id); return <tr key={`${line.receipt_id}-${line.product_variant_id}`}><td>{receipt ? new Date(receipt.received_on + "T00:00:00").toLocaleDateString() : "—"}</td><td>{variant ? variantName(variant) : "Unknown product"}</td><td>{transaction ? transaction.with_bullet ? "With bullet" : "Without bullet" : "—"}</td><td>{Number(line.plug_bags).toLocaleString()}</td><td>{Number(line.pieces_per_bag).toLocaleString()}</td><td>{Number(line.pieces_received).toLocaleString()}</td><td>{vendorName(receipt?.vendor_id)}</td><td>{line.notes || "—"}</td></tr>; })}</tbody></table>{plugLines.length === 0 && <p className="empty-copy">Plug stock entries will appear here after they are added.</p>}</div></section></div>;
}

export default function InventoryPage() {
  return <ModuleShell title="Inventory" eyebrow="STOCK CONTROL"><SessionGate><InventoryManager /></SessionGate></ModuleShell>;
}
