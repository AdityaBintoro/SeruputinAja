import { useState } from 'react'
import { formatRupiah } from '../../utils/formatCurrency'

const PAYMENT_OPTIONS = [
  {
    group: 'QRIS',
    items: [
      { id: 'qris', label: 'QRIS', badge: 'QR', channel: 'qris' },
    ],
  },
  {
    group: 'E-Wallets',
    items: [
      { id: 'gopay', label: 'Gopay', badge: 'GP', channel: 'gopay' },
      { id: 'shopeepay', label: 'ShopeePay', badge: 'SP', channel: 'shopeepay' },
      { id: 'ovo', label: 'OVO', badge: 'OVO', channel: 'other_qris' },
      { id: 'linkaja', label: 'LinkAja', badge: 'LA', channel: 'other_qris' },
    ],
  },
]

function PaymentGatewayModal({
  order,
  paymentUrl,
  snapToken,
  provider = 'midtrans',
  onRequestPaymentUrl,
  onPayWithSnap,
  onConfirmPaid,
  onCancel,
  errorMessage,
  isSubmitting = false,
}) {
  const isMock = provider === 'mock'
  const [selectedOption, setSelectedOption] = useState(PAYMENT_OPTIONS[0].items[0])

  const triggerPayment = async (option) => {
    if (isSubmitting) return

    if (isMock) {
      await onConfirmPaid?.(option)
      return
    }

    if (typeof onPayWithSnap === 'function') {
      await onPayWithSnap({
        snapToken,
        paymentMethod: option.id,
        channel: option.channel,
      })
      return
    }

    if (paymentUrl) {
      window.location.assign(paymentUrl)
      return
    }

    if (typeof onRequestPaymentUrl === 'function') {
      const nextUrl = await onRequestPaymentUrl(option)
      if (nextUrl) {
        window.location.assign(nextUrl)
      }
    }
  }

  const canProceed =
    isMock ||
    typeof onPayWithSnap === 'function' ||
    Boolean(paymentUrl) ||
    typeof onRequestPaymentUrl === 'function'

  return (
    <main className="mx-auto flex min-h-[calc(100vh-10rem)] max-w-xl items-center px-6 py-14">
      <section className="w-full rounded-xl border border-[#39291f]/15 bg-[#f6efe4] p-6 shadow-sm md:p-8">
        <div className="flex items-center justify-between border-b border-[#39291f]/10 pb-4">
          <div>
            <span className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
              Menunggu Pembayaran
            </span>
            <h1 className="mt-2 text-2xl font-bold text-[#39291f]">
              Selesaikan Pembayaran
            </h1>
          </div>
          <div className="text-right">
            <p className="text-xs text-[#665547]">ID Invoice</p>
            <p className="font-mono text-sm font-semibold text-[#39291f]">
              {order?.invoiceId ?? '-'}
            </p>
          </div>
        </div>

        <div className="mt-5 rounded-lg border border-[#39291f]/10 bg-[#e9dfd1]/70 p-4 text-center">
          <p className="text-xs text-[#665547]">Total yang harus dibayar</p>
          <p className="mt-1 text-3xl font-bold text-tan">
            {formatRupiah(order?.total ?? 0)}
          </p>
          <p className="mt-1 text-xs text-[#665547]">
            Atas nama{' '}
            <span className="font-semibold">{order?.customerName ?? 'Pelanggan'}</span> (
            {order?.fulfillment === 'dine-in' ? 'Dine In' : 'Take Away'})
          </p>
        </div>

        {/* Bagian tengah: QRIS & E-Wallets saja */}
        <div className="mt-6 space-y-5 rounded-xl border border-[#39291f]/15 bg-white p-4">
          {PAYMENT_OPTIONS.map((section) => (
            <div key={section.group}>
              <h2 className="mb-2.5 text-sm font-semibold text-[#39291f]">
                {section.group}
              </h2>
              <div className="overflow-hidden rounded-lg border border-[#39291f]/15 divide-y divide-[#39291f]/10">
                {section.items.map((item) => {
                  const active = selectedOption.id === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={isSubmitting || !canProceed}
                      onClick={() => {
                        setSelectedOption(item)
                        triggerPayment(item)
                      }}
                      className={`flex w-full items-center justify-between px-4 py-3 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${
                        active ? 'bg-[#f6efe4]' : 'bg-white hover:bg-[#faf6f0]'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <span className="flex h-7 min-w-11 items-center justify-center rounded border border-[#39291f]/20 bg-[#f5efe6] px-2 text-[11px] font-bold text-[#39291f]">
                          {item.badge}
                        </span>
                        <span className="text-sm font-medium text-[#39291f]">
                          {item.label}
                        </span>
                      </span>
                      <span className="text-lg font-semibold text-tan" aria-hidden="true">
                        &rsaquo;
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 space-y-3">
          {errorMessage && (
            <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
              {errorMessage}
            </p>
          )}

          {isSubmitting && (
            <p className="text-center text-xs font-medium text-[#665547]">
              Menyiapkan {selectedOption.label}...
            </p>
          )}

          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="w-full rounded-md border border-[#39291f]/20 bg-white px-5 py-2.5 text-sm font-medium text-[#665547] transition hover:bg-[#e9dfd1]/50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Batalkan Pesanan
          </button>
        </div>
      </section>
    </main>
  )
}

export default PaymentGatewayModal