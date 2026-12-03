from __future__ import annotations

import json
import smtplib
import uuid
from datetime import datetime, timezone
from email.message import EmailMessage
from typing import Any

import httpx

from ..config import get_settings
from ..database import get_connection, json_loads_safe
from ..models import CallRequestCreate, LeadCreate, ProductRecommendation, StructuredRequirement


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def route_sales_team(pathway: str, requirement: StructuredRequirement, recommendations: list[ProductRecommendation]) -> tuple[str, str]:
    """Routes lead to the appropriate HTL team using configured env variables (never invented emails)."""
    settings = get_settings()
    text = f"{pathway} {requirement.application} {requirement.substrate} {requirement.software_requirement} {requirement.ai_requirement}".lower()
    cat_blob = " ".join(r.product.category.lower() for r in recommendations)

    if "photomask" in text or "photomask" in cat_blob or "reticle" in text:
        return "Photomask Specialist", settings.photomask_email or settings.general_sales_email
    if "lithography" in text or "lithography" in cat_blob or "mask aligner" in text:
        return "Lithography Specialist", settings.lithography_email or settings.general_sales_email
    if "3d" in text or "additive" in text or "metal 3d" in cat_blob:
        return "Additive Manufacturing Team", settings.additive_email or settings.general_sales_email
    if "ai" in text or requirement.ai_requirement:
        return "AI/Software Team", settings.ai_email or settings.software_email or settings.general_sales_email
    if pathway in {"software", "integration"} or requirement.software_requirement:
        return "Software Team", settings.software_email or settings.general_sales_email
    if pathway == "consulting":
        return "Business/Technical Team", settings.consulting_email or settings.technical_email or settings.general_sales_email
    if pathway == "training":
        return "Training & Education Team", settings.training_email or settings.general_sales_email
    if pathway in {"hardware", "semiconductor"} or recommendations:
        return "Equipment/Sales Team", settings.hardware_email or settings.general_sales_email
    return "General HTL Sales/Technical Team", settings.general_sales_email


def _dispatch_email_if_configured(to_email: str, subject: str, body: str) -> bool:
    settings = get_settings()
    if settings.resend_api_key and to_email:
        try:
            resp = httpx.post(
                "https://api.resend.com/emails",
                headers={"Authorization": f"Bearer {settings.resend_api_key}", "Content-Type": "application/json"},
                json={
                    "from": settings.smtp_from or "HTL AI Advisor <onboarding@resend.dev>",
                    "to": [to_email],
                    "subject": subject,
                    "text": body,
                },
                timeout=10.0,
            )
            return resp.status_code in {200, 201}
        except Exception:
            return False

    if settings.smtp_host and settings.smtp_user and settings.smtp_password and to_email:
        try:
            msg = EmailMessage()
            msg["Subject"] = subject
            msg["From"] = settings.smtp_from or settings.smtp_user
            msg["To"] = to_email
            msg.set_content(body)
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as server:
                server.starttls()
                server.login(settings.smtp_user, settings.smtp_password)
                server.send_message(msg)
            return True
        except Exception:
            return False
    return False


def _post_crm_webhook_if_configured(payload: dict[str, Any]) -> bool:
    settings = get_settings()
    if not settings.crm_webhook_url:
        return False
    try:
        resp = httpx.post(settings.crm_webhook_url, json=payload, timeout=8.0)
        return 200 <= resp.status_code < 300
    except Exception:
        return False


