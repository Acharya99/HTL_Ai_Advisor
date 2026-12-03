from __future__ import annotations

import re
from typing import Any

from ..config import get_settings
from ..models import (
    CombinedSolution,
    CombinedSolutionComponent,
    LimitationBreakdown,
    ProductRecommendation,
    ProductRecord,
    StructuredRequirement,
)
from ..rag.indexer import load_all_products, retrieve_chunks


OUT_OF_SCOPE_PATTERNS = [
    "euv scanner",
    "euv lithography machine",
    "asml",
    "ion implanter",
    "ion implantation",
    "cmp polisher",
    "chemical mechanical planarization",
    "wire bonder",
    "die bonder",
    "ic packaging tester",
    "ate tester",
    "plastic fdm 3d printer",
    "pcb pick and place",
    "smt pick and place",
    "ecommerce website",
    "mobile game",
]


def is_out_of_portfolio_query(text: str) -> bool:
    t = text.lower()
    return any(pat in t for pat in OUT_OF_SCOPE_PATTERNS)


def _score_product(product: ProductRecord, req: StructuredRequirement, query_text: str, rag_score: float) -> tuple[float, list[str], LimitationBreakdown, bool]:
    settings = get_settings()
    weights = settings.match_weights
    q_only = query_text.lower().strip()
    t = f"{query_text} {req.problem_statement} {req.application} {req.inspection_type} {req.process} {req.substrate} {req.material} {req.mask_size} {req.wafer_size}".lower()

    p_apps = " ".join(product.application).lower()
    p_tech = " ".join(product.technology).lower()
    p_desc = product.description.lower()
    p_cat = f"{product.category} {product.subcategory}".lower()
    p_mats = " ".join(product.supported_materials).lower()
    p_sizes = " ".join(product.supported_sizes).lower()
    p_int = " ".join(product.integration_requirements).lower()
    p_auto = " ".join(product.automation_capabilities).lower()
    p_specs = " ".join(f"{k} {v}" for k, v in product.technical_specifications.items()).lower()
    p_all = f"{product.product_name} {product.manufacturer} {p_cat} {p_desc} {p_apps} {p_tech} {p_mats} {p_sizes} {p_specs}".lower()

    reasons: list[str] = []
    verified_caps: list[str] = list(product.key_capabilities[:3])
    inferred: list[str] = []
    unknowns: list[str] = []

    # 0. Direct product name / model / OEM match check
    exact_product_match = False
    pname_clean = re.sub(r"[()/,+]", " ", product.product_name.lower())
    pname_tokens = [w for w in pname_clean.split() if len(w) > 2]
    query_tokens = [w for w in re.sub(r"[()/,+]", " ", q_only).split() if len(w) > 1]
    generic_num_tokens = {"2d", "3d", "4inch", "6inch", "8inch", "12inch"}
    model_code_hits = [
        qt for qt in query_tokens
        if len(qt) >= 4
        and qt not in generic_num_tokens
        and any(ch.isdigit() for ch in qt)
        and (qt in pname_clean or qt in p_specs)
    ]
    model_hits = [qt for qt in query_tokens if qt in pname_clean or qt in p_specs]
    if pname_clean.strip() in q_only or model_code_hits:
        exact_product_match = True
    elif len(pname_tokens) >= 2 and sum(1 for pt in pname_tokens if pt in q_only) >= 2:
        exact_product_match = True
    elif len(model_hits) >= 2 and product.manufacturer.lower() in q_only:
        exact_product_match = True

    # 1. Application match (30%)
    app_score = 0.0
    app_tokens = [w for w in re.findall(r"[a-z0-9]+", f"{req.application} {req.inspection_type} {req.process}".lower()) if len(w) > 2]
    if app_tokens:
        hits = sum(1 for w in set(app_tokens) if w in p_apps or w in p_desc or w in p_cat)
        app_score = min(1.0, hits / max(2, len(set(app_tokens)) * 0.5))
    app_score = max(app_score, rag_score * 0.9)

    # Strong domain precision rules (prevent generic category bleed!)
    if req.substrate == "Photomask" and "photomask" in p_all:
        app_score = min(1.0, app_score + 0.25)
        reasons.append(f"Designed specifically for photomask workflows ({product.category})")
    elif req.substrate == "Photomask" and "photomask" not in p_all and "mask" not in p_all:
        app_score *= 0.25

    if req.substrate == "Wafer" and ("wafer" in p_all or "substrate" in p_all):
        app_score = min(1.0, app_score + 0.20)
        reasons.append("Supports semiconductor wafer processing/inspection")
    elif req.substrate == "Wafer" and "fpd" in p_cat and "wafer" not in p_all:
        app_score *= 0.2

    if req.inspection_type:
        it = req.inspection_type.lower()
        if "defect" in it and ("aoi" in p_all or "defect inspection" in p_all):
            app_score = min(1.0, app_score + 0.30)
            reasons.append("Matches Automated Optical Inspection (AOI) defect detection requirement")
        elif "critical dimension" in it and ("critical dimension" in p_all or "cd" in p_all):
            app_score = min(1.0, app_score + 0.35)
            reasons.append("Purpose-built for Critical Dimension (CD) measurement")
        elif "registration" in it and ("registration" in p_all or "coordinate" in p_all):
            app_score = min(1.0, app_score + 0.35)
            reasons.append("Engineered for pattern registration and coordinate metrology")
        elif "thin-film" in it and "film characterization" in p_all:
            app_score = min(1.0, app_score + 0.40)
            reasons.append("Non-contact thin-film thickness and wafer mapping platform")
        elif "defect" in it and ("repair" in p_cat):
            app_score *= 0.30  # Don't rank repair above inspection unless repair asked

        if "inspection" not in p_cat and "metrology" not in p_cat:
            app_score *= 0.35

    if req.application == "Photomask Defect Repair" and "repair" not in p_cat:
        app_score *= 0.30
    elif req.application == "Lithography & Patterning" and "lithography" not in p_cat and "alignment" not in p_cat:
        app_score *= 0.35
    elif req.application == "Metal Additive Manufacturing / 3D Printing" and "3d" not in p_cat:
        app_score *= 0.25
    elif req.application == "Thin-Film Deposition (ALD / MLD)" and "deposition" not in p_cat and "film characterization" not in p_all:
        app_score *= 0.35

    # 2. Technical match (25%)
    tech_score = rag_score
    q_words = [w for w in re.findall(r"[a-z0-9µ]+", t) if len(w) > 2]
    tech_hits = [w for w in set(q_words) if w in p_tech or w in str(product.technical_specifications).lower()]
    if tech_hits:
        tech_score = min(1.0, 0.35 + 0.18 * len(tech_hits))
        reasons.append(f"Technical capability alignment on {', '.join(tech_hits[:4])}")

    exact_phrases = [
        "electron beam", "neubeam", "tungsten", "lpbf", "powder-bed", "directed energy deposition", "ded",
        "micro laser sintering", "20–30 µm", "laser cvd", "focused ion beam", "fib", "ald", "peald", "mld",
        "nanoimprint", "dmd", "direct laser writing", "mask aligner", "die-to-database", "contact hole",
        "ultrasonic spray", "spin coat", "wafer scriber", "e-reticle", "e-wafer", "e-panel",
    ]
    phrase_hits = [ph for ph in exact_phrases if ph in t and ph in p_all]
    if phrase_hits:
        tech_score = min(1.0, tech_score + 0.25 * len(phrase_hits))
        app_score = min(1.0, app_score + 0.20 * len(phrase_hits))
        reasons.append(f"Exact technology/material match: {', '.join(phrase_hits[:3])}")
    if any(ph in t for ph in ["electron beam", "neubeam"]) and "electron beam" not in p_all:
        app_score *= 0.45
        tech_score *= 0.45
    if any(ph in t for ph in ["fib", "focused ion beam"]) and "focused ion beam" not in p_all:
        app_score *= 0.45
        tech_score *= 0.45

    # 3. Process match (15%)
    proc_score = 0.35
    if req.process and any(tok in p_all for tok in req.process.lower().split() if len(tok) > 3):
        proc_score = 0.85

    # 4. Material & size match (10%)
    mat_size_score = 0.4
    if req.material and any(m.strip().lower() in p_mats or m.strip().lower() in p_all for m in req.material.split(",")):
        mat_size_score = 0.9
        reasons.append(f"Compatible with stated material ({req.material})")
    if req.mask_size or req.wafer_size:
        req_sz = (req.mask_size or req.wafer_size).lower()
        if any(s in p_sizes for s in ["g10", "300", "200", "150", "5 inch", "9 inch", "4\"", "6\"", "8\"", "12\""]):
            if ("g10" in req_sz and "g10" in p_sizes) or ("300" in req_sz and ("300" in p_sizes or "12\"" in p_sizes)) or ("200" in req_sz and ("200" in p_sizes or "8\"" in p_sizes)) or ("6" in req_sz and ("5 inch" in p_sizes or "6\"" in p_sizes)):
                mat_size_score = 1.0
                reasons.append(f"Substrate/mask size matches verified range ({', '.join(product.supported_sizes)})")
            elif "g10" in p_sizes and ("5" in req_sz or "6" in req_sz or "9" in req_sz):
                mat_size_score = 0.25
                unknowns.append("Listed for FPD masks up to G10; verify 5\"–9\" semiconductor reticle chuck compatibility with HTL")
            else:
                unknowns.append(f"Requested size ({req.mask_size or req.wafer_size}) needs holder/chuck verification against verified range: {', '.join(product.supported_sizes)}")
    else:
        unknowns.append("Exact substrate/mask size has not been specified yet")

    # 5. Integration match (10%)
    int_score = 0.5
    if req.integration_requirement:
        if p_int or "smif" in p_all or "foup" in p_all or "gds" in p_all:
            int_score = 0.9
            reasons.append("Includes documented cleanroom/data integration interfaces")
        else:
            int_score = 0.4
            unknowns.append("Integration protocol compatibility with your existing fab/MES tools requires verification")

    # 6. Automation match (5%)
    auto_score = 0.5
    if req.automation_requirement:
        auto_score = 0.9 if p_auto else 0.4

    # 7. Constraints (5%)
    const_score = 0.5
    if req.customer_type and any(tok in p_all for tok in req.customer_type.lower().split("/") if len(tok) > 2):
        const_score = 0.85

    total = (
        weights["application"] * app_score
        + weights["technical"] * tech_score
        + weights["process"] * proc_score
        + weights["material_size"] * mat_size_score
        + weights["integration"] * int_score
        + weights["automation"] * auto_score
        + weights["constraints"] * const_score
    )

    if not reasons:
        reasons.append(f"Relevant {product.category} capability in HTL's verified catalogue")

    inferred.append(
        f"Inferred suitability: {product.product_name} addresses {req.application or 'your described workflow'} based on its documented {product.subcategory.lower()} capabilities."
    )
    if not req.throughput and not req.production_volume:
        unknowns.append("Required throughput / volume (R&D vs pilot vs high-volume) has not been specified")
    if not req.resolution and not req.accuracy:
        unknowns.append("Exact defect sensitivity, CD tolerance, or feature resolution requirement needs verification")
    unknowns.extend(product.limitations)
    unknowns.append("Final compatibility, availability, lead time, and pricing must be confirmed with HTL Co. India")

    # Deduplicate while preserving order
    unknowns = list(dict.fromkeys(unknowns))

    if exact_product_match:
        total = max(total, 0.96)
        reasons.insert(0, f"Direct match for requested HTL machine/model ({product.product_name})")

    return round(min(0.99, total), 3), list(dict.fromkeys(reasons)), LimitationBreakdown(
        verified_capabilities=verified_caps,
        inferred_suitability=inferred,
        unknown_parameters=unknowns,
    ), exact_product_match


