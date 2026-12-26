import express from 'express'
import bcrypt from 'bcrypt'
import 'dotenv/config'
import { pool } from '../config/db.js'
import { requireRole } from './auth.js'

const router = express.Router()

const USERNAME_REGEX = /^[a-z0-9]{3,30}$/

async function generateNextStaffUsername(client) {
    const result = await client.query(
        `SELECT COALESCE(
       MAX(CAST(SUBSTRING(username FROM 4) AS INTEGER)),
       0
     ) + 1 AS next_num
     FROM users
     WHERE username ~ '^stf[0-9]+$'`
    )
    const nextNum = Number(result.rows[0]?.next_num) || 1
    return `stf${String(nextNum).padStart(3, '0')}`
}

router.get('/api/users', requireRole('admin'), async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT id, username, name, role, is_active, last_login_at, created_at, updated_at
       FROM users
       ORDER BY id ASC`
        )
        return res.json({ success: true, data: result.rows })
    } catch (err) {
        console.error('Gagal mengambil daftar pengguna:', err)
        return res.status(500).json({
            success: false,
            message: 'Gagal memuat daftar pengguna.',
        })
    }
})

router.post('/api/users', requireRole('admin'), async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : ''
    const rawUsername =
        typeof req.body?.username === 'string'
            ? req.body.username.trim().toLowerCase()
            : typeof req.body?.email === 'string'
                ? req.body.email.trim().toLowerCase()
                : ''
    const password = typeof req.body?.password === 'string' ? req.body.password : ''
    const role = req.body?.role

    if (!name || !password || !['admin', 'staff'].includes(role)) {
        return res.status(400).json({
            success: false,
            message: 'Nama, password, dan role (admin/staff) wajib diisi.',
        })
    }

    if (rawUsername && !USERNAME_REGEX.test(rawUsername)) {
        return res.status(400).json({
            success: false,
            message: 'Username hanya boleh huruf kecil dan angka (3-30 karakter, tanpa garis bawah).',
        })
    }

    if (role === 'admin' && !rawUsername) {
        return res.status(400).json({
            success: false,
            message: 'Username admin wajib diisi.',
        })
    }

    const client = await pool.connect()
    try {
        const hashedPassword = await bcrypt.hash(password, 10)
        const maxAttempts = rawUsername ? 1 : 5

        for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
            await client.query('BEGIN')
            try {
                const finalUsername = rawUsername || (await generateNextStaffUsername(client))
                const insertResult = await client.query(
                    `INSERT INTO users (username, password, name, role, is_active, created_at, updated_at)
           VALUES ($1, $2, $3, $4, true, NOW(), NOW())
           RETURNING id, username, name, role, is_active, last_login_at, created_at, updated_at`,
                    [finalUsername, hashedPassword, name, role]
                )
                await client.query('COMMIT')
                return res.status(201).json({ success: true, data: insertResult.rows[0] })
            } catch (err) {
                await client.query('ROLLBACK')
                if (err?.code === '23505') {
                    if (rawUsername) {
                        return res.status(409).json({
                            success: false,
                            message: 'Username sudah digunakan.',
                        })
                    }
                    continue
                }
                throw err
            }
        }

        return res.status(409).json({
            success: false,
            message: 'Gagal membuat username staf otomatis, silakan coba lagi.',
        })
    } catch (err) {
        console.error('Gagal menambah pengguna:', err)
        return res.status(500).json({
            success: false,
            message: 'Gagal menambah pengguna.',
        })
    } finally {
        client.release()
    }
})

router.patch('/api/users/:id', requireRole('admin'), async (req, res) => {
    const id = Number(req.params.id)
    if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ success: false, message: 'ID pengguna tidak valid.' })
    }

    const updates = []
    const values = []

    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
        values.push(req.body.name.trim())
        updates.push(`name = $${values.length}`)
    }

    if (req.body?.role !== undefined) {
        if (!['admin', 'staff'].includes(req.body.role)) {
            return res.status(400).json({ success: false, message: 'Role tidak valid.' })
        }
        values.push(req.body.role)
        updates.push(`role = $${values.length}`)
    }

    if (req.body?.is_active !== undefined) {
        if (typeof req.body.is_active !== 'boolean') {
            return res.status(400).json({ success: false, message: 'Status is_active harus boolean.' })
        }
        if (String(req.user.id) === String(id) && req.body.is_active === false) {
            return res.status(400).json({
                success: false,
                message: 'Akun yang sedang digunakan tidak dapat dinonaktifkan.',
            })
        }
        values.push(req.body.is_active)
        updates.push(`is_active = $${values.length}`)
    }

    if (updates.length === 0) {
        return res.status(400).json({ success: false, message: 'Tidak ada perubahan yang dikirim.' })
    }

    updates.push('updated_at = NOW()')
    values.push(id)

    try {
        const result = await pool.query(
            `UPDATE users
       SET ${updates.join(', ')}
       WHERE id = $${values.length}
       RETURNING id, username, name, role, is_active, last_login_at, created_at, updated_at`,
            values
        )

        if (result.rowCount === 0) {
            return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' })
        }

        return res.json({ success: true, data: result.rows[0] })
    } catch (err) {
        console.error('Gagal memperbarui pengguna:', err)
        return res.status(500).json({
            success: false,
            message: 'Gagal memperbarui pengguna.',
        })
    }
})

router.delete('/api/users/:id', requireRole('admin'), async (req, res) => {
    const id = Number(req.params.id)
    if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({ success: false, message: 'ID pengguna tidak valid.' })
    }
    if (String(req.user.id) === String(id)) {
        return res.status(400).json({
            success: false,
            message: 'Akun yang sedang digunakan tidak dapat dihapus.',
        })
    }

    try {
        const result = await pool.query(
            'DELETE FROM users WHERE id = $1 RETURNING id',
            [id]
        )
        if (result.rowCount === 0) {
            return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan.' })
        }
        return res.json({ success: true, data: { id: result.rows[0].id } })
    } catch (err) {
        console.error('Gagal menghapus pengguna:', err)
        return res.status(500).json({
            success: false,
            message: 'Gagal menghapus pengguna.',
        })
    }
})

export default router