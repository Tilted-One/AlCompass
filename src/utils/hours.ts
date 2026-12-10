import opening_hours from 'opening_hours'

export interface OpeningStatusResult {
  isOpen: boolean
  statusText: string
}

const DAY_MS = 24 * 60 * 60 * 1000

function formatTime24(date: Date): string {
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

export function evaluateOpeningStatus(
  openingHoursTag: string | undefined,
  lat: number,
  lon: number,
  now: Date,
): OpeningStatusResult {
  const trimmed = openingHoursTag?.trim()
  if (!trimmed) {
    return { isOpen: true, statusText: 'Hours not listed' }
  }

  try {
    const parser = new opening_hours(trimmed, {
      lat: String(lat),
      lon: String(lon),
      address: {},
    })

    const isOpen = parser.getState(now)
    if (!isOpen) {
      return { isOpen: false, statusText: 'Closed' }
    }

    if (trimmed === '24/7') {
      return { isOpen: true, statusText: 'Open • 24/7' }
    }

    const nextChange = parser.getNextChange(now)
    if (!nextChange) {
      return { isOpen: true, statusText: 'Open now' }
    }

    const timeStr = formatTime24(nextChange)
    if (nextChange.getTime() - now.getTime() <= DAY_MS) {
      return { isOpen: true, statusText: `Open • Closes at ${timeStr}` }
    }

    const weekday = nextChange.toLocaleDateString([], { weekday: 'short' })
    return { isOpen: true, statusText: `Open • Closes ${weekday} ${timeStr}` }
  } catch {
    return { isOpen: true, statusText: 'Hours not listed' }
  }
}
