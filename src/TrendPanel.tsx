import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './Icon';
import type { Reading } from './analyze';
import type { UnitMode } from './measurement';
import { chartSeries, connected, type Series } from './series';

const windowSize = 60;
const numberLabel = (value: number) => Number(value.toPrecision(6)).toString();
const utcLabel = (utc: string) => utc.replace('T', ' ').slice(0, 19) + ' UTC';

type Select = (start: number, end: number) => void;
function Plot({ series, select }: { series: Series; select: Select }) {
  const frame = useRef<HTMLDivElement>(null);
  const [{ width, height }, setSize] = useState({ width: 560, height: 180 });
  useLayoutEffect(() => {
    const el = frame.current!;
    function measure() {
      const { width, height } = el.getBoundingClientRect();
      if (width && height) setSize(prev => prev.width === width && prev.height === height ? prev : { width, height });
    }
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const left = 60, right = width - 14, top = 18, bottom = height - 33;
  const [page, setPage] = useState(0);
  const begin = Math.min(page, Math.ceil(series.samples.length / windowSize) - 1) * windowSize;
  const samples = series.samples.slice(begin, begin + windowSize);
  const values = samples.flatMap(p => p.value === null ? [] : [p.value]);
  const first = samples[0]!.instant, last = samples[samples.length - 1]!.instant;
  const min = Math.min(...values), max = Math.max(...values);
  const x = (instant: number) => left + (right - left) * (last === first ? 0.5 : (instant - first) / (last - first));
  const y = (value: number) => {
    const span = max - min;
    const ratio = !span ? 0.5 : Number.isFinite(span) ? (value - min) / span : (value / 2 - min / 2) / (max / 2 - min / 2);
    return bottom - (bottom - top) * ratio;
  };
  const path = samples.map((p, i) => p.value === null ? '' : `${connected(samples[i - 1], p) ? 'L' : 'M'}${x(p.instant)},${y(p.value)}`).join(' ');
  const sameDay = new Date(first).toISOString().slice(0, 10) === new Date(last).toISOString().slice(0, 10);
  const timeLabel = (instant: number) => {
    const iso = new Date(instant).toISOString();
    return sameDay ? iso.slice(11, last - first < 60000 ? 19 : 16) : iso.slice(0, 16).replace('T', ' ');
  };
  const unit = series.unit;
  return <>
    <div className="plot-meta"><b>{sameDay ? new Date(first).toISOString().slice(0, 10) + ' · UTC' : 'Observation time · UTC'}</b>
      <span>{values.length ? `${numberLabel(min)}${min === max ? '' : ' – ' + numberLabel(max)} ${unit}` : 'No measured values in this window'}</span></div>
    <div className="trend-frame" ref={frame}>
      <svg className="trend-plot" viewBox={`0 0 ${width} ${height}`} role="group" aria-label={`${series.name}, time series in UTC`}>
        {values.length > 0 && (min === max ? [min] : [max, min / 2 + max / 2, min]).map((tick, i) => <g key={i}>
          <line className="gridline" x1={left} x2={right} y1={y(tick)} y2={y(tick)}/>
          <text x={left - 9} y={y(tick) + 4} textAnchor="end">{numberLabel(tick)}</text>
        </g>)}
        <text x={left} y={height - 9}>{timeLabel(first)}</text>
        {last !== first && <text x={right} y={height - 9} textAnchor="end">{timeLabel(last)}</text>}
        <path className="trend-line" d={path}/>
        {samples.map(({ reading: r, instant, value, displayValue }) => {
          if (value === null) return null;
          const label = `${utcLabel(r.utc)} · ${displayValue} ${unit}${r.qualifier !== 'Z' ? ' · Qualifier ' + r.qualifier : ''}`;
          return <g key={r.start} className="point" transform={`translate(${x(instant)} ${y(value)})`}
            role="button" tabIndex={0} aria-label={`Select ${label} in source`} onClick={() => select(r.start, r.end)}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(r.start, r.end); } }}>
            <title>{label}</title><circle r="10" fill="transparent"/><circle className="point-core" r="4.5"/>
          </g>;
        })}
      </svg>
    </div>
    <div className="plot-foot"><span><i className="legend-mark"/>Select a point to find its source.</span>
      {series.samples.length > windowSize && <div className="pager"><button aria-label="Previous chart window" disabled={!begin} onClick={() => setPage(begin / windowSize - 1)}><Icon name="previous"/></button>
        <small>{begin + 1}–{begin + samples.length} / {series.samples.length}</small>
        <button aria-label="Next chart window" disabled={begin + samples.length >= series.samples.length} onClick={() => setPage(begin / windowSize + 1)}><Icon name="next"/></button></div>}
    </div>
  </>;
}

export function TrendPanel({ readings, select, mode }: { readings: Reading[]; select: Select; mode: UnitMode }) {
  const series = useMemo(() => chartSeries(readings, mode), [readings, mode]);
  const [selected, setSelected] = useState({ key: '', quantity: '' });
  const active = series.find(s => s.key === selected.key) ?? series.find(s => s.quantity === selected.quantity) ?? series[0];
  if (!active) return null;
  return <section className="panel trend" aria-labelledby="trend-title">
    <div className="trend-head">
      <h2 id="trend-title"><Icon name="chart"/>Reading trends</h2>
      <label className="series-select">Series<select value={active.key} title={active.name} onChange={e => {
        const { key, quantity } = series.find(s => s.key === e.target.value)!;
        setSelected({ key, quantity });
      }}>
        {series.map(s => <option key={s.key} value={s.key}>{s.name}</option>)}
      </select></label>
    </div>
    <Plot key={active.key} series={active} select={select}/>
  </section>;
}
