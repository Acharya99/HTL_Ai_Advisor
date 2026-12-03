"use client";

import { useEffect, useState } from "react";
import { BookOpen, Building2, Code2, Cpu, ExternalLink, FileText, Search, Wrench } from "lucide-react";
import { fetchCatalog } from "@/lib/api";
import { ProductRecord } from "@/lib/types";
import { ProductDetailModal } from "@/components/ProductDetailModal";
import { useRouter } from "next/navigation";

export default function CatalogPage() {
  const router = useRouter();
  const [data, setData] = useState<any>(null);
  const [selectedCat, setSelectedCat] = useState<string>("All");
  const [search, setSearch] = useState("");
  const [activeSection, setActiveSection] = useState<"hardware" | "software" | "services" | "company">("hardware");
  const [modalProduct, setModalProduct] = useState<ProductRecord | null>(null);

  useEffect(() => {
    fetchCatalog().then(setData).catch(console.error);
  }, []);

  if (!data) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-14 text-center text-sm text-[#747474]">
        Loading HTL Co. India products & solutions...
      </div>
    );
  }

  const products: ProductRecord[] = data.products || [];
  const categories: string[] = ["All", ...Array.from(new Set(products.map((p) => p.category)))];

  const filteredProducts = products.filter((p) => {
    const matchesCat = selectedCat === "All" || p.category === selectedCat;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      p.product_name.toLowerCase().includes(q) ||
      p.manufacturer.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      p.subcategory.toLowerCase().includes(q) ||
      p.application.some((a) => a.toLowerCase().includes(q)) ||
      p.technology.some((t) => t.toLowerCase().includes(q)) ||
      Object.entries(p.technical_specifications || {}).some(
        ([k, v]) => k.toLowerCase().includes(q) || String(v).toLowerCase().includes(q)
      );
    return matchesCat && matchesSearch;
  });

  return (
    <div>
      {/* HTL Deep Navy Header Strip */}
      <section className="relative overflow-hidden bg-[#0D1427] px-4 py-10 text-white sm:px-6">
        <div className="htl-hero-grid pointer-events-none absolute inset-0 opacity-60" />
        <div className="animate-ambient pointer-events-none absolute -top-20 right-10 h-56 w-96 rounded-full bg-[#3970FF]/20 blur-3xl" />
        <div className="relative mx-auto flex w-full max-w-[1600px] flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="animate-fade-up">
            <p className="text-sm font-medium uppercase tracking-wider text-[#8ed1fc]">
              HTL Co. India Pvt. Ltd. • Official Portfolio
            </p>
            <h1 className="mt-1 text-3xl font-bold sm:text-4xl">
              Products, Software & Services
            </h1>
          </div>

          <div className="animate-fade-up flex flex-wrap gap-2" style={{ animationDelay: "80ms" }}>
            {[
              { id: "hardware" as const, label: `Equipment (${products.length})`, icon: Cpu },
              { id: "software" as const, label: "Software & AI", icon: Code2 },
              { id: "services" as const, label: "Services & Training", icon: Wrench },
              { id: "company" as const, label: "Case Studies & Company", icon: Building2 },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeSection === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSection(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium transition-all duration-200 ${
                    active ? "bg-[#3970FF] text-white shadow-sm shadow-[#3970FF]/30" : "bg-white/10 text-slate-200 hover:bg-white/20"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-[1600px] px-4 py-8 sm:px-8">
        {activeSection === "hardware" && (
          <div className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-1.5">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCat(cat)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                      selectedCat === cat
                        ? "bg-[#3970FF] text-white"
                        : "border border-[#EAECF1] bg-white text-[#4c4c4c] hover:border-[#3970FF]"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-80">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#878991]" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search machine (e.g. LW405, Dione, StarkR6)..."
                  className="w-full rounded-lg border border-[#D6D8E0] bg-white py-2 pl-9 pr-3 text-xs focus:border-[#3970FF] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {filteredProducts.map((p, idx) => (
                <div
                  key={p.id}
                  style={{ animationDelay: `${Math.min(idx * 35, 350)}ms` }}
                  className="group animate-fade-up flex flex-col overflow-hidden rounded-2xl border border-[#EAECF1] bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#3970FF]/50 hover:shadow-md"
                >
                  <div className="flex h-44 items-center justify-center overflow-hidden border-b border-[#EAECF1] bg-[#F6F7FA] p-4">
                    {p.image_urls?.[0] ? (
                      <img src={p.image_urls[0]} alt={p.product_name} className="max-h-full object-contain transition-transform duration-500 group-hover:scale-105" />
                    ) : (
                      <Cpu className="h-10 w-10 text-[#878991]" />
                    )}
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <div className="text-xs font-medium text-[#3970FF] sm:text-sm">
                      {p.category} • {p.manufacturer}
                    </div>
                    <h3 className="mt-1 text-lg font-bold text-[#0D1427] transition-colors group-hover:text-[#3970FF]">{p.product_name}</h3>
                    <p className="mt-2 line-clamp-3 flex-1 text-sm leading-relaxed text-[#4c4c4c]">
                      {p.description}
                    </p>
                    <div className="mt-4 flex items-center justify-between border-t border-[#EAECF1] pt-3">
                      <a
                        href={p.source_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-[#747474] hover:text-[#3970FF] sm:text-sm"
                      >
                        <span>htlco.co.in</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => setModalProduct(p)}
                        className="rounded-lg bg-[#0D1427] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#3970FF] sm:text-sm"
                      >
                        View Details
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeSection === "software" && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {data.software_capabilities.map((sw: any) => (
              <div key={sw.id} className="rounded-xl border border-[#EAECF1] bg-white p-6 shadow-sm">
                <div className="text-xs font-medium text-[#3970FF]">{sw.domain}</div>
                <h3 className="mt-1 text-lg font-bold text-[#0D1427]">{sw.name}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#4c4c4c]">{sw.description}</p>
                <ul className="mt-3 space-y-1 text-xs text-[#333333]">
                  {sw.capabilities.map((c: string, i: number) => (
                    <li key={i}>• {c}</li>
                  ))}
                </ul>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {sw.technologies.map((tech: string) => (
                    <span key={tech} className="rounded-full border border-[#EAECF1] bg-[#F6F7FA] px-2.5 py-0.5 text-[11px] text-[#333333]">
                      {tech}
                    </span>
                  ))}
                </div>
                <a
                  href={sw.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-[#3970FF] hover:underline"
                >
                  <span>View on htlco.co.in</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            ))}
          </div>
        )}

        {activeSection === "services" && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {data.services.map((svc: any) => (
              <div key={svc.id} className="rounded-xl border border-[#EAECF1] bg-white p-6 shadow-sm">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F6F7FA] px-2.5 py-0.5 text-xs font-medium text-[#3970FF]">
                  <BookOpen className="h-3 w-3" /> {svc.category}
                </span>
                <h3 className="mt-2 text-lg font-bold text-[#0D1427]">{svc.name}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#4c4c4c]">{svc.description}</p>
                <ul className="mt-3 space-y-1 text-xs text-[#333333]">
                  {svc.capabilities.map((c: string, i: number) => (
                    <li key={i}>• {c}</li>
                  ))}
                </ul>
                <a
                  href={svc.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-[#3970FF] hover:underline"
                >
                  <span>Official Service Page</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            ))}
          </div>
        )}

        {activeSection === "company" && (
          <div className="space-y-6">
            <div className="rounded-xl border border-[#EAECF1] bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-[#0D1427]">{data.company_profile.name}</h2>
              <p className="mt-1 text-xs text-[#747474]">
                {data.company_profile.parent_company} • {data.company_profile.certification} • {data.company_profile.membership}
              </p>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[#747474]">
                    Infrastructure & Global Footprint
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-xs text-[#333333]">
                    {data.company_profile.infrastructure.map((inf: string, i: number) => (
                      <li key={i}>• {inf}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[#747474]">
                    India Offices & Official Contacts
                  </h3>
                  <div className="mt-2 space-y-1 text-xs text-[#333333]">
                    <p><strong>Bangalore HQ:</strong> {data.company_profile.contacts.bangalore_address}</p>
                    <p><strong>Kolkata Branch:</strong> {data.company_profile.contacts.kolkata_address}</p>
                    <p><strong>Sales Email:</strong> {data.company_profile.contacts.sales_email} | <strong>Phone:</strong> {data.company_profile.contacts.bangalore_phone}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#EAECF1] bg-white p-6 shadow-sm">
              <h3 className="text-base font-bold text-[#0D1427]">Published HTL Case Studies</h3>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {data.case_studies.map((cs: any) => (
                  <div key={cs.title} className="flex items-start justify-between gap-3 rounded-lg border border-[#EAECF1] p-3.5 text-xs">
                    <div>
                      <div className="font-semibold text-[#0D1427]">{cs.title}</div>
                      <p className="mt-0.5 text-[#4c4c4c]">{cs.summary}</p>
                    </div>
                    <a
                      href={cs.pdf_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#D6D8E0] px-2.5 py-1 text-xs font-medium text-[#3970FF] hover:bg-[#F6F7FA]"
                    >
                      <FileText className="h-3 w-3" /> PDF
                    </a>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <ProductDetailModal
        product={modalProduct}
        onClose={() => setModalProduct(null)}
        onTalkToSales={() => router.push("/")}
      />
    </div>
  );
}
