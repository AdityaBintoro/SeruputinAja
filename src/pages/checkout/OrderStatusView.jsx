import { useEffect, useState, useRef } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import ThermalReceipt from './ThermalReceipt.jsx'

const ORDERS_API_URL = 'http://localhost:3001/api/orders'
const VERIFY_PAYMENT_API_URL = 'http://localhost:3001/api/payments/verify'
const LAST_ORDER_STORAGE_KEY = 'seruputinaja_last_order'

function OrderStatusView({ order }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { orderId } = useParams()
  const routeOrder = order || location.state?.order
  const [currentOrder, setCurrentOrder] = useState(() => {
    if (routeOrder) return routeOrder
    try {
      const saved = sessionStorage.getItem(LAST_ORDER_STORAGE_KEY)
      const parsed = saved ? JSON.parse(saved) : null
      return parsed &&
        (
          String(parsed.id) === String(orderId) ||
          String(parsed.orderCode) === String(orderId) ||
          String(parsed.tracking_code) === String(orderId) ||
          String(parsed.trackingCode) === String(orderId)
        )
        ? parsed
        : null
    } catch {
      return null
    }
  })
  const [isLoading, setIsLoading] = useState(!routeOrder)
  const [loadError, setLoadError] = useState('')
  const [showReceipt, setShowReceipt] = useState(false)
  const receiptRef = useRef(null)
  const isPaidRef = useRef(false)

  const isPaid = currentOrder?.paymentStatus === 'Lunas'
  const isGatewayPayment = currentOrder?.paymentMethod === 'Payment Gateway'
  const lookupId =
    currentOrder?.orderCode ??
    currentOrder?.paymentReference ??
    routeOrder?.orderCode ??
    routeOrder?.paymentReference ??
    orderId ??
    order?.orderCode ??
    order?.paymentReference ??
    order?.id ??
    currentOrder?.id

  useEffect(() => {
    if (!routeOrder) return
    setCurrentOrder((prev) => {
      if (!prev) return routeOrder
      const keepPaid = prev.paymentStatus === 'Lunas' && routeOrder.paymentStatus !== 'Lunas'
      return {
        ...prev,
        ...routeOrder,
        paymentStatus: keepPaid ? 'Lunas' : routeOrder.paymentStatus ?? prev.paymentStatus,
      }
    })
  }, [routeOrder])

  useEffect(() => {
    if (!currentOrder) return
    try {
      sessionStorage.setItem(LAST_ORDER_STORAGE_KEY, JSON.stringify(currentOrder))
    } catch {
      // Abaikan jika storage penuh / diblokir
    }
  }, [currentOrder])

  useEffect(() => {
    isPaidRef.current = isPaid
  }, [isPaid])

  useEffect(() => {
    if (!isPaid || !showReceipt) return

    const frameId = requestAnimationFrame(() => {
      receiptRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })

    return () => cancelAnimationFrame(frameId)
  }, [isPaid, showReceipt])

  useEffect(() => {
    const targetId = orderId ?? routeOrder?.id ?? currentOrder?.id
    if (!targetId) return

    let active = true

    const syncOrderFromApi = async () => {
      try {
        const response = await fetch(`${ORDERS_API_URL}/${encodeURIComponent(targetId)}`)
        const result = await response.json()
        if (!response.ok || !result.success) {
          throw new Error(result.message || 'Gagal memuat detail pesanan.')
        }

        if (active) {
          setCurrentOrder((current) => {
            const latest = result.data
            const nextPaid = current?.paymentStatus === 'Lunas' || latest.paymentStatus === 'Lunas'
            return {
              ...current,
              ...latest,
              paymentStatus: nextPaid ? 'Lunas' : latest.paymentStatus,
              fulfillment: latest.fulfillment ?? current?.fulfillment,
              notes: latest.notes ?? current?.notes,
              paymentVerificationError: nextPaid ? undefined : current?.paymentVerificationError,
            }
          })
          setLoadError('')
        }
      } catch (error) {
        if (active) {
          setLoadError(error.message || 'Gagal memuat detail pesanan.')
        }
      } finally {
        if (active) setIsLoading(false)
      }
    }

    syncOrderFromApi()
    const intervalId = setInterval(syncOrderFromApi, 3000)

    return () => {
      active = false
      clearInterval(intervalId)
    }
  }, [orderId, routeOrder?.id, currentOrder?.id])

  useEffect(() => {
    if (!lookupId || !isGatewayPayment || isPaid) return

    let active = true
    let isVerifying = false

    const verifyPayment = async () => {
      if (isVerifying || isPaidRef.current) return
      isVerifying = true

      try {
        const response = await fetch(VERIFY_PAYMENT_API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId: order?.id ?? currentOrder?.id,
            orderCode: lookupId,
          }),
        })
        const result = await response.json().catch(() => ({}))

        if (!response.ok || !result.success) {
          throw new Error(result.message || 'Gagal memverifikasi pembayaran.')
        }

        if (active) {
          const verifiedStatus = result.data?.paymentStatus || result.paymentStatus
          setCurrentOrder((current) => ({
            ...current,
            ...(result.data || {}),
            paymentStatus: verifiedStatus || current?.paymentStatus,
            paymentVerificationError: undefined,
          }))
        }
      } catch (error) {
        if (active && !isPaidRef.current) {
          setCurrentOrder((current) => ({
            ...current,
            paymentVerificationError: error.message || 'Gagal memverifikasi pembayaran.',
          }))
        }
      } finally {
        isVerifying = false
      }
    }

    verifyPayment()
    const intervalId = setInterval(verifyPayment, 5000)

    return () => {
      active = false
      clearInterval(intervalId)
    }
  }, [lookupId, isGatewayPayment, isPaid, order?.id, currentOrder?.id])

  if (!currentOrder && isLoading) {
    return (
      <main className="mx-auto flex min-h-[calc(100vh-10rem)] max-w-xl items-center justify-center px-6 py-16 text-center">
        <p className="text-sm text-[#665547]">Memuat status pesanan...</p>
      </main>
    )
  }

  if (!currentOrder) {
    return (
      <main className="mx-auto flex min-h-[calc(100vh-10rem)] max-w-xl flex-col items-center justify-center px-6 py-16 text-center">
        <p role="alert" className="text-sm text-[#665547]">
          {loadError || 'Data pesanan tidak ditemukan.'}
        </p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mt-4 rounded-md border border-[#39291f]/20 bg-white px-5 py-2.5 text-sm font-medium text-[#39291f]"
        >
          Kembali ke Beranda
        </button>
      </main>
    )
  }

  const receiptOrder = {
    ...currentOrder,
    source: currentOrder?.source || 'web',
    paymentMethod: currentOrder?.paymentMethod || 'Web / Midtrans',
    total: currentOrder?.total ?? currentOrder?.totalAmount ?? 0,
  }

  return (
    <main className="mx-auto flex min-h-[calc(100vh-10rem)] max-w-2xl flex-col items-center justify-center px-6 py-16">
      <section className="w-full rounded-xl border border-[#39291f]/10 bg-[#f6efe4] p-8 text-center shadow-sm print:hidden">
        <div
          className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full text-3xl ${
            isPaid ? 'bg-[#dce7d1] text-[#4f7040]' : 'bg-amber-100 text-amber-800'
          }`}
        >
          {isPaid ? '✓' : '◷'}
        </div>
        <p className="mt-4 font-mono text-xs font-semibold text-tan">
          Nomor Antrean: {currentOrder.queueNumber || currentOrder.id}
        </p>
        <h1 className="mt-1 text-3xl font-bold">
          {isPaid
            ? 'Pesanan Diterima!'
            : isGatewayPayment
              ? 'Memverifikasi Pembayaran'
              : 'Menunggu Pembayaran Kasir'}
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#665547]">
          {isPaid
            ? 'Pembayaran berhasil dikonfirmasi. Pesanan Anda sudah masuk antrean dan segera diracik.'
            : isGatewayPayment
              ? 'Pembayaran Anda sedang diverifikasi. Halaman ini akan diperbarui otomatis setelah pembayaran terkonfirmasi.'
              : 'Pesanan Anda sudah dicatat. Silakan selesaikan pembayaran tunai di meja kasir.'}
        </p>
        {!isPaid && currentOrder.paymentVerificationError && (
          <p role="status" className="mx-auto mt-3 max-w-md text-xs text-amber-800">
            {currentOrder.paymentVerificationError}
          </p>
        )}
        {!isPaid && loadError && !currentOrder.paymentVerificationError && (
          <p role="status" className="mx-auto mt-3 max-w-md text-xs text-amber-800">
            {loadError}
          </p>
        )}

        <div className="mx-auto mt-6 max-w-sm space-y-1.5 rounded-lg border border-[#39291f]/10 bg-white p-4 text-left text-xs text-[#665547]">
          <div className="flex justify-between">
            <span>Atas Nama</span>
            <span className="font-semibold text-[#39291f]">{currentOrder.customerName}</span>
          </div>
          <div className="flex justify-between">
            <span>Tipe Pesanan</span>
            <span className="font-semibold text-[#39291f]">
              {currentOrder.fulfillment === 'dine-in' ? 'Dine In' : 'Take Away'}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Status Pembayaran</span>
            <span className="font-semibold text-tan">{currentOrder.paymentStatus}</span>
          </div>
        </div>

        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          {isPaid && (
            <button
              type="button"
              onClick={() => setShowReceipt((prev) => !prev)}
              className="rounded-md bg-tan px-6 py-3 text-sm font-medium text-white shadow-sm transition hover:brightness-110"
            >
              {showReceipt ? 'Sembunyikan Struk' : 'Cetak & Tampilkan Struk'}
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('/')}
            className="rounded-md border border-[#39291f]/20 bg-white px-6 py-3 text-sm font-medium text-[#39291f] hover:bg-[#e9dfd1]/50"
          >
            Kembali ke Beranda
          </button>
        </div>
      </section>

      {isPaid && showReceipt && (
        <div ref={receiptRef} className="mt-6 w-full scroll-mt-6">
          <ThermalReceipt
            order={receiptOrder}
            options={{
              storeName: 'SERUPUTINAJA',
              storeAddress: 'Jl. Contoh No. 12, Bekasi',
            }}
            onClose={() => setShowReceipt(false)}
          />
        </div>
      )}
    </main>
  )
}

export default OrderStatusView