import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { ProtectedRoute } from './components/ProtectedRoute'
import { AuthPage } from './pages/AuthPage'
import { EyesPage } from './pages/EyesPage'
import { HistoryPage } from './pages/HistoryPage'
import { OverviewPage } from './pages/OverviewPage'
import { QualityPage } from './pages/QualityPage'
import { ResearcherPage } from './pages/ResearcherPage'
import { ResultsPage } from './pages/ResultsPage'
import { SpeechPage } from './pages/SpeechPage'
import { TypingPage } from './pages/TypingPage'

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<AuthPage initialMode="login" />} />
        <Route path="/register" element={<AuthPage initialMode="register" />} />

        <Route
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route index element={<OverviewPage />} />
          <Route path="speech" element={<SpeechPage />} />
          <Route path="eyes" element={<EyesPage />} />
          <Route path="typing" element={<TypingPage />} />
          <Route path="results" element={<ResultsPage />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="quality" element={<QualityPage />} />
          <Route
            path="researcher"
            element={
              <ProtectedRoute allowedRoles={['researcher']}>
                <ResearcherPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
