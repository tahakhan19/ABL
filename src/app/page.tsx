import Link from "next/link";
import { Activity, ArrowDownToLine, ArrowLeftRight, Boxes, ClipboardList, Factory, FileBarChart2, PackageCheck, PackagePlus, Settings2, Users, WalletCards, Wrench } from "lucide-react";

const navigation = [
  { label: "Overview", href: "/", icon: Activity, active: true },
  { label: "Inventory", href: "/inventory", icon: Boxes },
  { label: "Material receiving", href: "/receiving/material", icon: PackagePlus },
  { label: "Bullet receiving", href: "/receiving/bullets", icon: ArrowDownToLine },
  { label: "Material issuance", href: "/issues/material", icon: ArrowLeftRight },
  { label: "Finished goods", href: "/production/receipts", icon: PackageCheck },
  { label: "Workers", href: "/workers", icon: Users },
  { label: "Suppliers & vendors", href: "/partners", icon: Factory },
  { label: "Challans", href: "/challans", icon: ClipboardList },
  { label: "Reports", href: "/reports", icon: FileBarChart2 },
  { label: "Settings", href: "/settings", icon: Settings2 },
];

const cards = [
  { title: "Raw plugs", unit: "pieces", icon: Boxes },
  { title: "Bullet stock", unit: "bullets", icon: Wrench },
  { title: "Finished goods", unit: "pieces", icon: PackageCheck },
  { title: "With workers", unit: "open balances", icon: WalletCards },
];

export default function DashboardPage() {
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  return (
    <main className="shell">
      <aside className="sidebar">
        <Link className="brand" href="/" aria-label="ARMMS home">
          <span className="brand-mark">AR</span>
          <span><strong>ARMMS</strong><small>AL-RAZZAQ MANUFACTURING</small></span>
        </Link>
        <div className="workspace"><span className="workspace-dot" /> Factory workspace <span className="chevron">âŒ„</span></div>
        <p className="nav-label">WORKSPACE</p>
        <nav aria-label="Main navigation">
          {navigation.map(({ label, href, icon: Icon, active }) => <Link key={href} href={href} className={`nav-item${active ? " active" : ""}`}><Icon size={17} strokeWidth={1.8} /><span>{label}</span>{label === "Workers" && <span className="nav-arrow">â€º</span>}</Link>)}
        </nav>
        <div className="sidebar-bottom"><span className="status-dot" />Inventory system <span className="version">v0.1</span></div>
      </aside>

      <section className="main-panel">
        <header className="topbar"><div className="crumb">Workspace <span>/</span> <b>Overview</b></div><div className="top-actions"><span className="today">Karachi Â· PKT</span><button className="avatar" aria-label="Account">AR</button></div></header>
        <div className="content">
          <div className="page-heading"><div><p className="eyebrow">MANUFACTURING CONTROL</p><h1>Good morning</h1><p className="subtitle">Hereâ€™s your production and inventory overview.</p></div><button className="date-button" disabled>Today <span>âŒ„</span></button></div>

          {!configured && <section className="setup-banner" aria-live="polite"><div className="setup-icon"><Settings2 size={19} /></div><div><strong>Connect the database to load live records</strong><p>Add the Supabase project URL and anon key to the Vercel environment variables, then apply the ARMMS database migration. Stock figures will appear here after that setup.</p></div><span className="setup-badge">SETUP REQUIRED</span></section>}

          <div className="section-title"><h2>Stock snapshot</h2><span>Values are read from posted inventory transactions</span></div>
          <div className="metrics-grid">{cards.map(({ title, unit, icon: Icon }) => <article className="metric-card" key={title}><div className="metric-top"><span>{title}</span><span className="metric-icon"><Icon size={17} /></span></div><p className="metric-value">â€”</p><div className="metric-foot"><span>{unit}</span><span className="quiet">Awaiting database</span></div></article>)}</div>

          <div className="lower-grid"><section className="panel"><div className="panel-heading"><div><h2>Recent activity</h2><p>Latest posted stock movements</p></div><Link href="/ledger" className="text-link">Open ledger <span>â†—</span></Link></div><div className="empty-state"><div className="empty-icon"><ClipboardList size={21} /></div><strong>No transactions yet</strong><p>Posted receipts and issues will show here.</p></div></section>
            <section className="panel quick-panel"><div className="panel-heading"><div><h2>Quick actions</h2><p>Record the next movement</p></div></div><div className="quick-actions"><Link href="/receiving/material"><PackagePlus size={17} /><span><b>Receive plugs</b><small>Record incoming raw material</small></span><i>â€º</i></Link><Link href="/receiving/bullets"><ArrowDownToLine size={17} /><span><b>Receive bullets</b><small>Enter actual batch quantity</small></span><i>â€º</i></Link><Link href="/issues/material"><ArrowLeftRight size={17} /><span><b>Issue to worker</b><small>Create an auditable challan</small></span><i>â€º</i></Link></div></section>
          </div>
          <footer className="footer">ARMMS <span>Â·</span> Al-Razzaq Manufacturing Management System <span className="footer-right">Stock is updated only by posted transactions.</span></footer>
        </div>
      </section>
    </main>
  );
}

