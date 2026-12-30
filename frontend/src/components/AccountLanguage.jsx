export default function AccountLanguage({ language: { lang, choose } }) {
  return <div role="group" aria-label="Account language / खाते की भाषा"
    className="inline-flex rounded-xl border border-green-900/10 bg-green-50 p-1 text-sm font-semibold">
    {['en','hi'].map(code => <button type="button" key={code} lang={code}
      aria-pressed={lang === code} onClick={() => choose(code)}
      className={'min-h-10 rounded-lg px-4 ' + (lang === code ? 'bg-green-800 text-white' : 'text-green-900')}>
      {code === 'en' ? 'English' : 'हिन्दी'}
    </button>)}
  </div>
}
