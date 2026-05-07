// static/macro/src/index.jsx
// Custom UI entry point. Reads saved per-instance source + height from app
// storage (via the `getMacroData` resolver), then mounts the React app in
// either view or edit mode.

import React from 'react';
import ReactDOM from 'react-dom/client';
import { invoke, view } from '@forge/bridge';
import mermaid from 'mermaid';
import App from './App.jsx';

// `securityLevel: 'loose'` lets mermaid embed its <style> block inside the
// rendered SVG, which is what gives gantt / pie / sequence diagrams their
// fills and text colors. With 'strict', mermaid sandboxes the diagram into
// an inner iframe and many themed elements render unstyled.
//
// fontFamily is pinned to Trebuchet MS because mermaid's gantt CSS
// hardcodes `font-family: "trebuchet ms"`, and Trebuchet MS ships with
// macOS / Windows so measurement and render both find the same font with
// no webfont round-trip. C4's hardcoded Open Sans is rewritten to match
// in postProcessSvg, keeping all diagrams on a single system font.
//
// Gantt left/rightPadding overrides: defaults are 75/75. Bumping them up
// gives section titles room (without spilling into the chart area on the
// left) and gives mermaid enough horizontal slack to render long task
// labels via `taskTextOutsideRight` for bars near the chart's right edge.
// At the default 75, mermaid flips those labels to `taskTextOutsideLeft`
// where they end up floating mid-chart, far from their bar.
mermaid.initialize({
  startOnLoad: false,
  theme: 'neutral',
  securityLevel: 'loose',
  fontFamily: '"Trebuchet MS", "Helvetica Neue", Helvetica, Arial, sans-serif',
  gantt: {
    leftPadding: 150,
    rightPadding: 220,
  },
});

const DEFAULT_HEIGHT = 360;
const DEFAULT_SOURCE = `flowchart LR
    user([User]) --> api[API Gateway]
    api --> auth{Authenticated?}
    auth -- yes --> svc[Service]
    auth -- no --> login[Login]
    login --> auth
    svc --> db[(Database)]
    svc --> cache[(Cache)]

    classDef primary fill:#e1f0ff,stroke:#0c66e4,color:#172b4d
    classDef store fill:#fff4e5,stroke:#ff8b00,color:#172b4d
    classDef entry fill:#e3fcef,stroke:#00875a,color:#172b4d
    class api,svc primary
    class db,cache store
    class user entry`;

async function bootstrap() {
  const context = await view.getContext();
  const isEditing = context?.extension?.isEditing === true;
  const localId = context?.extension?.localId ?? null;

  let initialSource = DEFAULT_SOURCE;
  let initialHeight = DEFAULT_HEIGHT;
  try {
    const data = await invoke('getMacroData', { localId });
    if (data && typeof data.source === 'string' && data.source.length) {
      initialSource = data.source;
    }
    if (data && Number.isFinite(data.height)) {
      initialHeight = data.height;
    }
  } catch (err) {
    console.warn('[mermaid macro] getMacroData failed, using defaults:', err);
  }

  ReactDOM.createRoot(document.getElementById('root')).render(
    <App
      initialSource={initialSource}
      initialHeight={initialHeight}
      isEditing={isEditing}
      localId={localId}
    />
  );
}

bootstrap();
