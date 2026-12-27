"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ModuleShell } from "@/components/module-shell";
import { SessionGate } from "@/components/session-gate";
import { getSupabaseClient } from "@/lib/supabase";

type Product = { id: string; code: string; name: string };
type Color = { id: string; name: string };
type Variant = { id: string; product_id: string; color_id: string; with_logo: boolean; quality: "regular" | "export"; active: boolean };

function ProductManager() {
  const supabase = getSupabaseClient()!;
  const [products, setProducts] = useState<Product[]>([]);
  const [colors, setColors] = useState<Color[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [productName, setProductName] = useState("");
  const [colorId, setColorId] = useState("");
  const [withLogo, setWithLogo] = useState(true);
  const [quality, setQuality] = useState<"regular" | "export">("regular");
  const [newColor, setNewColor] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const [productResult, colorResult, variantResult] = await Promise.all([
      supabase.from("products").select("id,code,name").eq("active", true).order("name"),
      supabase.from("colors").select("id,name").eq("active", true).order("name"),
      supabase.from("product_variants").select("id,product_id,color_id,with_logo,quality,active").eq("active", true),
    ]);
    if (productResult.error || colorResult.error || variantResult.error) { setError("Could not load the catalog. Check the database migration and staff permissions."); return; }
    const nextProducts = (productResult.data ?? []) as Product[];
    const nextColors = (colorResult.data ?? []) as Color[];
    setProducts(nextProducts); setColors(nextColors); setVariants((variantResult.data ?? []) as Variant[]);
    setColorId((current) => current || nextColors[0]?.id || "");
  }

  useEffect(() => { void load(); }, []);
  useEffect(() => { setQuality(withLogo ? "regular" : "export"); }, [withLogo]);
  const selectedColor = colors.find((item) => item.id === colorId);
  const existingProduct = products.find((item) => item.name.toLowerCase() === productName.trim().toLowerCase());
  const duplicate = useMemo(() => existingProduct && variants.some((item) => item.product_id === existingProduct.id && item.color_id === colorId && item.with_logo === withLogo && item.quality === quality), [variants, existingProduct, colorId, withLogo, quality]);

  async function createProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage(""); setBusy(true);
    const { error: rpcError } = await supabase.rpc("create_product", { p_name: productName.trim(), p_color_name: selectedColor?.name, p_with_logo: withLogo, p_quality: quality });
    setBusy(false);
    if (rpcError) { setError(rpcError.message); return; }
    setMessage(`${productName.trim()} in ${selectedColor?.name} was created and is ready for inventory.`); setProductName(""); await load();
  }

  async function addColor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage(""); setBusy(true);
    const { data, error: rpcError } = await supabase.rpc("create_color", { p_name: newColor.trim() });
    setBusy(false);
    if (rpcError) { setError(rpcError.message); return; }
    setNewColor(""); setColorId(typeof data === "string" ? data : colorId); setMessage("Color added to the catalog."); await load();
  }

  return <div className="module-layout"><section className="module-card"><div className="panel-heading"><div><h2>Product details</h2><p>Add a name and color. The product then appears in Inventory.</p></div><span className="form-step">NEW PRODUCT</span></div><form className="form-grid product-form" onSubmit={createProduct}><label>Product name<input required maxLength={80} value={productName} onChange={(event) => setProductName(event.target.value)} placeholder="e.g. 650" /></label><label>Color<select required value={colorId} onChange={(event) => setColorId(event.target.value)}><option value="" disabled>Select a color</option>{colors.map((color) => <option key={color.id} value={color.id}>{color.name}</option>)}</select>{colors.length === 0 && <small className="field-hint">Add a color in the panel below.</small>}</label><fieldset className="radio-field"><legend>Logo</legend><label><input type="radio" checked={withLogo} onChange={() => setWithLogo(true)} /> With logo</label><label><input type="radio" checked={!withLogo} onChange={() => setWithLogo(false)} /> Without logo</label></fieldset><label>Quality<select value={quality} disabled={!withLogo} onChange={(event) => setQuality(event.target.value as "regular" | "export")}><option value="regular">Regular</option><option value="export">Export</option></select>{!withLogo && <small className="field-hint">Without logo is configured as Export quality.</small>}</label><div className="product-preview"><span className="preview-label">PRODUCT LABEL</span><strong>{productName.trim() || "Product name"} - {selectedColor?.name ?? "Color"} - {withLogo ? "With logo" : "Without logo"} - {quality === "export" ? "Export" : "Regular"}</strong><small>Inventory stock stays separate for each color, logo and quality variation.</small></div>{error && <p className="form-error">{error}</p>}{message && <p className="form-success">{message}</p>}<button className="primary-button" disabled={busy || !productName.trim() || !colorId || duplicate}>{busy ? "Saving..." : duplicate ? "Product already exists" : "Create product"}</button></form></section>
    <section className="module-card"><div className="panel-heading"><div><h2>Colors</h2><p>Add another color to the product catalog.</p></div></div><form className="inline-form" onSubmit={addColor}><label className="sr-only" htmlFor="new-color">New color</label><input id="new-color" value={newColor} onChange={(event) => setNewColor(event.target.value)} placeholder="Color name" required /><button className="secondary-button" disabled={busy}>Add color</button></form><div className="color-list">{colors.map((color) => <span className="color-chip" key={color.id}>{color.name}</span>)}</div></section></div>;
}

export default function ProductsPage() {
  return <ModuleShell title="Create product" eyebrow="PRODUCT CATALOG"><SessionGate><ProductManager /></SessionGate></ModuleShell>;
}

