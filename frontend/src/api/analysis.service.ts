import type { ModuleName, ReportResponse } from '../types/api'
import type { ModelEvaluationMetrics } from '../types/ai'
import type { ModalityAnalysisSummary, MultimodalAnalysisResult } from '../types/biomarkers'
import type { ServiceResult } from '../types/service'
import { unavailableResult } from './http'

const ALL_MODULES: ModuleName[] = ['speech', 'eyes', 'text']

export function deriveMultimodalAnalysis(
  participantId: string,
  report: ReportResponse,
): MultimodalAnalysisResult {
  const modalities: ModalityAnalysisSummary[] = []
  for (const mod of ALL_MODULES) {
    const items = report.history.filter((h) => h.module === mod)
    if (items.length === 0) continue
    const latest = items[items.length - 1]
    modalities.push({
      module: mod,
      version: latest.version,
      session_count: items.length,
      latest_score: latest.score,
      status: latest.status,
      quality: latest.quality,
      persistent: latest.persistent,
      features: latest.features,
      z: latest.z,
    })
  }
  const available = modalities.map((m) => m.module)
  return {
    participant_id: participantId,
    overall_score: report.overall,
    status: report.status,
    available_modules: available,
    missing_modules: ALL_MODULES.filter((m) => !available.includes(m)),
    modalities,
  }
}

export async function getModelEvaluationMetrics(): Promise<ServiceResult<ModelEvaluationMetrics[]>> {
  return unavailableResult(
    'Research ML classifier metrics are not yet available. Models must be trained with person-disjoint splits first.',
  )
}
