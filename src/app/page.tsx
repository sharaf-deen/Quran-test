import Link from 'next/link'

export default function Home() {
  return (
    <main>
      <h1>Quran Learning Test</h1>
      <p className="muted">MVP: An-Naba 1–10</p>
      <Link href="/login">Login</Link>
    </main>
  )
}
