import type { Metadata } from "next";
import "./globals.css";
import "./modules.css";
import "./inventory.css";

export const metadata: Metadata = {
  title: "ARMMS | Al-Razzaq Manufacturing",
  description: "Manufacturing, outsourced fitment, inventory and worker ledger management.",
  applicationName: "ARMMS",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}

