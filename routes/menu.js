import express from 'express'
import { pool } from '../config/db.js'
import { requireRole } from './auth.js'
import { Buffer } from 'node:buffer'
import { mkdir, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const router = express.Router()
const UPLOAD_ROUTE_PREFIX = '/uploads/menu/'
const MENU_UPLOADS_DIRECTORY = fileURLToPath(
  new URL('../public/uploads/menu/', import.meta.url)
)
const MAX_MENU_IMAGE_SIZE = 5 * 1024 * 1024

function parsePositiveInt(value) {
  const num = Number(value)
  return Number.isInteger(num) && num > 0 ? num : null
}

function parseMenuId(value) {
  const id = String(value ?? '').trim()
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(id)) return null
  if (/^\d+$/.test(id)) {
    const numericId = Number(id)
    if (!Number.isSafeInteger(numericId) || numericId <= 0) return null
  }
  return id
}

function slugifyMenuId(name) {
  const slug = String(name ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || `menu-${randomUUID().slice(0, 8)}`
}

function parseMenuImage(dataUrl) {
  const match = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/]+={0,2})$/.exec(
    String(dataUrl ?? '')
  )
  if (!match) return { error: 'Format gambar tidak valid.' }

  const buffer = Buffer.from(match[2], 'base64')
  if (!buffer.length) return { error: 'File gambar kosong atau tidak valid.' }
  if (buffer.length > MAX_MENU_IMAGE_SIZE) return { error: 'Ukuran gambar maksimal 5 MB.' }

  const extensions = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
  }

  return { buffer, extension: extensions[match[1]] }
}

async function saveMenuImage({ buffer, extension }) {
  await mkdir(MENU_UPLOADS_DIRECTORY, { recursive: true })
  const fileName = `${randomUUID()}.${extension}`
  await writeFile(path.join(MENU_UPLOADS_DIRECTORY, fileName), buffer, { flag: 'wx' })
  return `${UPLOAD_ROUTE_PREFIX}${fileName}`
}

async function removeMenuImageIfUnused(imagePath, excludeMenuId = null) {
  if (!imagePath?.startsWith(UPLOAD_ROUTE_PREFIX)) return

  const fileName = path.basename(imagePath)
  if (`${UPLOAD_ROUTE_PREFIX}${fileName}` !== imagePath) return
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|gif)$/i.test(
      fileName
    )
  ) {
    return
  }

  const refCheck = excludeMenuId
    ? await pool.query(
      'SELECT COUNT(*)::int AS total FROM menu_items WHERE image = $1 AND id <> $2',
      [imagePath, excludeMenuId]
    )
    : await pool.query(
      'SELECT COUNT(*)::int AS total FROM menu_items WHERE image = $1',
      [imagePath]
    )

  if ((refCheck.rows[0]?.total ?? 0) > 0) return

  try {
    await unlink(path.join(MENU_UPLOADS_DIRECTORY, fileName))
  } catch (err) {
    if (err.code !== 'ENOENT') throw err
  }
}

