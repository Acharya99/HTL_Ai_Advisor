from __future__ import annotations

import re
from typing import Tuple

from ..models import ConfidenceStatus, StructuredRequirement


PATHWAY_QUICKSTART_MAP = {
    "hardware": "hardware",
    "semiconductor": "semiconductor",
    "software": "software",
    "integration": "integration",
    "consulting": "consulting",
    "not_sure": "not_sure",
}


def detect_pathway(text: str, current_pathway: str = "general", quick_start: str | None = None) -> str:
    if quick_start and quick_start in PATHWAY_QUICKSTART_MAP:
        return PATHWAY_QUICKSTART_MAP[quick_start]

    t = text.lower()

    # Keep strong existing pathway unless user explicitly pivots
    if any(k in t for k in ["strategy", "market entry", "market-entry", "establish a semiconductor", "set up a fab", "setup a fab", "facility", "roadmap", "consulting", "advisory", "evaluate a new manufacturing technology", "ecosystem"]):
        return "consulting"
    if any(k in t for k in ["integrat", "secs/gem", "secs gem", "mes ", "opc ua", "scada", "plc", "supervisory", "connect equipment"]):
        if any(k in t for k in ["machine", "equipment", "inspect", "lithography", "repair"]) and "software" not in t and "integrate" not in t:
            pass
        else:
            return "integration"
    if any(k in t for k in ["software", "hmi", "firmware", "embedded", "fpga", "rtos", "ai ", "ai/", "machine learning", "deep learning", "defect classification", "predictive maintenance", "image processing", "computer vision", "web app", "backend", "api", "cloud", "dashboard", "iot", "big data", "eoi-ai"]):
        if any(k in t for k in ["machine to inspect", "inspection machine", "mask writer", "3d printer", "ald system"]) and "software" not in t and "ai " not in t:
            pass
        else:
            return "software"
    if any(k in t for k in ["training", "internship", "course", "university mou", "education", "upskill"]):
        return "training"
    if any(k in t for k in ["amc", "annual maintenance", "preventive maintenance", "corrective maintenance", "spare parts"]):
        return "services"
    if any(k in t for k in ["photomask", "reticle", "wafer", "lithography", "maskless", "mask writer", "nanoimprint", "ald", "mld", "deposition", "mask aligner", "esd", "e-reticle", "e-wafer", "e-panel", "spin coater", "spray coater", "scriber", "hotplate"]):
        return "semiconductor"
    if any(k in t for k in ["3d print", "additive manufacturing", "lpbf", "ded", "electron beam", "metal print", "micro print", "machine", "equipment", "inspection", "defect", "repair", "metrology"]):
        return "hardware"

    return current_pathway if current_pathway != "general" else "not_sure"


