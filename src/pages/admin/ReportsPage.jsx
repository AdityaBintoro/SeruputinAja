import { useEffect, useMemo, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatRupiah } from '../../utils/formatCurrency'

const API_BASE_URL = 'http://localhost:3001/api'

function getLocalDateKey(order) {
  const raw = order?.created_at || order?.raw_created_at || order?.date
  if (raw) {
    const dt = new Date(raw)
    if (!Number.isNaN(dt.getTime())) {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(dt)
      const y = parts.find((p) => p.type === 'year')?.value
      const m = parts.find((p) => p.type === 'month')?.value
      const d = parts.find((p) => p.type === 'day')?.value
      if (y && m && d) return `${y}-${m}-${d}`
    }
    const isoMatch = String(raw).match(/^(\d{4}-\d{2}-\d{2})/)
    if (isoMatch) return isoMatch[1]
  }
  return ''
}

function getOrderTotal(order) {
  return Number(order?.total ?? order?.total_price ?? 0) || 0
}

function isPaidOrCompleted(order) {
  const status = String(order?.status || '').toLowerCase()
  const payStatus = String(order?.payment_status || order?.paymentStatus || '').toLowerCase()
  return (
    status === 'selesai' ||
    status === 'completed' ||
    payStatus === 'paid' ||
    payStatus === 'lunas'
  )
}

