import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AreaSeries, ColorType, createChart, createSeriesMarkers, CrosshairMode, LineSeries, LineStyle, LineType,
  type IChartApi, type ISeriesApi, type MouseEventParams, type Time,
} from 'lightweight-charts';
import { REPEAT_UNIT, type DashboardData } from '../../shared';
import { money, moneyShort, shortDate } from '../format';

type Point = DashboardData['series'][number];
type Marker = DashboardData['markers'][number];

// Read the app's theme tokens so the chart matches light and dark mode.
function tokens() {
  const cs = getComputedStyle(document.documentElement);
  const v = (n: string) => cs.getPropertyValue(n).trim();
  return { text: v('--muted'), faint: v('--faint'), line: v('--line'), accent: v('--accent'), down: v('--down'), ink: v('--text'), bg: v('--bg') };
}
const alpha = (hex: string, a: number) => {
  const h = hex.replace('#', '');
  if (h.length !== 6) return hex;
  return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${a})`;
};
const usd = (v: number) => `$${v.toLocaleString('en-US', { maximumFractionDigits: v >= 1000 ? 0 : 2 })}`;

// Trading-style chart: "if invested" area, "what you spent" step line, price and date axes,
// a crosshair readout, and a dot for every regret. Built on TradingView Lightweight Charts.
export function GapChart({ series, markers = [], height = 170 }: { series: Point[]; markers?: Marker[]; height?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const [hover, setHover] = useState<{ p: Point; regrets: Marker[]; x: number } | null>(null);

  // Snap each regret to the first chart day on or after it.
  const byDay = useMemo(() => {
    const m = new Map<string, Marker[]>();
    for (const r of markers) {
      const d = series.find((p) => p.day >= r.day)?.day ?? series[series.length - 1]?.day;
      if (d) m.set(d, [...(m.get(d) ?? []), r]);
    }
    return m;
  }, [series, markers]);
  const pointByDay = useMemo(() => new Map(series.map((p) => [p.day, p])), [series]);

  useEffect(() => {
    if (!box.current || series.length < 2) return;
    const t = tokens();
    const last = series[series.length - 1];
    const color = last.worthCents < last.spentCents ? t.down : t.accent;
    const c = createChart(box.current, {
      height, autoSize: true,
      layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: t.text, fontFamily: 'Inter, system-ui, sans-serif', fontSize: 11, attributionLogo: true },
      grid: { vertLines: { color: alpha(t.line, 0.6) }, horzLines: { color: alpha(t.line, 0.6) } },
      rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.12, bottom: 0.04 } },
      timeScale: { borderVisible: false, fixLeftEdge: true, fixRightEdge: true, lockVisibleTimeRangeOnResize: true },
      crosshair: { mode: CrosshairMode.Magnet, vertLine: { color: t.faint, labelBackgroundColor: t.ink }, horzLine: { color: t.faint, labelBackgroundColor: t.ink } },
      localization: { priceFormatter: usd },
      handleScroll: false, handleScale: false,
    });
    const worth = c.addSeries(AreaSeries, {
      lineColor: color, lineWidth: 2, topColor: alpha(color, 0.32), bottomColor: alpha(color, 0.02),
      priceLineColor: color, lastValueVisible: true, crosshairMarkerRadius: 4,
    });
    const spent = c.addSeries(LineSeries, {
      color: t.text, lineWidth: 1, lineStyle: LineStyle.Dashed, lineType: LineType.WithSteps,
      lastValueVisible: true, priceLineVisible: false, crosshairMarkerVisible: false,
    });
    worth.setData(series.map((p) => ({ time: p.day as Time, value: p.worthCents / 100 })));
    spent.setData(series.map((p) => ({ time: p.day as Time, value: p.spentCents / 100 })));
    createSeriesMarkers(spent as ISeriesApi<'Line'>, [...byDay.entries()].map(([day, rs]) => ({
      time: day as Time, position: 'inBar' as const, shape: 'circle' as const, color: t.ink, size: rs.length > 1 ? 1.4 : 1,
    })));
    c.timeScale().fitContent();
    const onMove = (e: MouseEventParams<Time>) => {
      const day = typeof e.time === 'string' ? e.time : null;
      const p = day ? pointByDay.get(day) : null;
      setHover(p && e.point ? { p, regrets: byDay.get(day!) ?? [], x: e.point.x } : null);
    };
    c.subscribeCrosshairMove(onMove);
    chart.current = c;

    // Repaint on theme change.
    const restyle = () => {
      const n = tokens();
      c.applyOptions({ layout: { textColor: n.text }, grid: { vertLines: { color: alpha(n.line, 0.6) }, horzLines: { color: alpha(n.line, 0.6) } },
        crosshair: { vertLine: { labelBackgroundColor: n.ink }, horzLine: { labelBackgroundColor: n.ink } } });
      spent.applyOptions({ color: n.text });
    };
    const mo = new MutationObserver(restyle);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', restyle);
    return () => { c.unsubscribeCrosshairMove(onMove); mo.disconnect(); mq.removeEventListener('change', restyle); c.remove(); chart.current = null; };
  }, [series, byDay, pointByDay, height]);

  if (series.length < 2) return <div style={{ height }} />;
  const shown = hover?.p ?? series[series.length - 1];
  const gap = shown.worthCents - shown.spentCents;
  const width = box.current?.clientWidth ?? 0;

  return (
    <div className="tv-chart">
      <div className="tv-legend">
        <span className="muted">{shortDate(shown.day)}</span>
        <span>Worth <b>{money(shown.worthCents)}</b></span>
        <span>Spent <b>{money(shown.spentCents)}</b></span>
        <span className={gap >= 0 ? 'up' : 'down'}>Gap <b>{gap >= 0 ? '+' : '−'}{money(Math.abs(gap))}</b></span>
      </div>
      <div ref={box} style={{ position: 'relative', height }}>
        {hover && hover.regrets.length > 0 && (
          <div className={`chart-pop ${hover.x > width * 0.6 ? 'left' : 'right'}`} style={{ left: hover.x > width * 0.6 ? undefined : hover.x, right: hover.x > width * 0.6 ? width - hover.x : undefined }} role="tooltip">
            {hover.regrets.slice(0, 4).map((m) => (
              <div key={m.id} className="chart-pop-row">
                <div className="chart-pop-title">{m.label}</div>
                <div className="chart-pop-sub">{shortDate(m.day)} · {m.repeat ? `${moneyShort(m.amountCents)}${REPEAT_UNIT[m.repeat]}` : moneyShort(m.amountCents)} · {m.category}</div>
                <div className="chart-pop-worth"><span className="up">{money(m.worthCents)}</span> today</div>
              </div>
            ))}
            {hover.regrets.length > 4 && <div className="chart-pop-sub">+ {hover.regrets.length - 4} more</div>}
          </div>
        )}
      </div>
    </div>
  );
}
