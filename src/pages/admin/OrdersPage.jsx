import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { formatRupiah } from '../../utils/formatCurrency'

const API_BASE_URL = 'http://localhost:3001/api'
const ARCHIVE_STATUSES = new Set([
  'completed',
  'done',
  'cancelled',
  'canceled',
  'selesai',
  'batal',
])

export default function OrdersPage() {
  const [orders, setOrders] = useState([])
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(10)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')

    const timeoutId = window.setTimeout(async () => {
      try {
        const token = localStorage.getItem('staff_token')
        const headers = token ? { Authorization: `Bearer ${token}` } : {}
        const params = new URLSearchParams({
          all: 'true',
          status: 'active',
          search: query,
          page: String(page),
          limit: String(limit),
        })

        const res = await fetch(`${API_BASE_URL}/orders?${params}`, { headers })
        const result = await res.json().catch(() => ({}))
        if (!res.ok || result.success === false) {
          throw new Error(result.message || 'Gagal memuat pesanan aktif.')
        }
        if (!active) return

        const rawList = Array.isArray(result.data) ? result.data : []
        const activeList = rawList.filter(
          (item) => !ARCHIVE_STATUSES.has(String(item?.status || '').toLowerCase())
        )

        const serverTotal = result.pagination?.total
        const serverTotalPages = result.pagination?.totalPages

        setOrders(activeList)
        if (typeof serverTotal === 'number' && typeof serverTotalPages === 'number') {
          setTotal(serverTotal)
          setTotalPages(Math.max(1, serverTotalPages))
        } else {
          setTotal(activeList.length)
          setTotalPages(Math.max(1, Math.ceil(activeList.length / limit)))
        }
      } catch (err) {
        if (active) setError(err?.message || 'Gagal memuat pesanan aktif.')
      } finally {
        if (active) setLoading(false)
      }
    }, 300)

    return () => {
      active = false
      window.clearTimeout(timeoutId)
    }
  }, [query, page, limit])

  const safePage = Math.min(page, totalPages)

  return (
    <Card className="rounded-2xl border-[#e5dccb] bg-white">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-base text-[#2b1e16]">Antrean Pesanan Aktif</CardTitle>
        <div className="flex flex-wrap gap-2">
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setPage(1)
            }}
            placeholder="Cari kode / pelanggan..."
            className="w-52"
          />
          <select
            value={limit}
            onChange={(e) => {
              setLimit(Number(e.target.value))
              setPage(1)
            }}
            className="h-9 rounded-lg border border-[#e5dccb] bg-white px-2.5 text-sm text-[#2b1e16]"
          >
            <option value={10}>10 / hal</option>
            <option value={25}>25 / hal</option>
            <option value={50}>50 / hal</option>
          </select>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && <p className="text-sm text-red-700">{error}</p>}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#e5dccb] text-xs text-[#6f5847]">
              <tr>
                <th className="py-2 pr-3">Order</th>
                <th className="py-2 pr-3">Pelanggan</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1eadc]">
              {loading ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-[#6f5847]">
                    Memuat antrean...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-[#6f5847]">
                    Tidak ada pesanan aktif.
                  </td>
                </tr>
              ) : (
                orders.map((order, idx) => (
                  <tr key={order.id ?? idx}>
                    <td className="py-2.5 pr-3 font-medium">
                      #{order.order_code || order.id || idx + 1}
                    </td>
                    <td className="py-2.5 pr-3">{order.customer_name || '-'}</td>
                    <td className="py-2.5 pr-3">{order.status || 'pending'}</td>
                    <td className="py-2.5 text-right tabular-nums">
                      {formatRupiah(order.total_price ?? order.total ?? 0)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between text-xs text-[#6f5847]">
          <span>
            Halaman {safePage} dari {totalPages} ({total} data)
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