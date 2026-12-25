import { useEffect, useRef, useState } from 'react'
import { Eye } from 'lucide-react'
import { Link } from 'react-router-dom'
import { extractErrorMessage, submitMedia } from '../api/client'
import { BaselineProgressCard, MeasuredFeaturesGrid } from '../components/BaselineProgressCard'
import { useSessionStore } from '../store/sessionStore'
import type { SessionResult } from '../types/api'
import { pickSupportedVideoMimeType } from '../utils/audio'
import { getStatusBadgeClass } from '../utils/format'
import { EYES_PROMPT } from '../utils/prompts'

const RECORD_SECONDS = 30

export function EyesPage() {
  const { token, participant, consent, report, setFeedback, setLastResult, loadReport } =
    useSessionStore()
  const [busy, setBusy] = useState(false)
  const [countdown, setCountdown] = useState<number | null>(null)
  const [result, setResult] = useState<SessionResult | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  useEffect(() => {
    if (token && participant.trim()) {
      void loadReport()
    }
  }, [token, participant, loadReport])

  useEffect(() => {
    return () => {
      const video = videoRef.current
      if (video && video.srcObject instanceof MediaStream) {
        video.srcObject.getTracks().forEach((track) => track.stop())
      }
    }
  }, [])

  const moduleHistory = (report?.history ?? []).filter((item) => item.module === 'eyes')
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
    if (!navigator.mediaDevices?.getUserMedia) {
      setFeedback(null, 'Camera access is not available in this browser (HTTPS or localhost required).')
      return
    }

    setBusy(true)
    setFeedback(`Recording eyes for ${RECORD_SECONDS} seconds…`)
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
      const data = await submitMedia(
        'eyes',
        participant.trim(),
        consent,
        blob,
        token,
        EYES_PROMPT.id,
      )
      setResult(data)
      setLastResult(data)
      setFeedback(`Eyes: ${data.status}`)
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
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy-800">
            <Eye className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Eye Movement Assessment (30 s)</h2>
            <p className="mt-1 text-sm text-slate-600">
              Face the camera in even lighting. At least 60% of frames must pass quality checks.
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-lg border border-navy-200 bg-navy-50/60 px-4 py-3">
          <p className="text-xs font-medium tracking-wide text-navy-700 uppercase">
            Task prompt <span className="font-mono text-slate-500">({EYES_PROMPT.id})</span>
          </p>
          <p className="mt-1 text-base font-medium text-slate-900">{EYES_PROMPT.text}</p>
        </div>

        <div className="relative mt-4 flex h-44 w-full max-w-md items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-950">
          <video
            ref={videoRef}
            muted
            playsInline
            hidden
            className="h-full w-full object-cover"
          />
          <div
            aria-label="Centre fixation dot"
            className="pointer-events-none absolute h-4 w-4 rounded-full bg-rose-500 ring-4 ring-white/80"
          />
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
              : 'Record eyes'}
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

      <BaselineProgressCard module="eyes" items={moduleHistory} showFeatures />
    </div>
  )
}