export default function ReportsPage() {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [periodMode, setPeriodMode] = useState('all') // 'all' | 'day' | 'month' | 'range'
  const [selectedDay, setSelectedDay] = useState(() =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())
  )
  const [selectedMonth, setSelectedMonth] = useState(() =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
    }).format(new Date())
  )
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [status, setStatus] = useState('all')
  const [query, setQuery] = useState('')

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')

    const token = localStorage.getItem('staff_token')
    const headers = token ? { Authorization: `Bearer ${token}` } : {}

    fetch(`${API_BASE_URL}/orders?all=true&limit=100`, { headers })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}))
        if (!res.ok || json.success === false) {
          throw new Error(json.message || 'Gagal memuat laporan.')
        }
        return Array.isArray(json) ? json : Array.isArray(json.data) ? json.data : []
      })
      .then((list) => {
        if (active) setOrders(list)
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Gagal memuat laporan.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()

    return orders.filter((order) => {
      const orderStatus = String(order?.status || '').trim()
      if (status !== 'all' && orderStatus.toLowerCase() !== status.toLowerCase()) {
        return false
      }

      const dateKey = getLocalDateKey(order)
      if (periodMode === 'day') {
        if (!dateKey || dateKey !== selectedDay) return false
      } else if (periodMode === 'month') {
        if (!dateKey || !dateKey.startsWith(selectedMonth)) return false
      } else if (periodMode === 'range') {
        if (startDate && (!dateKey || dateKey < startDate)) return false
        if (endDate && (!dateKey || dateKey > endDate)) return false
      }

      if (q) {
        const code = String(order?.order_code || order?.orderCode || '').toLowerCase()
        const customer = String(order?.customer_name || order?.customerName || '').toLowerCase()
        if (!code.includes(q) && !customer.includes(q)) return false
      }

      return true
    })
  }, [orders, periodMode, selectedDay, selectedMonth, startDate, endDate, status, query])

  useEffect(() => {
    setPage(1)
  }, [periodMode, selectedDay, selectedMonth, startDate, endDate, status, query, pageSize])

  const totalFiltered = filtered.length
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize))
  const safePage = Math.min(page, totalPages)

  const pagedOrders = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return filtered.slice(start, start + pageSize)
  }, [filtered, safePage, pageSize])

  const summary = useMemo(() => {
    let grossRevenue = 0
    let realizedRevenue = 0
    let completedCount = 0
    let cancelledCount = 0

    for (const order of filtered) {
      const amount = getOrderTotal(order)
      const st = String(order?.status || '').toLowerCase()
      if (st !== 'dibatalkan' && st !== 'cancelled' && st !== 'canceled') {
        grossRevenue += amount
      }
      if (st === 'selesai' || st === 'completed' || st === 'done') {
        completedCount += 1
      }
      if (st === 'dibatalkan' || st === 'cancelled' || st === 'canceled') {
        cancelledCount += 1
      }
      if (isPaidOrCompleted(order)) {
        realizedRevenue += amount
      }
    }

    return {
      count: filtered.length,
      grossRevenue,
      realizedRevenue,
      completedCount,
      cancelledCount,
    }
  }, [filtered])

  const handleExportCsv = () => {
    const rows = [
      ['id', 'tanggal', 'order_code', 'customer_name', 'status', 'payment_status', 'total'],
      ...filtered.map((order, idx) => [
        order?.id ?? idx + 1,
        getLocalDateKey(order),
        order?.order_code ?? order?.orderCode ?? '',
        order?.customer_name ?? order?.customerName ?? '',
        order?.status ?? '',
        order?.paymentStatus ?? order?.payment_status ?? '',
        getOrderTotal(order),
      ]),
    ]

    const csv = rows
      .map((cols) => cols.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n')

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `laporan-seruputinaja-${periodMode}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Card className="rounded-2xl border-[#e5dccb] bg-white">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-base text-[#2b1e16]">Rekap & Laporan Transaksi</CardTitle>
        <Button type="button" size="sm" onClick={handleExportCsv} disabled={filtered.length === 0}>
          Export CSV
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        {error && <p className="text-sm text-red-700">{error}</p>}

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={periodMode}
            onChange={(e) => setPeriodMode(e.target.value)}
            className="h-9 rounded-lg border border-[#e5dccb] bg-white px-2.5 text-sm text-[#2b1e16]"
          >
            <option value="all">Semua periode</option>
            <option value="day">Per hari</option>
            <option value="month">Per bulan</option>
            <option value="range">Rentang tanggal</option>
          </select>

          {periodMode === 'day' && (
            <Input
              type="date"
              value={selectedDay}
              onChange={(e) => setSelectedDay(e.target.value)}
              className="w-44"
            />
          )}

          {periodMode === 'month' && (
            <Input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="w-44"
            />
          )}

          {periodMode === 'range' && (
            <>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-40"
              />
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-40"
              />
            </>
          )}

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-9 rounded-lg border border-[#e5dccb] bg-white px-2.5 text-sm text-[#2b1e16]"
          >
            <option value="all">Semua status</option>
            <option value="Menunggu">Menunggu</option>
            <option value="Sedang Diramu">Sedang Diramu</option>
            <option value="Siap Diambil">Siap Diambil</option>
            <option value="Selesai">Selesai</option>
            <option value="Dibatalkan">Dibatalkan</option>
          </select>

          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari kode / pelanggan..."
            className="w-52"
          />

          <select
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
            className="h-9 rounded-lg border border-[#e5dccb] bg-white px-2.5 text-sm text-[#2b1e16]"
          >
            <option value={10}>10 / hal</option>
            <option value={25}>25 / hal</option>
            <option value={50}>50 / hal</option>
          </select>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#e5dccb] bg-[#faf7f1] p-3">
            <div className="text-xs text-[#6f5847]">Total Transaksi</div>
            <div className="mt-1 text-xl font-semibold text-[#2b1e16]">{summary.count}</div>
          </div>
          <div className="rounded-xl border border-[#e5dccb] bg-[#faf7f1] p-3">
            <div className="text-xs text-[#6f5847]">Pendapatan Terealisasi</div>
            <div className="mt-1 text-xl font-semibold tabular-nums text-[#2b1e16]">
              {formatRupiah(summary.realizedRevenue)}
            </div>
          </div>
          <div className="rounded-xl border border-[#e5dccb] bg-[#faf7f1] p-3">
            <div className="text-xs text-[#6f5847]">Selesai / Dibatalkan</div>
            <div className="mt-1 text-xl font-semibold text-[#2b1e16]">
              {summary.completedCount} / {summary.cancelledCount}
            </div>
          </div>
          <div className="rounded-xl border border-[#e5dccb] bg-[#faf7f1] p-3">
            <div className="text-xs text-[#6f5847]">Nilai Order (Non-Batal)</div>
            <div className="mt-1 text-xl font-semibold tabular-nums text-[#2b1e16]">
              {formatRupiah(summary.grossRevenue)}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#e5dccb] text-xs text-[#6f5847]">
              <tr>
                <th className="py-2 pr-3">Tanggal</th>
                <th className="py-2 pr-3">Order</th>
                <th className="py-2 pr-3">Pelanggan</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Pembayaran</th>
                <th className="py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1eadc]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-[#6f5847]">
                    Memuat laporan...
                  </td>
                </tr>
              ) : pagedOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-[#6f5847]">
                    Tidak ada transaksi pada filter ini.
                  </td>
                </tr>
              ) : (
                pagedOrders.map((order, idx) => (
                  <tr key={order.id ?? idx}>
                    <td className="py-2 pr-3 text-xs text-[#6f5847]">
                      {getLocalDateKey(order) || '-'}
                    </td>
                    <td className="py-2 pr-3 font-medium">
                      #{order.order_code || order.orderCode || order.id || idx + 1}
                    </td>
                    <td className="py-2 pr-3">
                      {order.customer_name || order.customerName || '-'}
                    </td>
                    <td className="py-2 pr-3">{order.status || '-'}</td>
                    <td className="py-2 pr-3">
                      {order.paymentStatus || order.payment_status || '-'}
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {formatRupiah(getOrderTotal(order))}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between text-xs text-[#6f5847]">
          <span>
            Halaman {safePage} dari {totalPages} ({totalFiltered} data)
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Prev
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}