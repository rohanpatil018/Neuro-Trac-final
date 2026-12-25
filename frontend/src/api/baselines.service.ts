import type { ModuleName, ReportResponse } from '../types/api'
import type { BaselineSummary } from '../types/biomarkers'

const BASELINE_TARGET = 5
const ALL_MODULES: ModuleName[] = ['speech', 'eyes', 'text']

export function deriveBaselineSummaries(
  participantId: string,
  report: ReportResponse,
): BaselineSummary[] {
  return ALL_MODULES.map((module) => {
    const items = report.history.filter((h) => h.module === module && h.quality.ok)
    const latest = items[items.length - 1]
    const features = latest
      ? latest.why.map((w) => ({
          feature: w.feature,
          usual: w.usual,
          latest: w.value,
          z: w.z,
          sessions_in_baseline: Math.min(items.length, BASELINE_TARGET),
        }))
      : []
    return {
      participant_id: participantId,
      module,
      baseline_target: BASELINE_TARGET,
      sessions_completed: items.length,
      features,
    }
  })
}
