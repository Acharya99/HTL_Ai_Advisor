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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">
              {product.category} • {product.manufacturer}
            </span>
            <h2 className="text-lg font-semibold text-slate-900">{product.product_name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {product.image_urls?.[0] && (
            <div className="flex h-52 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-3">
              <img
                src={product.image_urls[0]}
                alt={product.product_name}
                className="max-h-full object-contain"
              />
            </div>
          )}

          <p className="text-sm leading-relaxed text-slate-700">{product.description}</p>

          {Object.keys(product.technical_specifications || {}).length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Verified Technical Overview (from HTL Documentation)
              </h3>
              <div className="overflow-hidden rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <tbody className="divide-y divide-slate-200">
                    {Object.entries(product.technical_specifications).map(([k, v]) => (
                      <tr key={k} className="odd:bg-slate-50/60">
                        <th className="w-1/3 px-3 py-2 font-semibold text-slate-800">{k}</th>
                        <td className="px-3 py-2 text-slate-700">{String(v)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Key Capabilities
              </h3>
              <ul className="space-y-1 text-xs text-slate-700">
                {product.key_capabilities.map((c, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Known Limitations & Verification Notes
              </h3>
              <ul className="space-y-1 text-xs text-amber-950">
                {product.limitations.map((l, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>{l}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <a
              href={product.source_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline"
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
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Connect with HTL Sales for Validation
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
