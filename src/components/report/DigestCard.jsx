import DigestMiniChart from './DigestMiniChart.jsx';
import {
  YIELD_TARGET, DPPM_LIMIT, fmtInt, DEFECT_RANK_META,
} from '../../brain/index.js';

const PILL_TONES = {
  green: { bg: '#e9f9ef', color: '#16a34a' },
  red: { bg: '#fde8e8', color: '#dc2626' },
  orange: { bg: '#fdecd2', color: '#c2650c' },
  amber: { bg: '#fbeec2', color: '#946800' },
};

/* ---------------------------- tiny inline icons --------------------------- */
/* Hand-drawn, dependency-free stand-ins for the lucide-style icons in the
   reference design — kept here rather than pulled from a package so the
   printable digest has no extra runtime dependency. */

function IconCheck({ size = 10, color = '#ffffff' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M4 12l6 6L20 6" stroke={color} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function IconWarningTriangle({ size = 20, color = '#102a56' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M12 3l10 18H2L12 3z" stroke={color} strokeWidth="2" strokeLinejoin="round" />
      <path d="M12 10v4M12 17.5h.01" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
function IconBarChart({ size = 15, color = '#102a56' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M4 20V10M12 20V4M20 20v-7" stroke={color} strokeWidth="2.3" strokeLinecap="round" />
    </svg>
  );
}
function IconDocument({ size = 15, color = '#102a56' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="5" y="3" width="14" height="18" rx="2" stroke={color} strokeWidth="2.1" />
      <path d="M8 8h8M8 12h8M8 16h5" stroke={color} strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}
function IconArrowUp({ size = 10, color = '#dc2626' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M12 19V5M5 12l7-7 7 7" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Pill({ text, tone, dot }) {
  const t = PILL_TONES[tone] || PILL_TONES.green;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 800, padding: '3px 10px', borderRadius: 20, background: t.bg, color: t.color, whiteSpace: 'nowrap',
    }}
    >
      {dot === 'check' && (
        <span style={{
          width: 13, height: 13, borderRadius: '50%', background: t.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        }}
        >
          <IconCheck size={8} color="#ffffff" />
        </span>
      )}
      {dot === 'up' && <IconArrowUp size={10} color={t.color} />}
      {text}
    </span>
  );
}

function KpiBlock({
  icon, label, value, valueColor, badgeText, badgeTone, deltaValue, deltaGood, deltaText, footerText,
}) {
  return (
    <div>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, fontWeight: 800, color: '#102a56', letterSpacing: 0.4, marginBottom: 9,
      }}
      >
        {icon}
        {label}
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'nowrap' }}>
        <div style={{
          fontSize: 32, lineHeight: 1, fontWeight: 800, letterSpacing: '-0.6px', color: valueColor,
        }}
        >
          {value}
        </div>
        <Pill text={badgeText} tone={badgeTone} dot={badgeTone === 'green' ? 'check' : null} />
      </div>
      {deltaValue != null && (
        <div style={{
          fontSize: 12, fontWeight: 700, color: deltaGood ? '#16a34a' : '#dc2626', marginTop: 8,
        }}
        >
          {deltaValue >= 0 ? '\u25b2' : '\u25bc'} {deltaText}
        </div>
      )}
      <div style={{ fontSize: 12, color: '#71819b', marginTop: 6 }}>{footerText}</div>
    </div>
  );
}

/** Narrow bordered card holding the customer/week identity plus the YIELD
 * and DPPM headline numbers — this is now the card's only "header", since
 * the separate status/report-meta strip was removed. */
