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
    <header className="no-print sticky top-0 z-40 border-b border-[#EAECF1]/90 bg-white/90 backdrop-blur-md transition-shadow">
      <div className="mx-auto flex w-full max-w-[1600px] items-center justify-between px-4 py-3.5 sm:px-8">
        <Link href="/" className="group flex items-center gap-3.5">
          <img
            src={HTL_LOGO_URL}
            alt="HTL Co. India"
            className="h-10 w-10 rounded-md object-contain transition-transform duration-300 group-hover:scale-105"
          />
          <div className="leading-tight">
            <div className="flex items-center gap-2.5">
              <span className="text-base font-bold tracking-tight text-[#0D1427] sm:text-lg">
                HTL Co. India
              </span>
              <span className="hidden items-center gap-1.5 rounded-full bg-[#3970FF]/10 px-3 py-0.5 text-xs font-medium text-[#3970FF] sm:inline-flex">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#3970FF]" />
                AI Solution Advisor
              </span>
            </div>
            <p className="text-xs text-[#747474]">
              Semiconductor Equipment • Software & AI • Integration
            </p>
          </div>
        </Link>

        <nav className="flex items-center gap-1.5 sm:gap-2.5">
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-all duration-200 sm:text-[15px] ${
                  active
                    ? "bg-[#3970FF] text-white shadow-sm shadow-[#3970FF]/25"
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
            className="hidden items-center gap-1.5 rounded-lg border border-[#D6D8E0] px-3.5 py-2 text-sm font-medium text-[#333333] transition-all duration-200 hover:border-[#3970FF] hover:text-[#3970FF] md:inline-flex"
          >
            <span>htlco.co.in</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </nav>
      </div>
    </header>
  );
}
