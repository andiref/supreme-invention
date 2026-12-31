import assert from 'node:assert/strict';
import { buildDefectRow } from '../src/brain/defectRow.js';
import {
  buildYearReview, reviewYears, isoWeeksInYear, yearClosesAt,
} from '../src/brain/yearReview.js';
import { calcMetrics } from '../src/brain/metrics.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
const defect = (date, customer, model, sn, name, comp = 'U1') => buildDefectRow(`${date} 10:00:00`, customer, model, sn, 'TOP', comp, name);
const prod = (week, customer, model, inspTOP) => ({ week, customer, model, inspTOP, inspBOT: 0 });

// 2026 has 53 ISO weeks; its last working week closes Mon 4 Jan 2027 07:00.
assert.equal(isoWeeksInYear(2026), 53);
assert.equal(isoWeeksInYear(2025), 52);
assert.equal(yearClosesAt(2026).getTime(), new Date(2027, 0, 4, 7).getTime());

const prodVol = [
  prod('2026-W02', 'CASCO-1', 'M1', 1000), // January
  prod('2026-W30', 'CASCO-2', 'M2', 2000), // July
  prod('2026-W30', 'OTHER', 'M3', 1000),
  prod('2026-W53', 'OTHER', 'M3', 500), // December, no defects
  prod('2025-W10', 'OTHER', 'M3', 9999),
];
const defects = [
  defect('01/06/2026', 'CASCO-1', 'M1', 'a', 'Bridge'),
  defect('01/06/2026', 'CASCO-1', 'M1', 'a', 'Bridge', 'U2'), // same board twice
  defect('01/06/2026', 'CASCO-1', 'M1', 'b', 'Missing'),
  defect('07/21/2026', 'CASCO-2', 'M2', 'c', 'Bridge'),
  defect('07/21/2026', 'CASCO-2', 'M2', 'd', 'Bridge'),
  defect('07/21/2026', 'CASCO-2', 'M2', 'e', 'Bridge'),
  defect('07/21/2026', 'OTHER', 'M3', 'f', 'Skew'),
  defect('07/21/2026', 'OTHER', 'NOPV', 'g', 'Skew'), // no production volume
];

assert.deepEqual(reviewYears(calcMetrics(defects, prodVol)), ['2026', '2025']);

const r = buildYearReview('2026', defects, prodVol);
assert.equal(r.inspected, 4500);
assert.equal(r.failed, 6); // unique serial+side
assert.equal(r.defects, 7); // records with production volume
assert.equal(r.unmatchedDefects, 1);
assert.equal(r.zeroDefectCombos, 1);
near(r.yieldPct, ((4500 - 6) / 4500) * 100);

// Months add up to the year, W53 lands in December.
assert.equal(r.months.length, 12);
assert.equal(r.months.reduce((s, m) => s + m.inspected, 0), r.inspected);
assert.equal(r.months.reduce((s, m) => s + m.defects, 0), r.defects);
assert.equal(r.months[11].inspected, 500);
assert.equal(r.months[1].yieldPct, null);
assert.equal(r.bestMonth.month, 12);
assert.equal(r.worstMonth.month, 1);

// Pareto: rates are per 1,000 inspected in each half (H1 1000, H2 3500).
const bridge = r.pareto[0];
assert.equal(bridge.defect, 'Bridge');
assert.equal(bridge.count, 5);
near(bridge.h1Rate, 2);
near(bridge.h2Rate, (3 / 3500) * 1000);
assert.equal(bridge.trend, 'better');
assert.deepEqual([bridge.topModel, bridge.topModelCount, bridge.topComp, bridge.topCompCount], ['M2', 3, 'U1', 4]);
assert.equal(r.pareto.find((p) => p.defect === 'Skew').trend, 'new');

// CASCO-1 + CASCO-2 are one customer, ranked by failed.
assert.equal(r.customers[0].customer, 'CASCO');
assert.equal(r.customers[0].inspected, 3000);
assert.equal(r.customers[0].failed, 5);
assert.equal(r.customers[0].topDefect, 'Bridge');
assert.equal(r.models[0].model, 'M2');
assert.equal(r.models[0].failed, 3);

// Focus items come from H2.
assert.equal(r.focus[0].defect, 'Bridge');
assert.equal(r.focus[0].period, 'H2');
assert.equal(r.focus[0].model, 'M2');
near(r.focus[0].target, (3 / 3500) * 1000 * 0.7);
assert.equal(r.focusFor('Missing').count, 0);

// Customer filter, single-half data and empty years.
const other = buildYearReview('2026', defects, prodVol, { customer: 'OTHER' });
assert.equal(other.inspected, 1500);
assert.equal(other.customers.length, 1);
assert.equal(other.pareto[0].trend, null); // no H1 production to compare with
assert.equal(buildYearReview('2024', defects, prodVol), null);

// Single-customer detail.
assert.equal(r.detail, null);
const casco = buildYearReview('2026', defects, prodVol, { customer: 'CASCO' }).detail;
assert.deepEqual(casco.models.map((m) => m.model), ['M2', 'M1']);
assert.equal(casco.models[1].failed, 2);
assert.equal(casco.models[1].months[0].inspected, 1000);
assert.equal(casco.models[1].months[6].yieldPct, null);
assert.equal(casco.sides.top.failed, 5);
assert.equal(casco.sides.bot.yieldPct, null);
near(casco.defectMonths[0].rates[0], 2);
near(casco.defectMonths[0].rates[6], 1.5);
assert.equal(casco.defectMonths[0].rates[1], null);
assert.deepEqual([casco.hotspots[0].model, casco.hotspots[0].comp, casco.hotspots[0].count], ['M2', 'U1', 3]);
assert.equal(casco.worstWeeks[0].week, '2026-W02'); // 2/1000 is worse than 3/2000
assert.equal(casco.worstWeeks[0].topDefect, 'Bridge');

console.log('year review calculation tests: PASS');
