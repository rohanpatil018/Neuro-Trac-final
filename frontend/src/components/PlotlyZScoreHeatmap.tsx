import { useEffect, useRef, useState } from 'react'
import type { HistoryItem } from '../types/api'
import { formatFeatureName, MODULE_LABELS } from '../utils/format'

interface Props {
  items: HistoryItem[]
}

export function PlotlyZScoreHeatmap({ items }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const scoredItems = items.filter((item) => Object.keys(item.z).length > 0)

  useEffect(() => {
    if (!containerRef.current || scoredItems.length === 0) return
    let cancelled = false
    let cleanup: (() => void) | undefined

    import('plotly.js-dist-min')
      .then((mod) => {
        if (cancelled || !containerRef.current) return
        const Plotly = mod.default
        const features = Array.from(
          new Set(scoredItems.flatMap((item) => Object.keys(item.z))),
        ).sort()
        const xLabels = scoredItems.map(
          (item, idx) => `#${idx + 1} ${MODULE_LABELS[item.module]}`,
        )
        const yLabels = features.map((f) => formatFeatureName(f))
        const zMatrix = features.map((feature) =>
          scoredItems.map((item) => item.z[feature] ?? null),
        )

        const data = [
          {
            type: 'heatmap' as const,
            x: xLabels,
            y: yLabels,
            z: zMatrix,
            zmid: 0,
            zmin: -4,
            zmax: 4,
            colorscale: [
              [0, '#1d4ed8'],
              [0.5, '#f8fafc'],
              [1, '#be123c'],
            ] as [number, string][],
            hoverongaps: false,
            colorbar: { title: { text: 'z' } },
          },
        ]

        const layout = {
          margin: { l: 150, r: 20, t: 16, b: 60 },
          height: Math.max(240, features.length * 26 + 90),
          paper_bgcolor: 'transparent',
          plot_bgcolor: 'transparent',
          font: { size: 12, color: '#334155' },
        }

        const el = containerRef.current
        void Plotly.newPlot(el, data, layout, {
          responsive: true,
          displayModeBar: false,
        })
        cleanup = () => {
          Plotly.purge(el)
        }
      })
      .catch(() => {
        if (!cancelled) setLoadError('Unable to load interactive heatmap.')
      })

    return () => {
      cancelled = true
      cleanup?.()
    }
  }, [items])

  if (scoredItems.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        Z-score heatmap appears once a module has moved past its 5-session baseline.
      </p>
    )
  }

  if (loadError) {
    return <p className="text-sm text-rose-700">{loadError}</p>
  }

  return <div ref={containerRef} className="w-full" aria-label="Z-score heatmap across sessions" />
}
