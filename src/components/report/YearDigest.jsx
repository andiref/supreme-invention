import { forwardRef } from 'react';
import { MetricsBox, DefectsBox, Pill } from './DigestCard.jsx';
import DigestMiniChart from './DigestMiniChart.jsx';
import YearCustomerDetail from './YearCustomerDetail.jsx';
import {
  YIELD_TARGET, DPPM_LIMIT, DEFECT_RANK_META, fmtInt,
} from '../../brain/index.js';
import {
  UNIT, NAVY, MUTED, LINE, GREEN, RED, box, TREND_PILL, Title, Row, fmtRate, dppmOf, yieldColor,
} from './yearDigestParts.jsx';

const RATE_TREND = { better: 'falling', worse: 'rising', same: 'flat' };

function BucketStrip({ buckets, unit, partial }) {
  const lines = [
    ['Yield', (m) => (m.yieldPct == null ? '—' : `${m.yieldPct.toFixed(2)}%`), (m) => yieldColor(m.yieldPct)],
    ['DPPM', (m) => fmtInt(dppmOf(m.failed, m.inspected)), () => NAVY],
    ['Inspected', (m) => (m.inspected ? fmtInt(m.inspected) : '—'), () => NAVY],
    ['Failed', (m) => (m.inspected ? fmtInt(m.failed) : '—'), () => NAVY],
  ];
  return (
    <div style={box}>
      <Title sub={partial ? 'Only the weeks inside the selected dates are counted.' : undefined}>{`${UNIT[unit].adjective} Figures`}</Title>
      <Row head cols={[['', 1.3, 'left'], ...buckets.map((b) => [b.label, 1])]} />
      {lines.map(([label, value, color]) => (
        <Row key={label} cols={[[label, 1.3, 'left', { fontWeight: 800 }], ...buckets.map((m) => [value(m), 1, 'right', { color: color(m) }])]} />
      ))}
    </div>
  );
}

