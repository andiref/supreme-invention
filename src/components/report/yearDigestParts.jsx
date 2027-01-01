// Shared styling for the Year in Review digest.
import { YIELD_TARGET } from '../../brain/index.js';

/** Wording for the review's column size. */
export const UNIT = {
  week: { one: 'Week', adjective: 'Weekly' },
  month: { one: 'Month', adjective: 'Monthly' },
  quarter: { one: 'Quarter', adjective: 'Quarterly' },
};

// Same fixed light "email document" palette as the weekly digest. Laid out
// with plain divs: the app's #yc-root table styles would otherwise leak in.
export const NAVY = '#102a56';
export const MUTED = '#71819b';
export const LINE = '#e7edf5';
export const GREEN = '#16a34a';
export const RED = '#dc2626';
export const box = { border: '1px solid #dbe3ef', borderRadius: 12, background: '#ffffff', padding: '20px 22px' };
export const TREND_PILL = {
  better: { text: 'BETTER ↓', tone: 'green' },
  worse: { text: 'WORSE ↑', tone: 'red' },
  same: { text: 'ABOUT SAME →', tone: 'amber' },
  new: { text: 'NEW', tone: 'orange' },
};

export const fmtRate = (v) => (v == null ? '—' : v.toFixed(v > 0 && v < 0.1 ? 3 : 2));
export const dppmOf = (failed, inspected) => (inspected ? (failed / inspected) * 1e6 : null);
export const yieldColor = (v) => (v == null ? MUTED : v >= YIELD_TARGET ? GREEN : RED);

export function Title({ children, sub }) {
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ fontSize: 19, fontWeight: 800, color: NAVY }}>{children}</div>
      {sub && <div style={{ fontSize: 12, color: MUTED, marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

/** One flex row of a table; `cols` are [content, flex, align, style]. */
export function Row({ cols, head = false }) {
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