def update_requirement(req: StructuredRequirement, user_message: str, pathway: str) -> StructuredRequirement:
    data = req.model_dump()
    t = user_message.lower()

    # Preserve cumulative problem statement
    if not data["problem_statement"]:
        data["problem_statement"] = user_message.strip()
    elif len(user_message.strip()) > 12 and user_message.strip().lower() not in {"yes", "no", "ok", "not sure"}:
        if user_message.strip() not in data["problem_statement"]:
            data["problem_statement"] = f"{data['problem_statement']} | {user_message.strip()}"

    # Customer type & industry
    if any(k in t for k in ["university", "iit", "college", "academic", "lab", "research", "r&d"]):
        data["customer_type"] = data["customer_type"] or "R&D / Academic"
    elif any(k in t for k in ["pilot", "prototyp"]):
        data["customer_type"] = data["customer_type"] or "Pilot Production / Prototyping"
    elif any(k in t for k in ["high-volume", "high volume", "mass production", "fab ", "manufacturing line", "production"]):
        data["customer_type"] = data["customer_type"] or "Volume Manufacturing / Fab"

    if any(k in t for k in ["photomask", "mask shop", "reticle"]):
        data["industry"] = "Semiconductor / Photomask"
    elif any(k in t for k in ["fpd", "display", "oled", "am-oled", "lcd", "panel", "micro-led"]):
        data["industry"] = "Flat Panel Display (FPD)"
    elif any(k in t for k in ["aerospace", "defense", "defence", "turbine", "automotive"]):
        data["industry"] = "Aerospace / Defence / Industrial"
    elif any(k in t for k in ["mems", "microfluidic", "biochip", "sensor", "photonics"]):
        data["industry"] = "MEMS / Photonics / Microfluidics"
    elif any(k in t for k in ["semiconductor", "wafer", "osat", "fab", "ic "]):
        data["industry"] = data["industry"] or "Semiconductor"
    elif any(k in t for k in ["medical", "implant", "endoscope"]):
        data["industry"] = "Medical / Life Sciences"

    # Substrate / object
    if any(k in t for k in ["photomask", "mask", "reticle"]):
        if "mask aligner" not in t and "maskless" not in t and "mask-less" not in t:
            data["substrate"] = data["substrate"] or "Photomask"
    if any(k in t for k in ["wafer", "silicon", "sic", "sapphire"]):
        data["substrate"] = "Wafer" if not data["substrate"] else data["substrate"]
    if any(k in t for k in ["panel", "display glass", "fpd", "g10"]):
        data["substrate"] = "FPD Panel / Glass"
    if any(k in t for k in ["3d", "metal part", "powder", "alloy", "titanium", "tungsten", "carbide", "stainless", "copper", "nickel"]):
        data["substrate"] = data["substrate"] or "Metal 3D Part / Powder"

    # Sizes (wafer & mask)
    size_matches = re.findall(r"(\b\d+\s*(?:mm|inch|\"|″)|g10\b|\b4\"|\b6\"|\b8\"|\b12\"|\b150\s*mm|\b200\s*mm|\b300\s*mm|\b5\s*to\s*9\s*inch)", t)
    if size_matches:
        joined = ", ".join(dict.fromkeys(s.strip() for s in size_matches))
        if "mask" in t or "reticle" in t or "g10" in t:
            data["mask_size"] = joined
        else:
            data["wafer_size"] = joined

    # Materials
    mats = []
    for mat in ["silicon", "quartz", "glass", "sapphire", "sic", "titanium", "tungsten", "carbide", "nickel", "copper", "stainless steel", "aluminium", "aluminum", "polymer", "photoresist", "su-8", "su8", "al2o3", "hfo2", "tio2"]:
        if mat in t:
            mats.append(mat.title())
    if mats:
        data["material"] = ", ".join(dict.fromkeys(mats))

    # Resolution / accuracy / thickness
    res_match = re.findall(r"(?:<|≤|~|±)?\s*\d+(?:\.\d+)?\s*(?:nm|µm|um|mm)", user_message)
    if res_match:
        data["resolution"] = ", ".join(dict.fromkeys(r.strip() for r in res_match))

    # Inspection / Repair / Lithography / Deposition / 3D Printing applications
    if any(k in t for k in ["inspect", "defect", "aoi", "metrology", "cd ", "critical dimension", "registration", "coordinate", "film thickness", "thickness measurement"]):
        data["application"] = data["application"] or "Inspection & Metrology"
        if any(k in t for k in ["defect", "particle", "aoi", "pattern defect"]):
            data["inspection_type"] = "Defect Inspection (AOI)"
            data["defect_type"] = "Pattern defects & particles"
        elif any(k in t for k in ["cd ", "critical dimension", "line width"]):
            data["inspection_type"] = "Critical Dimension (CD) Measurement"
        elif any(k in t for k in ["registration", "pattern position", "overlay"]):
            data["inspection_type"] = "Registration / Coordinate Measurement"
        elif any(k in t for k in ["film thickness", "reflectance", "transmittance", "wafer mapping"]):
            data["inspection_type"] = "Thin-Film Characterization & Mapping"
    elif any(k in t for k in ["repair", "fib", "laser cvd", "opaque", "clear defect", "halftone"]):
        data["application"] = "Photomask Defect Repair"
        data["process"] = "Photomask Repair"
        if "opaque" in t and "clear" in t:
            data["defect_type"] = "Opaque and clear defects"
        elif "halftone" in t:
            data["defect_type"] = "Halftone mask defects"
    elif any(k in t for k in ["maskless", "mask-less", "direct write", "direct-write", "lithography", "pattern generator", "nanoimprint", "nil", "mask aligner", "mask writer"]):
        data["application"] = "Lithography & Patterning"
        data["process"] = "Maskless / UV / Nanoimprint / Mask Writer Lithography"
    elif any(k in t for k in ["ald", "mld", "deposition", "atomic layer", "conformal coating", "thin film"]):
        data["application"] = "Thin-Film Deposition (ALD / MLD)"
        data["process"] = "Atomic / Molecular Layer Deposition"
    elif any(k in t for k in ["esd", "electrostatic", "static charge", "charge monitor"]):
        data["application"] = "Electrostatic Discharge (ESD) Risk Analysis"
        data["process"] = "In-Situ Electrostatic Monitoring"
    elif any(k in t for k in ["3d print", "additive", "lpbf", "ded", "electron beam", "micro print", "sintering", "job work"]):
        data["application"] = "Metal Additive Manufacturing / 3D Printing"
        data["process"] = "Metal 3D Printing (LPBF / DED / E-PBF / Micro-LS)"
    elif any(k in t for k in ["spin coat", "spray coat", "hotplate", "bake", "wafer scriber", "scribing", "cleaving", "vacuum wand", "cassette", "foup", "handling"]):
        data["application"] = "Wafer Processing & Cleanroom Handling"
        data["process"] = "Coating / Baking / Scribing / Cleanroom Handling"
    elif any(k in t for k in ["solar simulator", "led light", "illumination", "dmd projector"]):
        data["application"] = "Precision Optical & LED Illumination"

    # Software / AI / Integration fields
    sw_topics = []
    if any(k in t for k in ["equipment control", "machine control"]):
        sw_topics.append("Equipment / Machine Control")
    if any(k in t for k in ["hmi", "user interface", "operator interface", "gui"]):
        sw_topics.append("HMI / Operator Interface")
    if any(k in t for k in ["data acquisition", "daq", "telemetry", "sensor"]):
        sw_topics.append("Data Acquisition & Telemetry")
    if any(k in t for k in ["image processing", "computer vision", "vision", "opencv"]):
        sw_topics.append("Image Processing / Computer Vision")
    if any(k in t for k in ["ai", "ml", "deep learning", "defect classification", "predictive maintenance", "eoi-ai"]):
        sw_topics.append("AI / Machine Learning")
        data["ai_requirement"] = ", ".join(
            x for x in [
                "Defect Classification" if any(k in t for k in ["defect", "classification", "eoi"]) else "",
                "Predictive Maintenance" if any(k in t for k in ["predictive", "maintenance"]) else "",
                "Touchless/Intelligent HMI" if any(k in t for k in ["touchless", "gesture"]) else "",
            ] if x
        ) or "Custom Industrial AI/ML"
    if any(k in t for k in ["scada", "supervisory", "monitoring", "dashboard", "grafana", "power bi"]):
        sw_topics.append("Supervisory / SCADA / Monitoring Dashboard")
    if any(k in t for k in ["embedded", "firmware", "fpga", "rtos", "microcontroller", "mcu"]):
        sw_topics.append("Embedded Firmware / FPGA / RTOS")
    if any(k in t for k in ["web", "backend", "api", "cloud", "aws", "azure", "database", "enterprise"]):
        sw_topics.append("Web / Backend / Cloud / Enterprise Software")
    if sw_topics:
        prev = [x.strip() for x in data["software_requirement"].split(",") if x.strip()]
        data["software_requirement"] = ", ".join(dict.fromkeys(prev + sw_topics))
        if not data["application"]:
            data["application"] = data["software_requirement"]

    if any(k in t for k in ["secs/gem", "secs gem", "mes", "opc ua", "modbus", "mqtt", "integrat", "existing equipment"]):
        data["integration_requirement"] = data["integration_requirement"] or "Equipment / MES / Protocol Integration (SECS/GEM, OPC UA, PLC)"

    if any(k in t for k in ["automat", "robot", "smif", "foup", "fully automatic", "semi-automatic"]):
        data["automation_requirement"] = "Automated / Semi-automated handling & workflow"

    if any(k in t for k in ["cleanroom", "iso class", "class 1000", "class 100"]):
        data["cleanroom_requirement"] = "Cleanroom compatible environment"

    if pathway == "consulting" and not data["application"]:
        data["application"] = "Strategy & Technology Consulting"
    elif pathway == "training" and not data["application"]:
        data["application"] = "Semiconductor & Equipment Training"
    elif pathway == "services" and not data["application"]:
        data["application"] = "AMC / PCM / Distribution Support"

    # Timeline / location / budget hints
    loc_match = re.search(r"\b(?:india|bangalore|bengaluru|kolkata|chennai|hyderabad|pune|delhi|mumbai|gujarat|kerala|japan|usa|europe)\b", t)
    if loc_match and not data["location"]:
        data["location"] = loc_match.group(0).title()

    return StructuredRequirement(**data)


