export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-20 w-20" />
      <h1 className="text-3xl font-bold text-brand-700">Julius</h1>
      <p className="text-slate-600">Suas finanças pessoais, no celular e no computador.</p>
      <p className="rounded-full bg-brand-100 px-3 py-1 text-sm text-brand-900">
        Em construção: versão 0.1.0
      </p>
    </main>
  )
}
