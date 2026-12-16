import { useEffect, useState } from 'react'
import { validateCustomerName } from '../../utils/orderValidation'

const PAYMENT_OPTIONS = [
  ['gateway', 'Payment Gateway', 'QRIS, E-Wallet, atau Virtual Account'],
  ['cash', 'Bayar di Kasir', 'Tunai langsung saat pemesanan'],
]

function CheckoutForm({
  customerName,
  onCustomerNameChange,
  onCustomerNameValidChange,
  fulfillment,
  onFulfillmentChange,
  notes,
  onNotesChange,
  payment,
  onPaymentChange,
  cashConfirmed,
  onCashConfirmedChange,
}) {
  const [touched, setTouched] = useState(false)
  const check = validateCustomerName(customerName)
  const showNameError = (touched || customerName.length > 0) && !check.valid

  useEffect(() => {
    if (typeof onCustomerNameValidChange === 'function') {
      onCustomerNameValidChange(check.valid)
    }
  }, [check.valid, onCustomerNameValidChange])

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-[#39291f]/10 bg-[#f6efe4] p-5 md:p-6">
        <h2 className="text-lg font-semibold">Detail Pesanan</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="text-sm font-medium">
            <label className="block">
              Atas nama siapa
              <input
                type="text"
                name="customerName"
                required
                value={customerName}
                onChange={(e) => {
                  onCustomerNameChange(e.target.value)
                  if (!touched) setTouched(true)
                }}
                onBlur={() => setTouched(true)}
                aria-invalid={showNameError}
                className={`mt-2 w-full rounded-md border bg-white px-4 py-3 font-normal outline-none ${showNameError
                    ? 'border-red-500 focus:border-red-500'
                    : 'border-[#39291f]/20 focus:border-tan'
                  }`}
                placeholder="Contoh: Adit"
              />
            </label>
            {showNameError && (
              <p className="mt-1.5 text-xs font-normal text-red-600">
                {check.error}
              </p>
            )}
          </div>

          <label className="text-sm font-medium">
            Tipe pesanan
            <select
              value={fulfillment}
              onChange={(e) => onFulfillmentChange(e.target.value)}
              className="mt-2 w-full rounded-md border border-[#39291f]/20 bg-white px-4 py-3 font-normal outline-none focus:border-tan"
            >
              <option value="dine-in">Dine In (Makan di Tempat)</option>
              <option value="take-away">Take Away (Bawa Pulang)</option>
            </select>
          </label>

          <label className="text-sm font-medium sm:col-span-2">
            Catatan pesanan (opsional)
            <input
              type="text"
              name="notes"
              value={notes}
              onChange={(e) => onNotesChange(e.target.value)}
              className="mt-2 w-full rounded-md border border-[#39291f]/20 bg-white px-4 py-3 font-normal outline-none focus:border-tan"
              placeholder="Contoh: Less sugar, es dipisah"
            />
          </label>
        </div>
      </section>

      <section className="rounded-xl border border-[#39291f]/10 bg-[#f6efe4] p-5 md:p-6">
        <h2 className="text-lg font-semibold">Metode Pembayaran</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {PAYMENT_OPTIONS.map(([value, title, description]) => (
            <label
              key={value}
              className={`cursor-pointer rounded-lg border p-4 transition ${payment === value
                ? 'border-tan bg-tan/5'
                : 'border-[#39291f]/15 bg-white'
                }`}
            >
              <input
                type="radio"
                name="payment"
                value={value}
                checked={payment === value}
                onChange={() => {
                  onPaymentChange(value)
                  if (value !== 'cash') {
                    onCashConfirmedChange(false)
                  }
                }}
                className="mr-2 accent-[#8b5e3c]"
              />
              <span className="font-semibold">{title}</span>
              <span className="mt-1 block pl-6 text-xs text-[#665547]">{description}</span>
            </label>
          ))}
        </div>

        {payment === 'cash' && (
          <div className="mt-4 rounded-lg border border-[#39291f]/15 bg-white p-4">
            <p className="text-sm font-medium text-[#39291f]">
              Konfirmasi Pembayaran di Kasir
            </p>
            <p className="mt-1 text-xs text-[#665547]">
              Pesanan masuk antrean dengan status belum lunas dan baru divalidasi lunas setelah pembayaran diterima kasir.
            </p>
            <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={cashConfirmed}
                onChange={(e) => onCashConfirmedChange(e.target.checked)}
                className="mt-1 accent-[#8b5e3c]"
              />
              <span>Saya mengonfirmasi akan melakukan pembayaran tunai langsung di kasir.</span>
            </label>
          </div>
        )}
      </section>
    </div>
  )
}

export default CheckoutForm