// Compensation for independent R2 and Firestore operations. Before a commit
// begins, only fresh staging paths may be removed. After an ambiguous commit,
// never remove files: the database might already reference them.
export function isDefinitiveCommitFailure(error: unknown) {
  const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined
  return ['permission-denied', 'unauthenticated', 'invalid-argument', 'failed-precondition', 'already-exists', 'not-found', 'aborted'].includes(String(code))
}

export class UncertainMediaCommitError extends Error {
  constructor() {
    super('Não foi possível confirmar a gravação. Verifique a timeline antes de tentar novamente. As imagens foram preservadas para evitar perda de dados.')
    this.name = 'UncertainMediaCommitError'
  }
}

export async function tryMediaCleanup(paths: string[], remove: (paths: string[]) => Promise<unknown>): Promise<boolean> {
  const unique = [...new Set(paths.filter(Boolean))]
  if (!unique.length) return true
  try { await remove(unique); return true } catch {
    // R2 deletion is idempotent; retry once, while authorization still applies.
    try { await remove(unique); return true } catch { return false }
  }
}

export async function runStagedMediaMutation<T>({
  stage,
  commit,
  verify,
  remove,
}: {
  stage: (track: (paths: string[]) => void) => Promise<T>
  commit: (value: T) => Promise<unknown>
  verify: (value: T) => Promise<boolean>
  remove: (paths: string[]) => Promise<unknown>
}): Promise<T> {
  const staged = new Set<string>()
  const track = (paths: string[]) => paths.forEach(path => staged.add(path))
  let value: T
  try {
    value = await stage(track)
  } catch (error) {
    await tryMediaCleanup([...staged], remove)
    throw error
  }
  try {
    await commit(value)
    return value
  } catch (error) {
    // A response may be lost after the commit was accepted.
    if (await verify(value).catch(() => false)) return value
    if (isDefinitiveCommitFailure(error)) {
      await tryMediaCleanup([...staged], remove)
      throw error
    }
    throw new UncertainMediaCommitError()
  }
}

/** Unique per operation, deterministic between the client and Worker so
 * partially copied targets can be identified when the response is lost. */
export function stagedCopyPath(source: string, targetCoupleId: string, operationId: string, index: number) {
  const eventId = source.split('/')[3]
  const name = source.slice(source.lastIndexOf('/') + 1).slice(-160)
  return `couples/${targetCoupleId}/events/${eventId}/copy-${operationId}-${index}-${name}`
}
