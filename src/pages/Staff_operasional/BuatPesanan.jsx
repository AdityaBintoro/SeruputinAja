import { useEffect, useState, useMemo } from 'react'
import { Link, useNavigate } from 'react-router'
import { formatRupiah } from '../../utils/formatCurrency'
import { validateCustomerName } from '../../utils/orderValidation'
import ThermalReceipt from '../checkout/ThermalReceipt'

const MENU_API_URL = 'http://localhost:3001/api/menu'
const ORDERS_API_URL = 'http://localhost:3001/api/orders'
const SNAP_TOKEN_API_URL = 'http://localhost:3001/api/payments/snap-token'
const VERIFY_PAYMENT_API_URL = 'http://localhost:3001/api/payments/verify'

const normalizeMenuList = (payload) => {
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.data)) return payload.data
  if (Array.isArray(payload?.items)) return payload.items
  return []
}

const getItemCategory = (item) =>
  String(item?.category_name ?? item?.category ?? '').trim()

function BuatPesanan() {
  const navigate = useNavigate()
  const [menuItems, setMenuItems] = useState([])
  const [customerName, setCustomerName] = useState('')
  const [fulfillment, setFulfillment] = useState('dine-in')
  const [notes, setNotes] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('Tunai di Kasir')
  const [isPaid, setIsPaid] = useState(true)
  const [cashReceived, setCashReceived] = useState('')
  const [quantities, setQuantities] = useState({})
  const [menuSearch, setMenuSearch] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [receiptOrder, setReceiptOrder] = useState(null)
  const [category, setCategory] = useState('Semua')
  const [touched, setTouched] = useState(false)
  const check = validateCustomerName(customerName)
  const showNameError = (touched || customerName.length > 0) && !check.valid

  useEffect(() => {
    let active = true

    const fetchMenu = async () => {
      try {
        const res = await fetch(MENU_API_URL)
        const result = await res.json()
        if (!active || !res.ok || result?.success === false) return
        setMenuItems(normalizeMenuList(result))
      } catch (err) {
        console.error('Gagal memuat menu untuk kasir:', err)
      }
    }


    fetchMenu()
    return () => {
      active = false
    }
  }, [])
  const categories = useMemo(
    () => [
      'Semua',
      ...new Set(menuItems.map((item) => getItemCategory(item)).filter(Boolean)),
    ],
    [menuItems]
  )

  useEffect(() => {
    if (category !== 'Semua' && !categories.includes(category)) {
      setCategory('Semua')
    }
  }, [categories, category])

  const query = menuSearch.trim().toLocaleLowerCase('id-ID')
  const filteredMenus = menuItems.filter((item) => {
    const itemCategory = getItemCategory(item)
    const matchesCategory = category === 'Semua' || itemCategory === category
    const matchesSearch =
      !query ||
      `${item.name ?? ''} ${item.description ?? ''}`
        .toLocaleLowerCase('id-ID')
        .includes(query)

    return matchesCategory && matchesSearch
  })

  const selectedItems = menuItems
    .filter((item) => quantities[item.id] > 0)
    .map((item) => ({
      ...item,
      price: Number(item.price) || 0,
      quantity: quantities[item.id],
    }))

  const total = selectedItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  )
  const cashAmount = Number(cashReceived)
  const hasCashAmount = cashReceived !== '' && Number.isFinite(cashAmount)

  const changeQuantity = (itemId, amount) => {
    setQuantities((current) => {
      const quantity = Math.max(0, (current[itemId] || 0) + amount)
      return { ...current, [itemId]: quantity }
    })
    setError('')
  }

  const handlePaymentMethodChange = (value) => {
    setPaymentMethod(value)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')

    setTouched(true)
    if (!check.valid) {
      setError(check.error)
      return
    }

    if (selectedItems.length === 0) {
      setError('Pilih minimal satu menu untuk membuat pesanan.')
      return
    }

    if (
      paymentMethod === 'Tunai di Kasir' &&
      isPaid &&
      (!hasCashAmount || cashAmount < total)
    ) {
      setError('Nominal uang yang diterima belum mencukupi total pesanan.')
      return
    }

    const isQris = paymentMethod === 'QRIS'
    const order = {
      customerName: customerName.trim(),
      fulfillment,
      notes: notes.trim(),
      paymentMethod,
      items: selectedItems.map(({ id, name, price, quantity }) => ({
        id,
        menu_item_id: id,
        name,
        price,
        unit_price: price,
        quantity,
        qty: quantity,
      })),
      total,
      ...(paymentMethod === 'Tunai di Kasir' &&
        isPaid && {
        cashTendered: cashAmount,
        changeDue: cashAmount - total,
      }),
      paymentStatus: isQris
        ? 'Menunggu Pembayaran'
        : isPaid
          ? 'Lunas'
          : 'Belum Bayar (Kasir)',
      status: 'Menunggu',
    }

    try {
      setIsSubmitting(true)
      const response = await fetch(ORDERS_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(order),
      })

      const result = await response.json().catch(() => ({}))
      if (!response.ok || result?.success === false) {
        throw new Error(result?.message || `HTTP ${response.status}`)
      }

      const finalOrder = result?.data ?? result?.order ?? order

      if (isQris) {
        const snapResponse = await fetch(SNAP_TOKEN_API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId: finalOrder.id,
            customerName: finalOrder.customerName,
            items: finalOrder.items,
          }),
        })
        const snapResult = await snapResponse.json().catch(() => ({}))
        if (!snapResponse.ok || !snapResult.token) {
          throw new Error(snapResult.message || 'Gagal membuka gateway QRIS.')
        }
        if (!window.snap || typeof window.snap.pay !== 'function') {
          if (snapResult.redirectUrl) {
            window.location.assign(snapResult.redirectUrl)
            return
          }
          throw new Error('Snap.js belum termuat. Coba refresh halaman.')
        }

        window.snap.pay(snapResult.token, {
          onSuccess: async () => {
            const paidOrder = {
              ...finalOrder,
              paymentMethod: 'Payment Gateway',
              paymentStatus: 'Lunas',
            }
            setReceiptOrder(paidOrder)

            try {
              const verifyResponse = await fetch(VERIFY_PAYMENT_API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ orderId: finalOrder.id }),
              })
              const verifyResult = await verifyResponse.json().catch(() => ({}))
              if (verifyResponse.ok && verifyResult.success) {
                setReceiptOrder((current) => ({
                  ...current,
                  paymentStatus: verifyResult.data?.paymentStatus || 'Lunas',
                }))
              }
            } catch {
              // Midtrans dapat memperbarui status melalui notifikasi webhook.
            }
          },
          onPending: () => {
            setError('Pembayaran masih menunggu konfirmasi Midtrans.')
          },
          onError: () => {
            setError('Pembayaran QRIS gagal diproses.')
          },
        })
        return
      }

      if (isPaid) {
        setReceiptOrder({
          ...finalOrder,
          source: 'kasir',
          paidAmount: cashAmount,
          changeAmount: Math.max(0, cashAmount - total),
        })
      } else {
        navigate('/Staff_operasional', { state: { createdOrderId: finalOrder.id } })
      }
    } catch (err) {
      setError(
        err?.message ||
        'Pesanan gagal disimpan ke database. Periksa koneksi backend Express dan PostgreSQL.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const resolveImageSrc = (src) => {
    if (!src || typeof src !== 'string') return ''
    const trimmed = src.trim()
    if (!trimmed) return ''
    if (/^(https?:\/\/|blob:|data:)/i.test(trimmed)) return trimmed
    return `/${trimmed.replace(/^\.?\//, '').replace(/^\/+/, '')}`
  }

  return (
    <>
      <main className="flex-1 bg-[#f5efe6] px-4 py-6 text-[#39291f] md:px-6 md:py-8">
        <div className="mx-auto max-w-6xl">
          <div className="mb-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-tan">Transaksi</p>
            <h1 className="mt-0.5 text-2xl font-bold md:text-3xl">Buat Pesanan</h1>
            <p className="mt-1 text-xs text-[#665547] sm:text-sm">
              Catat pesanan pelanggan langsung ke antrean kasir.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="space-y-4">
              {/* form data pelanggan */}
              <section className="rounded-xl border border-[#39291f]/10 bg-white p-4 shadow-sm md:p-5">
                <h2 className="text-base font-bold">Data Pelanggan</h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="text-sm font-medium">
                    <label className="block">
                      Nama pelanggan
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => {
                          setCustomerName(e.target.value)
                          if (!touched) setTouched(true)
                          if (error) setError('')
                        }}
                        onBlur={() => setTouched(true)}
                        placeholder="Masukkan nama pelanggan"
                        aria-invalid={showNameError}
                        className={`mt-1.5 w-full rounded-lg border bg-[#fdfbf8] px-3.5 py-2 font-normal outline-none ${showNameError ? 'border-red-500 focus:border-red-500' : 'border-[#39291f]/15 focus:border-tan'}`}
                      />
                    </label>
                    {showNameError && <p className="mt-1 text-xs font-normal text-red-600">{check.error}</p>}
                  </div>

                  <label className="text-sm font-medium">
                    Tipe pesanan
                    <select
                      value={fulfillment}
                      onChange={(e) => setFulfillment(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#39291f]/15 bg-[#fdfbf8] px-3.5 py-2 font-normal outline-none focus:border-tan"
                    >
                      <option value="dine-in">Dine In</option>
                      <option value="take-away">Take Away</option>
                    </select>
                  </label>

                  <label className="text-sm font-medium sm:col-span-2">
                    Catatan pesanan <span className="font-normal text-[#665547]">(opsional)</span>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Contoh: tanpa gula, es dipisah"
                      className="mt-1.5 w-full rounded-lg border border-[#39291f]/15 bg-[#fdfbf8] px-3.5 py-2 font-normal outline-none focus:border-tan"
                    />
                  </label>
                </div>
              </section>

              {/* form pilih menu */}
              <section className="rounded-xl border border-[#39291f]/10 bg-white p-4 shadow-sm md:p-5">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-3">
                    <h2 className="text-base font-bold">Pilih Menu</h2>
                    <Link to="/kasir/menu" className="text-xs font-semibold text-tan hover:underline">
                      Lihat daftar menu
                    </Link>
                  </div>
                  <input
                    type="search"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    placeholder="Cari menu..."
                    className="w-full rounded-lg border border-[#39291f]/15 bg-[#fdfbf8] px-3 py-1.5 text-xs outline-none focus:border-tan sm:w-48"
                  />
                </div>

                {/* Filter kategori ringkas untuk kasir */}
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {categories.map((cat) => {
                    const isActive = category === cat
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${isActive ? 'bg-[#39291f] text-[#f6efe4]' : 'border border-[#39291f]/15 bg-[#fdfbf8] text-[#39291f] hover:bg-[#f5efe6]'}`}
                      >
                        {cat}
                      </button>
                    )
                  })}
                </div>

                {filteredMenus.length === 0 ? (
                  <p className="mt-3 rounded-lg bg-[#f5efe6] px-3 py-4 text-center text-sm text-[#665547]">
                    Menu tidak ditemukan.
                  </p>
                ) : (
                  <div className="mt-3 max-h-[380px] divide-y divide-[#39291f]/10 overflow-y-auto pr-1">
                    {filteredMenus.map((item) => {
                      const quantity = quantities[item.id] || 0
                      const imageSrc = resolveImageSrc(item.image)

                      return (
                        <div key={item.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <img
                              src={imageSrc}
                              alt={item.name}
                              loading="lazy"
                              onError={(e) => { e.currentTarget.style.display = 'none' }}
                              className="h-12 w-12 shrink-0 rounded-lg bg-[#d9c9b2] object-cover"
                            />
                            <div className="min-w-0">
                              {item.category && (
                                <span className="text-[10px] font-medium uppercase tracking-wide text-[#B98F5E]">
                                  {item.category}
                                </span>
                              )}
                              <p className="truncate text-sm font-semibold">{item.name}</p>
                              <p className="text-xs text-[#665547]">{formatRupiah(item.price)}</p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={`Kurangi ${item.name}`}
                              onClick={() => changeQuantity(item.id, -1)}
                              disabled={quantity === 0}
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-[#39291f]/15 text-base disabled:opacity-40"
                            >
                              −
                            </button>
                            <span className="w-5 text-center text-sm font-semibold">{quantity}</span>
                            <button
                              type="button"
                              aria-label={`Tambah ${item.name}`}
                              onClick={() => changeQuantity(item.id, 1)}
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-[#39291f]/15 text-base hover:bg-[#f5efe6]"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* ringkasan pesanan */}
            <aside className="rounded-xl border border-[#39291f]/10 bg-white p-4 shadow-sm md:p-5 lg:sticky lg:top-24">
              <h2 className="text-base font-bold">Ringkasan Pesanan</h2>
              {selectedItems.length === 0 ? (
                <p className="mt-2.5 text-sm text-[#665547]">Pilih menu untuk mulai membuat pesanan.</p>
              ) : (
                <ul className="mt-2.5 max-h-48 space-y-2 overflow-y-auto">
                  {selectedItems.map((item) => (
                    <li key={item.id} className="flex justify-between gap-2 text-sm">
                      <span>{item.quantity} × {item.name}</span>
                      <span className="shrink-0 font-medium">{formatRupiah(item.price * item.quantity)}</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-3.5 space-y-3 border-t border-[#39291f]/10 pt-3.5">
                <label className="block text-sm font-medium">
                  Metode pembayaran
                  <select
                    value={paymentMethod}
                    onChange={(e) => handlePaymentMethodChange(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#39291f]/15 bg-[#fdfbf8] px-3 py-2 font-normal outline-none focus:border-tan"
                  >
                    <option>Tunai di Kasir</option>
                    <option>QRIS</option>
                  </select>
                </label>

                {paymentMethod === 'Tunai di Kasir' && (
                  <div className="rounded-lg border border-[#39291f]/15 bg-[#f5efe6] p-3">
                    <label htmlFor="cash-received" className="block text-sm font-medium">
                      Uang pelanggan
                      <input
                        id="cash-received"
                        type="number"
                        min="0"
                        step="500"
                        inputMode="numeric"
                        value={cashReceived}
                        onChange={(e) => {
                          setCashReceived(e.target.value)
                          setError('')
                        }}
                        placeholder="Masukkan nominal uang"
                        className="mt-1.5 w-full rounded-lg border border-[#39291f]/15 bg-white px-3 py-2 font-normal outline-none focus:border-tan"
                      />
                    </label>
                    <div aria-live="polite" className="mt-2 flex justify-between gap-2 text-sm">
                      <span className="text-[#665547]">
                        {!hasCashAmount ? 'Total tagihan' : cashAmount < total ? 'Kekurangan' : 'Kembalian'}
                      </span>
                      <span className={`font-semibold ${hasCashAmount && cashAmount < total ? 'text-red-700' : 'text-[#39291f]'}`}>
                        {formatRupiah(hasCashAmount ? Math.abs(cashAmount - total) : total)}
                      </span>
                    </div>
                  </div>
                )}

                {paymentMethod !== 'QRIS' && (
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={isPaid}
                      onChange={(e) => setIsPaid(e.target.checked)}
                      className="accent-[#8b5e3c]"
                    />
                    Pembayaran sudah diterima
                  </label>
                )}

                <div className="flex justify-between border-t border-[#39291f]/10 pt-3 font-bold">
                  <span>Total</span>
                  <span className="text-tan">{formatRupiah(total)}</span>
                </div>
              </div>

              {error && (
                <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={selectedItems.length === 0 || isSubmitting || !check.valid}
                className="mt-3.5 w-full rounded-lg bg-[#39291f] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#574233] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmitting ? 'Menyimpan...' : paymentMethod === 'QRIS' ? 'Simpan & Bayar QRIS' : 'Simpan ke Antrean'}
              </button>
            </aside>
          </form>
        </div>
      </main>
      {receiptOrder && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl bg-[#f5efe6] p-4">
            <ThermalReceipt
              order={{
                ...receiptOrder,
                fulfillment: receiptOrder.fulfillment,
                paymentMethod: receiptOrder.paymentMethod || 'Tunai',
                total: Number(receiptOrder.total || 0),
                items: receiptOrder.items || selectedItems,
              }}
              options={{
                storeName: 'SERUPUTINAJA',
                storeAddress: 'Jl. Asoka No. 12, Bekasi',
              }}
              onClose={() => {
                setReceiptOrder(null)
                navigate('/Staff_operasional', { state: { createdOrderId: receiptOrder.id } })
              }}
            />
          </div>
        </div>
      )}
    </>
  )
}

export default BuatPesanan