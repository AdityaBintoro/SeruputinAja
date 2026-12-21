import { useState } from 'react'
import { useNavigate } from 'react-router'
import CheckoutForm from './CheckoutForm'
import OrderSummarySidebar from './OrderSummarySidebar'
import OrderSuccessView from './OrderStatusView'

const ORDERS_API_URL = 'http://localhost:3001/api/orders'
const SNAP_TOKEN_API_URL = 'http://localhost:3001/api/payments/snap-token'
const VERIFY_PAYMENT_API_URL = 'http://localhost:3001/api/payments/verify'

function getPaymentStatusLabel(status, fallback) {
  if (status === 'paid') return 'Lunas'
  if (status === 'pending') return 'Menunggu Pembayaran'
  if (status === 'unpaid') return 'Belum Bayar (Kasir)'
  return fallback
}

function CheckoutPage({ cartItems, cartTotal, onClearCart }) {
  const navigate = useNavigate()
  const [customerName, setCustomerName] = useState('')
  const [fulfillment, setFulfillment] = useState('dine-in')
  const [notes, setNotes] = useState('')
  const [payment, setPayment] = useState('gateway')
  const [cashConfirmed, setCashConfirmed] = useState(false)

  const [completedOrder, setCompletedOrder] = useState(null)
  const [storageError, setStorageError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const createOrderInApi = async (orderPayload) => {
    const response = await fetch(ORDERS_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(orderPayload),
    })

    const result = await response.json()
    if (!response.ok || !result.success) {
      throw new Error(result.message || 'Pesanan gagal dikirim ke server.')
    }

    const savedOrder = result.data
    return {
      ...orderPayload,
      ...savedOrder,
      id: savedOrder.id,
      customerName: savedOrder.customer_name ?? orderPayload.customerName,
      paymentMethod: orderPayload.paymentMethod,
      paymentStatus: getPaymentStatusLabel(
        savedOrder.payment_status,
        orderPayload.paymentStatus,
      ),
      total: Number(savedOrder.total ?? orderPayload.total),
      items: orderPayload.items,
    }
  }

  const openSnapPayment = async (orderObj) => {
    const response = await fetch(SNAP_TOKEN_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: orderObj.id,
        customerName: orderObj.customerName,
        items: orderObj.items,
      }),
    })

    const result = await response.json()
    if (!response.ok || !result.token) {
      throw new Error(result.message || 'Gagal membuat token Snap Midtrans.')
    }

    if (!window.snap || typeof window.snap.pay !== 'function') {
      if (result.redirectUrl) {
        window.location.assign(result.redirectUrl)
        return
      }
      throw new Error('Snap.js belum termuat. Coba refresh halaman.')
    }

    window.snap.pay(result.token, {
      onSuccess: () => {
        onClearCart()
        setCompletedOrder({
          ...orderObj,
          paymentStatus: 'Menunggu Pembayaran',
          status: 'Menunggu',
        })

        const verifyPayment = async () => {
          try {
            const verificationResponse = await fetch(VERIFY_PAYMENT_API_URL, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ orderId: orderObj.id }),
            })
            const verification = await verificationResponse.json()
            if (!verificationResponse.ok || !verification.success) {
              throw new Error(
                verification.message || 'Pembayaran berhasil, tetapi statusnya belum terverifikasi.',
              )
            }

            setCompletedOrder((current) => current?.id === orderObj.id
              ? {
                ...current,
                paymentStatus: verification.data?.paymentStatus || 'Menunggu Pembayaran',
                paymentVerificationError: undefined,
              }
              : current)
          } catch (error) {
            setCompletedOrder((current) => current?.id === orderObj.id
              ? {
                ...current,
                paymentVerificationError:
                  error.message || 'Pembayaran sedang menunggu verifikasi gateway.',
              }
              : current)
          }
        }

        verifyPayment()
      },
      onPending: () => {
        setStorageError(
          'Pembayaran masih pending. Selesaikan instruksi lalu tunggu konfirmasi server.',
        )
      },
      onError: () => {
        setStorageError('Pembayaran gagal diproses di Midtrans.')
      }
    })
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setStorageError('')

    if (payment === 'cash' && !cashConfirmed) {
      setStorageError('Centang konfirmasi pembayaran di kasir terlebih dahulu.')
      return
    }

    const baseOrder = {
      id: `ORD-${Date.now().toString().slice(-4)}`,
      invoiceId: `INV-${Date.now().toString().slice(-6)}`,
      customerName: customerName.trim(),
      fulfillment,
      notes: notes.trim(),
      paymentMethod: payment === 'gateway' ? 'Payment Gateway' : 'Bayar di Kasir',
      items: cartItems,
      total: cartTotal,
      createdAt: new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    }

    if (payment === 'gateway') {
      const orderToPay = {
        ...baseOrder,
        paymentStatus: 'Menunggu Pembayaran',
        status: 'Menunggu Pembayaran',
      }

      try {
        setIsSubmitting(true)
        const savedOrder = await createOrderInApi(orderToPay)
        await openSnapPayment(savedOrder)
      } catch (err) {
        setStorageError(err.message || 'Gagal memulai pembayaran Midtrans.')
      } finally {
        setIsSubmitting(false)
      }
      return
    }

    const cashOrder = {
      ...baseOrder,
      paymentStatus: 'Belum Bayar (Kasir)',
      status: 'Menunggu',
    }

    try {
      setIsSubmitting(true)
      const savedOrder = await createOrderInApi(cashOrder)
      onClearCart()
      setCashConfirmed(false)
      setCompletedOrder(savedOrder)
    } catch (err) {
      setStorageError(err.message || 'Pesanan gagal dikirim ke server Express.')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (completedOrder) {
    return <OrderSuccessView order={completedOrder} />
  }

  if (cartItems.length === 0) {
    return (
      <main className="mx-auto flex min-h-[calc(100vh-10rem)] max-w-2xl items-center px-6 py-16">
        <section className="w-full rounded-xl border border-[#39291f]/10 bg-[#f6efe4] p-8 text-center shadow-sm">
          <h1 className="text-3xl font-bold">Keranjang Anda Kosong</h1>
          <p className="mt-3 text-sm text-[#665547]">
            Tambahkan menu favorit Anda sebelum melanjutkan checkout.
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-6 rounded-md bg-tan px-6 py-3 text-sm font-medium text-white hover:brightness-110"
          >
            Pilih Menu
          </button>
        </section>
      </main>
    )
  }

  return (
    <main className="min-h-[calc(100vh-10rem)] bg-[#f5efe6]">
      <div className="mx-auto max-w-6xl px-6 py-10 md:py-14">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mb-6 text-sm font-medium text-[#665547] hover:text-tan"
        >
          ← Kembali ke menu
        </button>

        <div className="mb-8">
          <p className="text-sm font-medium text-tan">Selesaikan Pesanan</p>
          <h1 className="mt-1 text-3xl font-bold md:text-4xl">Checkout</h1>
        </div>
        {storageError && (
          <p role="alert" className="mb-5 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
            {storageError}
          </p>
        )}

        <form onSubmit={handleSubmit} className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
          <CheckoutForm
            customerName={customerName}
            onCustomerNameChange={setCustomerName}
            fulfillment={fulfillment}
            onFulfillmentChange={setFulfillment}
            notes={notes}
            onNotesChange={setNotes}
            payment={payment}
            onPaymentChange={setPayment}
            cashConfirmed={cashConfirmed}
            onCashConfirmedChange={setCashConfirmed}
          />

          <OrderSummarySidebar
            cartItems={cartItems}
            cartTotal={cartTotal}
            fulfillment={fulfillment}
            payment={payment}
            disabled={isSubmitting}
          />
        </form>
      </div>
    </main>
  )
}

export default CheckoutPage