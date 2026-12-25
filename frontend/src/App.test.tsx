import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as apiClient from './api/client'
import { App } from './App'
import { useSessionStore } from './store/sessionStore'
import type { ReportResponse, SessionResult, TokenResponse } from './types/api'

vi.mock('./components/PlotlyZScoreHeatmap', () => ({
  PlotlyZScoreHeatmap: () => <div data-testid="plotly-heatmap">Heatmap mock</div>,
}))

vi.mock('./api/client', async () => {
  const actual = await vi.importActual<typeof import('./api/client')>('./api/client')
  return {
    ...actual,
    loginUser: vi.fn(),
    registerUser: vi.fn(),
    submitTyping: vi.fn(),
    submitMedia: vi.fn(),
    fetchReport: vi.fn(),
    deleteParticipant: vi.fn(),
  }
})

const sampleToken: TokenResponse = {
  access_token: 'jwt-test-token',
  token_type: 'bearer',
  user: { id: 1, email: 'tester@example.org', role: 'participant' },
}

const sampleReport: ReportResponse = {
  overall: 2.4,
  status: 'watch',
  modules_used: 1,
  explanation: [
    'text: watch. The biggest factor is hold median ms, higher than your usual. This is not a diagnosis.',
  ],
  history: [
    {
      module: 'text',
      version: '1.0.0',
      ts: 1700000000,
      features: { hold_median_ms: 140 },
      quality: { ok: true, reasons: [] },
      status: 'watch',
      z: { hold_median_ms: 2.4 },
      score: 2.4,
      persistent: ['hold_median_ms'],
      why: [
        {
          feature: 'hold_median_ms',
          value: 140,
          usual: 100,
          z: 2.4,
          points: 2.4,
          share_pct: 100,
        },
      ],
    },
  ],
}

const sampleTypingResult: SessionResult = {
  module: 'text',
  version: '1.0.0',
  features: { hold_median_ms: 100 },
  quality: { ok: true, reasons: [] },
  status: 'building baseline (1/5)',
  z: {},
  score: null,
  persistent: [],
  why: [],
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
    vi.mocked(apiClient.loginUser).mockResolvedValue(sampleToken)
    vi.mocked(apiClient.fetchReport).mockResolvedValue(sampleReport)
    vi.mocked(apiClient.submitTyping).mockResolvedValue(sampleTypingResult)
    vi.mocked(apiClient.deleteParticipant).mockResolvedValue({ deleted: 'P001' })
  })

  it('requires sign-in and consent before enabling capture and submits typing with JWT', async () => {
    const user = userEvent.setup()
    render(<App />)

    const speechBtn = screen.getByRole('button', { name: /record speech/i })
    const eyesBtn = screen.getByRole('button', { name: /record eyes/i })
    const typingBtn = screen.getByRole('button', { name: /analyse typing/i })

    expect(speechBtn).toBeDisabled()
    expect(eyesBtn).toBeDisabled()
    expect(typingBtn).toBeDisabled()

    await user.type(screen.getByLabelText(/email/i), 'tester@example.org')
    await user.type(screen.getByLabelText(/password/i), 'password123')
    await user.click(screen.getByRole('button', { name: /^sign in$/i }))

    expect(await screen.findByText('tester@example.org')).toBeInTheDocument()
    // Still disabled without consent
    expect(typingBtn).toBeDisabled()

    await user.click(screen.getByLabelText(/consent given/i))
    expect(speechBtn).toBeEnabled()
    expect(eyesBtn).toBeEnabled()
    expect(typingBtn).toBeEnabled()

    const textarea = screen.getByLabelText(/describe your day/i)
    await user.type(textarea, 'hello world')
    await user.click(typingBtn)

    await waitFor(() => {
      expect(apiClient.submitTyping).toHaveBeenCalledTimes(1)
    })
    expect(vi.mocked(apiClient.submitTyping).mock.calls[0][0].text).toBe('hello world')
    expect(vi.mocked(apiClient.submitTyping).mock.calls[0][1]).toBe('jwt-test-token')
  })

  it('renders results and attribution table on /results', async () => {
    useSessionStore.setState({ token: 'jwt-test-token', user: sampleToken.user })
    window.history.pushState({}, '', '/results')
    render(<App />)

    expect(await screen.findByText(/This is not a diagnosis\./i)).toBeInTheDocument()
    expect(screen.getAllByText('2.4').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText(/Persistent in 2 sessions:/i)).toBeInTheDocument()
    expect(screen.getByText('hold median ms')).toBeInTheDocument()
  })

  it('filters history and requires confirmation before deleting participant data', async () => {
    const user = userEvent.setup()
    useSessionStore.setState({ token: 'jwt-test-token', user: sampleToken.user })
    window.history.pushState({}, '', '/history')
    render(<App />)

    expect(await screen.findByTestId('plotly-heatmap')).toBeInTheDocument()
    expect(screen.getByText(/Sessions \(1\)/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^speech$/i }))
    expect(screen.getByText(/Sessions \(0\)/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /delete participant data/i }))
    expect(apiClient.deleteParticipant).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: /yes, delete all data/i }))
    await waitFor(() => {
      expect(apiClient.deleteParticipant).toHaveBeenCalledWith('P001', 'jwt-test-token')
    })
  })
})
