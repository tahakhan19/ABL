import Link from "next/link";
import { Activity, ArrowLeftRight, Boxes, ClipboardList, Factory, FileBarChart2, PackageCheck, PackagePlus, Users } from "lucide-react";

const items = [
  { label: "Overview", href: "/", icon: Activity },
  { label: "Inventory", href: "/inventory", icon: Boxes },
  { label: "Create product", href: "/products", icon: PackagePlus },
  { label: "Material issuance", href: "/issues/material", icon: ArrowLeftRight },
  { label: "Finished goods", href: "/production/receipts", icon: PackageCheck },
  { label: "Workers", href: "/workers", icon: Users },
  { label: "Suppliers & vendors", href: "/partners", icon: Factory },
  { label: "Challans", href: "/challans", icon: ClipboardList },
  { label: "Reports", href: "/reports", icon: FileBarChart2 },
];

export function ModuleShell({ title, eyebrow, children }: { title: string; eyebrow: string; children: React.ReactNode }) {
  return <main className="shell"><aside className="sidebar"><Link className="brand" href="/"><span className="brand-mark">AR</span><span><strong>ARMMS</strong><small>AL-RAZZAQ MANUFACTURING</small></span></Link><p className="nav-label">WORKSPACE</p><nav aria-label="Main navigation">{items.map(({ label, href, icon: Icon }) => <Link key={href} href={href} className={`nav-item${(href === "/inventory" && title === "Inventory") || (href === "/products" && title === "Create product") ? " active" : ""}`}><Icon size={17} /><span>{label}</span></Link>)}</nav><div className="sidebar-bottom"><span className="status-dot" />Inventory system <span className="version">v0.2</span></div></aside><section className="main-panel"><header className="topbar"><div className="crumb"><Link href="/">Workspace</Link> <span>/</span> <b>{title}</b></div><span className="today">Karachi Â· PKT</span></header><div className="content"><div className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1></div><Link className="back-link" href="/">Back to overview</Link></div>{children}</div></section></main>;
}

