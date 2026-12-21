import Navbar from './Navbar'

export default function AccountLayout({ title, subtitle, children }) {
  return <div className="min-h-screen bg-[#f4f9f6]">
    <Navbar />
    <main className="km-container grid items-stretch gap-6 py-7 lg:grid-cols-[.85fr_1.15fr] lg:py-12">
      <section className="km-account flex flex-col justify-end rounded-3xl p-7 text-white lg:min-h-[520px] lg:p-10">
        <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-200">Kissan Mitra</p>
        <h2 className="mt-3 max-w-sm text-3xl font-bold lg:text-5xl">From the field to your doorstep.</h2>
      </section>
      <section className="rounded-3xl border border-green-900/10 bg-white p-6 shadow-sm sm:p-10">
        <h1 className="text-3xl font-bold text-green-950">{title}</h1>
        <p className="mt-2 text-sm text-slate-600">{subtitle}</p>
        {children}
      </section>
    </main>
  </div>
}
