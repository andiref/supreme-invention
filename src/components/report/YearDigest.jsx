import { forwardRef } from 'react';
import { MetricsBox, DefectsBox, Pill } from './DigestCard.jsx';
import DigestMiniChart from './DigestMiniChart.jsx';
import {
  YIELD_TARGET, DPPM_LIMIT, DEFECT_RANK_META, fmtInt,
} from '../../brain/index.js';

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Same fixed light "email document" palette as the weekly digest. Laid out
// with plain divs: the app's #yc-root table styles would otherwise leak in.
const NAVY = '#102a56';
const MUTED = '#71819b';
const LINE = '#e7edf5';
const GREEN = '#16a34a';
const RED = '#dc2626';
const box = { border: '1px solid #dbe3ef', borderRadius: 12, background: '#ffffff', padding: '20px 22px' };
const TREND_PILL = {
  better: { text: 'BETTER ↓', tone: 'green' },
  worse: { text: 'WORSE ↑', tone: 'red' },
  same: { text: 'ABOUT SAME →', tone: 'amber' },
  new: { text: 'NEW IN H2', tone: 'orange' },
};
const RATE_TREND = { better: 'falling', worse: 'rising', same: 'flat' };

const fmtRate = (v) => (v == null ? '—' : v.toFixed(v > 0 && v < 0.1 ? 3 : 2));
const dppmOf = (failed, inspected) => (inspected ? (failed / inspected) * 1e6 : null);
const yieldColor = (v) => (v == null ? MUTED : v >= YIELD_TARGET ? GREEN : RED);

