export function returnPath(value: unknown) {
  return typeof value === 'string' && /^\/app(?:\/[\w-]+)?$/.test(value) ? value : '/app'
}

export function accountLink(register: boolean | 'forgot' = false) {
  return (
    '/account?' +
    new URLSearchParams({
      mode: register === 'forgot' ? 'forgot' : register ? 'signup' : 'login',
      back: returnPath(typeof location === 'undefined' ? '' : location.pathname),
    })
  )
}

export async function post(path: string, data: object = {}) {
  const res = await fetch('/api/auth/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw Error(res.status === 409 ? 'pending' : (body.code ?? 'unavailable'))
  return body
}

export function changeSession(destination: string) {
  try {
    localStorage.removeItem('pa:lessons:v1')
    localStorage.removeItem('pa:lessons:v1:last')
    localStorage.setItem('pa:session-change', String(Date.now()))
  } catch {
    /* Private browsing */
  }
  location.replace(returnPath(destination))
}
