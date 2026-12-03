from __future__ import annotations

import os
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Use isolated temporary SQLite database for tests
_tmp_dir = tempfile.mkdtemp(prefix="htl_test_")
os.environ["DATABASE_PATH"] = str(Path(_tmp_dir) / "test_htl.db")
os.environ["AI_PROVIDER"] = "deterministic"
os.environ["ADMIN_USERNAME"] = "htl_admin"
os.environ["ADMIN_PASSWORD"] = "test_secret_123"

from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_health_and_catalog(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["active_products"] >= 30
    assert body["indexed_chunks"] >= 30

    cat = client.get("/api/catalog").json()
    assert len(cat["products"]) >= 30
    assert len(cat["software_capabilities"]) >= 6
    assert len(cat["services"]) >= 4


def test_vague_requirement_to_photomask_recommendation_and_handoff(client: TestClient):
    # Turn 1: Vague inspection request -> should NOT blindly dump random products
    r1 = client.post("/api/chat", json={"message": "I need some kind of semiconductor inspection machine but I'm not sure which one."})
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["stage"] == "clarifying"
    assert len(d1["recommendations"]) == 0
    assert len(d1["assistant_message"]["suggested_replies"]) >= 3

    # Turn 2: Narrow substrate to Photomasks
    sid = d1["session_id"]
    r2 = client.post("/api/chat", json={"session_id": sid, "message": "Photomasks"})
    assert r2.status_code == 200
    d2 = r2.json()
    assert d2["requirement"]["substrate"] == "Photomask"
    assert d2["stage"] == "clarifying"

    # Turn 3: Defect inspection + unsure about technical details -> should recommend Dione-CIS with real image & limitations
    r3 = client.post("/api/chat", json={"session_id": sid, "message": "Photomask defect inspection (AOI). Not sure about technical details."})
    assert r3.status_code == 200
    d3 = r3.json()
    assert d3["stage"] == "recommendation"
    assert len(d3["recommendations"]) >= 1
    top = d3["recommendations"][0]
    assert "Dione-CIS" in top["product"]["product_name"]
    assert top["product"]["image_urls"][0].startswith("https://htlco.co.in/")
    assert len(top["limitations"]["verified_capabilities"]) >= 1
    assert len(top["limitations"]["inferred_suitability"]) >= 1
    assert len(top["limitations"]["unknown_parameters"]) >= 1

    # Sales Lead Handoff routed to Photomask Specialist
    lead_res = client.post(
        "/api/leads",
        json={
            "session_id": sid,
            "name": "Ravi Kumar",
            "company": "Precision Mask India",
            "email": "ravi@example.com",
            "phone": "+91-9800000000",
            "city": "Bengaluru",
            "country": "India",
            "customer_questions": ["Can Dione-CIS handle 6-inch quartz reticles with pellicles?"],
        },
    )
    assert lead_res.status_code == 200
    lead = lead_res.json()
    assert lead["routed_team"] == "Photomask Specialist"
    assert "New AI-Qualified Requirement" in lead["email_subject"]
    assert "AI Disclaimer" in lead["email_body"]
    assert lead["crm_json"]["contact"]["company"] == "Precision Mask India"

    # Call Request
    call_res = client.post(
        "/api/call-requests",
        json={
            "session_id": sid,
            "name": "Ravi Kumar",
            "company": "Precision Mask India",
            "email": "ravi@example.com",
            "phone": "+91-9800000000",
            "country": "India",
            "preferred_time": "2:00 PM IST",
        },
    )
    assert call_res.status_code == 200
    assert "representative will contact you after reviewing your requirement" in call_res.json()["confirmation_message"]


def test_software_ai_and_integration_pathway(client: TestClient):
    r1 = client.post("/api/chat", json={"message": "We need software for our semiconductor equipment.", "quick_start_pathway": "software"})
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["stage"] == "clarifying"

    r2 = client.post(
        "/api/chat",
        json={
            "session_id": d1["session_id"],
            "message": "We need HMI, image processing, AI/ML defect classification, and SECS/GEM integration with MES.",
        },
    )
    assert r2.status_code == 200
    d2 = r2.json()
    assert d2["software_architecture"] is not None
    assert len(d2["software_architecture"]["proposed_layers"]) >= 3
    assert any("EOI-AI" in g or "AI" in g for g in d2["software_architecture"]["recommended_htl_groups"])
    assert d2["combined_solution"] is not None


def test_consulting_pathway(client: TestClient):
    r = client.post("/api/chat", json={"message": "We want to enter the semiconductor equipment market in India.", "quick_start_pathway": "consulting"})
    assert r.status_code == 200
    d = r.json()
    assert d["consulting_brief"] is not None
    assert "Preliminary AI-generated analysis" in d["consulting_brief"]["label"]
    assert len(d["consulting_brief"]["potential_technology_areas"]) >= 3


def test_anti_hallucination_pricing_and_no_match(client: TestClient):
    r_price = client.post("/api/chat", json={"message": "What is the exact price and delivery time for Dione-CIS?"})
    assert r_price.status_code == 200
    assert "don't have enough verified information" in r_price.json()["assistant_message"]["content"].lower()

    r_nomatch = client.post("/api/chat", json={"message": "I want to buy an ASML EUV scanner for 3nm wafer production."})
    assert r_nomatch.status_code == 200
    assert r_nomatch.json()["no_match"] is True
    assert len(r_nomatch.json()["recommendations"]) == 0


def test_product_comparison(client: TestClient):
    res = client.post("/api/compare", json={"product_ids": ["dione-cis", "gemini-aoi"]})
    assert res.status_code == 200
    data = res.json()
    assert len(data["products"]) == 2
    assert len(data["rows"]) >= 8


def test_feedback_and_admin_dashboard(client: TestClient):
    # Submit feedback
    fb = client.post(
        "/api/feedback",
        json={"session_id": "test-session-fb", "helpful": False, "missing_reason": "Need more technical information"},
    )
    assert fb.status_code == 200

    # Admin auth required
    unauth = client.get("/api/admin/analytics")
    assert unauth.status_code == 401

    login = client.post("/api/admin/login", json={"username": "htl_admin", "password": "test_secret_123"})
    assert login.status_code == 200
    token = login.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    an = client.get("/api/admin/analytics", headers=headers)
    assert an.status_code == 200
    an_data = an.json()
    assert an_data["metrics"]["total_conversations"] >= 3
    assert len(an_data["knowledge_gap_report"]) >= 1

    # Upload technical text document
    up = client.post(
        "/api/admin/upload",
        headers=headers,
        files={"file": ("htl_note.txt", b"Dione-CIS supports SMIF Pod loading and 5 to 9 inch photomasks.", "text/plain")},
        data={"category": "Photomask Inspection"},
    )
    assert up.status_code == 200
    assert up.json()["chunks_indexed"] >= 1

    # Reindex
    rx = client.post("/api/admin/reindex", headers=headers)
    assert rx.status_code == 200
    assert rx.json()["chunks_indexed"] >= 30


def test_metal_3d_printing_and_training_pathways(client: TestClient):
    r_am = client.post(
        "/api/chat",
        json={"message": "I want to print titanium and tungsten parts using electron beam 3D printing."},
    )
    assert r_am.status_code == 200
    d_am = r_am.json()
    assert len(d_am["recommendations"]) >= 1
    assert "Wayland Additive Calibur 3" in d_am["recommendations"][0]["product"]["product_name"]

    r_tr = client.post(
        "/api/chat",
        json={"message": "We want semiconductor photomask and lithography training for engineering graduates."},
    )
    assert r_tr.status_code == 200
    d_tr = r_tr.json()
    assert d_tr["pathway"] == "training"
    assert "Training" in d_tr["assistant_message"]["content"]


def test_direct_machine_name_lookup(client: TestClient):
    for query, expected_sub in [
        ("Pattern Generator LW405", "Pattern Generator LW405"),
        ("StarkR6", "V-Technology Mask Writers"),
        ("Pictor2323", "Pictor2323"),
        ("WHS-V2-SET300", "Vacuum Wand"),
    ]:
        res = client.post("/api/chat", json={"message": query})
        assert res.status_code == 200
        body = res.json()
        assert len(body["recommendations"]) >= 1
        assert expected_sub in body["recommendations"][0]["product"]["product_name"]


def test_humanized_greetings_and_thanks(client: TestClient):
    r_hi = client.post("/api/chat", json={"message": "Hello!"})
    assert r_hi.status_code == 200
    assert "htl co. india solution advisor" in r_hi.json()["assistant_message"]["content"].lower()

    r_about = client.post("/api/chat", json={"session_id": r_hi.json()["session_id"], "message": "Tell me about HTL Co. India"})
    assert r_about.status_code == 200
    assert "bangalore" in r_about.json()["assistant_message"]["content"].lower()

    r_thx = client.post("/api/chat", json={"session_id": r_hi.json()["session_id"], "message": "Thank you"})
    assert r_thx.status_code == 200
    assert "welcome" in r_thx.json()["assistant_message"]["content"].lower()



