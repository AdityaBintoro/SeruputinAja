import crypto from 'crypto'
import express from 'express'
import { pool } from '../config/db.js'

const router = express.Router()

const IS_PRODUCTION = process.env.MIDTRANS_IS_PRODUCTION === 'true'
const MIDTRANS_API_BASE_URL = IS_PRODUCTION
  ? 'https://api.midtrans.com'
  : 'https://api.sandbox.midtrans.com'
  
const MIDTRANS_SNAP_URL = IS_PRODUCTION
  ? 'https://app.midtrans.com/snap/v1/transactions'
  : 'https://app.sandbox.midtrans.com/snap/v1/transactions'

const isMidtransPaid = (transactionStatus, fraudStatus) => {
  const tx = String(transactionStatus || '').toLowerCase()
  const fraud = String(fraudStatus || '').toLowerCase()
  if (tx === 'settlement') return true
  if (tx === 'capture') return fraud === 'accept' || fraud === ''
  return false
}

const mapMidtransPaymentStatus = (transactionStatus, fraudStatus, currentDbStatus) => {
  if (currentDbStatus === 'paid' || isMidtransPaid(transactionStatus, fraudStatus)) {
    return 'Lunas'
  }
  const tx = String(transactionStatus || '').toLowerCase()
  if (['expire', 'expired', 'cancel', 'deny', 'failure', 'failed'].includes(tx)) {
    return 'Kedaluwarsa'
  }
  return 'Menunggu Pembayaran'
}

const isValidSignature = (received, expected) => {
  const a = Buffer.from(String(received || ''), 'utf8')
  const b = Buffer.from(String(expected || ''), 'utf8')
  if (a.length === 0 || a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

router.post('/api/payments/snap-token', async (req, res) => {
  try {
    const { orderId, customerName, items = [] } = req.body || {}
    const serverKey = process.env.MIDTRANS_SERVER_KEY

    if (!serverKey) {
      return res.status(500).json({ success: false, message: 'Server Key belum diatur' })
    }
    if (!orderId) {
      return res.status(400).json({ success: false, message: 'ID pesanan wajib diisi.' })
    }

    const orderResult = await pool.query(
      `SELECT id, order_code, payment_reference, total
       FROM orders
       WHERE id::text = $1 OR order_code = $1 OR payment_reference = $1
       LIMIT 1`,
      [String(orderId).trim()],
    )
    const order = orderResult.rows[0]
    if (!order) {
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' })
    }

    const grossAmount = Math.round(Number(order.total))
    if (!Number.isFinite(grossAmount) || grossAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Total pembayaran tidak valid.',
      })
    }

    const normalizedItems = Array.isArray(items)
      ? items
        .map((item, idx) => ({
          id: String(item.id ?? item.menuId ?? `ITEM-${idx + 1}`).slice(0, 50),
          price: Math.round(Number(item.price ?? item.unitPrice ?? 0)),
          quantity: Math.max(1, Math.round(Number(item.quantity ?? item.qty ?? 1))),
          name: String(item.name ?? item.title ?? `Menu ${idx + 1}`).slice(0, 50),
        }))
        .filter((item) => Number.isFinite(item.price) && item.price > 0)
      : []

    const itemsSum = normalizedItems.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    )

    const baseCode = String(order.order_code || order.payment_reference || `ORD-${order.id}`).trim()
    const snapOrderId = baseCode.slice(0, 50)
    const cleanName = String(customerName || 'Pelanggan').trim().slice(0, 50) || 'Pelanggan'

    const payload = {
      transaction_details: {
        order_id: snapOrderId,
        gross_amount: grossAmount,
      },
      enabled_payments: ['gopay', 'shopeepay', 'qris'],
      customer_details: {
        first_name: cleanName,
      },
      ...(normalizedItems.length > 0 && itemsSum === grossAmount
        ? { item_details: normalizedItems }
        : {}),
    }

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 15000)

    let response
    let data
    try {
      const auth = Buffer.from(`${serverKey}:`).toString('base64')
      response = await fetch(MIDTRANS_SNAP_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${auth}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      })
      data = await response.json().catch(() => ({}))
    } finally {
      clearTimeout(timeoutId)
    }

    if (!response.ok || !data?.token) {
      return res.status(502).json({
        success: false,
        message: data?.error_messages?.[0] || 'Gagal membuat token Snap',
      })
    }

    await pool.query(
      `UPDATE orders
       SET order_code = COALESCE(order_code, $1),
           payment_reference = COALESCE(payment_reference, $1)
       WHERE id = $2`,
      [snapOrderId, order.id],
    )

    return res.json({
      success: true,
      token: data.token,
      redirectUrl: data.redirect_url,
      orderId: snapOrderId,
    })
  } catch (err) {
    if (err?.name === 'AbortError') {
      return res.status(504).json({ success: false, message: 'Timeout menghubungi Midtrans' })
    }
    console.error('Gagal membuat token Snap Midtrans:', err)
    return res.status(500).json({ success: false, message: 'Error server Midtrans' })
  }
})