def compute_confidence(req: StructuredRequirement, pathway: str, user_unsure: bool = False) -> Tuple[float, ConfidenceStatus]:
    score = 15.0  # Base understanding from initial user message
    if req.application:
        score += 22.0
    if req.industry or req.customer_type:
        score += 12.0
    if req.substrate or req.material:
        score += 14.0
    if req.inspection_type or req.process or req.software_requirement or req.integration_requirement:
        score += 14.0
    if req.wafer_size or req.mask_size or req.resolution:
        score += 13.0
    if req.automation_requirement or req.cleanroom_requirement or req.ai_requirement:
        score += 10.0

    if user_unsure and score < 55.0:
        score = 55.0

    score = min(100.0, score)

    if score <= 30:
        level = "Initial understanding"
    elif score <= 60:
        level = "Requirement partially defined"
    elif score <= 80:
        level = "Good requirement definition"
    else:
        level = "Requirement sufficiently defined for preliminary recommendation"

    pending: list[str] = []
    if pathway in {"hardware", "semiconductor"}:
        if not req.substrate and not req.material:
            pending.append("Target substrate / material")
        if not req.wafer_size and not req.mask_size:
            pending.append("Substrate / mask dimensions")
        if not req.resolution and not req.accuracy:
            pending.append("Required resolution / sensitivity")
        if not req.throughput and not req.production_volume:
            pending.append("Throughput / volume (R&D vs production)")
    elif pathway in {"software", "integration"}:
        if not req.existing_equipment:
            pending.append("Existing hardware / controllers")
        if not req.integration_requirement:
            pending.append("Target interfaces & protocols (SECS/GEM, OPC UA, REST)")
        if not req.environment:
            pending.append("Deployment model (on-premise / edge / cloud)")
    elif pathway == "consulting":
        if not req.customer_type:
            pending.append("Organization stage & target scale")
        if not req.timeline:
            pending.append("Project timeline & scope")
        if not req.location:
            pending.append("Facility location & cleanroom readiness")

    status = ConfidenceStatus(
        level=level,
        requirement_understood=bool(req.problem_statement),
        application_identified=bool(req.application),
        key_parameters_pending=len(pending) > 0,
        pending_parameter_names=pending,
    )
    return score, status


