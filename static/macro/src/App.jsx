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

// Two SVG-level repairs we apply to every diagram mermaid renders:
//   1. Inject a solid white backdrop as the first SVG child. mermaid never
//      emits one, so the diagram is transparent — fine on a white page,
//      ugly on Confluence's dark theme. CSS-level background on the host
//      doesn't always win against iframe theming, so we put it inside the
//      SVG where it's part of the rendered output.
//   2. Strip mermaid's gantt section row-banding rectangles. They span
//      the full chart width with `class="section sectionN"`; the embedded
//      <style>'s `opacity: 0.2` rule isn't reliably honored inside the
//      iframe, so they end up as opaque overlays that wash the chart out.
//      The chart reads cleaner without them.
function postProcessSvg(host) {
  const svg = host.querySelector('svg');
  if (!svg) return;

  const bg = document.createElementNS(SVG_NS, 'rect');
  bg.setAttribute('width', '100%');
  bg.setAttribute('height', '100%');
  bg.setAttribute('fill', '#ffffff');
  svg.insertBefore(bg, svg.firstChild);

  svg.querySelectorAll('rect.section').forEach((r) => r.remove());
}

function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
