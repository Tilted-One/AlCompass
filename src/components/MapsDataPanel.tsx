import { useState } from 'react'
import { ChevronDown, ChevronUp, Database, RefreshCw } from 'lucide-react'
import type { Coordinates, DataSourceLabel, EvaluatedVenue } from '../types/venue'
import { formatMetricDistance } from '../utils/geo'

interface MapsDataPanelProps {
  venues: EvaluatedVenue[]
  source: DataSourceLabel
  coords: Coordinates | null
  selectedVenueId: string | null
  isLoading: boolean
  error: string | null
  onSelectVenue: (id: string) => void
  onRefresh: () => void
}

export function MapsDataPanel({
  venues,
  source,
  coords,
  selectedVenueId,
  isLoading,
  error,
  onSelectVenue,
  onRefresh,
}: MapsDataPanelProps) {
  const [isOpen, setIsOpen] = useState(false)

  const coordsText = coords
    ? `${coords.lat.toFixed(5)}, ${coords.lon.toFixed(5)}`
    : 'No GPS lock'
  const sourceLabel = source === 'None' ? 'Waiting' : source

  return (
    <section className="w-full rounded-2xl border border-white/10 bg-[#16161A] overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-4 py-3">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <Database className="h-4 w-4 shrink-0 text-[#FF9D00]" />
          <span className="truncate text-sm font-semibold text-white">
            Maps Data ({venues.length} found)
          </span>
          {isOpen ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-zinc-400" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-zinc-400" />
          )}
        </button>

        <button
          type="button"
          onClick={onRefresh}
          disabled={!coords || isLoading}
          aria-label="Refresh Data"
          title="Refresh Data"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-black/40 text-zinc-300 transition hover:border-[#FF9D00]/50 hover:text-[#FFD166] active:scale-95 disabled:opacity-40"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin text-[#FF9D00]' : ''}`} />
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/5 bg-black/25 px-4 py-2 text-[11px] text-zinc-400">
        <span className="inline-flex items-center gap-1.5 font-medium text-[#FFD166]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#FF9D00]" />
          <span>Source: {sourceLabel}</span>
        </span>
        <span
          className="tabular-nums text-zinc-500"
          style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}
        >
          {coordsText}
        </span>
      </div>

      {isOpen && (
        <div className="border-t border-white/10">
          {error ? (
            <div className="p-4 text-center">
              <p className="text-xs text-red-300">{error}</p>
              <button
                type="button"
                onClick={onRefresh}
                disabled={!coords || isLoading}
                className="mt-2.5 rounded-lg bg-[#FF9D00] px-3.5 py-1.5 text-xs font-bold text-black transition active:scale-95 disabled:opacity-45"
              >
                Retry
              </button>
            </div>
          ) : venues.length === 0 ? (
            <div className="p-4 text-center text-xs text-zinc-400">
              {isLoading ? 'Fetching nearby venues...' : 'No venues loaded yet.'}
            </div>
          ) : (
            <ul className="max-h-72 divide-y divide-white/5 overflow-y-auto">
              {venues.map((venue, idx) => {
                const isSelected =
                  selectedVenueId === venue.id || (!selectedVenueId && idx === 0)
                const dist = formatMetricDistance(venue.distanceMeters)
                return (
                  <li key={venue.id}>
                    <button
                      type="button"
                      onClick={() => onSelectVenue(venue.id)}
                      className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition ${
                        isSelected
                          ? 'bg-[#FF9D00]/12 border-l-2 border-l-[#FF9D00]'
                          : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-white">
                            {venue.name}
                          </span>
                          {venue.rating.length > 0 && (
                            <span className="shrink-0 text-[11px] font-semibold text-[#FFD166] tabular-nums">
                              ★ {venue.rating}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-zinc-400">
                          {venue.statusText}
                        </p>
                        <p
                          className="mt-0.5 text-[10px] text-zinc-500 tabular-nums"
                          style={{
                            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                          }}
                        >
                          {venue.lat.toFixed(5)}, {venue.lng.toFixed(5)}
                        </p>
                      </div>

                      <div
                        className="shrink-0 text-right tabular-nums"
                        style={{
                          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                        }}
                      >
                        <span className="text-sm font-bold text-[#FF9D00]">
                          {dist.value}
                        </span>
                        <span className="ml-0.5 text-xs text-[#FFD166]/80">
                          {dist.unit}
                        </span>
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
