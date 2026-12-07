import { useEffect, useState } from 'react'
import { Navigate } from 'react-router'

const AUTH_ME_URL = 'http://localhost:3001/api/auth/me'

function ProtectedRoute({ allowedRoles = [], children }) {
  const [status, setStatus] = useState('checking')

  useEffect(() => {
    let active = true
    const token = localStorage.getItem('staff_token')

    if (!token) {
      setStatus('unauth')
      return
    }

    const checkSession = async () => {
      try {
        const res = await fetch(AUTH_ME_URL, {
          headers: { Authorization: `Bearer ${token}` },
        })

        if (!active) return
        if (!res.ok) {
          localStorage.removeItem('staff_token')
          setStatus('unauth')
          return
        }

        const data = await res.json()
        const userRole = data.user?.role

        if (allowedRoles.length > 0 && !allowedRoles.includes(userRole)) {
          setStatus('forbidden')
          return
        }

        setStatus('allowed')
      } catch {
        if (active) setStatus('unauth')
      }
    }

    checkSession()
    return () => {
      active = false
    }
  }, [allowedRoles])

  if (status === 'checking') {
    return (
      <main className="mx-auto max-w-4xl px-6 py-12 text-center text-sm text-[#665547]">
        Memeriksa akses halaman...
      </main>
    )
  }

  if (status === 'unauth') {
    return <Navigate to="/login-staff-seruputin" replace />
  }

  if (status === 'forbidden') {
    return <Navigate to="/" replace />
  }

  return children
}

export default ProtectedRoute