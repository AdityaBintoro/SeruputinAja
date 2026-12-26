import { useCallback, useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const API_BASE_URL = 'http://localhost:3001/api'
const INITIAL_FORM = { name: '', username: '', password: '', role: 'staff' }

async function fetchUsersApi(path, options = {}) {
  const token = localStorage.getItem('staff_token')
  const headers = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  }
  const response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers })
  const result = await response.json().catch(() => ({}))
  if (!response.ok || result?.success === false) {
    throw new Error(result?.message || `Permintaan API gagal (${response.status}).`)
  }
  return result
}

function formatDateTime(value) {
  if (!value) return 'Belum pernah login'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '-'
    : date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
}

export default function UsersPage() {
  const [users, setUsers] = useState([])
  const [form, setForm] = useState(INITIAL_FORM)
  const [editingId, setEditingId] = useState(null)
  const [editForm, setEditForm] = useState({ name: '', role: 'staff', is_active: true })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadUsers = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await fetchUsersApi('/users')
      setUsers(Array.isArray(result?.data) ? result.data : [])
    } catch (err) {
      setError(err?.message || 'Gagal memuat daftar pengguna.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
      ; (async () => {
        setError('')
        try {
          const result = await fetchUsersApi('/users')
          if (active) setUsers(Array.isArray(result?.data) ? result.data : [])
        } catch (err) {
          if (active) setError(err?.message || 'Gagal memuat daftar pengguna.')
        } finally {
          if (active) setLoading(false)
        }
      })()
    return () => { active = false }
  }, [])

  const handleCreate = async (e) => {
    e.preventDefault()
    setError('')
    setNotice('')
    const normalizedUsername = form.username.trim().toLowerCase()
    if (normalizedUsername && !/^[a-z0-9]{3,30}$/.test(normalizedUsername)) {
      setError('Username hanya boleh huruf kecil dan angka (3-30 karakter, tanpa garis bawah).')
      return
    }
    setSaving(true)
    try {
      const created = await fetchUsersApi('/users', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          password: form.password,
          role: form.role,
          ...(normalizedUsername ? { username: normalizedUsername } : {}),
        }),
      })
      setForm(INITIAL_FORM)
      await loadUsers()
      setNotice(
        created?.data?.username
          ? `Akun berhasil dibuat dengan username "${created.data.username}".`
          : 'Akun berhasil dibuat.'
      )
    } catch (err) {
      setError(err?.message || 'Gagal menambah pengguna.')
    } finally {
      setSaving(false)
    }
  }

  const startEdit = (user) => {
    setError('')
    setNotice('')
    setEditingId(user.id)
    setEditForm({ name: user.name || '', role: user.role || 'staff', is_active: user.is_active ?? true })
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditForm({ name: '', role: 'staff', is_active: true })
  }

  const handleSaveEdit = async (userId) => {
    const trimmedName = editForm.name.trim()
    if (!trimmedName) return setError('Nama tampilan wajib diisi.')
    setError('')
    setNotice('')
    setBusyId(userId)
    try {
      const updated = await fetchUsersApi(`/users/${encodeURIComponent(userId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: trimmedName, role: editForm.role, is_active: Boolean(editForm.is_active) }),
      })
      setEditingId(null)
      await loadUsers()
      setNotice(`Data pengguna "${updated?.data?.username || trimmedName}" berhasil diperbarui.`)
    } catch (err) {
      setError(err?.message || 'Gagal memperbarui pengguna.')
    } finally {
      setBusyId(null)
    }
  }

  const handleToggleActive = async (user) => {
    const nextActive = !(user.is_active ?? true)
    const label = user.username || user.user_name || user.name || `ID ${user.id}`
    if (!nextActive && !window.confirm(`Nonaktifkan akun "${label}"? Riwayat transaksi tetap tersimpan.`)) return
    setError('')
    setNotice('')
    setBusyId(user.id)
    try {
      await fetchUsersApi(`/users/${encodeURIComponent(user.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: nextActive }),
      })
      await loadUsers()
      setNotice(`Status akun "${label}" diubah menjadi ${nextActive ? 'aktif' : 'nonaktif'}.`)
    } catch (err) {
      setError(err?.message || 'Gagal mengubah status akun.')
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (user) => {
    const label = user.username || user.user_name || user.name || `ID ${user.id}`
    if (!window.confirm(`Hapus permanen akun "${label}"? Untuk staf resign, lebih aman dinonaktifkan.`)) return
    setError('')
    setNotice('')
    setBusyId(user.id)
    try {
      await fetchUsersApi(`/users/${encodeURIComponent(user.id)}`, { method: 'DELETE' })
      if (editingId === user.id) cancelEdit()
      await loadUsers()
      setNotice(`Akun "${label}" dihapus.`)
    } catch (err) {
      setError(err?.message || 'Gagal menghapus pengguna.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Card className="rounded-2xl border-[#e5dccb] bg-white">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-base text-[#2b1e16]">Manajemen Pengguna</CardTitle>
        <Button type="button" size="sm" variant="outline" onClick={loadUsers} disabled={loading}>
          {loading ? 'Memuat...' : 'Refresh'}
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={handleCreate} className="grid gap-2 sm:grid-cols-5">
          <Input placeholder="Nama tampilan (mis. Rizky)" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} required />
          <Input
            placeholder={form.role === 'staff' ? 'Username (kosongkan = stf001 dst)' : 'Username (mis. admin)'}
            value={form.username}
            onChange={(e) => setForm((p) => ({ ...p, username: e.target.value.toLowerCase().replace(/[^a-z0-9]/g, '') }))}
            required={form.role !== 'staff'}
          />
          <Input type="password" placeholder="Password" value={form.password} onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))} required />
          <select value={form.role} onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))} className="h-9 rounded-lg border border-[#e5dccb] bg-white px-2.5 text-sm text-[#2b1e16]">
            <option value="staff">staff</option>
            <option value="admin">admin</option>
          </select>
          <Button type="submit" disabled={saving}>{saving ? 'Menyimpan...' : 'Tambah'}</Button>
        </form>
        {notice && <p className="text-sm text-emerald-700">{notice}</p>}
        {error && <p className="text-sm text-red-700">{error}</p>}
        {loading ? (
          <p className="text-sm text-[#6f5847]">Memuat pengguna...</p>
        ) : users.length === 0 ? (
          <p className="text-sm text-[#6f5847]">Belum ada data pengguna.</p>
        ) : (
          <div className="divide-y divide-[#f1eadc]">
            {users.map((user, idx) => {
              const isActive = user.is_active ?? true
              const rowBusy = busyId === user.id
              const isEditing = editingId === user.id
              const username = user.username || user.user_name || '-'
              const lastLogin = user.last_login_at ?? user.lastLoginAt ?? null
              return (
                <div key={user.id ?? idx} className="py-3 text-sm">
                  {isEditing ? (
                    <div className="grid gap-2 sm:grid-cols-[1fr_130px_140px_auto]">
                      <Input value={editForm.name} onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))} placeholder="Nama tampilan" disabled={rowBusy} />
                      <select value={editForm.role} onChange={(e) => setEditForm((p) => ({ ...p, role: e.target.value }))} disabled={rowBusy} className="h-9 rounded-lg border border-[#e5dccb] bg-white px-2.5 text-sm text-[#2b1e16]">
                        <option value="staff">staff</option>
                        <option value="admin">admin</option>
                      </select>
                      <select value={editForm.is_active ? 'active' : 'inactive'} onChange={(e) => setEditForm((p) => ({ ...p, is_active: e.target.value === 'active' }))} disabled={rowBusy} className="h-9 rounded-lg border border-[#e5dccb] bg-white px-2.5 text-sm text-[#2b1e16]">
                        <option value="active">Aktif</option>
                        <option value="inactive">Nonaktif</option>
                      </select>
                      <div className="flex items-center gap-2">
                        <Button type="button" size="sm" disabled={rowBusy} onClick={() => handleSaveEdit(user.id)}>{rowBusy ? 'Menyimpan...' : 'Simpan'}</Button>
                        <Button type="button" size="sm" variant="outline" disabled={rowBusy} onClick={cancelEdit}>Batal</Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-medium text-[#2b1e16]">{user.name || '-'}</p>
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-stone-600'}`}>
                            {isActive ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </div>
                        <p className="text-xs text-[#6f5847]">{username} · {user.role || 'staff'} · Login: {formatDateTime(lastLogin)}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button type="button" size="sm" variant="outline" disabled={rowBusy} onClick={() => startEdit(user)}>Edit</Button>
                        <Button type="button" size="sm" variant="outline" disabled={rowBusy} onClick={() => handleToggleActive(user)}>{isActive ? 'Nonaktifkan' : 'Aktifkan'}</Button>
                        <Button type="button" size="sm" variant="destructive" disabled={rowBusy} onClick={() => handleDelete(user)}>Hapus</Button>
                      </div>
                    </div>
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