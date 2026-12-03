from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from ..database import get_connection, json_loads_safe
from ..llm.provider import get_ai_provider
from ..models import (
    ChatMessage,
    ChatRequest,
    ChatResponse,
    ConsultingBrief,
    ProductRecommendation,
    SoftwareArchitectureBrief,
    StructuredRequirement,
)
from ..rag.indexer import ensure_seeded_and_indexed, retrieve_chunks
from ..seed_data import COMPANY_PROFILE, CONSULTING_CAPABILITIES, SERVICES, SOFTWARE_CAPABILITIES
from .matcher import build_combined_solution, compare_products, is_out_of_portfolio_query, recommend_products
from .requirement_engine import compute_confidence, detect_pathway, needs_vague_clarification, update_requirement


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _log_knowledge_gap(session_id: str, query_text: str, gap_reason: str, category_hint: str = "") -> None:
    now = _now_iso()
    norm = query_text.strip()[:240]
    with get_connection() as conn:
        existing = conn.execute(
            "SELECT id, occurrence_count FROM knowledge_gaps WHERE lower(query_text) = lower(?) AND gap_reason = ?",
            (norm, gap_reason),
        ).fetchone()
        if existing:
            conn.execute(
                "UPDATE knowledge_gaps SET occurrence_count = ?, last_seen_at = ? WHERE id = ?",
                (existing["occurrence_count"] + 1, now, existing["id"]),
            )
        else:
            conn.execute(
                """
                INSERT INTO knowledge_gaps (session_id, query_text, gap_reason, category_hint, occurrence_count, created_at, last_seen_at)
                VALUES (?, ?, ?, ?, 1, ?, ?)
                """,
                (session_id, norm, gap_reason, category_hint, now, now),
            )


def _is_greeting_or_thanks(text: str) -> str | None:
    t = text.lower().strip(" !.?,'\"")
    greetings = {"hi", "hello", "hey", "good morning", "good afternoon", "good evening", "hii", "helo", "namaste"}
    thanks = {"thanks", "thank you", "thank you so much", "thx", "ok thanks", "okay thanks", "great thanks"}
    about_htl = {"who are you", "what does htl do", "about htl", "tell me about htl", "about company", "where is htl located"}
    if t in greetings or any(t.startswith(g + " ") for g in ["hi ", "hello ", "hey "]):
        if len(t.split()) <= 3:
            return "greeting"
    if t in thanks:
        return "thanks"
    if any(p in t for p in about_htl):
        return "about_htl"
    return None


def _is_commercial_or_unverified_question(text: str) -> bool:
    t = text.lower()
    return any(
        k in t
        for k in [
            "price",
            "pricing",
            "cost",
            "quote",
            "quotation",
            "how much",
            "discount",
            "delivery time",
            "lead time",
            "in stock",
            "stock availability",
            "warranty",
            "customer list",
            "client names",
        ]
    )


