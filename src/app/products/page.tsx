"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ModuleShell } from "@/components/module-shell";
import { SessionGate } from "@/components/session-gate";
import { getSupabaseClient } from "@/lib/supabase";

type Product = { id: string; code: string; name: string };
type Color = { id: string; name: string };
type Variant = { id: string; product_id: string; color_id: string; with_logo: boolean; quality: "regular" | "export"; active: boolean };

function ProductManager() {
  const supabase = getSupabaseClient();
  const [products, setProducts] = useState<Product[]>([]);
  const [colors, setColors] = useState<Color[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [productName, setProductName] = useState("");
  const [colorName, setColorName] = useState("");
  const [withLogo, setWithLogo] = useState(true);
  const [quality, setQuality] = useState<"regular" | "export">("regular");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [deletingProductId, setDeletingProductId] = useState("");

  async function load() {
    if (!supabase) return;
    const [productResult, colorResult, variantResult] = await Promise.all([
      supabase.from("products").select("id,code,name").eq("active", true).order("name"),
      supabase.from("colors").select("id,name").eq("active", true).order("name"),
      supabase.from("product_variants").select("id,product_id,color_id,with_logo,quality,active").eq("active", true),
    ]);
    if (productResult.error || colorResult.error || variantResult.error) { setError("Could not load the catalog. Check the migration and staff permissions."); return; }
    setProducts((productResult.data ?? []) as Product[]); setColors((colorResult.data ?? []) as Color[]); setVariants((variantResult.data ?? []) as Variant[]);
  }

  useEffect(() => { if (supabase) void load(); }, [supabase]);
  useEffect(() => { setQuality(withLogo ? "regular" : "export"); }, [withLogo]);
  const existingProduct = products.find((item) => item.name.toLowerCase() === productName.trim().toLowerCase());
  const existingColor = colors.find((item) => item.name.toLowerCase() === colorName.trim().toLowerCase());
  const duplicate = useMemo(() => Boolean(existingProduct && existingColor && variants.some((item) => item.product_id === existingProduct.id && item.color_id === existingColor.id && item.with_logo === withLogo && item.quality === quality)), [variants, existingProduct, existingColor, withLogo, quality]);

  async function createProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage("");
    if (!supabase) return;
    setBusy(true);
    const { error: rpcError } = await supabase.rpc("create_product", { p_name: productName.trim(), p_color_name: colorName.trim(), p_with_logo: withLogo, p_quality: quality });
    setBusy(false);
    if (rpcError) {
      const detail = rpcError.message.toLowerCase();
      setError(detail.includes("schema cache") || detail.includes("could not find the function")
        ? "Supabase is missing the product-creation function. Apply migration 002, then 003, in the Supabase SQL Editor and try again."
        : rpcError.message);
      return;
    }
    setMessage(`${productName.trim()} in ${colorName.trim()} was created and is ready for inventory.`); setProductName(""); setColorName(""); await load();
  }

  async function deleteProduct(product: Product) {
    if (!supabase || deletingProductId) return;
    const confirmed = window.confirm(`Delete product "${product.name}"? This can only be done if it has no inventory or transaction history.`);
    if (!confirmed) return;
    setError(""); setMessage(""); setDeletingProductId(product.id);
    const { error: rpcError } = await supabase.rpc("delete_product", { p_product_id: product.id });
    setDeletingProductId("");
    if (rpcError) {
      const detail = rpcError.message.toLowerCase();
      setError(detail.includes("schema cache") || detail.includes("could not find the function")
        ? "Supabase is missing the delete function. Apply migration 005 in the Supabase SQL Editor, then try again."
        : rpcError.message);
      return;
    }
    setMessage(`${product.name} was deleted.`);
    await load();
  }

  return <div className="module-layout"><section className="module-card"><div className="panel-heading"><div><h2>Product details</h2><p>Add a name and color. The product then appears in Inventory.</p></div><span className="form-step">NEW PRODUCT</span></div><form className="form-grid product-form" onSubmit={createProduct}><label>Product name<input required maxLength={80} value={productName} onChange={(event) => setProductName(event.target.value)} placeholder="e.g. 650" /></label><label>Color<input required maxLength={60} list="known-colors" value={colorName} onChange={(event) => setColorName(event.target.value)} placeholder="e.g. Blue" /><datalist id="known-colors">{colors.map((color) => <option key={color.id} value={color.name} />)}</datalist></label><fieldset className="radio-field"><legend>Logo</legend><label><input type="radio" checked={withLogo} onChange={() => setWithLogo(true)} /> With logo</label><label><input type="radio" checked={!withLogo} onChange={() => setWithLogo(false)} /> Without logo</label></fieldset><label>Quality<select value={quality} disabled={!withLogo} onChange={(event) => setQuality(event.target.value as "regular" | "export")}><option value="regular">Regular</option><option value="export">Export</option></select>{!withLogo && <small className="field-hint">Without logo is configured as Export quality.</small>}</label><div className="product-preview"><span className="preview-label">PRODUCT LABEL</span><strong>{productName.trim() || "Product name"} - {colorName.trim() || "Color"} - {withLogo ? "With logo" : "Without logo"} - {quality === "export" ? "Export" : "Regular"}</strong><small>Inventory stock stays separate for each color, logo and quality variation.</small></div>{error && <p className="form-error">{error}</p>}{message && <p className="form-success">{message}</p>}<button className="primary-button" disabled={!supabase || busy || !productName.trim() || !colorName.trim() || duplicate}>{!supabase ? "Connect Supabase to save" : busy ? "Saving..." : duplicate ? "Product already exists" : "Create product"}</button></form>
      <div className="stock-list"><h3>PRODUCT CATALOG · DELETE PRODUCT</h3>{products.map((product) => <div className="stock-row" key={product.id}><span>{product.name}</span><button className="secondary-button" type="button" disabled={!supabase || Boolean(deletingProductId)} onClick={() => void deleteProduct(product)}>{deletingProductId === product.id ? "Deleting..." : "Delete product"}</button></div>)}{products.length === 0 && <p className="empty-copy">No products to show.</p>}</div>
    </section>
    <section className="module-card"><div className="panel-heading"><div><h2>Available colors</h2><p>New color names are added to this list when a product is created.</p></div></div><div className="color-list">{colors.map((color) => <span className="color-chip" key={color.id}>{color.name}</span>)}{colors.length === 0 && <p className="empty-copy">Colors will load from Supabase after the connection is ready.</p>}</div></section></div>;
}

export default function ProductsPage() {
  return <ModuleShell title="Create product" eyebrow="PRODUCT CATALOG"><SessionGate><ProductManager /></SessionGate></ModuleShell>;
}
