import { useMemo, useRef, useState } from 'react';
import {
  calcMetrics, distinctCustomers, distinctCustomerGroups, combinedCustomerGroups,
  reviewYears, buildYearReview, formatDate, fmtInt,
} from '../../brain/index.js';
import { Card } from '../common/Kpi.jsx';
import FilterField from '../common/FilterField.jsx';
import YearDigest from '../report/YearDigest.jsx';

const weekLabel = (w) => `WW${String(w).slice(6)}`;
const fmtRate = (v) => (v == null ? '—' : v.toFixed(v > 0 && v < 0.1 ? 3 : 2));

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

  const customerNames = useMemo(
    () => distinctCustomers(metrics.filter((m) => m.week.startsWith(`${year}-`))),
    [metrics, year],
  );
  const groups = useMemo(() => distinctCustomerGroups(customerNames), [customerNames]);
  const [customerPick, setCustomerPick] = useState('ALL');
  const customer = groups.includes(customerPick) ? customerPick : 'ALL';

  const review = useMemo(
    () => (year ? buildYearReview(year, defectRows, prodVolRows, { customer }) : null),
    [year, customer, defectRows, prodVolRows],
  );

  const digestRef = useRef(null);
  const [exporting, setExporting] = useState(false);
  const [edits, update] = useFocusEdits(`smt-year-focus:${year}:${customer}`);

  if (!review) {
    return (
      <div id="yc-root">
        <Card><div style={{ fontSize: 12, color: 'var(--yc-muted)' }}>Import Defect Data and Production Volume on the Yield tab first. The yearly review is built from matched weeks.</div></Card>
      </div>
    );
  }

  const preliminary = new Date() < review.closesAt;
  const focusItems = mergeFocus(review, edits);
  const title = customer === 'ALL' ? 'All Customers' : customer;
  const combined = combinedCustomerGroups(customerNames);

  async function handleExport() {
    setExporting(true);
    try {
      await downloadPng(digestRef.current, `SMT_Year_Review_${review.year}_${title.replace(/[^\w-]+/g, '_')}.png`);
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
            <div className="ct" style={{ marginBottom: 2 }}>📅 YEAR IN REVIEW {review.year}{preliminary ? ' — PRELIMINARY' : ''}</div>
            <div style={{ fontSize: 10, color: 'var(--yc-muted)' }}>Export as one image, in the same style as the weekly digest.</div>
          </div>
          <button className="btn bg" onClick={handleExport} disabled={exporting}>
            {exporting ? 'EXPORTING…' : '🖼 EXPORT YEAR PNG'}
          </button>
        </div>
        <div className="fw" style={{ margin: '12px 0 8px' }}>
          <FilterField label="YEAR" value={year} onChange={setYearPick} width={120} options={years} />
          <FilterField label="CUSTOMER" value={customer} onChange={setCustomerPick} width={220}
            options={[{ value: 'ALL', label: 'All Customers' }, ...groups]} />
        </div>
        <div style={{ fontSize: 10, color: 'var(--yc-muted2)', lineHeight: 1.7 }}>
          {`Production data in ${review.weekCount} of ${review.weeksInYear} weeks (${weekLabel(review.firstWeek)} – ${weekLabel(review.lastWeek)}).`}
          {preliminary && ` ${review.year} closes Monday ${formatDate(review.closesAt)} 07:00, so these numbers can still change.`}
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
          <YearDigest ref={digestRef} review={review} title={title} preliminary={preliminary} focusItems={focusItems} />
        </div>
      </Card>

      <Card title={`🎯 EDIT ${Number(review.year) + 1} FOCUS`}>
        <div style={{ fontSize: 10, color: 'var(--yc-muted)', marginBottom: 8 }}>
          Changes show in the image above. The starting target is a placeholder 30% cut, so set your own. Saved in this browser only.
        </div>
        <FocusEditor items={focusItems} options={review.pareto.map((p) => p.defect)} update={update} />
      </Card>
    </div>
  );
}
