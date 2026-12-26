import express from 'express'
import { pool } from '../config/db.js'
import { requireRole } from './auth.js'

const router = express.Router()

router.get('/api/categories', async (req, res) => {
    try {
        const result = await pool.query(`
      SELECT DISTINCT c.id, c.name
      FROM categories c
      INNER JOIN menu_items m ON m.category_id = c.id
      WHERE m.is_available IS DISTINCT FROM false
      ORDER BY c.id ASC
    `)
        return res.json({ success: true, data: result.rows })
    } catch (err) {
        console.error('Gagal mengambil kategori:', err)
        return res.status(500).json({ success: false, message: 'Gagal memuat kategori.' })
    }
})


router.get('/api/categories/admin', requireRole('admin'), async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT id, name FROM categories ORDER BY id ASC'
        )
        res.json({ success: true, data: result.rows })
    } catch (err) {
        console.error('Gagal mengambil kategori:', err)
        res.status(500).json({ success: false, message: 'Gagal memuat kategori.' })
    }
})

router.post('/api/categories', requireRole('admin'), async (req, res) => {
    const name = String(req.body?.name || '').trim()
    if (!name) {
        return res.status(400).json({ success: false, message: 'Nama kategori wajib diisi.' })
    }

    try {
        const existing = await pool.query(
            'SELECT id, name FROM categories WHERE LOWER(name) = LOWER($1) LIMIT 1',
            [name]
        )
        if (existing.rows.length > 0) {
            return res.status(409).json({ success: false, message: 'Kategori sudah ada.' })
        }

        const result = await pool.query(
            'INSERT INTO categories (name) VALUES ($1) RETURNING id, name',
            [name]
        )
        res.status(201).json({ success: true, data: result.rows[0] })
    } catch (err) {
        console.error('Gagal menambah kategori:', err)
        res.status(500).json({ success: false, message: 'Gagal menambah kategori.' })
    }
})

router.patch('/api/categories/:id', requireRole('admin'), async (req, res) => {
    const categoryId = Number(req.params.id)
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
        return res.status(400).json({ success: false, message: 'ID kategori tidak valid.' })
    }

    const name = String(req.body?.name || '').trim()
    if (!name) {
        return res.status(400).json({ success: false, message: 'Nama kategori wajib diisi.' })
    }

    try {
        const updated = await pool.query(
            'UPDATE categories SET name = $1 WHERE id = $2 RETURNING id, name',
            [name, categoryId]
        )
        if (updated.rowCount === 0) {
            return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan.' })
        }
        return res.status(200).json({ success: true, data: updated.rows[0] })
    } catch (err) {
        if (err?.code === '23505') {
            return res.status(409).json({ success: false, message: 'Nama kategori sudah digunakan.' })
        }
        console.error('Gagal memperbarui kategori:', err)
        return res.status(500).json({ success: false, message: 'Gagal memperbarui kategori.' })
    }
})

router.delete('/api/categories/:id', requireRole('admin'), async (req, res) => {
  const categoryId = Number(req.params.id)
  if (!Number.isInteger(categoryId) || categoryId <= 0) {
    return res.status(400).json({ success: false, message: 'ID kategori tidak valid.' })
  }

  try {
    const deleted = await pool.query(
      'DELETE FROM categories WHERE id = $1 RETURNING id, name',
      [categoryId]
    )
    if (deleted.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan.' })
    }
    return res.status(200).json({ success: true, data: deleted.rows[0] })
  } catch (err) {
    if (err?.code === '23503') {
      return res.status(409).json({
        success: false,
        message: 'Kategori masih digunakan oleh menu.',
      })
    }
    console.error('Gagal menghapus kategori:', err)
    return res.status(500).json({ success: false, message: 'Gagal menghapus kategori.' })
  }
})

export default router