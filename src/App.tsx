import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Compass, RefreshCw } from 'lucide-react'
import { CompassDial } from './components/CompassDial'
import { TargetCard } from './components/TargetCard'
import { useCompassHeading } from './hooks/useCompassHeading'
import { useGeolocation } from './hooks/useGeolocation'
import { useVenues } from './hooks/useVenues'
import type { VenueCategory } from './types/venue'
import { formatMetricDistance, shortestAngleDelta } from './utils/geo'

const SPIN_DURATION_MS = 2000

export default function App() {
  const [category, setCategory] = useState<VenueCategory>('bars')
  const [selectedVenueId, setSelectedVenueId] = useState<string | null>(null)
  const [isSpinning, setIsSpinning] = useState(false)
  const [spinNonce, setSpinNonce] = useState(0)

  const spinTimeoutRef = useRef<number | null>(null)
  const wasAlignedRef = useRef(false)
  const lastVibrateRef = useRef(0)

  const geo = useGeolocation()
  const compass = useCompassHeading()
  const venues = useVenues(geo.coords)

  const activeList = useMemo(
    () => (category === 'bars' ? venues.bars : venues.stores),
    [category, venues.bars, venues.stores],
  )

  const targetIndex = useMemo(() => {
    if (activeList.length === 0) return -1
    if (!selectedVenueId) return 0
    const found = activeList.findIndex((item) => item.id === selectedVenueId)
    return found >= 0 ? found : 0
  }, [activeList, selectedVenueId])

  const targetVenue = targetIndex >= 0 ? activeList[targetIndex] : null

  const isAligned = useMemo(() => {
    if (!targetVenue || isSpinning || !compass.hasSensor) return false
    return Math.abs(shortestAngleDelta(compass.heading, targetVenue.bearingDegrees)) <= 5
  }, [targetVenue, isSpinning, compass.hasSensor, compass.heading])

  useEffect(() => {
    if (isAligned && !wasAlignedRef.current) {
      const now = Date.now()
      if (now - lastVibrateRef.current > 800 && 'vibrate' in navigator) {
        navigator.vibrate(40)
        lastVibrateRef.current = now
      }
    }
    wasAlignedRef.current = isAligned
  }, [isAligned])

  useEffect(() => {
    return () => {
      if (spinTimeoutRef.current !== null) {
        window.clearTimeout(spinTimeoutRef.current)
      }
    }
  }, [])

  const handleStartNavigation = useCallback(() => {
    if (compass.requiresPermission) {
      void compass.requestPermission()
    }
    geo.start()
  }, [compass, geo])

  const handleRetryLocation = useCallback(() => {
    if (compass.requiresPermission) {
      void compass.requestPermission()
    }
    geo.retry()
  }, [compass, geo])

  const handleCategoryChange = useCallback((nextCategory: VenueCategory) => {
    if (spinTimeoutRef.current !== null) {
      window.clearTimeout(spinTimeoutRef.current)
      spinTimeoutRef.current = null
    }
    setIsSpinning(false)
    setCategory(nextCategory)
    setSelectedVenueId(null)
  }, [])

  const handleNextClosest = useCallback(() => {
    if (activeList.length === 0 || isSpinning) return
    const nextIndex = (Math.max(0, targetIndex) + 1) % activeList.length
    setSelectedVenueId(activeList[nextIndex].id)
  }, [activeList, targetIndex, isSpinning])

  const handleSpinNeedle = useCallback(() => {
    if (activeList.length === 0 || isSpinning) return

    let randomIndex = Math.floor(Math.random() * activeList.length)
    if (activeList.length > 1 && randomIndex === targetIndex) {
      randomIndex =
        (randomIndex + 1 + Math.floor(Math.random() * (activeList.length - 1))) %
        activeList.length
    }

    setSelectedVenueId(activeList[randomIndex].id)
    setIsSpinning(true)
    setSpinNonce((n) => n + 1)

    if (spinTimeoutRef.current !== null) {
      window.clearTimeout(spinTimeoutRef.current)
    }
    spinTimeoutRef.current = window.setTimeout(() => {
      setIsSpinning(false)
      spinTimeoutRef.current = null
    }, SPIN_DURATION_MS)
  }, [activeList, targetIndex, isSpinning])

  const categorySingular = category === 'bars' ? 'bar' : 'store'
  const footerSummary = useMemo(() => {
    if (geo.needsUserAction) return '📍 Tap Start Compass & GPS to lock onto nearby spots'
    if (!targetVenue) {
      if (geo.isLocating) return '📍 Acquiring GPS signal...'
      if (geo.error) return '📍 GPS lock unavailable'
      if (venues.isLoading) return `📍 Scanning for open ${category}...`
      return `📍 Waiting for open ${category} nearby`
    }
    const compactDistance = formatMetricDistance(targetVenue.distanceMeters).compact
    const rankLabel =
      targetIndex === 0
        ? `nearest open ${categorySingular}`
        : `open ${categorySingular} #${targetIndex + 1}`
    return `📍 Locked onto ${rankLabel} • ${compactDistance} away`
  }, [
    geo.needsUserAction,
    geo.isLocating,
    geo.error,
    targetVenue,
    targetIndex,
    category,
    categorySingular,
    venues.isLoading,
  ])

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-md flex-col justify-between px-5 pb-6 pt-5 sm:py-8">
      <header className="flex flex-col items-center gap-4">
        <div className="relative flex w-full items-center justify-center">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FF9D00]/12 shadow-[0_0_16px_rgba(255,157,0,0.38)] ring-1 ring-[#FF9D00]/35">
              <Compass className="h-4 w-4 text-[#FF9D00]" />
            </span>
            <h1 className="text-xl font-bold tracking-tight text-white">AlCompass</h1>
          </div>

          {geo.coords && (
            <button
              type="button"
              onClick={venues.refresh}
              disabled={venues.isLoading}
              aria-label="Refresh nearby venues"
              className="absolute right-0 flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-[#16161A] text-zinc-400 transition hover:border-[#FF9D00]/40 hover:text-[#FFD166] active:scale-95 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${venues.isLoading ? 'animate-spin text-[#FF9D00]' : ''}`}
              />
            </button>
          )}
        </div>

        <div
          role="tablist"
          aria-label="Venue type"
          className="grid w-full max-w-[300px] grid-cols-2 rounded-full border border-white/10 bg-[#16161A] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={category === 'bars'}
            onClick={() => handleCategoryChange('bars')}
            className={`flex items-center justify-center gap-2 rounded-full py-2.5 text-sm font-bold transition-all duration-200 ${
              category === 'bars'
                ? 'bg-[#FF9D00] text-black shadow-[0_0_20px_rgba(255,157,0,0.35)]'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <span aria-hidden="true">🍺</span>
            <span>Bars</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={category === 'stores'}
            onClick={() => handleCategoryChange('stores')}
            className={`flex items-center justify-center gap-2 rounded-full py-2.5 text-sm font-bold transition-all duration-200 ${
              category === 'stores'
                ? 'bg-[#FF9D00] text-black shadow-[0_0_20px_rgba(255,157,0,0.35)]'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <span aria-hidden="true">🍾</span>
            <span>Stores</span>
          </button>
        </div>

        {compass.requiresPermission && !geo.needsUserAction && (
          <button
            type="button"
            onClick={() => void compass.requestPermission()}
            className="rounded-full border border-[#FF9D00]/50 bg-[#FF9D00]/15 px-4 py-1.5 text-xs font-semibold text-[#FFD166] shadow-[0_0_16px_rgba(255,157,0,0.2)] transition active:scale-95"
          >
            Enable Compass Sensor
          </button>
        )}
      </header>

      <main className="my-4 flex flex-col items-center gap-5">
        <CompassDial
          heading={compass.heading}
          targetBearing={targetVenue ? targetVenue.bearingDegrees : null}
          isAligned={isAligned}
          isSpinning={isSpinning}
          spinNonce={spinNonce}
        />

        <TargetCard
          venue={targetVenue}
          category={category}
          isLoading={venues.isLoading}
          isLocating={geo.isLocating}
          needsUserAction={geo.needsUserAction}
          isSpinning={isSpinning}
          locationError={geo.error}
          fetchError={venues.error}
          isAligned={isAligned}
          onStartNavigation={handleStartNavigation}
          onRetryLocation={handleRetryLocation}
          onRetryFetch={venues.refresh}
        />
      </main>

      <footer className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleSpinNeedle}
            disabled={activeList.length === 0 || isSpinning}
            className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-[#FF9D00] px-4 py-3.5 text-sm sm:text-base font-bold text-black shadow-[0_0_24px_rgba(255,157,0,0.28)] transition hover:bg-[#ffaa1f] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span aria-hidden="true">🎲</span>
            <span>Spin the Needle</span>
          </button>

          <button
            type="button"
            onClick={handleNextClosest}
            disabled={activeList.length <= 1 || isSpinning}
            className="flex min-h-[54px] items-center justify-center gap-1.5 rounded-2xl border border-[#FF9D00]/55 bg-[#16161A] px-4 py-3.5 text-sm sm:text-base font-semibold text-[#FFD166] transition hover:border-[#FF9D00] hover:bg-[#1e1e24] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span>Next Closest</span>
            <span aria-hidden="true">➔</span>
          </button>
        </div>

        <p className="text-center text-xs font-medium text-zinc-500 tabular-nums">
          {footerSummary}
        </p>
      </footer>
    </div>
  )
}
