// Extra sections for a single customer's Year in Review, in the digest look.
import { fmtInt, YIELD_TARGET } from '../../brain/index.js';
import { Pill } from './DigestCard.jsx';
import {
  MONTHS, NAVY, MUTED, box, TREND_PILL, Title, Row, fmtRate, dppmOf, yieldColor,
} from './yearDigestParts.jsx';

const MODEL_LIMIT = 20;
const pct = (v) => (v == null ? '—' : `${v.toFixed(2)}%`);
const named = (name, count) => (name ? `${name} (${count})` : '—');

function DefectHeatmap({ defectMonths }) {
  const max = Math.max(0, ...defectMonths.flatMap((d) => d.rates.map((v) => v || 0)));
  return (
    <div style={box}>
      <Title sub="Defects per 1,000 inspected. Darker red means a higher rate.">Defects by Month</Title>
      <Row head cols={[['Defect', 2.2, 'left'], ...MONTHS.map((m) => [m, 1, 'center'])]} />
      {defectMonths.map(({ defect, rates }) => (
        <Row
          key={defect}
          cols={[
            [defect, 2.2, 'left', { fontWeight: 800, color: NAVY }],
            ...rates.map((v) => [
              v == null ? '—' : fmtRate(v), 1, 'center',
              { background: v ? `rgba(220, 38, 38, ${(0.08 + 0.42 * (v / max)).toFixed(2)})` : 'transparent', borderRadius: 4, padding: '3px 0' },
            ]),
          ]}
        />
      ))}
    </div>
  );
}

function ModelDetail({ models }) {
  const shown = models.slice(0, MODEL_LIMIT);
  const count = models.length > MODEL_LIMIT ? `Top ${MODEL_LIMIT} of ${models.length} models` : `All ${models.length} model(s)`;
  return (
    <>
      <div style={box}>
        <Title sub={`${count}, ranked by failed quantity. H1 → H2 compares the failed rate.`}>Model Detail</Title>
        <Row head cols={[['Model', 2.2, 'left'], ['Inspected', 1.1], ['Failed', 0.8], ['Yield', 1], ['DPPM', 0.9], ['H1 → H2', 1.6], ['Top Defect', 2.4, 'left'], ['Top Component', 1.6, 'left']]} />
        {shown.map((m) => (
          <Row
            key={m.model}
            cols={[
              [m.model, 2.2, 'left', { fontWeight: 800, color: NAVY }],
              [fmtInt(m.inspected), 1.1],
              [fmtInt(m.failed), 0.8],
              [pct(m.yieldPct), 1, 'right', { fontWeight: 800, color: yieldColor(m.yieldPct) }],
              [fmtInt(dppmOf(m.failed, m.inspected)), 0.9],
              [TREND_PILL[m.trend] ? <Pill {...TREND_PILL[m.trend]} /> : '—', 1.6],
              [named(m.topDefect, m.topDefectCount), 2.4, 'left'],
              [named(m.topComp, m.topCompCount), 1.6, 'left'],
            ]}
          />
        ))}
      </div>
      <div style={box}>
        <Title sub={`Yield per month. Red is below the ${YIELD_TARGET}% target, a dash means not built.`}>Model Yield by Month</Title>
        <Row head cols={[['Model', 2.2, 'left'], ...MONTHS.map((m) => [m, 1])]} />
        {shown.map((m) => (
          <Row
            key={m.model}
            cols={[
              [m.model, 2.2, 'left', { fontWeight: 800, color: NAVY }],
              ...m.months.map((x) => [pct(x.yieldPct), 1, 'right', { color: yieldColor(x.yieldPct) }]),
            ]}
          />
        ))}
      </div>
    </>
  );
}

function HotspotsAndWeeks({ hotspots, worstWeeks }) {
  return (
    <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start' }}>
      <div style={{ ...box, flex: 1.2, minWidth: 0 }}>
        <Title sub="Top 10 component positions by defect records">Component Hot Spots</Title>
        <Row head cols={[['#', 0.4, 'left'], ['Component', 1.2, 'left'], ['Model', 2, 'left'], ['Records', 1], ['Share', 0.9], ['Main Defect', 2.4, 'left']]} />
        {hotspots.map((h, i) => (
          <Row
            key={`${h.model}|${h.comp}`}
            cols={[
              [i + 1, 0.4, 'left', { color: MUTED }],
              [h.comp || '—', 1.2, 'left', { fontWeight: 800, color: NAVY }],
              [h.model, 2, 'left'],
              [fmtInt(h.count), 1],
              [`${h.share.toFixed(1)}%`, 0.9],
              [named(h.topDefect, h.topDefectCount), 2.4, 'left'],
            ]}
          />
        ))}
      </div>
      <div style={{ ...box, flex: 1, minWidth: 0 }}>
        <Title sub="The 5 weeks with the lowest yield">Worst Weeks</Title>
        <Row head cols={[['Week', 0.9, 'left'], ['Inspected', 1.2], ['Failed', 0.9], ['Yield', 1], ['Main Defect', 2, 'left'], ['Main Model', 1.6, 'left']]} />
        {worstWeeks.map((w) => (
          <Row
            key={w.week}
            cols={[
              [`WW${w.week.slice(6)}`, 0.9, 'left', { fontWeight: 800, color: NAVY }],
              [fmtInt(w.inspected), 1.2],
              [fmtInt(w.failed), 0.9],
              [pct(w.yieldPct), 1, 'right', { fontWeight: 800, color: yieldColor(w.yieldPct) }],
              [w.topDefect || '—', 2, 'left'],
              [w.topModel || '—', 1.6, 'left'],
            ]}
          />
        ))}
      </div>
    </div>
  );
}

export default function YearCustomerDetail({ detail }) {
  return (
    <>
      {detail.defectMonths.length > 0 && <DefectHeatmap defectMonths={detail.defectMonths} />}
      <ModelDetail models={detail.models} />
      <HotspotsAndWeeks hotspots={detail.hotspots} worstWeeks={detail.worstWeeks} />
    </>
  );
}
