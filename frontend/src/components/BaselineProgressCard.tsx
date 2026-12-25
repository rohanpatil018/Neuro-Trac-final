import type { HistoryItem, ModuleName } from '../types/api'
import { formatFeatureName, getStatusBadgeClass, MODULE_LABELS } from '../utils/format'

export const BASELINE_TARGET = 5

interface MeasuredFeaturesGridProps {
  features: Record<string, number | null>
  z?: Record<string, number>
}

export function MeasuredFeaturesGrid({ features, z = {} }: MeasuredFeaturesGridProps) {
  const entries = Object.entries(features)
  if (entries.length === 0) return null

  return (
    <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
      {entries.map(([key, value]) => (
        <div
          key={key}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
        >
          <p className="text-slate-500">{formatFeatureName(key)}</p>
          <p className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900">
            {value === null ? 'unavailable' : Number(value.toFixed(3))}
            {key in z && (
              <span className="ml-2 text-xs font-normal text-slate-500">z {z[key]}</span>
            )}
          </p>
        </div>
      ))}
    </div>
  )
}

interface BaselineProgressBarProps {
  module: ModuleName
  items: HistoryItem[]
  showFeatures?: boolean
}

export function BaselineProgressCard({
  module,
  items,
  showFeatures = true,
}: BaselineProgressBarProps) {
  const goodCount = items.filter((item) => item.quality.ok).length
  const progress = Math.min(goodCount, BASELINE_TARGET)
  const pct = Math.round((progress / BASELINE_TARGET) * 100)
  const isReady = goodCount >= BASELINE_TARGET
  const latest = items[items.length - 1]

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{MODULE_LABELS[module]} baseline</h3>
          <p className="text-xs text-slate-500">
            {isReady
              ? `Ready (${goodCount} accepted sessions recorded)`
              : `Building baseline: ${progress}/${BASELINE_TARGET} good sessions`}
          </p>
        </div>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
            latest
              ? getStatusBadgeClass(latest.status)
              : 'border-slate-200 bg-slate-100 text-slate-600'
          }`}
        >
          {progress}/{BASELINE_TARGET}
          {latest ? ` · ${latest.status}` : ''}
        </span>
      </div>

      <div
        className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100"
        role="progressbar"
        aria-label={`${MODULE_LABELS[module]} baseline progress`}
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={BASELINE_TARGET}
      >
        <div
          className={`h-full rounded-full transition-all ${
            isReady ? 'bg-emerald-600' : 'bg-navy-700'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>

      {showFeatures && latest && (
        <div className="mt-3">
          <p className="mb-2 text-xs font-medium text-slate-600">
            Latest measured features (v{latest.version})
          </p>
          <MeasuredFeaturesGrid features={latest.features} z={latest.z} />
        </div>
      )}
    </div>
  )
}
