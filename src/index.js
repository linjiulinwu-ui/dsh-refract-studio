/**
 * Refract Studio — DSH host plugin entry.
 *
 * Registers three model tools. The plugin has no client bundle, no network
 * access, and no configuration; every asset it serves is bundled locally.
 */
import { makeToolDefinitions } from './tools.js';

export const name = 'dsh-refract-studio';
export const inject = ['tools'];

export function apply(ctx) {
  for (const definition of makeToolDefinitions(ctx)) {
    ctx.effect(() => ctx.tools.register(definition), `dsh-refract-studio: tool ${definition.name}`);
  }
}
