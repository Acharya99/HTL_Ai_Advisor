"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  Database,
  Globe,
  Lock,
  RefreshCw,
  Upload,
  X,
} from "lucide-react";
import {
  adminApproveStaged,
  adminFetchAnalytics,
  adminFetchStaged,
  adminLoginApi,
  adminReindex,
  adminRejectStaged,
  adminSyncWebsite,
  adminToggleProduct,
  adminUpdateProduct,
  adminUploadFile,
  fetchCatalog,
} from "@/lib/api";
import { ProductRecord } from "@/lib/types";

export default function AdminDashboardPage() {
  const [token, setToken] = useState<string>("");
  const [username, setUsername] = useState("htl_admin");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  const [analytics, setAnalytics] = useState<any>(null);
  const [staged, setStaged] = useState<any[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [statusMsg, setStatusMsg] = useState("");
  const [busy, setBusy] = useState(false);

  // Upload state
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadCat, setUploadCat] = useState("Technical Document");

  // Edit product modal state
  const [editingProd, setEditingProd] = useState<ProductRecord | null>(null);
  const [editDesc, setEditDesc] = useState("");

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("htl_admin_token") : null;
    if (saved) {
      setToken(saved);
    }
  }, []);

  useEffect(() => {
    if (token) {
      loadAdminData(token);
    }
  }, [token]);

  async function loadAdminData(tok: string) {
    try {
      const [an, st, cat] = await Promise.all([
        adminFetchAnalytics(tok),
        adminFetchStaged(tok),
        fetchCatalog(undefined, undefined),
      ]);
      setAnalytics(an);
      setStaged(st.items || []);
      // Load active + inactive products
      const resAll = await fetch("/api/catalog?include_inactive=true");
      const allData = await resAll.json();
      setProducts(allData.products || cat.products || []);
    } catch {
      localStorage.removeItem("htl_admin_token");
      setToken("");
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError("");
    try {
      const res = await adminLoginApi(username, password);
      localStorage.setItem("htl_admin_token", res.token);
      setToken(res.token);
    } catch {
      setLoginError("Invalid username or password. Check backend .env ADMIN_USERNAME / ADMIN_PASSWORD.");
    }
  }

  async function handleSyncWebsite() {
    setBusy(true);
    setStatusMsg("");
    try {
      const res = await adminSyncWebsite(token);
      setStatusMsg(res.message);
      await loadAdminData(token);
    } catch (e: any) {
      setStatusMsg(`Sync error: ${e.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleReindex() {
    setBusy(true);
    try {
      const res = await adminReindex(token);
      setStatusMsg(`Re-indexed ${res.chunks_indexed} knowledge chunks.`);
      await loadAdminData(token);
    } finally {
      setBusy(false);
    }
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!uploadFile) return;
    setBusy(true);
    try {
      const res = await adminUploadFile(token, uploadFile, uploadCat);
      setStatusMsg(
        res.status === "staged"
          ? `Uploaded ${res.filename}: staged ${res.items_staged} catalogue records for review.`
          : `Uploaded ${res.filename}: indexed ${res.chunks_indexed} RAG chunks.`
      );
      setUploadFile(null);
      await loadAdminData(token);
    } catch (e: any) {
      setStatusMsg(`Upload failed: ${e.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveProductEdit() {
    if (!editingProd) return;
    setBusy(true);
    try {
      await adminUpdateProduct(token, editingProd.id, { description: editDesc });
      setStatusMsg(`Updated ${editingProd.product_name} and re-indexed RAG knowledge base.`);
      setEditingProd(null);
      await loadAdminData(token);
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2 text-slate-900">
            <Lock className="h-5 w-5 text-blue-600" />
            <h1 className="text-lg font-bold">HTL Admin & Knowledge Base Login</h1>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Manage HTL website crawling, PDF/catalogue ingestion, product records, analytics, and knowledge gap reports.
          </p>
          <form onSubmit={handleLogin} className="mt-4 space-y-3">
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Admin Username"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Admin Password"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
            {loginError && <p className="text-xs text-red-600">{loginError}</p>}
            <button
              type="submit"
              className="w-full rounded-lg bg-slate-900 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Sign In to Admin Dashboard
            </button>
          </form>
        </div>
      </div>
    );
  }

  const m = analytics?.metrics || {};

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            HTL AI Advisor — Admin & Knowledge Governance
          </h1>
          <p className="text-xs text-slate-500">
            Analytics, Knowledge Gap Report, Live HTL Website Sync, Document Upload & Product Controls
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleSyncWebsite}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Globe className="h-3.5 w-3.5" />
            <span>Sync HTL Website</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleReindex}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Re-index Products</span>
          </button>
          <button
            type="button"
            onClick={() => {
              localStorage.removeItem("htl_admin_token");
              setToken("");
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-600 hover:bg-slate-100"
          >
            Sign Out
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-medium text-blue-900">
          {statusMsg}
        </div>
      )}

      {/* Metrics Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
        {[
          { label: "Total Conversations", val: m.total_conversations ?? 0 },
          { label: "Qualified Leads", val: m.qualified_leads ?? 0 },
          { label: "Call Requests", val: m.call_requests ?? 0 },
          { label: "Hardware Enquiries", val: m.hardware_enquiries ?? 0 },
          { label: "Software Enquiries", val: m.software_enquiries ?? 0 },
          { label: "AI Enquiries", val: m.ai_enquiries ?? 0 },
          { label: "Consulting Enquiries", val: m.consulting_enquiries ?? 0 },
          { label: "Product Recommendations", val: m.product_recommendations ?? 0 },
          { label: "Sales Handoffs", val: m.sales_handoffs ?? 0 },
          { label: "Staged KB Reviews", val: m.staged_updates_pending ?? 0 },
        ].map((card) => (
          <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-[11px] font-medium text-slate-500">{card.label}</div>
            <div className="mt-1 text-2xl font-bold text-slate-900">{card.val}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Knowledge Gap Report */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-amber-600" />
            <h2 className="text-sm font-semibold text-slate-900">Knowledge Gap Report</h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Questions where customers asked for unverified specs, commercial terms, or out-of-catalogue items.
          </p>
          <div className="mt-3 space-y-2">
            {(analytics?.knowledge_gap_report || []).length === 0 ? (
              <p className="text-xs text-slate-500">No knowledge gaps logged yet.</p>
            ) : (
              analytics.knowledge_gap_report.map((g: any) => (
                <div key={g.id} className="rounded-lg border border-amber-200 bg-amber-50/50 p-2.5 text-xs">
                  <div className="flex items-center justify-between font-semibold text-slate-900">
                    <span className="truncate pr-2">&quot;{g.query_text}&quot;</span>
                    <span className="shrink-0 rounded bg-amber-200 px-1.5 py-0.5 text-[10px]">
                      {g.occurrence_count}×
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-amber-900">{g.gap_reason}</div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Upload PDF / Technical Doc / Catalogue JSON */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Upload PDF / Technical Document / Product Catalogue
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Ingests PDF/TXT/MD into the RAG index, or stages JSON product catalogues for admin validation.
          </p>

          <form onSubmit={handleUpload} className="mt-3 space-y-3">
            <input
              type="file"
              accept=".pdf,.txt,.md,.json"
              onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-800 hover:file:bg-slate-200"
            />
            <input
              value={uploadCat}
              onChange={(e) => setUploadCat(e.target.value)}
              placeholder="Category tag (e.g., Photomask Inspection, Technical Datasheet)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={!uploadFile || busy}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
            >
              Upload & Ingest
            </button>
          </form>

          {/* Feedback Summary */}
          <div className="mt-5 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              AI Recommendation Feedback
            </h3>
            <div className="mt-2 flex gap-4 text-xs">
              <span className="font-semibold text-emerald-700">
                👍 Helpful: {analytics?.feedback_summary?.helpful_yes ?? 0}
              </span>
              <span className="font-semibold text-red-700">
                👎 Needs Improvement: {analytics?.feedback_summary?.helpful_no ?? 0}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Review Extracted Data (Staging Queue) */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">
          Review Extracted Data ({staged.filter((s) => s.status === "pending_review").length} pending)
        </h2>
        <p className="text-xs text-slate-500">
          Extracted pages from Sync HTL Website or JSON uploads wait here so trusted structured records are never overwritten automatically.
        </p>

        <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
          {staged.length === 0 ? (
            <p className="text-xs text-slate-500">No staged items yet. Click &quot;Sync HTL Website&quot; to crawl htlco.co.in.</p>
          ) : (
            staged.slice(0, 20).map((item) => (
              <div key={item.id} className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200 p-3 text-xs sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-slate-900">{item.title}</div>
                  <div className="truncate text-[11px] text-slate-500">{item.source_url} • {item.suggested_category}</div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-slate-600">{item.preview}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium uppercase">
                    {item.status}
                  </span>
                  {item.status === "pending_review" && (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminApproveStaged(token, item.id);
                          await loadAdminData(token);
                        }}
                        className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white"
                      >
                        <Check className="h-3 w-3" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminRejectStaged(token, item.id);
                          await loadAdminData(token);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-[11px] text-slate-700"
                      >
                        <X className="h-3 w-3" /> Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Product Management */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-slate-700" />
          <h2 className="text-sm font-semibold text-slate-900">Product Catalogue Management</h2>
        </div>
        <div className="mt-3 max-h-80 overflow-y-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-100 text-slate-700">
              <tr>
                <th className="px-3 py-2">Product</th>
                <th className="px-3 py-2">Category</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {products.map((p) => (
                <tr key={p.id}>
                  <td className="px-3 py-2 font-medium text-slate-900">{p.product_name}</td>
                  <td className="px-3 py-2 text-slate-600">{p.category}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        p.status === "active" ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProd(p);
                        setEditDesc(p.description);
                      }}
                      className="text-blue-600 hover:underline"
                    >
                      Update
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminToggleProduct(token, p.id);
                        await loadAdminData(token);
                      }}
                      className="text-amber-700 hover:underline"
                    >
                      {p.status === "active" ? "Deactivate" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Leads & Calls */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Recent AI-Qualified Leads</h2>
          <div className="mt-3 space-y-2 text-xs">
            {(analytics?.recent_leads || []).length === 0 ? (
              <p className="text-slate-500">No leads submitted yet.</p>
            ) : (
              analytics.recent_leads.map((l: any) => (
                <div key={l.id} className="rounded-lg border border-slate-200 p-2.5">
                  <div className="font-semibold text-slate-900">
                    {l.name || "Anonymous"} — {l.company || "Unspecified Company"}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {l.requirement_type} • Routed to: {l.routed_team}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Recent Call Requests</h2>
          <div className="mt-3 space-y-2 text-xs">
            {(analytics?.recent_call_requests || []).length === 0 ? (
              <p className="text-slate-500">No call requests submitted yet.</p>
            ) : (
              analytics.recent_call_requests.map((c: any) => (
                <div key={c.id} className="rounded-lg border border-slate-200 p-2.5">
                  <div className="font-semibold text-slate-900">
                    {c.name} ({c.phone}) — {c.company || "Company N/A"}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Preferred: {c.preferred_time} • Routed to: {c.routed_team}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {editingProd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">Update {editingProd.product_name}</h3>
            <textarea
              rows={5}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="mt-3 w-full rounded-lg border border-slate-300 p-2.5 text-xs"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingProd(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveProductEdit}
                className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white"
              >
                Save & Re-index
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
