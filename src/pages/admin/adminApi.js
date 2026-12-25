export async function adminFetch(path, options = {}) {
  const token = localStorage.getItem('staff_token')
  const headers = new Headers(options.headers || {})

  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(`http://localhost:3001/api${path}`, {
    ...options,
    headers,
  })
  const result = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(result.message || 'Permintaan API gagal.')
  }

  if (result && typeof result === 'object' && 'success' in result) {
    return result.data
  }
  return result
}

export async function adminFetchRaw(path, options = {}) {
  const token = localStorage.getItem('staff_token')
  const headers = new Headers(options.headers || {})
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')

  const response = await fetch(`http://localhost:3001/api${path}`, {
    ...options,
    headers,
  })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.message || 'Permintaan API gagal.')
  return result
}
