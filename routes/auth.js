import express from 'express'
import dummyUsers from '../src/data/users.json' with { type: 'json' }

const router = express.Router()

// Simpan token aktif -> data user aman (tanpa password)
const tokenSessions = new Map()

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const authHeader = req.headers.authorization || ''
    const token = authHeader.replace('Bearer ', '').trim()
    const session = tokenSessions.get(token)

    if (!token || !session) {
      return res.status(401).json({
        success: false,
        message: 'Harus login terlebih dahulu.',
      })
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(session.role)) {
      return res.status(403).json({
        success: false,
        message: 'Akun ini tidak memiliki akses ke halaman/aksi ini.',
      })
    }

    req.user = session
    return next()
  }
}

router.post('/api/login', (req, res) => {
  const { username, password } = req.body

  const foundUser = dummyUsers.find(
    (u) => u.username === username && u.password === password
  )

  if (!foundUser) {
    return res.status(401).json({
      success: false,
      message: 'Username atau password salah.',
    })
  }

  const safeUser = { ...foundUser }
  delete safeUser.password

  const token = `tok-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  tokenSessions.set(token, safeUser)

  return res.json({
    success: true,
    token,
    user: safeUser,
  })
})

// Dipakai ProtectedRoute untuk cek token & role user yang sedang login
router.get('/api/auth/me', requireRole(), (req, res) => {
  return res.json({
    success: true,
    user: req.user,
  })
})

export default router