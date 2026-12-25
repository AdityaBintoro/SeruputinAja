import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router';
import heroImg from '../assets/img/hero.jpg';
import { formatRupiah } from '../utils/formatCurrency';

const normalizeList = (payload) => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.items)) return payload.items;
  return [];
};

const getItemCategory = (item) =>
  String(item?.category_name ?? item?.category ?? '').trim();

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

function Main({ onAddItem }) {
  const [search, setSearch] = useState('');
  const { hash } = useLocation();
  const [menuItems, setMenuItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [category, setCategory] = useState('Semua');
  const [apiCategories, setApiCategories] = useState([]);

  useEffect(() => {
    let active = true;

    async function fetchCategories() {
      try {
        const res = await fetch('/api/categories');
        if (!res.ok) throw new Error('Gagal memuat kategori');
        const data = await res.json();
        const names = normalizeList(data)
          .map((c) => String(c?.name ?? '').trim())
          .filter(Boolean);

        if (active) {
          setApiCategories(Array.from(new Set(names)));
        }
      } catch {
        if (active) {
          setApiCategories([]);
        }
      }
    }

    fetchCategories();
    return () => {
      active = false;
    };
  }, []);

  const categories = useMemo(() => {
    if (apiCategories.length > 0) {
      return ['Semua', ...apiCategories];
    }
    const fromMenu = menuItems.map(getItemCategory).filter(Boolean);
    return ['Semua', ...Array.from(new Set(fromMenu))];
  }, [apiCategories, menuItems]);

  useEffect(() => {
    if (category !== 'Semua' && !categories.includes(category)) {
      setCategory('Semua');
    }
  }, [categories, category]);

  useEffect(() => {
    if (hash === '#menu') {
      document.getElementById('menu-search')?.focus();
    }
  }, [hash]);

  useEffect(() => {
    let active = true;

    async function fetchMenu() {
      try {
        setLoading(true);
        setError('');
        const res = await fetch('/api/menu');
        if (!res.ok) {
          throw new Error('Gagal memuat menu dari database');
        }
        const data = await res.json();
        if (active) {
          setMenuItems(normalizeList(data));
        }
      } catch (err) {
        if (active) {
          setError(err.message || 'Terjadi kesalahan saat mengambil menu');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    fetchMenu();
    return () => {
      active = false;
    };
  }, []);

  const query = search.trim().toLocaleLowerCase('id-ID');
  const filteredMenuItems = menuItems.filter((item) => {
    const itemCategory = getItemCategory(item);
    const matchesCategory = category === 'Semua' || itemCategory === category;
    const matchesSearch = `${item.name ?? ''} ${item.description ?? ''}`
      .toLocaleLowerCase('id-ID')
      .includes(query);

    return matchesCategory && matchesSearch;
  });

  const handleAdd = (item) => {
    onAddItem?.(item);
  };

  return (
    <main>
      <section
        id="home"
        className="min-h-[620px] md:min-h-[calc(100vh-5rem)] flex items-center text-white"
        style={{
          backgroundImage: `linear-gradient(90deg, rgba(0, 0, 0, .78) 0%, rgba(0, 0, 0, .35) 60%, rgba(0, 0, 0, .15) 100%), url(${heroImg})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <div className="max-w-6xl mx-auto px-6 w-full">
          <h1 className="text-5xl md:text-7xl font-bold leading-[1.1] max-w-xl">
            Mari Nikmati Secangkir <span className="text-tan">Kopi</span>
          </h1>
          <p className="mt-6 max-w-md text-lg font-light text-white/80 leading-relaxed">
            Biji kopi pilihan dari petani lokal, disangrai segar dan diseduh langsung oleh barista kami.
          </p>
          <a
            href="#menu"
            className="inline-block mt-8 bg-tan text-white font-medium px-8 py-3 rounded-md shadow-lg shadow-black/40 hover:brightness-110 transition"
          >
            Beli Sekarang
          </a>
        </div>
      </section>

      <section
        id="tentang"
        className="max-w-6xl mx-auto px-6 py-24 grid md:grid-cols-2 gap-12 items-start"
      >
        <h2 className="text-3xl md:text-4xl font-bold leading-snug">
          Dari kebun petani ke <span className="text-tan">cangkir</span> Anda
        </h2>
        <div className="space-y-5 text-[#665547] font-light leading-relaxed">
          <p>
            Kami membeli biji kopi langsung dari petani di Gayo, Kintamani, dan Toraja, lalu menyangrainya dalam jumlah
            kecil setiap minggu supaya rasanya tetap segar.
          </p>
          <p>
            Ruangan kami dibuat untuk berlama-lama: ada colokan di setiap meja, Wi-Fi cepat, dan kursi yang nyaman untuk
            bekerja berjam-jam.
          </p>
        </div>
      </section>

      <section id="menu" className="bg-[#e9dfd1] border-y border-[#39291f]/15">
        <div className="max-w-6xl mx-auto px-6 py-24">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-3xl md:text-4xl font-bold text-[#39291f]">
                Menu <span className="text-[#B98F5E]">Kami</span>
              </h2>
              <p className="mt-3 text-[#665547] font-light">
                Minuman bisa dipesan panas atau dingin, lengkap dengan camilan pendamping.
              </p>
            </div>
            <label className="w-full sm:max-w-xs">
              <span className="sr-only">Cari menu</span>
              <input
                id="menu-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama atau deskripsi menu"
                className="w-full rounded-lg border border-[#39291f]/15 bg-[#f6efe4] px-4 py-3 text-sm text-[#39291f] outline-none focus:border-tan"
              />
            </label>
          </div>

          <div className="mt-6 flex flex-wrap gap-2">
            {categories.map((cat) => {
              const isActive = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition ${isActive
                    ? 'bg-[#39291f] text-[#f6efe4]'
                    : 'bg-[#f6efe4] text-[#39291f] border border-[#39291f]/15 hover:bg-[#f6efe4]/80'
                    }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {loading ? (
            <p className="mt-8 rounded-lg bg-[#f6efe4] px-4 py-8 text-center text-sm text-[#665547]">
              Memuat daftar menu...
            </p>
          ) : error ? (
            <p className="mt-8 rounded-lg bg-[#f6efe4] px-4 py-8 text-center text-sm text-red-700">
              {error}
            </p>
          ) : filteredMenuItems.length === 0 ? (
            <p className="mt-8 rounded-lg bg-[#f6efe4] px-4 py-8 text-center text-sm text-[#665547]">
              Menu tidak ditemukan. Coba kata kunci atau kategori lain.
            </p>
          ) : (
            <div className="mt-8 sm:mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
              {filteredMenuItems.map((item) => (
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
                      <button
                        type="button"
                        onClick={() => handleAdd(item)}
                        className="bg-[#B98F5E] text-white text-xs sm:text-sm font-medium px-3.5 py-2 sm:px-4 rounded-md hover:brightness-110 transition"
                      >
                        Tambah
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      <section id="kontak" className="max-w-6xl mx-auto px-6 py-24">
        <h2 className="text-3xl md:text-4xl font-bold">
          Kunjungi <span className="text-tan">Kami</span>
        </h2>
        <div className="mt-10 grid md:grid-cols-3 gap-10 text-[#665547] font-light leading-relaxed">
          <div>
            <h3 className="text-[#39291f] font-semibold mb-2">Alamat</h3>
            <p>
              Jl.Raya No. 12<br />
              Jakarta Selatan 12345
            </p>
          </div>
          <div>
            <h3 className="text-[#39291f] font-semibold mb-2">Jam buka</h3>
            <p>
              Senin sampai Jumat: 08.00 – 22.00<br />
              Sabtu dan Minggu: 09.00 – 23.00
            </p>
          </div>
          <div>
            <h3 className="text-[#39291f] font-semibold mb-2">Hubungi kami</h3>
            <p>
              <a href="https://wa.me/6281234567890" className="hover:text-tan">
                WhatsApp 0812-3456-7890
              </a>
              <br />
              <a href="mailto:halo@kenangansenja.id" className="hover:text-tan">
                halo@kenangansenja.id
              </a>
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}

export default Main;