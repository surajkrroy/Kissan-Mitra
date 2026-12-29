import { useEffect, useRef, useState } from 'react'
import Icon from './Icon'

export default function AreaPicker({ point, onChange, farm = false, disabled = false }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const sequence = useRef(0)
  const onLocated = useRef(onChange)
  useEffect(() => { onLocated.current = onChange }, [onChange])
  useEffect(() => () => { sequence.current++ }, [])

  function locate() {
    setError('')
    if (!window.isSecureContext || !navigator.geolocation) {
      setError('Location needs HTTPS or localhost and a supported browser.')
      return
    }
    setBusy(true)
    const current = ++sequence.current
    function failed(err) {
      if (current !== sequence.current) return
      setBusy(false)
      setError(err.code === 1 ? 'Location blocked. Allow location in site settings to retry.'
        : err.code === 3 ? 'Location timed out. Please retry.' : 'Location unavailable. Check device location settings.')
    }
    try {
      navigator.geolocation.getCurrentPosition(({ coords }) => {
        if (current !== sequence.current) return
        setBusy(false)
        onLocated.current({
          lat: Number(coords.latitude.toFixed(2)),
          lng: Number(coords.longitude.toFixed(2)),
        })
      }, failed, { timeout: 12000, maximumAge: 0, enableHighAccuracy: false })
    } catch (err) { failed(err) }
  }

  function remove() {
    sequence.current++
    setBusy(false)
    setError('')
    onChange(null)
  }

  return <div className="text-sm">
    {point && <p role="status" className="mb-2 font-semibold text-green-800">{farm ? 'Farm area attached' : 'Using approximate location'}</p>}
    <p className="mb-3 text-xs leading-5 text-slate-600">{farm
      ? 'Optional. Only use this while at the farm. Saving adds a rounded area to this crop for distance estimates and road routing. Avoid private addresses.'
      : 'Nearby search uses straight-line distance. Road delivery shares rounded areas with the routing service. Clear it or reload to reset nearby search.'}</p>
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={locate} disabled={disabled || busy}
        className="km-button min-h-10 px-3 py-2 disabled:opacity-60">
        <Icon name="Location" />
        {busy ? 'Locating…' : point ? 'Update location' : farm ? 'Use farm location' : 'Use my location'}
      </button>
      {(point || busy) && <button type="button" className="py-2 font-semibold text-green-800 underline" disabled={disabled} onClick={remove}>
        {busy ? 'Cancel' : farm ? 'Remove area' : 'Clear location'}
      </button>}
    </div>
    {error && <p role="alert" className="mt-2 text-xs leading-5 text-red-800">{error} {point ? 'The previous area is still active.' : farm ? 'You can list without an area.' : 'You can browse without location. Distance-limited orders require a delivery area.'}</p>}
  </div>
}
