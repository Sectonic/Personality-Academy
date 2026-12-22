const sensitive = /prompt|cookie|token|secret|authorization|bearer|password|api[_-]?key/i

export function publicError(error: unknown) {
  const record = error && typeof error === 'object' ? (error as Record<string, unknown>) : undefined
  const name =
    (error instanceof Error && error.name) || (typeof record?.name === 'string' ? record.name : 'UnknownError')
  const rawMessage =
    error instanceof Error ? error.message : typeof record?.message === 'string' ? record.message : undefined
  const status =
    typeof record?.statusCode === 'number' ? record.statusCode : typeof record?.status === 'number' ? record.status : undefined
  const code = typeof record?.code === 'string' || typeof record?.code === 'number' ? record.code : undefined
  const message = rawMessage && !sensitive.test(rawMessage) ? rawMessage.slice(0, 180) : undefined
  return {
    name: String(name).slice(0, 80),
    ...(message && { message }),
    ...(status !== undefined && { status }),
    ...(code !== undefined && { code }),
  }
}

export function logServerError(
  scope: string,
  error: unknown,
  context: Record<string, string | number | boolean | undefined> = {},
) {
  console.error(scope, { ...publicError(error), ...context })
}
