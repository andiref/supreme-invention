// ============================================
// yearReview.js — numbers behind the Year in Review tab: scorecard, monthly
// trend, top-defect Pareto (H1 vs H2), customer/model ranking and suggested
// focus items. Pure functions, no DOM.
//
// A week belongs to the year in its label ("2026-W53" -> 2026). That agrees
// with weekToMonth(), so the 12 monthly rows always add up to the year.
// ============================================

import { calcMetrics, monthlySummary, normKey } from './metrics.js';
import { isoWeek, isoWeekStart, weekToMonth, SHIFT_DAY_START_HOUR } from './datetime.js';
import { customerGroupOf } from './customerGroups.js';

/** Relative H1 -> H2 change (either way) that still counts as "about the same". */
export const SAME_BAND = 0.1;

/** Suggested focus target: this fraction of the baseline rate (a 30% cut). */
export const FOCUS_TARGET_FACTOR = 0.7;

const yearOfWeek = (week) => String(week || '').slice(0, 4);
const monthNumber = (week) => Number(String(weekToMonth(week) || '').slice(5, 7));
const sumOf = (rows, key) => rows.reduce((s, r) => s + r[key], 0);
/** Defect records per 1,000 inspected, or null when nothing was inspected. */
const per1000 = (count, inspected) => (inspected > 0 ? (count / inspected) * 1000 : null);
const yieldOf = (inspected, failed) => (inspected > 0 ? ((inspected - failed) / inspected) * 100 : null);

