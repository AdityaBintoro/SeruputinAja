import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const API_BASE_URL = 'http://localhost:3001/api'
const ASSET_ORIGIN = API_BASE_URL.replace(/\/api$/, '')
const MAX_MENU_IMAGE_SIZE = 5 * 1024 * 1024

const buildInitialForm = (initialData, categories) => ({
  name: initialData?.name || '',
  category_id: String(
    initialData?.category_id ?? initialData?.categoryId ?? categories[0]?.id ?? ''
  ),
  description: initialData?.description || '',
  price: initialData?.price != null ? String(initialData.price) : '',
  image: initialData?.image ?? initialData?.image_url ?? initialData?.photo ?? '',
})

const fileToDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
      } else {
        reject(new Error('Gagal membaca file gambar.'))
      }
    }
    reader.onerror = () => reject(reader.error || new Error('Gagal membaca file gambar.'))
    reader.readAsDataURL(file)
  })

const resolveImageSrc = (src) => {
  const raw = String(src || '').trim()
  if (!raw) return ''
  if (/^(https?:\/\/|blob:|data:)/i.test(raw)) return raw
  const normalized = `/${raw.replace(/^\.?\//, '').replace(/^\/+/, '')}`
  if (normalized.startsWith('/uploads/')) return `${ASSET_ORIGIN}${normalized}`
  return normalized
}

export default function MenuFormDialog({
  open,
  onOpenChange,
  categories = [],
  initialData,
  onSaved,
}) {
  const [form, setForm] = useState(() => buildInitialForm(initialData, categories))
  const [imageFile, setImageFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setForm(buildInitialForm(initialData, categories))
    setImageFile(null)
    setError('')
  }, [open, initialData, categories])

  useEffect(() => {
    if (!imageFile) {
      setPreviewUrl('')
      return
    }
    const objectUrl = URL.createObjectURL(imageFile)
    setPreviewUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [imageFile])

  const updateField = (key) => (event) => {
    const value = event.target.value
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const handleFileChange = (event) => {
    const file = event.target.files?.[0] || null
    if (!file) {
      setImageFile(null)
      return
    }
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('File harus berupa gambar JPG, PNG, WEBP, atau GIF.')
      return
    }
    if (file.size > MAX_MENU_IMAGE_SIZE) {
      setError('Ukuran gambar maksimal 5 MB.')
      return
    }

    setError('')
    setImageFile(file)
  }

  const submit = async (event) => {
    event.preventDefault()
    setError('')

    const trimmedName = form.name.trim()
    const categoryId = Number(form.category_id || categories[0]?.id)
    const numericPrice = Number(form.price)
    const imagePath = imageFile ? '' : form.image.trim()

    if (!trimmedName) {
      setError('Nama menu wajib diisi.')
      return
    }
    if (!Number.isFinite(categoryId) || categoryId <= 0) {
      setError('Kategori menu belum valid.')
      return
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      setError('Harga menu tidak valid.')
      return
    }

    setSaving(true)
    try {
      const token = localStorage.getItem('staff_token')
      const isEdit = Boolean(initialData?.id)
      const endpoint = isEdit
        ? `${API_BASE_URL}/menu/${encodeURIComponent(String(initialData.id))}`
        : `${API_BASE_URL}/menu`

      const body = {
        name: trimmedName,
        category_id: categoryId,
        description: form.description.trim(),
        price: numericPrice,
      }

      if (imageFile) {
        body.image_data = await fileToDataUrl(imageFile)
      } else if (imagePath) {
        body.image = imagePath
        body.image_url = imagePath
      }

      const res = await fetch(endpoint, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
      })

      const json = await res.json().catch(() => ({}))
      if (!res.ok || json?.success === false) {
        throw new Error(json?.message || 'Gagal menyimpan menu.')
      }

      await onSaved?.()
      onOpenChange(false)
    } catch (err) {
      setError(err?.message || 'Gagal menyimpan menu.')
    } finally {
      setSaving(false)
    }
  }

  const activePreview = previewUrl || resolveImageSrc(form.image)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{initialData ? 'Edit Menu' : 'Tambah Menu'}</DialogTitle>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-3">
          <label className="block space-y-1 text-sm">
            <span>Nama menu</span>
            <Input value={form.name} onChange={updateField('name')} required />
          </label>

          <label className="block space-y-1 text-sm">
            <span>Kategori</span>
            <select
              value={form.category_id}
              onChange={updateField('category_id')}
              className="h-9 w-full rounded-lg border border-[#39291f]/20 bg-white px-2.5 text-sm"
              required
            >
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1 text-sm">
            <span>Deskripsi</span>
            <Input value={form.description} onChange={updateField('description')} />
          </label>

          <label className="block space-y-1 text-sm">
            <span>Harga</span>
            <Input
              type="number"
              min="0"
              value={form.price}
              onChange={updateField('price')}
              required
            />
          </label>

          <label className="block space-y-1 text-sm">
            <span>Upload file gambar</span>
            <Input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleFileChange}
              className="cursor-pointer file:mr-3 file:rounded-md file:border-0 file:bg-[#2b1e16] file:px-2.5 file:py-1 file:text-xs file:text-white"
            />
          </label>

          {activePreview && (
            <div className="flex items-center gap-3 rounded-xl border border-[#e5dccb] bg-[#faf7f1] p-2">
              <img
                src={activePreview}
                alt="Preview menu"
                className="h-14 w-14 rounded-lg border border-[#e5dccb] object-cover"
              />
              <div className="min-w-0 flex-1 text-xs text-[#6f5847]">
                <p className="truncate font-medium text-[#2b1e16]">
                  {imageFile ? imageFile.name : 'Gambar saat ini'}
                </p>
                {imageFile && (
                  <button
                    type="button"
                    onClick={() => setImageFile(null)}
                    className="mt-1 text-[11px] underline"
                  >
                    Batal pilih file
                  </button>
                )}
              </div>
            </div>
          )}

          {error && <p className="text-xs text-red-700">{error}</p>}

          <Button type="submit" className="w-full" disabled={saving}>
            {saving ? 'Menyimpan...' : 'Simpan Menu'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}