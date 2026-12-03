import { ChatResponse } from "./types";

const BASE = (
  process.env.NEXT_PUBLIC_API_URL || "https://htl-ai-advisor-backend.onrender.com"
).replace(/\/$/, "");

export async function sendChat(message: string, sessionId?: string | null, quickStartPathway?: string | null): Promise<ChatResponse> {
  const res = await fetch(`${BASE}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message,
      session_id: sessionId || null,
      quick_start_pathway: quickStartPathway || null,
    }),
  });
  if (!res.ok) {
    throw new Error(await res.text());
  }
  return res.json();
}

export async function compareProductsApi(productIds: string[]) {
  const res = await fetch(`${BASE}/api/compare`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ product_ids: productIds }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function fetchCatalog(category?: string, search?: string, includeInactive = false) {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (search) params.set("search", search);
  if (includeInactive) params.set("include_inactive", "true");
  const qs = params.toString() ? `?${params.toString()}` : "";
  const res = await fetch(`${BASE}/api/catalog${qs}`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function submitLeadApi(payload: Record<string, any>) {
  const res = await fetch(`${BASE}/api/leads`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function submitCallRequestApi(payload: Record<string, any>) {
  const res = await fetch(`${BASE}/api/call-requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function submitFeedbackApi(payload: {
  session_id: string;
  message_id?: string;
  helpful: boolean;
  missing_reason?: string;
  comments?: string;
}) {
  const res = await fetch(`${BASE}/api/feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function adminLoginApi(username: string, password: string) {
  const res = await fetch(`${BASE}/api/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) throw new Error("Invalid admin credentials");
  return res.json();
}

export async function adminFetchAnalytics(token: string) {
  const res = await fetch(`${BASE}/api/admin/analytics`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Unauthorized");
  return res.json();
}

export async function adminSyncWebsite(token: string) {
  const res = await fetch(`${BASE}/api/admin/sync-website`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function adminFetchStaged(token: string) {
  const res = await fetch(`${BASE}/api/admin/staged-updates`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function adminApproveStaged(token: string, stageId: string) {
  const res = await fetch(`${BASE}/api/admin/staged-updates/${stageId}/approve`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function adminRejectStaged(token: string, stageId: string) {
  const res = await fetch(`${BASE}/api/admin/staged-updates/${stageId}/reject`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function adminReindex(token: string) {
  const res = await fetch(`${BASE}/api/admin/reindex`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function adminUploadFile(token: string, file: File, category: string) {
  const form = new FormData();
  form.append("file", file);
  form.append("category", category);
  const res = await fetch(`${BASE}/api/admin/upload`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function adminToggleProduct(token: string, productId: string) {
  const res = await fetch(`${BASE}/api/admin/products/${productId}/toggle-status`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function adminUpdateProduct(token: string, productId: string, body: Record<string, any>) {
  const res = await fetch(`${BASE}/api/admin/products/${productId}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}
