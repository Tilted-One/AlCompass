import { useEffect, useRef } from 'react'
import { getCardinalDirection, normalizeDegrees, shortestAngleDelta } from '../utils/geo'

interface CompassDialProps {
  heading: number
  targetBearing: number | null
  isAligned: boolean
  isSpinning: boolean
  spinNonce: number
}

const SPIN_DURATION_MS = 2000
const TICKS = Array.from({ length: 72 }, (_, i) => i * 5)

export function CompassDial({
  heading,
  targetBearing,
  isAligned,
  isSpinning,
  spinNonce,
}: CompassDialProps) {
  const dialGroupRef = useRef<SVGGElement | null>(null)
  const cardinalRefs = useRef<(SVGTextElement | null)[]>([])
  const needleGroupRef = useRef<SVGGElement | null>(null)

  const headingRef = useRef(heading)
  const targetBearingRef = useRef(targetBearing)

  useEffect(() => {
    headingRef.current = heading
    targetBearingRef.current = targetBearing
  }, [heading, targetBearing])

  const dialAngleRef = useRef(-heading)
  const needleAngleRef = useRef(targetBearing !== null ? targetBearing - heading : 0)

  const spinStateRef = useRef<{
    active: boolean
    startTime: number
    startAngle: number
    totalTravel: number
    initialTargetRel: number
  }>({
    active: false,
    startTime: 0,
    startAngle: 0,
    totalTravel: 0,
    initialTargetRel: 0,
  })

  useEffect(() => {
    if (spinNonce === 0) return
    const currentDisplay = needleAngleRef.current
    const currentTarget = targetBearingRef.current
    const rel = currentTarget !== null ? currentTarget - headingRef.current : 0
    const clockwiseDelta = (((rel - currentDisplay) % 360) + 360) % 360
    spinStateRef.current = {
      active: true,
      startTime: performance.now(),
      startAngle: currentDisplay,
      totalTravel: 1440 + clockwiseDelta,
      initialTargetRel: rel,
    }
  }, [spinNonce])

  useEffect(() => {
    let rafId = 0

    const tick = (now: number) => {
      const currentHeading = headingRef.current
      const dialTarget = -currentHeading
      dialAngleRef.current += shortestAngleDelta(dialAngleRef.current, dialTarget) * 0.2

      if (dialGroupRef.current) {
        dialGroupRef.current.setAttribute(
          'transform',
          `rotate(${dialAngleRef.current.toFixed(2)} 160 160)`,
        )
      }

      const counterAngle = (-dialAngleRef.current).toFixed(2)
      const cardinalCoords: [number, number][] = [
        [160, 44],
        [276, 160],
        [160, 276],
        [44, 160],
      ]
      for (let i = 0; i < 4; i++) {
        const el = cardinalRefs.current[i]
        if (el) {
          const [cx, cy] = cardinalCoords[i]
          el.setAttribute('transform', `rotate(${counterAngle} ${cx} ${cy})`)
        }
      }

      const currentTarget = targetBearingRef.current
      const liveTargetRel = currentTarget !== null ? currentTarget - currentHeading : 0

      if (spinStateRef.current.active) {
        const elapsed = now - spinStateRef.current.startTime
        const progress = Math.min(1, elapsed / SPIN_DURATION_MS)
        const eased = 1 - Math.pow(1 - progress, 3)
        const drift = shortestAngleDelta(spinStateRef.current.initialTargetRel, liveTargetRel)
        needleAngleRef.current =
          spinStateRef.current.startAngle +
          spinStateRef.current.totalTravel * eased +
          drift * eased

        if (progress >= 1) {
          spinStateRef.current.active = false
        }
      } else {
        needleAngleRef.current +=
          shortestAngleDelta(needleAngleRef.current, liveTargetRel) * 0.22
      }

      if (needleGroupRef.current) {
        needleGroupRef.current.setAttribute(
          'transform',
          `rotate(${needleAngleRef.current.toFixed(2)} 160 160)`,
        )
      }

      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [])

  const displayDegrees =
    targetBearing !== null ? `${Math.round(normalizeDegrees(targetBearing))}°` : '--°'
  const displayCardinal =
    targetBearing !== null ? getCardinalDirection(targetBearing) : 'LOCK'

  return (
    <div className="relative flex items-center justify-center select-none">
      <div
        className={`pointer-events-none absolute inset-4 rounded-full transition-all duration-300 ${
          isAligned
            ? 'bg-[#FF9D00]/20 blur-2xl scale-105'
            : 'bg-[#FF9D00]/8 blur-2xl scale-100'
        }`}
      />

      <svg
        viewBox="0 0 320 320"
        className="relative h-[284px] w-[284px] sm:h-[320px] sm:w-[320px] overflow-visible"
        aria-label="AlCompass Compass"
      >
        <defs>
          <radialGradient id="dialSurface" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#141418" />
            <stop offset="78%" stopColor="#0A0A0C" />
            <stop offset="100%" stopColor="#050507" />
          </radialGradient>
          <linearGradient id="amberNeedle" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFE082" />
            <stop offset="45%" stopColor="#FF9D00" />
            <stop offset="100%" stopColor="#CC6E00" />
          </linearGradient>
          <filter id="needleGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation={isAligned ? '5.5' : '2.5'} result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <circle
          cx="160"
          cy="160"
          r="150"
          fill="url(#dialSurface)"
          stroke="#FF9D00"
          strokeOpacity={isAligned ? 0.5 : 0.2}
          strokeWidth="1.5"
          className="transition-all duration-300"
        />

        <circle
          cx="160"
          cy="160"
          r="134"
          fill="none"
          stroke="#FF9D00"
          strokeOpacity="0.1"
          strokeWidth="1"
        />

        <circle
          cx="160"
          cy="160"
          r="98"
          fill="none"
          stroke="#FFD166"
          strokeOpacity="0.08"
          strokeWidth="1"
        />

        <polygon
          points="160,5 155,14 165,14"
          fill="#FF9D00"
          fillOpacity={isAligned ? 1 : 0.45}
          className="transition-opacity duration-200"
        />

        <g ref={dialGroupRef}>
          {TICKS.map((deg) => {
            const isCardinal = deg % 90 === 0
            const isMajor = deg % 30 === 0
            const outerR = 144
            const innerR = isCardinal ? 128 : isMajor ? 133 : 138
            return (
              <line
                key={deg}
                x1="160"
                y1={160 - outerR}
                x2="160"
                y2={160 - innerR}
                stroke={isCardinal ? '#FF9D00' : '#FFD166'}
                strokeOpacity={isCardinal ? 0.9 : isMajor ? 0.45 : 0.2}
                strokeWidth={isCardinal ? 2 : isMajor ? 1.4 : 1}
                strokeLinecap="round"
                transform={`rotate(${deg} 160 160)`}
              />
            )
          })}

          <text
            ref={(el) => {
              cardinalRefs.current[0] = el
            }}
            x="160"
            y="44"
            textAnchor="middle"
            dominantBaseline="central"
            fill="#FF9D00"
            fontSize="16"
            fontWeight="700"
            letterSpacing="0.08em"
          >
            N
          </text>
          <text
            ref={(el) => {
              cardinalRefs.current[1] = el
            }}
            x="276"
            y="160"
            textAnchor="middle"
            dominantBaseline="central"
            fill="#FFD166"
            fillOpacity="0.72"
            fontSize="14"
            fontWeight="600"
          >
            E
          </text>
          <text
            ref={(el) => {
              cardinalRefs.current[2] = el
            }}
            x="160"
            y="276"
            textAnchor="middle"
            dominantBaseline="central"
            fill="#FFD166"
            fillOpacity="0.72"
            fontSize="14"
            fontWeight="600"
          >
            S
          </text>
          <text
            ref={(el) => {
              cardinalRefs.current[3] = el
            }}
            x="44"
            y="160"
            textAnchor="middle"
            dominantBaseline="central"
            fill="#FFD166"
            fillOpacity="0.72"
            fontSize="14"
            fontWeight="600"
          >
            W
          </text>
        </g>

        {targetBearing !== null && (
          <g ref={needleGroupRef} filter="url(#needleGlow)">
            <path
              d="M160 22 L175 68 L166 63 L166 104 L154 104 L154 63 L145 68 Z"
              fill="url(#amberNeedle)"
            />
            <path
              d="M160 294 L167 256 L160 262 L153 256 Z"
              fill="#3F3F46"
              fillOpacity="0.85"
            />
          </g>
        )}

        <circle
          cx="160"
          cy="160"
          r="56"
          fill="#0A0A0C"
          stroke="#FF9D00"
          strokeOpacity={isAligned ? 0.75 : 0.28}
          strokeWidth={isAligned ? 2 : 1.2}
          className="transition-all duration-300"
        />

        <text
          x="160"
          y="153"
          textAnchor="middle"
          dominantBaseline="central"
          fill={isSpinning ? '#FFD166' : '#FFFFFF'}
          fontSize="36"
          fontWeight="700"
          className="tabular-nums"
          style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}
        >
          {isSpinning ? '•••' : displayDegrees}
        </text>
        <text
          x="160"
          y="182"
          textAnchor="middle"
          dominantBaseline="central"
          fill="#FF9D00"
          fontSize="13"
          fontWeight="700"
          letterSpacing="0.2em"
        >
          {isSpinning ? 'SPIN' : displayCardinal}
        </text>
      </svg>
    </div>
  )
}
