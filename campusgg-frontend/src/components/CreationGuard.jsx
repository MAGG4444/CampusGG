import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'

export default function CreationGuard() {
  const { isAuthenticated } = useAuth()
  const { pathname, search, hash, state } = useLocation()

  if (isAuthenticated) return <Outlet />

  return <Navigate replace to="/signin" state={{ from: { pathname, search, hash, state } }} />
}
