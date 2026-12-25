import { useEffect, useRef, useState } from 'react'
import { Mic } from 'lucide-react'
import { Link } from 'react-router-dom'
import { extractErrorMessage, submitMedia } from '../api/client'
import { BaselineProgressCard, MeasuredFeaturesGrid } from '../components/BaselineProgressCard'
import { useSessionStore } from '../store/sessionStore'
import type { SessionResult } from '../types/api'
import { recordSpeechWav } from '../utils/audio'
import { getStatusBadgeClass } from '../utils/format'
import { pickNextPrompt, type PromptItem } from '../utils/prompts'

const RECORD_SECONDS = 20

export function SpeechPage() {
  const { token, participant, consent, report, setFeedback, setLastResult, loadReport } =
    useSessionStore()
  const [busy, setBusy] = useState(false)
  const [countdown, setCountdown] = useState<number | null>(null)
  const [result, setResult] = useState<SessionResult | null>(null)
  const [prompt, setPrompt] = useState<PromptItem>(() => pickNextPrompt('speech'))
  const syncedLastPromptRef = useRef<string | null>(null)

  useEffect(() => {
    if (token && participant.trim()) {
      void loadReport()
    }
  }, [token, participant, loadReport])

  const moduleHistory = (report?.history ?? []).filter((item) => item.module === 'speech')
  const lastSavedPromptId = moduleHistory.length > 0 ? moduleHistory[moduleHistory.length - 1].prompt_id ?? null : null

  useEffect(() => {
    if (lastSavedPromptId && syncedLastPromptRef.current !== lastSavedPromptId) {
      syncedLastPromptRef.current = lastSavedPromptId
      setPrompt((current) =>
        current.id === lastSavedPromptId ? pickNextPrompt('speech', lastSavedPromptId) : current,
      )
    }
  }, [lastSavedPromptId])

  const canStart = Boolean(token) && Boolean(participant.trim()) && consent && !busy

  async function handleRecord() {
    if (!participant.trim()) {
      setFeedback(null, 'Participant ID is required.')
      return
    }
    if (!consent) {
      setFeedback(null, 'Tick consent first.')
      return
    }
    const activePrompt = prompt
    setBusy(true)
    setFeedback(`Recording speech for ${RECORD_SECONDS} seconds…`)
    try {
      const wavBuffer = await recordSpeechWav(RECORD_SECONDS, setCountdown)
      setCountdown(null)
      setFeedback('Analysing speech…')
      const data = await submitMedia(
        'speech',
        participant.trim(),
        consent,
        wavBuffer,
        token,
        activePrompt.id,
      )
      setResult(data)
      setLastResult(data)
      setPrompt(pickNextPrompt('speech', activePrompt.id))
      syncedLastPromptRef.current = activePrompt.id
      setFeedback(`Speech: ${data.status}`)
      await loadReport()
    } catch (err) {
      setFeedback(null, extractErrorMessage(err))
    } finally {
      setCountdown(null)
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy-800">
            <Mic className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Speech Assessment (20 s)</h2>
            <p className="mt-1 text-sm text-slate-600">
              Speak naturally in a quiet room. Audio is captured as mono 16-bit PCM WAV.
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-lg border border-navy-200 bg-navy-50/60 px-4 py-3">
          <p className="text-xs font-medium tracking-wide text-navy-700 uppercase">
            Session prompt <span className="font-mono text-slate-500">({prompt.id})</span>
          </p>
          <p className="mt-1 text-base font-medium text-slate-900">{prompt.text}</p>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!canStart}
            onClick={() => void handleRecord()}
            className="min-h-[42px] rounded-lg bg-navy-900 px-5 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy
              ? countdown !== null
                ? `Recording… ${countdown}s`
                : 'Analysing…'
              : 'Record speech'}
          </button>
          <Link to="/quality" className="text-sm font-medium text-navy-700 underline">
            View accepted & rejected log
          </Link>
        </div>

        {!consent && (
          <p className="mt-3 text-xs text-amber-800">
            Tick &ldquo;Consent given&rdquo; in the session bar above to enable recording.
          </p>
        )}
      </section>

      {result && (
        <section className="rounded-xl border border-navy-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Latest submission (v{result.version})
            </h3>
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${getStatusBadgeClass(result.status)}`}>
              {result.status}
            </span>
          </div>
          <MeasuredFeaturesGrid features={result.features} z={result.z} />
        </section>
      )}

      <BaselineProgressCard module="speech" items={moduleHistory} showFeatures />
    </div>
  )
}