function countBy(rows, keyFn) {
  const counts = new Map();
  rows.forEach((r) => {
    const k = keyFn(r);
    counts.set(k, (counts.get(k) || 0) + 1);
  });
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

/** Years that have matched production data, newest first. */
export function reviewYears(metrics) {
  return [...new Set(metrics.map((m) => yearOfWeek(m.week)))]
    .filter((y) => /^\d{4}$/.test(y))
    .sort()
    .reverse();
}

/** Number of ISO weeks in a year (52 or 53). Dec 28 is always in the last one. */
export function isoWeeksInYear(year) {
  return Number(isoWeek(new Date(Number(year), 11, 28)).slice(6));
}

/** The moment the year's last working week closes (Monday 07:00). */
export function yearClosesAt(year) {
  const lastWeek = isoWeeksInYear(year);
  const end = isoWeekStart(`${year}-W${String(lastWeek).padStart(2, '0')}`);
  end.setDate(end.getDate() + 7);
  end.setHours(SHIFT_DAY_START_HOUR, 0, 0, 0);
  return end;
}

function trendWord(h1Rate, h2Rate) {
  if (h1Rate == null || h2Rate == null) return null;
  if (h1Rate === 0) return h2Rate === 0 ? 'same' : 'new';
  const change = (h2Rate - h1Rate) / h1Rate;
  if (Math.abs(change) <= SAME_BAND) return 'same';
  return change < 0 ? 'better' : 'worse';
}

/**
 * Up to three suggested focus items: the biggest defects of the second half
 * (the most current problems), or of the whole year if H2 has no records.
 * The rate and model describe that same period.
 */
function suggestFocus(rows, h2Rows, inspected, h2Inspected) {
  const useH2 = h2Rows.length > 0 && h2Inspected > 0;
  const scope = useH2 ? h2Rows : rows;
  const base = useH2 ? h2Inspected : inspected;
  return countBy(scope, (d) => d.defect).slice(0, 3).map(([defect]) => (
    focusFor(defect, scope, base, useH2 ? 'H2' : 'Year')
  ));
}

function focusFor(defect, scope, inspected, period) {
  const hits = scope.filter((d) => d.defect === defect);
  const top = countBy(hits, (d) => JSON.stringify([d.model, d.comp]))[0];
  const [model, comp] = top ? JSON.parse(top[0]) : ['', ''];
  const rate = per1000(hits.length, inspected);
  return {
    defect,
    period,
    count: hits.length,
    rate,
    target: rate == null ? null : rate * FOCUS_TARGET_FACTOR,
    model,
    comp,
    modelCount: top ? top[1] : 0,
  };
}

const topName = (rows, keyFn) => countBy(rows, keyFn)[0] || ['', 0];

/**
 * The extra breakdowns shown on a single customer's page.
 * @param {MetricRow[]} metrics  matched metrics for the year and customer
 * @param {DefectRow[]} rows     defect rows with production volume
 * @param {string[]} defects     the Pareto's defect names, biggest first
 */
function customerDetail(metrics, rows, defects) {
  const isH1 = (r) => monthNumber(r.week) <= 6;
  const totals = (list) => {
    const inspected = sumOf(list, 'totalInsp');
    const failed = sumOf(list, 'totalFailed');
    return { inspected, failed, yieldPct: yieldOf(inspected, failed) };
  };
  const monthsOf = (list) => Array.from({ length: 12 }, (_, i) => totals(list.filter((m) => monthNumber(m.week) === i + 1)));

  const side = (inspKey, failKey) => {
    const inspected = sumOf(metrics, inspKey);
    const failed = sumOf(metrics, failKey);
    return { inspected, failed, yieldPct: yieldOf(inspected, failed) };
  };

  const monthInspected = monthsOf(metrics).map((m) => m.inspected);
  const defectMonths = defects.map((defect) => {
    const hits = rows.filter((d) => d.defect === defect);
    return {
      defect,
      rates: monthInspected.map((inspected, i) => per1000(hits.filter((d) => monthNumber(d.week) === i + 1).length, inspected)),
    };
  });

  const modelKey = (r) => String(r.model || '').trim().toLowerCase();
  const groups = new Map();
  metrics.forEach((m) => {
    const k = modelKey(m);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(m);
  });
  const failRate = (t) => (t.inspected > 0 ? t.failed / t.inspected : null);
  const models = [...groups.entries()].map(([k, list]) => {
    const own = rows.filter((d) => modelKey(d) === k);
    const [topDefect, topDefectCount] = topName(own, (d) => d.defect);
    const [topComp, topCompCount] = topName(own, (d) => d.comp);
    const h1 = totals(list.filter(isH1));
    const h2 = totals(list.filter((m) => !isH1(m)));
    return {
      model: String(list[0].model || '').trim(),
      ...totals(list),
      topDefect,
      topDefectCount,
      topComp,
      topCompCount,
      trend: trendWord(failRate(h1), failRate(h2)),
      months: monthsOf(list),
    };
  }).sort((a, b) => b.failed - a.failed || b.inspected - a.inspected);

  // A reference designator only means something within one model.
  const hotspots = countBy(rows, (d) => JSON.stringify([modelKey(d), d.comp])).slice(0, 10).map(([key, count]) => {
    const [model, comp] = JSON.parse(key);
    const hits = rows.filter((d) => modelKey(d) === model && d.comp === comp);
    const [topDefect, topDefectCount] = topName(hits, (d) => d.defect);
    return {
      model: String(hits[0].model || '').trim(),
      comp,
      count,
      share: (count / rows.length) * 100,
      topDefect,
      topDefectCount,
    };
  });

  const worstWeeks = [...new Set(metrics.map((m) => m.week))]
    .map((week) => ({ week, ...totals(metrics.filter((m) => m.week === week)) }))
    .filter((w) => w.failed > 0)
    .sort((a, b) => a.yieldPct - b.yieldPct)
    .slice(0, 5)
    .map((w) => {
      const own = rows.filter((d) => d.week === w.week);
      return { ...w, topDefect: topName(own, (d) => d.defect)[0], topModel: topName(own, (d) => d.model)[0] };
    });

  return {
    sides: { top: side('inspTOP', 'failedTOP'), bot: side('inspBOT', 'failedBOT') },
    defectMonths,
    models,
    hotspots,
    worstWeeks,
  };
}

/**
 * @param {string} year              e.g. "2026"
 * @param {DefectRow[]} defectRows
 * @param {ProdVolRow[]} prodVolRows
 * @param {{customer?:string}} [opts]  customer group name, or 'ALL'
 * @returns {object|null} null when the year/customer has no matched production data
 */
export function buildYearReview(year, defectRows, prodVolRows, { customer = 'ALL' } = {}) {
  const wanted = (r) => yearOfWeek(r.week) === String(year)
    && (customer === 'ALL' || customerGroupOf(r.customer) === customer);
  const yearProd = prodVolRows.filter(wanted);
  const yearDefects = defectRows.filter(wanted);
  const metrics = calcMetrics(yearDefects, yearProd);
  if (!metrics.length) return null;

  // Only defects that have production volume, so defect counts and yield
  // always describe the same set of boards.
  const prodKeys = new Set(yearProd.map((p) => normKey(p.week, p.customer, p.model)));
  const rows = yearDefects.filter((d) => prodKeys.has(normKey(d.week, d.customer, d.model)));

  const inspected = sumOf(metrics, 'totalInsp');
  const failed = sumOf(metrics, 'totalFailed');
  const weeks = [...new Set(metrics.map((m) => m.week))].sort();

  const byMonth = new Map(monthlySummary(metrics).map((m) => [Number(m.month.slice(5, 7)), m]));
  const defectsByMonth = new Map(countBy(rows, (d) => monthNumber(d.week)));
  const months = Array.from({ length: 12 }, (_, i) => {
    const m = byMonth.get(i + 1);
    if (!m) return { month: i + 1, inspected: 0, failed: 0, yieldPct: null, defects: 0, rate: null };
    const defects = defectsByMonth.get(i + 1) || 0;
    return {
      month: i + 1,
      inspected: m.totalInsp,
      failed: m.totalFailed,
      yieldPct: yieldOf(m.totalInsp, m.totalFailed),
      defects,
      rate: per1000(defects, m.totalInsp),
    };
  });
  const ranked = months.filter((m) => m.yieldPct != null).sort((a, b) => b.yieldPct - a.yieldPct);
  const bestMonth = ranked.length > 1 ? ranked[0] : null;
  const worstMonth = ranked.length > 1 ? ranked[ranked.length - 1] : null;

  const isH1 = (r) => monthNumber(r.week) <= 6;
  const h1Inspected = sumOf(metrics.filter(isH1), 'totalInsp');
  const h2Inspected = inspected - h1Inspected;
  const h1Rows = rows.filter(isH1);
  const h2Rows = rows.filter((r) => !isH1(r));
  const h1Counts = new Map(countBy(h1Rows, (d) => d.defect));
  const h2Counts = new Map(countBy(h2Rows, (d) => d.defect));
  const pareto = countBy(rows, (d) => d.defect).slice(0, 10).map(([defect, count]) => {
    const h1Rate = per1000(h1Counts.get(defect) || 0, h1Inspected);
    const h2Rate = per1000(h2Counts.get(defect) || 0, h2Inspected);
    const hits = rows.filter((d) => d.defect === defect);
    const [topModel, topModelCount] = countBy(hits, (d) => d.model)[0];
    const [topComp, topCompCount] = countBy(hits, (d) => d.comp)[0];
    return {
      topModel,
      topModelCount,
      topComp,
      topCompCount,
      defect,
      count,
      share: rows.length ? (count / rows.length) * 100 : 0,
      h1Rate,
      h2Rate,
      trend: trendWord(h1Rate, h2Rate),
    };
  });

  function ranking(keyOfMetric, describe) {
    const groups = new Map();
    metrics.forEach((m) => {
      const k = keyOfMetric(m);
      if (!groups.has(k)) groups.set(k, { ...describe(m), inspected: 0, failed: 0 });
      const g = groups.get(k);
      g.inspected += m.totalInsp;
      g.failed += m.totalFailed;
    });
    const defectsOf = new Map();
    rows.forEach((d) => {
      const k = keyOfMetric(d);
      if (!defectsOf.has(k)) defectsOf.set(k, []);
      defectsOf.get(k).push(d);
    });
    return [...groups.entries()].map(([k, g]) => {
      const own = defectsOf.get(k) || [];
      const top = countBy(own, (d) => d.defect)[0];
      return {
        ...g,
        yieldPct: yieldOf(g.inspected, g.failed),
        rate: per1000(own.length, g.inspected),
        share: failed ? (g.failed / failed) * 100 : 0,
        topDefect: top ? top[0] : '',
        topDefectCount: top ? top[1] : 0,
      };
    }).sort((a, b) => b.failed - a.failed || b.inspected - a.inspected);
  }
  const groupName = (r) => customerGroupOf(r.customer);
  const modelName = (r) => String(r.model || '').trim();
  const customers = ranking(groupName, (m) => ({ customer: groupName(m) }));
  const models = ranking(
    (r) => JSON.stringify([groupName(r), modelName(r).toLowerCase()]),
    (m) => ({ customer: groupName(m), model: modelName(m) }),
  );

  return {
    year: String(year),
    inspected,
    failed,
    defects: rows.length,
    yieldPct: yieldOf(inspected, failed),
    rate: per1000(rows.length, inspected),
    weekCount: weeks.length,
    firstWeek: weeks[0],
    lastWeek: weeks[weeks.length - 1],
    weeksInYear: isoWeeksInYear(year),
    closesAt: yearClosesAt(year),
    unmatchedDefects: yearDefects.length - rows.length,
    // Production rows with no defect record count as 100% yield. That may be
    // true, or it may be a defect file that was never imported.
    zeroDefectCombos: metrics.filter((m) => m.totalDefects === 0 && m.totalInsp > 0).length,
    months,
    bestMonth,
    worstMonth,
    pareto,
    customers,
    models,
    detail: customer === 'ALL' ? null : customerDetail(metrics, rows, pareto.map((x) => x.defect)),
    focus: suggestFocus(rows, h2Rows, inspected, h2Inspected),
    /** Recomputes a focus item after the user swaps in a different defect. */
    focusFor: (defect) => {
      const useH2 = h2Rows.length > 0 && h2Inspected > 0;
      return focusFor(defect, useH2 ? h2Rows : rows, useH2 ? h2Inspected : inspected, useH2 ? 'H2' : 'Year');
    },
  };
}
