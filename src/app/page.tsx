"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, ArrowLeftRight, Boxes, ClipboardList, Factory, PackageCheck, PackagePlus, Users, WalletCards, Wrench } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";

type StockBalance = { stock_type: string; quantity_on_hand: number | string };
type WorkerBalance = { worker_id: string; quantity_outstanding: number | string };
type Transaction = { stock_type: string; quantity_change: number | string; unit: string; source_table: string; posted_at: string };

const navigation = [
  { label: "Overview", href: "/", icon: Activity, active: true },
  { label: "Inventory", href: "/inventory", icon: Boxes },
  { label: "Create product", href: "/products", icon: PackagePlus },
  { label: "Material issuance", href: "/issues/material", icon: ArrowLeftRight },
  { label: "Finished goods", href: "/production/receipts", icon: PackageCheck },
  { label: "Workers", href: "/workers", icon: Users },
  { label: "Suppliers & vendors", href: "/partners", icon: Factory },
];

const metricCards = [
  { key: "plugs", title: "Raw plugs", unit: "pieces", icon: Boxes },
  { key: "bullets", title: "Bullet stock", unit: "bullets", icon: Wrench },
  { key: "finished", title: "Finished goods", unit: "pieces", icon: PackageCheck },
  { key: "workers", title: "With workers", unit: "workers with open balances", icon: WalletCards },
] as const;

function movementLabel(source: string) {
  if (source === "material_receipts") return "Plug stock received";
  if (source === "bullet_receipts") return "Bullet batch received";
  if (source === "material_issues") return "Material issued";
  if (source === "finished_goods_receipts") return "Finished goods received";
  return "Stock movement";
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("en-PK", { maximumFractionDigits: 0 }).format(value);
}