router.post('/api/payments/verify', async (req, res) => {
  try {
    const { orderId, orderCode } = req.body || {}
    const lookupKey = String(orderCode || orderId || '').trim()
    const serverKey = process.env.MIDTRANS_SERVER_KEY

    if (!serverKey || !lookupKey) {
      return res.status(400).json({
        success: false,
        message: 'ID pesanan atau Server Key belum tersedia.',
      })
    }

    const orderResult = await pool.query(
      `SELECT id, order_code, payment_reference, total, payment_status
       FROM orders
       WHERE id::text = $1 OR order_code = $1 OR payment_reference = $1
       LIMIT 1`,
      [lookupKey],
    )
    const order = orderResult.rows[0]
    if (!order) {
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' })
    }

    const midtransOrderId = String(order.order_code || order.payment_reference || '').trim()
    if (!midtransOrderId) {
      return res.status(409).json({
        success: false,
        message: 'Transaksi Midtrans belum diinisialisasi untuk pesanan ini.',
      })
    }

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 10000)

    let response
    let transaction
    try {
      const auth = Buffer.from(`${serverKey}:`).toString('base64')
      response = await fetch(
        `${MIDTRANS_API_BASE_URL}/v2/${encodeURIComponent(midtransOrderId)}/status`,
        {
          headers: { Authorization: `Basic ${auth}` },
          signal: controller.signal,
        },
      )
      transaction = await response.json().catch(() => ({}))
    } finally {
      clearTimeout(timeoutId)
    }

    if (!response.ok) {
      return res.status(502).json({
        success: false,
        message: transaction?.status_message || 'Gagal memverifikasi pembayaran ke Midtrans.',
      })
    }

    const paid = isMidtransPaid(
      transaction.transaction_status,
      transaction.fraud_status,
    )

    if (paid) {
      if (Math.round(Number(transaction.gross_amount)) !== Math.round(Number(order.total))) {
        return res.status(400).json({
          success: false,
          message: 'Nominal pembayaran tidak sesuai dengan total pesanan.',
        })
      }

      await pool.query(
        `UPDATE orders
         SET payment_status = 'paid',
             order_code = COALESCE(order_code, $2),
             payment_reference = COALESCE(payment_reference, $2),
             paid_at = COALESCE(paid_at, NOW())
         WHERE id = $1 AND payment_status <> 'paid'`,
        [order.id, midtransOrderId],
      )
    }

    return res.json({
      success: true,
      data: {
        id: order.id,
        orderCode: midtransOrderId,
        paymentStatus: mapMidtransPaymentStatus(
          transaction.transaction_status,
          transaction.fraud_status,
          order.payment_status,
        ),
        transactionStatus: transaction.transaction_status,
      },
    })
  } catch (err) {
    if (err?.name === 'AbortError') {
      return res.status(504).json({ success: false, message: 'Timeout memverifikasi ke Midtrans.' })
    }
    console.error('Gagal memverifikasi pembayaran Midtrans:', err)
    return res.status(500).json({
      success: false,
      message: 'Gagal memverifikasi pembayaran.',
    })
  }
})

router.post('/api/payments/notification', async (req, res) => {
  try {
    const serverKey = process.env.MIDTRANS_SERVER_KEY
    const {
      order_id,
      status_code,
      gross_amount,
      signature_key,
      transaction_status,
      fraud_status,
    } = req.body || {}

    if (!serverKey || !order_id || !status_code || !gross_amount || !signature_key) {
      return res.status(400).json({ success: false, message: 'Payload tidak lengkap' })
    }

    const expectedSignature = crypto
      .createHash('sha512')
      .update(`${order_id}${status_code}${gross_amount}${serverKey}`)
      .digest('hex')

    if (!isValidSignature(signature_key, expectedSignature)) {
      return res.status(401).json({ success: false, message: 'Signature tidak valid' })
    }

    const orderResult = await pool.query(
      `SELECT id, total, payment_status
       FROM orders
       WHERE order_code = $1 OR payment_reference = $1
       LIMIT 1`,
      [String(order_id).trim()],
    )
    if (orderResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' })
    }

    const order = orderResult.rows[0]
    if (Math.round(Number(order.total)) !== Math.round(Number(gross_amount))) {
      return res.status(400).json({ success: false, message: 'Nominal pembayaran tidak sesuai.' })
    }

    const tx = String(transaction_status || '').toLowerCase()
    if (isMidtransPaid(tx, fraud_status)) {
      await pool.query(
        `UPDATE orders
         SET payment_status = 'paid',
             paid_at = COALESCE(paid_at, NOW())
         WHERE id = $1 AND payment_status <> 'paid'`,
        [order.id],
      )
    } else if (['expire', 'expired', 'cancel', 'deny'].includes(tx)) {
      await pool.query(
        `UPDATE orders
         SET payment_status = $2
         WHERE id = $1 AND payment_status <> 'paid'`,
        [order.id, tx],
      )
    }

    return res.status(200).json({ success: true })
  } catch (err) {
    console.error('Gagal memproses notifikasi Midtrans:', err)
    return res.status(500).json({ success: false, message: 'Gagal memproses notifikasi' })
  }
})

export default router