import { useMemo } from 'react'
import { formatRupiah } from '../../utils/formatCurrency'

const QUICK_DENOMINATIONS = [20000, 50000, 100000]

function CashPaymentModal({
  order,
  cashReceived,
  submitting,
  errorMessage,
  onChangeCash,
  onClose,
  onConfirm,
}) {
  const total = Number(order?.total || 0)

  const received = useMemo(() => {
    if (String(cashReceived).trim() === '') return Number.NaN
    return Number(cashReceived)
  }, [cashReceived])

  const isEnough = Number.isFinite(received) && received >= total && total >= 0
  const change = isEnough ? received - total : 0
  const shortage = Math.max(0, total - (Number.isFinite(received) ? received : 0))

  const quickAmounts = useMemo(() => {
    const candidates = [total, ...QUICK_DENOMINATIONS].filter((n) => n >= total && n > 0)
    return Array.from(new Set(candidates))
  }, [total])

  if (!order) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cash-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <form
        onSubmit={onConfirm}
        className="w-full max-w-md rounded-2xl border border-[#39291f]/15 bg-white p-6 text-[#39291f] shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#39291f]/10 pb-3.5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-tan">
              Pembayaran Tunai · Antrean #{order.queueNumber || order.id}
            </p>
            <h2 id="cash-modal-title" className="mt-0.5 text-lg font-bold">
              {order.customerName || 'Pelanggan'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg px-2 py-1 text-xs font-semibold text-[#665547] hover:bg-[#f5efe6] disabled:opacity-40"
          >
            Tutup
          </button>
        </div>

        <div className="mt-4 space-y-3 rounded-xl bg-[#f5efe6] p-3.5">
          <div className="flex items-center justify-between text-xs text-[#665547]">
            <span>Total Tagihan</span>
            <span className="text-sm font-bold text-[#39291f]">{formatRupiah(total)}</span>
          </div>
          <div className="flex items-center justify-between text-xs text-[#665547]">
            <span>Kembalian</span>
            <span
              className={`text-sm font-bold ${
                isEnough ? 'text-[#456239]' : 'text-amber-800'
              }`}
            >
              {isEnough ? formatRupiah(change) : `Kurang ${formatRupiah(shortage)}`}
            </span>
          </div>
        </div>

        <label className="mt-4 block">
          <span className="text-xs font-semibold text-[#39291f]">Nominal Uang Diterima (Rp)</span>
          <input
            type="number"
            min="0"
            step="500"
            required
            autoFocus
            value={cashReceived}
            onChange={(e) => onChangeCash(e.target.value)}
            placeholder="Masukkan nominal uang tunai"
            className="mt-1.5 w-full rounded-xl border border-[#39291f]/20 bg-white px-4 py-2.5 text-sm font-semibold outline-none transition focus:border-tan"
          />
        </label>

        {errorMessage && (
          <p
            role="alert"
            className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
          >
            {errorMessage}
          </p>
        )}

        {quickAmounts.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {quickAmounts.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => onChangeCash(String(amt))}
                className="rounded-lg border border-[#39291f]/15 bg-[#f5efe6] px-3 py-1.5 text-xs font-semibold text-[#39291f] transition hover:bg-[#eadfce]"
              >
                {amt === total ? 'Uang Pas' : formatRupiah(amt)}
              </button>
            ))}
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-xl border border-[#39291f]/15 px-4 py-2.5 text-xs font-semibold text-[#665547] transition hover:bg-[#f5efe6] disabled:opacity-40"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={!isEnough || submitting}
            className="rounded-xl bg-[#39291f] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#574233] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {submitting ? 'Menyimpan...' : 'Bayar & Lanjut'}
          </button>
        </div>
      </form>
    </div>
  )
}

export default CashPaymentModal