function DashboardPage() {
  const supabase = getSupabaseClient();
  const [balances, setBalances] = useState<StockBalance[]>([]);
  const [workerBalances, setWorkerBalances] = useState<WorkerBalance[]>([]);
  const [recent, setRecent] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadOverview() {
      if (!supabase) { setLoading(false); return; }
      const [stockResult, workerResult, activityResult] = await Promise.all([
        supabase.from("stock_balances").select("stock_type,quantity_on_hand"),
        supabase.from("worker_balances").select("worker_id,quantity_outstanding"),
        supabase.from("stock_transactions").select("stock_type,quantity_change,unit,source_table,posted_at").order("posted_at", { ascending: false }).limit(6),
      ]);
      if (!active) return;
      const failed = stockResult.error ?? workerResult.error ?? activityResult.error;
      if (failed) {
        setError(failed.message);
        setLoading(false);
        return;
      }
      setBalances((stockResult.data ?? []) as StockBalance[]);
      setWorkerBalances((workerResult.data ?? []) as WorkerBalance[]);
      setRecent((activityResult.data ?? []) as Transaction[]);
      setError("");
      setLoading(false);
    }
    void loadOverview();
    return () => { active = false; };
  }, [supabase]);

  const valueFor = (type: string) => balances.filter((row) => row.stock_type === type).reduce((total, row) => total + Number(row.quantity_on_hand), 0);
  const workerCount = new Set(workerBalances.filter((row) => Number(row.quantity_outstanding) !== 0).map((row) => row.worker_id)).size;
  const values: Record<string, number> = { plugs: valueFor("raw_plug"), bullets: valueFor("bullet"), finished: valueFor("finished_goods"), workers: workerCount };
  const configured = Boolean(supabase);

  return (
    <main className="shell">
      <aside className="sidebar">
        <Link className="brand" href="/" aria-label="ARMMS home">
          <span className="brand-mark">AR</span>
          <span><strong>ARMMS</strong><small>AL-RAZZAQ MANUFACTURING</small></span>
        </Link>
        <div className="workspace"><span className="workspace-dot" /> Factory workspace <span className="chevron">⌄</span></div>
        <p className="nav-label">WORKSPACE</p>
        <nav aria-label="Main navigation">
          {navigation.map(({ label, href, icon: Icon, active }) => <Link key={href} href={href} className={`nav-item${active ? " active" : ""}`}><Icon size={17} strokeWidth={1.8} /><span>{label}</span></Link>)}
        </nav>
        <div className="sidebar-bottom"><span className="status-dot" />Inventory system <span className="version">v0.3</span></div>
      </aside>

      <section className="main-panel">
        <header className="topbar"><div className="crumb">Workspace <span>/</span> <b>Overview</b></div><div className="top-actions"><span className="today">Karachi · PKT</span><span className="avatar" aria-label="ARMMS account">AR</span></div></header>
        <div className="content">
          <div className="page-heading"><div><p className="eyebrow">MANUFACTURING CONTROL</p><h1>Factory overview</h1><p className="subtitle">Live stock balances and recent activity across your factory.</p></div><span className="date-badge">Karachi workspace</span></div>

          {!configured && <section className="setup-banner" aria-live="polite"><div className="setup-icon"><Activity size={19} /></div><div><strong>Connect the database to load live records</strong><p>Connect Supabase to the Vercel project. Stock figures will appear here after the database is ready.</p></div><span className="setup-badge">SETUP REQUIRED</span></section>}

          <div className="section-title"><h2>Stock snapshot</h2><span>Calculated from posted inventory transactions</span></div>
          <div className="metrics-grid">{metricCards.map(({ key, title, unit, icon: Icon }) => <article className="metric-card" key={key}><div className="metric-top"><span>{title}</span><span className="metric-icon"><Icon size={17} /></span></div><p className="metric-value">{loading ? "…" : configured && !error ? formatNumber(values[key]) : "—"}</p><div className="metric-foot"><span>{unit}</span><span className="quiet">{loading ? "Loading" : error ? "Unavailable" : configured ? "Live" : "Awaiting database"}</span></div></article>)}</div>
          {error && <p className="dashboard-error">Could not load overview data: {error}</p>}

          <div className="lower-grid"><section className="panel"><div className="panel-heading"><div><h2>Recent activity</h2><p>Latest posted stock movements</p></div><Link href="/ledger" className="text-link">Open ledger <span>→</span></Link></div>{loading ? <div className="empty-state"><strong>Loading activity…</strong></div> : recent.length ? <div className="activity-list">{recent.map((item, index) => <div className="activity-row" key={`${item.posted_at}-${index}`}><span className="activity-icon"><ClipboardList size={15} /></span><span className="activity-copy"><b>{movementLabel(item.source_table)}</b><small>{new Date(item.posted_at).toLocaleString("en-PK", { timeZone: "Asia/Karachi", dateStyle: "medium", timeStyle: "short" })}</small></span><strong>{Number(item.quantity_change) > 0 ? "+" : ""}{formatNumber(Number(item.quantity_change))} {item.unit}</strong></div>)}</div> : <div className="empty-state"><div className="empty-icon"><ClipboardList size={21} /></div><strong>{error ? "Activity unavailable" : "No transactions yet"}</strong><p>Posted receipts and issues will show here.</p></div>}</section>
            <section className="panel quick-panel"><div className="panel-heading"><div><h2>Quick actions</h2><p>Record the next movement</p></div></div><div className="quick-actions"><Link href="/products"><PackagePlus size={17} /><span><b>Create product</b><small>Set name, color, logo and quality</small></span><i>›</i></Link><Link href="/inventory"><Boxes size={17} /><span><b>Add inventory</b><small>Record plug stock or bullet batches</small></span><i>›</i></Link><Link href="/issues/material"><ArrowLeftRight size={17} /><span><b>Issue to worker</b><small>Record an auditable stock movement</small></span><i>›</i></Link></div></section>
          </div>
          <footer className="footer">ARMMS <span>·</span> Al-Razzaq Manufacturing Management System <span className="footer-right">Stock updates come from posted transactions.</span></footer>
        </div>
      </section>
    </main>
  );
}

export default DashboardPage;
