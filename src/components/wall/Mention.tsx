'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

import { useNicknameByUsername } from '@/components/contacts/nickname-by-username'
import { createClient } from '@/lib/supabase/client'

// Caché por sesión: ¿existe @username? (las menciones a usuarios inexistentes quedan como texto).
const exists = new Map<string, boolean>()
const pending = new Map<string, Promise<boolean>>()

function checkUser(username: string): Promise<boolean> {
  const key = username.toLowerCase()
  const known = exists.get(key)
  if (known !== undefined) return Promise.resolve(known)
  let p = pending.get(key)
  if (!p) {
    p = Promise.resolve(
      createClient()
        .from('profiles')
        .select('username')
        .ilike('username', username.replace(/[\\%_]/g, (c) => `\\${c}`))
        .limit(3),
    ).then(({ data }) => {
      const ok = (data ?? []).some((r: { username: string }) => r.username.toLowerCase() === key)
      exists.set(key, ok)
      pending.delete(key)
      return ok
    })
    pending.set(key, p)
  }
  return p
}

// "@username" como enlace al perfil; muestra el sobrenombre si es mi contacto.
export function Mention({ username }: { username: string }) {
  const nickOf = useNicknameByUsername()
  const [ok, setOk] = useState<boolean | undefined>(() => exists.get(username.toLowerCase()))

  useEffect(() => {
    let alive = true
    void checkUser(username).then((v) => alive && setOk(v))
    return () => {
      alive = false
    }
  }, [username])

  if (ok === false) return <>@{username}</>
  const nick = nickOf(username)
  return (
    <Link href={`/app/u/${username}`} title={nick ? `${nick} · @${username}` : undefined} className="font-medium text-blue-600 hover:underline">
      @{nick ?? username}
    </Link>
  )
}
