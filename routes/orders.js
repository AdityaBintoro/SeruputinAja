import express from 'express'
import { pool } from '../config/db.js' 

const router = express.Router()

const nextStatusMap = {
  Menunggu: 'Sedang Diramu',
  'Sedang Diramu': 'Siap Diambil',
  'Siap Diambil': 'Selesai',
}

function normalizePaymentMethod(rawMethod) {
  const val = String(rawMethod || '').toLowerCase()
  if (val.includes('gateway') || val.includes('qris') || val.includes('ewallet') || val.includes('va')) {
    return 'payment_gateway'
  }
  return 'tunai'
}

function normalizePaymentStatus(rawStatus, paymentMethod) {
  const val = String(rawStatus || '').toLowerCase()
  if (val === 'paid' || val === 'lunas') return 'paid'
  if (val === 'pending' || val === 'menunggu pembayaran') return 'pending'
  if (val === 'failed' || val === 'gagal') return 'failed'
  if (val === 'expired' || val === 'kadaluarsa') return 'expired'
  if (val === 'unpaid' || val.includes('belum bayar')) return 'unpaid'
  return paymentMethod === 'payment_gateway' ? 'pending' : 'unpaid'
}

function formatPaymentStatus(status) {
  if (status === 'paid') return 'Lunas'
  if (status === 'pending') return 'Menunggu Pembayaran'
  if (status === 'failed') return 'Gagal'
  if (status === 'expired') return 'Kedaluwarsa'
  return 'Belum Bayar (Kasir)'
}

function formatOrder(order, items = [], extra = {}) {
  return {
    ...order,
    ...extra,
    id: order.id,
    orderCode: order.order_code,
    queueNumber: order.queue_number ?? order.id,
    customerName: order.customer_name || 'Pelanggan',
    paymentMethod: order.payment_method === 'payment_gateway'
      ? 'Payment Gateway'
      : 'Bayar di Kasir',
    paymentStatus: formatPaymentStatus(order.payment_status),
    total: Number(order.total),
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
    const showAll = req.query.all === 'true'

    const queryText = showAll
      ? 'SELECT * FROM orders ORDER BY id DESC'
      : `SELECT * FROM orders
         WHERE (created_at AT TIME ZONE 'Asia/Jakarta')::date = (NOW() AT TIME ZONE 'Asia/Jakarta')::date
         ORDER BY id DESC`

    const result = await pool.query(queryText)
    return res.json({ success: true, data: result.rows })
  } catch (err) {
    console.error('Gagal mengambil daftar pesanan:', err)
    return res.status(500).json({ success: false, message: 'Gagal mengambil data pesanan.' })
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

  const finalCustomerName = String(customer_name ?? customerName ?? 'Pelanggan').trim() || 'Pelanggan'
  const computedItemsTotal = items.reduce((sum, item) => {
    const qty = Number(item.qty ?? item.quantity ?? 1)
    const unitPrice = Number(item.unit_price ?? item.unitPrice ?? item.price ?? 0)
    return sum + qty * unitPrice
  }, 0)

  const finalTotal = Number(total_amount ?? total ?? computedItemsTotal)
  const dbPaymentMethod = normalizePaymentMethod(payment_method ?? paymentMethod)
  const dbPaymentStatus = normalizePaymentStatus(payment_status ?? paymentStatus, dbPaymentMethod)
  const finalOrderCode =
    order_code || `ORD-${String(Date.now()).slice(-4)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const orderInsert = await client.query(
      `INSERT INTO orders (
         order_code, customer_name, status, total,
         payment_method, payment_status, paid_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        finalOrderCode,
        finalCustomerName,
        'Menunggu',
        finalTotal,
        dbPaymentMethod,
        dbPaymentStatus,
        dbPaymentStatus === 'paid' ? new Date() : null,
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

    return res.status(201).json({
      success: true,
      message: 'Pesanan masuk ke antrean.',
      data: formatOrder(savedOrder, items.map((item) => ({
        id: item.menu_item_id ?? item.menuItemId ?? item.id,
        name: item.name || '',
        quantity: Number(item.qty ?? item.quantity ?? 1),
        price: Number(item.unit_price ?? item.unitPrice ?? item.price ?? 0),
      })), {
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
    const result = await pool.query(
      `UPDATE orders
       SET payment_status = 'paid',
           paid_at = COALESCE(paid_at, NOW())
       WHERE id::text = $1 OR order_code = $1
       RETURNING *`,
      [String(req.params.id)]
    )

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' })
    }

    const order = result.rows[0]
    const itemsByOrder = await getOrderItems([order.id])
    return res.json({
      success: true,
      data: formatOrder(order, itemsByOrder.get(String(order.id)) || []),
    })
  } catch (err) {
    console.error('Error saat update status bayar:', err)
    return res.status(500).json({ success: false, message: 'Gagal memperbarui status pembayaran.' })
  }
})

router.patch('/api/orders/:id/status', async (req, res) => {
  try {
    const currentRes = await pool.query(
      'SELECT * FROM orders WHERE id::text = $1 OR order_code = $1 LIMIT 1',
      [String(req.params.id)]
    )

    const currentOrder = currentRes.rows[0]
    if (!currentOrder) {
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' })
    }

    const nextStatus = nextStatusMap[currentOrder.status || 'Menunggu']
    if (!nextStatus) {
      return res.status(400).json({ success: false, message: 'Pesanan sudah Selesai.' })
    }

    const updatedRes = await pool.query(
      'UPDATE orders SET status = $1 WHERE id = $2 RETURNING *',
      [nextStatus, currentOrder.id]
    )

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

export default router