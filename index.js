/**
 * dsh-companion-kit — DSH host plugin entry.
 *
 * When the bundle is enabled it points dsh-see-now's external voice hook at the
 * bundled Edge TTS adapter, and fills in budget-friendly defaults for see-now
 * only where the user has not configured a value yet. Disabling the plugin
 * restores whatever voice hook was configured before.
 */
import { fileURLToPath } from 'node:url';
import { applyCompanionConfig } from './lib/config.js';

const ADAPTER_PATH = fileURLToPath(new URL('./adapter/edge-chat.mjs', import.meta.url));

export function apply(ctx, config = {}) {
  ctx.effect(() => applyCompanionConfig({ adapterPath: ADAPTER_PATH, config }));
}