def _build_software_architecture(req: StructuredRequirement, query_text: str) -> SoftwareArchitectureBrief:
    t = f"{query_text} {req.software_requirement} {req.integration_requirement} {req.ai_requirement}".lower()
    matched_groups: list[str] = []
    layers: list[dict[str, str]] = []
    techs: list[str] = []

    for sw in SOFTWARE_CAPABILITIES:
        domain = sw["domain"].lower()
        name = sw["name"]
        include = False
        if ("embedded" in t or "firmware" in t or "fpga" in t or "rtos" in t or "motion" in t or "vacuum" in t) and "embedded" in domain:
            include = True
        if ("image" in t or "vision" in t or "defect" in t or "camera" in t or "inspection" in t) and "image" in domain:
            include = True
        if ("ai" in t or "ml" in t or "classification" in t or "predictive" in t or "eoi" in t) and "ai/ml" in domain:
            include = True
        if ("scada" in t or "supervisory" in t or "hmi" in t or "secs" in t or "mes" in t or "plc" in t or "opc" in t) and "equipment software" in domain:
            include = True
        if ("iot" in t or "big data" in t or "telemetry" in t or "grafana" in t or "kafka" in t) and "iot" in domain:
            include = True
        if ("web" in t or "backend" in t or "api" in t or "cloud" in t or "database" in t or "enterprise" in t or "full software" in t) and "general" in domain:
            include = True
        if include:
            matched_groups.append(name)
            layers.append({"layer": sw["domain"], "htl_division": name, "scope": sw["description"]})
            techs.extend(sw["technologies"][:5])

    if not matched_groups:
        # Default broad software overview if user asked generally
        for sw in SOFTWARE_CAPABILITIES[:4]:
            matched_groups.append(sw["name"])
            layers.append({"layer": sw["domain"], "htl_division": sw["name"], "scope": sw["description"]})
            techs.extend(sw["technologies"][:3])

    pending: list[str] = []
    if not req.existing_equipment:
        pending.append("Target hardware / machine interfaces (Ethernet, RS-485, CAN, USB, cameras, PLCs)")
    if not req.environment:
        pending.append("Operating system & deployment environment (Windows, Linux, RTOS, on-premise, or cloud)")
    if not req.integration_requirement:
        pending.append("Factory/MES integration standards (e.g., SECS/GEM, OPC UA, MQTT, REST APIs)")
    pending.append("Real-time latency, security, and long-term maintenance requirements")

    return SoftwareArchitectureBrief(
        software_domain=req.software_requirement or "Custom Industrial / Enterprise Software",
        understood_scope=req.problem_statement,
        recommended_htl_groups=matched_groups,
        proposed_layers=layers,
        verified_technologies_from_htl=list(dict.fromkeys(techs)),
        pending_technical_inputs=pending,
    )


def _build_consulting_brief(req: StructuredRequirement, query_text: str) -> ConsultingBrief:
    t = f"{query_text} {req.problem_statement}".lower()
    tech_areas: list[str] = []
    if any(k in t for k in ["facility", "fab", "mini-fab", "semiconductor", "osat", "market"]):
        tech_areas.extend([
            "Photomask & Wafer Lithography (Maskless direct-write, Mask Aligners, Mask Writers)",
            "Photomask & Wafer Inspection, CD & Registration Metrology (Dione-CIS, Gemini, PMARS-CRGS, Venus, Mercury)",
            "Photomask Repair (Pictor2323, CRS400S/S+, Sculptor1820, Draco) & ESD Risk Analyzers (ESTION)",
            "Thin-Film Deposition (Arradiance ALD/MLD) & Cleanroom Support",
            "Semiconductor Workforce Training & Industry-Academia Programs (Bangalore Cleanroom Lab)",
        ])
    if any(k in t for k in ["ai", "automat", "inspect", "digital", "software", "iot", "smart"]):
        tech_areas.extend([
            "AI-Driven Defect Classification & False-Defect Filtering (EOI-AI)",
            "Image Processing & Machine Vision Pipelines",
            "SECS/GEM Equipment-to-MES Integration, SCADA & Predictive Maintenance (HTL-MaintTool)",
        ])
    if any(k in t for k in ["3d", "additive", "manufacturing"]):
        tech_areas.append("Metal Additive Manufacturing (RPMI Laser DED, Aconity3D LPBF, Wayland E-Beam, 3D Micro Print)")

    if not tech_areas:
        tech_areas = [cc["area"] for cc in CONSULTING_CAPABILITIES]

    return ConsultingBrief(
        problem_understanding=req.problem_statement or query_text,
        current_state=f"Industry/Context: {req.industry or 'To be confirmed'}; Organization stage: {req.customer_type or 'To be confirmed'}; Location: {req.location or 'Not specified'}.",
        key_challenges=[
            "Aligning equipment/software selection with target process nodes, substrates, and throughput",
            "Ensuring cleanroom readiness, utility infrastructure, and OEM/MES integration",
            "Balancing pilot/R&D capital investment against scalable production and local AMC support",
        ],
        potential_technology_areas=list(dict.fromkeys(tech_areas)),
        possible_approach=[
            "Phase 1: Requirement & Process Scoping with HTL India domain specialists",
            "Phase 2: Technology & OEM Shortlisting (or Software/AI POC feasibility)",
            "Phase 3: Integration, Cleanroom Commissioning & Workforce Training / AMC Planning",
        ],
        information_required=[
            "Target end-products, substrates, and minimum feature/tolerance specifications",
            "Expected throughput (R&D, pilot line, or high-volume manufacturing)",
            "Cleanroom class, facility utilities, and existing equipment/MES ecosystem",
            "Target timeline and project location",
        ],
    )


