import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { formatRupiah } from '../../utils/formatCurrency'

const MENU_API_URL = 'http://localhost:3001/api/menu'
const ORDERS_API_URL = 'http://localhost:3001/api/orders'

const normalizeMenuList = (payload) => {
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.data)) return payload.data
  if (Array.isArray(payload?.items)) return payload.items
  return []
}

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

  const [category, setCategory] = useState('Semua')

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

  const categories = ['Semua', ...new Set(menuItems.map((item) => item.category).filter(Boolean))]

  const query = menuSearch.trim().toLocaleLowerCase('id-ID')
  const filteredMenus = menuItems.filter((item) => {
    const matchesCategory = category === 'Semua' || item.category === category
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

    const now = new Date()
    const order = {
      id: `ORD-${Date.now().toString().slice(-4)}`,
      invoiceId: `INV-${Date.now().toString().slice(-6)}`,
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
      createdAt: new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      paymentStatus: isPaid ? 'Lunas' : 'Belum Bayar (Kasir)',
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
      navigate('/meja-antrean-kasir', { state: { createdOrderId: finalOrder.id } })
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
    if (!src) return ''
    if (src.startsWith('http://') || src.startsWith('https://') || src.startsWith('/')) {
      return src
    }
    return `/${src.replace(/^\.?\//, '')}`
  }

  return (
    <main className="flex-1 bg-[#f5efe6] px-4 py-8 text-[#39291f] md:px-8 md:py-12">
      <div className="mx-auto max-w-6xl">
        <div className="mb-7">
          <p className="text-sm font-semibold text-tan">Transaksi</p>
          <h1 className="mt-1 text-3xl font-bold md:text-4xl">Buat Pesanan</h1>
          <p className="mt-2 text-sm text-[#665547]">
            Catat pesanan pelanggan langsung ke antrean kasir.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]"
        >
          <div className="space-y-6">
            <section className="rounded-xl border border-[#39291f]/10 bg-white p-5 shadow-sm md:p-6">
              <h2 className="text-lg font-bold">Data Pelanggan</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium">
                  Nama pelanggan
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(event) => setCustomerName(event.target.value)}
                    placeholder="Masukkan nama pelanggan"
                    className="mt-2 w-full rounded-lg border border-[#39291f]/15 bg-[#fdfbf8] px-4 py-3 font-normal outline-none focus:border-tan"
                  />
                </label>
                <label className="text-sm font-medium">
                  Tipe pesanan
                  <select
                    value={fulfillment}
                    onChange={(event) => setFulfillment(event.target.value)}
                    className="mt-2 w-full rounded-lg border border-[#39291f]/15 bg-[#fdfbf8] px-4 py-3 font-normal outline-none focus:border-tan"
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
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="Contoh: tanpa gula, es dipisah"
                    className="mt-2 w-full rounded-lg border border-[#39291f]/15 bg-[#fdfbf8] px-4 py-3 font-normal outline-none focus:border-tan"
                  />
                </label>
              </div>
            </section>
            <section className="rounded-xl border border-[#39291f]/10 bg-white p-5 shadow-sm md:p-6">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                  <h2 className="text-lg font-bold">Pilih Menu</h2>
                  <Link
                    to="/kasir/menu"
                    className="text-xs font-semibold text-tan hover:underline"
                  >
                    Lihat daftar menu
                  </Link>
                </div>
                <input
                  type="search"
                  value={menuSearch}
                  onChange={(event) => setMenuSearch(event.target.value)}
                  placeholder="Cari menu..."
                  className="w-full rounded-lg border border-[#39291f]/15 bg-[#fdfbf8] px-3.5 py-2 text-xs outline-none focus:border-tan sm:w-52"
                />
              </div>

              {/* Filter kategori ringkas untuk kasir */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {categories.map((cat) => {
                  const isActive = category === cat
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${isActive
                        ? 'bg-[#39291f] text-[#f6efe4]'
                        : 'border border-[#39291f]/15 bg-[#fdfbf8] text-[#39291f] hover:bg-[#f5efe6]'
                        }`}
                    >
                      {cat}
                    </button>
                  )
                })}
              </div>

              {filteredMenus.length === 0 ? (
                <p className="mt-5 rounded-lg bg-[#f5efe6] px-4 py-6 text-center text-sm text-[#665547]">
                  Menu tidak ditemukan.
                </p>
              ) : (
                <div className="mt-4 max-h-[460px] divide-y divide-[#39291f]/10 overflow-y-auto pr-1">
                  {filteredMenus.map((item) => {
                    const quantity = quantities[item.id] || 0
                    const imageSrc = resolveImageSrc(item.image)

                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <img
                            src={imageSrc}
                            alt={item.name}
                            loading="lazy"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none'
                            }}
                            className="h-14 w-14 shrink-0 rounded-lg bg-[#d9c9b2] object-cover"
                          />
                          <div className="min-w-0">
                            {item.category && (
                              <span className="text-[10px] font-medium uppercase tracking-wide text-[#B98F5E]">
                                {item.category}
                              </span>
                            )}
                            <p className="truncate text-sm font-semibold">{item.name}</p>
                            <p className="mt-0.5 text-xs text-[#665547]">
                              {formatRupiah(item.price)}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            aria-label={`Kurangi ${item.name}`}
                            onClick={() => changeQuantity(item.id, -1)}
                            disabled={quantity === 0}
                            className="flex h-8 w-8 items-center justify-center rounded-md border border-[#39291f]/15 text-lg disabled:opacity-40"
                          >
                            −
                          </button>
                          <span className="w-6 text-center text-sm font-semibold">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={`Tambah ${item.name}`}
                            onClick={() => changeQuantity(item.id, 1)}
                            className="flex h-8 w-8 items-center justify-center rounded-md border border-[#39291f]/15 text-lg hover:bg-[#f5efe6]"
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

          <aside className="rounded-xl border border-[#39291f]/10 bg-white p-5 shadow-sm lg:sticky lg:top-28">
            <h2 className="text-lg font-bold">Ringkasan Pesanan</h2>
            {selectedItems.length === 0 ? (
              <p className="mt-4 text-sm text-[#665547]">
                Pilih menu untuk mulai membuat pesanan.
              </p>
            ) : (
              <ul className="mt-4 max-h-60 space-y-3 overflow-y-auto">
                {selectedItems.map((item) => (
                  <li key={item.id} className="flex justify-between gap-3 text-sm">
                    <span>
                      {item.quantity} × {item.name}
                    </span>
                    <span className="shrink-0 font-medium">
                      {formatRupiah(item.price * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-5 space-y-4 border-t border-[#39291f]/10 pt-4">
              <label className="block text-sm font-medium">
                Metode pembayaran
                <select
                  value={paymentMethod}
                  onChange={(event) => handlePaymentMethodChange(event.target.value)}
                  className="mt-2 w-full rounded-lg border border-[#39291f]/15 bg-[#fdfbf8] px-3 py-2.5 font-normal outline-none focus:border-tan"
                >
                  <option>Tunai di Kasir</option>
                  <option>QRIS</option>
                </select>
              </label>

              {paymentMethod === 'QRIS' && (
                <div className="rounded-xl border border-[#39291f]/15 bg-[#f5efe6] p-4 text-center">
                  <p className="text-xs font-bold uppercase tracking-wider text-tan">
                    Pembayaran QRIS
                  </p>
                  <div className="mx-auto mt-3 flex h-36 w-36 items-center justify-center rounded-lg border border-dashed border-[#39291f]/30 bg-white p-2 text-xs text-[#665547]">
                    {/* Ganti dengan <img src="/qris-kedai.png" alt="Kode QRIS" className="h-full w-full object-contain" /> */}
                    <span>Scan QRIS Kedai</span>
                  </div>
                  <p className="mt-3 text-sm font-bold text-[#39291f]">
                    {formatRupiah(total)}
                  </p>
                  <p className="mt-1 text-[11px] text-[#665547]">
                    Pastikan dana sudah masuk sebelum centang lunas.
                  </p>
                </div>
              )}

              {paymentMethod === 'Tunai di Kasir' && (
                <div className="rounded-xl border border-[#39291f]/15 bg-[#f5efe6] p-4">
                  <label htmlFor="cash-received" className="block text-sm font-medium">
                    Uang pelanggan
                    <input
                      id="cash-received"
                      type="number"
                      min="0"
                      step="500"
                      inputMode="numeric"
                      value={cashReceived}
                      onChange={(event) => {
                        setCashReceived(event.target.value)
                        setError('')
                      }}
                      placeholder="Masukkan nominal uang"
                      className="mt-2 w-full rounded-lg border border-[#39291f]/15 bg-white px-3 py-2.5 font-normal outline-none focus:border-tan"
                    />
                  </label>
                  <div
                    aria-live="polite"
                    className="mt-3 flex justify-between gap-3 text-sm"
                  >
                    <span className="text-[#665547]">
                      {!hasCashAmount
                        ? 'Total tagihan'
                        : cashAmount < total
                          ? 'Kekurangan'
                          : 'Kembalian'}
                    </span>
                    <span
                      className={`font-semibold ${hasCashAmount && cashAmount < total ? 'text-red-700' : 'text-[#39291f]'}`}
                    >
                      {formatRupiah(
                        hasCashAmount
                          ? Math.abs(cashAmount - total)
                          : total,
                      )}
                    </span>
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={isPaid}
                  onChange={(event) => setIsPaid(event.target.checked)}
                  className="accent-[#8b5e3c]"
                />
                Pembayaran sudah diterima
              </label>

              <div className="flex justify-between border-t border-[#39291f]/10 pt-4 font-bold">
                <span>Total</span>
                <span className="text-tan">{formatRupiah(total)}</span>
              </div>
            </div>

            {error && (
              <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-800">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={selectedItems.length === 0 || isSubmitting}
              className="mt-5 w-full rounded-lg bg-[#39291f] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#574233] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? 'Menyimpan...' : 'Simpan ke Antrean'}
            </button>
          </aside>
        </form>
      </div>
    </main>
  )
}

export default BuatPesanan