function Pareto({ pareto, halves, isYear }) {
  const max = pareto[0]?.count || 1;
  return (
    <div style={box}>
      <Title sub={halves.secondSpan
        ? `${halves.first} = ${halves.firstSpan}, ${halves.second} = ${halves.secondSpan}, in defects per 1,000 inspected. A change of 10% or less is “about same”.`
        : 'Rates are defects per 1,000 inspected. Comparing two halves needs at least 2 weeks of data.'}
      >Top 10 Defects
      </Title>
      <Row head cols={[['Defect', 2.2, 'left'], ['', 5, 'left'], ['Records', 1], ['Share', 1], [halves.first, 1], [halves.second, 1], [isYear ? 'H1 → H2' : 'Change', 1.6]]} />
      {pareto.map((p, i) => (
        <Row
          key={p.defect}
          cols={[
            [p.defect, 2.2, 'left', { fontWeight: 800, color: NAVY }],
            [<div style={{ width: `${(p.count / max) * 100}%`, height: 12, borderRadius: 3, background: (DEFECT_RANK_META[i] && DEFECT_RANK_META[i].barColor) || '#94a3b8' }} />, 5, 'left'],
            [fmtInt(p.count), 1, 'right', { fontWeight: 800 }],
            [`${p.share.toFixed(1)}%`, 1],
            [fmtRate(p.firstRate), 1],
            [fmtRate(p.secondRate), 1],
            [TREND_PILL[p.trend] ? <Pill {...TREND_PILL[p.trend]} /> : '—', 1.6],
          ]}
        />
      ))}
      {!pareto.length && <div style={{ fontSize: 12, color: MUTED }}>No defects recorded in this period.</div>}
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

function Focus({ title, items }) {
  if (!items.length) return null;
  return (
    <div style={box}>
      <Title>{title}</Title>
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
 * The exportable review, in the weekly digest's layout.
 * @param {object} review          result of buildYearReview() or buildRangeReview()
 * @param {string} heading         e.g. "Year in Review 2026"
 * @param {string} title           customer name, or 'All Customers'
 * @param {boolean} preliminary    the period has not closed yet
 * @param {object[]} focusItems    suggested focus merged with the user's edits
 */
const YearDigest = forwardRef(function YearDigest({
  review, title, heading, preliminary, focusItems,
}, ref) {
  const { best, worst, buckets, unit, halves, pareto } = review;
  const isYear = Boolean(review.year);
  const labels = buckets.map((b) => b.label);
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
    return { trend: RATE_TREND[p.trend], currentRatePct: p.secondRate / 10, previousRatePct: p.firstRate / 10 };
  };
  const dppm = dppmOf(review.failed, review.inspected);
  const { detail } = review;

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
          weekBadge={`${heading}${preliminary ? ' · PRELIMINARY' : ''}`}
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
            {[[`Best ${UNIT[unit].one}`, best, GREEN], [`Worst ${UNIT[unit].one}`, worst, RED]].map(([label, m, color]) => (
              <div key={label}>
                <div style={{ fontSize: 12, color: MUTED }}>{label}</div>
                <div style={{ fontSize: 21, fontWeight: 800, color, marginTop: 3 }}>{m ? m.label : '—'}</div>
                <div style={{ fontSize: 12, color: MUTED, marginTop: 3 }}>{m ? `${m.yieldPct.toFixed(2)}%` : ''}</div>
              </div>
            ))}
          </div>
          {detail && (
            <div style={{ borderTop: `1px solid ${LINE}`, marginTop: 16, paddingTop: 16, display: 'flex', gap: 24 }}>
              {[['TOP Side Yield', detail.sides.top], ['BOT Side Yield', detail.sides.bot]].map(([label, side]) => (
                <div key={label}>
                  <div style={{ fontSize: 12, color: MUTED }}>{label}</div>
                  <div style={{ fontSize: 21, fontWeight: 800, color: yieldColor(side.yieldPct), marginTop: 3 }}>{side.yieldPct == null ? '—' : `${side.yieldPct.toFixed(2)}%`}</div>
                </div>
              ))}
            </div>
          )}
        </MetricsBox>
        <DefectsBox
          t3={top3.map((p) => [p.defect, p.count])}
          topOf={topOf}
          defectTrendInfo={trendInfo}
          priorLabel={`in ${halves.first}`}
        />
        <div style={{ flex: 1, minWidth: 420, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <DigestMiniChart
            title="Yield Trend"
            values={buckets.map((m) => m.yieldPct)}
            labels={labels}
            target={YIELD_TARGET}
            targetColor={GREEN}
            isYield
            metricLabel="Yield"
            targetLegendLabel={`Target (${YIELD_TARGET}%)`}
          />
          <DigestMiniChart
            title="DPPM Trend"
            values={buckets.map((m) => dppmOf(m.failed, m.inspected))}
            labels={labels}
            target={DPPM_LIMIT}
            targetColor="#e64545"
            isYield={false}
            metricLabel="DPPM"
            targetLegendLabel={`Limit (${fmtInt(DPPM_LIMIT)})`}
          />
        </div>
      </div>
      <BucketStrip buckets={buckets} unit={unit} partial={!isYear && unit !== 'week'} />
      <Pareto pareto={pareto} halves={halves} isYear={isYear} />
      {detail ? <YearCustomerDetail detail={detail} labels={labels} unit={unit} halves={halves} /> : (
        <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start' }}>
          <Ranking title="Customers" sub="Ranked by failed quantity" rows={review.customers} nameLabel="Customer" nameOf={(r) => r.customer} />
          <Ranking title="Models with the Most Fails" sub="Top 10, ranked by failed quantity" rows={review.models.slice(0, 10)} nameLabel="Model" nameOf={(r) => `${r.customer} · ${r.model}`} />
        </div>
      )}
      <Focus title={isYear ? `${Number(review.year) + 1} Focus` : 'Next Focus'} items={focusItems} />
    </div>
  );
});

export default YearDigest;
