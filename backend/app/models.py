from __future__ import annotations

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


class StructuredRequirement(BaseModel):
    customer_type: str = ""
    industry: str = ""
    application: str = ""
    problem_statement: str = ""
    process: str = ""
    material: str = ""
    substrate: str = ""
    wafer_size: str = ""
    mask_size: str = ""
    resolution: str = ""
    accuracy: str = ""
    throughput: str = ""
    inspection_type: str = ""
    defect_type: str = ""
    production_volume: str = ""
    environment: str = ""
    cleanroom_requirement: str = ""
    automation_requirement: str = ""
    software_requirement: str = ""
    integration_requirement: str = ""
    ai_requirement: str = ""
    budget_range: str = ""
    timeline: str = ""
    location: str = ""
    existing_equipment: str = ""
    expected_outcome: str = ""
    additional_constraints: str = ""


class ProductRecord(BaseModel):
    id: str
    product_name: str
    manufacturer: str = ""
    category: str
    subcategory: str = ""
    description: str = ""
    application: list[str] = Field(default_factory=list)
    technology: list[str] = Field(default_factory=list)
    target_industry: list[str] = Field(default_factory=list)
    supported_materials: list[str] = Field(default_factory=list)
    supported_sizes: list[str] = Field(default_factory=list)
    technical_specifications: dict[str, Any] = Field(default_factory=dict)
    key_capabilities: list[str] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)
    integration_requirements: list[str] = Field(default_factory=list)
    software_capabilities: list[str] = Field(default_factory=list)
    automation_capabilities: list[str] = Field(default_factory=list)
    maintenance_information: list[str] = Field(default_factory=list)
    training_information: list[str] = Field(default_factory=list)
    source_url: str = ""
    source_title: str = ""
    image_urls: list[str] = Field(default_factory=list)
    documentation_urls: list[str] = Field(default_factory=list)
    last_verified: str = ""
    status: str = "active"


class LimitationBreakdown(BaseModel):
    verified_capabilities: list[str] = Field(default_factory=list)
    inferred_suitability: list[str] = Field(default_factory=list)
    unknown_parameters: list[str] = Field(default_factory=list)


class ProductRecommendation(BaseModel):
    rank_label: Literal["Best Match", "Alternative", "Complementary Capability"] = "Best Match"
    disclaimer_label: str = "AI-generated preliminary recommendation"
    ai_relevance_estimate: float = 0.0
    product: ProductRecord
    best_suited_for: list[str] = Field(default_factory=list)
    why_it_matches: list[str] = Field(default_factory=list)
    limitations: LimitationBreakdown = Field(default_factory=LimitationBreakdown)
    source_citation: str = ""


class CombinedSolutionComponent(BaseModel):
    layer: str
    htl_offering: str
    role_in_solution: str
    source_url: str = ""


class CombinedSolution(BaseModel):
    title: str
    summary: str
    components: list[CombinedSolutionComponent] = Field(default_factory=list)
    validation_note: str = (
        "Combined architecture is an AI-generated preliminary concept requiring joint validation by HTL Co. India hardware and software engineering teams."
    )


class ConsultingBrief(BaseModel):
    label: str = "Preliminary AI-generated analysis"
    disclaimer: str = (
        "This preliminary AI-generated analysis is distinct from professional consulting and engineering advice from HTL Co. India Pvt. Ltd."
    )
    problem_understanding: str = ""
    current_state: str = ""
    key_challenges: list[str] = Field(default_factory=list)
    potential_technology_areas: list[str] = Field(default_factory=list)
    possible_approach: list[str] = Field(default_factory=list)
    information_required: list[str] = Field(default_factory=list)
    recommended_next_step: str = (
        "Connect with HTL Co. India's business and technical consulting team for formal feasibility assessment and solution architecture."
    )


class SoftwareArchitectureBrief(BaseModel):
    label: str = "Preliminary AI-generated software architecture"
    software_domain: str = ""
    understood_scope: str = ""
    recommended_htl_groups: list[str] = Field(default_factory=list)
    proposed_layers: list[dict[str, str]] = Field(default_factory=list)
    verified_technologies_from_htl: list[str] = Field(default_factory=list)
    pending_technical_inputs: list[str] = Field(default_factory=list)
    sdlc_note: str = "Executed under HTL India's ISO 9001:2015 software development lifecycle (Requirement Analysis, System Design, Development, QA, Deployment & Maintenance)."


class ConfidenceStatus(BaseModel):
    level: Literal[
        "Initial understanding",
        "Requirement partially defined",
        "Good requirement definition",
        "Requirement sufficiently defined for preliminary recommendation",
    ]
    requirement_understood: bool = True
    application_identified: bool = False
    key_parameters_pending: bool = True
    pending_parameter_names: list[str] = Field(default_factory=list)


class ChatMessage(BaseModel):
    id: str
    role: Literal["user", "assistant"]
    content: str
    structured_sections: Optional[dict[str, Any]] = None
    suggested_replies: list[str] = Field(default_factory=list)
    timestamp: str


class ChatRequest(BaseModel):
    session_id: Optional[str] = None
    message: str
    quick_start_pathway: Optional[str] = None


class ChatResponse(BaseModel):
    session_id: str
    pathway: str
    stage: str
    assistant_message: ChatMessage
    messages: list[ChatMessage]
    requirement: StructuredRequirement
    confidence: ConfidenceStatus
    recommendations: list[ProductRecommendation] = Field(default_factory=list)
    combined_solution: Optional[CombinedSolution] = None
    consulting_brief: Optional[ConsultingBrief] = None
    software_architecture: Optional[SoftwareArchitectureBrief] = None
    comparison_table: Optional[dict[str, Any]] = None
    retrieved_sources: list[dict[str, str]] = Field(default_factory=list)
    no_match: bool = False
    handoff_ready: bool = False
    disclaimer: str = (
        "AI-generated preliminary recommendation. For final technical validation, availability, pricing and solution selection, please connect with the HTL Co. India sales/technical team."
    )


class CompareRequest(BaseModel):
    product_ids: list[str] = Field(min_length=2, max_length=4)


class LeadCreate(BaseModel):
    session_id: Optional[str] = None
    name: str = ""
    company: str = ""
    job_title: str = ""
    email: str = ""
    phone: str = ""
    country: str = ""
    city: str = ""
    preferred_contact_method: str = "Email"
    requirement_type: str = ""
    budget_range: str = ""
    timeline: str = ""
    customer_questions: list[str] = Field(default_factory=list)
    send_email: bool = False


class CallRequestCreate(BaseModel):
    session_id: Optional[str] = None
    name: str
    company: str = ""
    email: str
    phone: str
    country: str = ""
    preferred_time: str = ""
    requirement_summary: str = ""


class FeedbackCreate(BaseModel):
    session_id: str
    message_id: Optional[str] = None
    helpful: bool
    missing_reason: str = ""
    comments: str = ""


class AdminLoginRequest(BaseModel):
    username: str
    password: str


class ProductUpdateRequest(BaseModel):
    product_name: Optional[str] = None
    manufacturer: Optional[str] = None
    category: Optional[str] = None
    subcategory: Optional[str] = None
    description: Optional[str] = None
    application: Optional[list[str]] = None
    key_capabilities: Optional[list[str]] = None
    limitations: Optional[list[str]] = None
    technical_specifications: Optional[dict[str, Any]] = None
    status: Optional[str] = None
