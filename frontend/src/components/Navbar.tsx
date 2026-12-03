"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ExternalLink } from "lucide-react";

const HTL_LOGO_URL =
  "https://htlco.co.in/wp-content/uploads/2026/03/cropped-HTL_logo_512x512_padded-192x192.png";

export function Navbar() {
  const pathname = usePathname();
  const navItems = [
    { href: "/", label: "Solution Advisor" },
    { href: "/catalog", label: "Products & Solutions" },
    { href: "/admin", label: "Admin" },
  ];

  return (
    <header className="no-print sticky top-0 z-40 border-b border-[#EAECF1] bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-3">
          <img
            src={HTL_LOGO_URL}
            alt="HTL Co. India"
            className="h-9 w-9 rounded-md object-contain"
          />
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-tight text-[#0D1427] sm:text-base">
                HTL Co. India
              </span>
              <span className="hidden rounded-full bg-[#3970FF]/10 px-2 py-0.5 text-[11px] font-medium text-[#3970FF] sm:inline-block">
                AI Solution Advisor
              </span>
            </div>
            <p className="text-[11px] text-[#747474]">
              Semiconductor Equipment • Software & AI • Integration
            </p>
          </div>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2">
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
                  active
                    ? "bg-[#3970FF] text-white"
                    : "text-[#333333] hover:bg-[#F6F7FA] hover:text-[#0D1427]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <a
            href="https://htlco.co.in"
            target="_blank"
            rel="noreferrer"
            className="hidden items-center gap-1 rounded-lg border border-[#D6D8E0] px-3 py-1.5 text-xs font-medium text-[#333333] transition hover:border-[#3970FF] hover:text-[#3970FF] md:inline-flex"
          >
            <span>htlco.co.in</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </nav>
      </div>
    </header>
  );
}
