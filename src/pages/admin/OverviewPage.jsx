import { useCallback, useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import KpiCards from './KpiCards'
import { formatRupiah } from '../../utils/formatCurrency'

const API_BASE_URL = 'http://localhost:3001/api'

function buildHeaders() {
  const headers = {}
  const token = localStorage.getItem('staff_token')
  if (token) headers.Authorization = `Bearer ${token}`
  return headers
}

async function parseJsonSafe(response) {
  const text = await response.text()
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    return { message: text }
  }
}

function getOrderSortTimestamp(order) {
  const raw = order?.created_at || order?.createdAt || order?.paid_at || order?.paidAt || ''
  if (raw) {
    const parsed = new Date(raw)
    if (!Number.isNaN(parsed.getTime())) return parsed.getTime()
  }
  return 0
}

export default function OverviewPage() {
  const [stats, setStats] = useState(null)
  const [todayOrders, setTodayOrders] = useState([])
  const [isFallbackOrders, setIsFallbackOrders] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadOverview = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const headers = buildHeaders()
      const [ordersRes, menuRes] = await Promise.allSettled([
        fetch(`${API_BASE_URL}/orders?all=true&limit=100`, { headers }),
        fetch(`${API_BASE_URL}/menu`, { headers }),
      ])

      const orders = []
      let ordersError = ''
      if (ordersRes.status === 'fulfilled') {
        const payload = await parseJsonSafe(ordersRes.value)
        if (!ordersRes.value.ok || payload.success === false) {
          ordersError = payload.message || `Gagal memuat pesanan (${ordersRes.value.status})`
        } else {
          const list = Array.isArray(payload.data) ? payload.data : Array.isArray(payload) ? payload : []
          orders.push(...list)
        }
      } else {
        ordersError = ordersRes.reason?.message || 'Gagal memuat pesanan.'
      }

      const menus = []
      let menuError = ''
      if (menuRes.status === 'fulfilled') {
        const payload = await parseJsonSafe(menuRes.value)
        if (!menuRes.value.ok || payload.success === false) {
          menuError = payload.message || `Gagal memuat menu (${menuRes.value.status})`
        } else {
          const list = Array.isArray(payload.data) ? payload.data : Array.isArray(payload) ? payload : []
          menus.push(...list)
        }
      } else {
        menuError = menuRes.reason?.message || 'Gagal memuat menu.'
      }

      const now = new Date()
      const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`

      const filteredToday = orders.filter((order) => {
        const raw = order?.created_at || order?.createdAt || ''
        if (!raw) return false
        const parsed = new Date(raw)
        if (!Number.isNaN(parsed.getTime())) {
          const localKey = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(
            parsed.getDate()
          ).padStart(2, '0')}`
          return localKey === todayKey
        }
        return String(raw).slice(0, 10) === todayKey
      })

      const fallbackOrders = [...orders].sort((a, b) => {
        const diff = getOrderSortTimestamp(b) - getOrderSortTimestamp(a)
        if (diff !== 0) return diff
        return (Number(b?.id) || 0) - (Number(a?.id) || 0)
      })

      const displayOrders = filteredToday.length > 0 ? filteredToday : fallbackOrders
      const revenue = displayOrders.reduce((sum, order) => {
        const status = String(order?.status || '').toLowerCase()
        if (
          status === 'cancelled' ||
          status === 'canceled' ||
          status === 'dibatalkan' ||
          status === 'batal'
        ) {
          return sum
        }
        return sum + (Number(order?.total_price ?? order?.total ?? 0) || 0)
      }, 0)

      const activeMenus = menus.filter(
        (item) => item?.is_available !== false && item?.active !== false
      )

      setStats([
        {
          id: 'orders',
          label: 'Pesanan Hari Ini',
          value: String(filteredToday.length),
          sub: `Total tercatat: ${orders.length} pesanan`,
        },
        {
          id: 'revenue',
          label: 'Pendapatan',
          value: formatRupiah(revenue),
          sub: filteredToday.length > 0 ? 'Akumulasi hari ini' : 'Fallback total non-batal',
        },
        {
          id: 'menu',
          label: 'Menu Aktif',
          value: String(activeMenus.length || menus.length),
          sub: 'Siap dijual di kasir & katalog',
        },
      ])

      setIsFallbackOrders(filteredToday.length === 0 && orders.length > 0)
      setTodayOrders(displayOrders.slice(0, 5))

      if (ordersError && menuError) {
        setError(ordersError)
      } else if (ordersError) {
        setError(ordersError)
      } else if (menuError) {
        setError(menuError)
      }
    } catch (err) {
      setError(err?.message || 'Gagal memuat data ringkasan.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadOverview()
  }, [loadOverview])

  return (
    <div className="space-y-5">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <KpiCards stats={stats ?? undefined} />

      <Card className="rounded-2xl border-[#e5dccb] bg-white">
        <CardHeader className="flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base text-[#2b1e16]">Pesanan Hari Ini</CardTitle>
            {isFallbackOrders && (
              <p className="mt-0.5 text-xs text-[#7c6553]">
                Belum ada order hari ini — menampilkan order terakhir.
              </p>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-[#6f5847]">Memuat data...</p>
          ) : todayOrders.length === 0 ? (
            <p className="text-sm text-[#6f5847]">Belum ada pesanan hari ini.</p>
          ) : (
            <div className="divide-y divide-[#efe7da] text-sm">
              {todayOrders.map((order, idx) => (
                <div key={order.id ?? idx} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-medium text-[#2b1e16]">
                      #{order.order_code || order.id || idx + 1} · {order.customer_name || 'Pelanggan'}
                    </p>
                    <p className="text-xs text-[#7c6553]">{order.status || 'pending'}</p>
                  </div>
                  <p className="font-semibold tabular-nums text-[#2b1e16]">
                    {formatRupiah(order.total_price ?? order.total ?? 0)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}