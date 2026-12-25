import { useEffect, useState, useMemo } from 'react'
import { Link } from 'react-router'
import { formatRupiah } from '../../utils/formatCurrency'

const MENU_API_URL = 'http://localhost:3001/api/menu'


const resolveMenuImage = (image) => {
  if (!image || typeof image !== 'string' || !image.trim()) {
    return heroImg;
  }

  const trimmed = image.trim();
  if (/^(https?:\/\/|blob:|data:)/i.test(trimmed)) {
    return trimmed;
  }

  return `/${trimmed.replace(/^\.?\//, '').replace(/^\/+/, '')}`;
}

const normalizeMenuList = (payload) => {
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.data)) return payload.data
  if (Array.isArray(payload?.items)) return payload.items
  return []
}

const getItemCategory = (item) =>
  String(item?.category_name ?? item?.category ?? '').trim()

function DaftarMenu() {
  const [menuItems, setMenuItems] = useState([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('Semua')

  useEffect(() => {
    let active = true

    const fetchMenuFromDb = async () => {
      try {
        const response = await fetch(MENU_API_URL)
        const result = await response.json()
        if (!active || !response.ok || result?.success === false) return

        const items = normalizeMenuList(result)
        setMenuItems(items)
      } catch {
        // Biarkan kosong jika gagal mengambil data dari server
      }
    }

    fetchMenuFromDb()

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

  useEffect(() => {
    if (category !== 'Semua' && !categories.includes(category)) {
      setCategory('Semua')
    }
  }, [categories, category])

  const query = search.trim().toLocaleLowerCase('id-ID')
  const visibleItems = menuItems.filter((item) => {
    const itemCategory = getItemCategory(item)
    const matchesCategory = category === 'Semua' || itemCategory === category
    const matchesSearch =
      !query ||
      `${item.name ?? ''} ${item.description ?? ''}`
        .toLocaleLowerCase('id-ID')
        .includes(query)

    return matchesCategory && matchesSearch
  })

  return (
    <main className="flex-1 bg-[#f5efe6] px-4 py-8 text-[#39291f] md:px-8 md:py-12">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-semibold text-tan">Operasional</p>
            <h1 className="mt-1 text-3xl font-bold md:text-4xl">Daftar Menu</h1>
            <p className="mt-2 text-sm text-[#665547]">
              Lihat menu dan harga untuk membantu melayani pelanggan.
            </p>
          </div>
          <Link
            to="/Staff_operasional/buat-pesanan"
            className="w-fit rounded-lg bg-[#39291f] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#574233]"
          >
            Buat Pesanan
          </Link>
        </div>

        <label className="mt-7 block sm:max-w-sm">
          <span className="sr-only">Cari menu</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari nama atau deskripsi menu"
            className="w-full rounded-lg border border-[#39291f]/15 bg-white px-4 py-3 text-sm outline-none transition focus:border-tan"
          />
        </label>

        <div className="mt-4 flex flex-wrap gap-2">
          {categories.map((cat) => {
            const isActive = category === cat
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-lg px-4 py-2 text-xs font-medium transition sm:text-sm ${isActive
                  ? 'bg-[#39291f] text-[#f6efe4]'
                  : 'border border-[#39291f]/15 bg-white text-[#39291f] hover:bg-[#f6efe4]'
                  }`}
              >
                {cat}
              </button>
            )
          })}
        </div>

        {visibleItems.length === 0 ? (
          <section className="mt-5 rounded-xl border border-dashed border-[#39291f]/20 bg-white px-6 py-14 text-center">
            <p className="font-semibold">Menu tidak ditemukan</p>
            <p className="mt-2 text-sm text-[#665547]">
              Coba gunakan kata kunci atau kategori yang berbeda.
            </p>
          </section>
        ) : (
          <section className="mt-5 grid grid-cols-1 gap-3 sm:mt-8 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
            {visibleItems.map((item) => {
              const imageSrc = resolveMenuImage(item.image)
              const itemCategory = getItemCategory(item)

              return (
                <article
                  key={item.id}
                  className="bg-[#f6efe4] border border-[#39291f]/10 rounded-lg overflow-hidden flex flex-row sm:flex-col shadow-sm"
                >
                  <div className="w-28 h-28 sm:w-full sm:h-auto sm:aspect-square shrink-0 overflow-hidden bg-[#d9c9b2]">
                    <img
                      src={resolveMenuImage(item.image)}
                      alt={item.name}
                      loading="lazy"
                      onError={(event) => {
                        if (event.currentTarget.src !== heroImg) {
                          event.currentTarget.src = heroImg;
                        }
                      }}
                      className="h-full w-full object-cover object-[50%_30%]"
                    />
                  </div>
                  <div className="p-3 sm:p-5 flex flex-col flex-1 min-w-0">
                    {item.category && (
                      <span className="text-[11px] font-medium uppercase tracking-wide text-[#B98F5E]">
                        {item.category}
                      </span>
                    )}
                    <h3 className="mt-0.5 text-base sm:text-lg font-semibold text-[#39291f]">
                      {item.name}
                    </h3>
                    <p className="mt-0.5 sm:mt-1 text-xs sm:text-sm text-[#665547] font-light flex-1 line-clamp-2">
                      {item.description}
                    </p>
                    <div className="mt-2 sm:mt-5 flex items-center justify-between gap-2">
                      <span className="text-sm sm:text-base text-[#B98F5E] font-semibold">
                        {formatRupiah(item.price)}
                      </span>
                      <Link
                        to="/Staff_operasional/buat-pesanan"
                        state={{ preselectItemId: item.id }}
                        className="rounded-md bg-[#B98F5E] px-3.5 py-2 text-xs font-medium text-white transition hover:brightness-110 sm:px-4 sm:text-sm"
                      >
                        Pesan
                      </Link>
                    </div>
                  </div>
                </article>
              )
            })}
          </section>
        )}
      </div>
    </main>
  )
}

export default DaftarMenu