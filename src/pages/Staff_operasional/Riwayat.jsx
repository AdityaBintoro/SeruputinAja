import { useEffect, useState } from 'react'
import { formatRupiah } from '../../utils/formatCurrency'

const ORDERS_API_URL = 'http://localhost:3001/api/history-orders'

function formatOrderTime(rawTime) {
  if (!rawTime) return '—'

  if (typeof rawTime === 'string') {
    const trimmed = rawTime.trim()
    const timeOnly = trimmed.match(/^(\d{1,2})[:.](\d{2})(?::\d{2})?$/)
    if (timeOnly) {
      return `${timeOnly[1].padStart(2, '0')}.${timeOnly[2]}`
    }
  }

  const parsed = rawTime instanceof Date ? rawTime : new Date(rawTime)
  if (!Number.isNaN(parsed.getTime())) {
    return parsed
      .toLocaleTimeString('id-ID', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
      .replace(':', '.')
  }

  return String(rawTime)
}

function formatPaymentDisplay(status) {
  const raw = String(status || '').trim().toLowerCase()
  if (raw === 'paid' || raw === 'lunas') return 'Lunas'
  if (raw === 'pending' || raw === 'menunggu pembayaran') return 'Menunggu Pembayaran'
  if (raw === 'unpaid' || raw.includes('belum bayar')) return 'Belum Bayar (Kasir)'
  return status || '—'
}

function Riwayat() {
  const [orders, setOrders] = useState([])
  const [search, setSearch] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let active = true

    const fetchOrders = async () => {
      try {
        setIsLoading(true)
        const res = await fetch(ORDERS_API_URL)
        const result = await res.json()
        const list = Array.isArray(result) ? result : result?.data || []
        if (active && Array.isArray(list)) {
          setOrders(list)
        }
      } catch (error) {
        console.error('Gagal memuat riwayat pesanan:', error)
      } finally {
        if (active) {
          setIsLoading(false)
        }
      }
    }

    fetchOrders()
    return () => {
      active = false
    }
  }, [])

  const query = search.trim().toLocaleLowerCase('id-ID')
  const completedOrders = orders.filter((order) => {
    if (order.status !== 'Selesai') return false
    if (!query) return true

    const searchTargets = [
      order.id,
      order.order_code,
      order.invoiceId,
      order.customerName,
      order.customer_name,
    ]
      .filter((val) => val !== null && val !== undefined)
      .map((val) => String(val).toLocaleLowerCase('id-ID'))

    return searchTargets.some((value) => value.includes(query))
  })

  const completedTotal = completedOrders.reduce(
    (total, order) => total + (Number(order.total ?? order.total_amount) || 0),
    0
  )

  return (
    <main className="flex-1 bg-[#f5efe6] px-4 py-8 text-[#39291f] md:px-8 md:py-12">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-semibold text-tan">Operasional</p>
            <h1 className="mt-1 text-3xl font-bold md:text-4xl">Riwayat Pesanan</h1>
            <p className="mt-2 text-sm text-[#665547]">
              Daftar pesanan yang sudah selesai diproses.
            </p>
          </div>
          <label className="w-full sm:max-w-xs">
            <span className="sr-only">Cari riwayat pesanan</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nama atau nomor antrean"
              className="w-full rounded-lg border border-[#39291f]/15 bg-white px-4 py-3 text-sm outline-none transition focus:border-tan"
            />
          </label>
        </div>

        <section className="mt-7 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-[#39291f]/10 bg-white p-5 shadow-sm">
            <p className="text-sm text-[#665547]">Pesanan selesai</p>
            <p className="mt-2 text-3xl font-bold">{completedOrders.length}</p>
          </div>
          <div className="rounded-xl border border-[#39291f]/10 bg-white p-5 shadow-sm">
            <p className="text-sm text-[#665547]">Total penjualan tercatat</p>
            <p className="mt-2 text-2xl font-bold text-tan">
              {formatRupiah(completedTotal)}
            </p>
          </div>
        </section>

        {isLoading ? (
          <section className="mt-5 rounded-xl border border-[#39291f]/10 bg-white px-6 py-16 text-center">
            <p className="text-sm text-[#665547]">Memuat riwayat pesanan...</p>
          </section>
        ) : completedOrders.length === 0 ? (
          <section className="mt-5 rounded-xl border border-dashed border-[#39291f]/20 bg-white px-6 py-16 text-center">
            <p className="text-lg font-semibold">
              {query ? 'Pesanan tidak ditemukan' : 'Belum ada pesanan selesai'}
            </p>
            <p className="mt-2 text-sm text-[#665547]">
              Pesanan akan tercatat di sini setelah statusnya selesai dari halaman antrean.
            </p>
          </section>
        ) : (
          <div className="mt-5 overflow-hidden rounded-xl border border-[#39291f]/10 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-[#e9dfd1]/60 text-xs uppercase tracking-wide text-[#665547]">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Nomor antrean</th>
                    <th className="px-5 py-3 font-semibold">Pelanggan</th>
                    <th className="px-5 py-3 font-semibold">Waktu</th>
                    <th className="px-5 py-3 font-semibold">Pembayaran</th>
                    <th className="px-5 py-3 text-right font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#39291f]/10">
                  {completedOrders.map((order) => (
                    <tr key={order.id ?? order.order_code}>
                      <td className="px-5 py-4 font-mono text-xs font-semibold">
                        {order.order_code || order.id}
                      </td>
                      <td className="px-5 py-4 font-medium">
                        {order.customerName || order.customer_name || 'Pelanggan'}
                      </td>
                      <td className="px-5 py-4 text-[#665547]">
                        {formatOrderTime(order.createdAt || order.created_at)}
                      </td>
                      <td className="px-5 py-4 text-[#665547]">
                        {formatPaymentDisplay(order.paymentStatus ?? order.payment_status)}
                      </td>
                      <td className="px-5 py-4 text-right font-semibold">
                        {formatRupiah(Number(order.total ?? order.total_amount) || 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </main>
  )
}

export default Riwayat