def recommend_products(req: StructuredRequirement, query_text: str, max_results: int = 3) -> list[ProductRecommendation]:
    if is_out_of_portfolio_query(f"{query_text} {req.problem_statement}"):
        return []

    combined_query = f"{query_text} {req.application} {req.inspection_type} {req.process} {req.substrate} {req.material} {req.mask_size} {req.wafer_size}".strip()
    rag_hits = retrieve_chunks(combined_query, top_k=14, pathway_filter="hardware")
    rag_by_pid: dict[str, float] = {}
    for h in rag_hits:
        pid = h.get("product_id", "")
        if pid:
            rag_by_pid[pid] = max(rag_by_pid.get(pid, 0.0), float(h["score"]))

    products = load_all_products(include_inactive=False)
    scored_list: list[tuple[float, ProductRecord, list[str], LimitationBreakdown, bool]] = []

    for prod in products:
        rag_score = rag_by_pid.get(prod.id, 0.0)
        prod_blob = f"{prod.product_name} {prod.manufacturer} {prod.category} {prod.subcategory} {' '.join(prod.application)} {' '.join(prod.technology)} {' '.join(f'{k} {v}' for k, v in prod.technical_specifications.items())}".lower()
        q_toks = [w for w in re.findall(r"[a-z0-9]+", combined_query.lower()) if len(w) > 2]
        name_hit = 0.30 if any(qt in prod.product_name.lower() or qt in prod_blob for qt in q_toks if len(qt) > 3 or any(c.isdigit() for c in qt)) else 0.0
        if rag_score == 0.0 and name_hit == 0.0:
            continue
        score, reasons, lims, is_exact = _score_product(prod, req, query_text, max(rag_score, name_hit))
        if score >= 0.30 or is_exact:
            scored_list.append((score, prod, reasons, lims, is_exact))

    scored_list.sort(key=lambda x: (1 if x[4] else 0, x[0]), reverse=True)

    recommendations: list[ProductRecommendation] = []
    for idx, (score, prod, reasons, lims, _) in enumerate(scored_list[:max_results]):
        rank_label = "Best Match" if idx == 0 else "Alternative"
        recommendations.append(
            ProductRecommendation(
                rank_label=rank_label,
                ai_relevance_estimate=round(score * 100, 1),
                product=prod,
                best_suited_for=prod.application[:3],
                why_it_matches=reasons[:4],
                limitations=lims,
                source_citation=f"HTL Co. India — {prod.category} ({prod.source_title or prod.product_name})",
            )
        )
    return recommendations


