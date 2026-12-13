import express from 'express'
import bcrypt from 'bcrypt'
import { pool } from '../config/db.js' // sesuaikan path db.js kamu

const router = express.Router()

const tokenSessions = new Map()

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const authHeader = req.headers.authorization || ''
    const token = authHeader.replace(/^Bearer\s+/i, '').trim()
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

router.post('/api/login', async (req, res) => {
  const { username, password } = req.body

  if (!username || !password) {
    return res.status(400).json({
      success: false,
      message: 'Username dan password wajib diisi.',
    })
  }

  try {
    const result = await pool.query(
      'SELECT id, username, password, name, role FROM users WHERE username = $1 LIMIT 1',
      [String(username).trim()]
    )

    const foundUser = result.rows[0]
    if (!foundUser) {
      return res.status(401).json({
        success: false,
        message: 'Username atau password salah.',
      })
    }

    const isMatch = await bcrypt.compare(String(password), foundUser.password)
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Username atau password salah.',
      })
    }

    const safeUser = {
      id: foundUser.id,
      username: foundUser.username,
      name: foundUser.name,
      role: foundUser.role,
    }

    const token = `tok-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    tokenSessions.set(token, safeUser)

    return res.json({
      success: true,
      token,
      user: safeUser,
    })
  } catch (err) {
    console.error('Error saat login:', err)
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan pada server saat login.',
    })
  }
})


router.get('/api/auth/me', requireRole(), (req, res) => {
  return res.json({
    success: true,
    user: req.user,
  })
})

export default router