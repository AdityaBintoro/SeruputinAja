import express from 'express'
import crypto from 'node:crypto'
import { pool } from '../config/db.js'

const router = express.Router()

const NEXT_STATUS_MAP = {
  Menunggu: 'Sedang Diramu',
  'Sedang Diramu': 'Siap Diambil',
  'Siap Diambil': 'Selesai',
}

const ARCHIVE_STATUSES = ['Selesai', 'Dibatalkan', 'Completed', 'Cancelled']
const ACTIVE_STATUSES = ['Menunggu', 'Sedang Diramu', 'Siap Diambil']

function normalizePaymentMethod(rawMethod) {
  const val = String(rawMethod || '').toLowerCase()
  if (
    val.includes('gateway') ||
    val.includes('qris') ||
    val.includes('ewallet') ||
    val.includes('va')
  ) {
    return 'payment_gateway'
  }
  return 'tunai'
}

function normalizePaymentStatus(rawStatus, paymentMethod) {
  const val = String(rawStatus || '').toLowerCase()
  if (val === 'paid' || val === 'lunas') return 'paid'
  if (val === 'pending' || val === 'menunggu pembayaran') return 'pending'
  if (val === 'failed' || val === 'gagal') return 'failed'
  if (val === 'expired' || val === 'expire' || val === 'kadaluarsa') return 'expired'
  if (val === 'unpaid' || val.includes('belum bayar')) return 'unpaid'
  return paymentMethod === 'payment_gateway' ? 'pending' : 'unpaid'
}

function formatPaymentStatus(status) {
  if (status === 'paid') return 'Lunas'
  if (status === 'pending') return 'Menunggu Pembayaran'
  if (status === 'failed') return 'Gagal'
  if (status === 'expired' || status === 'expire') return 'Kedaluwarsa'
  return 'Belum Bayar (Kasir)'
}

function formatOrder(order, items = [], extra = {}) {
  return {
    ...order,
    ...extra,
    id: order.id,
    orderCode: order.order_code,
    invoiceId: order.order_code,
    queueNumber: order.queue_number ?? order.id,
    customerName: order.customer_name || 'Pelanggan',
    paymentMethod:
      order.payment_method === 'payment_gateway'
        ? 'Payment Gateway'
        : 'Bayar di Kasir',
    paymentStatus: formatPaymentStatus(order.payment_status),
    total: Number(order.total),
    paidAt: order.paid_at,
    createdAt: order.created_at
      ? new Date(order.created_at).toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        })
      : '',
    items,
  }
}

async function getOrderItems(orderIds) {
  if (orderIds.length === 0) return new Map()

  const result = await pool.query(
    `SELECT oi.order_id, oi.menu_item_id, oi.qty, oi.unit_price, mi.name
     FROM order_items oi
     LEFT JOIN menu_items mi ON mi.id = oi.menu_item_id
     WHERE oi.order_id = ANY($1)
     ORDER BY oi.order_id, oi.menu_item_id`,
    [orderIds]
  )

  const itemsByOrder = new Map()
  for (const row of result.rows) {
    const key = String(row.order_id)
    const items = itemsByOrder.get(key) || []
    items.push({
      id: row.menu_item_id,
      name: row.name || String(row.menu_item_id),
      quantity: Number(row.qty),
      price: Number(row.unit_price),
    })
    itemsByOrder.set(key, items)
  }
  return itemsByOrder
}

router.get('/api/orders', async (req, res) => {
  try {
    await pool.query(`
      UPDATE orders
      SET status = 'Dibatalkan'
      WHERE status = 'Menunggu'
        AND payment_status <> 'paid'
        AND payment_method <> 'payment_gateway'
        AND created_at <= NOW() - INTERVAL '15 minutes'
    `)

    const showAll = req.query.all === 'true'
    const statusFilter = String(req.query.status || '').trim().toLowerCase()
    const search = String(req.query.search || '').trim()
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1)
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50))
    const conditions = []
    const values = []

    if (!showAll) {
      values.push('Asia/Jakarta')
      const tzParam = `$${values.length}`
      conditions.push(`(created_at AT TIME ZONE ${tzParam})::date = (NOW() AT TIME ZONE ${tzParam})::date`)
    }

    if (statusFilter === 'active') {
      values.push(ACTIVE_STATUSES)
      conditions.push(`status = ANY($${values.length})`)
    } else if (statusFilter === 'archive') {
      values.push(ARCHIVE_STATUSES)
      conditions.push(`status = ANY($${values.length})`)
    } else if (!showAll) {
      values.push([...ACTIVE_STATUSES, 'Selesai'])
      conditions.push(`status = ANY($${values.length})`)
    }

    if (!showAll || statusFilter === 'active') {
      conditions.push(`(
        LOWER(COALESCE(payment_method, '')) NOT IN ('payment_gateway', 'payment gateway')
        OR LOWER(COALESCE(payment_status, '')) IN ('paid', 'lunas')
      )`)
    }

    if (search) {
      values.push(`%${search}%`)
      const searchParam = `$${values.length}`
      conditions.push(`(
        COALESCE(order_code, '') ILIKE ${searchParam}
        OR COALESCE(customer_name, '') ILIKE ${searchParam}
        OR COALESCE(status, '') ILIKE ${searchParam}
        OR COALESCE(payment_status, '') ILIKE ${searchParam}
        OR COALESCE(payment_method, '') ILIKE ${searchParam}
        OR id::text ILIKE ${searchParam}
      )`)
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total FROM orders ${whereClause}`,
      values
    )
    const total = countResult.rows[0].total
    const totalPages = Math.max(1, Math.ceil(total / limit))
    const safePage = Math.min(page, totalPages)
    const safeOffset = (safePage - 1) * limit

    values.push(limit, safeOffset)
    const result = await pool.query(
      `SELECT *
       FROM orders
       ${whereClause}
       ORDER BY
         CASE WHEN status = 'Selesai' THEN 1 ELSE 0 END ASC,
         CASE WHEN status <> 'Selesai' THEN id END ASC,
         CASE WHEN status = 'Selesai' THEN id END DESC
       LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    )

    const itemsByOrder = await getOrderItems(result.rows.map((order) => order.id))
    const orders = result.rows.map((order) =>
      formatOrder(order, itemsByOrder.get(String(order.id)) || [])
    )

    return res.json({
      success: true,
      data: orders,
      pagination: { page: safePage, limit, total, totalPages },
    })
  } catch (err) {
    console.error('Gagal mengambil daftar pesanan:', err)
    return res.status(500).json({ success: false, message: 'Gagal mengambil data pesanan.' })
  }
})