def build_combined_solution(req: StructuredRequirement, recs: list[ProductRecommendation]) -> CombinedSolution | None:
    needs_combo = bool(
        (recs and (req.software_requirement or req.ai_requirement or req.integration_requirement))
        or (req.software_requirement and req.integration_requirement)
    )
    if not needs_combo:
        return None

    components: list[CombinedSolutionComponent] = []
    if recs:
        top = recs[0].product
        components.append(
            CombinedSolutionComponent(
                layer="Equipment / Hardware Layer",
                htl_offering=top.product_name,
                role_in_solution=f"Core {top.category.lower()} platform for {req.substrate or 'target substrate'}",
                source_url=top.source_url,
            )
        )
    if "image" in req.software_requirement.lower() or "inspection" in (req.application or "").lower():
        components.append(
            CombinedSolutionComponent(
                layer="Image Processing & Vision",
                htl_offering="HTL Image Processing & Machine Vision",
                role_in_solution="High-speed optical acquisition, die-to-die/database comparison, and micron-level metrology",
                source_url="https://htlco.co.in/image-processing-2/",
            )
        )
    if req.ai_requirement or "ai" in req.software_requirement.lower():
        components.append(
            CombinedSolutionComponent(
                layer="AI Classification / Predictive Analytics",
                htl_offering="HTL AI Solutions (EOI-AI & HTL-MaintTool)",
                role_in_solution="Automated defect classification / false-defect filtering and predictive parts maintenance",
                source_url="https://htlco.co.in/ai-solutions/",
            )
        )
    if req.integration_requirement or "hmi" in req.software_requirement.lower() or "scada" in req.software_requirement.lower():
        components.append(
            CombinedSolutionComponent(
                layer="Supervisory, HMI & Fab Integration",
                htl_offering="HTL Supervisory Systems & SECS/GEM Integration",
                role_in_solution="Equipment-to-MES (SECS/GEM), OPC UA/PLC orchestration, and centralized operator dashboards",
                source_url="https://htlco.co.in/supervisory-systems/",
            )
        )
    components.append(
        CombinedSolutionComponent(
            layer="Lifecycle Support",
            htl_offering="HTL AMC & Preventive/Corrective Maintenance",
            role_in_solution="Ongoing cleanroom maintenance, spare parts coordination, and engineering support",
            source_url="https://htlco.co.in/services/",
        )
    )

    return CombinedSolution(
        title="Preliminary Combined HTL Hardware + Software + Integration Architecture",
        summary="HTL combines semiconductor/industrial equipment with custom software, AI, SECS/GEM integration, and AMC services.",
        components=components,
    )


