from __future__ import annotations

import hashlib
import hmac
import json
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .database import get_connection, init_db, json_loads_safe
from .engine import compare_products, process_chat_turn
from .models import (
    AdminLoginRequest,
    CallRequestCreate,
    ChatRequest,
    ChatResponse,
    CompareRequest,
    FeedbackCreate,
    LeadCreate,
    ProductUpdateRequest,
)
from .rag.crawler import approve_staged_update, ingest_uploaded_file, reindex_all_knowledge, sync_htl_website
from .rag.indexer import ensure_seeded_and_indexed, load_all_products
from .seed_data import CASE_STUDIES, CATEGORIES, COMPANY_PROFILE, CONSULTING_CAPABILITIES, SERVICES, SOFTWARE_CAPABILITIES
from .services.handoff import create_call_request, create_sales_lead


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    ensure_seeded_and_indexed()
    yield


app = FastAPI(
    title="HTL Co. India — AI Solution Advisor API",
    version="1.0.0",
    description="Intelligent AI Solution Advisor, Requirement Engineer, Product Matcher, and Sales Qualification API for HTL Co. India Pvt. Ltd.",
    lifespan=lifespan,
)

settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins + ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _sign_admin_token(username: str) -> str:
    exp = int(time.time()) + 86400
    payload = f"{username}:{exp}"
    sig = hmac.new(get_settings().admin_session_secret.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{payload}:{sig}"


def _verify_admin_token(authorization: str | None = Header(default=None)) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Admin authentication required")
    token = authorization.removeprefix("Bearer ").strip()
    parts = token.split(":")
    if len(parts) != 3:
        raise HTTPException(status_code=401, detail="Invalid admin token")
    username, exp_str, sig = parts
    expected_sig = hmac.new(
        get_settings().admin_session_secret.encode("utf-8"),
        f"{username}:{exp_str}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    if not hmac.compare_digest(sig, expected_sig):
        raise HTTPException(status_code=401, detail="Invalid admin signature")
    if int(exp_str) < int(time.time()):
        raise HTTPException(status_code=401, detail="Admin session expired")
    return username


@app.get("/")
def root_info() -> dict[str, Any]:
    return {
        "service": "HTL Co. India — AI Solution Advisor API",
        "status": "running",
        "frontend_url": "http://localhost:3000",
        "docs_url": "/docs",
        "health_url": "/api/health",
    }


@app.get("/api/health")
def health_check() -> dict[str, Any]:
    s = get_settings()
    with get_connection() as conn:
        prod_count = conn.execute("SELECT COUNT(*) FROM products WHERE status = 'active'").fetchone()[0]
        doc_count = conn.execute("SELECT COUNT(*) FROM product_documents").fetchone()[0]
    return {
        "status": "ok",
        "service": "HTL AI Solution Advisor",
        "ai_provider": s.ai_provider,
        "active_products": prod_count,
        "indexed_chunks": doc_count,
    }


@app.post("/api/chat", response_model=ChatResponse)
async def chat_endpoint(req: ChatRequest) -> ChatResponse:
    if not req.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty")
    return await process_chat_turn(req)


@app.get("/api/conversations/{session_id}")
def get_conversation(session_id: str) -> dict[str, Any]:
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM conversations WHERE session_id = ?", (session_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return {
        "session_id": row["session_id"],
        "pathway": row["pathway"],
        "stage": row["stage"],
        "messages": json_loads_safe(row["messages_json"], []),
        "requirement": json_loads_safe(row["requirement_json"], {}),
        "confidence_label": row["confidence_label"],
        "recommendations": json_loads_safe(row["recommendations_json"], []),
        "combined_solution": json_loads_safe(row["combined_solution_json"], None),
        "consulting_brief": json_loads_safe(row["consulting_brief_json"], None),
        "software_architecture": json_loads_safe(row["software_architecture_json"], None),
    }


@app.post("/api/compare")
def compare_endpoint(req: CompareRequest) -> dict[str, Any]:
    return compare_products(req.product_ids)


@app.get("/api/catalog")
def get_catalog(category: str | None = None, search: str | None = None, include_inactive: bool = False) -> dict[str, Any]:
    products = load_all_products(include_inactive=include_inactive)
    if category:
        products = [p for p in products if p.category.lower() == category.lower()]
    if search:
        q = search.lower()
        products = [
            p
            for p in products
            if q in p.product_name.lower()
            or q in p.description.lower()
            or q in p.category.lower()
            or q in p.subcategory.lower()
            or q in p.manufacturer.lower()
            or any(q in a.lower() for a in p.application)
            or any(q in t.lower() for t in p.technology)
            or any(q in f"{k} {v}".lower() for k, v in p.technical_specifications.items())
        ]
    return {
        "products": [p.model_dump() for p in products],
        "categories": CATEGORIES,
        "software_capabilities": SOFTWARE_CAPABILITIES,
        "services": SERVICES,
        "consulting_capabilities": CONSULTING_CAPABILITIES,
        "case_studies": CASE_STUDIES,
        "company_profile": COMPANY_PROFILE,
    }


@app.get("/api/catalog/products/{product_id}")
def get_product_detail(product_id: str) -> dict[str, Any]:
    for p in load_all_products(include_inactive=True):
        if p.id == product_id:
            return p.model_dump()
    raise HTTPException(status_code=404, detail="Product not found")


@app.post("/api/leads")
def create_lead_endpoint(req: LeadCreate) -> dict[str, Any]:
    return create_sales_lead(req)


@app.post("/api/call-requests")
def create_call_request_endpoint(req: CallRequestCreate) -> dict[str, Any]:
    return create_call_request(req)


@app.post("/api/feedback")
def submit_feedback(req: FeedbackCreate) -> dict[str, Any]:
    with get_connection() as conn:
        conn.execute(
            "INSERT INTO feedback (session_id, message_id, helpful, missing_reason, comments, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (req.session_id, req.message_id or "", 1 if req.helpful else 0, req.missing_reason, req.comments, _now_iso()),
        )
    return {"status": "recorded", "message": "Thank you for your feedback."}


# --- ADMIN ENDPOINTS ---


@app.post("/api/admin/login")
def admin_login(req: AdminLoginRequest) -> dict[str, Any]:
    s = get_settings()
    if req.username != s.admin_username or req.password != s.admin_password:
        raise HTTPException(status_code=401, detail="Invalid admin credentials")
    return {"token": _sign_admin_token(req.username), "username": req.username}


@app.get("/api/admin/analytics")
def admin_analytics(_: str = Depends(_verify_admin_token)) -> dict[str, Any]:
    with get_connection() as conn:
        total_conversations = conn.execute("SELECT COUNT(*) FROM conversations").fetchone()[0]
        qualified_leads = conn.execute("SELECT COUNT(*) FROM leads").fetchone()[0]
        call_requests_count = conn.execute("SELECT COUNT(*) FROM call_requests").fetchone()[0]
        sales_handoffs = conn.execute("SELECT COUNT(*) FROM conversations WHERE handoff_completed = 1").fetchone()[0]

        conv_rows = conn.execute("SELECT pathway, requirement_json, recommendations_json FROM conversations").fetchall()
        pathway_counts: dict[str, int] = {}
        category_counts: dict[str, int] = {}
        req_patterns: dict[str, int] = {}
        total_recommendations = 0

        for cr in conv_rows:
            pw = cr["pathway"] or "general"
            pathway_counts[pw] = pathway_counts.get(pw, 0) + 1
            req_obj = json_loads_safe(cr["requirement_json"], {})
            app_name = req_obj.get("application")
            if app_name:
                req_patterns[app_name] = req_patterns.get(app_name, 0) + 1
            recs = json_loads_safe(cr["recommendations_json"], [])
            total_recommendations += len(recs)
            for rec in recs:
                cat = rec.get("product", {}).get("category")
                if cat:
                    category_counts[cat] = category_counts.get(cat, 0) + 1

        gaps = [
            dict(r)
            for r in conn.execute("SELECT * FROM knowledge_gaps ORDER BY occurrence_count DESC, last_seen_at DESC LIMIT 25").fetchall()
        ]
        fb_rows = conn.execute("SELECT helpful, missing_reason, comments, created_at FROM feedback ORDER BY id DESC LIMIT 50").fetchall()
        helpful_yes = sum(1 for f in fb_rows if f["helpful"] == 1)
        helpful_no = sum(1 for f in fb_rows if f["helpful"] == 0)
        missing_reasons: dict[str, int] = {}
        for f in fb_rows:
            if f["helpful"] == 0 and f["missing_reason"]:
                missing_reasons[f["missing_reason"]] = missing_reasons.get(f["missing_reason"], 0) + 1

        recent_leads = [dict(r) for r in conn.execute("SELECT id, name, company, email, requirement_type, routed_team, created_at FROM leads ORDER BY created_at DESC LIMIT 20").fetchall()]
        recent_calls = [dict(r) for r in conn.execute("SELECT id, name, company, email, phone, preferred_time, routed_team, created_at FROM call_requests ORDER BY created_at DESC LIMIT 20").fetchall()]
        crawl_logs = [dict(r) for r in conn.execute("SELECT * FROM crawl_logs ORDER BY id DESC LIMIT 15").fetchall()]
        staged_pending = conn.execute("SELECT COUNT(*) FROM staged_kb_updates WHERE status = 'pending_review'").fetchone()[0]

    return {
        "metrics": {
            "total_conversations": total_conversations,
            "qualified_leads": qualified_leads,
            "call_requests": call_requests_count,
            "hardware_enquiries": pathway_counts.get("hardware", 0) + pathway_counts.get("semiconductor", 0),
            "software_enquiries": pathway_counts.get("software", 0),
            "ai_enquiries": sum(1 for cr in conv_rows if json_loads_safe(cr["requirement_json"], {}).get("ai_requirement")),
            "consulting_enquiries": pathway_counts.get("consulting", 0),
            "integration_enquiries": pathway_counts.get("integration", 0),
            "product_recommendations": total_recommendations,
            "sales_handoffs": sales_handoffs + qualified_leads + call_requests_count,
            "staged_updates_pending": staged_pending,
        },
        "top_product_categories": sorted(category_counts.items(), key=lambda x: x[1], reverse=True),
        "common_requirements": sorted(req_patterns.items(), key=lambda x: x[1], reverse=True),
        "knowledge_gap_report": gaps,
        "feedback_summary": {
            "helpful_yes": helpful_yes,
            "helpful_no": helpful_no,
            "missing_reasons": missing_reasons,
            "recent": [dict(f) for f in fb_rows[:10]],
        },
        "recent_leads": recent_leads,
        "recent_call_requests": recent_calls,
        "crawl_logs": crawl_logs,
    }


@app.post("/api/admin/sync-website")
async def admin_sync_website(_: str = Depends(_verify_admin_token)) -> dict[str, Any]:
    return await sync_htl_website()


@app.get("/api/admin/staged-updates")
def admin_list_staged(_: str = Depends(_verify_admin_token)) -> dict[str, Any]:
    with get_connection() as conn:
        rows = [
            dict(r)
            for r in conn.execute(
                "SELECT id, source_url, title, substr(extracted_text, 1, 500) as preview, suggested_category, status, fetched_at FROM staged_kb_updates ORDER BY fetched_at DESC"
            ).fetchall()
        ]
    return {"items": rows}


@app.post("/api/admin/staged-updates/{stage_id}/approve")
def admin_approve_staged(stage_id: str, _: str = Depends(_verify_admin_token)) -> dict[str, Any]:
    res = approve_staged_update(stage_id)
    if res.get("status") == "not_found":
        raise HTTPException(status_code=404, detail="Staged update not found")
    return res


@app.post("/api/admin/staged-updates/{stage_id}/reject")
def admin_reject_staged(stage_id: str, _: str = Depends(_verify_admin_token)) -> dict[str, Any]:
    with get_connection() as conn:
        conn.execute("UPDATE staged_kb_updates SET status = 'rejected' WHERE id = ?", (stage_id,))
    return {"status": "rejected"}


@app.post("/api/admin/reindex")
def admin_reindex(_: str = Depends(_verify_admin_token)) -> dict[str, Any]:
    count = reindex_all_knowledge()
    return {"status": "reindexed", "chunks_indexed": count}


@app.post("/api/admin/upload")
async def admin_upload_document(
    file: UploadFile = File(...),
    category: str = Form("Technical Document"),
    product_id: str = Form(""),
    _: str = Depends(_verify_admin_token),
) -> dict[str, Any]:
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    return ingest_uploaded_file(file.filename or "document.txt", raw, category=category, product_id=product_id)


@app.put("/api/admin/products/{product_id}")
def admin_update_product(product_id: str, req: ProductUpdateRequest, _: str = Depends(_verify_admin_token)) -> dict[str, Any]:
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM products WHERE id = ?", (product_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Product not found")
        updates: dict[str, Any] = {}
        if req.product_name is not None:
            updates["product_name"] = req.product_name
        if req.manufacturer is not None:
            updates["manufacturer"] = req.manufacturer
        if req.category is not None:
            updates["category"] = req.category
        if req.subcategory is not None:
            updates["subcategory"] = req.subcategory
        if req.description is not None:
            updates["description"] = req.description
        if req.application is not None:
            updates["applications_json"] = json.dumps(req.application)
        if req.key_capabilities is not None:
            updates["capabilities_json"] = json.dumps(req.key_capabilities)
        if req.limitations is not None:
            updates["limitations_json"] = json.dumps(req.limitations)
        if req.technical_specifications is not None:
            updates["specifications_json"] = json.dumps(req.technical_specifications)
        if req.status is not None:
            updates["status"] = req.status
        if updates:
            set_clause = ", ".join(f"{k} = ?" for k in updates.keys())
            conn.execute(f"UPDATE products SET {set_clause}, last_verified = ? WHERE id = ?", (*updates.values(), _now_iso(), product_id))
    reindex_all_knowledge()
    return {"status": "updated", "product_id": product_id}


@app.post("/api/admin/products/{product_id}/toggle-status")
def admin_toggle_product(product_id: str, _: str = Depends(_verify_admin_token)) -> dict[str, Any]:
    with get_connection() as conn:
        row = conn.execute("SELECT status FROM products WHERE id = ?", (product_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Product not found")
        new_status = "inactive" if row["status"] == "active" else "active"
        conn.execute("UPDATE products SET status = ? WHERE id = ?", (new_status, product_id))
    reindex_all_knowledge()
    return {"status": new_status, "product_id": product_id}
