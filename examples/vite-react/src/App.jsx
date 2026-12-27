const features = [
  { title: 'Click to select', body: 'Hover anything on the page, click it, and its properties show up in the panel.' },
  { title: 'Edit in place', body: 'Double-click any text to rewrite it. Press Enter and it is saved to your code.' },
  { title: 'Ask Claude', body: 'Describe bigger changes in plain words and Claude edits the component for you.' },
]

function Button({ children }) {
  return <button className="rounded-lg bg-violet-600 px-5 py-3 font-semibold text-white">{children}</button>
}

export default function App() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="flex items-center justify-between px-6 py-6 md:px-10">
        <span className="text-xl font-bold">Acme</span>
        <nav className="flex gap-6 text-sm text-slate-600">
          <a href="#features">Features</a>
          <a href="#pricing">Pricing</a>
        </nav>
      </header>
      <section className="mx-auto max-w-3xl px-6 py-24 md:px-10 text-center">
        <h1 className="text-5xl font-extrabold tracking-tight">Build websites by touching them</h1>
        <p className="mt-6 text-lg text-slate-600">Every change you make here is written straight back into the source code.</p>
        <div className="mt-10 flex justify-center gap-4">
          <Button>Get started</Button>
          <button style={{ padding: '12px 20px', borderRadius: 8 }} className="border border-slate-300">Learn more</button>
        </div>
      </section>
      <section id="features" className="mx-auto grid max-w-5xl gap-6 px-6 pb-24 md:grid-cols-3 md:px-10">
        {features.map((f) => (
          <div key={f.title} className="rounded-2xl bg-white p-6 shadow-sm">
            <h3 className="text-lg font-semibold">{f.title}</h3>
            <p className="mt-2 text-slate-600">{f.body}</p>
          </div>
        ))}
      </section>
    </main>
  )
}
