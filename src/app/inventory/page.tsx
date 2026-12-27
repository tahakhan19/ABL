"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ModuleShell } from "@/components/module-shell";
import { SessionGate } from "@/components/session-gate";
import { getSupabaseClient } from "@/lib/supabase";

type Product = { id: string; code: string; name: string; plug_pieces_per_bag: number };
type Color = { id: string; name: string };
type Variant = { id: string; product_id: string; color_id: string; with_logo: boolean; quality: string; active: boolean };
type Balance = { stock_type: string; product_variant_id: string | null; bullet_batch_id: string | null; unit: string; quantity_on_hand: number };
type Batch = { id: string; product_id: string; batch_reference: string | null; actual_bullets: number };

function InventoryManager() {
  const supabase = getSupabaseClient()!;
  const [products, setProducts] = useState<Product[]>([]);
  const [colors, setColors] = useState<Color[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [mode, setMode] = useState<"plugs" | "bullets">("plugs");
  const [variantId, setVariantId] = useState("");
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [batchRef, setBatchRef] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const [productResult, colorResult, variantResult, balanceResult, batchResult] = await Promise.all([
      supabase.from("products").select("id,code,name,plug_pieces_per_bag").eq("active", true).order("code"),
      supabase.from("colors").select("id,name").eq("active", true).order("name"),
      supabase.from("product_variants").select("id,product_id,color_id,with_logo,quality,active").eq("active", true),
      supabase.from("stock_balances").select("stock_type,product_variant_id,bullet_batch_id,unit,quantity_on_hand"),
      supabase.from("bullet_batches").select("id,product_id,batch_reference,actual_bullets"),
    ]);
    const failed = [productResult, colorResult, variantResult, balanceResult, batchResult].some((result) => result.error);
    if (failed) { setError("Could not load inventory. Check the ARMMS migration and staff access."); return; }
    const nextProducts = (productResult.data ?? []) as Product[];
    const nextVariants = (variantResult.data ?? []) as Variant[];
    setProducts(nextProducts); setColors((colorResult.data ?? []) as Color[]); setVariants(nextVariants);
    setBalances((balanceResult.data ?? []) as Balance[]); setBatches((batchResult.data ?? []) as Batch[]);
    setVariantId((current) => current || nextVariants[0]?.id || ""); setProductId((current) => current || nextProducts[0]?.id || "");
  }

  useEffect(() => { void load(); }, []);
  const variantName = (variant: Variant) => {
    const product = products.find((item) => item.id === variant.product_id);
    const color = colors.find((item) => item.id === variant.color_id);
    return `${product?.code ?? "Product"} Â· ${color?.name ?? "Color"} Â· ${variant.with_logo ? "With logo" : "Without logo"} Â· ${variant.quality === "export" ? "Export" : "Regular"}`;
  };
  const plugBalances = balances.filter((balance) => balance.stock_type === "raw_plug");
  const bulletBalances = balances.filter((balance) => balance.stock_type === "bullet");
  const sum = (rows: Balance[]) => rows.reduce((total, row) => total + Number(row.quantity_on_hand), 0);

  async function addStock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage("");
    const parsedQuantity = Number(quantity);
    const confirmed = window.confirm(mode === "plugs" ? `Post ${parsedQuantity.toLocaleString()} plug pieces to inventory?` : `Post an actual batch of ${parsedQuantity.toLocaleString()} bullets to inventory?`);
    if (!confirmed) return;
    setBusy(true);
    const rpc = mode === "plugs"
      ? await supabase.rpc("receive_plug_stock", { p_product_variant_id: variantId, p_pieces: parsedQuantity, p_notes: notes || null })
      : await supabase.rpc("receive_bullet_batch", { p_product_id: productId, p_actual_bullets: parsedQuantity, p_batch_reference: batchRef || null, p_notes: notes || null });
    setBusy(false);
    if (rpc.error) { setError(rpc.error.message); return; }
    setMessage(mode === "plugs" ? "Plug stock was added and posted to the stock ledger." : "Bullet batch was added with its actual quantity.");
    setQuantity(""); setBatchRef(""); setNotes(""); await load();
  }

  return <div className="module-layout"><section className="module-card inventory-entry"><div className="panel-heading"><div><h2>Add stock</h2><p>Plugs and bullets are recorded in one place.</p></div><span className="form-step">POSTED TO LEDGER</span></div><div className="mode-tabs" role="tablist" aria-label="Stock type"><button role="tab" aria-selected={mode === "plugs"} className={mode === "plugs" ? "selected" : ""} onClick={() => { setMode("plugs"); setQuantity(""); }}>Plug product</button><button role="tab" aria-selected={mode === "bullets"} className={mode === "bullets" ? "selected" : ""} onClick={() => { setMode("bullets"); setQuantity(""); }}>Bullet batch</button></div><form className="form-grid" onSubmit={addStock}>{mode === "plugs" ? <label>Product<select required value={variantId} onChange={(event) => setVariantId(event.target.value)}><option value="" disabled>Select a product</option>{variants.map((variant) => <option value={variant.id} key={variant.id}>{variantName(variant)}</option>)}</select>{variants.length === 0 && <small className="field-hint">Create a product variation first. <Link href="/products">Create product</Link></small>}</label> : <><label>Product type<select required value={productId} onChange={(event) => setProductId(event.target.value)}><option value="" disabled>Select a product type</option>{products.map((product) => <option value={product.id} key={product.id}>{product.code}</option>)}</select></label><label>Batch / challan reference <span className="optional">Optional</span><input value={batchRef} onChange={(event) => setBatchRef(event.target.value)} placeholder="e.g. supplier batch number" /></label></>}
      <label>{mode === "plugs" ? "Quantity (pieces)" : "Actual quantity (bullets)"}<input type="number" min="1" step="1" inputMode="numeric" required value={quantity} onChange={(event) => setQuantity(event.target.value)} placeholder={mode === "plugs" ? "Enter pieces" : "Enter actual bullet count"} /></label><label>Notes <span className="optional">Optional</span><input value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Receipt note" /></label>{mode === "bullets" && <p className="field-note">Enter the actual count for this batch. ZL quantity is never assumed from a standard bag size.</p>}{error && <p className="form-error">{error}</p>}{message && <p className="form-success">{message}</p>}<button className="primary-button" disabled={busy || !quantity || (mode === "plugs" ? !variantId : !productId)}>{busy ? "Postingâ€¦" : mode === "plugs" ? "Add plug stock" : "Add bullet batch"}</button></form></section>
    <section className="module-card"><div className="panel-heading"><div><h2>Current stock</h2><p>Calculated from posted stock transactions</p></div><button className="text-button" onClick={() => void load()}>Refresh</button></div><div className="stock-totals"><article><span>Raw plugs</span><strong>{sum(plugBalances).toLocaleString()}</strong><small>pieces on hand</small></article><article><span>Bullets</span><strong>{sum(bulletBalances).toLocaleString()}</strong><small>bullets on hand</small></article></div><div className="stock-list"><h3>Plug products</h3>{plugBalances.length ? plugBalances.map((balance) => { const variant = variants.find((item) => item.id === balance.product_variant_id); return <div className="stock-row" key={balance.product_variant_id}><span>{variant ? variantName(variant) : "Unknown variant"}</span><b>{Number(balance.quantity_on_hand).toLocaleString()} pcs</b></div>; }) : <p className="empty-copy">No plug stock has been posted yet.</p>}<h3>Bullet batches</h3>{bulletBalances.length ? bulletBalances.map((balance) => { const batch = batches.find((item) => item.id === balance.bullet_batch_id); const product = products.find((item) => item.id === batch?.product_id); return <div className="stock-row" key={balance.bullet_batch_id}><span>{product?.code ?? "Bullet batch"}{batch?.batch_reference ? ` Â· ${batch.batch_reference}` : ""}</span><b>{Number(balance.quantity_on_hand).toLocaleString()} bullets</b></div>; }) : <p className="empty-copy">No bullet batches have been posted yet.</p>}</div></section></div>;
}

export default function InventoryPage() {
  return <ModuleShell title="Inventory" eyebrow="STOCK CONTROL"><SessionGate><InventoryManager /></SessionGate></ModuleShell>;
}

