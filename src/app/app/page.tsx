'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabaseBrowser } from '@/lib/supabaseBrowser'

type Child = { id: string; name: string; level: number }
type Attempt = {
  id: string
  child_id: string
  score: number | null
  max_score: number | null
  started_at: string | null
  finished_at: string | null
}

function pct(score: number | null, max: number | null) {
  const s = typeof score === 'number' ? score : 0
  const m = typeof max === 'number' && max > 0 ? max : 0
  if (!m) return 0
  return Math.round((s / m) * 100)
}

function fmtDate(s?: string | null) {
  if (!s) return ''
  return new Date(s).toLocaleString()
}

export default function Dashboard() {
  const supabase = useMemo(() => supabaseBrowser(), [])
  const [children, setChildren] = useState<Child[]>([])
  const [attempts, setAttempts] = useState<Attempt[]>([])
  const [name, setName] = useState('')
  const [level, setLevel] = useState(1)
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState<string>('')

  async function load() {
    setErr('')
    const { data: userData } = await supabase.auth.getUser()
    if (!userData.user) {
      window.location.href = '/login'
      return
    }

    const c = await supabase.from('children').select('id,name,level')
    if (c.error) return setErr(c.error.message)
    setChildren(c.data ?? [])

    const a = await supabase
      .from('attempts')
      .select('id,child_id,score,max_score,started_at,finished_at')
      .order('started_at', { ascending: false })
      .limit(200)
    if (a.error) return setErr(a.error.message)
    setAttempts(a.data ?? [])
  }

  useEffect(() => {
    load()
  }, [])

  async function addChild() {
    setErr('')
    const { data: userData } = await supabase.auth.getUser()
    if (!userData.user) {
      window.location.href = '/login'
      return
    }
    if (!name.trim()) return setErr('Child name required')

    const r = await supabase.from('children').insert({
      parent_id: userData.user.id,
      name: name.trim(),
      level,
    })
    if (r.error) return setErr(r.error.message)

    setName('')
    setLevel(1)
    load()
  }

  async function updateLevel(childId: string, newLevel: number) {
    setErr('')
    setSaving(childId)
    const r = await supabase.from('children').update({ level: newLevel }).eq('id', childId)
    setSaving('')
    if (r.error) return setErr(r.error.message)
    load()
  }

  const attemptsByChild = useMemo(() => {
    const map: Record<string, Attempt[]> = {}
    for (const a of attempts) {
      if (!map[a.child_id]) map[a.child_id] = []
      map[a.child_id].push(a)
    }
    return map
  }, [attempts])

  return (
    <main>
      <h1>Dashboard</h1>
      <p className="muted">Start a test from here. Difficulty comes from the child level.</p>
      {err && <p style={{ color: 'crimson' }}>{err}</p>}

      <div className="card">
        <h2>Add child</h2>
        <div className="row">
          <div style={{ flex: 1, minWidth: 220 }}>
            <input placeholder="Child name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div style={{ width: 160 }}>
            <select value={level} onChange={(e) => setLevel(parseInt(e.target.value || '1'))}>
              {Array.from({ length: 10 }).map((_, i) => (
                <option key={i + 1} value={i + 1}>
                  Level {i + 1}
                </option>
              ))}
            </select>
          </div>
        </div>
        <button onClick={addChild}>Add</button>
      </div>

      {children.map((c) => (
        <div key={c.id} className="card">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontSize: 18, fontWeight: 700 }}>{c.name}</div>
              <div className="small muted">ID: {c.id}</div>
            </div>
            <span className="badge">Level {c.level}</span>
          </div>

          <div className="row" style={{ marginTop: 10, justifyContent: 'space-between' }}>
            <div style={{ width: 220 }}>
              <select
                defaultValue={c.level}
                onChange={(e) => updateLevel(c.id, parseInt(e.target.value || String(c.level)))}
                disabled={saving === c.id}
              >
                {Array.from({ length: 10 }).map((_, i) => (
                  <option key={i + 1} value={i + 1}>
                    Set level {i + 1}
                  </option>
                ))}
              </select>
              <div className="small muted">Change level for next tests.</div>
            </div>

            <div>
              <a href={`/app/test?childId=${c.id}&surahId=78&from=1&to=10`}>▶ Start Test (An-Naba 1–10)</a>
              <div className="small muted">Auto level-up if score ≥ 80%.</div>
            </div>
          </div>

          <div style={{ marginTop: 12 }}>
            <h3 style={{ margin: '10px 0' }}>History</h3>
            {(attemptsByChild[c.id] ?? []).length === 0 ? (
              <p className="muted">No attempts yet.</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: 'left', borderBottom: '1px solid #eee', padding: '6px' }}>Date</th>
                      <th style={{ textAlign: 'left', borderBottom: '1px solid #eee', padding: '6px' }}>Score</th>
                      <th style={{ textAlign: 'left', borderBottom: '1px solid #eee', padding: '6px' }}>%</th>
                      <th style={{ textAlign: 'left', borderBottom: '1px solid #eee', padding: '6px' }}>Link</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(attemptsByChild[c.id] ?? []).slice(0, 10).map((a) => (
                      <tr key={a.id}>
                        <td style={{ padding: '6px', borderBottom: '1px solid #f3f3f3' }}>
                          {fmtDate(a.finished_at ?? a.started_at)}
                        </td>
                        <td style={{ padding: '6px', borderBottom: '1px solid #f3f3f3' }}>
                          {(a.score ?? 0)}/{(a.max_score ?? 0)}
                        </td>
                        <td style={{ padding: '6px', borderBottom: '1px solid #f3f3f3' }}>
                          {pct(a.score, a.max_score)}%
                        </td>
                        <td style={{ padding: '6px', borderBottom: '1px solid #f3f3f3' }}>
                          <a href={`/app/results?attemptId=${a.id}`}>Results</a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="small muted" style={{ marginTop: 6 }}>
                  Showing last 10 attempts.
                </div>
              </div>
            )}
          </div>
        </div>
      ))}
    </main>
  )
}
