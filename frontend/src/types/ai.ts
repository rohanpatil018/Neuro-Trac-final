export interface ModelEvaluationMetrics {
  model_name: string
  experimental: true
  split_strategy: string
  auc: number | null
  sensitivity: number | null
  specificity: number | null
  f1: number | null
  sample_count: number | null
  person_count: number | null
  notes: string
}

export interface ShapContribution {
  feature: string
  value: number
  shap_value: number
  direction: 'increases' | 'decreases'
}

export interface RagCitation {
  source_file: string
  page: number
  excerpt: string
  score: number | null
}

export interface RagQueryRequest {
  question: string
  participant_id?: string
}

export interface RagQueryResponse {
  answer: string
  citations: RagCitation[]
  disclaimer: string
}

export interface ResearchReportSummary {
  participant_id: string
  generated_at: string
  overall_score: number | null
  status: string
  pdf_available: boolean
}