export function MetricsBox({
  customer, weekBadge, hasCurrentData, latestYieldOverall, yieldAboveTarget, yieldDelta, prevWeekLabel,
  latestDppm, dppmWithinLimit, dppmDelta, yieldAvg4wk, dppmAvg4wk,
  rollup, totalInsp, totalFailed, rollupWeekCount, children,
}) {
  return (
    <div style={{
      width: 300, flexShrink: 0, border: '1px solid #dbe3ef', borderRadius: 12, background: '#ffffff', padding: '22px 26px',
      display: 'flex', flexDirection: 'column',
    }}
    >
      <div>
        <div style={{
          fontSize: 32, fontWeight: 800, letterSpacing: '-0.5px', color: '#102a56', lineHeight: 1.2,
        }}
        >
          {customer}
        </div>
        <div style={{ fontSize: 13, color: '#71819b', marginTop: 5 }}>{weekBadge}</div>
      </div>
      <div style={{ borderTop: '1px solid #e7edf5', marginTop: 20, paddingTop: 20 }}>
        <KpiBlock
          icon={<IconBarChart />}
          label="YIELD"
          value={hasCurrentData ? `${latestYieldOverall.toFixed(2)}%` : '\u2014'}
          valueColor={hasCurrentData ? (yieldAboveTarget ? '#16a34a' : '#dc2626') : '#000000'}
          badgeText={hasCurrentData ? (yieldAboveTarget ? 'ABOVE TARGET' : 'BELOW TARGET') : '\u2014'}
          badgeTone={hasCurrentData ? (yieldAboveTarget ? 'green' : 'red') : 'green'}
          deltaValue={yieldDelta}
          deltaGood={yieldDelta != null ? yieldDelta >= 0 : true}
          deltaText={yieldDelta != null ? `${yieldDelta >= 0 ? '+' : ''}${yieldDelta.toFixed(2)} pp vs ${prevWeekLabel}` : ''}
          footerText={`Target ${YIELD_TARGET}%`}
        />
      </div>
      <div style={{ borderTop: '1px solid #e7edf5', marginTop: 22, paddingTop: 22 }}>
        <KpiBlock
          icon={<IconDocument />}
          label="DPPM"
          value={hasCurrentData ? fmtInt(latestDppm) : '\u2014'}
          valueColor={hasCurrentData ? (dppmWithinLimit ? '#16a34a' : '#dc2626') : '#000000'}
          badgeText={hasCurrentData ? (dppmWithinLimit ? 'WITHIN LIMIT' : 'OVER LIMIT') : '\u2014'}
          badgeTone={hasCurrentData ? (dppmWithinLimit ? 'green' : 'red') : 'green'}
          deltaValue={dppmDelta}
          deltaGood={dppmDelta != null ? dppmDelta <= 0 : true}
          deltaText={dppmDelta != null ? `${dppmDelta >= 0 ? '+' : ''}${fmtInt(dppmDelta)} vs ${prevWeekLabel}` : ''}
          footerText={`Limit ${fmtInt(DPPM_LIMIT)}`}
        />
      </div>
      {rollup && (
        <div style={{ borderTop: '1px solid #e7edf5', marginTop: 22, paddingTop: 16 }}>
          <div style={{
            fontSize: 12, fontWeight: 800, color: '#71819b', letterSpacing: 0.4, marginBottom: 9,
          }}
          >
            {`ROLL-UP · ${rollupWeekCount} WEEK${rollupWeekCount === 1 ? '' : 'S'}`}
          </div>
          <div style={{ display: 'flex', gap: 24 }}>
            <div>
              <div style={{ fontSize: 12, color: '#71819b' }}>Inspected</div>
              <div style={{ fontSize: 21, fontWeight: 800, color: '#102a56', marginTop: 3 }}>{fmtInt(totalInsp)}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: '#71819b' }}>Failed</div>
              <div style={{ fontSize: 21, fontWeight: 800, color: '#102a56', marginTop: 3 }}>{fmtInt(totalFailed)}</div>
            </div>
          </div>
        </div>
      )}
      {!rollup && (yieldAvg4wk != null || dppmAvg4wk != null) && (
        <div style={{ borderTop: '1px solid #e7edf5', marginTop: 22, paddingTop: 16 }}>
          <div style={{
            fontSize: 12, fontWeight: 800, color: '#71819b', letterSpacing: 0.4, marginBottom: 9,
          }}
          >
            LAST 4 WEEK AVERAGE
          </div>
          <div style={{ display: 'flex', gap: 24 }}>
            <div>
              <div style={{ fontSize: 12, color: '#71819b' }}>Yield</div>
              <div style={{ fontSize: 21, fontWeight: 800, color: '#102a56', marginTop: 3 }}>
                {yieldAvg4wk != null ? `${yieldAvg4wk.toFixed(2)}%` : '\u2014'}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: '#71819b' }}>DPPM</div>
              <div style={{ fontSize: 21, fontWeight: 800, color: '#102a56', marginTop: 3 }}>
                {dppmAvg4wk != null ? fmtInt(dppmAvg4wk) : '\u2014'}
              </div>
            </div>
          </div>
        </div>
      )}
      {children}
      {/* single flexible spacer now sits at the very bottom, so any
          leftover height (from stretching to match the defects box) shows
          up as breathing room under the content instead of as a gap
          between the title and YIELD. */}
      <div style={{ flex: 1, minHeight: 12 }} />
    </div>
  );
}

