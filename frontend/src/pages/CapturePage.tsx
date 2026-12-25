import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { extractErrorMessage, submitMedia, submitTyping } from '../api/client'
import { useSessionStore } from '../store/sessionStore'
import { pickSupportedVideoMimeType, recordSpeechWav } from '../utils/audio'
import { getStatusBadgeClass, MODULE_LABELS } from '../utils/format'
import { countWords, KeystrokeRecorder } from '../utils/keystroke'

const RECORD_SECONDS = 30

export function CapturePage() {
  const {
    token,
    participant,
    consent,
    lastResult,
    setFeedback,
    setLastResult,
    loadReport,
  } = useSessionStore()

  const [busyModule, setBusyModule] = useState<'speech' | 'eyes' | 'text' | null>(null)
  const [countdown, setCountdown] = useState<number | null>(null)
  const [typedText, setTypedText] = useState('')
  const [keyCount, setKeyCount] = useState(0)
  const recorderRef = useRef<KeystrokeRecorder>(new KeystrokeRecorder())
  const videoRef = useRef<HTMLVideoElement | null>(null)

  const wordCount = countWords(typedText)
  const canStart = Boolean(token) && Boolean(participant.trim()) && consent && busyModule === null

  useEffect(() => {
    return () => {
      const video = videoRef.current
      if (video && video.srcObject instanceof MediaStream) {
        video.srcObject.getTracks().forEach((track) => track.stop())
      }
    }
  }, [])

  function guardReady(): boolean {
    if (!token) {
      setFeedback(null, 'Sign in first.')
      return false
    }
    if (!participant.trim()) {
      setFeedback(null, 'Participant ID is required.')
      return false
    }
    if (!consent) {
      setFeedback(null, 'Tick consent first.')
      return false
    }
    return true
  }

  async function handleSpeech() {
    if (!guardReady()) return
    setBusyModule('speech')
    setFeedback('Recording speech for 30 seconds…')
    try {
      const wavBuffer = await recordSpeechWav(RECORD_SECONDS, setCountdown)
      setCountdown(null)
      setFeedback('Analysing speech…')
      const result = await submitMedia('speech', participant.trim(), consent, wavBuffer, token)
      setLastResult(result)
      setFeedback(`${MODULE_LABELS[result.module]}: ${result.status}`)
      await loadReport()
    } catch (err) {
      setFeedback(null, extractErrorMessage(err))
    } finally {
      setCountdown(null)
      setBusyModule(null)
    }
  }

  async function handleEyes() {
    if (!guardReady()) return
    if (!navigator.mediaDevices?.getUserMedia) {
      setFeedback(null, 'Camera access is not available in this browser (HTTPS or localhost required).')
      return
    }
    setBusyModule('eyes')
    setFeedback('Recording eyes for 30 seconds…')
    let stream: MediaStream | null = null
    let timer: number | undefined
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: true })
      const video = videoRef.current
      if (video) {
        video.srcObject = stream
        video.hidden = false
        await video.play()
      }

      const mimeType = pickSupportedVideoMimeType()
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      const chunks: BlobPart[] = []
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data)
      }
      recorder.start()

      let remaining = RECORD_SECONDS
      setCountdown(remaining)
      await new Promise<void>((resolve) => {
        timer = window.setInterval(() => {
          remaining -= 1
          setCountdown(Math.max(0, remaining))
          if (remaining <= 0) {
            window.clearInterval(timer)
            resolve()
          }
        }, 1000)
      })

      await new Promise<void>((resolve) => {
        recorder.onstop = () => resolve()
        recorder.stop()
      })

      stream.getTracks().forEach((track) => track.stop())
      stream = null
      if (video) {
        video.srcObject = null
        video.hidden = true
      }

      setCountdown(null)
      setFeedback('Analysing eye video…')
      const blob = new Blob(chunks, { type: mimeType ?? 'video/webm' })
      const result = await submitMedia('eyes', participant.trim(), consent, blob, token)
      setLastResult(result)
      setFeedback(`${MODULE_LABELS[result.module]}: ${result.status}`)
      await loadReport()
    } catch (err) {
      setFeedback(null, extractErrorMessage(err))
    } finally {
      if (timer !== undefined) window.clearInterval(timer)
      stream?.getTracks().forEach((track) => track.stop())
      if (videoRef.current) {
        videoRef.current.srcObject = null
        videoRef.current.hidden = true
      }
      setCountdown(null)
      setBusyModule(null)
    }
  }

  async function handleTyping() {
    if (!guardReady()) return
    setBusyModule('text')
    setFeedback('Analysing typing…')
    try {
      const keys = recorderRef.current.getKeys()
      const seconds = recorderRef.current.getElapsedSeconds()
      const result = await submitTyping(
        {
          participant: participant.trim(),
          consent,
          text: typedText,
          keys,
          seconds,
        },
        token,
      )
      setLastResult(result)
      setTypedText('')
      recorderRef.current.reset()
      setKeyCount(0)
      setFeedback(`${MODULE_LABELS[result.module]}: ${result.status}`)
      await loadReport()
    } catch (err) {
      setFeedback(null, extractErrorMessage(err))
    } finally {
      setBusyModule(null)
    }
  }

  function resetTyping() {
    setTypedText('')
    recorderRef.current.reset()
    setKeyCount(0)
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 md:grid-cols-2">
        <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div>
            <h2 className="text-base font-semibold text-slate-900">1. Speech (30 s)</h2>
            <p className="mt-1 text-sm text-slate-600">
              Describe the room around you out loud in a quiet setting. Recorded as mono 16-bit PCM WAV.
            </p>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <button
              type="button"
              disabled={!canStart}
              onClick={() => void handleSpeech()}
              className="min-h-[40px] rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busyModule === 'speech'
                ? countdown !== null
                  ? `Recording… ${countdown}s`
                  : 'Analysing…'
                : 'Record speech'}
            </button>
          </div>
        </section>

        <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div>
            <h2 className="text-base font-semibold text-slate-900">2. Eyes (30 s)</h2>
            <p className="mt-1 text-sm text-slate-600">
              Face the camera in even lighting and look naturally ahead during the recording.
            </p>
            <video
              ref={videoRef}
              muted
              playsInline
              hidden
              className="mt-3 max-h-48 w-full rounded-lg border border-slate-200 bg-black object-cover"
            />
          </div>
          <div className="mt-4 flex items-center gap-3">
            <button
              type="button"
              disabled={!canStart}
              onClick={() => void handleEyes()}
              className="min-h-[40px] rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busyModule === 'eyes'
                ? countdown !== null
                  ? `Recording… ${countdown}s`
                  : 'Analysing…'
                : 'Record eyes'}
            </button>
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">3. Typing</h2>
            <p className="mt-1 text-sm text-slate-600">
              Describe your day (at least 50 words and 200 key events). Pasting is disabled.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span
              className={`rounded-full border px-2.5 py-1 font-medium ${
                wordCount >= 50
                  ? 'border-brand-200 bg-brand-50 text-brand-700'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}
            >
              {wordCount} / 50 words
            </span>
            <span
              className={`rounded-full border px-2.5 py-1 font-medium ${
                keyCount >= 200
                  ? 'border-brand-200 bg-brand-50 text-brand-700'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}
            >
              {keyCount} / 200 keys
            </span>
          </div>
        </div>

        <textarea
          rows={6}
          value={typedText}
          aria-label="Describe your day, 50 words or more"
          placeholder="Describe your day (50+ words)…"
          onPaste={(e) => e.preventDefault()}
          onChange={(e) => setTypedText(e.target.value)}
          onKeyDown={(e) => {
            recorderRef.current.onKeyDown(e.code, performance.now(), e.repeat)
          }}
          onKeyUp={(e) => {
            recorderRef.current.onKeyUp(e.code, e.key, performance.now())
            setKeyCount(recorderRef.current.getKeys().length)
          }}
          className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-200 focus:outline-none"
        />

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!canStart}
            onClick={() => void handleTyping()}
            className="min-h-[40px] rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busyModule === 'text' ? 'Analysing…' : 'Analyse typing'}
          </button>
          <button
            type="button"
            onClick={resetTyping}
            disabled={busyModule !== null || (!typedText && keyCount === 0)}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Clear
          </button>
        </div>
      </section>

      {lastResult && (
        <section className="rounded-xl border border-brand-200 bg-brand-50/40 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <h3 className="text-sm font-semibold text-slate-900">
                Latest submission: {MODULE_LABELS[lastResult.module]}
              </h3>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${getStatusBadgeClass(lastResult.status)}`}
              >
                {lastResult.status}
              </span>
            </div>
            <Link
              to="/results"
              className="text-sm font-medium text-brand-700 underline hover:text-brand-600"
            >
              View full results
            </Link>
          </div>
          {lastResult.score !== null && (
            <p className="mt-2 text-sm text-slate-700">
              Module score: <span className="font-semibold">{lastResult.score}</span>
              {lastResult.persistent.length > 0 && (
                <span className="ml-2 text-amber-800">
                  · Persistent in 2 sessions: {lastResult.persistent.join(', ')}
                </span>
              )}
            </p>
          )}
        </section>
      )}
    </div>
  )
}
