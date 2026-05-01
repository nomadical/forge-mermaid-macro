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
// an inner iframe and many themed elements render unstyled (gantt shows up
// as black bars on white grid lines). The macro iframe itself is still
// sandboxed by Forge, so we are not weakening real security here.
// fontFamily is pinned (not 'inherit') so mermaid's hidden measurement DOM
// uses the same font as the rendered SVG. Inheriting from the iframe drifts
// when host CSS changes and produces off-center labels in C4/sequence.
mermaid.initialize({
  startOnLoad: false,
  theme: 'default',
  securityLevel: 'loose',
  fontFamily: '"Trebuchet MS", "Helvetica Neue", Helvetica, Arial, sans-serif',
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
