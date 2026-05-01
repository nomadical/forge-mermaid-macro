// src/index.js
// Forge serverless functions. Persistence in app storage keyed by the
// macro instance's localId. The frontend passes localId in the invoke
// payload (read from view.getContext().extension.localId), so we don't
// have to depend on a specific shape of `context` on the resolver side —
// SDK versions have moved that field around.

import { makeResolver } from '@forge/resolver';
import { kvs } from '@forge/kvs';

function resolveLocalId(payload, context) {
  return (
    payload?.localId ??
    context?.extension?.localId ??
    context?.extensionContext?.localId ??
    context?.localId ??
    null
  );
}

export const handler = makeResolver({
  async getMacroData({ payload, context }) {
    const localId = resolveLocalId(payload, context);
    if (!localId) {
      console.warn('[mermaid macro] getMacroData: no localId. context keys=', Object.keys(context ?? {}));
      return null;
    }
    const data = await kvs.get(`macro:${localId}`);
    return data ?? null;
  },

  async saveMacroData({ payload, context }) {
    const localId = resolveLocalId(payload, context);
    if (!localId) {
      console.error('[mermaid macro] saveMacroData: no localId. context=', JSON.stringify(context));
      throw new Error('Missing macro localId (frontend did not pass one and resolver context lacks it)');
    }
    const { source, height } = payload ?? {};
    await kvs.set(`macro:${localId}`, { source, height });
    return { ok: true };
  },
});