function DefectRow({
  rank, defect, count, model, comp, trendInfo, priorLabel = 'prior wk',
}) {
  const meta = DEFECT_RANK_META[rank - 1] || DEFECT_RANK_META[DEFECT_RANK_META.length - 1];
  return (
    <div style={{
      position: 'relative', display: 'flex', gap: 12, padding: '14px 0 14px 16px', borderTop: rank === 1 ? 'none' : '1px solid #e7edf5',
    }}
    >
      <div style={{
        position: 'absolute', left: 0, top: 14, bottom: 14, width: 4, borderRadius: 3, background: meta.barColor,
      }}
      />
      <div style={{
        width: 26, height: 26, borderRadius: '50%', background: meta.barColor, color: '#ffffff', fontSize: 12, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1,
      }}
      >
        {rank}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 6,
        }}
        >
          <div style={{
            fontSize: 16, fontWeight: 800, color: '#102a56', letterSpacing: '-0.1px',
          }}
          >
            {defect}
          </div>
          <div style={{ fontSize: 19, fontWeight: 800, color: '#102a56' }}>{count}</div>
        </div>
        <div style={{ fontSize: 12, color: '#71819b', marginTop: 7, lineHeight: 1.6 }}>
          Top Contributing Model<br /><b style={{ color: '#243b63', fontSize: 13 }}>{model}</b><br />
          Top Contributing Component<br /><b style={{ color: '#243b63', fontSize: 13 }}>{comp}</b>
        </div>
      </div>
      <div style={{
        display: 'flex', flexDirection: 'column', gap: 5, alignItems: 'flex-end', flexShrink: 0,
      }}
      >
        {trendInfo?.trend === 'rising' && <Pill text="RATE ↑" tone="red" />}
        {trendInfo?.trend === 'falling' && <Pill text="RATE ↓" tone="green" />}
        {trendInfo?.trend === 'flat' && <Pill text="RATE →" tone="amber" />}
        {trendInfo && (
          <div style={{
            fontSize: 11, color: '#8a98aa', textAlign: 'right', lineHeight: 1.4, maxWidth: 100,
          }}
          >
            <b style={{ color: '#243b63', fontSize: 12 }}>{trendInfo.currentRatePct.toFixed(2)}%</b> vs {trendInfo.previousRatePct.toFixed(2)}% {priorLabel}
          </div>
        )}
      </div>
    </div>
  );
}

/** Bordered card holding the ranked Top-3 defects list. */
export function DefectsBox({ t3, topOf, defectTrendInfo, priorLabel }) {
  return (
    <div style={{
      width: 380, flexShrink: 0, minWidth: 0, border: '1px solid #dbe3ef', borderRadius: 12, background: '#ffffff', padding: '20px 22px',
    }}
    >
      <div style={{
        display: 'flex', alignItems: 'center', gap: 9, fontSize: 19, fontWeight: 800, color: '#102a56', marginBottom: 10,
      }}
      >
        <IconWarningTriangle />
        Top 3 Defects
      </div>
      {t3.length ? (
        t3.map(([defect, count], i) => (
          <DefectRow
            key={defect}
            rank={i + 1}
            defect={defect}
            count={count}
            model={topOf(defect, 'model')}
            comp={topOf(defect, 'comp')}
            trendInfo={defectTrendInfo(defect)}
            priorLabel={priorLabel}
          />
        ))
      ) : (
        <div style={{ fontSize: 12, color: '#999999', marginTop: 6 }}>No defects recorded this period.</div>
      )}
    </div>
  );
}