def compare_products(product_ids: list[str]) -> dict[str, Any]:
    all_prods = {p.id: p for p in load_all_products(include_inactive=True)}
    selected = [all_prods[pid] for pid in product_ids if pid in all_prods]
    if len(selected) < 2:
        # Also match by product name substring
        for pid in product_ids:
            for p in all_prods.values():
                if pid.lower() in p.product_name.lower() and p not in selected:
                    selected.append(p)
    if len(selected) < 2:
        return {"error": "At least two valid HTL products are required for comparison.", "rows": []}

    na = "Not specified in available HTL documentation"

    def _val(items: list[str] | dict[str, Any]) -> str:
        if not items:
            return na
        if isinstance(items, dict):
            return "; ".join(f"{k}: {v}" for k, v in list(items.items())[:4]) or na
        return "; ".join(items[:3])

    rows = [
        {"parameter": "Category", "values": [p.category for p in selected]},
        {"parameter": "Manufacturer", "values": [p.manufacturer or na for p in selected]},
        {"parameter": "Application", "values": [_val(p.application) for p in selected]},
        {"parameter": "Technology", "values": [_val(p.technology) for p in selected]},
        {"parameter": "Key Capability", "values": [_val(p.key_capabilities) for p in selected]},
        {"parameter": "Supported Sizes / Range", "values": [_val(p.supported_sizes) for p in selected]},
        {"parameter": "Specifications (Verified)", "values": [_val(p.technical_specifications) for p in selected]},
        {"parameter": "Integration", "values": [_val(p.integration_requirements) for p in selected]},
        {"parameter": "Limitations / Gaps", "values": [_val(p.limitations) for p in selected]},
        {"parameter": "Source URL", "values": [p.source_url or na for p in selected]},
    ]
    return {
        "products": [{"id": p.id, "product_name": p.product_name, "source_url": p.source_url} for p in selected],
        "rows": rows,
        "disclaimer": "Comparison uses only verified fields from HTL Co. India documentation; unspecified parameters are marked accordingly.",
    }
