from __future__ import annotations

import json
import math
import re
from datetime import datetime, timezone
from typing import Any

from ..database import get_connection, json_loads_safe
from ..llm.provider import local_hashed_embedding
from ..models import ProductRecord
from ..seed_data import (
    CASE_STUDIES,
    CATEGORIES,
    COMPANY_PROFILE,
    CONSULTING_CAPABILITIES,
    MANUFACTURERS,
    PRODUCTS,
    SERVICES,
    SOFTWARE_CAPABILITIES,
    VERIFIED_DATE,
)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _tokenize(text: str) -> list[str]:
    return [t for t in re.findall(r"[a-z0-9µ]+", text.lower()) if len(t) > 1]


def _cosine(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    return max(0.0, min(1.0, dot))


def chunk_text(text: str, max_chars: int = 750, overlap: int = 120) -> list[str]:
    cleaned = re.sub(r"\s+", " ", text).strip()
    if not cleaned:
        return []
    if len(cleaned) <= max_chars:
        return [cleaned]
    chunks: list[str] = []
    start = 0
    while start < len(cleaned):
        end = min(len(cleaned), start + max_chars)
        chunks.append(cleaned[start:end].strip())
        if end >= len(cleaned):
            break
        start = max(0, end - overlap)
    return chunks


def seed_knowledge_base(force_seed: bool = False) -> None:
    with get_connection() as conn:
        cur = conn.cursor()
        count = cur.execute("SELECT COUNT(*) FROM products").fetchone()[0]
        if count > 0 and not force_seed:
            return

        for cat in CATEGORIES:
            cur.execute(
                """
                INSERT OR REPLACE INTO product_categories (id, name, parent_group, description, source_url)
                VALUES (?, ?, ?, ?, ?)
                """,
                (cat["id"], cat["name"], cat["parent_group"], cat["description"], cat["source_url"]),
            )

        for mfg in MANUFACTURERS:
            cur.execute(
                """
                INSERT OR REPLACE INTO manufacturers (id, name, country, domain, notes)
                VALUES (?, ?, ?, ?, ?)
                """,
                (mfg["id"], mfg["name"], mfg.get("country", ""), mfg.get("domain", ""), mfg.get("notes", "")),
            )

        for p in PRODUCTS:
            primary_img = p["image_urls"][0] if p["image_urls"] else ""
            primary_doc = p["documentation_urls"][0] if p["documentation_urls"] else ""
            cur.execute(
                """
                INSERT OR REPLACE INTO products (
                    id, product_name, manufacturer, category, subcategory, description,
                    applications_json, technology_json, target_industry_json,
                    supported_materials_json, supported_sizes_json, specifications_json,
                    capabilities_json, limitations_json, integration_details_json,
                    software_details_json, automation_details_json, maintenance_details_json,
                    training_details_json, image_url, image_urls_json, source_url,
                    source_title, documentation_url, documentation_urls_json, last_verified, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    p["id"],
                    p["product_name"],
                    p["manufacturer"],
                    p["category"],
                    p["subcategory"],
                    p["description"],
                    json.dumps(p["application"]),
                    json.dumps(p["technology"]),
                    json.dumps(p["target_industry"]),
                    json.dumps(p["supported_materials"]),
                    json.dumps(p["supported_sizes"]),
                    json.dumps(p["technical_specifications"]),
                    json.dumps(p["key_capabilities"]),
                    json.dumps(p["limitations"]),
                    json.dumps(p["integration_requirements"]),
                    json.dumps(p["software_capabilities"]),
                    json.dumps(p["automation_capabilities"]),
                    json.dumps(p["maintenance_information"]),
                    json.dumps(p["training_information"]),
                    primary_img,
                    json.dumps(p["image_urls"]),
                    p["source_url"],
                    p["source_title"],
                    primary_doc,
                    json.dumps(p["documentation_urls"]),
                    VERIFIED_DATE,
                    "active",
                ),
            )
            cur.execute("DELETE FROM product_images WHERE product_id = ?", (p["id"],))
            for img_url in p["image_urls"]:
                cur.execute(
                    "INSERT INTO product_images (product_id, image_url, caption, source_url) VALUES (?, ?, ?, ?)",
                    (p["id"], img_url, p["product_name"], p["source_url"]),
                )

        for svc in SERVICES:
            cur.execute(
                """
                INSERT OR REPLACE INTO services (id, name, category, description, capabilities_json, benefits_json, source_url)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (svc["id"], svc["name"], svc["category"], svc["description"], json.dumps(svc["capabilities"]), json.dumps(svc["benefits"]), svc["source_url"]),
            )

        for sw in SOFTWARE_CAPABILITIES:
            cur.execute(
                """
                INSERT OR REPLACE INTO software_capabilities (
                    id, name, domain, description, capabilities_json, technologies_json, use_cases_json, image_urls_json, source_url
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    sw["id"],
                    sw["name"],
                    sw["domain"],
                    sw["description"],
                    json.dumps(sw["capabilities"]),
                    json.dumps(sw["technologies"]),
                    json.dumps(sw["use_cases"]),
                    json.dumps(sw["image_urls"]),
                    sw["source_url"],
                ),
            )

        for cc in CONSULTING_CAPABILITIES:
            cur.execute(
                """
                INSERT OR REPLACE INTO consulting_capabilities (id, area, description, htl_strengths_json, typical_deliverables_json, source_url)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (cc["id"], cc["area"], cc["description"], json.dumps(cc["htl_strengths"]), json.dumps(cc["typical_deliverables"]), cc["source_url"]),
            )


def rebuild_rag_index(include_custom_docs: bool = True) -> int:
    """Rebuilds product_documents index from structured tables + optionally keeps uploaded/approved docs."""
    now = _now_iso()
    with get_connection() as conn:
        cur = conn.cursor()
        if include_custom_docs:
            cur.execute("DELETE FROM product_documents WHERE doc_type IN ('product_profile', 'software_profile', 'service_profile', 'consulting_profile', 'case_study', 'company_profile')")
        else:
            cur.execute("DELETE FROM product_documents")

        rows_indexed = 0

        def _insert_doc(product_id: str, source_url: str, source_title: str, doc_type: str, text: str, metadata: dict[str, Any]) -> None:
            nonlocal rows_indexed
            for idx, ch in enumerate(chunk_text(text)):
                emb = local_hashed_embedding(f"{source_title} {ch}")
                cur.execute(
                    """
                    INSERT INTO product_documents (product_id, source_url, source_title, doc_type, chunk_index, chunk_text, metadata_json, embedding_json, retrieval_date)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (product_id, source_url, source_title, doc_type, idx, ch, json.dumps(metadata), json.dumps(emb), now),
                )
                rows_indexed += 1

        for row in cur.execute("SELECT * FROM products WHERE status = 'active'").fetchall():
            specs = json_loads_safe(row["specifications_json"], {})
            specs_str = "; ".join(f"{k}: {v}" for k, v in specs.items())
            apps = ", ".join(json_loads_safe(row["applications_json"], []))
            caps = "; ".join(json_loads_safe(row["capabilities_json"], []))
            tech = ", ".join(json_loads_safe(row["technology_json"], []))
            mats = ", ".join(json_loads_safe(row["supported_materials_json"], []))
            sizes = ", ".join(json_loads_safe(row["supported_sizes_json"], []))
            lims = "; ".join(json_loads_safe(row["limitations_json"], []))
            full_text = (
                f"{row['product_name']} by {row['manufacturer']}. Category: {row['category']} / {row['subcategory']}. "
                f"{row['description']} Applications: {apps}. Technology: {tech}. "
                f"Supported Materials: {mats}. Supported Sizes: {sizes}. "
                f"Specifications: {specs_str}. Capabilities: {caps}. Limitations: {lims}."
            )
            _insert_doc(
                row["id"],
                row["source_url"],
                row["source_title"] or row["product_name"],
                "product_profile",
                full_text,
                {"category": row["category"], "manufacturer": row["manufacturer"], "pathway": "hardware"},
            )

        for row in cur.execute("SELECT * FROM software_capabilities").fetchall():
            caps = "; ".join(json_loads_safe(row["capabilities_json"], []))
            tech = ", ".join(json_loads_safe(row["technologies_json"], []))
            cases = "; ".join(json_loads_safe(row["use_cases_json"], []))
            text = f"{row['name']} ({row['domain']}). {row['description']} Capabilities: {caps}. Technologies: {tech}. Use Cases: {cases}."
            _insert_doc(row["id"], row["source_url"], row["name"], "software_profile", text, {"category": row["domain"], "pathway": "software"})

        for row in cur.execute("SELECT * FROM services").fetchall():
            caps = "; ".join(json_loads_safe(row["capabilities_json"], []))
            text = f"{row['name']} ({row['category']}). {row['description']} Capabilities: {caps}."
            _insert_doc(row["id"], row["source_url"], row["name"], "service_profile", text, {"category": row["category"], "pathway": "services"})

        for row in cur.execute("SELECT * FROM consulting_capabilities").fetchall():
            strengths = "; ".join(json_loads_safe(row["htl_strengths_json"], []))
            text = f"{row['area']}. {row['description']} HTL Strengths: {strengths}."
            _insert_doc(row["id"], row["source_url"], row["area"], "consulting_profile", text, {"category": "Consulting", "pathway": "consulting"})

        for cs in CASE_STUDIES:
            _insert_doc("", cs["source_url"], f"Case Study: {cs['title']}", "case_study", f"{cs['title']}. {cs['summary']} PDF: {cs['pdf_url']}", {"category": "Case Study", "pdf_url": cs["pdf_url"]})

        company_text = (
            f"{COMPANY_PROFILE['name']}, subsidiary of {COMPANY_PROFILE['parent_company']}. "
            f"Established in India: {COMPANY_PROFILE['established_india']}. Certification: {COMPANY_PROFILE['certification']}. "
            f"Membership: {COMPANY_PROFILE['membership']}. Infrastructure: {'; '.join(COMPANY_PROFILE['infrastructure'])}. "
            f"Contacts: Sales {COMPANY_PROFILE['contacts']['sales_email']}, General {COMPANY_PROFILE['contacts']['general_email']}, "
            f"Training {COMPANY_PROFILE['contacts']['training_email']}, Phone {COMPANY_PROFILE['contacts']['bangalore_phone']}."
        )
        _insert_doc("company", "https://htlco.co.in/about-us/", "HTL Co. India Company Profile & Global Offices", "company_profile", company_text, {"category": "Company"})

        return rows_indexed


def ensure_seeded_and_indexed() -> None:
    seed_knowledge_base(force_seed=False)
    with get_connection() as conn:
        doc_count = conn.execute("SELECT COUNT(*) FROM product_documents").fetchone()[0]
    if doc_count == 0:
        rebuild_rag_index(include_custom_docs=True)


def load_all_products(include_inactive: bool = False) -> list[ProductRecord]:
    ensure_seeded_and_indexed()
    with get_connection() as conn:
        query = "SELECT * FROM products" if include_inactive else "SELECT * FROM products WHERE status = 'active'"
        rows = conn.execute(query).fetchall()
    products: list[ProductRecord] = []
    for r in rows:
        products.append(
            ProductRecord(
                id=r["id"],
                product_name=r["product_name"],
                manufacturer=r["manufacturer"],
                category=r["category"],
                subcategory=r["subcategory"],
                description=r["description"],
                application=json_loads_safe(r["applications_json"], []),
                technology=json_loads_safe(r["technology_json"], []),
                target_industry=json_loads_safe(r["target_industry_json"], []),
                supported_materials=json_loads_safe(r["supported_materials_json"], []),
                supported_sizes=json_loads_safe(r["supported_sizes_json"], []),
                technical_specifications=json_loads_safe(r["specifications_json"], {}),
                key_capabilities=json_loads_safe(r["capabilities_json"], []),
                limitations=json_loads_safe(r["limitations_json"], []),
                integration_requirements=json_loads_safe(r["integration_details_json"], []),
                software_capabilities=json_loads_safe(r["software_details_json"], []),
                automation_capabilities=json_loads_safe(r["automation_details_json"], []),
                maintenance_information=json_loads_safe(r["maintenance_details_json"], []),
                training_information=json_loads_safe(r["training_details_json"], []),
                source_url=r["source_url"],
                source_title=r["source_title"],
                image_urls=json_loads_safe(r["image_urls_json"], []),
                documentation_urls=json_loads_safe(r["documentation_urls_json"], []),
                last_verified=r["last_verified"],
                status=r["status"],
            )
        )
    return products


def retrieve_chunks(
    query: str,
    top_k: int = 8,
    category_filter: str | None = None,
    pathway_filter: str | None = None,
) -> list[dict[str, Any]]:
    """Hybrid retrieval: metadata filter + BM25-style keyword score + dense embedding cosine similarity."""
    ensure_seeded_and_indexed()
    q_tokens = _tokenize(query)
    q_emb = local_hashed_embedding(query)

    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM product_documents").fetchall()

    total_docs = max(len(rows), 1)
    df: dict[str, int] = {}
    doc_tokens_list: list[list[str]] = []
    for r in rows:
        toks = _tokenize(f"{r['source_title']} {r['chunk_text']}")
        doc_tokens_list.append(toks)
        for t in set(toks):
            df[t] = df.get(t, 0) + 1

    scored: list[dict[str, Any]] = []
    for r, d_tokens in zip(rows, doc_tokens_list):
        meta = json_loads_safe(r["metadata_json"], {})
        if category_filter and meta.get("category", "").lower() != category_filter.lower():
            continue
        if pathway_filter and meta.get("pathway", "").lower() != pathway_filter.lower():
            continue

        # Keyword IDF score
        kw_score = 0.0
        if q_tokens and d_tokens:
            d_len = len(d_tokens)
            tf_map: dict[str, int] = {}
            for t in d_tokens:
                tf_map[t] = tf_map.get(t, 0) + 1
            for qt in set(q_tokens):
                tf = tf_map.get(qt, 0)
                if tf > 0:
                    idf = math.log(1.0 + (total_docs / (1.0 + df.get(qt, 1))))
                    kw_score += ((tf * 2.2) / (tf + 1.2 * (d_len / 80.0 + 0.3))) * idf
            kw_score = min(1.0, kw_score / max(1.5, len(set(q_tokens)) * 1.4))

        emb = json_loads_safe(r["embedding_json"], [])
        sem_score = _cosine(q_emb, emb)
        hybrid_score = 0.55 * kw_score + 0.45 * sem_score

        if hybrid_score > 0.06:
            scored.append(
                {
                    "id": r["id"],
                    "product_id": r["product_id"],
                    "source_url": r["source_url"],
                    "source_title": r["source_title"],
                    "doc_type": r["doc_type"],
                    "chunk_text": r["chunk_text"],
                    "metadata": meta,
                    "retrieval_date": r["retrieval_date"],
                    "score": round(hybrid_score, 4),
                }
            )

    scored.sort(key=lambda x: x["score"], reverse=True)
    return scored[:top_k]
