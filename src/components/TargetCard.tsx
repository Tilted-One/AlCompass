import { ExternalLink, RefreshCw, Star } from 'lucide-react'
import type { EvaluatedVenue, VenueCategory } from '../types/venue'
import {
  buildGoogleMapsUrl,
  formatMetricDistance,
  formatWalkEstimate,
} from '../utils/geo'

interface TargetCardProps {
  venue: EvaluatedVenue | null
  category: VenueCategory
  isLoading: boolean
  isLocating: boolean
  needsUserAction: boolean
  isSpinning: boolean
  locationError: string | null
  fetchError: string | null
  isAligned: boolean
  onStartNavigation: () => void
  onRetryLocation: () => void
  onRetryFetch: () => void
}

export function TargetCard({
  venue,
  category,
  isLoading,
  isLocating,
  needsUserAction,
  isSpinning,
  locationError,
  fetchError,
  isAligned,
  onStartNavigation,
  onRetryLocation,
  onRetryFetch,
}: TargetCardProps) {
  const categoryWord = category === 'bars' ? 'bars' : 'stores'

  if (needsUserAction && !venue) {
    return (
      <div className="w-full rounded-3xl border border-[#FF9D00]/25 bg-[#16161A] p-6 text-center shadow-[0_0_32px_rgba(255,157,0,0.08)]">
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#FFD166]">
          Ready to Navigate
        </p>
        <p className="mt-2 text-sm text-zinc-300">
          Allow location and compass sensors to lock onto the nearest open {categoryWord}.
        </p>
        <button
          type="button"
          onClick={onStartNavigation}
          className="mt-4 w-full rounded-2xl bg-[#FF9D00] px-5 py-3.5 text-sm font-bold text-black shadow-[0_0_24px_rgba(255,157,0,0.3)] transition hover:bg-[#ffaa1f] active:scale-[0.98]"
        >
          Start Compass
        </button>
      </div>
    )
  }

  if (locationError && !venue) {
    return (
      <div className="w-full rounded-3xl border border-[#FF9D00]/25 bg-[#16161A] p-6 text-center shadow-[0_0_32px_rgba(255,157,0,0.08)]">
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#FFD166]">
          GPS Signal Needed
        </p>
        <p className="mt-2 text-sm text-zinc-300">{locationError}</p>
        <button
          type="button"
          onClick={onRetryLocation}
          className="mt-4 rounded-2xl bg-[#FF9D00] px-6 py-3 text-sm font-bold text-black shadow-[0_0_20px_rgba(255,157,0,0.28)] transition hover:bg-[#ffaa1f] active:scale-95"
        >
          Retry GPS
        </button>
      </div>
    )
  }

  if ((isLocating || isLoading) && !venue) {
    return (
      <div className="w-full rounded-3xl border border-[#FF9D00]/20 bg-[#16161A] p-6 text-center shadow-[0_0_32px_rgba(255,157,0,0.08)]">
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#FFD166]">
          {isLocating ? 'Acquiring GPS Lock' : `Scanning Open ${categoryWord}`}
        </p>
        <div className="mt-4 flex items-center justify-center gap-2 text-zinc-400">
          <RefreshCw className="h-4 w-4 animate-spin text-[#FF9D00]" />
          <span className="text-sm">
            {isLocating ? 'Finding your coordinates...' : 'Searching nearby within 2.5 km...'}
          </span>
        </div>
      </div>
    )
  }

  if (fetchError && !venue) {
    return (
      <div className="w-full rounded-3xl border border-[#FF9D00]/25 bg-[#16161A] p-6 text-center shadow-[0_0_32px_rgba(255,157,0,0.08)]">
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#FFD166]">
          Signal Interrupted
        </p>
        <p className="mt-2 text-sm text-zinc-300">{fetchError}</p>
        <button
          type="button"
          onClick={onRetryFetch}
          className="mt-4 rounded-2xl bg-[#FF9D00] px-6 py-3 text-sm font-bold text-black transition active:scale-95"
        >
          Retry
        </button>
      </div>
    )
  }

  if (!venue) {
    return (
      <div className="w-full rounded-3xl border border-[#FF9D00]/20 bg-[#16161A] p-6 text-center shadow-[0_0_32px_rgba(255,157,0,0.08)]">
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#FFD166]">
          Current Target
        </p>
        <h2 className="mt-2 text-xl font-bold text-white">No open {categoryWord} nearby</h2>
        <p className="mt-2 text-sm text-zinc-400">
          Nothing open within 2,500 m right now. Try switching category or refreshing.
        </p>
        <button
          type="button"
          onClick={onRetryFetch}
          className="mt-4 rounded-xl border border-[#FF9D00]/40 px-4 py-2 text-sm font-medium text-[#FFD166] transition active:scale-95"
        >
          Refresh Nearby
        </button>
      </div>
    )
  }

  const distance = formatMetricDistance(venue.distanceMeters)
  const walk = formatWalkEstimate(venue.distanceMeters)
  const mapsUrl = buildGoogleMapsUrl(venue.name, venue.lat, venue.lng)

  return (
    <a
      href={mapsUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open ${venue.name} in Google Maps`}
      className={`group block w-full rounded-3xl border bg-[#16161A] px-6 py-5 text-center transition-colors duration-200 ${
        isAligned
          ? 'border-[#FF9D00]/65 shadow-[0_0_38px_rgba(255,157,0,0.22)]'
          : 'border-[#FF9D00]/25 shadow-[0_0_30px_rgba(255,157,0,0.09)] hover:border-[#FF9D00]/45'
      }`}
    >
      <div className="flex items-center justify-center gap-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#FFD166]">
          {isSpinning ? 'Spinning Target' : 'Current Target'}
        </p>
        {isLoading && <RefreshCw className="h-3 w-3 animate-spin text-[#FF9D00]" />}
      </div>

      <div className="mt-1.5 flex items-center justify-center gap-2">
        <h2 className="truncate text-2xl font-bold tracking-tight text-white group-hover:text-[#FFD166] transition-colors">
          {isSpinning ? 'Finding a spot...' : venue.name}
        </h2>
        {!isSpinning && (
          <ExternalLink className="h-4 w-4 shrink-0 text-[#FF9D00]/80 group-hover:text-[#FF9D00] transition-colors" />
        )}
      </div>

      <div className="mt-1 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-sm font-medium text-zinc-400">
        {!isSpinning && venue.rating !== null && (
          <span className="inline-flex items-center gap-1 text-[#FFD166]">
            <Star className="h-3.5 w-3.5 fill-[#FF9D00] text-[#FF9D00]" />
            <span className="tabular-nums">{venue.rating.toFixed(1)}</span>
            <span className="text-zinc-600">•</span>
          </span>
        )}
        <span>{isSpinning ? 'Hold steady...' : venue.statusText}</span>
      </div>

      <div className="mt-4 flex items-baseline justify-center gap-1.5">
        <span
          className="tabular-nums text-5xl sm:text-6xl font-extrabold tracking-tight text-[#FF9D00] leading-none"
          style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}
        >
          {isSpinning ? '---' : distance.value}
        </span>
        <span className="text-2xl font-bold text-[#FFD166]/90">{distance.unit}</span>
      </div>

      <p className="mt-2.5 text-sm font-medium text-zinc-300">
        {isSpinning ? '🎲 Roulette spin in progress' : `🚶 ${walk.minutes} min walk • ${walk.tagline}`}
      </p>
    </a>
  )
}
