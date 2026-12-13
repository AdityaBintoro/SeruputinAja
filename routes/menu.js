import express from 'express'
import { pool } from '../config/db.js' 

const router = express.Router()

router.get('/api/menu', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, name, category, description, price, image FROM menu_items ORDER BY id ASC'
    )
    res.json(result.rows)
  } catch (err) {
    console.error('Gagal mengambil menu_items:', err)
    res.status(500).json({ message: 'Gagal memuat data menu' })
  }
})

export default router