def needs_vague_clarification(req: StructuredRequirement, user_message: str, turn_count: int, pathway: str) -> Tuple[bool, list[str], list[str]]:
    """Determines whether the requirement is too vague to jump directly to equipment matching."""
    t = user_message.lower().strip()
    user_says_unsure = any(
        p in t
        for p in [
            "not sure about technical",
            "not sure about the technical",
            "don't know the details",
            "just need high-quality",
            "show me suitable",
            "show suitable",
            "what options do you have",
            "recommend",
        ]
    )
    if user_says_unsure or turn_count >= 3:
        return False, [], []

    # Case 1: Generic defect / inspection request without substrate OR inspection type (hardware/semiconductor pathways only)
    if pathway in {"hardware", "semiconductor", "not_sure", "general"}:
        if (any(k in t for k in ["inspect", "defect", "checking defects", "metrology"]) or "inspection" in (req.application or "").lower()) and not req.substrate and turn_count <= 2:
            return (
                True,
                [
                    "What are you mainly looking to inspect — photomasks, wafers, display panels, or metal 3D-printed parts?",
                    "And is this for an R&D lab or a production environment?",
                ],
                ["Photomasks", "Wafers", "FPD Panels / Displays", "Printed metal / 3D parts", "Not sure"],
            )

        if req.substrate == "Photomask" and (any(k in t for k in ["inspect", "machine", "equipment"]) or "inspection" in (req.application or "").lower()) and not req.inspection_type and "repair" not in t and turn_count <= 2:
            return (
                True,
                [
                    "Got it — for photomasks, what kind of inspection do you need most (defect AOI, critical dimension, or registration)?",
                    "If you know the mask size (for example, 5\"–9\" semiconductor reticles vs large G10 display masks), that helps narrow it down too.",
                ],
                ["Photomask defect inspection (AOI)", "Critical dimension (CD) measurement", "Registration / pattern position", "Mask defect repair", "Not sure — show all mask tools"],
            )

        if req.substrate == "Wafer" and (any(k in t for k in ["inspect", "checking"]) or "inspection" in (req.application or "").lower()) and not req.inspection_type and turn_count <= 2:
            return (
                True,
                ["Got it, you're working with wafers. Are you looking for optical pattern/contact-hole defect inspection, thin-film thickness mapping, or electrostatic (ESD) monitoring?"],
                ["Pattern / contact-hole defect AOI", "Thin-film thickness & wafer mapping", "Electrostatic charge (ESD) monitoring", "Not sure"],
            )

        # Case 2: Generic lithography request
        if any(k in t for k in ["lithography", "patterning"]) and not any(k in t for k in ["maskless", "mask aligner", "nanoimprint", "mask writer", "uv", "laser", "3 µm", "0.8 µm", "100 nm", "prototyping", "production"]) and turn_count <= 2:
            return (
                True,
                ["We cover a few different lithography approaches at HTL. Which direction fits your process best?"],
                ["Maskless direct-write lithography (R&D / rapid prototyping)", "UV Mask Aligner (4\"–12\" wafer contact/proximity)", "Nanoimprint lithography (down to ~100 nm)", "Industrial Photomask Writer", "Not sure"],
            )

        # Case 3: Generic metal 3D printing request
        if any(k in t for k in ["3d print", "additive"]) and not any(k in t for k in ["micro", "micron", "large", "repair", "tungsten", "lpbf", "ded", "electron", "job work"]) and turn_count <= 2:
            return (
                True,
                [
                    "Happy to help with metal additive manufacturing. What kind of part size and accuracy are you aiming for?",
                    "Also, are you looking to purchase a machine, or would contract job-work printing make more sense to start?",
                ],
                ["Micron-scale metal parts (20–30 µm features)", "Mid-size precision LPBF parts / alloy R&D", "Large aerospace/industrial parts or cladding repair (DED)", "Refractory metals / stress-free Electron Beam AM", "Job-work / contract printing service"],
            )

    # Case 4: Generic software / AI request without domain
    if pathway == "software" and not req.software_requirement and turn_count <= 2:
        return (
            True,
            ["Our software teams work across everything from embedded machine firmware to AI vision and factory integration. Which area is closest to what you need?"],
            ["Equipment control & embedded firmware", "HMI / Supervisory SCADA dashboard", "Image processing & machine vision", "AI/ML (defect classification / predictive maintenance)", "SECS/GEM & system integration", "Custom web / backend / cloud application", "Not sure"],
        )

    # Case 5: Generic "Not sure" or very short prompt (unless user named a specific HTL machine/brand/model)
    known_machine_tokens = [
        "lw405", "microtech", "dione", "gemini", "venus", "mercury", "pmars",
        "pictor", "sculptor", "draco", "crs400", "dl-1000", "dl1000", "polos",
        "beam", "palet", "ddb-701", "neoark", "nilt", "cni", "pegasus1416",
        "starkr6", "starkshr", "tekscend", "arradiance", "gemstar", "estion",
        "e-reticle", "e-wafer", "e-panel", "rpmi", "557xr", "222xr", "aconity",
        "calibur", "wayland", "spin150", "spin200", "spin300", "spin4000",
        "spin5000", "uc320", "uc330", "uc340", "uc360", "hp200", "hp350",
        "whs-v2", "fr-portable", "fr-pro", "fr-scanner", "mda-", "ma-400",
        "ma-600", "ma-800", "innovation in optics",
    ]
    mentions_specific_machine = any(tok in t for tok in known_machine_tokens)
    if not mentions_specific_machine and (pathway == "not_sure" or len(t.split()) <= 5) and not req.application and turn_count == 1:
        return (
            True,
            [
                "Of course — you don't need exact product names to start. Tell me a little about what you're trying to inspect, fabricate, automate, or build, and we'll figure it out together.",
            ],
            [
                "Semiconductor photomask or wafer inspection",
                "Lithography, deposition (ALD), or cleanroom wafer tools",
                "Metal 3D printing / micro-fabrication",
                "Equipment software, AI defect detection, or SECS/GEM",
                "Setting up a lab, mini-fab, or semiconductor strategy",
            ],
        )

    return False, [], []
