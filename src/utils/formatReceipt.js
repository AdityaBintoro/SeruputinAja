const LINE_WIDTH = 40

function padRow(left, right, width = LINE_WIDTH) {
  const l = String(left ?? '')
  const r = String(right ?? '')
  const space = Math.max(1, width - l.length - r.length)
  return `${l}${' '.repeat(space)}${r}`
}

function centerText(text, width = LINE_WIDTH) {
  const t = String(text ?? '')
  if (t.length >= width) return t
  const pad = Math.floor((width - t.length) / 2)
  return `${' '.repeat(pad)}${t}`
}

function formatNumberId(num) {
  return Number(num || 0).toLocaleString('id-ID')
}

export function buildReceiptText(order, options = {}) {
  const storeName = options.storeName || 'SERUPUTINAJA'
  const storeAddress = options.storeAddress || 'Jl. Asoka No. 12, Bekasi'
  const divider = '-'.repeat(LINE_WIDTH)

  const orderNo = order?.invoiceId || order?.queueNumber || order?.id || '-'
  const dateObj = order?.paidAt ? new Date(order.paidAt) : new Date()
  const dateStr = `${String(dateObj.getDate()).padStart(2, '0')}/${String(
    dateObj.getMonth() + 1
  ).padStart(2, '0')}/${dateObj.getFullYear()} ${String(dateObj.getHours()).padStart(
    2,
    '0'
  )}:${String(dateObj.getMinutes()).padStart(2, '0')}`

  const fulfillment =
    order?.fulfillment === 'dine-in' ? 'Dine In' : 'Take Away'
  const cashier = order?.cashierName || (order?.source === 'web' ? 'Web Order' : 'Kasir')
  const customer = order?.customerName || 'Pelanggan'

  const items = Array.isArray(order?.items) ? order.items : []
  const subtotal =
    order?.subtotal ??
    order?.total ??
    order?.totalAmount ??
    items.reduce((sum, it) => sum + (it.quantity ?? 1) * (it.price ?? 0), 0)

  const paymentMethod = order?.paymentMethod || 'Tunai'
  const paidAmount = order?.paidAmount ?? subtotal
  const changeAmount = Math.max(0, (order?.changeAmount ?? paidAmount - subtotal))
  const isPaid =
    order?.paymentStatus === 'Lunas' ||
    order?.paymentStatus === 'paid' ||
    Boolean(order?.paidAt)

  const lines = [
    centerText(storeName),
    centerText(storeAddress),
    divider,
    `No. Order : ${orderNo}`,
    `Tanggal   : ${dateStr}`,
    `Tipe      : ${fulfillment}`,
    `Kasir     : ${cashier}`,
    `Pelanggan : ${customer}`,
    divider,
  ]

  for (const item of items) {
    const qty = item.quantity ?? 1
    const lineTotal = qty * (item.price ?? 0)
    lines.push(padRow(`${qty}x ${item.name}`, formatNumberId(lineTotal)))
    if (item.note) {
      lines.push(`Catatan: ${item.note}`)
    }
  }

  if (order?.notes) {
    lines.push(`Catatan: ${order.notes}`)
  }

  lines.push(
    divider,
    padRow('Subtotal', formatNumberId(subtotal)),
    padRow(`Bayar (${paymentMethod})`, formatNumberId(paidAmount)),
  )

  if (String(paymentMethod).toLowerCase().includes('tunai') || changeAmount > 0) {
    lines.push(padRow('Kembalian', formatNumberId(changeAmount)))
  }

  lines.push(
    `Status    : ${isPaid ? 'LUNAS' : 'PENDING'}`,
    divider,
    centerText('Terima kasih sudah mampir!'),
  )

  return lines.join('\n')
}

export function downloadReceiptTxt(order, options = {}) {
  const text = buildReceiptText(order, options)
  const orderNo = order?.invoiceId || order?.queueNumber || order?.id || 'order'
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `struk-${orderNo}.txt`
  a.click()
  URL.revokeObjectURL(url)
}