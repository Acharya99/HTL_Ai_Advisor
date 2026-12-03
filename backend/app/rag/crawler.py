from __future__ import annotations

import html
import json
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx
from bs4 import BeautifulSoup
from pypdf import PdfReader

from ..config import get_settings
from ..database import get_connection
from ..llm.provider import local_hashed_embedding
from .indexer import chunk_text, rebuild_rag_index


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _clean_html(raw_html: str) -> tuple[str, list[str]]:
    soup = BeautifulSoup(raw_html or "", "html.parser")
    for tag in soup(["script", "style", "noscript"]):
        tag.decompose()
    imgs = []
    for img in soup.find_all("img"):
        src = img.get("src") or img.get("data-src") or ""
        if src and src.startswith("http"):
            imgs.append(src)
    text = soup.get_text("\n")
    lines = [re.sub(r"\s+", " ", line).strip() for line in text.splitlines()]
    clean_text = "\n".join(line for line in lines if line)
    return clean_text, list(dict.fromkeys(imgs))


async def sync_htl_website(max_pages: int = 80) -> dict[str, Any]:
    """Crawls https://htlco.co.in WordPress REST API into staged_kb_updates (never overwrites trusted records automatically)."""
    settings = get_settings()
    base = settings.htl_source_base_url.rstrip("/")
    now = _now_iso()
    staged_count = 0
    errors: list[str] = []

    async with httpx.AsyncClient(timeout=20.0, follow_redirects=True) as client:
        try:
            resp = await client.get(f"{base}/wp-json/wp/v2/pages?per_page={min(max_pages, 100)}&page=1", headers={"User-Agent": "HTL-Solution-Advisor/1.0"})
            resp.raise_for_status()
            pages = resp.json()
        except Exception as exc:
            with get_connection() as conn:
                conn.execute(
                    "INSERT INTO crawl_logs (action_type, target, items_processed, status, details, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                    ("website_sync", base, 0, "error", str(exc), now),
                )
            return {"status": "error", "staged_count": 0, "message": f"Unable to reach {base}: {exc}"}

        with get_connection() as conn:
            for item in pages:
                link = item.get("link", "")
                title = html.unescape(item.get("title", {}).get("rendered", "") or "Untitled HTL Page")
                content_html = item.get("content", {}).get("rendered", "")
                text, imgs = _clean_html(content_html)
                if len(text) < 40:
                    continue
                suggested_cat = "General"
                lower_link = link.lower()
                if "inspection" in lower_link:
                    suggested_cat = "Photomask Inspection"
                elif "repair" in lower_link:
                    suggested_cat = "Photomask Repair"
                elif "lithography" in lower_link or "alignment" in lower_link:
                    suggested_cat = "Lithography"
                elif "deposition" in lower_link:
                    suggested_cat = "Deposition Systems"
                elif "electro-static" in lower_link:
                    suggested_cat = "ESD Solutions"
                elif "metal-3d" in lower_link:
                    suggested_cat = "Metal 3D Printers"
                elif any(k in lower_link for k in ["software", "ai-solutions", "image-processing", "embedded", "supervisory", "big-data"]):
                    suggested_cat = "Software & AI"

                stage_id = f"stage-{item.get('id', uuid.uuid4().hex[:8])}"
                conn.execute(
                    """
                    INSERT OR REPLACE INTO staged_kb_updates (id, source_url, title, extracted_text, image_urls_json, suggested_category, status, fetched_at)
                    VALUES (?, ?, ?, ?, ?, ?, 'pending_review', ?)
                    """,
                    (stage_id, link, title, text[:12000], json.dumps(imgs[:10]), suggested_cat, now),
                )
                staged_count += 1

            conn.execute(
                "INSERT INTO crawl_logs (action_type, target, items_processed, status, details, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                ("website_sync", base, staged_count, "success", f"Staged {staged_count} pages for admin review", now),
            )

    return {
        "status": "success",
        "staged_count": staged_count,
        "errors": errors,
        "message": f"Crawled {staged_count} pages from {base} into review staging queue. Verified product data remains protected until approved.",
    }