function Title({ children, sub }) {
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ fontSize: 19, fontWeight: 800, color: NAVY }}>{children}</div>
      {sub && <div style={{ fontSize: 12, color: MUTED, marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

/** One flex row of a table; `cols` are [content, flex, align, style]. */
function Row({ cols, head = false }) {
  return (
    <div style={{
      display: 'flex', gap: 10, alignItems: 'center', padding: head ? '6px 0' : '8px 0',
      borderTop: head ? 'none' : `1px solid ${LINE}`,
      fontSize: head ? 11 : 13, fontWeight: head ? 800 : 500, color: head ? MUTED : '#243b63',
    }}
    >
      {cols.map(([content, flex, align = 'right', style], i) => (
        <div key={i} style={{ flex, minWidth: 0, textAlign: align, overflowWrap: 'anywhere', ...style }}>{content}</div>
      ))}
    </div>
  );
}

function MonthStrip({ months }) {
  const lines = [
    ['Yield', (m) => (m.yieldPct == null ? '—' : `${m.yieldPct.toFixed(2)}%`), (m) => yieldColor(m.yieldPct)],
    ['DPPM', (m) => fmtInt(dppmOf(m.failed, m.inspected)), () => NAVY],
    ['Inspected', (m) => (m.inspected ? fmtInt(m.inspected) : '—'), () => NAVY],
    ['Failed', (m) => (m.inspected ? fmtInt(m.failed) : '—'), () => NAVY],
  ];
  return (
    <div style={box}>
      <Title>Monthly Figures</Title>
      <Row head cols={[['', 1.3, 'left'], ...MONTHS.map((m) => [m, 1])]} />
      {lines.map(([label, value, color]) => (
        <Row key={label} cols={[[label, 1.3, 'left', { fontWeight: 800 }], ...months.map((m) => [value(m), 1, 'right', { color: color(m) }])]} />
      ))}
    </div>
  );
}

function Pareto({ pareto }) {
  const max = pareto[0]?.count || 1;
  return (
    <div style={box}>
      <Title sub="H1 = January–June, H2 = July–December, in defects per 1,000 inspected. A change of 10% or less is “about same”.">Top 10 Defects</Title>
      <Row head cols={[['Defect', 2.2, 'left'], ['', 5, 'left'], ['Records', 1], ['Share', 1], ['H1', 1], ['H2', 1], ['H1 → H2', 1.6]]} />
      {pareto.map((p, i) => (
        <Row
          key={p.defect}
          cols={[
            [p.defect, 2.2, 'left', { fontWeight: 800, color: NAVY }],
            [<div style={{ width: `${(p.count / max) * 100}%`, height: 12, borderRadius: 3, background: (DEFECT_RANK_META[i] && DEFECT_RANK_META[i].barColor) || '#94a3b8' }} />, 5, 'left'],
            [fmtInt(p.count), 1, 'right', { fontWeight: 800 }],
            [`${p.share.toFixed(1)}%`, 1],
            [fmtRate(p.h1Rate), 1],
            [fmtRate(p.h2Rate), 1],
            [TREND_PILL[p.trend] ? <Pill {...TREND_PILL[p.trend]} /> : '—', 1.6],
          ]}
        />
      ))}
      {!pareto.length && <div style={{ fontSize: 12, color: MUTED }}>No defects recorded this year.</div>}
    </div>
  );
}

function Ranking({ title, sub, rows, nameOf, nameLabel }) {
  return (
    <div style={{ ...box, flex: 1, minWidth: 0 }}>
      <Title sub={sub}>{title}</Title>
      <Row head cols={[['#', 0.4, 'left'], [nameLabel, 2.6, 'left'], ['Inspected', 1.3], ['Failed', 0.9], ['Yield', 1.1], ['Top Defect', 2.4, 'left']]} />
      {rows.map((r, i) => (
        <Row
          key={nameOf(r)}
          cols={[
            [i + 1, 0.4, 'left', { color: MUTED }],
            [nameOf(r), 2.6, 'left', { fontWeight: 800, color: NAVY }],
            [fmtInt(r.inspected), 1.3],
            [fmtInt(r.failed), 0.9],
            [`${r.yieldPct == null ? '—' : r.yieldPct.toFixed(2)}%`, 1.1, 'right', { fontWeight: 800, color: yieldColor(r.yieldPct) }],
            [r.topDefect ? `${r.topDefect} (${r.topDefectCount})` : '—', 2.4, 'left'],
          ]}
        />
      ))}
    </div>
  );
}

function Focus({ year, items }) {
  if (!items.length) return null;
  return (
    <div style={box}>
      <Title>{`${year} Focus`}</Title>
      <div style={{ display: 'flex', gap: 20 }}>
        {items.map((item, i) => {
          const color = DEFECT_RANK_META[i].barColor;
          return (
            <div key={i} style={{ flex: 1, minWidth: 0, borderLeft: `4px solid ${color}`, paddingLeft: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 26, height: 26, borderRadius: '50%', background: color, color: '#ffffff', fontSize: 12, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{i + 1}</div>
                <div style={{ fontSize: 16, fontWeight: 800, color: NAVY }}>{item.defect}</div>
              </div>
              <div style={{ fontSize: 12, color: MUTED, marginTop: 10, lineHeight: 1.6 }}>
                {`Start With (${item.period})`}<br />
                <b style={{ color: '#243b63', fontSize: 13 }}>{item.model ? `${item.model} · ${item.comp || '—'}` : '—'}</b>
              </div>
              <div style={{ display: 'flex', gap: 28, marginTop: 10 }}>
                {[[`${item.period} per 1,000`, fmtRate(item.rate)], ['Target', item.target || '—'], ['Owner', item.owner || '—']].map(([label, value]) => (
                  <div key={label} style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12, color: MUTED }}>{label}</div>
                    <div style={{ fontSize: 21, fontWeight: 800, color: NAVY, marginTop: 3, overflowWrap: 'anywhere' }}>{value}</div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * The exportable Year in Review, in the weekly digest's layout.
 * @param {object} review          result of buildYearReview()
 * @param {string} title           customer name, or 'All Customers'
 * @param {boolean} preliminary    the year has not closed yet
 * @param {object[]} focusItems    suggested focus merged with the user's edits
 */
const YearDigest = forwardRef(function YearDigest({ review, title, preliminary, focusItems }, ref) {
  const { bestMonth, worstMonth, months, pareto } = review;
  const top3 = pareto.slice(0, 3);
  const byName = new Map(top3.map((p) => [p.defect, p]));
  const topOf = (defect, key) => {
    const p = byName.get(defect);
    return key === 'model' ? `${p.topModel || '—'} (${p.topModelCount})` : `${p.topComp || '—'} (${p.topCompCount})`;
  };
  // The digest's defect rows show rates in %; per 1,000 ÷ 10 = %.
  const trendInfo = (defect) => {
    const p = byName.get(defect);
    if (!RATE_TREND[p.trend]) return null;
    return { trend: RATE_TREND[p.trend], currentRatePct: p.h2Rate / 10, previousRatePct: p.h1Rate / 10 };
  };
  const dppm = dppmOf(review.failed, review.inspected);

  return (
    <div ref={ref} style={{
      width: 1600, boxSizing: 'border-box', background: '#f8fafc', color: '#172033', padding: '44px 44px 32px',
      display: 'flex', flexDirection: 'column', gap: 20,
      fontFamily: 'Inter, ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    }}
    >
      <div style={{ display: 'flex', gap: 20, alignItems: 'stretch' }}>
        <MetricsBox
          customer={title}
          weekBadge={`Year in Review ${review.year}${preliminary ? ' · PRELIMINARY' : ''}`}
          hasCurrentData={review.inspected > 0}
          latestYieldOverall={review.yieldPct}
          yieldAboveTarget={review.yieldPct >= YIELD_TARGET}
          latestDppm={dppm}
          dppmWithinLimit={dppm <= DPPM_LIMIT}
          rollup
          totalInsp={review.inspected}
          totalFailed={review.failed}
          rollupWeekCount={review.weekCount}
        >
          <div style={{ borderTop: `1px solid ${LINE}`, marginTop: 22, paddingTop: 16, display: 'flex', gap: 24 }}>
            {[['Best Month', bestMonth, GREEN], ['Worst Month', worstMonth, RED]].map(([label, m, color]) => (
              <div key={label}>
                <div style={{ fontSize: 12, color: MUTED }}>{label}</div>
                <div style={{ fontSize: 21, fontWeight: 800, color, marginTop: 3 }}>{m ? MONTHS[m.month - 1] : '—'}</div>
                <div style={{ fontSize: 12, color: MUTED, marginTop: 3 }}>{m ? `${m.yieldPct.toFixed(2)}%` : ''}</div>
              </div>
            ))}
          </div>
        </MetricsBox>
        <DefectsBox
          t3={top3.map((p) => [p.defect, p.count])}
          topOf={topOf}
          defectTrendInfo={trendInfo}
          priorLabel="in H1"
        />
        <div style={{ flex: 1, minWidth: 420, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <DigestMiniChart
            title="Yield Trend"
            values={months.map((m) => m.yieldPct)}
            labels={MONTHS}
            target={YIELD_TARGET}
            targetColor={GREEN}
            isYield
            metricLabel="Yield"
            targetLegendLabel={`Target (${YIELD_TARGET}%)`}
          />
          <DigestMiniChart
            title="DPPM Trend"
            values={months.map((m) => dppmOf(m.failed, m.inspected))}
            labels={MONTHS}
            target={DPPM_LIMIT}
            targetColor="#e64545"
            isYield={false}
            metricLabel="DPPM"
            targetLegendLabel={`Limit (${fmtInt(DPPM_LIMIT)})`}
          />
        </div>
      </div>
      <MonthStrip months={months} />
      <Pareto pareto={pareto} />
      <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start' }}>
        <Ranking title="Customers" sub="Ranked by failed quantity" rows={review.customers} nameLabel="Customer" nameOf={(r) => r.customer} />
        <Ranking title="Models with the Most Fails" sub="Top 10, ranked by failed quantity" rows={review.models.slice(0, 10)} nameLabel="Model" nameOf={(r) => `${r.customer} · ${r.model}`} />
      </div>
      <Focus year={Number(review.year) + 1} items={focusItems} />
    </div>
  );
});

export default YearDigest;