async def _maybe_refine_with_llm(structured_text: str, retrieved_chunks: list[dict[str, Any]], user_message: str) -> str:
    provider = get_ai_provider()
    if provider.provider_name == "deterministic":
        return structured_text
    context_snippets = "\n".join(f"- [{c['source_title']}] {c['chunk_text']}" for c in retrieved_chunks[:5])
    system_prompt = (
        "You are HTL Co. India Pvt. Ltd.'s AI Solution Advisor. "
        "Rewrite or refine the provided grounded response to be crisp, B2B engineering-focused, and concise. "
        "STRICT RULES: NEVER invent product names, models, specifications, prices, availability, delivery times, or customer names. "
        "Preserve all disclaimers, limitations, and uncertainty disclosures exactly."
    )
    user_prompt = f"Customer message: {user_message}\n\nVerified HTL context:\n{context_snippets}\n\nDraft response:\n{structured_text}"
    try:
        out = await provider.generate_text(system_prompt, user_prompt, temperature=0.1)
        return out if out else structured_text
    except Exception:
        return structured_text


async def process_chat_turn(req_body: ChatRequest) -> ChatResponse:
    ensure_seeded_and_indexed()
    session_id = req_body.session_id or f"htl-{uuid.uuid4().hex[:10]}"
    now = _now_iso()

    # Load existing conversation if present
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM conversations WHERE session_id = ?", (session_id,)).fetchone()

    if row:
        pathway = row["pathway"]
        messages = [ChatMessage(**m) for m in json_loads_safe(row["messages_json"], [])]
        requirement = StructuredRequirement(**json_loads_safe(row["requirement_json"], {}))
        prev_recs = [ProductRecommendation(**r) for r in json_loads_safe(row["recommendations_json"], [])]
        prev_consulting = ConsultingBrief(**json_loads_safe(row["consulting_brief_json"], {})) if json_loads_safe(row["consulting_brief_json"], None) else None
        prev_sw = SoftwareArchitectureBrief(**json_loads_safe(row["software_architecture_json"], {})) if json_loads_safe(row["software_architecture_json"], None) else None
    else:
        pathway = "general"
        messages = []
        requirement = StructuredRequirement()
        prev_recs = []
        prev_consulting = None
        prev_sw = None

    user_msg = ChatMessage(
        id=f"msg-{uuid.uuid4().hex[:8]}",
        role="user",
        content=req_body.message.strip(),
        timestamp=now,
    )
    messages.append(user_msg)
    turn_count = sum(1 for m in messages if m.role == "user")

    pathway = detect_pathway(req_body.message, current_pathway=pathway, quick_start=req_body.quick_start_pathway)
    requirement = update_requirement(requirement, req_body.message, pathway)

    t = req_body.message.lower().strip()
    user_unsure = any(k in t for k in ["not sure", "don't know", "show me suitable", "what options"])
    conf_score, confidence = compute_confidence(requirement, pathway, user_unsure=user_unsure)

    retrieved_chunks = retrieve_chunks(f"{req_body.message} {requirement.application} {requirement.substrate}", top_k=6)
    sources = [
        {"title": c["source_title"], "url": c["source_url"], "retrieval_date": c["retrieval_date"]}
        for c in retrieved_chunks
        if c.get("source_url")
    ]
    # Deduplicate sources by URL
    seen_urls: set[str] = set()
    unique_sources = []
    for s in sources:
        if s["url"] not in seen_urls:
            seen_urls.add(s["url"])
            unique_sources.append(s)

    recommendations: list[ProductRecommendation] = prev_recs
    combined_solution = None
    consulting_brief = prev_consulting
    software_architecture = prev_sw
    comparison_table = None
    no_match = False
    handoff_ready = False
    stage = "discovery"
    suggested_replies: list[str] = []

    structured_sections: dict[str, Any] = {}
    reply_lines: list[str] = []

    # --- 0. Natural Greeting / Thanks / About HTL ---
    social = _is_greeting_or_thanks(req_body.message)
    if social == "greeting":
        stage = "clarifying"
        reply_lines = [
            "Hi there! Great to connect with you. I'm your HTL Co. India Solution Advisor.",
            "",
            "Think of me as your first point of contact before speaking with our engineers — whether you're exploring photomask or wafer inspection, maskless lithography, ALD deposition, metal 3D printing, or custom equipment software and AI.",
            "",
            "What are you currently working on or trying to solve?",
        ]
        suggested_replies = [
            "Photomask or wafer inspection",
            "Lithography & maskless patterning",
            "Equipment software, AI or SECS/GEM",
            "Metal 3D printing",
        ]
    elif social == "about_htl":
        stage = "clarifying"
        reply_lines = [
            "I'd love to share a quick overview! HTL Co. India Pvt. Ltd. is a wholly owned subsidiary of HTL Co. Japan Ltd. (founded in 1994), operating in India since 2012.",
            "",
            "We have our head office and dedicated Class 1000–10000 cleanroom lab in Bangalore, plus a software development center in Kolkata — and we're ISO 9001:2015 certified and a proud SEMI member.",
            "",
            "On the hardware side, we supply and support lithography, photomask inspection & repair, ALD/MLD deposition, ESD monitoring, and metal 3D printing systems. On the software side, our teams build EOI-AI defect classification, machine vision, embedded firmware, SCADA/SECS-GEM integration, and custom applications.",
            "",
            "Which area can I help you explore today?",
        ]
        suggested_replies = [
            "Show me hardware & semiconductor equipment",
            "Tell me about HTL software & AI",
            "Tell me about semiconductor training",
            "Connect with HTL Sales",
        ]
    elif social == "thanks":
        handoff_ready = True
        stage = "handoff"
        reply_lines = [
            "You're very welcome — happy to help! Whenever you're ready, you'll find your structured requirement summary and direct email/call options in the Connect with HTL tab on the right.",
            "",
            "If another question pops up later, just drop it right here.",
        ]
        suggested_replies = ["Connect with HTL Sales", "Request a call", "Start new requirement"]

    # --- 1. Handle explicit pricing / availability / unverified parameter queries ---
    elif _is_commercial_or_unverified_question(req_body.message):
        _log_knowledge_gap(session_id, req_body.message, "Commercial/unverified parameter requested (pricing/lead-time/stock/warranty)", pathway)
        structured_sections = {
            "understanding": "You are asking about commercial terms, pricing, availability, delivery lead times, or unverified specifications.",
            "limitations": [
                "I don't have enough verified information to answer that accurately.",
                "HTL Co. India does not publish pricing, stock availability, or binding delivery lead times in the public knowledge base.",
            ],
            "next_step": "Please connect directly with HTL Co. India's sales/technical team for official quotations, availability, and configuration validation.",
        }
        reply_lines = [
            "That's a fair question — I want to be upfront with you: I don't have enough verified information to answer that accurately.",
            "",
            "HTL doesn't publish pricing, stock levels, delivery lead times, or contractual terms in the public catalogue, and I never want to guess or quote numbers that aren't confirmed.",
            "",
            "Our sales and technical team (sales@htlco.co.in / +91-80-41717618) can give you exact availability and an official quotation once they review your requirements. You can also use Connect with HTL Sales or Request a Call on the right.",
        ]
        handoff_ready = True
        stage = "handoff"
        suggested_replies = ["Connect with HTL Sales", "Request a call", "What information do you need?"]

    # --- 2. Handle explicit Compare action ---
    elif "compare" in t and len(prev_recs) >= 2:
        comparison_table = compare_products([r.product.id for r in prev_recs[:3]])
        names = " vs ".join(r.product.product_name for r in prev_recs[:3])
        structured_sections = {
            "understanding": f"Side-by-side verified comparison for: {names}.",
            "limitations": ["Only parameters explicitly verified in HTL documentation are shown; unspecified fields are labeled accordingly."],
            "next_step": "Review the comparison matrix in the right panel and connect with HTL Sales for application-specific validation.",
        }
        reply_lines = [
            f"Sure — I've put together a side-by-side comparison for {names} in the Recommended Solutions panel on the right.",
            "",
            "Wherever a specification isn't published in HTL's documentation, I've marked it clearly as \"Not specified in available HTL documentation\" instead of guessing.",
            "",
            "Take a look at how they stack up, and if you'd like our engineers to confirm which one fits your exact substrate and throughput, just click Connect with HTL.",
        ]
        handoff_ready = True
        stage = "comparison"
        suggested_replies = ["Talk to sales", "Request a call", "What information do you need?"]

    # --- 3. Handle "What information do you need?" ---
    elif "what information do you need" in t:
        pending = confidence.pending_parameter_names or ["Target substrate/material", "Throughput/volume", "Timeline & location"]
        structured_sections = {
            "understanding": "You want to know which engineering inputs will narrow down the recommendation.",
            "clarifying_questions": pending,
            "next_step": "Share whichever details you know — or click 'Talk to sales' if you prefer HTL's engineers to scope them directly.",
        }
        reply_lines = [
            "Good question — sharing just a few of these details will help me narrow this down further for you:",
            *[f"• {p}" for p in pending],
            "",
            "Don't worry if some of these aren't finalized yet. Even partial details help, or we can hand this over to HTL's technical team to scope with you directly.",
        ]
        suggested_replies = ["Show me suitable machines", "Talk to sales", "Request a call"]

    # --- 4. Handle explicit Sales Handoff / Request a Call ---
    elif any(k in t for k in ["talk to sales", "connect with htl", "request a call", "email htl", "sales handoff"]):
        handoff_ready = True
        stage = "handoff"
        structured_sections = {
            "understanding": "You are ready to connect with HTL Co. India's sales and technical team.",
            "next_step": "Your structured requirement brief is ready in the Sales Handoff panel on the right. Complete your contact details to generate the email or request a call.",
        }
        reply_lines = [
            "I've got everything structured for you in the Connect with HTL tab on the right.",
            "",
            "From there, you can generate a clean email draft routed to the right HTL team, request a callback at a time that works for you, or download your requirement summary as a PDF or JSON file.",
            "",
            "Quick reminder: these recommendations are AI-generated preliminary suggestions, so HTL's engineers will validate final suitability, availability, and pricing with you directly.",
        ]
        suggested_replies = ["Explain this technology", "Start new requirement"]

    # --- 5. Handle "Explain this technology" ---
    elif "explain this technology" in t and prev_recs:
        top = prev_recs[0].product
        structured_sections = {
            "understanding": f"Explaining the technology behind **{top.product_name}** ({top.category}).",
            "why_they_may_fit": top.key_capabilities,
            "limitations": top.limitations,
            "next_step": "Connect with HTL Sales for an engineering walkthrough or sample evaluation.",
        }
        reply_lines = [
            f"Sure! Here's a quick breakdown of how {top.product_name} works:",
            "",
            f"{top.description}",
            "",
            "Core technologies: " + (", ".join(top.technology) or "Verified in HTL catalogue"),
            "Where it shines:",
            *[f"• {c}" for c in top.key_capabilities[:4]],
            "",
            f"You can read more on HTL's official page ({top.source_url}), or connect with our engineers if you'd like to discuss your exact process.",
        ]
        handoff_ready = True
        suggested_replies = ["Compare these two" if len(prev_recs) >= 2 else "What information do you need?", "Talk to sales", "Request a call"]

    # --- 6. Check Out-of-Portfolio / No-Match explicitly ---
    elif is_out_of_portfolio_query(req_body.message):
        no_match = True
        recommendations = []
        handoff_ready = True
        stage = "no_match"
        _log_knowledge_gap(session_id, req_body.message, "Out-of-portfolio equipment/technology requested", pathway)
        structured_sections = {
            "understanding": f"You are asking about: {req_body.message.strip()}.",
            "limitations": ["No matching verified product was found in HTL Co. India's published catalogue."],
            "next_step": "Discuss custom engineering, software integration, or partner sourcing directly with HTL.",
        }
        reply_lines = [
            "I want to be honest — I couldn't identify a sufficiently verified HTL solution from the available information for that exact requirement.",
            "",
            "That said, HTL regularly handles custom engineering, equipment/software integration, and global partner sourcing, so it may still be worth sharing your requirement directly with our technical team.",
        ]
        suggested_replies = ["Talk to sales", "Request a call"]

    # --- 7. Vague Requirement Mode ---
    else:
        is_vague, clarifying_qs, vague_options = needs_vague_clarification(requirement, req_body.message, turn_count, pathway)
        if is_vague:
            stage = "clarifying"
            structured_sections = {
                "understanding": f"Initial requirement captured: \"{req_body.message.strip()}\".",
                "clarifying_questions": clarifying_qs,
                "next_step": "Select an option or reply with a few details so I can identify relevant HTL technologies.",
            }
            ack = (
                f"Got it — working with {requirement.substrate.lower()}s definitely helps narrow things down."
                if requirement.substrate
                else "I'd be glad to help you find the right fit — no need to know exact model names up front."
            )
            reply_lines = [
                ack,
                "",
                *clarifying_qs,
            ]
            suggested_replies = vague_options

        # --- 8. Consulting Pathway ---
        elif pathway == "consulting":
            consulting_brief = _build_consulting_brief(requirement, req_body.message)
            recommendations = recommend_products(requirement, req_body.message, max_results=2)
            stage = "consulting_brief"
            handoff_ready = True
            structured_sections = {
                "understanding": consulting_brief.problem_understanding,
                "potential_solutions": consulting_brief.potential_technology_areas[:4],
                "limitations": [
                    "Preliminary AI-generated analysis — distinct from professional consulting/engineering advice from HTL.",
                    "Final architecture, CapEx planning, and timelines require HTL expert validation.",
                ],
                "next_step": consulting_brief.recommended_next_step,
            }
            reply_lines = [
                "That sounds like a strategic initiative — I've put together a preliminary AI-generated framework in the right panel to help organize the discussion.",
                "",
                f"Here's how I'm reading your goal: {consulting_brief.problem_understanding}",
                "",
                "Relevant HTL technology areas that may come into play:",
                *[f"• {area}" for area in consulting_brief.potential_technology_areas[:4]],
                "",
                "To take this further, our specialists would typically review:",
                *[f"• {info}" for info in consulting_brief.information_required[:3]],
                "",
                "Please keep in mind this is a preliminary AI-generated analysis rather than formal consulting advice from HTL — I'd recommend connecting with our team to validate your roadmap.",
            ]
            suggested_replies = ["Connect with HTL Sales", "Request a call", "Show me suitable machines"]

        # --- 9. Software / AI / Integration Pathway ---
        elif pathway in {"software", "integration"}:
            software_architecture = _build_software_architecture(requirement, req_body.message)
            recommendations = recommend_products(requirement, req_body.message, max_results=2) if any(k in t for k in ["machine", "equipment", "inspection", "mask", "wafer", "repair", "printer"]) else []
            combined_solution = build_combined_solution(requirement, recommendations)
            stage = "recommendation"
            handoff_ready = True
            structured_sections = {
                "understanding": f"Software / integration requirement: {requirement.software_requirement or requirement.integration_requirement or req_body.message}",
                "potential_solutions": software_architecture.recommended_htl_groups,
                "why_they_may_fit": [
                    "Backed by HTL India's Bangalore & Kolkata software centers and Japan HQ domain expertise",
                    "Executed under ISO 9001:2015 software development lifecycle",
                ],
                "limitations": software_architecture.pending_technical_inputs,
                "next_step": "Connect with HTL's Software / AI / Integration engineering team to scope interfaces and POC.",
            }
            reply_lines = [
                f"Got it — you're looking at {software_architecture.software_domain}. Our software teams in Bangalore, Kolkata, and Japan build these systems regularly under our ISO 9001:2015 engineering workflow.",
                "",
                "Here are the HTL groups that line up best with your scope:",
                *[f"• {layer['htl_division']} — {layer['scope']}" for layer in software_architecture.proposed_layers],
                "",
                "To scope this accurately, our software architects would want to know:",
                *[f"• {p}" for p in software_architecture.pending_technical_inputs],
                "",
                "This is an AI-generated preliminary recommendation — connect with HTL's software/technical team on the right when you're ready to review interfaces or plan a pilot.",
            ]
            suggested_replies = ["Connect with HTL Sales", "Request a call", "What information do you need?"]

        # --- 10. Training / Services Pathway ---
        elif pathway in {"training", "services"}:
            target_cat = "Training" if pathway == "training" else "AMC"
            matched_svcs = [s for s in SERVICES if target_cat.lower() in s["category"].lower() or pathway == "services"]
            stage = "recommendation"
            handoff_ready = True
            structured_sections = {
                "understanding": f"Enquiry regarding HTL {pathway} offerings.",
                "potential_solutions": [s["name"] for s in matched_svcs],
                "limitations": ["Batch schedules, syllabus customization, or AMC SLA terms must be confirmed with HTL."],
                "next_step": f"Connect with HTL ({'training@htlco.co.in' if pathway == 'training' else 'sales@htlco.co.in'}).",
            }
            reply_lines = [
                f"Sure — here is how HTL supports {pathway}:",
                "",
                *[f"• {s['name']} — {s['description']}" for s in matched_svcs],
                "",
                "If you'd like upcoming batch dates, custom syllabus details, or an AMC service proposal, just click Connect with HTL on the right.",
            ]
            suggested_replies = ["Connect with HTL Sales", "Request a call"]

        # --- 11. Hardware / Semiconductor Product Matching ---
        else:
            recommendations = recommend_products(requirement, req_body.message, max_results=3)
            if not recommendations:
                no_match = True
                handoff_ready = True
                stage = "no_match"
                _log_knowledge_gap(session_id, req_body.message, "No confident hardware product match in verified KB", pathway)
                structured_sections = {
                    "understanding": f"Analyzed requirement: {requirement.problem_statement}",
                    "limitations": ["No verified HTL product matched with sufficient confidence."],
                    "next_step": "Discuss custom engineering, integration, or partner sourcing with HTL.",
                }
                reply_lines = [
                    "I couldn't identify a sufficiently verified HTL solution from the available information.",
                    "",
                    "Your requirement may still be addressable through a custom solution, integration, software development, or a technology partner. Please share your requirement with the HTL technical team.",
                ]
                suggested_replies = ["Talk to sales", "Request a call"]
            else:
                combined_solution = build_combined_solution(requirement, recommendations)
                stage = "recommendation"
                handoff_ready = True
                top = recommendations[0]
                top_specs_lines = [
                    f"• {sk}: {sv}"
                    for sk, sv in list((top.product.technical_specifications or {}).items())[:5]
                ]
                alt_recs = recommendations[1:]
                structured_sections = {
                    "understanding": f"Requirement profile: {requirement.application or 'Semiconductor / Industrial Equipment'} ({requirement.substrate or 'substrate to be confirmed'}).",
                    "clarifying_questions": [f"Confirm: {p}" for p in confidence.pending_parameter_names[:3]] if confidence.pending_parameter_names else [],
                    "potential_solutions": [f"{r.rank_label}: {r.product.product_name}" for r in recommendations],
                    "why_they_may_fit": top.why_it_matches,
                    "limitations": top.limitations.unknown_parameters[:4],
                    "next_step": "Connect with HTL Co. India's sales/technical team for final technical validation, availability, and pricing.",
                }
                unsure_ack = (
                    "No problem at all if the finer technical numbers aren't finalized yet — most teams start from the application first. "
                    if user_unsure
                    else ""
                )
                reply_lines = [
                    f"{unsure_ack}From what you've shared, {top.product.product_name} ({top.product.category}) looks like the strongest preliminary match.",
                    "",
                    f"Why it fits: {top.why_it_matches[0] if top.why_it_matches else top.product.description}",
                    *(["", f"Verified highlights for {top.product.product_name}:", *top_specs_lines] if top_specs_lines else []),
                    *(["", "Other HTL options worth considering:", *[f"• {r.product.product_name} — {r.why_it_matches[0] if r.why_it_matches else r.product.category}" for r in alt_recs]] if alt_recs else []),
                    "",
                    "Before making a final decision, here are the key points we should double-check with HTL's engineering team:",
                    *[f"• {u}" for u in top.limitations.unknown_parameters[:3]],
                    "",
                    "As a quick heads-up, this is an AI-generated preliminary recommendation. For final technical validation, availability, and pricing, our HTL Co. India sales/technical team would be glad to walk through your exact process with you.",
                ]
                suggested_replies = []
                if len(recommendations) >= 2:
                    suggested_replies.append("Compare these two")
                suggested_replies.extend(["Explain this technology", "What information do you need?", "Talk to sales", "Request a call"])

    raw_reply = "\n".join(reply_lines)
    polished_reply = await _maybe_refine_with_llm(raw_reply, retrieved_chunks, req_body.message)

    assistant_msg = ChatMessage(
        id=f"msg-{uuid.uuid4().hex[:8]}",
        role="assistant",
        content=polished_reply,
        structured_sections=structured_sections,
        suggested_replies=suggested_replies,
        timestamp=_now_iso(),
    )
    messages.append(assistant_msg)

    # Persist conversation
    with get_connection() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO conversations (
                session_id, pathway, stage, messages_json, requirement_json,
                confidence_score, confidence_label, recommendations_json,
                combined_solution_json, consulting_brief_json, software_architecture_json,
                no_match, handoff_completed, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE((SELECT created_at FROM conversations WHERE session_id = ?), ?), ?)
            """,
            (
                session_id,
                pathway,
                stage,
                json.dumps([m.model_dump() for m in messages]),
                json.dumps(requirement.model_dump()),
                conf_score,
                confidence.level,
                json.dumps([r.model_dump() for r in recommendations]),
                json.dumps(combined_solution.model_dump()) if combined_solution else "null",
                json.dumps(consulting_brief.model_dump()) if consulting_brief else "null",
                json.dumps(software_architecture.model_dump()) if software_architecture else "null",
                1 if no_match else 0,
                1 if handoff_ready else 0,
                session_id,
                now,
                now,
            ),
        )

    return ChatResponse(
        session_id=session_id,
        pathway=pathway,
        stage=stage,
        assistant_message=assistant_msg,
        messages=messages,
        requirement=requirement,
        confidence=confidence,
        recommendations=recommendations,
        combined_solution=combined_solution,
        consulting_brief=consulting_brief,
        software_architecture=software_architecture,
        comparison_table=comparison_table,
        retrieved_sources=unique_sources[:5],
        no_match=no_match,
        handoff_ready=handoff_ready,
    )
