import { describe, expect, it, vi } from 'vitest'
import { runStagedMediaMutation, tryMediaCleanup, UncertainMediaCommitError } from './media-staging'
describe('media staging', () => {
  it('cleans only staged paths on partial upload failure', async () => {
    const remove = vi.fn().mockResolvedValue(undefined)
    const commit = vi.fn()
    await expect(runStagedMediaMutation({
      stage: async track => { track(['fresh']); throw new Error('upload failed') },
      commit, verify: async () => false, remove,
    })).rejects.toThrow('upload failed')
    expect(remove).toHaveBeenCalledWith(['fresh'])
    expect(commit).not.toHaveBeenCalled()
  })
  it('rolls back on confirmed rejection, never on an ambiguous commit', async () => {
    const remove = vi.fn().mockResolvedValue(undefined)
    const stage = async (track: (paths: string[]) => void) => { track(['fresh']); return 1 }
    const verify = async () => false
    await expect(runStagedMediaMutation({
      stage, verify, remove, commit: async () => { throw Object.assign(new Error('denied'), { code: 'permission-denied' }) },
    })).rejects.toThrow('denied')
    expect(remove).toHaveBeenCalledOnce()
    remove.mockClear()
    await expect(runStagedMediaMutation({
      stage, verify, remove, commit: async () => { throw new Error('disconnected') },
    })).rejects.toBeInstanceOf(UncertainMediaCommitError)
    expect(remove).not.toHaveBeenCalled()
  })
  it('accepts a verified commit despite a lost response', async () => {
    const remove = vi.fn()
    expect(await runStagedMediaMutation({
      stage: async track => { track(['fresh']); return 12 },
      commit: async () => { throw new Error('lost response') },
      verify: async () => true, remove,
    })).toBe(12)
    expect(remove).not.toHaveBeenCalled()
  })
  it('retries deletion idempotently and reports unresolved cleanup', async () => {
    const remove = vi.fn().mockRejectedValue(new Error('network'))
    expect(await tryMediaCleanup(['one', 'one', 'two'], remove)).toBe(false)
    expect(remove.mock.calls).toEqual([[['one', 'two']], [['one', 'two']]])
  })
})