def create_sales_lead(lead_req: LeadCreate) -> dict[str, Any]:
    now = _now_iso()
    lead_id = f"lead-{uuid.uuid4().hex[:10]}"

    pathway = "general"
    requirement = StructuredRequirement()
    recommendations: list[ProductRecommendation] = []
    transcript: list[dict[str, Any]] = []

    if lead_req.session_id:
        with get_connection() as conn:
            conv = conn.execute("SELECT * FROM conversations WHERE session_id = ?", (lead_req.session_id,)).fetchone()
        if conv:
            pathway = conv["pathway"]
            requirement = StructuredRequirement(**json_loads_safe(conv["requirement_json"], {}))
            recommendations = [ProductRecommendation(**r) for r in json_loads_safe(conv["recommendations_json"], [])]
            transcript = json_loads_safe(conv["messages_json"], [])

    req_type = lead_req.requirement_type or requirement.application or pathway.title()
    routed_team, routed_email = route_sales_team(pathway, requirement, recommendations)

    tech_lines = []
    for k, v in requirement.model_dump().items():
        if v and k not in {"problem_statement", "application"}:
            tech_lines.append(f"- {k.replace('_', ' ').title()}: {v}")
    if lead_req.budget_range:
        tech_lines.append(f"- Budget Range (voluntarily provided): {lead_req.budget_range}")
    if lead_req.timeline:
        tech_lines.append(f"- Timeline: {lead_req.timeline}")

    sol_names = [f"{r.rank_label}: {r.product.product_name} ({r.product.category})" for r in recommendations]
    limitations = []
    for r in recommendations[:2]:
        limitations.extend(r.limitations.unknown_parameters[:3])
    limitations = list(dict.fromkeys(limitations)) or ["Final compatibility, specifications, availability, and pricing require validation by HTL Co. India."]

    company_display = lead_req.company or "Prospective Customer"
    subject = f"New AI-Qualified Requirement — {company_display} — {req_type}"

    body_lines = [
        "Customer Details",
        "----------------",
        f"Name: {lead_req.name or 'Not provided'}",
        f"Company: {lead_req.company or 'Not provided'}",
        f"Designation: {lead_req.job_title or 'Not provided'}",
        f"Email: {lead_req.email or 'Not provided'}",
        f"Phone: {lead_req.phone or 'Not provided'}",
        f"Location: {', '.join(x for x in [lead_req.city, lead_req.country] if x) or requirement.location or 'Not provided'}",
        f"Preferred Contact Method: {lead_req.preferred_contact_method}",
        "",
        "Requirement",
        "-----------",
        f"Requirement Type: {req_type}",
        f"Application: {requirement.application or req_type}",
        f"Problem Statement: {requirement.problem_statement or 'See conversation summary'}",
        "",
        "Technical Requirements",
        "----------------------",
        *(tech_lines or ["- Technical parameters to be scoped during HTL consultation."]),
        "",
        "AI Preliminary Recommendation",
        "------------------------------",
        *(sol_names or ["No single hardware match finalized; see consulting/software/custom brief."]),
        "",
        "Important Limitations / Validation Required",
        "--------------------------------------------",
        *[f"- {lim}" for lim in limitations],
        "",
        "Customer Questions",
        "-------------------",
        *([f"- {q}" for q in lead_req.customer_questions] or ["- None specified"]),
        "",
        "Recommended Next Action",
        "------------------------",
        f"Routed Team: {routed_team} ({routed_email})",
        "Please contact the customer for detailed technical validation and solution discussion.",
        "",
        "AI Disclaimer",
        "-------------",
        "This requirement summary and preliminary recommendation were generated by the HTL AI Solution Advisor and require validation by the HTL Co. India sales/technical team.",
    ]
    email_body = "\n".join(body_lines)

    crm_payload = {
        "lead_id": lead_id,
        "created_at": now,
        "routed_team": routed_team,
        "routed_email": routed_email,
        "contact": {
            "name": lead_req.name,
            "company": lead_req.company,
            "job_title": lead_req.job_title,
            "email": lead_req.email,
            "phone": lead_req.phone,
            "city": lead_req.city,
            "country": lead_req.country,
            "preferred_contact_method": lead_req.preferred_contact_method,
        },
        "requirement": requirement.model_dump(),
        "recommended_solutions": sol_names,
        "limitations": limitations,
        "transcript_message_count": len(transcript),
        "ai_disclaimer": "AI-generated preliminary recommendation requiring validation by HTL Co. India Pvt. Ltd.",
    }

    email_dispatched = _dispatch_email_if_configured(routed_email, subject, email_body) if lead_req.send_email else False
    _post_crm_webhook_if_configured(crm_payload)

    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO leads (
                id, session_id, name, company, job_title, email, phone, country, city,
                preferred_contact_method, requirement_type, routed_team, routed_email,
                requirement_summary, recommended_solutions_json, limitations_json,
                email_subject, email_body, crm_payload_json, email_dispatched, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                lead_id,
                lead_req.session_id or "",
                lead_req.name,
                lead_req.company,
                lead_req.job_title,
                lead_req.email,
                lead_req.phone,
                lead_req.country,
                lead_req.city,
                lead_req.preferred_contact_method,
                req_type,
                routed_team,
                routed_email,
                requirement.problem_statement,
                json.dumps(sol_names),
                json.dumps(limitations),
                subject,
                email_body,
                json.dumps(crm_payload),
                1 if email_dispatched else 0,
                now,
            ),
        )
        if lead_req.session_id:
            conn.execute("UPDATE conversations SET handoff_completed = 1 WHERE session_id = ?", (lead_req.session_id,))

    return {
        "lead_id": lead_id,
        "routed_team": routed_team,
        "routed_email": routed_email,
        "email_subject": subject,
        "email_body": email_body,
        "crm_json": crm_payload,
        "email_dispatched": email_dispatched,
        "message": "Your requirement brief has been prepared for the HTL team.",
    }


def create_call_request(call_req: CallRequestCreate) -> dict[str, Any]:
    now = _now_iso()
    req_id = f"call-{uuid.uuid4().hex[:10]}"
    pathway = "general"
    requirement = StructuredRequirement()
    recommendations: list[ProductRecommendation] = []

    if call_req.session_id:
        with get_connection() as conn:
            conv = conn.execute("SELECT * FROM conversations WHERE session_id = ?", (call_req.session_id,)).fetchone()
        if conv:
            pathway = conv["pathway"]
            requirement = StructuredRequirement(**json_loads_safe(conv["requirement_json"], {}))
            recommendations = [ProductRecommendation(**r) for r in json_loads_safe(conv["recommendations_json"], [])]

    routed_team, routed_email = route_sales_team(pathway, requirement, recommendations)
    summary = call_req.requirement_summary or requirement.problem_statement

    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO call_requests (id, session_id, name, company, email, phone, country, preferred_time, requirement_summary, routed_team, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                req_id,
                call_req.session_id or "",
                call_req.name,
                call_req.company,
                call_req.email,
                call_req.phone,
                call_req.country,
                call_req.preferred_time,
                summary,
                routed_team,
                now,
            ),
        )
        if call_req.session_id:
            conn.execute("UPDATE conversations SET handoff_completed = 1 WHERE session_id = ?", (call_req.session_id,))

    return {
        "call_request_id": req_id,
        "routed_team": routed_team,
        "routed_email": routed_email,
        "confirmation_message": "Your request has been prepared for the HTL team. A representative will contact you after reviewing your requirement.",
    }
