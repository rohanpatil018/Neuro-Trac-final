import { Navigate, useLocation } from 'react-router-dom'
import { useSessionStore } from '../store/sessionStore'
import type { Role } from '../types/api'

interface ProtectedRouteProps {
  allowedRoles?: Role[]
  children: React.ReactNode
}

export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const { token, user } = useSessionStore()
  const location = useLocation()

  if (!token || !user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <section className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-900">
        <h2 className="text-base font-semibold">Access restricted</h2>
        <p className="mt-1">
          This page requires the <strong>{allowedRoles.join(' or ')}</strong> role. You are signed in as{' '}
          <strong>{user.role}</strong>.
        </p>
      </section>
    )
  }

  return <>{children}</>
}
