import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { formatRupiah } from '../../utils/formatCurrency'
import CashPaymentModal from './CashPaymentModal'
import ThermalReceipt from '../checkout/ThermalReceipt'

const API_BASE = 'http://localhost:3001/api/orders'
const STATUS_TABS = ['Semua', 'Menunggu', 'Sedang Diramu', 'Siap Diambil', 'Selesai']
const NEXT_STATUS = {
  Menunggu: 'Sedang Diramu',
  'Sedang Diramu': 'Siap Diambil',
  'Siap Diambil': 'Selesai',
}

function getRawPaymentStatus(order) {
  return order?.paymentStatus ?? order?.payment_status ?? ''
}

function isPaidOrder(order) {
  const normalized = String(getRawPaymentStatus(order)).trim().toLowerCase()
  return normalized === 'lunas' || normalized === 'paid'
}

function getOrderAction(order) {
  if (!isPaidOrder(order)) {
    return { label: 'Konfirmasi Bayar', next: 'paid' }
  }

  const status = order.status || 'Menunggu'
  return NEXT_STATUS[status]
    ? { label: `Lanjut: ${NEXT_STATUS[status]}`, next: NEXT_STATUS[status] }
    : null
}

async function parseJsonSafe(response) {
  try {
    return await response.json()
  } catch {
    return null
  }
}

