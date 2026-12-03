from __future__ import annotations

import hashlib
import math
import re
from abc import ABC, abstractmethod
from typing import Any

import httpx

from ..config import get_settings


def local_hashed_embedding(text: str, dims: int = 128) -> list[float]:
    """Deterministic lightweight semantic-ish character-ngram + token vector for offline hybrid RAG."""
    vec = [0.0] * dims
    cleaned = re.sub(r"[^a-z0-9\s]+", " ", text.lower())
    tokens = cleaned.split()
    features: list[str] = []
    for tok in tokens:
        features.append(f"w:{tok}")
        if len(tok) >= 3:
            for i in range(len(tok) - 2):
                features.append(f"g:{tok[i:i+3]}")
    for i in range(len(tokens) - 1):
        features.append(f"b:{tokens[i]}_{tokens[i+1]}")

    for feat in features:
        digest = hashlib.md5(feat.encode("utf-8")).digest()
        idx = int.from_bytes(digest[:4], "little") % dims
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        weight = 2.0 if feat.startswith("w:") else (1.5 if feat.startswith("b:") else 0.5)
        vec[idx] += sign * weight

    norm = math.sqrt(sum(v * v for v in vec))
    if norm > 0:
        vec = [round(v / norm, 6) for v in vec]
    return vec


class AIProvider(ABC):
    provider_name: str = "base"

    @abstractmethod
    async def generate_text(self, system_prompt: str, user_prompt: str, temperature: float = 0.2) -> str:
        raise NotImplementedError

    async def embed_text(self, text: str) -> list[float]:
        return local_hashed_embedding(text)


class DeterministicGroundedProvider(AIProvider):
    provider_name = "deterministic"

    async def generate_text(self, system_prompt: str, user_prompt: str, temperature: float = 0.0) -> str:
        # Used when running without external API keys; advisor orchestrator uses structured grounded templates.
        return ""


class OpenAIProvider(AIProvider):
    provider_name = "openai"

    def __init__(self, api_key: str, model: str = "gpt-4o-mini", base_url: str = "https://api.openai.com/v1") -> None:
        self.api_key = api_key
        self.model = model or "gpt-4o-mini"
        self.base_url = base_url.rstrip("/")

    async def generate_text(self, system_prompt: str, user_prompt: str, temperature: float = 0.2) -> str:
        if not self.api_key:
            return ""
        headers = {"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"}
        payload: dict[str, Any] = {
            "model": self.model,
            "temperature": temperature,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(f"{self.base_url}/chat/completions", headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
            return data["choices"][0]["message"]["content"].strip()


class AnthropicProvider(AIProvider):
    provider_name = "anthropic"

    def __init__(self, api_key: str, model: str = "claude-3-5-sonnet-latest") -> None:
        self.api_key = api_key
        self.model = model or "claude-3-5-sonnet-latest"

    async def generate_text(self, system_prompt: str, user_prompt: str, temperature: float = 0.2) -> str:
        if not self.api_key:
            return ""
        headers = {
            "x-api-key": self.api_key,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
        }
        payload = {
            "model": self.model,
            "max_tokens": 900,
            "temperature": temperature,
            "system": system_prompt,
            "messages": [{"role": "user", "content": user_prompt}],
        }
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post("https://api.anthropic.com/v1/messages", headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
            blocks = data.get("content", [])
            return "\n".join(b.get("text", "") for b in blocks if b.get("type") == "text").strip()


class GeminiProvider(AIProvider):
    provider_name = "gemini"

    def __init__(self, api_key: str, model: str = "gemini-2.0-flash") -> None:
        self.api_key = api_key
        self.model = model or "gemini-2.0-flash"

    async def generate_text(self, system_prompt: str, user_prompt: str, temperature: float = 0.2) -> str:
        if not self.api_key:
            return ""
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent?key={self.api_key}"
        payload = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {"temperature": temperature, "maxOutputTokens": 900},
        }
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(url, json=payload)
            resp.raise_for_status()
            data = resp.json()
            candidates = data.get("candidates", [])
            if not candidates:
                return ""
            parts = candidates[0].get("content", {}).get("parts", [])
            return "\n".join(p.get("text", "") for p in parts).strip()


class LocalLLMProvider(OpenAIProvider):
    provider_name = "local"

    def __init__(self, base_url: str, api_key: str = "ollama", model: str = "llama3.1") -> None:
        super().__init__(api_key=api_key or "ollama", model=model or "llama3.1", base_url=base_url)


def get_ai_provider() -> AIProvider:
    settings = get_settings()
    choice = settings.ai_provider
    if choice == "openai" and settings.openai_api_key:
        return OpenAIProvider(api_key=settings.openai_api_key, model=settings.ai_model)
    if choice == "anthropic" and settings.anthropic_api_key:
        return AnthropicProvider(api_key=settings.anthropic_api_key, model=settings.ai_model)
    if choice == "gemini" and settings.gemini_api_key:
        return GeminiProvider(api_key=settings.gemini_api_key, model=settings.ai_model)
    if choice == "local" and settings.local_llm_url:
        return LocalLLMProvider(base_url=settings.local_llm_url, api_key=settings.local_llm_api_key, model=settings.ai_model)
    return DeterministicGroundedProvider()
