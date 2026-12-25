import type { ModuleName, QualitySchema } from './api'

export interface SpeechBiomarkers {
  pause_ratio: number | null
  pitch_median_hz: number | null
  pitch_sd_hz: number | null
  loudness_variation: number | null
  // Planned Step 4 extensions (null until backend supports them)
  mfcc_summary: number[] | null
  jitter_pct: number | null
  shimmer_pct: number | null
  hnr_db: number | null
  speech_rate_wpm: number | null
  pause_duration_mean_ms: number | null
  transcript: string | null
}

export interface EyeBiomarkers {
  blink_rate_per_min: number | null
  blink_duration_ms: number | null
  eye_openness: number | null
  center_gaze_pct: number | null
  // Planned Step 4 extensions (null until backend supports them)
  gaze_direction: string | null
  fixation_duration_ms: number | null
  saccade_rate_per_sec: number | null
  saccade_amplitude_deg: number | null
  gaze_stability: number | null
}

export interface TextBiomarkers {
  hold_median_ms: number | null
  hold_sd_ms: number | null
  gap_median_ms: number | null
  gap_sd_ms: number | null
  keys_per_sec: number | null
  backspace_rate: number | null
  vocab_mattr: number | null
  words_per_sentence: number | null
  repeat_rate: number | null
  // Planned Step 4 extensions (null until backend supports them)
  ttr: number | null
  syntactic_depth_mean: number | null
  verb_noun_ratio: number | null
  content_word_ratio: number | null
}

export interface ModalityAnalysisSummary {
  module: ModuleName
  version: string
  session_count: number
  latest_score: number | null
  status: string
  quality: QualitySchema
  persistent: string[]
  features: Record<string, number | null>
  z: Record<string, number>
}

export interface BaselineFeatureSummary {
  feature: string
  usual: number | null
  latest: number | null
  z: number | null
  sessions_in_baseline: number
}

export interface BaselineSummary {
  participant_id: string
  module: ModuleName
  baseline_target: number
  sessions_completed: number
  features: BaselineFeatureSummary[]
}

export interface MultimodalAnalysisResult {
  participant_id: string
  overall_score: number | null
  status: string
  available_modules: ModuleName[]
  missing_modules: ModuleName[]
  modalities: ModalityAnalysisSummary[]
}
