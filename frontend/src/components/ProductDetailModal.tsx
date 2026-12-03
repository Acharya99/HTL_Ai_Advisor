"use client";

import { ExternalLink, X, CheckCircle2, AlertTriangle } from "lucide-react";
import { ProductRecord } from "@/lib/types";

interface ProductDetailModalProps {
  product: ProductRecord | null;
  onClose: () => void;
  onTalkToSales: () => void;
}

export function ProductDetailModal({ product, onClose, onTalkToSales }: ProductDetailModalProps) {
  if (!product) return null;

  return (
    <div
      onClick={onClose}
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-[#0D1427]/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#EAECF1] bg-white shadow-2xl"
      >
        <div className="sticky top-0 flex items-center justify-between border-b border-[#EAECF1] bg-white/95 px-6 py-4 backdrop-blur-sm">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#3970FF]">
              {product.category} • {product.manufacturer}
            </span>
            <h2 className="text-xl font-bold text-[#0D1427]">{product.product_name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#747474] transition hover:bg-[#F6F7FA] hover:text-[#0D1427]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {product.image_urls?.[0] && (
            <div className="flex h-56 items-center justify-center rounded-xl border border-[#EAECF1] bg-[#F6F7FA] p-3">
              <img
                src={product.image_urls[0]}
                alt={product.product_name}
                className="max-h-full object-contain"
              />
            </div>
          )}

          <p className="text-base leading-relaxed text-[#333333]">{product.description}</p>

          {Object.keys(product.technical_specifications || {}).length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#747474]">
                Verified Technical Overview (from HTL Documentation)
              </h3>
              <div className="overflow-hidden rounded-lg border border-[#EAECF1]">
                <table className="w-full text-left text-sm">
                  <tbody className="divide-y divide-[#EAECF1]">
                    {Object.entries(product.technical_specifications).map(([k, v]) => (
                      <tr key={k} className="odd:bg-[#F6F7FA]/70">
                        <th className="w-1/3 px-3.5 py-2.5 font-semibold text-[#0D1427]">{k}</th>
                        <td className="px-3.5 py-2.5 text-[#333333]">{String(v)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#747474]">
                Key Capabilities
              </h3>
              <ul className="space-y-1.5 text-sm text-[#333333]">
                {product.key_capabilities.map((c, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#747474]">
                Known Limitations & Verification Notes
              </h3>
              <ul className="space-y-1.5 text-sm text-amber-950">
                {product.limitations.map((l, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>{l}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EAECF1] pt-4">
            <a
              href={product.source_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3970FF] hover:underline"
            >
              <span>Official HTL Source: {product.source_title || product.source_url}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>

            <button
              type="button"
              onClick={() => {
                onClose();
                onTalkToSales();
              }}
              className="rounded-lg bg-[#3970FF] px-4 py-2 text-xs font-medium text-white shadow-sm shadow-[#3970FF]/20 transition hover:bg-[#295be0]"
            >
              Connect with HTL Sales for Validation
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
