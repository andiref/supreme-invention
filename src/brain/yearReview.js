// ============================================
// yearReview.js — numbers behind the Year in Review tab, for a full year or a
// range of weeks: scorecard, trend, top-defect Pareto (first vs second half),
// customer/model ranking and suggested focus items. Pure functions, no DOM.
//
// A week belongs to the year in its label ("2026-W53" -> 2026). That agrees
// with weekToMonth(), so the 12 monthly rows always add up to the year.
// Production volume is weekly, so a date range always covers whole weeks.
// ============================================

import { calcMetrics, normKey } from './metrics.js';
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

/** The moment a working week closes (the following Monday 07:00). */
export function weekCloses(week) {
  const end = isoWeekStart(week);
  end.setDate(end.getDate() + 7);
  end.setHours(SHIFT_DAY_START_HOUR, 0, 0, 0);
  return end;
}

/** The moment the year's last working week closes. */
export function yearClosesAt(year) {
  return weekCloses(`${year}-W${String(isoWeeksInYear(year)).padStart(2, '0')}`);
}

/**
 * The weeks holding two "YYYY-MM-DD" dates, or null if either date is missing
 * or implausible, or the range is backwards.
 */
export function weeksForDates(fromDate, toDate) {
  const parse = (s) => {
    const m = String(s || '').match(/^(20\d{2})-(\d{2})-(\d{2})$/);
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
  };
  const from = parse(fromDate);
  const to = parse(toDate);
  return from && to && from <= to ? { from: isoWeek(from), to: isoWeek(to) } : null;
}

