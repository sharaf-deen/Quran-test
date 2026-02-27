export type Ayah = {
  id: string
  ayah_number: number
  text_uthmani: string
  text_plain: string | null
}

function shuffle<T>(arr: T[]) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Normalize Arabic for grading (ignore harakat differences) */
export function normalizeArabic(input: string) {
  let s = (input ?? '').toString()
  s = s.replace(/ـ/g, '')
  s = s.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
  s = s.replace(/[أإآٱ]/g, 'ا')
  s = s.replace(/ؤ/g, 'و')
  s = s.replace(/ئ/g, 'ي')
  s = s.replace(/ى/g, 'ي')
  s = s.replace(/ة/g, 'ه')
  s = s.replace(/[\(\)\[\]\{\}،,؛;:!؟\?\.\-_/\\"'«»]/g, ' ')
  s = s.replace(/\s+/g, ' ').trim()
  return s
}

export function makeNextAyahQuestion(ayahs: Ayah[], index: number, choices = 4) {
  const current = ayahs[index]
  const next = ayahs[index + 1]
  if (!current || !next) return null

  const pool = ayahs.filter((a) => a.id !== next.id)
  const distractors = shuffle(pool).slice(0, Math.max(0, choices - 1))

  // No ayah numbers in label (otherwise too easy)
  const options = shuffle([next, ...distractors]).map((a) => ({
    ayahId: a.id,
    label: a.text_uthmani,
  }))

  return {
    kind: 'next_ayah' as const,
    ayahId: current.id,
    prompt: {
      current_text: current.text_uthmani,
      options,
      correctAyahId: next.id,
    },
  }
}

export function makeFillBlanksQuestion(ayah: Ayah, blanks = 3) {
  const base = ayah.text_plain?.trim() ? ayah.text_plain : ayah.text_uthmani
  const words = base.split(/\s+/).filter(Boolean)
  if (words.length < 6) return null

  const candidatesIdx = words.map((w, i) => ({ w, i })).filter(({ w }) => w.length >= 2)
  const picked = shuffle(candidatesIdx).slice(0, Math.min(blanks, candidatesIdx.length))
  const pickedSet = new Set(picked.map((p) => p.i))

  const maskedWords = words.map((w, i) => (pickedSet.has(i) ? '____' : w))
  const missing = picked.map((p) => ({ index: p.i, word: p.w }))

  return {
    kind: 'fill_blanks' as const,
    ayahId: ayah.id,
    prompt: { masked: maskedWords.join(' '), missing },
  }
}

export function makeWriteNextAyahQuestion(ayahs: Ayah[], index: number) {
  const current = ayahs[index]
  const next = ayahs[index + 1]
  if (!current || !next) return null

  return {
    kind: 'write_next' as const,
    ayahId: current.id,
    prompt: {
      current_text: current.text_uthmani,
      expected_next_plain: next.text_plain ?? next.text_uthmani,
    },
  }
}

export function gradeFillBlanks(missing: { index: number; word: string }[], userWords: string[]) {
  let correct = 0
  for (let i = 0; i < missing.length; i++) {
    const expected = normalizeArabic(missing[i].word)
    const got = normalizeArabic(userWords[i] ?? '')
    if (expected === got) correct++
  }
  return { correct, total: missing.length }
}

export function gradeWriteNext(expectedPlainOrUthmani: string, userText: string) {
  const expected = normalizeArabic(expectedPlainOrUthmani)
  const got = normalizeArabic(userText)
  return expected.length > 0 && expected === got
}

export type LevelPlan = {
  qcmCount: number
  qcmChoices: number
  blanksCount: number
  blanksPerQuestion: number
  writeNextCount: number
}

export function planForLevel(level: number): LevelPlan {
  const L = Math.max(1, Math.min(10, Math.floor(level || 1)))
  if (L <= 1) return { qcmCount: 5, qcmChoices: 4, blanksCount: 0, blanksPerQuestion: 0, writeNextCount: 0 }
  if (L === 2) return { qcmCount: 3, qcmChoices: 4, blanksCount: 2, blanksPerQuestion: 2, writeNextCount: 0 }
  if (L === 3) return { qcmCount: 2, qcmChoices: 4, blanksCount: 3, blanksPerQuestion: 3, writeNextCount: 0 }
  if (L === 4) return { qcmCount: 1, qcmChoices: 4, blanksCount: 4, blanksPerQuestion: 4, writeNextCount: 0 }
  return { qcmCount: 1, qcmChoices: 4, blanksCount: 3, blanksPerQuestion: 4, writeNextCount: 1 }
}

export function buildQuestionsForLevel(ayahs: Ayah[], level: number) {
  const plan = planForLevel(level)
  const qs: any[] = []

  for (let i = 0; i < Math.min(plan.qcmCount, Math.max(0, ayahs.length - 1)); i++) {
    const q = makeNextAyahQuestion(ayahs, i, plan.qcmChoices)
    if (q) qs.push(q)
  }

  for (let i = 0; i < Math.min(plan.blanksCount, ayahs.length); i++) {
    const q = makeFillBlanksQuestion(ayahs[i], plan.blanksPerQuestion)
    if (q) qs.push(q)
  }

  if (plan.writeNextCount > 0 && ayahs.length >= 2) {
    const idx = Math.min(ayahs.length - 2, plan.qcmCount)
    const q = makeWriteNextAyahQuestion(ayahs, idx)
    if (q) qs.push(q)
  }

  return qs
}
