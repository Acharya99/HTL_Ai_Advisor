from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


class Settings:
    def __init__(self) -> None:
        self.app_env: str = os.getenv("APP_ENV", "development")
        db_path = os.getenv("DATABASE_PATH", str(BASE_DIR / "data" / "htl_advisor.db"))
        self.database_path: Path = Path(db_path) if os.path.isabs(db_path) else (BASE_DIR / db_path)
        self.upload_dir: Path = BASE_DIR / "data" / "uploads"

        # LLM provider settings
        self.ai_provider: str = os.getenv("AI_PROVIDER", "deterministic").lower()
        self.ai_model: str = os.getenv("AI_MODEL", "")
        self.openai_api_key: str = os.getenv("OPENAI_API_KEY", "")
        self.anthropic_api_key: str = os.getenv("ANTHROPIC_API_KEY", "")
        self.gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
        self.local_llm_url: str = os.getenv("LOCAL_LLM_URL", "http://localhost:11434/v1")
        self.local_llm_api_key: str = os.getenv("LOCAL_LLM_API_KEY", "ollama")

        # Sales team routing emails (do not invent unverified addresses)
        self.general_sales_email: str = os.getenv("HTL_GENERAL_SALES_EMAIL", "sales@htlco.co.in")
        self.info_email: str = os.getenv("HTL_INFO_EMAIL", "htlinfo@htlco.co.in")
        self.training_email: str = os.getenv("HTL_TRAINING_EMAIL", "training@htlco.co.in")
        self.hardware_email: str = os.getenv("HTL_HARDWARE_EMAIL", "")
        self.software_email: str = os.getenv("HTL_SOFTWARE_EMAIL", "")
        self.ai_email: str = os.getenv("HTL_AI_EMAIL", "")
        self.photomask_email: str = os.getenv("HTL_PHOTOMASK_EMAIL", "")
        self.lithography_email: str = os.getenv("HTL_LITHOGRAPHY_EMAIL", "")
        self.additive_email: str = os.getenv("HTL_ADDITIVE_EMAIL", "")
        self.consulting_email: str = os.getenv("HTL_CONSULTING_EMAIL", "")
        self.technical_email: str = os.getenv("HTL_TECHNICAL_EMAIL", "")

        # Optional SMTP / Resend / CRM Webhook
        self.smtp_host: str = os.getenv("SMTP_HOST", "")
        self.smtp_port: int = int(os.getenv("SMTP_PORT", "587"))
        self.smtp_user: str = os.getenv("SMTP_USER", "")
        self.smtp_password: str = os.getenv("SMTP_PASSWORD", "")
        self.smtp_from: str = os.getenv("SMTP_FROM", "")
        self.resend_api_key: str = os.getenv("RESEND_API_KEY", "")
        self.crm_webhook_url: str = os.getenv("CRM_WEBHOOK_URL", "")

        # Admin auth
        self.admin_username: str = os.getenv("ADMIN_USERNAME", "htl_admin")
        self.admin_password: str = os.getenv("ADMIN_PASSWORD", "htl-advisor-admin-change-me")
        self.admin_session_secret: str = os.getenv("ADMIN_SESSION_SECRET", "htl-local-dev-secret")

        # Configurable product match weights (Section 39)
        self.match_weights: dict[str, float] = {
            "application": float(os.getenv("WEIGHT_APPLICATION", "0.30")),
            "technical": float(os.getenv("WEIGHT_TECHNICAL", "0.25")),
            "process": float(os.getenv("WEIGHT_PROCESS", "0.15")),
            "material_size": float(os.getenv("WEIGHT_MATERIAL_SIZE", "0.10")),
            "integration": float(os.getenv("WEIGHT_INTEGRATION", "0.10")),
            "automation": float(os.getenv("WEIGHT_AUTOMATION", "0.05")),
            "constraints": float(os.getenv("WEIGHT_CONSTRAINTS", "0.05")),
        }

        cors_raw = os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
        self.cors_origins: list[str] = [o.strip() for o in cors_raw.split(",") if o.strip()]

        self.htl_source_base_url: str = "https://htlco.co.in"


@lru_cache
def get_settings() -> Settings:
    return Settings()