/**
 * One line/customer's card in the printable weekly digest — a fixed
 * light/white "email document" palette (not the app's dark/light theme
 * toggle): three independently-boxed sections side by side (customer
 * identity + headline KPIs, top-3 defects, the two trend charts). No
 * separate status/report-meta header strip — that was removed as
 * redundant once the identity moved into the metrics box.
 *
 * @param {string} customer
 * @param {object} data          result of computeCustomerReportData()
 * @param {string} weekBadge     the digest's reference week (range.to) —
 *                               same for every customer in the digest
 * @param {boolean} [first=false]  first card gets no top margin
 */
export default function DigestCard({
  customer, data, weekBadge, first = false,
}) {
  const hasCurrentData = data.latestTotalInsp > 0;

  // Roll-up mode (several selected weeks accumulated) has no single "previous
  // week" to compare against, so the delta lines are hidden there.
  const { rollup } = data;
  const yieldDelta = !rollup && hasCurrentData && data.prevYield != null ? data.latestYieldOverall - data.prevYield : null;
  const dppmDelta = !rollup && hasCurrentData && data.prevDppm != null ? data.latestDppm - data.prevDppm : null;
  const yieldAvg4wk = data.avg4Yield;
  const dppmAvg4wk = data.avg4Dppm;
  const prevWeekLabel = data.prevWeekLabel;
  const yieldAboveTarget = hasCurrentData && data.latestYieldOverall >= YIELD_TARGET;
  const dppmWithinLimit = hasCurrentData && data.latestDppm <= DPPM_LIMIT;

  return (
    <div style={{ marginTop: first ? 0 : 24 }}>
      <div style={{
        display: 'flex', gap: 20, flexWrap: 'nowrap', alignItems: 'stretch',
      }}
      >
        <div style={{ display: 'flex', gap: 20, flexShrink: 0 }}>
          <MetricsBox
            customer={customer}
            weekBadge={weekBadge}
            hasCurrentData={hasCurrentData}
            latestYieldOverall={data.latestYieldOverall}
            yieldAboveTarget={yieldAboveTarget}
            yieldDelta={yieldDelta}
            prevWeekLabel={prevWeekLabel}
            latestDppm={data.latestDppm}
            dppmWithinLimit={dppmWithinLimit}
            dppmDelta={dppmDelta}
            yieldAvg4wk={yieldAvg4wk}
            dppmAvg4wk={dppmAvg4wk}
            rollup={rollup}
            totalInsp={data.totalInsp}
            totalFailed={data.totalFailed}
            rollupWeekCount={data.rollupWeekCount}
          />
          <DefectsBox t3={data.t3} topOf={data.topOf} defectTrendInfo={data.defectTrendInfo} />
        </div>
        <div style={{
          flex: 1, minWidth: 420, display: 'flex', flexDirection: 'column', gap: 16,
        }}
        >
          <DigestMiniChart
            title="Yield Trend"
            values={data.trendYieldSeries}
            labels={data.trendLabels}
            target={YIELD_TARGET}
            targetColor="#16a34a"
            isYield
            metricLabel="Yield"
            targetLegendLabel={`Target (${YIELD_TARGET}%)`}
          />
          <DigestMiniChart
            title="DPPM Trend"
            values={data.trendDppmSeries}
            labels={data.trendLabels}
            target={DPPM_LIMIT}
            targetColor="#e64545"
            isYield={false}
            metricLabel="DPPM"
            targetLegendLabel={`Limit (${fmtInt(DPPM_LIMIT)})`}
          />
        </div>
      </div>
    </div>
  );
}