function Antrean() {
  const [orders, setOrders] = useState([])
  const [filter, setFilter] = useState('Semua')
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const [cashModalOrder, setCashModalOrder] = useState(null)
  const [cashReceived, setCashReceived] = useState('')
  const [submittingPay, setSubmittingPay] = useState(false)
  const [cashPaymentError, setCashPaymentError] = useState('')
  const [receiptOrder, setReceiptOrder] = useState(null)

  const isFetchingRef = useRef(false)

  const loadOrders = useCallback(async ({ silent = false } = {}) => {
    if (isFetchingRef.current) return
    isFetchingRef.current = true

    if (!silent) {
      setLoading(true)
    }

    try {
      const response = await fetch(API_BASE, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      })
      const result = await parseJsonSafe(response)

      if (!response.ok || !result?.success) {
        throw new Error(result?.message || 'Gagal memuat antrean.')
      }

      setOrders(Array.isArray(result.data) ? result.data : [])
      setError('')
    } catch (err) {
      if (!silent) {
        setError(err?.message || 'Tidak bisa terhubung ke server antrean Express.')
      }
    } finally {
      isFetchingRef.current = false
      if (!silent) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    loadOrders()

    const intervalId = setInterval(() => {
      loadOrders({ silent: true })
    }, 3000)

    return () => clearInterval(intervalId)
  }, [loadOrders])

  const visibleOrders = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('id-ID')
    return orders.filter((order) => {
      const status = order.status || 'Menunggu'
      const matchesFilter = filter === 'Semua' || status === filter
      const matchesSearch =
        !query ||
        [order.queueNumber, order.id, order.customerName]
          .filter(Boolean)
          .some((val) => String(val).toLocaleLowerCase('id-ID').includes(query))

      return matchesFilter && matchesSearch
    })
  }, [filter, orders, search])

  const activeCount = orders.filter((o) => o.status !== 'Selesai').length
  const brewingCount = orders.filter((o) => o.status === 'Sedang Diramu').length
  const unpaidCount = orders.filter((o) => !isPaidOrder(o)).length

  const replaceOrderInState = useCallback((updatedOrder) => {
    if (!updatedOrder?.id) return
    setOrders((prev) =>
      prev.map((item) => (item.id === updatedOrder.id ? { ...item, ...updatedOrder } : item))
    )
  }, [])

  const handleAction = async (order) => {
    const action = getOrderAction(order)
    if (!action) return

    if (action.next === 'paid') {
      setCashModalOrder(order)
      setCashReceived('')
      setCashPaymentError('')
      return
    }

    try {
      const response = await fetch(`${API_BASE}/${order.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
      })
      const result = await parseJsonSafe(response)

      if (!response.ok || !result?.success) {
        setError(result?.message || 'Gagal memperbarui status pesanan.')
        return
      }

      replaceOrderInState(result.data)
      setError('')
    } catch {
      setError('Gagal memperbarui status ke server Express.')
    }
  }

  const closeCashModal = () => {
    if (submittingPay) return
    setCashModalOrder(null)
    setCashReceived('')
    setCashPaymentError('')
  }

  const handleConfirmCashPayment = async (e) => {
    e.preventDefault()
    if (!cashModalOrder || submittingPay) return

    const total = Number(cashModalOrder.total || 0)
    const received = Number(cashReceived)

    if (!Number.isFinite(received) || received < total) {
      setCashPaymentError('Nominal uang belum mencukupi total tagihan.')
      return
    }

    setSubmittingPay(true)
    try {
      const response = await fetch(`${API_BASE}/${cashModalOrder.id}/pay`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentMethod: 'Tunai',
          cashReceived: received,
          changeAmount: received - total,
        }),
      })
      const result = await parseJsonSafe(response)

      if (!response.ok || !result?.success) {
        throw new Error(result?.message || 'Gagal mengonfirmasi pembayaran tunai.')
      }

      replaceOrderInState({
        ...result.data,
        paymentStatus: result.data?.paymentStatus || 'Lunas',
      })
      setReceiptOrder({
        ...result.data,
        source: 'kasir',
        paidAmount: received,
        changeAmount: received - total,
      })
      setCashModalOrder(null)
      setCashReceived('')
      setCashPaymentError('')
      setError('')
    } catch (err) {
      setCashPaymentError(
        err?.message || 'Gagal mengonfirmasi pembayaran tunai ke server Express.'
      )
    } finally {
      setSubmittingPay(false)
    }
  }

  return (
    // Main content
    <main className="flex-1 bg-[#f5efe6] px-4 py-8 text-[#39291f] md:px-8 md:py-12">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-tan">
              Bar &amp; Kasir · SeruputinAja
            </p>
            <h1 className="mt-1 text-3xl font-bold md:text-4xl">Papan Antrean</h1>
            <p className="mt-1.5 text-sm text-[#665547]">
              Pantau pesanan masuk, status racikan, dan konfirmasi pembayaran pelanggan.
            </p>
          </div>
          <label className="w-full sm:max-w-xs">
            <span className="sr-only">Cari antrean atau nama</span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari #01 atau nama pelanggan"
              className="w-full rounded-xl border border-[#39291f]/15 bg-white px-4 py-2.5 text-sm outline-none transition focus:border-tan"
            />
          </label>
        </div>

        <section className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#39291f]/10 bg-white p-4 shadow-xs">
            <p className="text-xs font-medium text-[#665547]">Antrean Aktif</p>
            <p className="mt-1 text-2xl font-bold">{activeCount}</p>
          </div>
          <div className="rounded-2xl border border-[#39291f]/10 bg-white p-4 shadow-xs">
            <p className="text-xs font-medium text-[#665547]">Sedang Diramu</p>
            <p className="mt-1 text-2xl font-bold text-tan">{brewingCount}</p>
          </div>
          <div className="rounded-2xl border border-[#39291f]/10 bg-white p-4 shadow-xs">
            <p className="text-xs font-medium text-[#665547]">Belum Lunas</p>
            <p className="mt-1 text-2xl font-bold text-amber-800">{unpaidCount}</p>
          </div>
        </section>
     
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
          <div className="flex rounded-xl border border-[#39291f]/10 bg-white p-1">
            {STATUS_TABS.map((tab) => {
              const isActive = filter === tab
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                    isActive
                      ? 'bg-[#39291f] text-white'
                      : 'text-[#665547] hover:bg-[#f5efe6]'
                  }`}
                >
                  {tab}
                </button>
              )
            })}
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
          >
            {error}
          </p>
        )}

        {loading ? (
          <section className="mt-4 rounded-2xl border border-[#39291f]/10 bg-white px-6 py-12 text-center text-sm text-[#665547]">
            Memuat antrean pesanan...
          </section>
        ) : visibleOrders.length === 0 ? (
          <section className="mt-4 rounded-2xl border border-dashed border-[#39291f]/20 bg-white px-6 py-14 text-center">
            <p className="text-base font-bold">
              {search ? 'Antrean tidak ditemukan' : `Tidak ada pesanan ${filter.toLowerCase()}`}
            </p>
            <p className="mt-1 text-xs text-[#665547]">
              Pesanan baru akan muncul setelah pesanan dibuat atau pelanggan melakukan checkout.
            </p>
          </section>
        ) : (
          <section className="mt-4 grid gap-4 md:grid-cols-2">
            {visibleOrders.map((order) => {
              const status = order.status || 'Menunggu'
              const action = getOrderAction(order)
              const isPaid = isPaidOrder(order)
              const paymentBadgeText = isPaid
                ? 'Lunas'
                : getRawPaymentStatus(order) || 'Belum bayar'

              return (
                <article
                  key={order.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#39291f]/10 bg-white p-5 shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3 border-b border-[#39291f]/10 pb-3.5">
                      <div className="flex items-center gap-3">
                        <span className="flex h-11 min-w-12 items-center justify-center rounded-xl bg-[#39291f] px-2.5 font-mono text-base font-bold text-[#f5efe6]">
                          {order.queueNumber || order.id}
                        </span>
                        <div>
                          <h2 className="text-base font-bold leading-tight">
                            {order.customerName || 'Pelanggan'}
                          </h2>
                          <p className="mt-0.5 text-xs text-[#665547]">
                            {order.fulfillment === 'dine-in' ? 'Dine In' : 'Take Away'}
                            {order.createdAt ? ` · ${order.createdAt}` : ''}
                            {order.paymentMethod ? ` · ${order.paymentMethod}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            isPaid
                              ? 'bg-[#e6efdf] text-[#456239]'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {paymentBadgeText}
                        </span>
                        <span className="rounded-full bg-[#f5efe6] px-2.5 py-0.5 text-[11px] font-semibold text-[#39291f]">
                          {status}
                        </span>
                      </div>
                    </div>

                    <ul className="mt-3.5 space-y-2">
                      {(order.items || []).map((item, idx) => (
                        <li
                          key={`${order.id}-${item.id || item.name}-${idx}`}
                          className="flex items-baseline justify-between gap-3 text-sm"
                        >
                          <span>
                            <strong className="font-semibold">{item.quantity}x</strong> {item.name}
                          </span>
                          <span className="shrink-0 text-xs font-medium text-[#665547]">
                            {formatRupiah((item.price || 0) * (item.quantity || 0))}
                          </span>
                        </li>
                      ))}
                    </ul>

                    {order.notes && (
                      <p className="mt-3 rounded-lg bg-[#f5efe6] px-3 py-2 text-xs text-[#39291f]">
                        <span className="font-semibold">Catatan:</span> {order.notes}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#39291f]/10 pt-3.5">
                    <div>
                      <p className="text-[11px] text-[#665547]">Total Pesanan</p>
                      <p className="text-base font-bold text-tan">
                        {formatRupiah(order.total || 0)}
                      </p>
                    </div>

                    <div className="flex gap-2">
                      {isPaid && (
                        <button
                          type="button"
                          onClick={() => setReceiptOrder({ ...order, source: 'kasir' })}
                          className="rounded-xl border border-[#39291f]/15 px-3 py-2.5 text-xs font-semibold text-[#39291f] transition hover:bg-[#f5efe6]"
                        >
                          Cetak Struk
                        </button>
                      )}
                      {action && (
                        <button
                          type="button"
                          onClick={() => handleAction(order)}
                          className="rounded-xl bg-[#39291f] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#574233]"
                        >
                          {action.label}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              )
            })}
          </section>
        )}
      </div>

      <CashPaymentModal
        order={cashModalOrder}
        cashReceived={cashReceived}
        submitting={submittingPay}
        errorMessage={cashPaymentError}
        onChangeCash={(value) => {
          setCashReceived(value)
          setCashPaymentError('')
        }}
        onClose={closeCashModal}
        onConfirm={handleConfirmCashPayment}
      />
      {receiptOrder && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl bg-[#f5efe6] p-4">
            <ThermalReceipt
              order={receiptOrder}
              options={{
                storeName: 'SERUPUTINAJA',
                storeAddress: 'Jl. Asoka No. 12, Bekasi',
              }}
              onClose={() => setReceiptOrder(null)}
            />
          </div>
        </div>
      )}
    </main>
  )
}

export default Antrean