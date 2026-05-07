// static/macro/src/App.jsx
// Macro UI. View mode renders the diagram at the saved height. Edit mode
// shows a toolbar with a Code/Split/Preview toggle, the active panes, a
// vertical splitter for the split ratio, a horizontal splitter for height,
// and Save/Revert actions.
//
// Save persists via the `saveMacroData` resolver into app storage keyed by
// the macro instance's localId. We don't use view.submit here because the
// main view resource isn't submittable — that API only works from a
// Forge config resource (gear-icon dialog).

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { invoke } from '@forge/bridge';
import mermaid from 'mermaid';

const MIN_HEIGHT = 160;
const MAX_HEIGHT = 1600;
const MIN_RATIO = 0.18;
const MAX_RATIO = 0.82;
const DEBOUNCE_MS = 200;

const VIEW_MODES = [
  { id: 'code', label: 'Code' },
  { id: 'split', label: 'Split' },
  { id: 'preview', label: 'Preview' },
];

export default function App({ initialSource, initialHeight, isEditing, localId }) {
  const [source, setSource] = useState(initialSource);
  const [height, setHeight] = useState(initialHeight);
  const [ratio, setRatio] = useState(0.5);
  const [viewMode, setViewMode] = useState('split');
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [lastSavedSource, setLastSavedSource] = useState(initialSource);
  const [lastSavedHeight, setLastSavedHeight] = useState(initialHeight);
  const renderId = useMemo(() => `mmd-${Math.random().toString(36).slice(2)}`, []);

  const isDirty = source !== lastSavedSource || height !== lastSavedHeight;

  const showCode = !isEditing ? false : viewMode !== 'preview';
  const showPreview = !isEditing ? true : viewMode !== 'code';
  const showSplitter = isEditing && viewMode === 'split';

  useEffect(() => {
    if (!showPreview) return;
    const t = setTimeout(() => renderDiagram(source, renderId, setError), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [source, renderId, showPreview]);

  if (!isEditing) {
    return (
      <div className="mmd-view" style={{ height: `${height}px` }}>
        <div id={`${renderId}-host`} className="mmd-host" />
        {error && <div className="mmd-error" role="alert">{error}</div>}
      </div>
    );
  }

  const onSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await invoke('saveMacroData', { source, height, localId });
      setLastSavedSource(source);
      setLastSavedHeight(height);
    } catch (err) {
      setError(err?.message ?? String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mmd-editor">
      <Toolbar viewMode={viewMode} onChange={setViewMode} />

      <div
        className="mmd-pane"
        style={{
          height: `${height}px`,
          gridTemplateColumns: showSplitter
            ? `minmax(0, ${ratio}fr) 8px minmax(0, ${1 - ratio}fr)`
            : 'minmax(0, 1fr)',
        }}
      >
        {showCode && (
          <textarea
            className="mmd-source"
            value={source}
            spellCheck={false}
            onChange={(e) => setSource(e.target.value)}
            placeholder={'flowchart LR\n  A --> B'}
            aria-label="Mermaid source"
          />
        )}
        {showSplitter && <VerticalSplitter onChange={setRatio} />}
        {showPreview && (
          <div className="mmd-preview">
            <div id={`${renderId}-host`} className="mmd-host" />
            {error && <div className="mmd-error" role="alert">{error}</div>}
          </div>
        )}
      </div>

      <HorizontalSplitter height={height} onChange={setHeight} />

      <div className="mmd-actions">
        <button
          type="button"
          className={`mmd-btn ${isDirty ? 'mmd-btn-primary' : 'mmd-btn-saved'}`}
          disabled={saving || !isDirty}
          onClick={onSave}
        >
          {saving ? 'Saving…' : isDirty ? 'Save' : 'Saved ✓'}
        </button>
        <button
          type="button"
          className="mmd-btn"
          disabled={saving || !isDirty}
          onClick={() => {
            setSource(lastSavedSource);
            setHeight(lastSavedHeight);
            setError(null);
          }}
        >
          Revert
        </button>
      </div>
    </div>
  );
}

function Toolbar({ viewMode, onChange }) {
  return (
    <div className="mmd-toolbar">
      <div className="mmd-segment" role="tablist" aria-label="View mode">
        {VIEW_MODES.map((m) => {
          const active = viewMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`mmd-segment-btn${active ? ' is-active' : ''}`}
              onClick={() => onChange(m.id)}
            >
              {m.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function HorizontalSplitter({ height, onChange }) {
  const dragging = useRef(false);
  const startY = useRef(0);
  const startH = useRef(height);

  const onPointerMove = useCallback((e) => {
    if (!dragging.current) return;
    const next = clamp(startH.current + (e.clientY - startY.current), MIN_HEIGHT, MAX_HEIGHT);
    onChange(next);
  }, [onChange]);

  const onPointerUp = useCallback(() => {
    if (!dragging.current) return;
    dragging.current = false;
    document.body.classList.remove('mmd-dragging-ns');
  }, []);

  useEffect(() => {
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [onPointerMove, onPointerUp]);

  return (
    <div
      className="mmd-h-splitter"
      role="separator"
      aria-orientation="horizontal"
      aria-label="Resize height"
      onPointerDown={(e) => {
        dragging.current = true;
        startY.current = e.clientY;
        startH.current = height;
        document.body.classList.add('mmd-dragging-ns');
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
    >
      <div className="mmd-h-splitter-grip" />
    </div>
  );
}

function VerticalSplitter({ onChange }) {
  const dragging = useRef(false);
  const handleRef = useRef(null);

  const onPointerMove = useCallback((e) => {
    if (!dragging.current) return;
    const parent = handleRef.current?.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    if (rect.width <= 0) return;
    const r = (e.clientX - rect.left) / rect.width;
    onChange(clamp(r, MIN_RATIO, MAX_RATIO));
  }, [onChange]);

  const onPointerUp = useCallback(() => {
    if (!dragging.current) return;
    dragging.current = false;
    document.body.classList.remove('mmd-dragging-ew');
  }, []);

  useEffect(() => {
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [onPointerMove, onPointerUp]);

  return (
    <div
      ref={handleRef}
      className="mmd-v-splitter"
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize panes"
      onPointerDown={(e) => {
        dragging.current = true;
        document.body.classList.add('mmd-dragging-ew');
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
    >
      <div className="mmd-v-splitter-grip" />
    </div>
  );
}

const SVG_NS = 'http://www.w3.org/2000/svg';

async function renderDiagram(source, renderId, setError) {
  const host = document.getElementById(`${renderId}-host`);
  if (!host) return;
  try {
    const { svg } = await mermaid.render(`${renderId}-svg`, source);
    host.innerHTML = svg;
    postProcessSvg(host);
    setError(null);
  } catch (e) {
    setError(e?.message ?? String(e));
  }
}

// SVG-level repairs we apply to every diagram mermaid renders:
//   1. Inject a solid white backdrop as the first SVG child. mermaid never
//      emits one, so the diagram is transparent — fine on a white page,
//      ugly on Confluence's dark theme.
//   2. Strip mermaid's gantt section row-banding rectangles. They span
//      the full chart width with `class="section sectionN"`; the embedded
//      <style>'s `opacity: 0.2` rule isn't reliably honored inside the
//      iframe, so they end up as opaque overlays that wash the chart out.
//   3. Recolor gantt task bars by type via direct fill/stroke attributes.
//      The neutral theme renders every bar near-black with black text that
//      overflows on narrow bars; mermaid's themeVariables don't apply
//      reliably inside this iframe either. So we paint each rect based on
//      its `task / done / active / crit / milestone` class and force
//      inside-bar text to white for contrast.
//   4. Rewrite hardcoded `font-family: "Open Sans"` (mermaid's c4 renderer
//      bakes this into every <text> element). Open Sans isn't installed in
//      the Forge iframe, so the browser falls back to a system font with
//      different glyph widths than what mermaid measured against — labels
//      drift right of center. Forcing all text to the configured global
//      font (Trebuchet MS, system-installed) keeps measurement and render
//      in lockstep.

// Most-specific class wins, so check activeCrit / doneCrit before the
// plain crit / active / done buckets. Mermaid suffixes class names with a
// digit (e.g. `done0`, `activeCrit1`), so we allow `\d*` after the keyword.
const GANTT_TASK_COLORS = [
  { match: /\bmilestone\d*\b/,  fill: '#7C3AED', stroke: '#5B21B6' }, // purple
  { match: /\bactiveCrit\d*\b/, fill: '#F97316', stroke: '#C2410C' }, // orange
  { match: /\bdoneCrit\d*\b/,   fill: '#991B1B', stroke: '#7F1D1D' }, // dark red
  { match: /\bcrit\d*\b/,       fill: '#EF4444', stroke: '#B91C1C' }, // red
  { match: /\bactive\d*\b/,     fill: '#3B82F6', stroke: '#1D4ED8' }, // blue
  { match: /\bdone\d*\b/,       fill: '#94A3B8', stroke: '#475569' }, // slate
  { match: /\btask\d*\b/,       fill: '#0EA5E9', stroke: '#0369A1' }, // sky (default)
];

function postProcessSvg(host) {
  const svg = host.querySelector('svg');
  if (!svg) return;

  const bg = document.createElementNS(SVG_NS, 'rect');
  bg.setAttribute('width', '100%');
  bg.setAttribute('height', '100%');
  bg.setAttribute('fill', '#ffffff');
  svg.insertBefore(bg, svg.firstChild);

  svg.querySelectorAll('rect.section').forEach((r) => r.remove());

  const ganttBars = new Map();
  svg.querySelectorAll('rect').forEach((r) => {
    const cls = r.getAttribute('class') || '';
    const hit = GANTT_TASK_COLORS.find((c) => c.match.test(cls));
    if (!hit) return;
    r.setAttribute('fill', hit.fill);
    r.setAttribute('stroke', hit.stroke);
    r.style.fill = hit.fill;
    r.style.stroke = hit.stroke;
    const id = r.getAttribute('id');
    if (id) ganttBars.set(id, r);
  });

  // Mermaid decides inside-vs-outside for task labels using its own font
  // measurement, but the rendered font in this iframe has different glyph
  // widths, so labels it picked as "inside" sometimes overflow the bar.
  // Inside text is white, so the overflowing portion lands on the white
  // backdrop and disappears. Catch this case using mermaid's own measured
  // text width (encoded in the class as `width-N`) and flip the label to
  // outsideRight so the full text is readable in #333 next to the bar.
  svg.querySelectorAll('text').forEach((t) => {
    const cls = t.getAttribute('class') || '';
    if (!/\btaskText\d?\b/.test(cls) || /Outside/.test(cls)) return;

    const id = t.getAttribute('id') || '';
    const widthMatch = /\bwidth-([\d.]+)\b/.exec(cls);
    const bar = id.endsWith('-text') ? ganttBars.get(id.slice(0, -5)) : null;
    const barWidth = bar ? parseFloat(bar.getAttribute('width')) : NaN;
    const barX = bar ? parseFloat(bar.getAttribute('x')) : NaN;
    const textWidth = widthMatch ? parseFloat(widthMatch[1]) : NaN;
    const overflows =
      Number.isFinite(barWidth) &&
      Number.isFinite(textWidth) &&
      textWidth + 8 > barWidth;

    if (overflows) {
      const digit = (cls.match(/\btaskText(\d)\b/) || [, '0'])[1];
      const cleaned = cls.replace(/\btaskText\d?\b/g, '').replace(/\s+/g, ' ').trim();
      t.setAttribute('x', String(barX + barWidth + 5));
      t.setAttribute('class', `${cleaned} taskTextOutsideRight taskTextOutside${digit}`);
      t.setAttribute('text-anchor', 'start');
      t.setAttribute('fill', '#333');
      t.style.fill = '#333';
      t.querySelectorAll('tspan').forEach((s) => {
        s.setAttribute('fill', '#333');
        s.style.fill = '#333';
      });
      return;
    }

    t.setAttribute('fill', '#ffffff');
    t.style.fill = '#ffffff';
    t.querySelectorAll('tspan').forEach((s) => {
      s.setAttribute('fill', '#ffffff');
      s.style.fill = '#ffffff';
    });
  });

  // C4: mermaid's renderer stacks the icon image directly against the
  // title text with zero vertical gap, then leaves a fat (~23px) gap
  // between title and description. Re-flow each entity box's children
  // with consistent ~9px gaps: image-bottom → title → description(s).
  // Boxes without an image keep their title position; only the
  // description moves up to tighten the title→description gap.
  svg.querySelectorAll('g.person-man').forEach((g) => {
    const texts = [...g.querySelectorAll(':scope > text')]
      .map((t) => ({ el: t, y: parseFloat(t.getAttribute('y') || 'NaN') }))
      .filter((t) => Number.isFinite(t.y))
      .sort((a, b) => a.y - b.y);
    if (texts.length < 2) return;

    const titleIdx = texts.findIndex((t) =>
      /font-weight:\s*bold/.test(t.el.getAttribute('style') || ''),
    );
    if (titleIdx < 0) return;

    const GAP = 9;
    const TITLE_SIZE = 16;
    const DESC_SIZE = 14;

    const hasDescription = titleIdx + 1 < texts.length;
    const image = g.querySelector(':scope > image');

    // Only push the title down (away from the icon) when there's a
    // description below to anchor it against. For title-only boxes,
    // mermaid sized the box assuming the title sits high near the icon —
    // shifting it would jam the title against the box bottom border.
    if (image && hasDescription) {
      const imageBottom =
        parseFloat(image.getAttribute('y') || '0') +
        parseFloat(image.getAttribute('height') || '0');
      const titleY = imageBottom + GAP + TITLE_SIZE / 2;
      texts[titleIdx].el.setAttribute('y', String(titleY));
      texts[titleIdx].y = titleY;
    }

    if (hasDescription) {
      const titleY = texts[titleIdx].y;
      const descY = titleY + TITLE_SIZE / 2 + GAP + DESC_SIZE / 2;
      for (let i = titleIdx + 1; i < texts.length; i++) {
        texts[i].el.setAttribute('y', String(descY));
      }
    }
  });

  svg.querySelectorAll('text, tspan').forEach((el) => {
    const fontAttr = el.getAttribute('font-family');
    if (fontAttr && /open sans/i.test(fontAttr)) el.removeAttribute('font-family');
    const style = el.getAttribute('style');
    if (style && /open sans/i.test(style)) {
      el.setAttribute('style', style.replace(/font-family\s*:[^;]*;?/gi, ''));
    }
    if (el.childNodes.length === 1 && el.firstChild.nodeType === Node.TEXT_NODE) {
      const txt = el.firstChild.nodeValue;
      const trimmed = txt.replace(/\s+$/u, '');
      if (trimmed !== txt) el.firstChild.nodeValue = trimmed;
    }
  });
}

function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
