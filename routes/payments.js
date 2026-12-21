import crypto from 'crypto'
import express from 'express'
import { pool } from '../config/db.js'

const router = express.Router()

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
      response = await fetch('https://app.sandbox.midtrans.com/snap/v1/transactions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${auth}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      })
      data = await response.json()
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
    const { orderId } = req.body || {}
    const serverKey = process.env.MIDTRANS_SERVER_KEY

    if (!serverKey || !orderId) {
      return res.status(400).json({
        success: false,
        message: 'ID pesanan atau Server Key belum tersedia.',
      })
    }

    const orderResult = await pool.query(
      'SELECT id, order_code FROM orders WHERE id::text = $1 OR order_code = $1 LIMIT 1',
      [String(orderId)],
    )
    const order = orderResult.rows[0]
    if (!order) {
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' })
    }

    const auth = Buffer.from(`${serverKey}:`).toString('base64')
    const response = await fetch(
      `https://api.sandbox.midtrans.com/v2/${encodeURIComponent(order.order_code)}/status`,
      { headers: { Authorization: `Basic ${auth}` } },
    )
    const transaction = await response.json()

    if (!response.ok) {
      return res.status(502).json({
        success: false,
        message: transaction?.status_message || 'Gagal memverifikasi pembayaran ke Midtrans.',
      })
    }

    const isPaid =
      transaction.transaction_status === 'settlement' ||
      (transaction.transaction_status === 'capture' && transaction.fraud_status === 'accept')

    if (isPaid) {
      const expectedAmount = await pool.query(
        'SELECT total FROM orders WHERE id = $1',
        [order.id],
      )
      if (Number(transaction.gross_amount) !== Number(expectedAmount.rows[0]?.total)) {
        return res.status(400).json({
          success: false,
          message: 'Nominal pembayaran tidak sesuai dengan total pesanan.',
        })
      }

      await pool.query(
        `UPDATE orders
         SET payment_status = 'paid',
             paid_at = COALESCE(paid_at, NOW())
         WHERE id = $1 AND payment_status <> 'paid'`,
        [order.id],
      )
    }

    return res.json({
      success: true,
      data: {
        paymentStatus: isPaid ? 'Lunas' : 'Menunggu Pembayaran',
      },
    })
  } catch (err) {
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

    if (signature_key !== expectedSignature) {
      return res.status(401).json({ success: false, message: 'Signature tidak valid' })
    }

    const isPaid =
      transaction_status === 'settlement' ||
      (transaction_status === 'capture' && fraud_status === 'accept')

    const orderResult = await pool.query(
      'SELECT total FROM orders WHERE order_code = $1 LIMIT 1',
      [order_id],
    )
    if (orderResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' })
    }
    if (Number(orderResult.rows[0].total) !== Number(gross_amount)) {
      return res.status(400).json({ success: false, message: 'Nominal pembayaran tidak sesuai.' })
    }

    if (isPaid) {
      await pool.query(
        `UPDATE orders
         SET payment_status = 'paid',
             paid_at = COALESCE(paid_at, NOW())
         WHERE order_code = $1 AND payment_status <> 'paid'`,
        [order_id],
      )
    } else if (['expire', 'cancel', 'deny'].includes(transaction_status)) {
      await pool.query(
        `UPDATE orders
         SET payment_status = $2
         WHERE order_code = $1 AND payment_status <> 'paid'`,
        [order_id, transaction_status],
      )
    }

    return res.status(200).json({ success: true })
  } catch (err) {
    console.error('Gagal memproses notifikasi Midtrans:', err)
    return res.status(500).json({ success: false, message: 'Gagal memproses notifikasi' })
  }
})

export default router