import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import Link from "next/link";
import { Nav } from "@/components/nav";
import { getLastUpdate } from "@/lib/queries";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin", "latin-ext"], axes: ["wdth"], variable: "--font-archivo" });

export const metadata: Metadata = {
  title: { default: "nba.tools", template: "%s | nba.tools" },
  description: "NBA statistics since 1993-94, updated every morning: scores, player profiles, an interactive stat explorer and game projections.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const updated = await getLastUpdate();
  return (
    <html lang="en" className={archivo.variable}>
      <body>
        <header className="bar">
          <div className="bar-in">
            <Link href="/" className="brand">
              {/* eslint-disable-next-line @next/next/no-img-element -- 8 KB, already the right size */}
              <img src="/logo.webp" alt="" width={36} height={36} />
              nba.tools
            </Link>
            <Nav />
          </div>
        </header>
        <main>{children}</main>
        <footer>
          <div>
            <span>
              {updated && `Updated ${new Date(updated).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York" })} ET. `}
              Not affiliated with the NBA.
            </span>
            <span>
              Data from ESPN and <a href="https://github.com/sportsdataverse/sportsdataverse-data">SportsDataverse</a> (CC BY 4.0)
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
