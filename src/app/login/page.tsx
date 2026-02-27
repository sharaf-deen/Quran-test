'use client'

import { useState } from 'react'
import { supabaseBrowser } from '@/lib/supabaseBrowser'

export default function LoginPage() {
  const supabase = supabaseBrowser()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState<string>('')

  async function signUpOrIn(mode: 'signup' | 'signin') {
    setMsg('')
    if (!email || !password) {
      setMsg('Email + password required')
      return
    }

    if (mode === 'signup') {
      const { error } = await supabase.auth.signUp({ email, password })
      if (error) return setMsg(error.message)
      setMsg('Account created. Now sign in.')
      return
    }

    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) return setMsg(error.message)

    // best-effort profile upsert (depends on your schema)
    await supabase.from('profiles').upsert({ id: data.user.id, role: 'parent' })

    window.location.href = '/app'
  }

  return (
    <main>
      <h1>Login</h1>
      <div style={{ maxWidth: 420 }}>
        <input placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <div className="row">
          <button onClick={() => signUpOrIn('signin')}>Sign in</button>
          <button onClick={() => signUpOrIn('signup')}>Create account</button>
        </div>
        {msg && <p style={{ color: 'crimson' }}>{msg}</p>}
      </div>
    </main>
  )
}
