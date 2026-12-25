import { useEffect, useRef, useState } from 'react'
import { Keyboard } from 'lucide-react'
import { Link } from 'react-router-dom'
import { extractErrorMessage, submitTyping } from '../api/client'
import { BaselineProgressCard, MeasuredFeaturesGrid } from '../components/BaselineProgressCard'
import { useSessionStore } from '../store/sessionStore'
import type { SessionResult } from '../types/api'
import { getStatusBadgeClass } from '../utils/format'
import { countWords, KeystrokeRecorder } from '../utils/keystroke'
import { pickNextPrompt, type PromptItem } from '../utils/prompts'

export function TypingPage() {
  const { token, participant, consent, report, setFeedback, setLastResult, loadReport } =
    useSessionStore()
  const [busy, setBusy] = useState(false)
  const [typedText, setTypedText] = useState('')
  const [keyCount, setKeyCount] = useState(0)
  const [result, setResult] = useState<SessionResult | null>(null)
  const [prompt, setPrompt] = useState<PromptItem>(() => pickNextPrompt('text'))
  const recorderRef = useRef<KeystrokeRecorder>(new KeystrokeRecorder())
  const syncedLastPromptRef = useRef<string | null>(null)

  useEffect(() => {
    if (token && participant.trim()) {
      void loadReport()
    }
  }, [token, participant, loadReport])

  const wordCount = countWords(typedText)
  const moduleHistory = (report?.history ?? []).filter((item) => item.module === 'text')
  const lastSavedPromptId = moduleHistory.length > 0 ? moduleHistory[moduleHistory.length - 1].prompt_id ?? null : null

  useEffect(() => {
    if (lastSavedPromptId && syncedLastPromptRef.current !== lastSavedPromptId) {
      syncedLastPromptRef.current = lastSavedPromptId
      setPrompt((current) =>
        current.id === lastSavedPromptId ? pickNextPrompt('text', lastSavedPromptId) : current,
      )
    }
  }, [lastSavedPromptId])

  const canStart = Boolean(token) && Boolean(participant.trim()) && consent && !busy

  async function handleSubmit() {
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
    setFeedback('Analysing typing…')
    try {
      const keys = recorderRef.current.getKeys()
      const seconds = recorderRef.current.getElapsedSeconds()
      const data = await submitTyping(
        {
          participant: participant.trim(),
          consent,
          text: typedText,
          keys,
          seconds,
          prompt_id: activePrompt.id,
        },
        token,
      )
      setResult(data)
      setLastResult(data)
      setTypedText('')
      recorderRef.current.reset()
      setKeyCount(0)
      setPrompt(pickNextPrompt('text', activePrompt.id))
      syncedLastPromptRef.current = activePrompt.id
      setFeedback(`Typing: ${data.status}`)
      await loadReport()
    } catch (err) {
      setFeedback(null, extractErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  function handleClear() {
    setTypedText('')
    recorderRef.current.reset()
    setKeyCount(0)
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy-800">
              <Keyboard className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Typing Assessment</h2>
              <p className="mt-1 text-sm text-slate-600">
                Type at least 50 words and 200 key events. Pasting is disabled.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span
              className={`rounded-full border px-2.5 py-1 font-medium ${
                wordCount >= 50
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}
            >
              {wordCount} / 50 words
            </span>
            <span
              className={`rounded-full border px-2.5 py-1 font-medium ${
                keyCount >= 200
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}
            >
              {keyCount} / 200 keys
            </span>
          </div>
        </div>

        <div className="mt-4 rounded-lg border border-navy-200 bg-navy-50/60 px-4 py-3">
          <p className="text-xs font-medium tracking-wide text-navy-700 uppercase">
            Session prompt <span className="font-mono text-slate-500">({prompt.id})</span>
          </p>
          <p className="mt-1 text-base font-medium text-slate-900">{prompt.text}</p>
        </div>

        <textarea
          rows={6}
          value={typedText}
          aria-label="Describe your day, 50 words or more"
          placeholder={`${prompt.text} (50+ words)…`}
          onPaste={(e) => e.preventDefault()}
          onChange={(e) => setTypedText(e.target.value)}
          onKeyDown={(e) => {
            recorderRef.current.onKeyDown(e.code, performance.now(), e.repeat)
          }}
          onKeyUp={(e) => {
            recorderRef.current.onKeyUp(e.code, e.key, performance.now())
            setKeyCount(recorderRef.current.getKeys().length)
          }}
          className="mt-4 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy-700 focus:ring-2 focus:ring-navy-200 focus:outline-none"
        />

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!canStart}
            onClick={() => void handleSubmit()}
            className="min-h-[42px] rounded-lg bg-navy-900 px-5 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? 'Analysing…' : 'Analyse typing'}
          </button>
          <button
            type="button"
            onClick={handleClear}
            disabled={busy || (!typedText && keyCount === 0)}
            className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Clear
          </button>
          <Link to="/quality" className="text-sm font-medium text-navy-700 underline">
            View accepted & rejected log
          </Link>
        </div>

        {!consent && (
          <p className="mt-3 text-xs text-amber-800">
            Tick &ldquo;Consent given&rdquo; in the session bar above to submit typing data.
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

      <BaselineProgressCard module="text" items={moduleHistory} showFeatures />
    </div>
  )
}
