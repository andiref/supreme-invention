import { useMemo, useRef, useState } from 'react';
import {
  calcMetrics, distinctCustomers, distinctCustomerGroups, combinedCustomerGroups,
  reviewYears, buildYearReview, buildRangeReview, weeksForDates, isoWeekStart, formatDate, fmtInt,
} from '../../brain/index.js';
import { Card } from '../common/Kpi.jsx';
import FilterField from '../common/FilterField.jsx';
import YearDigest from '../report/YearDigest.jsx';

const weekLabel = (w) => `WW${String(w).slice(6)}`;
const fmtRate = (v) => (v == null ? '—' : v.toFixed(v > 0 && v < 0.1 ? 3 : 2));
const pad = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayLabel = (d) => d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

/** Monday of a week, or a day `offset` days from it. */
function weekDay(week, offset = 0) {
  const d = isoWeekStart(week);
  d.setDate(d.getDate() + offset);
  return d;
}

function DateField({ label, value, onChange }) {
  return (
    <div className="fl" style={{ flex: 'none', width: 160 }}>
      <div className="fl-lbl">{label}</div>
      {/* the app-wide date input style is larger than the selects beside it */}
      <input type="date" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}
        style={{ padding: '4px 9px', fontSize: 11, height: 28, borderRadius: 4, background: 'var(--yc-input-bg)', border: '1px solid var(--yc-input-border)', color: 'var(--yc-text)', fontFamily: "'Courier New', monospace" }} />
    </div>
  );
}

/** Owner / target edits, kept in this browser only, per year + customer. */
function useFocusEdits(key) {
  const read = () => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(key));
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  };
  const [state, setState] = useState(() => ({ key, edits: read() }));
  // Year or customer changed: load that selection's edits before rendering.
  if (state.key !== key) setState({ key, edits: read() });
  const edits = state.key === key ? state.edits : read();

  const update = (index, patch) => {
    const next = [0, 1, 2].map((i) => (i === index ? { ...edits[i], ...patch } : edits[i] || {}));
    setState({ key, edits: next });
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Storage unavailable: the edit still shows until the tab is closed.
    }
  };
  return [edits, update];
}

/** The suggested focus items with the user's saved defect, target and owner applied. */
function mergeFocus(review, edits) {
  const options = review.pareto.map((p) => p.defect);
  return review.focus.map((suggested, i) => {
    const edit = edits[i] || {};
    const swapped = edit.defect && edit.defect !== suggested.defect && options.includes(edit.defect);
    const item = swapped ? review.focusFor(edit.defect) : suggested;
    // A saved target only applies to the defect it was typed for.
    const target = edit.targetFor === item.defect ? edit.target : (item.target == null ? '' : fmtRate(item.target));
    return { ...item, target, owner: edit.owner || '' };
  });
}

