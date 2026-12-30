import { useState } from 'react'

const key = 'km_account_language'

export function useAccountLanguage() {
  const [lang, setLang] = useState(() => {
    try { return localStorage.getItem(key) === 'hi' ? 'hi' : 'en' }
    catch { return 'en' }
  })
  function choose(value) {
    setLang(value)
    try { localStorage.setItem(key, value) } catch { /* Session-only preference */ }
  }
  return { lang, choose, t: (en, hi) => lang === 'hi' ? hi : en }
}