router.get('/api/orders/:id', async (req, res) => {
  try {
    const orderKey = String(req.params.id).trim()
    const result = await pool.query(
      `SELECT *
       FROM orders
       WHERE id::text = $1
          OR order_code = $1
          OR payment_reference = $1
          OR tracking_code = $1
       LIMIT 1`,
      [orderKey]
    )
    const order = result.rows[0]

    if (!order) {
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' })
    }

    const itemsByOrder = await getOrderItems([order.id])
    return res.json({
      success: true,
      data: formatOrder(order, itemsByOrder.get(String(order.id)) || []),
    })
  } catch (err) {
    console.error('Gagal mengambil detail pesanan:', err)
    return res.status(500).json({ success: false, message: 'Gagal mengambil detail pesanan.' })
  }
})

router.post('/api/orders', async (req, res) => {
  const {
    order_code,
    customer_name,
    customerName = 'Pelanggan',
    items = [],
    fulfillment = 'dine-in',
    notes = '',
    payment_method,
    paymentMethod = 'Tunai',
    payment_status,
    paymentStatus,
    total_amount,
    total,
  } = req.body

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Keranjang masih kosong.',
    })
  }

  const finalCustomerName =
    String(customer_name ?? customerName ?? 'Pelanggan').trim() || 'Pelanggan'
  const computedItemsTotal = items.reduce((sum, item) => {
    const qty = Number(item.qty ?? item.quantity ?? 1)
    const unitPrice = Number(item.unit_price ?? item.unitPrice ?? item.price ?? 0)
    return sum + qty * unitPrice
  }, 0)

  const finalTotal = Number(total_amount ?? total ?? computedItemsTotal)
  const dbPaymentMethod = normalizePaymentMethod(payment_method ?? paymentMethod)
  const dbPaymentStatus = normalizePaymentStatus(
    payment_status ?? paymentStatus,
    dbPaymentMethod
  )
  const finalOrderCode =
    order_code ||
    `ORD-${String(Date.now()).slice(-4)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`

  const trackingCode = crypto.randomBytes(16).toString('hex')
  const client = await pool.connect()

  try {
    await client.query('BEGIN')

    const orderInsert = await client.query(
      `INSERT INTO orders (
         order_code, tracking_code, customer_name, status, total,
         payment_method, payment_status, paid_at, notes, fulfillment
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        finalOrderCode,
        trackingCode,
        finalCustomerName,
        'Menunggu',
        finalTotal,
        dbPaymentMethod,
        dbPaymentStatus,
        dbPaymentStatus === 'paid' ? new Date() : null,
        String(notes || '').trim(),
        String(fulfillment || 'dine-in').trim(),
      ]
    )

    const savedOrder = orderInsert.rows[0]

    for (const item of items) {
      const menuItemId = item.menu_item_id ?? item.menuItemId ?? item.id
      const qty = Number(item.qty ?? item.quantity ?? 1)
      const unitPrice = Number(item.unit_price ?? item.unitPrice ?? item.price ?? 0)

      await client.query(
        `INSERT INTO order_items (order_id, menu_item_id, qty, unit_price)
         VALUES ($1, $2, $3, $4)`,
        [savedOrder.id, menuItemId, qty, unitPrice]
      )
    }

    await client.query('COMMIT')

    const formattedItems = items.map((item) => ({
      id: item.menu_item_id ?? item.menuItemId ?? item.id,
      name: item.name || '',
      quantity: Number(item.qty ?? item.quantity ?? 1),
      price: Number(item.unit_price ?? item.unitPrice ?? item.price ?? 0),
    }))

    return res.status(201).json({
      success: true,
      message: 'Pesanan masuk ke antrean.',
      data: formatOrder(savedOrder, formattedItems, {
        fulfillment,
        notes: String(notes || '').trim(),
      }),
    })
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('Error saat menyimpan pesanan ke DB:', err)
    return res.status(500).json({
      success: false,
      message: 'Gagal menyimpan pesanan ke database.',
    })
  } finally {
    client.release()
  }
})

router.patch('/api/orders/:id/pay', async (req, res) => {
  try {
    const paramId = String(req.params.id).trim()
    const { cashReceived, changeAmount, paymentMethod } = req.body || {}
    const isCashPayment = cashReceived !== undefined
    const received = isCashPayment ? Number(cashReceived) : null
    let orderTotal = null

    if (isCashPayment) {
      if (!Number.isFinite(received) || received < 0) {
        return res.status(400).json({
          success: false,
          message: 'Nominal uang yang diterima tidak valid.',
        })
      }

      const orderCheck = await pool.query(
        'SELECT total FROM orders WHERE id::text = $1 OR order_code = $1 LIMIT 1',
        [paramId]
      )

      if (orderCheck.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' })
      }

      orderTotal = Number(orderCheck.rows[0].total)
      if (received < orderTotal) {
        return res.status(400).json({
          success: false,
          message: 'Nominal uang yang diterima belum mencukupi total pesanan.',
        })
      }
    }

    const result = await pool.query(
      `UPDATE orders
       SET payment_status = 'paid',
           paid_at = COALESCE(paid_at, NOW()),
           payment_method = COALESCE($2, payment_method)
       WHERE id::text = $1 OR order_code = $1
       RETURNING *`,
      [
        paramId,
        isCashPayment
          ? 'tunai'
          : paymentMethod
            ? String(paymentMethod).trim()
            : null,
      ]
    )

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' })
    }

    const order = result.rows[0]
    const itemsByOrder = await getOrderItems([order.id])
    const formatted = formatOrder(order, itemsByOrder.get(String(order.id)) || [])

    return res.json({
      success: true,
      data: {
        ...formatted,
        paymentStatus: 'Lunas',
        cashReceived: isCashPayment ? received : cashReceived ?? null,
        changeAmount: isCashPayment ? received - orderTotal : changeAmount ?? null,
      },
    })
  } catch (err) {
    console.error('Error saat update status bayar:', err)
    return res.status(500).json({ success: false, message: 'Gagal memperbarui status pembayaran.' })
  }
})

router.patch('/api/orders/:id/status', async (req, res) => {
  try {
    const paramId = String(req.params.id).trim()
    const currentRes = await pool.query(
      'SELECT * FROM orders WHERE id::text = $1 OR order_code = $1 LIMIT 1',
      [paramId]
    )

    const currentOrder = currentRes.rows[0]
    if (!currentOrder) {
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' })
    }

    const currentStatus = currentOrder.status || 'Menunggu'
    const nextStatus = NEXT_STATUS_MAP[currentStatus]
    if (!nextStatus) {
      return res.status(400).json({
        success: false,
        message: `Pesanan dengan status "${currentStatus}" tidak dapat dilanjutkan.`,
      })
    }

    const updatedRes = await pool.query(
      `UPDATE orders
       SET status = $1
       WHERE id = $2 AND status IS NOT DISTINCT FROM $3
       RETURNING *`,
      [nextStatus, currentOrder.id, currentOrder.status]
    )

    if (updatedRes.rows.length === 0) {
      return res.status(409).json({
        success: false,
        message: 'Status pesanan baru saja berubah, muat ulang antrean.',
      })
    }

    const updatedOrder = updatedRes.rows[0]
    const itemsByOrder = await getOrderItems([updatedOrder.id])
    return res.json({
      success: true,
      data: formatOrder(updatedOrder, itemsByOrder.get(String(updatedOrder.id)) || []),
    })
  } catch (err) {
    console.error('Error saat update status pesanan:', err)
    return res.status(500).json({ success: false, message: 'Gagal memperbarui status pesanan.' })
  }
})

router.get('/api/history-orders', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT *
      FROM orders
      WHERE (created_at AT TIME ZONE 'Asia/Jakarta')::date = (NOW() AT TIME ZONE 'Asia/Jakarta')::date
        AND status = 'Selesai'
      ORDER BY id DESC
    `)
    const itemsByOrder = await getOrderItems(result.rows.map((order) => order.id))
    const orders = result.rows.map((order) =>
      formatOrder(order, itemsByOrder.get(String(order.id)) || [])
    )
    return res.json({ success: true, data: orders })
  } catch (err) {
    console.error('Gagal mengambil riwayat pesanan:', err)
    return res.status(500).json({ success: false, message: 'Gagal mengambil riwayat pesanan.' })
  }
})

export default router