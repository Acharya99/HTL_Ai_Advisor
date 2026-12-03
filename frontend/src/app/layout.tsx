import type { Metadata } from "next";
import "./globals.css";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "HTL Co. India — AI Solution Advisor",
  description:
    "Tell us what you are trying to build, manufacture, inspect, automate or improve. AI Solution Advisor for HTL Co. India Pvt. Ltd.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col bg-[#F6F7FA] text-[#191919]">
        <Navbar />
        <main className="flex-1">{children}</main>
        <footer className="no-print border-t border-[#EAECF1] bg-white px-4 py-3.5 text-center text-xs leading-relaxed text-[#747474] sm:text-sm">
          <div className="mx-auto max-w-[1600px]">
            AI-generated suggestions are intended to help structure requirements. Product suitability, technical specifications, compatibility, availability, pricing and implementation must be confirmed by HTL Co. India Pvt. Ltd. The AI does not provide a binding quotation or final engineering recommendation.
          </div>
        </footer>
      </body>
    </html>
  );
}
