import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

const staging = import.meta.env.VITE_KM_STAGE === 'staging'
if (staging) document.title = 'Staging | Kissan Mitra'
const dual = !staging && import.meta.env.VITE_KM_BOTH === '1'
const local = window.location.port === '5000'
if (dual) document.title = (local ? 'Local' : 'Network') + ' | Kissan Mitra'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {staging && (
      <aside className="bg-amber-100 px-4 py-2 text-center text-sm font-semibold text-amber-950">
        Staging · Test orders only. Use dummy contact and delivery details.
      </aside>
    )}
    {dual && (
      <aside className={'px-4 py-2 text-center text-sm font-semibold ' +
        (local ? 'bg-sky-100 text-sky-950' : 'bg-amber-100 text-amber-950')}>
        {local ? 'Local · Test data on this laptop' : 'Network · Changes affect the configured database'}
      </aside>
    )}
    <App />
  </StrictMode>,
)
