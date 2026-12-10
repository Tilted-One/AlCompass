import { useEffect, useRef, useState, type MutableRefObject } from 'react'
import { getCardinalDirection, normalizeDegrees } from '../utils/geo'

interface CompassDialProps {
  rawHeadingRef: MutableRefObject<number | null>
  hasSensor: boolean
  targetBearing: number | null
  isSpinning: boolean
  spinNonce: number
  onAlignmentChange?: (aligned: boolean) => void
}

const SPIN_DURATION_MS = 2000
const SMOOTHING_FACTOR = 0.18
const READOUT_THROTTLE_MS = 120
const TICKS = Array.from({ length: 72 }, (_, i) => i * 5)

export function CompassDial({
  rawHeadingRef,
  hasSensor,
  targetBearing,
  isSpinning,
  spinNonce,
  onAlignmentChange,
}: CompassDialProps) {
  const arrowRef = useRef<SVGGElement | null>(null)

  const [isAligned, setIsAligned] = useState(false)
  const [readout, setReadout] = useState<{ deg: string; cardinal: string }>({
    deg: '--°',
    cardinal: 'LOCK',
  })

  const targetBearingRef = useRef<number | null>(targetBearing)
  const hasSensorRef = useRef(hasSensor)
  const isSpinningRef = useRef(isSpinning)
  const onAlignmentChangeRef = useRef(onAlignmentChange)

  const smoothHeadingRef = useRef(0)
  const headingInitializedRef = useRef(false)
  const arrowAngleRef = useRef(targetBearing ?? 0)
  const arrowInitializedRef = useRef(targetBearing !== null)

  const spinStateRef = useRef<{
    active: boolean
    startTime: number
    startOffset: number
  }>({
    active: false,
    startTime: 0,
    startOffset: 0,
  })

  useEffect(() => {
    hasSensorRef.current = hasSensor
    isSpinningRef.current = isSpinning
    onAlignmentChangeRef.current = onAlignmentChange
    targetBearingRef.current = targetBearing
    if (targetBearing !== null && !arrowInitializedRef.current) {
      arrowAngleRef.current = ((targetBearing - smoothHeadingRef.current) % 360 + 360) % 360
      arrowInitializedRef.current = true
    }
  }, [targetBearing, hasSensor, isSpinning, onAlignmentChange])

  useEffect(() => {
    if (spinNonce === 0) return
    spinStateRef.current = {
      active: true,
      startTime: performance.now(),
      startOffset: -1440,
    }
  }, [spinNonce])

  useEffect(() => {
    let rafId = 0
    let lastReadoutTime = 0
    let lastDeg = ''
    let lastCardinal = ''
    let alignedState = false
    let lastVibrateTime = 0

    const tick = (now: number) => {
      const raw = rawHeadingRef.current
      if (raw !== null) {
        if (!headingInitializedRef.current) {
          smoothHeadingRef.current = raw
          headingInitializedRef.current = true
        } else {
          const delta = ((((raw - smoothHeadingRef.current) % 360) + 540) % 360) - 180
          smoothHeadingRef.current += delta * SMOOTHING_FACTOR
        }
      }

      const smoothHeading = smoothHeadingRef.current
      const currentTarget = targetBearingRef.current

      if (arrowRef.current && currentTarget !== null) {
        const relativeAngle = ((currentTarget - smoothHeading) % 360 + 360) % 360
        const arrowDelta =
          ((((relativeAngle - arrowAngleRef.current) % 360) + 540) % 360) - 180
        arrowAngleRef.current += arrowDelta * SMOOTHING_FACTOR

        let spinOffset = 0
        if (spinStateRef.current.active) {
          const elapsed = now - spinStateRef.current.startTime
          const progress = Math.min(1, elapsed / SPIN_DURATION_MS)
          const eased = 1 - Math.pow(1 - progress, 3)
          spinOffset = spinStateRef.current.startOffset * (1 - eased)
          if (progress >= 1) {
            spinStateRef.current.active = false
          }
        }

        const finalArrowAngle = arrowAngleRef.current + spinOffset
        arrowRef.current.style.transform = `rotate(${finalArrowAngle.toFixed(2)}deg)`
      }

      const nextAligned =
        hasSensorRef.current &&
        currentTarget !== null &&
        !isSpinningRef.current &&
        Math.abs(((((currentTarget - smoothHeading) % 360) + 540) % 360) - 180) <= 5

      if (nextAligned && !alignedState) {
        if (now - lastVibrateTime >= 800 && 'vibrate' in navigator) {
          navigator.vibrate(35)
          lastVibrateTime = now
        }
      }

      if (nextAligned !== alignedState) {
        alignedState = nextAligned
        setIsAligned(nextAligned)
        onAlignmentChangeRef.current?.(nextAligned)
      }

      if (now - lastReadoutTime >= READOUT_THROTTLE_MS) {
        lastReadoutTime = now
        const displayAngle = hasSensorRef.current
          ? normalizeDegrees(smoothHeading)
          : currentTarget
        const nextDeg =
          displayAngle !== null ? `${Math.round(displayAngle) % 360}°` : '--°'
        const nextCardinal =
          displayAngle !== null ? getCardinalDirection(displayAngle) : 'LOCK'

        if (nextDeg !== lastDeg || nextCardinal !== lastCardinal) {
          lastDeg = nextDeg
          lastCardinal = nextCardinal
          setReadout({ deg: nextDeg, cardinal: nextCardinal })
        }
      }

      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [rawHeadingRef])

  return (
    <div className="relative flex items-center justify-center select-none">
      <div
        className={`pointer-events-none absolute inset-4 rounded-full ${
          isAligned ? 'bg-[#FF9D00]/22 blur-2xl scale-105' : 'bg-[#FF9D00]/8 blur-2xl scale-100'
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
          strokeOpacity={isAligned ? 0.55 : 0.2}
          strokeWidth="1.5"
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
        />

        <g>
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
          <g
            ref={arrowRef}
            filter="url(#needleGlow)"
            style={{
              transformBox: 'view-box',
              transformOrigin: '160px 160px',
              willChange: 'transform',
            }}
          >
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
          strokeOpacity={isAligned ? 0.78 : 0.28}
          strokeWidth={isAligned ? 2 : 1.2}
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
          {isSpinning ? '•••' : readout.deg}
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
          {isSpinning ? 'SPIN' : readout.cardinal}
        </text>
      </svg>
    </div>
  )
}
