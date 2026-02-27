'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabaseBrowser } from '@/lib/supabaseBrowser'

function pct(score: number | null, max: number | null) {
  const s = typeof score === 'number' ? score : 0
  const m = typeof max === 'number' && max > 0 ? max : 0
  if (!m) return 0
  return Math.round((s / m) * 100)
}

export default function Results() {
  const supabase = useMemo(() => supabaseBrowser(), [])
  const [data, setData] = useState<any>(null)
  const [err, setErr] = useState<string>('')

  useEffect(() => {
    ;(async () => {
      try {
        const params = new URLSearchParams(window.location.search)
        const attemptId = params.get('attemptId')
        if (!attemptId) throw new Error('attemptId missing')

        const a = await supabase.from('attempts').select('*').eq('id', attemptId).single()
        if (a.error) throw new Error(a.error.message)

        const items = await supabase
          .from('attempt_items')
          .select('prompt,answer,is_correct')
          .eq('attempt_id', attemptId)
        if (items.error) throw new Error(items.error.message)

        setData({ attempt: a.data, items: items.data })
      } catch (e: any) {
        setErr(e?.message ?? 'Load error')
      }
    })()
  }, [])

  if (err) return <main><p style={{ color: 'crimson' }}>{err}</p></main>
  if (!data) return <main><p>Loading...</p></main>

  return (
    <main>
      <h1>Results</h1>
      <p className="badge">
        Score {data.attempt.score}/{data.attempt.max_score} ({pct(data.attempt.score, data.attempt.max_score)}%)
      </p>

      {data.items.map((it: any, i: number) => (
        <div key={i} className="card">
          <p style={{ fontWeight: 700 }}>{it.is_correct ? '✅ Correct' : '❌ Wrong'}</p>
          {/* Minimal MVP: later we can show question/answer/correction */}
        </div>
      ))}

      <p>
        <a href="/app">Back to Dashboard</a>
      </p>
    </main>
  )
}
