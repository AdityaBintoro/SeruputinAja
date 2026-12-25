import { useCallback, useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const API_URL = 'http://localhost:3001/api/categories'

function buildHeaders() {
  const headers = { 'Content-Type': 'application/json' }
  const token = localStorage.getItem('staff_token')
  if (token) headers.Authorization = `Bearer ${token}`
  return headers
}

export default function CategoryManager({ categories: externalCategories, onSaved }) {
  const isControlled = Array.isArray(externalCategories)
  const [items, setItems] = useState(isControlled ? externalCategories : [])
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(!isControlled)
  const [saving, setSaving] = useState(false)

  const loadCategories = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch(API_URL, { headers: buildHeaders() })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || data.success === false) {
        throw new Error(data.message || 'Gagal memuat kategori.')
      }
      const list = Array.isArray(data.data) ? data.data : Array.isArray(data) ? data : []
      setItems(list)
    } catch (err) {
      setError(err?.message || 'Gagal memuat kategori.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (isControlled) {
      setItems(externalCategories)
      return
    }
    loadCategories()
  }, [isControlled, externalCategories, loadCategories])

  const submit = async (event) => {
    event.preventDefault()
    const cleanName = name.trim()
    if (!cleanName) return

    setError('')
    setSaving(true)
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({ name: cleanName }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || data.success === false) {
        throw new Error(data.message || 'Gagal menambah kategori.')
      }
      setName('')
      if (!isControlled) await loadCategories()
      await onSaved?.(data.data)
    } catch (err) {
      setError(err?.message || 'Gagal menambah kategori.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="rounded-2xl border-[#e5dccb] bg-white">
      <CardHeader><CardTitle className="text-base">Kategori Menu</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={submit} className="mb-5 flex gap-2">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Nama kategori baru"
            disabled={saving}
            required
          />
          <Button type="submit" disabled={saving}>{saving ? 'Menambah...' : 'Tambah'}</Button>
        </form>
        {error && <p className="mb-3 text-xs text-red-700">{error}</p>}
        {loading ? (
          <p className="text-sm text-[#6f5847]">Memuat kategori...</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-[#6f5847]">Belum ada data kategori.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((category, idx) => (
              <div
                key={category.id ?? idx}
                className="rounded-xl border border-[#e5dccb] bg-[#faf7f1] px-4 py-3 text-sm"
              >
                {category.name}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}