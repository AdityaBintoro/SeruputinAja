import { useCallback, useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { adminFetch } from './adminApi'


const INITIAL_FORM = {
  name: '',
  email: '',
  password: '',
  role: 'staff',
}

export default function UsersPage() {
  const [users, setUsers] = useState([])
  const [form, setForm] = useState(INITIAL_FORM)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const loadUsers = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await adminFetch('/users')
      setUsers(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err?.message || 'Gagal memuat daftar pengguna.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadUsers()
  }, [loadUsers])

  const handleCreate = async (event) => {
    event.preventDefault()
    setError('')
    setSaving(true)
    try {
      await adminFetch('/users', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          role: form.role,
        }),
      })
      setForm(INITIAL_FORM)
      await loadUsers()
    } catch (err) {
      setError(err?.message || 'Gagal menambah pengguna.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (user) => {
    if (!window.confirm(`Hapus pengguna "${user.email || user.name}"?`)) return
    setError('')
    try {
      await adminFetch(`/users/${user.id}`, { method: 'DELETE' })
      await loadUsers()
    } catch (err) {
      setError(err?.message || 'Gagal menghapus pengguna.')
    }
  }

  return (
    <Card className="rounded-2xl border-[#e5dccb] bg-white">
      <CardHeader>
        <CardTitle className="text-base text-[#2b1e16]">Manajemen Pengguna</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={handleCreate} className="grid gap-2 sm:grid-cols-5">
          <Input
            placeholder="Nama"
            value={form.name}
            onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            required
          />
          <Input
            type="email"
            placeholder="Email"
            value={form.email}
            onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
            required
          />
          <Input
            type="password"
            placeholder="Password"
            value={form.password}
            onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
            required
          />
          <select
            value={form.role}
            onChange={(e) => setForm((prev) => ({ ...prev, role: e.target.value }))}
            className="h-9 rounded-lg border border-[#e5dccb] bg-white px-2.5 text-sm text-[#2b1e16]"
          >
            <option value="staff">staff</option>
            <option value="admin">admin</option>
          </select>
          <Button type="submit" disabled={saving}>
            {saving ? 'Menyimpan...' : 'Tambah'}
          </Button>
        </form>

        {error && <p className="text-sm text-red-700">{error}</p>}

        {loading ? (
          <p className="text-sm text-[#6f5847]">Memuat pengguna...</p>
        ) : users.length === 0 ? (
          <p className="text-sm text-[#6f5847]">Belum ada data pengguna.</p>
        ) : (
          <div className="divide-y divide-[#f1eadc]">
            {users.map((user, idx) => (
              <div key={user.id ?? idx} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <p className="font-medium text-[#2b1e16]">{user.name || '-'}</p>
                  <p className="text-xs text-[#6f5847]">
                    {user.email || '-'} · {user.role || 'staff'}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={() => handleDelete(user)}
                >
                  Hapus
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}