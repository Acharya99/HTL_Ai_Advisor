from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator

from .config import get_settings


def get_db_path() -> Path:
    settings = get_settings()
    settings.database_path.parent.mkdir(parents=True, exist_ok=True)
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    return settings.database_path


@contextmanager
def get_connection() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(str(get_db_path()), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db() -> None:
    with get_connection() as conn:
        cur = conn.cursor()
        cur.executescript(
            """
            CREATE TABLE IF NOT EXISTS product_categories (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                parent_group TEXT NOT NULL,
                description TEXT DEFAULT '',
                source_url TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS manufacturers (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                country TEXT DEFAULT '',
                domain TEXT DEFAULT '',
                notes TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS products (
                id TEXT PRIMARY KEY,
                product_name TEXT NOT NULL,
                manufacturer TEXT DEFAULT '',
                category TEXT NOT NULL,
                subcategory TEXT DEFAULT '',
                description TEXT DEFAULT '',
                applications_json TEXT DEFAULT '[]',
                technology_json TEXT DEFAULT '[]',
                target_industry_json TEXT DEFAULT '[]',
                supported_materials_json TEXT DEFAULT '[]',
                supported_sizes_json TEXT DEFAULT '[]',
                specifications_json TEXT DEFAULT '{}',
                capabilities_json TEXT DEFAULT '[]',
                limitations_json TEXT DEFAULT '[]',
                integration_details_json TEXT DEFAULT '[]',
                software_details_json TEXT DEFAULT '[]',
                automation_details_json TEXT DEFAULT '[]',
                maintenance_details_json TEXT DEFAULT '[]',
                training_details_json TEXT DEFAULT '[]',
                image_url TEXT DEFAULT '',
                image_urls_json TEXT DEFAULT '[]',
                source_url TEXT DEFAULT '',
                source_title TEXT DEFAULT '',
                documentation_url TEXT DEFAULT '',
                documentation_urls_json TEXT DEFAULT '[]',
                last_verified TEXT DEFAULT '',
                status TEXT DEFAULT 'active'
            );

            CREATE TABLE IF NOT EXISTS product_images (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                product_id TEXT NOT NULL,
                image_url TEXT NOT NULL,
                caption TEXT DEFAULT '',
                source_url TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS product_documents (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                product_id TEXT DEFAULT '',
                source_url TEXT DEFAULT '',
                source_title TEXT NOT NULL,
                doc_type TEXT DEFAULT 'webpage',
                chunk_index INTEGER DEFAULT 0,
                chunk_text TEXT NOT NULL,
                metadata_json TEXT DEFAULT '{}',
                embedding_json TEXT DEFAULT '[]',
                retrieval_date TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS services (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                category TEXT NOT NULL,
                description TEXT DEFAULT '',
                capabilities_json TEXT DEFAULT '[]',
                benefits_json TEXT DEFAULT '[]',
                source_url TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS software_capabilities (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                domain TEXT NOT NULL,
                description TEXT DEFAULT '',
                capabilities_json TEXT DEFAULT '[]',
                technologies_json TEXT DEFAULT '[]',
                use_cases_json TEXT DEFAULT '[]',
                image_urls_json TEXT DEFAULT '[]',
                source_url TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS consulting_capabilities (
                id TEXT PRIMARY KEY,
                area TEXT NOT NULL,
                description TEXT DEFAULT '',
                htl_strengths_json TEXT DEFAULT '[]',
                typical_deliverables_json TEXT DEFAULT '[]',
                source_url TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS conversations (
                session_id TEXT PRIMARY KEY,
                pathway TEXT DEFAULT 'general',
                stage TEXT DEFAULT 'initial',
                messages_json TEXT DEFAULT '[]',
                requirement_json TEXT DEFAULT '{}',
                confidence_score REAL DEFAULT 0.0,
                confidence_label TEXT DEFAULT 'Initial understanding',
                recommendations_json TEXT DEFAULT '[]',
                combined_solution_json TEXT DEFAULT 'null',
                consulting_brief_json TEXT DEFAULT 'null',
                software_architecture_json TEXT DEFAULT 'null',
                no_match INTEGER DEFAULT 0,
                handoff_completed INTEGER DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS leads (
                id TEXT PRIMARY KEY,
                session_id TEXT DEFAULT '',
                name TEXT DEFAULT '',
                company TEXT DEFAULT '',
                job_title TEXT DEFAULT '',
                email TEXT DEFAULT '',
                phone TEXT DEFAULT '',
                country TEXT DEFAULT '',
                city TEXT DEFAULT '',
                preferred_contact_method TEXT DEFAULT 'Email',
                requirement_type TEXT DEFAULT '',
                routed_team TEXT DEFAULT '',
                routed_email TEXT DEFAULT '',
                requirement_summary TEXT DEFAULT '',
                recommended_solutions_json TEXT DEFAULT '[]',
                limitations_json TEXT DEFAULT '[]',
                email_subject TEXT DEFAULT '',
                email_body TEXT DEFAULT '',
                crm_payload_json TEXT DEFAULT '{}',
                email_dispatched INTEGER DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS call_requests (
                id TEXT PRIMARY KEY,
                session_id TEXT DEFAULT '',
                name TEXT NOT NULL,
                company TEXT DEFAULT '',
                email TEXT NOT NULL,
                phone TEXT NOT NULL,
                country TEXT DEFAULT '',
                preferred_time TEXT DEFAULT '',
                requirement_summary TEXT DEFAULT '',
                routed_team TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS feedback (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id TEXT NOT NULL,
                message_id TEXT DEFAULT '',
                helpful INTEGER NOT NULL,
                missing_reason TEXT DEFAULT '',
                comments TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS knowledge_gaps (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id TEXT DEFAULT '',
                query_text TEXT NOT NULL,
                gap_reason TEXT NOT NULL,
                category_hint TEXT DEFAULT '',
                occurrence_count INTEGER DEFAULT 1,
                created_at TEXT NOT NULL,
                last_seen_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS staged_kb_updates (
                id TEXT PRIMARY KEY,
                source_url TEXT NOT NULL,
                title TEXT NOT NULL,
                extracted_text TEXT NOT NULL,
                image_urls_json TEXT DEFAULT '[]',
                suggested_category TEXT DEFAULT '',
                status TEXT DEFAULT 'pending_review',
                fetched_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS crawl_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                action_type TEXT NOT NULL,
                target TEXT NOT NULL,
                items_processed INTEGER DEFAULT 0,
                status TEXT NOT NULL,
                details TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );
            """
        )


def json_loads_safe(raw: str | None, default: Any) -> Any:
    if not raw:
        return default
    try:
        return json.loads(raw)
    except Exception:
        return default