function normalizeMenuImagePath(rawImage) {
  const cleaned = String(rawImage || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')

  if (!cleaned) return ''
  if (/^https?:\/\//i.test(cleaned)) return cleaned
  if (cleaned.startsWith('data:image/')) return ''

  const fileName = path.basename(cleaned)
  if (!fileName || fileName === '.' || fileName === '..') return ''

  return `${UPLOAD_ROUTE_PREFIX}${fileName}`
}

router.get('/api/menu', async (req, res) => {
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
      m.image,
      m.is_available AS is_active
    FROM menu_items m
    LEFT JOIN categories c ON c.id = m.category_id
    WHERE COALESCE(m.is_available, true) = true
    ORDER BY m.id ASC
  `)
    res.json(result.rows)
  } catch (err) {
    console.error('Gagal mengambil menu_items:', err)
    res.status(500).json({ success: false, message: 'Gagal memuat data menu' })
  }
})

router.get('/api/menu/admin', requireRole('admin'), async (req, res) => {
  try {
    const statusFilter = String(req.query.status || '').toLowerCase()
    const conditions = []
    const params = []
    if (statusFilter === 'inactive') {
      conditions.push(`COALESCE(m.is_available, true) = false`)
    } else if (statusFilter === 'active') {
      conditions.push(`COALESCE(m.is_available, true) = true`)
    }
    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
    const result = await pool.query(
      `
      SELECT
        m.id,
        m.name,
        m.category_id,
        c.name AS category_name,
        COALESCE(c.name, '') AS category,
        m.description,
        m.price,
        m.image,
        m.is_available AS is_active
      FROM menu_items m
      LEFT JOIN categories c ON c.id = m.category_id
      ${whereClause}
      ORDER BY m.id ASC
      `,
      params
    )
    res.json(result.rows)
  } catch (err) {
    console.error('Gagal mengambil menu_items admin:', err)
    res.status(500).json({ success: false, message: 'Gagal memuat data menu' })
  }
})

router.post('/api/menu', requireRole('admin'), async (req, res) => {
  const name = String(req.body?.name || '').trim()
  const categoryId = parsePositiveInt(req.body?.category_id)
  const description = String(req.body?.description || '').trim()
  const price = Number(req.body?.price)
  const rawImage = req.body?.image ?? req.body?.image_url ?? req.body?.fileName ?? ''
  const imageUpload = req.body?.image_data ? parseMenuImage(req.body.image_data) : null

  const requestedId = req.body?.id ? parseMenuId(req.body.id) : null
  const menuId = requestedId || slugifyMenuId(name)

  if (!name || !categoryId || !Number.isFinite(price) || price < 0) {
    return res.status(400).json({
      success: false,
      message: 'Nama, kategori, dan harga menu wajib valid.',
    })
  }
  if (imageUpload?.error) {
    return res.status(400).json({ success: false, message: imageUpload.error })
  }

  let uploadedImagePath = ''
  try {
    const image = imageUpload
      ? await saveMenuImage(imageUpload)
      : normalizeMenuImagePath(rawImage)
    if (imageUpload) uploadedImagePath = image

    const result = await pool.query(
      `INSERT INTO menu_items (id, name, category_id, description, price, image)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, name, category_id, description, price, image`,
      [menuId, name, categoryId, description, price, image]
    )
    return res.status(201).json({ success: true, data: result.rows[0] })
  } catch (err) {
    console.error('Gagal menambah menu:', err)
    if (uploadedImagePath) {
      try {
        await removeMenuImageIfUnused(uploadedImagePath)
      } catch (cleanupError) {
        console.error('Gagal membersihkan file gambar menu:', cleanupError)
      }
    }
    if (err?.code === '23505') {
      return res.status(409).json({ success: false, message: 'ID menu sudah digunakan.' })
    }
    return res.status(500).json({ success: false, message: 'Gagal menambah menu.' })
  }
})

router.patch('/api/menu/:id', requireRole('admin'), async (req, res) => {
  const menuId = parseMenuId(req.params?.id)
  if (!menuId) {
    return res.status(400).json({
      success: false,
      message: 'ID menu tidak valid.',
    })
  }

  const name = String(req.body?.name || '').trim()
  const categoryId = parsePositiveInt(req.body?.category_id)
  const description = String(req.body?.description || '').trim()
  const price = Number(req.body?.price)
  const rawImage = req.body?.image ?? req.body?.image_url ?? req.body?.fileName
  const imageUpload = req.body?.image_data ? parseMenuImage(req.body.image_data) : null

  if (!name || !categoryId || !Number.isFinite(price) || price < 0) {
    return res.status(400).json({
      success: false,
      message: 'Nama, kategori, dan harga menu wajib valid.',
    })
  }
  if (imageUpload?.error) {
    return res.status(400).json({ success: false, message: imageUpload.error })
  }

  let uploadedImagePath = ''
  try {
    const existing = await pool.query(
      'SELECT image FROM menu_items WHERE id = $1',
      [menuId]
    )
    if (existing.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'Menu tidak ditemukan.',
      })
    }

    const oldImage = existing.rows[0].image || ''
    const image = imageUpload
      ? await saveMenuImage(imageUpload)
      : rawImage !== undefined
        ? normalizeMenuImagePath(rawImage) || oldImage
        : oldImage
    if (imageUpload) uploadedImagePath = image

    const result = await pool.query(
      `UPDATE menu_items
       SET name = $1,
           category_id = $2,
           description = $3,
           price = $4,
           image = $5
       WHERE id = $6
       RETURNING id, name, category_id, description, price, image`,
      [name, categoryId, description, price, image, menuId]
    )

    if (uploadedImagePath && oldImage && oldImage !== uploadedImagePath) {
      try {
        await removeMenuImageIfUnused(oldImage, menuId)
      } catch (cleanupError) {
        console.error('Gagal menghapus gambar menu lama:', cleanupError)
      }
    }

    return res.status(200).json({ success: true, data: result.rows[0] })
  } catch (err) {
    console.error('Gagal mengupdate menu:', err)
    if (uploadedImagePath) {
      try {
        await removeMenuImageIfUnused(uploadedImagePath)
      } catch (cleanupError) {
        console.error('Gagal membersihkan file gambar menu:', cleanupError)
      }
    }
    return res.status(500).json({ success: false, message: 'Gagal mengupdate menu.' })
  }
})

router.delete('/api/menu/:id', requireRole('admin'), async (req, res) => {
  const id = parseMenuId(req.params.id)
  if (!id) {
    return res.status(400).json({ success: false, message: 'ID menu tidak valid.' })
  }

  try {
    const result = await pool.query(
      'DELETE FROM menu_items WHERE id = $1 RETURNING id, image',
      [id]
    )
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Menu tidak ditemukan.' })
    }

    const deletedImage = result.rows[0].image
    if (deletedImage) {
      try {
        await removeMenuImageIfUnused(deletedImage)
      } catch (cleanupError) {
        console.error('Gagal menghapus gambar menu:', cleanupError)
      }
    }

    res.json({ success: true, data: { id: result.rows[0].id } })
  } catch (err) {
    console.error('Gagal menghapus menu:', err)
    res.status(500).json({ success: false, message: 'Gagal menghapus menu.' })
  }
})

router.patch('/api/menu/:id/status', requireRole('admin'), async (req, res) => {
  const id = parseMenuId(req.params.id)
  if (!id) {
    return res.status(400).json({ success: false, message: 'ID menu tidak valid.' })
  }

  const { status, is_active } = req.body ?? {}

  let nextActive
  if (typeof is_active === 'boolean') {
    nextActive = is_active
  } else if (status === 'active' || status === 'inactive') {
    nextActive = status === 'active'
  }

  if (typeof nextActive !== 'boolean') {
    return res.status(400).json({
      success: false,
      message: 'Body harus menyertakan status (active/inactive) atau is_active (boolean)',
    })
  }

  try {
    const result = await pool.query(
      `UPDATE menu_items
       SET is_available = $1
       WHERE id = $2
       RETURNING *, is_available AS is_active`,
      [nextActive, id]
    )

    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Menu tidak ditemukan' })
    }

    return res.json({ success: true, data: result.rows[0] })
  } catch (err) {
    console.error('Gagal memperbarui status menu:', err)
    return res.status(500).json({
      success: false,
      message: 'Gagal memperbarui status menu.',
    })
  }
})

export default router