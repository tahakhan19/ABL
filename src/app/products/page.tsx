"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ModuleShell } from "@/components/module-shell";
import { SessionGate } from "@/components/session-gate";
import { getSupabaseClient } from "@/lib/supabase";

type Product = { id: string; code: string; name: string; plug_pieces_per_bag: number };
type Color = { id: string; name: string };
type Variant = { id: string; product_id: string; color_id: string; with_logo: boolean; quality: "regular" | "export"; active: boolean };

function ProductManager() {
  const supabase = getSupabaseClient()!;
  const [products, setProducts] = useState<Product[]>([]);
  const [colors, setColors] = useState<Color[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [productId, setProductId] = useState("");
  const [colorId, setColorId] = useState("");
  const [withLogo, setWithLogo] = useState(true);
  const [quality, setQuality] = useState<"regular" | "export">("regular");
  const [newColor, setNewColor] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const [productResult, colorResult, variantResult] = await Promise.all([
      supabase.from("products").select("id,code,name,plug_pieces_per_bag").eq("active", true).order("code"),
      supabase.from("colors").select("id,name").eq("active", true).order("name"),
      supabase.from("product_variants").select("id,product_id,color_id,with_logo,quality,active").eq("active", true),
    ]);
    if (productResult.error || colorResult.error || variantResult.error) { setError("Could not load product catalog. Check the database migration and staff permissions."); return; }
    const nextProducts = (productResult.data ?? []) as Product[];
    const nextColors = (colorResult.data ?? []) as Color[];
    setProducts(nextProducts); setColors(nextColors); setVariants((variantResult.data ?? []) as Variant[]);
    setProductId((current) => current || nextProducts[0]?.id || ""); setColorId((current) => current || nextColors[0]?.id || "");
  }

  useEffect(() => { void load(); }, []);
  useEffect(() => { setQuality(withLogo ? "regular" : "export"); }, [withLogo]);
  const selectedProduct = products.find((item) => item.id === productId);
  const selectedColor = colors.find((item) => item.id === colorId);
  const duplicate = useMemo(() => variants.some((item) => item.product_id === productId && item.color_id === colorId && item.with_logo === withLogo && item.quality === quality), [variants, productId, colorId, withLogo, quality]);

  async function createProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage(""); setBusy(true);
    const { error: rpcError } = await supabase.rpc("create_product_variant", { p_product_id: productId, p_color_id: colorId, p_with_logo: withLogo, p_quality: quality });
    setBusy(false);
    if (rpcError) { setError(rpcError.message.includes("already exists") ? "This exact product variation already exists." : rpcError.message); return; }
    setMessage(`${selectedProduct?.code} Â· ${selectedColor?.name} product created.`); await load();
  }

  async function addColor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage(""); setBusy(true);
    const { data, error: rpcError } = await supabase.rpc("create_color", { p_name: newColor.trim() });
    setBusy(false);
    if (rpcError) { setError(rpcError.message); return; }
    setNewColor(""); setColorId(typeof data === "string" ? data : colorId); setMessage("Color added to the catalog."); await load();
  }

  return <div className="module-layout"><section className="module-card"><div className="panel-heading"><div><h2>Product details</h2><p>Select the product type and its variation.</p></div><span className="form-step">NEW PRODUCT</span></div><form className="form-grid product-form" onSubmit={createProduct}><label>Product type<select required value={productId} onChange={(event) => setProductId(event.target.value)}>{products.map((product) => <option key={product.id} value={product.id}>{product.code} Â· {product.plug_pieces_per_bag.toLocaleString()} plugs per bag</option>)}</select></label><label>Color<select required value={colorId} onChange={(event) => setColorId(event.target.value)}>{colors.map((color) => <option key={color.id} value={color.id}>{color.name}</option>)}</select></label><fieldset className="radio-field"><legend>Logo</legend><label><input type="radio" checked={withLogo} onChange={() => setWithLogo(true)} /> With logo</label><label><input type="radio" checked={!withLogo} onChange={() => setWithLogo(false)} /> Without logo</label></fieldset><label>Quality<select value={quality} disabled={!withLogo} onChange={(event) => setQuality(event.target.value as "regular" | "export")}><option value="regular">Regular</option><option value="export">Export</option></select>{!withLogo && <small className="field-hint">Without logo is configured as Export quality.</small>}</label><div className="product-preview"><span className="preview-label">PRODUCT LABEL</span><strong>{selectedProduct?.code ?? "Product"} Â· {selectedColor?.name ?? "Color"} Â· {withLogo ? "With logo" : "Without logo"} Â· {quality === "export" ? "Export" : "Regular"}</strong><small>Each color, logo and quality variation has its own stock balance.</small></div>{error && <p className="form-error">{error}</p>}{message && <p className="form-success">{message}</p>}<button className="primary-button" disabled={busy || !productId || !colorId || duplicate}>{busy ? "Savingâ€¦" : duplicate ? "Product already exists" : "Create product"}</button></form></section>
    <section className="module-card"><div className="panel-heading"><div><h2>Colors</h2><p>Add another color to the product catalog.</p></div></div><form className="inline-form" onSubmit={addColor}><label className="sr-only" htmlFor="new-color">New color</label><input id="new-color" value={newColor} onChange={(event) => setNewColor(event.target.value)} placeholder="Color name" required /><button className="secondary-button" disabled={busy}>Add color</button></form><div className="color-list">{colors.map((color) => <span className="color-chip" key={color.id}>{color.name}</span>)}</div></section></div>;
}

export default function ProductsPage() {
  return <ModuleShell title="Create product" eyebrow="PRODUCT CATALOG"><SessionGate><ProductManager /></SessionGate></ModuleShell>;
}