function FocusEditor({ items, options, update }) {
  if (!items.length) return <div style={{ fontSize: 10, color: 'var(--yc-muted)' }}>No defect records, so there is nothing to suggest.</div>;
  return (
    <div className="tbl-wrap">
      <table>
        <thead>
          <tr><th>#</th><th>Focus defect</th><th>Target / 1,000</th><th>Owner</th></tr>
        </thead>
        <tbody>
          {items.map((item, i) => (
            <tr key={i}>
              <td>{i + 1}</td>
              <td style={{ minWidth: 170 }}>
                <select aria-label={`Focus ${i + 1} defect`} value={item.defect} onChange={(e) => update(i, { defect: e.target.value })}>
                  {options.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </td>
              <td style={{ width: 110 }}>
                <input aria-label={`Focus ${i + 1} target`} inputMode="decimal" value={item.target} onChange={(e) => update(i, { defect: item.defect, target: e.target.value, targetFor: item.defect })} />
              </td>
              <td style={{ minWidth: 140 }}>
                <input aria-label={`Focus ${i + 1} owner`} placeholder="Name" value={item.owner} onChange={(e) => update(i, { defect: item.defect, owner: e.target.value })} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Same capture settings as the weekly digest's export. */
async function downloadPng(node, filename) {
  const html2canvas = (await import('html2canvas')).default;
  if (document.fonts?.ready) await document.fonts.ready;
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const width = node.scrollWidth;
  const height = node.scrollHeight;
  // Transparent page in the export only; the cards keep their white background.
  const prevBackground = node.style.background;
  node.style.background = 'transparent';
  let canvas;
  try {
    canvas = await html2canvas(node, {
      scale: 2, backgroundColor: null, useCORS: true, logging: false, width, height, windowWidth: width, windowHeight: height, scrollX: 0, scrollY: 0,
    });
  } finally {
    node.style.background = prevBackground;
  }
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export default function YearReviewView({ defectRows, prodVolRows, showToast }) {
  const metrics = useMemo(() => calcMetrics(defectRows, prodVolRows), [defectRows, prodVolRows]);
  const years = useMemo(() => reviewYears(metrics), [metrics]);
  const [yearPick, setYearPick] = useState('');
  const year = years.includes(yearPick) ? yearPick : years[0];

  const [mode, setMode] = useState('year');
  const [fromPick, setFromPick] = useState(null);
  const [toPick, setToPick] = useState(null);
  const custom = mode === 'custom';

  // Until dates are picked: the last 13 weeks of data.
  const lastWeek = useMemo(() => metrics.reduce((max, m) => (m.week > max ? m.week : max), ''), [metrics]);
  const fromDate = fromPick ?? (lastWeek ? isoDate(weekDay(lastWeek, -12 * 7)) : '');
  const toDate = toPick ?? (lastWeek ? isoDate(weekDay(lastWeek, 6)) : '');
  const range = useMemo(() => (custom ? weeksForDates(fromDate, toDate) : null), [custom, fromDate, toDate]);

  const customerNames = useMemo(
    () => distinctCustomers(metrics.filter((m) => (
      custom ? Boolean(range) && m.week >= range.from && m.week <= range.to : m.week.startsWith(`${year}-`)
    ))),
    [metrics, year, custom, range],
  );
  const groups = useMemo(() => distinctCustomerGroups(customerNames), [customerNames]);
  const [customerPick, setCustomerPick] = useState('ALL');
  const customer = groups.includes(customerPick) ? customerPick : 'ALL';

  const review = useMemo(() => {
    if (custom) return range ? buildRangeReview(range.from, range.to, defectRows, prodVolRows, { customer }) : null;
    return year ? buildYearReview(year, defectRows, prodVolRows, { customer }) : null;
  }, [custom, range, year, customer, defectRows, prodVolRows]);

  const digestRef = useRef(null);
  const [exporting, setExporting] = useState(false);
  const periodId = custom ? `${range?.from}_${range?.to}` : year;
  const [edits, update] = useFocusEdits(`smt-year-focus:${periodId}:${customer}`);

  if (!years.length) {
    return (
      <div id="yc-root">
        <Card><div style={{ fontSize: 12, color: 'var(--yc-muted)' }}>Import Defect Data and Production Volume on the Yield tab first. The yearly review is built from matched weeks.</div></Card>
      </div>
    );
  }

  const preliminary = Boolean(review) && new Date() < review.closesAt;
  const focusItems = review ? mergeFocus(review, edits) : [];
  const title = customer === 'ALL' ? 'All Customers' : customer;
  const combined = combinedCustomerGroups(customerNames);
  const periodDates = range ? `${dayLabel(weekDay(range.from))} – ${dayLabel(weekDay(range.to, 6))}` : '';
  const weekSpan = range ? [...new Set([range.from, range.to])].map(weekLabel).join('–') : '';
  const heading = custom ? `Review ${periodDates} · ${weekSpan}` : `Year in Review ${year}`;
  const focusTitle = custom ? 'NEXT FOCUS' : `${Number(year) + 1} FOCUS`;

  async function handleExport() {
    setExporting(true);
    try {
      const name = custom ? `SMT_Review_${range.from}_to_${range.to}` : `SMT_Year_Review_${year}`;
      await downloadPng(digestRef.current, `${name}_${title.replace(/[^\w-]+/g, '_')}.png`);
      showToast('✓ PNG downloaded');
    } catch (err) {
      showToast(`Export failed: ${err.message}`);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div id="yc-root">
      <Card>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <div className="ct" style={{ marginBottom: 2 }}>📅 {custom ? 'PERIOD REVIEW' : `YEAR IN REVIEW ${year}`}{preliminary ? ' — PRELIMINARY' : ''}</div>
            <div style={{ fontSize: 10, color: 'var(--yc-muted)' }}>Export as one image, in the same style as the weekly digest.</div>
          </div>
          <button className="btn bg" onClick={handleExport} disabled={exporting || !review}>
            {exporting ? 'EXPORTING…' : '🖼 EXPORT PNG'}
          </button>
        </div>
        <div className="fw" style={{ margin: '12px 0 8px' }}>
          <FilterField label="PERIOD" value={mode} onChange={setMode} width={140}
            options={[{ value: 'year', label: 'Full year' }, { value: 'custom', label: 'Custom dates' }]} />
          {custom ? (
            <>
              <DateField label="FROM" value={fromDate} onChange={setFromPick} />
              <DateField label="TO" value={toDate} onChange={setToPick} />
            </>
          ) : <FilterField label="YEAR" value={year} onChange={setYearPick} width={120} options={years} />}
          <FilterField label="CUSTOMER" value={customer} onChange={setCustomerPick} width={220}
            options={[{ value: 'ALL', label: 'All Customers' }, ...groups]} />
        </div>
        {!review ? (
          <div style={{ fontSize: 12, color: '#f59e0b', marginTop: 8 }}>
            {custom && !range ? 'Pick a From date and a To date that is not before it.' : 'No production data in these dates.'}
          </div>
        ) : (
          <>
            <div style={{ fontSize: 10, color: 'var(--yc-muted2)', lineHeight: 1.7 }}>
              {custom && `Dates count as whole weeks, Monday to Sunday: ${periodDates}. `}
              {`Production data in ${review.weekCount} of ${review.weeksInPeriod} weeks (${weekLabel(review.firstWeek)} – ${weekLabel(review.lastWeek)}).`}
              {preliminary && ` This period closes Monday ${formatDate(review.closesAt)} 07:00, so these numbers can still change.`}
              {combined.map((g) => ` ${g.name} = ${g.members.join(' + ')}.`).join('')}
            </div>
            {review.unmatchedDefects > 0 && (
              <div style={{ fontSize: 10, color: '#f59e0b', marginTop: 6 }}>
                ⚠ {fmtInt(review.unmatchedDefects)} defect record(s) have no matching Production Volume and are left out. See Data Health.
              </div>
            )}
            {review.zeroDefectCombos > 0 && (
              <div style={{ fontSize: 10, color: '#f59e0b', marginTop: 4 }}>
                ⚠ {fmtInt(review.zeroDefectCombos)} week/model row(s) have production but no defect record, counted as 100% yield. Check no defect file is missing.
              </div>
            )}
            <div style={{ marginTop: 12, maxHeight: 700, overflow: 'auto', border: '1px solid var(--yc-border)', borderRadius: 8 }}>
              <YearDigest ref={digestRef} review={review} title={title} heading={heading} preliminary={preliminary} focusItems={focusItems} />
            </div>
          </>
        )}
      </Card>

      {review && (
        <Card title={`🎯 EDIT ${focusTitle}`}>
          <div style={{ fontSize: 10, color: 'var(--yc-muted)', marginBottom: 8 }}>
            Changes show in the image above. The starting target is a placeholder 30% cut, so set your own. Saved in this browser only, per period and customer.
          </div>
          <FocusEditor items={focusItems} options={review.pareto.map((p) => p.defect)} update={update} />
        </Card>
      )}
    </div>
  );
}
