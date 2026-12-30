import Navbar from './Navbar'
import AccountLanguage from './AccountLanguage'

export default function AccountLayout({ language, title, subtitle, children }) {
  return <div className="min-h-screen bg-[#f4f9f6]">
    <Navbar />
    <main lang={language.lang} className="km-container grid items-stretch gap-6 py-4 lg:grid-cols-[.85fr_1.15fr] lg:py-12">
      <section className="km-account hidden min-h-[520px] flex-col justify-end rounded-3xl p-10 text-white lg:flex">
        <p className="text-xs font-bold uppercase tracking-[.18em] text-amber-200">Kissan Mitra</p>
        <h2 className="mt-3 max-w-sm text-5xl font-bold leading-tight">{language.t('From the field to your doorstep.', 'खेत से आपके दरवाज़े तक।')}</h2>
      </section>
      <section className="min-w-0 rounded-3xl border border-green-900/10 bg-white p-4 shadow-sm sm:p-8">
        <div className="mb-4 flex justify-end"><AccountLanguage language={language}/></div>
        <h1 className="text-2xl font-bold leading-tight text-green-950 sm:text-3xl">{title}</h1>
        <p className="mt-2 text-sm text-slate-600">{subtitle}</p>
        {children}
      </section>
    </main>
  </div>
}
