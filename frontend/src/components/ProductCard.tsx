"use client";

import { useState } from "react";
import { AlertTriangle, Check, ChevronDown, ExternalLink, Layers } from "lucide-react";
import { ProductRecommendation, ProductRecord } from "@/lib/types";

interface ProductCardProps {
  recommendation: ProductRecommendation;
  index?: number;
  selectedForCompare: boolean;
  onToggleCompare: (productId: string) => void;
  onViewDetails: (product: ProductRecord) => void;
  onTalkToSales: () => void;
}

export function ProductCard({
  recommendation,
  index = 0,
  selectedForCompare,
  onToggleCompare,
  onViewDetails,
  onTalkToSales,
}: ProductCardProps) {
  const { product, rank_label, best_suited_for, why_it_matches, limitations, source_citation } = recommendation;
  const [imgError, setImgError] = useState(false);
  const [showLimitations, setShowLimitations] = useState(false);
  const primaryImage = product.image_urls?.[0];
  const isBest = rank_label === "Best Match";

  return (
    <div
      style={{ animationDelay: `${index * 95}ms` }}
      className="group animate-fade-up overflow-hidden rounded-2xl border border-[#EAECF1] bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#3970FF]/60 hover:shadow-lg hover:shadow-[#3970FF]/10"
    >
      {/* Minimal Header */}
      <div className="flex items-center justify-between border-b border-[#EAECF1] bg-[#F6F7FA]/80 px-5 py-2.5">
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
              isBest
                ? "animate-soft-glow bg-[#3970FF] text-white"
                : "bg-[#EAECF1] text-[#333333]"
            }`}
          >
            {rank_label}
          </span>
          <span className="text-[11px] text-[#747474]">AI-generated preliminary recommendation</span>
        </div>

        <label className="flex cursor-pointer items-center gap-1.5 rounded-full px-2 py-0.5 text-xs text-[#747474] transition-colors hover:bg-white hover:text-[#191919]">
          <input
            type="checkbox"
            checked={selectedForCompare}
            onChange={() => onToggleCompare(product.id)}
            className="h-3.5 w-3.5 rounded border-[#D6D8E0] text-[#3970FF]"
          />
          <span>Compare</span>
        </label>
      </div>

      <div className="p-5">
        <div className="flex flex-col gap-5 sm:flex-row">
          {/* Clean Product Thumbnail */}
          <div className="flex h-36 w-full shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#EAECF1] bg-[#F6F7FA] sm:w-44">
            {primaryImage && !imgError ? (
              <img
                src={primaryImage}
                alt={product.product_name}
                onError={() => setImgError(true)}
                className="h-full w-full object-contain p-2.5 transition-transform duration-500 ease-out group-hover:scale-105"
              />
            ) : (
              <div className="flex flex-col items-center justify-center p-3 text-center text-[#878991]">
                <Layers className="mb-1 h-6 w-6" />
                <span className="text-[11px]">{product.category}</span>
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium text-[#3970FF]">
              {product.category}
              {product.manufacturer ? ` • ${product.manufacturer}` : ""}
            </div>
            <h3 className="mt-0.5 text-xl font-bold text-[#0D1427] transition-colors duration-200 group-hover:text-[#3970FF] sm:text-2xl">
              {product.product_name}
            </h3>
            <p className="mt-2 line-clamp-2 text-base leading-relaxed text-[#4c4c4c]">
              {product.description}
            </p>

            {/* Concise Why it Matches */}
            {why_it_matches.length > 0 && (
              <ul className="mt-3 space-y-1.5 text-sm text-[#333333] sm:text-[15px]">
                {why_it_matches.slice(0, 3).map((reason, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Check className="mt-1 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            )}

            {best_suited_for.length > 0 && (
              <p className="mt-2.5 text-sm text-[#747474]">
                <span className="font-medium text-[#333333]">Applications:</span>{" "}
                {best_suited_for.slice(0, 2).join(" • ")}
              </p>
            )}
          </div>
        </div>

        {/* Smooth Expandable Limitation & Validation Disclosure */}
        <div className="mt-4 rounded-xl border border-amber-200/80 bg-amber-50/50 px-3.5 py-2.5 transition-colors hover:bg-amber-50/90">
          <button
            type="button"
            onClick={() => setShowLimitations((v) => !v)}
            className="flex w-full items-center justify-between text-left text-xs font-medium text-amber-900"
          >
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>
                Validation required ({limitations.unknown_parameters.length} items) —{" "}
                <span className="font-normal text-amber-800">
                  {limitations.unknown_parameters[0]}
                </span>
              </span>
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-amber-700 transition-transform duration-300 ${
                showLimitations ? "rotate-180" : ""
              }`}
            />
          </button>

          <div
            className={`grid transition-all duration-300 ease-out ${
              showLimitations ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
            }`}
          >
            <div className="overflow-hidden">
              <div className="mt-2.5 space-y-2 border-t border-amber-200/70 pt-2.5 text-xs text-slate-700">
                {limitations.verified_capabilities.length > 0 && (
                  <div>
                    <span className="font-semibold text-[#0D1427]">Verified capability: </span>
                    <span>{limitations.verified_capabilities[0]}</span>
                  </div>
                )}
                {limitations.inferred_suitability.length > 0 && (
                  <div>
                    <span className="font-semibold text-[#0D1427]">Inferred suitability: </span>
                    <span>{limitations.inferred_suitability[0]}</span>
                  </div>
                )}
                <div>
                  <span className="font-semibold text-amber-950">Unknown / Validation required:</span>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-amber-950">
                    {limitations.unknown_parameters.map((u, i) => (
                      <li key={i}>{u}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Clean Action Footer */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EAECF1] pt-3">
          <div className="flex items-center gap-2 text-xs text-[#747474]">
            <span>{source_citation}</span>
            {product.source_url && (
              <a
                href={product.source_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[#3970FF] hover:underline"
              >
                <span>View Source</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onViewDetails(product)}
              className="rounded-lg border border-[#D6D8E0] bg-white px-4 py-2 text-xs font-medium text-[#191919] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#3970FF] hover:text-[#3970FF] sm:text-sm"
            >
              View Details
            </button>
            <button
              type="button"
              onClick={onTalkToSales}
              className="rounded-lg bg-[#3970FF] px-4 py-2 text-xs font-medium text-white shadow-sm shadow-[#3970FF]/20 transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#295be0] active:scale-[0.98] sm:text-sm"
            >
              Talk to HTL Sales
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
