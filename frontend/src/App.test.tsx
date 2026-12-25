import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as apiClient from './api/client'
import { App } from './App'
import { useSessionStore } from './store/sessionStore'
import type {
  ExperimentalModelResponse,
  ParticipantsResponse,
  QualityReportResponse,
  ReportResponse,
  SessionResult,
  TokenResponse,
} from './types/api'

vi.mock('./components/PlotlyZScoreHeatmap', () => ({
  PlotlyZScoreHeatmap: () => <div data-testid="plotly-heatmap">Heatmap mock</div>,
}))

vi.mock('./api/client', async () => {
  const actual = await vi.importActual<typeof import('./api/client')>('./api/client')
  return {
    ...actual,
    loginUser: vi.fn(),
    registerUser: vi.fn(),
    sendResearcherCode: vi.fn(),
    verifyResearcherCode: vi.fn(),
    submitTyping: vi.fn(),
    submitMedia: vi.fn(),
    fetchReport: vi.fn(),
    fetchQualityReport: vi.fn(),
    fetchParticipants: vi.fn(),
    fetchExperimentalPrediction: vi.fn(),
    downloadReportPdf: vi.fn(),
    deleteParticipant: vi.fn(),
  }
})

const participantToken: TokenResponse = {
  access_token: 'jwt-participant',
  token_type: 'bearer',
  user: { id: 1, email: 'tester@example.org', role: 'participant' },
}

const researcherToken: TokenResponse = {
  access_token: 'jwt-researcher',
  token_type: 'bearer',
  user: { id: 2, email: 'doc@example.org', role: 'researcher' },
}

const buildingReport: ReportResponse = {
  overall: null,
  status: 'building baseline',
  modules_used: 0,
  explanation: ['text: building baseline (2/5).'],
  history: [
    {
      module: 'text',
      version: '1.0.0',
      ts: 1700000000,
      features: { hold_median_ms: 112.5, vocab_mattr: 0.84 },
      quality: { ok: true, reasons: [] },
      status: 'building baseline (1/5)',
      z: {},
      score: null,
      persistent: [],
      why: [],
      prompt_id: 'typing_day',
    },
    {
      module: 'text',
      version: '1.0.0',
      ts: 1700000060,
      features: { hold_median_ms: 118.2, vocab_mattr: 0.82 },
      quality: { ok: true, reasons: [] },
      status: 'building baseline (2/5)',
      z: {},
      score: null,
      persistent: [],
      why: [],
      prompt_id: 'typing_home',
    },
  ],
}

const sampleTypingResult: SessionResult = {
  module: 'text',
  version: '1.0.0',
  features: { hold_median_ms: 121.0 },
  quality: { ok: true, reasons: [] },
  status: 'building baseline (3/5)',
  z: {},
  score: null,
  persistent: [],
  why: [],
}

const sampleQuality: QualityReportResponse = {
  participant: 'P001',
  total: 2,
  accepted: 1,
  rejected: 1,
  items: [
    {
      id: 2,
      pid: 'P001',
      module: 'eyes',
      version: '1.0.0',
      ts: 1700000100,
      ok: false,
      reasons: ['Only 12% usable frames; improve light and face the camera'],
    },
    {
      id: 1,
      pid: 'P001',
      module: 'text',
      version: '1.0.0',
      ts: 1700000000,
      ok: true,
      reasons: [],
    },
  ],
}

const sampleParticipants: ParticipantsResponse = {
  participants: [
    {
      participant_id: 'P009',
      session_count: 6,
      accepted_count: 6,
      rejected_count: 1,
      modules_present: ['speech', 'text'],
      latest_ts: 1700000200,
      latest_prompt_id: 'speech_room',
    },
  ],
}

const sampleExperimental: ExperimentalModelResponse = {
  available: true,
  experimental: true,
  label: 'experimental',
  status: 'experimental',
  reason: null,
  model_name: 'LogisticRegression',
  probability: 0.62,
  shap: [
    { feature: 'hold_median_ms', value: 120, shap_value: 0.31, direction: 'increases' },
  ],
  note: 'Experimental research classifier output only.',
}

