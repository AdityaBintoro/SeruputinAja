import express from 'express'
import bcrypt from 'bcrypt'
import 'dotenv/config'
import jwt from 'jsonwebtoken'
import { pool } from '../config/db.js'

const router = express.Router()

const JWT_SECRET = process.env.JWT_SECRET
if (!JWT_SECRET) {
  throw new Error('JWT_SECRET wajib diatur di environment variable.')
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const authHeader = req.headers.authorization || ''
    const [scheme, token] = authHeader.split(' ')

    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({
        success: false,
        message: 'Harus login terlebih dahulu.',
      })
    }

    let decoded
    try {
      decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] })
    } catch (err) {
      return res.status(401).json({
        success: false,
        message: err.name === 'TokenExpiredError' ? 'Token sudah kedaluwarsa.' : 'Token tidak valid.',
      })
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(decoded.role)) {
      return res.status(403).json({
        success: false,
        message: 'Akun ini tidak memiliki akses ke halaman/aksi ini.',
      })
    }

    req.user = decoded
    return next()
  }
}

router.post('/api/login', async (req, res) => {
  const rawUsername =
    typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : ''
  const rawPassword = typeof req.body?.password === 'string' ? req.body.password : ''

  if (!rawUsername || !rawPassword) {
    return res.status(400).json({
      success: false,
      message: 'Username dan password wajib diisi.',
    })
  }

  try {
    const result = await pool.query(
      'SELECT id, username, password, name, role, is_active FROM users WHERE username = $1 LIMIT 1',
      [rawUsername]
    )

    const foundUser = result.rows[0]
    if (!foundUser) {
      return res.status(401).json({
        success: false,
        message: 'Username atau password salah.',
      })
    }

    const isMatch = await bcrypt.compare(rawPassword, foundUser.password)
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Username atau password salah.',
      })
    }

    if (foundUser.is_active === false) {
      return res.status(403).json({
        success: false,
        message: 'Akun ini sudah dinonaktifkan. Hubungi admin.',
      })
    }

    const updateResult = await pool.query(
      `UPDATE users
       SET last_login_at = NOW(), updated_at = NOW()
       WHERE id = $1
       RETURNING last_login_at`,
      [foundUser.id]
    )

    const lastLoginAt = updateResult.rows[0]?.last_login_at ?? null

    const safeUser = {
      id: foundUser.id,
      username: foundUser.username,
      name: foundUser.name,
      role: foundUser.role,
      is_active: foundUser.is_active,
      last_login_at: lastLoginAt,
    }

    const token = jwt.sign(safeUser, JWT_SECRET, {
      algorithm: 'HS256',
      expiresIn: '12h',
    })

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