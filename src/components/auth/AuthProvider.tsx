import { onAuthStateChanged } from 'firebase/auth'
import { useEffect, useMemo, useRef, useState } from 'react'
import { firebaseAuth } from '../../lib/firebase/client'
import { clearEventDrafts, eventDraftStorage } from '../../lib/timeline/event-drafts'
import { AuthContext, type AppUser } from './auth-context'

function currentUser(): AppUser | null {
  const user = firebaseAuth.currentUser
  return user ? { id: user.uid, email: user.email, user_metadata: { name: user.displayName } } : null
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null)
  const [loading, setLoading] = useState(true)
  const previousUserId = useRef<string | null>(null)
  useEffect(() => onAuthStateChanged(firebaseAuth, () => {
    const nextUserId = firebaseAuth.currentUser?.uid ?? null
    if (!nextUserId || (previousUserId.current && previousUserId.current !== nextUserId)) clearEventDrafts(eventDraftStorage())
    previousUserId.current = nextUserId
    setUser(currentUser())
    setLoading(false)
  }), [])
  const value = useMemo(() => ({ user, loading, refreshSession: async () => setUser(currentUser()) }), [user, loading])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
