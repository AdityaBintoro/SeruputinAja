import express from 'express'

const router = express.Router()

let orders = []
let queueCounter = 1

const nextStatusMap = {
  Menunggu: 'Sedang Diramu',
  'Sedang Diramu': 'Siap Diambil',
  'Siap Diambil': 'Selesai',
}

router.get('/api/orders', (req, res) => {
  res.json({ success: true, data: orders })
})

router.post('/api/orders', (req, res) => {
  const {
    customerName = 'Pelanggan',
    items = [],
    fulfillment = 'dine-in',
    notes = '',
    paymentMethod = 'Tunai',
    paymentStatus,
  } = req.body

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Keranjang masih kosong.',
    })
  }

  const total = items.reduce(
    (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1),
    0
  )

  const normalizedPayment = String(paymentMethod).toLowerCase()
  const isCashAtCounter =
    normalizedPayment.includes('kasir') || normalizedPayment.includes('tunai')

  const resolvedPaymentStatus =
    typeof paymentStatus === 'string' && paymentStatus.trim() !== ''
      ? paymentStatus.trim()
      : isCashAtCounter
        ? 'Belum Bayar (Kasir)'
        : 'Lunas'

  const queueNumber = `#${String(queueCounter++).padStart(2, '0')}`

  const newOrder = {
    id: `ORD-${Date.now()}`,
    queueNumber,
    customerName: customerName.trim() || 'Pelanggan',
    items,
    fulfillment,
    notes: notes.trim(),
    paymentMethod,
    paymentStatus: resolvedPaymentStatus,
    status: 'Menunggu',
    total,
    createdAt: new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    }),
  }

  orders.unshift(newOrder)

  res.status(201).json({
    success: true,
    message: 'Pesanan masuk ke antrean.',
    data: newOrder,
  })
})

router.patch('/api/orders/:id/pay', (req, res) => {
  const order = orders.find((item) => item.id === req.params.id)
  if (!order) {
    return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' })
  }
  order.paymentStatus = 'Lunas'
  res.json({ success: true, data: order })
})

router.patch('/api/orders/:id/status', (req, res) => {
  const order = orders.find((item) => item.id === req.params.id)
  if (!order) {
    return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' })
  }

  const nextStatus = nextStatusMap[order.status || 'Menunggu']
  if (!nextStatus) {
    return res.status(400).json({ success: false, message: 'Pesanan sudah Selesai.' })
  }

  order.status = nextStatus
  res.json({ success: true, data: order })
})

export default router