import { useCallback, useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const API_BASE = 'http://localhost:3001/api/categories'
const ADMIN_API_URL = `${API_BASE}/admin`

function buildHeaders() {
  const headers = { 'Content-Type': 'application/json' }
  const token = localStorage.getItem('staff_token')
  if (token) headers.Authorization = `Bearer ${token}`
  return headers
}

async function parseJsonSafe(res) {
  return res.json().catch(() => ({}))
}

export default function CategoryManager({ categories: externalCategories, onSaved }) {
  const isControlled = Array.isArray(externalCategories)
  const [items, setItems] = useState(isControlled ? externalCategories : [])
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(!isControlled)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [editingName, setEditingName] = useState('')
  const [busyId, setBusyId] = useState(null)

  const loadCategories = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const res = await fetch(ADMIN_API_URL, { headers: buildHeaders() })
      const data = await parseJsonSafe(res)
      if (!res.ok || data.success === false) throw new Error(data.message || 'Gagal memuat kategori.')
      setItems(Array.isArray(data.data) ? data.data : Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err?.message || 'Gagal memuat kategori.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (isControlled) return setItems(externalCategories)
    loadCategories()
  }, [isControlled, externalCategories, loadCategories])

  const refreshAfterMutation = async (payload) => {
    if (!isControlled) await loadCategories()
    await onSaved?.(payload)
  }

  const submit = async (event) => {
    event.preventDefault()
    const cleanName = name.trim()
    if (!cleanName) return
    setError(''); setSaving(true)
    try {
      const res = await fetch(API_BASE, { method: 'POST', headers: buildHeaders(), body: JSON.stringify({ name: cleanName }) })
      const data = await parseJsonSafe(res)
      if (!res.ok || data.success === false) throw new Error(data.message || 'Gagal menambah kategori.')
      setName('')
      await refreshAfterMutation(data.data)
    } catch (err) {
      setError(err?.message || 'Gagal menambah kategori.')
    } finally {
      setSaving(false)
    }
  }

  const startEdit = (category) => { setError(''); setEditingId(category.id); setEditingName(category.name ?? '') }
  const cancelEdit = () => { setEditingId(null); setEditingName('') }

  const saveEdit = async (category) => {
    const cleanName = editingName.trim()
    if (!cleanName) return setError('Nama kategori tidak boleh kosong.')
    setError(''); setBusyId(category.id)
    try {
      const res = await fetch(`${API_BASE}/${encodeURIComponent(category.id)}`, {
        method: 'PATCH', 
        headers: buildHeaders(),
        body: JSON.stringify({ name: cleanName }),
      })
      const data = await parseJsonSafe(res)
      if (!res.ok || data.success === false) throw new Error(data.message || 'Gagal memperbarui kategori.')
      cancelEdit()
      await refreshAfterMutation(data.data)
    } catch (err) {
      setError(err?.message || 'Gagal memperbarui kategori.')
    } finally {
      setBusyId(null)
    }
  }

  const deleteCategory = async (category) => {
    if (!window.confirm(`Hapus kategori "${category.name}"?`)) return
    setError(''); setBusyId(category.id)
    try {
      const res = await fetch(`${API_BASE}/${encodeURIComponent(category.id)}`, { method: 'DELETE', headers: buildHeaders() })
      const data = await parseJsonSafe(res)
      if (!res.ok || data.success === false) throw new Error(data.message || 'Gagal menghapus kategori.')
      if (editingId === category.id) cancelEdit()
      await refreshAfterMutation({ id: category.id, deleted: true })
    } catch (err) {
      setError(err?.message || 'Gagal menghapus kategori.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Card className="rounded-2xl border-[#e5dccb] bg-white">
      <CardHeader><CardTitle className="text-base">Kategori Menu</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={submit} className="mb-5 flex gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama kategori baru" disabled={saving} required />
          <Button type="submit" disabled={saving}>{saving ? 'Menambah...' : 'Tambah'}</Button>
        </form>
        {error && <p className="mb-3 text-xs text-red-700">{error}</p>}
        {loading ? <p className="text-sm text-[#6f5847]">Memuat kategori...</p> : items.length === 0 ? <p className="text-sm text-[#6f5847]">Belum ada data kategori.</p> : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((category, idx) => {
              const isEditing = editingId === category.id
              const isBusy = busyId === category.id
              return (
                <div key={category.id ?? idx} className="flex items-center justify-between gap-2 rounded-xl border border-[#e5dccb] bg-[#faf7f1] px-4 py-3 text-sm">
                  {isEditing ? (
                    <>
                      <Input value={editingName} onChange={(e) => setEditingName(e.target.value)} disabled={isBusy} className="h-8 bg-white text-sm" />
                      <div className="flex shrink-0 gap-1.5">
                        <Button type="button" size="sm" disabled={isBusy} onClick={() => saveEdit(category)}>Simpan</Button>
                        <Button type="button" size="sm" variant="outline" disabled={isBusy} onClick={cancelEdit}>Batal</Button>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1 truncate font-medium text-[#2b1e16]">{category.name}</span>
                      <div className="flex shrink-0 gap-1.5">
                        <Button type="button" size="sm" variant="outline" disabled={isBusy || category.id == null} onClick={() => startEdit(category)}>Edit</Button>
                        <Button type="button" size="sm" variant="destructive" disabled={isBusy || category.id == null} onClick={() => deleteCategory(category)}>Hapus</Button>
                      </div>
                    </>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}