'use client'

import { useCallback } from 'react'

import { useShell } from '@/components/oldi/shell-context'
import { useContactMeta } from './contact-meta'

// Sobrenombre por @usuario (para datos que solo traen username: tarjetas compartidas, Personas cerca).
// Solo aplica a mis contactos (sus perfiles ya están en el shell) y solo en mi vista.
export function useNicknameByUsername(): (username: string | undefined) => string | undefined {
  const { contacts } = useShell()
  const { nicknames } = useContactMeta()
  return useCallback(
    (username) => {
      if (!username) return undefined
      const c = contacts.find((x) => x.username.toLowerCase() === username.toLowerCase())
      return c ? nicknames.get(c.id) : undefined
    },
    [contacts, nicknames],
  )
}
