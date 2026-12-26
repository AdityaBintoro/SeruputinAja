import { useCallback, useEffect, useMemo, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import MenuFormDialog from './MenuFormDialog'
import { formatRupiah } from '../../utils/formatCurrency'

const API_BASE_URL = 'http://localhost:3001/api'
const ASSET_ORIGIN = 'http://localhost:3001'

const normalizeList = (payload) => {
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.data)) return payload.data
  if (Array.isArray(payload?.items)) return payload.items
  return []
}

const resolveImageSrc = (src) => {
  if (!src) return ''
  if (/^(https?:\/\/|blob:|data:)/i.test(src)) return src
  const normalized = `/${String(src).replace(/^\.?\//, '').replace(/^\/+/, '')}`
  if (normalized.startsWith('/uploads/')) return `${ASSET_ORIGIN}${normalized}`
  if (normalized.startsWith('/src/assets/img/menu/')) {
    const fileName = normalized.split('/').pop()
    return `${ASSET_ORIGIN}/menu-images/${encodeURIComponent(fileName)}`
  }
  return normalized
}

const getCategoryLabel = (item, categoryMap) => {
  const direct = String(item?.category_name ?? item?.category ?? '').trim()
  if (direct) return direct
  const catId = item?.category_id ?? item?.categoryId
  if (catId != null && categoryMap.has(String(catId))) {
    return categoryMap.get(String(catId))
  }
  return ''
}

const getMenuKey = (item) => {
  const raw = item?.menu_id ?? item?.id_menu ?? item?.id
  if (raw === null || raw === undefined) return ''
  return String(raw).trim()
}

export default function MenuPage() {
  const [menus, setMenus] = useState([])
  const [categories, setCategories] = useState([])
  const [selectedCategory, setSelectedCategory] = useState('Semua')
  const [search, setSearch] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingMenu, setEditingMenu] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const fetchApi = useCallback(async (path, options = {}) => {
    const token = localStorage.getItem('staff_token')
    const headers = {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    }

    const res = await fetch(`${API_BASE_URL}${path}`, { ...options, headers })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || json?.success === false) {
      throw new Error(json?.message || 'Permintaan API gagal.')
    }
    return json
  }, [])

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [menuPayload, categoryPayload] = await Promise.all([
        fetchApi('/menu/admin'),
        fetchApi('/categories/admin'),
      ])
      setMenus(normalizeList(menuPayload))
      setCategories(normalizeList(categoryPayload))
    } catch (err) {
      setError(err?.message || 'Gagal memuat data menu.')
    } finally {
      setLoading(false)
    }
  }, [fetchApi])

  useEffect(() => {
    loadData()
  }, [loadData])

  const categoryMap = useMemo(() => {
    const map = new Map()
    for (const cat of categories) {
      if (cat?.id != null) {
        map.set(String(cat.id), String(cat.name ?? cat.label ?? cat.id))
      }
    }
    return map
  }, [categories])

  const categoryOptions = useMemo(() => {
    const fromApi = categories
      .map((c) => String(c?.name ?? c?.label ?? '').trim())
      .filter(Boolean)
    const fromMenus = menus
      .map((m) => getCategoryLabel(m, categoryMap))
      .filter(Boolean)
    return ['Semua', ...new Set([...fromApi, ...fromMenus])]
  }, [categories, menus, categoryMap])

  useEffect(() => {
    if (selectedCategory !== 'Semua' && !categoryOptions.includes(selectedCategory)) {
      setSelectedCategory('Semua')
    }
  }, [categoryOptions, selectedCategory])

  const visibleMenus = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('id-ID')
    return menus.filter((item) => {
      const itemCat = getCategoryLabel(item, categoryMap)
      const matchCat = selectedCategory === 'Semua' || itemCat === selectedCategory
      const matchSearch =
        !q ||
        `${item?.name ?? ''} ${item?.description ?? ''} ${itemCat}`
          .toLocaleLowerCase('id-ID')
          .includes(q)
      return matchCat && matchSearch
    })
  }, [menus, categoryMap, selectedCategory, search])

  const handleDelete = async (item) => {
    const menuKey = getMenuKey(item)
    if (!menuKey) {
      setError(`ID menu "${item.name}" tidak valid untuk dihapus.`)
      return
    }
    if (!window.confirm(`Hapus menu "${item.name}"?`)) return
    setError('')
    try {
      await fetchApi(`/menu/${encodeURIComponent(menuKey)}`, { method: 'DELETE' })
      await loadData()
    } catch (err) {
      setError(err?.message || 'Gagal menghapus menu.')
    }
  }

  const handleToggleActive = async (item) => {
    const menuKey = getMenuKey(item)
    if (!menuKey) {
      setError(`ID menu "${item.name}" tidak valid untuk diubah statusnya.`)
      return
    }

    const nextIsActive = item?.is_active === false || item?.status === 'inactive'
    const payload = {
      status: nextIsActive ? 'active' : 'inactive',
      is_active: nextIsActive,
    }

    setError('')
    try {
      await fetchApi(`/menu/${encodeURIComponent(menuKey)}/status`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      })
      await loadData()
    } catch (err) {
      setError(err?.message || 'Gagal mengubah status menu.')
    }
  }

  return (
    <Card className="rounded-2xl border-[#e5dccb] bg-white">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-base text-[#2b1e16]">Manajemen Menu</CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari menu..."
            className="w-44"
          />
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setEditingMenu(null)
              setDialogOpen(true)
            }}
          >
            Tambah Menu
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {categoryOptions.map((cat) => {
            const active = selectedCategory === cat
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-full border px-3 py-1 text-xs transition ${active
                  ? 'border-[#2b1e16] bg-[#2b1e16] text-white'
                  : 'border-[#e5dccb] bg-[#faf7f1] text-[#6f5847] hover:bg-[#f1eadc]'
                  }`}
              >
                {cat}
              </button>
            )
          })}
        </div>

        {error && <p className="text-sm text-red-700">{error}</p>}

        {loading ? (
          <p className="text-sm text-[#6f5847]">Memuat menu...</p>
        ) : visibleMenus.length === 0 ? (
          <p className="text-sm text-[#6f5847]">
            {menus.length === 0
              ? 'Belum ada menu terdaftar.'
              : 'Tidak ada menu yang cocok dengan filter.'}
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleMenus.map((item, idx) => {
              const menuKey = getMenuKey(item)
              const imgSrc = resolveImageSrc(item?.image_url ?? item?.image ?? item?.photo)
              const catLabel = getCategoryLabel(item, categoryMap)

              return (
                <div
                  key={menuKey || idx}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-[#e5dccb] bg-[#faf7f1] p-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {imgSrc && (
                      <img
                        src={imgSrc}
                        alt={item.name}
                        className="h-11 w-11 shrink-0 rounded-lg border border-[#e5dccb] object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#2b1e16]">{item.name}</p>
                      <p className="truncate text-xs tabular-nums text-[#6f5847]">
                        {formatRupiah(item.price)}
                        {catLabel ? ` · ${catLabel}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!menuKey}
                      onClick={() => handleToggleActive(item)}
                    >
                      {item.is_active === false || item.status === 'inactive' ? 'Aktifkan' : 'Nonaktifkan'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!menuKey}
                      onClick={() => {
                        setEditingMenu({ ...item, id: menuKey })
                        setDialogOpen(true)
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={!menuKey}
                      onClick={() => handleDelete(item)}
                    >
                      Hapus
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>

      <MenuFormDialog
        key={editingMenu?.id ?? 'new-menu'}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        categories={categories}
        initialData={editingMenu}
        onSaved={loadData}
      />
    </Card>
  )
}