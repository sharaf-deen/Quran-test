'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabaseBrowser } from '@/lib/supabaseBrowser'
import { buildQuestionsForLevel, gradeFillBlanks, gradeWriteNext } from '@/lib/exercises'

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n))
}

export default function TestPage() {
  const supabase = useMemo(() => supabaseBrowser(), [])
  const [questions, setQuestions] = useState<any[]>([])
  const [step, setStep] = useState(0)
  const [attemptId, setAttemptId] = useState<string | null>(null)
  const [childId, setChildId] = useState<string>('')
  const [childLevel, setChildLevel] = useState<number>(1)

  const [tplNext, setTplNext] = useState<string>('')
  const [tplBlanks, setTplBlanks] = useState<string>('')
  const [tplWrite, setTplWrite] = useState<string>('')

  const [choice, setChoice] = useState<string>('')
  const [fillWords, setFillWords] = useState<string[]>([])
  const [writeText, setWriteText] = useState<string>('')

  const [err, setErr] = useState<string>('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    init()
  }, [])

  async function getTemplateId(kind: string) {
    const r = await supabase.from('exercise_templates').select('id').eq('kind', kind).eq('is_active', true).maybeSingle()
    if (r.error) return ''
    return r.data.id as string
  }

  async function init() {
    try {
      setErr('')
      const params = new URLSearchParams(window.location.search)
      const cid = params.get('childId') || ''
      setChildId(cid)

      const surahId = Number(params.get('surahId'))
      const from = Number(params.get('from'))
      const to = Number(params.get('to'))

      const { data: userData } = await supabase.auth.getUser()
      if (!userData.user) {
        window.location.href = '/login'
        return
      }

      const child = await supabase.from('children').select('level').eq('id', cid).single()
      if (child.error) throw new Error(child.error.message)
      const level = child.data.level ?? 1
      setChildLevel(level)

      const a = await supabase
        .from('ayahs')
        .select('id,ayah_number,text_uthmani,text_plain')
        .eq('surah_id', surahId)
        .gte('ayah_number', from)
        .lte('ayah_number', to)
        .order('ayah_number')

      if (a.error) throw new Error(a.error.message)
      const ayahs = a.data ?? []
      if (ayahs.length < 2) throw new Error('Not enough ayahs in this range.')

      const now = new Date().toISOString()
      const ins = await supabase
        .from('attempts')
        .insert({ child_id: cid, surah_id: surahId, from_ayah: from, to_ayah: to, max_score: 0, started_at: now })
        .select('id')
        .single()

      if (ins.error) throw new Error(ins.error.message)
      setAttemptId(ins.data.id)

      const tNext = await getTemplateId('next_ayah')
      const tBlanks = await getTemplateId('fill_blanks')
      const tWrite = await getTemplateId('write_next')
      setTplNext(tNext || '')
      setTplBlanks(tBlanks || '')
      setTplWrite(tWrite || tNext || '')

      const qs = buildQuestionsForLevel(ayahs, level)
      setQuestions(qs)
      await supabase.from('attempts').update({ max_score: qs.length }).eq('id', ins.data.id)
    } catch (e: any) {
      setErr(e?.message ?? 'Init error')
    }
  }

  async function finishAttemptAndMaybeLevelUp(attemptId: string, childId: string) {
    const items = await supabase.from('attempt_items').select('is_correct').eq('attempt_id', attemptId)
    if (items.error) throw new Error(items.error.message)

    const total = items.data?.length ?? 0
    const score = items.data?.filter((i: any) => i.is_correct).length ?? 0
    const percent = total > 0 ? score / total : 0

    await supabase
      .from('attempts')
      .update({ score, finished_at: new Date().toISOString() })
      .eq('id', attemptId)

    // Auto progression: if score ≥ 80% -> level + 1 (max 10)
    if (total > 0 && percent >= 0.8) {
      const nextLevel = clamp((childLevel ?? 1) + 1, 1, 10)
      if (nextLevel !== childLevel) {
        await supabase.from('children').update({ level: nextLevel }).eq('id', childId)
      }
    }
  }

  async function submit() {
    if (!attemptId) return
    const q = questions[step]
    if (!q) return

    setErr('')
    setBusy(true)
    try {
      if (q.kind === 'next_ayah') {
        if (!choice) throw new Error('Select an option')
        const isCorrect = choice === q.prompt.correctAyahId
        const r = await supabase.from('attempt_items').insert({
          attempt_id: attemptId,
          exercise_template_id: tplNext || null,
          ayah_id: q.ayahId,
          prompt: q.prompt,
          answer: { choiceAyahId: choice },
          is_correct: isCorrect,
          points: 1,
        })
        if (r.error) throw new Error(r.error.message)
      } else if (q.kind === 'fill_blanks') {
        const need = (q.prompt.missing as any[]).length
        if (fillWords.filter(Boolean).length < need) throw new Error('Fill all blanks')
        const grade = gradeFillBlanks(q.prompt.missing, fillWords)
        const isCorrect = grade.correct === grade.total
        const r = await supabase.from('attempt_items').insert({
          attempt_id: attemptId,
          exercise_template_id: tplBlanks || null,
          ayah_id: q.ayahId,
          prompt: q.prompt,
          answer: { fillWords },
          is_correct: isCorrect,
          points: 1,
        })
        if (r.error) throw new Error(r.error.message)
      } else {
        if (!writeText.trim()) throw new Error('Write the next ayah')
        const isCorrect = gradeWriteNext(q.prompt.expected_next_plain, writeText)
        const r = await supabase.from('attempt_items').insert({
          attempt_id: attemptId,
          exercise_template_id: tplWrite || null,
          ayah_id: q.ayahId,
          prompt: q.prompt,
          answer: { text: writeText },
          is_correct: isCorrect,
          points: 1,
        })
        if (r.error) throw new Error(r.error.message)
      }

      if (step + 1 < questions.length) {
        setChoice('')
        setFillWords([])
        setWriteText('')
        setStep(step + 1)
      } else {
        await finishAttemptAndMaybeLevelUp(attemptId, childId)
        window.location.href = `/app/results?attemptId=${attemptId}`
      }
    } catch (e: any) {
      setErr(e?.message ?? 'Submit error')
    } finally {
      setBusy(false)
    }
  }

  if (err && !questions.length) return <main><p style={{ color: 'crimson' }}>{err}</p></main>
  if (!questions.length) return <main><p>Loading...</p></main>

  const q = questions[step]

  return (
    <main>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0 }}>Test</h1>
        <span className="badge">Level {childLevel}</span>
      </div>
      <p className="muted">Question {step + 1}/{questions.length}</p>
      {err && <p style={{ color: 'crimson' }}>{err}</p>}

      {q.kind === 'next_ayah' ? (
        <div className="card">
          <h2>QCM — Next Ayah</h2>
          <p style={{ fontSize: 24, lineHeight: 1.8 }}>{q.prompt.current_text}</p>
          {q.prompt.options.map((o: any) => (
            <label key={o.ayahId}>
              <input type="radio" name="qcm" checked={choice === o.ayahId} onChange={() => setChoice(o.ayahId)} />
              {o.label}
            </label>
          ))}
        </div>
      ) : q.kind === 'fill_blanks' ? (
        <div className="card">
          <h2>Fill blanks</h2>
          <p style={{ fontSize: 22, lineHeight: 1.8 }}>{q.prompt.masked}</p>
          {(q.prompt.missing as any[]).map((_: any, i: number) => (
            <input
              key={i}
              placeholder={`Blank #${i + 1}`}
              value={fillWords[i] ?? ''}
              onChange={(e) => {
                const copy = [...fillWords]
                copy[i] = e.target.value
                setFillWords(copy)
              }}
            />
          ))}
        </div>
      ) : (
        <div className="card">
          <h2>Write the next ayah</h2>
          <p style={{ fontSize: 24, lineHeight: 1.8 }}>{q.prompt.current_text}</p>
          <textarea
            placeholder="Write the next ayah here..."
            value={writeText}
            onChange={(e) => setWriteText(e.target.value)}
            style={{ minHeight: 140 }}
          />
          <p className="small muted">Tip: harakat differences are ignored.</p>
        </div>
      )}

      <button disabled={busy} onClick={submit}>
        {busy ? 'Saving...' : 'Submit'}
      </button>
      <p className="small muted">Auto level-up happens when test is finished and score ≥ 80%.</p>
    </main>
  )
}
