import type {
  DeleteResponse,
  ExperimentalModelResponse,
  ParticipantsResponse,
  QualityReportResponse,
  ReportResponse,
  Role,
  SessionResult,
  TokenResponse,
  TypingPayload,
  UserPublic,
} from '../types/api'
import {
  getMe,
  login,
  register,
  sendResearcherCode as sendCode,
  verifyResearcherCode as verifyCode,
} from './auth.service'
import { submitEyes } from './eyes.service'
import { http } from './http'
import { deleteParticipant as removeParticipant } from './participants.service'
import { fetchReport as getReport } from './reports.service'
import { submitSpeech } from './speech.service'
import { submitText } from './text.service'

export { extractErrorMessage } from './http'

/**
 * Compatibility facade preserving the Phase 2/3 client API for existing pages and tests.
 */
export async function registerUser(
  email: string,
  password: string,
  role: Role = 'participant',
): Promise<TokenResponse> {
  return register({
    email,
    password,
    role: role === 'admin' ? 'participant' : role,
  })
}

export async function sendResearcherCode(email: string): Promise<{ message: string }> {
  return sendCode(email)
}

export async function verifyResearcherCode(
  email: string,
  password: string,
  code: string,
): Promise<TokenResponse> {
  return verifyCode({ email, password, code })
}

export async function loginUser(email: string, password: string): Promise<TokenResponse> {
  return login({ email, password })
}

export async function fetchCurrentUser(token: string): Promise<UserPublic> {
  return getMe(token)
}

export async function submitTyping(payload: TypingPayload, token: string | null): Promise<SessionResult> {
  return submitText(payload, token)
}

export async function submitMedia(
  module: 'speech' | 'eyes',
  participant: string,
  consent: boolean,
  body: ArrayBuffer | Blob,
  token: string | null,
  promptId?: string | null,
): Promise<SessionResult> {
  if (module === 'speech') {
    if (body instanceof Blob) {
      return submitSpeech(participant, consent, await body.arrayBuffer(), token, promptId)
    }
    return submitSpeech(participant, consent, body, token, promptId)
  }
  const blob = body instanceof Blob ? body : new Blob([body], { type: 'video/webm' })
  return submitEyes(participant, consent, blob, token, promptId)
}

export async function fetchReport(participant: string, token: string | null): Promise<ReportResponse> {
  return getReport(participant, token)
}

export async function deleteParticipant(
  participant: string,
  token: string | null,
): Promise<DeleteResponse> {
  return removeParticipant(participant, token)
}

export async function fetchQualityReport(
  participant: string,
  token: string | null,
): Promise<QualityReportResponse> {
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined
  const { data } = await http.get<QualityReportResponse>(
    `/api/quality/${encodeURIComponent(participant)}`,
    { headers },
  )
  return data
}

export async function fetchParticipants(token: string | null): Promise<ParticipantsResponse> {
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined
  const { data } = await http.get<ParticipantsResponse>('/api/participants', { headers })
  return data
}

export async function fetchExperimentalPrediction(
  participant: string,
  token: string | null,
): Promise<ExperimentalModelResponse> {
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined
  const { data } = await http.get<ExperimentalModelResponse>(
    `/api/researcher/experimental/${encodeURIComponent(participant)}`,
    { headers },
  )
  return data
}

export async function downloadReportPdf(participant: string, token: string | null): Promise<void> {
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined
  const response = await http.get<Blob>(`/api/report/${encodeURIComponent(participant)}/pdf`, {
    headers,
    responseType: 'blob',
  })
  const url = URL.createObjectURL(response.data)
  const link = document.createElement('a')
  link.href = url
  link.download = `neurotrace_${participant.replace(/[^A-Za-z0-9_-]/g, '_') || 'participant'}.pdf`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