describe('NeuroTrace frontend', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.history.pushState({}, '', '/')
    useSessionStore.setState({
      token: null,
      user: null,
      participant: 'P001',
      consent: false,
      report: null,
      lastResult: null,
      loadingAuth: false,
      loadingReport: false,
      statusMessage: null,
      errorMessage: null,
    })
    vi.mocked(apiClient.loginUser).mockResolvedValue(participantToken)
    vi.mocked(apiClient.sendResearcherCode).mockResolvedValue({
      message: 'If this email is approved for researcher access, a 6-digit verification code has been sent.',
    })
    vi.mocked(apiClient.verifyResearcherCode).mockResolvedValue(researcherToken)
    vi.mocked(apiClient.fetchReport).mockResolvedValue(buildingReport)
    vi.mocked(apiClient.fetchQualityReport).mockResolvedValue(sampleQuality)
    vi.mocked(apiClient.fetchParticipants).mockResolvedValue(sampleParticipants)
    vi.mocked(apiClient.fetchExperimentalPrediction).mockResolvedValue(sampleExperimental)
    vi.mocked(apiClient.downloadReportPdf).mockResolvedValue()
    vi.mocked(apiClient.submitTyping).mockResolvedValue(sampleTypingResult)
    vi.mocked(apiClient.deleteParticipant).mockResolvedValue({ deleted: 'P001' })
  })

  it('redirects unauthenticated users to /login and shows email OTP only for researcher role', async () => {
    const user = userEvent.setup()
    render(<App />)

    expect(await screen.findAllByRole('button', { name: /^sign in$/i })).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: /^register$/i }))
    expect(screen.queryByRole('button', { name: /send code/i })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/invite code/i)).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText(/account role/i), 'researcher')
    expect(screen.getByRole('button', { name: /send code/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/6-digit verification code/i)).toBeInTheDocument()
    expect(screen.queryByLabelText(/invite code/i)).not.toBeInTheDocument()

    await user.type(screen.getByLabelText(/email/i), 'doc@example.org')
    await user.click(screen.getByRole('button', { name: /send code/i }))
    await waitFor(() => {
      expect(apiClient.sendResearcherCode).toHaveBeenCalledWith('doc@example.org')
    })

    await user.selectOptions(screen.getByLabelText(/account role/i), 'participant')
    expect(screen.queryByRole('button', { name: /send code/i })).not.toBeInTheDocument()
  })

  it('shows baseline progress (2/5) and measured features while building, and submits typing', async () => {
    const user = userEvent.setup()
    useSessionStore.setState({ token: 'jwt-participant', user: participantToken.user })
    window.history.pushState({}, '', '/typing')
    render(<App />)

    expect(await screen.findByText(/Building baseline: 2\/5/i)).toBeInTheDocument()
    expect(screen.getByText('118.2')).toBeInTheDocument()

    const submitBtn = screen.getByRole('button', { name: /analyse typing/i })
    expect(submitBtn).toBeDisabled()

    await user.click(screen.getByLabelText(/consent given/i))
    expect(submitBtn).toBeEnabled()
    await user.type(screen.getByLabelText(/describe your day/i), 'hello world')
    await user.click(submitBtn)

    await waitFor(() => {
      expect(apiClient.submitTyping).toHaveBeenCalledTimes(1)
    })
    expect(vi.mocked(apiClient.submitTyping).mock.calls[0][0].prompt_id).toMatch(/^typing_/)
    expect(vi.mocked(apiClient.submitTyping).mock.calls[0][0].prompt_id).not.toBe('typing_home')
    expect(vi.mocked(apiClient.submitTyping).mock.calls[0][1]).toBe('jwt-participant')
  })

  it('renders dedicated Speech (20 s) and Eyes (30 s, centre dot) pages with prompts', async () => {
    useSessionStore.setState({ token: 'jwt-participant', user: participantToken.user })
    window.history.pushState({}, '', '/speech')
    const { unmount } = render(<App />)
    expect(await screen.findByRole('heading', { name: /speech assessment \(20 s\)/i })).toBeInTheDocument()
    expect(screen.getByText(/session prompt/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /record speech/i })).toBeDisabled()
    unmount()

    window.history.pushState({}, '', '/eyes')
    render(<App />)
    expect(await screen.findByRole('heading', { name: /eye movement assessment \(30 s\)/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/centre fixation dot/i)).toBeInTheDocument()
    expect(screen.getByText(/eyes_center_dot/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /record eyes/i })).toBeDisabled()
  })

  it('renders Data Quality accepted/rejected counts and reasons', async () => {
    const user = userEvent.setup()
    useSessionStore.setState({ token: 'jwt-participant', user: participantToken.user })
    window.history.pushState({}, '', '/quality')
    render(<App />)

    expect(
      await screen.findByText(/Only 12% usable frames; improve light and face the camera/i),
    ).toBeInTheDocument()
    expect(screen.getByText(/Rejected recordings are never saved/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^accepted$/i }))
    expect(
      screen.queryByText(/Only 12% usable frames; improve light and face the camera/i),
    ).not.toBeInTheDocument()
  })

  it('blocks participant from /researcher and lets researcher pick a participant', async () => {
    const user = userEvent.setup()
    useSessionStore.setState({ token: 'jwt-participant', user: participantToken.user })
    window.history.pushState({}, '', '/researcher')
    const { unmount } = render(<App />)
    expect(await screen.findByText(/access restricted/i)).toBeInTheDocument()
    unmount()

    useSessionStore.setState({ token: researcherToken.access_token, user: researcherToken.user })
    window.history.pushState({}, '', '/researcher')
    render(<App />)

    expect(await screen.findByText('P009')).toBeInTheDocument()
    expect(screen.getByText('speech_room')).toBeInTheDocument()
    expect(screen.getByText('62.0%')).toBeInTheDocument()
    expect(screen.getByText('+0.31')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^results$/i }))
    await waitFor(() => {
      expect(useSessionStore.getState().participant).toBe('P009')
    })
  })

  it('shows not available when no experimental model exists and downloads PDF on /results', async () => {
    const user = userEvent.setup()
    vi.mocked(apiClient.fetchExperimentalPrediction).mockResolvedValueOnce({
      available: false,
      experimental: true,
      label: 'experimental',
      status: 'not available',
      reason: 'not available: no trained keystroke model found',
      model_name: null,
      probability: null,
      shap: [],
      note: 'Experimental only.',
    })
    useSessionStore.setState({ token: researcherToken.access_token, user: researcherToken.user })
    window.history.pushState({}, '', '/researcher')
    const { unmount } = render(<App />)
    expect(await screen.findByText(/^not available$/i)).toBeInTheDocument()
    unmount()

    window.history.pushState({}, '', '/results')
    render(<App />)
    await user.click(await screen.findByRole('button', { name: /download pdf/i }))
    await waitFor(() => {
      expect(apiClient.downloadReportPdf).toHaveBeenCalledWith('P001', researcherToken.access_token)
    })
  })

  it('filters history and requires confirmation before deleting participant data', async () => {
    const user = userEvent.setup()
    useSessionStore.setState({ token: 'jwt-participant', user: participantToken.user })
    window.history.pushState({}, '', '/history')
    render(<App />)

    expect(await screen.findByText(/Sessions \(2\)/i)).toBeInTheDocument()
    expect(screen.getByText('typing_day')).toBeInTheDocument()
    expect(screen.getByText('typing_home')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^speech$/i }))
    expect(screen.getByText(/Sessions \(0\)/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /delete participant data/i }))
    expect(apiClient.deleteParticipant).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: /yes, delete all data/i }))
    await waitFor(() => {
      expect(apiClient.deleteParticipant).toHaveBeenCalledWith('P001', 'jwt-participant')
    })
  })
})