function weeksBetween(from, to) {
  const list = [];
  const monday = isoWeekStart(from);
  for (let week = from; week <= to; week = isoWeek(monday)) {
    list.push(week);
    monday.setDate(monday.getDate() + 7);
  }
  return list;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const weekShort = (week) => `WW${week.slice(6)}`;
const quarterOf = (week) => {
  const [y, m] = weekToMonth(week).split('-');
  return `${y}-Q${Math.ceil(Number(m) / 3)}`;
};

/**
 * The columns of the trend and tables: 12 months for a year; for a date range
 * weeks (up to 14), then months (up to 18), then quarters.
 */
function bucketsFor(weeks, year) {
  let unit = 'month';
  let keyOf = weekToMonth;
  let keys = year
    ? MONTH_SHORT.map((_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
    : [...new Set(weeks.map(weekToMonth))];
  if (!year && weeks.length <= 14) {
    unit = 'week';
    keyOf = (w) => w;
    keys = weeks;
  } else if (!year && keys.length > 18) {
    unit = 'quarter';
    keyOf = quarterOf;
    keys = [...new Set(weeks.map(quarterOf))];
  }
  const manyYears = new Set(keys.map((k) => k.slice(0, 4))).size > 1;
  const labelOf = (k) => {
    if (unit === 'week') return weekShort(k);
    const name = unit === 'quarter' ? k.slice(5) : MONTH_SHORT[Number(k.slice(5)) - 1];
    return manyYears ? `${name} ${k.slice(2, 4)}` : name;
  };
  return { unit, keyOf, keys, labels: keys.map(labelOf) };
}

function trendWord(h1Rate, h2Rate) {
  if (h1Rate == null || h2Rate == null) return null;
  if (h1Rate === 0) return h2Rate === 0 ? 'same' : 'new';
  const change = (h2Rate - h1Rate) / h1Rate;
  if (Math.abs(change) <= SAME_BAND) return 'same';
  return change < 0 ? 'better' : 'worse';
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
 * @param {MetricRow[]} metrics  matched metrics for the period and customer
 * @param {DefectRow[]} rows     defect rows with production volume
 * @param {string[]} defects     the Pareto's defect names, biggest first
 * @param {object} buckets       result of bucketsFor()
 * @param {Function} isFirst     whether a row falls in the period's first half
 */
function customerDetail(metrics, rows, defects, { keys, keyOf }, isFirst) {
  const totals = (list) => {
    const inspected = sumOf(list, 'totalInsp');
    const failed = sumOf(list, 'totalFailed');
    return { inspected, failed, yieldPct: yieldOf(inspected, failed) };
  };
  const bucketsOf = (list) => keys.map((k) => totals(list.filter((m) => keyOf(m.week) === k)));

  const side = (inspKey, failKey) => {
    const inspected = sumOf(metrics, inspKey);
    const failed = sumOf(metrics, failKey);
    return { inspected, failed, yieldPct: yieldOf(inspected, failed) };
  };

  const bucketInspected = bucketsOf(metrics).map((b) => b.inspected);
  const defectBuckets = defects.map((defect) => {
    const hits = rows.filter((d) => d.defect === defect);
    return {
      defect,
      rates: bucketInspected.map((inspected, i) => per1000(hits.filter((d) => keyOf(d.week) === keys[i]).length, inspected)),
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
    const first = totals(list.filter(isFirst));
    const second = totals(list.filter((m) => !isFirst(m)));
    return {
      model: String(list[0].model || '').trim(),
      ...totals(list),
      topDefect,
      topDefectCount,
      topComp,
      topCompCount,
      trend: trendWord(failRate(first), failRate(second)),
      buckets: bucketsOf(list),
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
    defectBuckets,
    models,
    hotspots,
    worstWeeks,
  };
}

/**
 * Review of one calendar (ISO) year.
 * @param {string} year              e.g. "2026"
 * @param {DefectRow[]} defectRows
 * @param {ProdVolRow[]} prodVolRows
 * @param {{customer?:string}} [opts]  customer group name, or 'ALL'
 * @returns {object|null} null when the year/customer has no matched production data
 */
export function buildYearReview(year, defectRows, prodVolRows, opts) {
  const last = String(isoWeeksInYear(year)).padStart(2, '0');
  return buildReview({ year: String(year), from: `${year}-W01`, to: `${year}-W${last}` }, defectRows, prodVolRows, opts);
}

/** Review of the weeks `from`..`to` inclusive (labels like "2026-W27"). */
export function buildRangeReview(from, to, defectRows, prodVolRows, opts) {
  return buildReview({ year: null, from, to }, defectRows, prodVolRows, opts);
}

function buildReview({ year, from, to }, defectRows, prodVolRows, { customer = 'ALL' } = {}) {
  const wanted = (r) => r.week >= from && r.week <= to
    && (customer === 'ALL' || customerGroupOf(r.customer) === customer);
  const periodProd = prodVolRows.filter(wanted);
  const periodDefects = defectRows.filter(wanted);
  const metrics = calcMetrics(periodDefects, periodProd);
  if (!metrics.length) return null;

  // Only defects that have production volume, so defect counts and yield
  // always describe the same set of boards.
  const prodKeys = new Set(periodProd.map((p) => normKey(p.week, p.customer, p.model)));
  const rows = periodDefects.filter((d) => prodKeys.has(normKey(d.week, d.customer, d.model)));

  const inspected = sumOf(metrics, 'totalInsp');
  const failed = sumOf(metrics, 'totalFailed');
  const weeks = [...new Set(metrics.map((m) => m.week))].sort();

  // A date range may reach past the data on either side; no empty columns.
  const dataWeeks = prodVolRows.map((p) => p.week).sort();
  const first = from > dataWeeks[0] ? from : dataWeeks[0];
  const last = to < dataWeeks[dataWeeks.length - 1] ? to : dataWeeks[dataWeeks.length - 1];
  const bucketing = bucketsFor(year ? [] : weeksBetween(first, last), year);
  const buckets = bucketing.keys.map((key, i) => {
    const own = metrics.filter((m) => bucketing.keyOf(m.week) === key);
    const bucketInspected = sumOf(own, 'totalInsp');
    const bucketFailed = sumOf(own, 'totalFailed');
    const defects = rows.filter((d) => bucketing.keyOf(d.week) === key).length;
    return {
      key,
      label: bucketing.labels[i],
      inspected: bucketInspected,
      failed: bucketFailed,
      yieldPct: yieldOf(bucketInspected, bucketFailed),
      defects,
      rate: per1000(defects, bucketInspected),
    };
  });
  const ranked = buckets.filter((b) => b.yieldPct != null).sort((a, b) => b.yieldPct - a.yieldPct);
  const best = ranked.length > 1 ? ranked[0] : null;
  const worst = ranked.length > 1 ? ranked[ranked.length - 1] : null;

  // A year splits at the end of June; a range splits its data weeks in two.
  const cut = weeks[Math.ceil(weeks.length / 2) - 1];
  const isFirst = year ? (r) => monthNumber(r.week) <= 6 : (r) => r.week <= cut;
  const span = (list) => {
    if (!list.length) return '';
    const ends = [...new Set([list[0], list[list.length - 1]])];
    return ends.map(weekShort).join('–');
  };
  const halves = year
    ? { first: 'H1', second: 'H2', firstSpan: 'January–June', secondSpan: 'July–December' }
    : { first: '1st half', second: '2nd half', firstSpan: span(weeks.filter((w) => w <= cut)), secondSpan: span(weeks.filter((w) => w > cut)) };

  const firstInspected = sumOf(metrics.filter(isFirst), 'totalInsp');
  const secondInspected = inspected - firstInspected;
  const firstRows = rows.filter(isFirst);
  const secondRows = rows.filter((r) => !isFirst(r));
  const firstCounts = new Map(countBy(firstRows, (d) => d.defect));
  const secondCounts = new Map(countBy(secondRows, (d) => d.defect));
  const pareto = countBy(rows, (d) => d.defect).slice(0, 10).map(([defect, count]) => {
    const firstRate = per1000(firstCounts.get(defect) || 0, firstInspected);
    const secondRate = per1000(secondCounts.get(defect) || 0, secondInspected);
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
      firstRate,
      secondRate,
      trend: trendWord(firstRate, secondRate),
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

  // Focus on the second half (the most current problems), or on the whole
  // period when the second half has no records.
  const useSecond = secondRows.length > 0 && secondInspected > 0;
  const focusScope = useSecond ? secondRows : rows;
  const focusBase = useSecond ? secondInspected : inspected;
  const focusPeriod = useSecond ? halves.second : (year ? 'Year' : 'Period');
  const focusOf = (defect) => focusFor(defect, focusScope, focusBase, focusPeriod);

  return {
    year,
    from,
    to,
    unit: bucketing.unit,
    halves,
    inspected,
    failed,
    defects: rows.length,
    yieldPct: yieldOf(inspected, failed),
    rate: per1000(rows.length, inspected),
    weekCount: weeks.length,
    firstWeek: weeks[0],
    lastWeek: weeks[weeks.length - 1],
    weeksInPeriod: weeksBetween(from, to).length,
    closesAt: weekCloses(to),
    unmatchedDefects: periodDefects.length - rows.length,
    // Production rows with no defect record count as 100% yield. That may be
    // true, or it may be a defect file that was never imported.
    zeroDefectCombos: metrics.filter((m) => m.totalDefects === 0 && m.totalInsp > 0).length,
    buckets,
    best,
    worst,
    pareto,
    customers,
    models,
    detail: customer === 'ALL' ? null : customerDetail(metrics, rows, pareto.map((x) => x.defect), bucketing, isFirst),
    focus: countBy(focusScope, (d) => d.defect).slice(0, 3).map(([defect]) => focusOf(defect)),
    /** Recomputes a focus item after the user swaps in a different defect. */
    focusFor: focusOf,
  };
}
