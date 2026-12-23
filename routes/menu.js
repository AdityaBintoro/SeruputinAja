import express from 'express'
import { pool } from '../config/db.js'

const router = express.Router()

router.get('/api/menu', async (req, res) => {
  // GET /api/menu
  try {
    const result = await pool.query(`
    SELECT
      m.id,
      m.name,
      m.category_id,
      c.name AS category_name,
      COALESCE(c.name, '') AS category,
      m.description,
      m.price,
      m.image
    FROM menu_items m
    LEFT JOIN categories c ON c.id = m.category_id
    ORDER BY m.id ASC
  `)
    res.json(result.rows)
  } catch (err) {
    console.error('Gagal mengambil menu_items:', err)
    res.status(500).json({ message: 'Gagal memuat data menu' })
  }
})

export default router