def approve_staged_update(stage_id: str) -> dict[str, Any]:
    now = _now_iso()
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM staged_kb_updates WHERE id = ?", (stage_id,)).fetchone()
        if not row:
            return {"status": "not_found"}
        conn.execute("DELETE FROM product_documents WHERE source_url = ? AND doc_type = 'website_approved'", (row["source_url"],))
        chunks_added = 0
        for idx, ch in enumerate(chunk_text(row["extracted_text"])):
            emb = local_hashed_embedding(f"{row['title']} {ch}")
            conn.execute(
                """
                INSERT INTO product_documents (product_id, source_url, source_title, doc_type, chunk_index, chunk_text, metadata_json, embedding_json, retrieval_date)
                VALUES (?, ?, ?, 'website_approved', ?, ?, ?, ?, ?)
                """,
                ("", row["source_url"], row["title"], idx, ch, json.dumps({"category": row["suggested_category"]}), json.dumps(emb), now),
            )
            chunks_added += 1
        conn.execute("UPDATE staged_kb_updates SET status = 'approved' WHERE id = ?", (stage_id,))
    return {"status": "approved", "chunks_added": chunks_added}


def ingest_uploaded_file(filename: str, raw_bytes: bytes, category: str = "Technical Document", product_id: str = "") -> dict[str, Any]:
    settings = get_settings()
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    safe_name = re.sub(r"[^a-zA-Z0-9._-]+", "_", filename)
    dest: Path = settings.upload_dir / f"{uuid.uuid4().hex[:8]}_{safe_name}"
    dest.write_bytes(raw_bytes)

    extracted_text = ""
    lower = safe_name.lower()
    if lower.endswith(".pdf"):
        reader = PdfReader(str(dest))
        extracted_text = "\n".join((page.extract_text() or "") for page in reader.pages)
    elif lower.endswith(".json"):
        parsed = json.loads(raw_bytes.decode("utf-8"))
        # If JSON array of products, stage them for admin review rather than overwriting blindly
        if isinstance(parsed, list):
            now = _now_iso()
            with get_connection() as conn:
                for idx, entry in enumerate(parsed):
                    title = str(entry.get("product_name") or entry.get("title") or f"{safe_name} #{idx+1}")
                    stage_id = f"upload-{uuid.uuid4().hex[:8]}"
                    conn.execute(
                        """
                        INSERT INTO staged_kb_updates (id, source_url, title, extracted_text, image_urls_json, suggested_category, status, fetched_at)
                        VALUES (?, ?, ?, ?, ?, ?, 'pending_review', ?)
                        """,
                        (
                            stage_id,
                            str(entry.get("source_url") or f"uploaded://{safe_name}"),
                            title,
                            json.dumps(entry, indent=2),
                            json.dumps(entry.get("image_urls", [])),
                            str(entry.get("category") or category),
                            now,
                        ),
                    )
                conn.execute(
                    "INSERT INTO crawl_logs (action_type, target, items_processed, status, details, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                    ("upload_catalogue_json", safe_name, len(parsed), "success", "Staged JSON catalogue entries for review", now),
                )
            return {"status": "staged", "items_staged": len(parsed), "filename": safe_name}
        extracted_text = json.dumps(parsed, indent=2)
    else:
        extracted_text = raw_bytes.decode("utf-8", errors="ignore")

    now = _now_iso()
    chunks = chunk_text(extracted_text)
    with get_connection() as conn:
        for idx, ch in enumerate(chunks):
            emb = local_hashed_embedding(f"{safe_name} {ch}")
            conn.execute(
                """
                INSERT INTO product_documents (product_id, source_url, source_title, doc_type, chunk_index, chunk_text, metadata_json, embedding_json, retrieval_date)
                VALUES (?, ?, ?, 'uploaded_document', ?, ?, ?, ?, ?)
                """,
                (product_id, f"uploaded://{safe_name}", safe_name, idx, ch, json.dumps({"category": category}), json.dumps(emb), now),
            )
        conn.execute(
            "INSERT INTO crawl_logs (action_type, target, items_processed, status, details, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            ("upload_document", safe_name, len(chunks), "success", f"Indexed {len(chunks)} chunks", now),
        )
    return {"status": "indexed", "chunks_indexed": len(chunks), "filename": safe_name}


def reindex_all_knowledge() -> int:
    count = rebuild_rag_index(include_custom_docs=True)
    with get_connection() as conn:
        conn.execute(
            "INSERT INTO crawl_logs (action_type, target, items_processed, status, details, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            ("reindex", "knowledge_base", count, "success", f"Re-indexed {count} chunks", _now_iso()),
        )
    return count
