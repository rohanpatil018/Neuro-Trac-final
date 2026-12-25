import { create } from 'zustand'
import {
  deleteParticipant,
  extractErrorMessage,
  fetchReport,
  loginUser,
  registerUser,
  sendResearcherCode,
  verifyResearcherCode,
} from '../api/client'
import type { ReportResponse, Role, SessionResult, UserPublic } from '../types/api'

interface SessionState {
  token: string | null
  user: UserPublic | null
  participant: string
  consent: boolean
  report: ReportResponse | null
  lastResult: SessionResult | null
  loadingAuth: boolean
  loadingReport: boolean
  statusMessage: string | null
  errorMessage: string | null
  setSessionConfig: (patch: { participant?: string; consent?: boolean }) => void
  setFeedback: (statusMessage: string | null, errorMessage?: string | null) => void
  setLastResult: (result: SessionResult | null) => void
  login: (email: string, password: string) => Promise<boolean>
  register: (email: string, password: string, role?: Role) => Promise<boolean>
  requestResearcherCode: (email: string) => Promise<boolean>
  verifyAndRegisterResearcher: (email: string, password: string, code: string) => Promise<boolean>
  logout: () => void
  loadReport: (override?: { participant?: string }) => Promise<ReportResponse | null>
  removeParticipantData: () => Promise<boolean>
}

export const useSessionStore = create<SessionState>((set, get) => ({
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

  setSessionConfig: (patch) => set((state) => ({ ...state, ...patch })),

  setFeedback: (statusMessage, errorMessage = null) => set({ statusMessage, errorMessage }),

  setLastResult: (lastResult) => set({ lastResult }),

  login: async (email, password) => {
    set({ loadingAuth: true, errorMessage: null, statusMessage: null })
    try {
      const res = await loginUser(email, password)
      set({
        token: res.access_token,
        user: res.user,
        loadingAuth: false,
        statusMessage: `Signed in as ${res.user.email} (${res.user.role}).`,
      })
      return true
    } catch (err) {
      set({ loadingAuth: false, errorMessage: extractErrorMessage(err) })
      return false
    }
  },

  register: async (email, password, role = 'participant') => {
    set({ loadingAuth: true, errorMessage: null, statusMessage: null })
    try {
      const res = await registerUser(email, password, role)
      set({
        token: res.access_token,
        user: res.user,
        loadingAuth: false,
        statusMessage: `Account created for ${res.user.email} (${res.user.role}).`,
      })
      return true
    } catch (err) {
      set({ loadingAuth: false, errorMessage: extractErrorMessage(err) })
      return false
    }
  },

  requestResearcherCode: async (email) => {
    set({ loadingAuth: true, errorMessage: null, statusMessage: null })
    try {
      const res = await sendResearcherCode(email)
      set({ loadingAuth: false, statusMessage: res.message })
      return true
    } catch (err) {
      set({ loadingAuth: false, errorMessage: extractErrorMessage(err) })
      return false
    }
  },

  verifyAndRegisterResearcher: async (email, password, code) => {
    set({ loadingAuth: true, errorMessage: null, statusMessage: null })
    try {
      const res = await verifyResearcherCode(email, password, code)
      set({
        token: res.access_token,
        user: res.user,
        loadingAuth: false,
        statusMessage: `Researcher account verified for ${res.user.email}.`,
      })
      return true
    } catch (err) {
      set({ loadingAuth: false, errorMessage: extractErrorMessage(err) })
      return false
    }
  },

  logout: () =>
    set({
      token: null,
      user: null,
      consent: false,
      report: null,
      lastResult: null,
      statusMessage: 'Signed out.',
      errorMessage: null,
    }),

  loadReport: async (override) => {
    const token = get().token
    if (!token) {
      return null
    }
    const participant = (override?.participant ?? get().participant).trim()
    if (!participant) {
      set({ errorMessage: 'Participant ID is required', statusMessage: null })
      return null
    }
    set({ loadingReport: true, errorMessage: null })
    try {
      const report = await fetchReport(participant, token)
      set({ report, loadingReport: false })
      return report
    } catch (err) {
      set({ errorMessage: extractErrorMessage(err), loadingReport: false })
      return null
    }
  },

  removeParticipantData: async () => {
    const token = get().token
    if (!token) {
      set({ errorMessage: 'Sign in required.', statusMessage: null })
      return false
    }
    const participant = get().participant.trim()
    if (!participant) {
      set({ errorMessage: 'Participant ID is required', statusMessage: null })
      return false
    }
    set({ loadingReport: true, errorMessage: null, statusMessage: 'Deleting participant data…' })
    try {
      await deleteParticipant(participant, token)
      const report = await fetchReport(participant, token)
      set({
        report,
        lastResult: null,
        loadingReport: false,
        statusMessage: `Deleted all recorded data for ${participant}.`,
      })
      return true
    } catch (err) {
      set({
        loadingReport: false,
        statusMessage: null,
        errorMessage: extractErrorMessage(err),
      })
      return false
    }
  },
}))
