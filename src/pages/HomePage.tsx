import { useAuth } from '../features/auth/AuthContext'

export default function HomePage() {
  const { profile } = useAuth()

  return (
    <section className="flex flex-col gap-4 py-6">
      <h1 className="text-2xl font-bold">Olá{profile ? `, ${profile.display_name}` : ''}!</h1>
      <p className="text-slate-600">
        Seu login está funcionando. As telas de contas, lançamentos, cartões e o dashboard chegam
        nos próximos commits.
      </p>
      <p className="w-fit rounded-full bg-brand-100 px-3 py-1 text-sm text-brand-900">
        Em construção: versão 0.1.0
      </p>
    </section>
  )
}
