export interface ProductRecord {
  id: string;
  product_name: string;
  manufacturer: string;
  category: string;
  subcategory: string;
  description: string;
  application: string[];
  technology: string[];
  target_industry: string[];
  supported_materials: string[];
  supported_sizes: string[];
  technical_specifications: Record<string, string>;
  key_capabilities: string[];
  limitations: string[];
  integration_requirements: string[];
  software_capabilities: string[];
  automation_capabilities: string[];
  maintenance_information: string[];
  training_information: string[];
  source_url: string;
  source_title: string;
  image_urls: string[];
  documentation_urls: string[];
  last_verified: string;
  status: string;
}

export interface LimitationBreakdown {
  verified_capabilities: string[];
  inferred_suitability: string[];
  unknown_parameters: string[];
}

export interface ProductRecommendation {
  rank_label: "Best Match" | "Alternative" | "Complementary Capability";
  disclaimer_label: string;
  ai_relevance_estimate: number;
  product: ProductRecord;
  best_suited_for: string[];
  why_it_matches: string[];
  limitations: LimitationBreakdown;
  source_citation: string;
}

export interface CombinedSolution {
  title: string;
  summary: string;
  components: {
    layer: string;
    htl_offering: string;
    role_in_solution: string;
    source_url: string;
  }[];
  validation_note: string;
}

export interface ConsultingBrief {
  label: string;
  disclaimer: string;
  problem_understanding: string;
  current_state: string;
  key_challenges: string[];
  potential_technology_areas: string[];
  possible_approach: string[];
  information_required: string[];
  recommended_next_step: string;
}

export interface SoftwareArchitectureBrief {
  label: string;
  software_domain: string;
  understood_scope: string;
  recommended_htl_groups: string[];
  proposed_layers: {
    layer: string;
    htl_division: string;
    scope: string;
  }[];
  verified_technologies_from_htl: string[];
  pending_technical_inputs: string[];
  sdlc_note: string;
}

export interface ConfidenceStatus {
  level: string;
  requirement_understood: boolean;
  application_identified: boolean;
  key_parameters_pending: boolean;
  pending_parameter_names: string[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  structured_sections?: Record<string, any> | null;
  suggested_replies: string[];
  timestamp: string;
}

export interface ChatResponse {
  session_id: string;
  pathway: string;
  stage: string;
  assistant_message: ChatMessage;
  messages: ChatMessage[];
  requirement: Record<string, string>;
  confidence: ConfidenceStatus;
  recommendations: ProductRecommendation[];
  combined_solution?: CombinedSolution | null;
  consulting_brief?: ConsultingBrief | null;
  software_architecture?: SoftwareArchitectureBrief | null;
  comparison_table?: {
    products?: { id: string; product_name: string; source_url: string }[];
    rows: { parameter: string; values: string[] }[];
    disclaimer?: string;
    error?: string;
  } | null;
  retrieved_sources: { title: string; url: string; retrieval_date: string }[];
  no_match: boolean;
  handoff_ready: boolean;
  disclaimer: string;
}
