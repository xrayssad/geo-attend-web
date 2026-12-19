import { useState } from 'react'
import type { DayStat } from '@/lib/types'
import { fmtDay } from '@/lib/format'
import { STATUS_COLORS } from './status'

const SERIES = [
  { key: 'present', label: 'On time', color: STATUS_COLORS.present },
  { key: 'late', label: 'Late', color: STATUS_COLORS.late },
  { key: 'onLeave', label: 'On leave', color: STATUS_COLORS.onLeave },
  { key: 'absent', label: 'Absent', color: STATUS_COLORS.absent },
] as const

/** Stacked daily bars: how the expected headcount split each working day. */
export function TrendChart({ data }: { data: DayStat[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 640
  const H = 220
  const pad = { l: 30, r: 8, t: 10, b: 26 }
  const totals = data.map(d => d.present + d.late + d.absent + d.onLeave)
  const max = Math.max(1, ...totals)
  const step = niceStep(max)
  const top = Math.ceil(max / step) * step
  const iw = W - pad.l - pad.r
  const ih = H - pad.t - pad.b
  const bw = iw / Math.max(1, data.length)
  const y = (v: number) => pad.t + ih - (v / top) * ih
  const ticks: number[] = []
  for (let v = 0; v <= top; v += step) ticks.push(v)

  return (
    <div className="stack-sm">
      <div className="legend">
        {SERIES.map(s => (
          <span key={s.key}>
            <i style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
      <div className="chart-box">
        <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Attendance per day">
          <g className="grid">
            {ticks.map(t => (
              <g key={t}>
                <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} />
                <text x={pad.l - 6} y={y(t) + 3} textAnchor="end">
                  {t}
                </text>
              </g>
            ))}
          </g>
          {data.map((d, i) => {
            let acc = 0
            const x = pad.l + i * bw + bw * 0.18
            const w = bw * 0.64
            return (
              <g key={d.date} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                <rect x={pad.l + i * bw} y={pad.t} width={bw} height={ih} fill={hover === i ? 'rgba(29,233,182,0.06)' : 'transparent'} />
                {SERIES.map(s => {
                  const v = d[s.key]
                  if (!v) return null
                  const y0 = y(acc)
                  acc += v
                  const y1 = y(acc)
                  return <rect key={s.key} x={x} y={y1} width={w} height={Math.max(0, y0 - y1 - 1)} fill={s.color} rx={1.5} />
                })}
                {(data.length <= 16 || i % 2 === 0) && (
                  <text x={pad.l + i * bw + bw / 2} y={H - 8} textAnchor="middle">
                    {fmtDay(d.date).split(' ').slice(1).join(' ')}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
        {hover !== null && data[hover] && (
          <div
            className="chart-tip"
            style={{ left: `${((pad.l + hover * bw + bw / 2) / W) * 100}%`, top: `${(y(totals[hover]) / H) * 100}%` }}
          >
            <strong>{fmtDay(data[hover].date)}</strong>
            {SERIES.map(s => (
              <div key={s.key} className="row" style={{ gap: 6 }}>
                <i style={{ width: 8, height: 8, background: s.color, borderRadius: 2, display: 'inline-block' }} />
                {s.label}
                <span className="spacer" />
                <b className="mono">{data[hover][s.key]}</b>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function niceStep(max: number) {
  const raw = max / 4
  const mag = 10 ** Math.floor(Math.log10(raw))
  const n = raw / mag
  return Math.max(1, (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag)
}
