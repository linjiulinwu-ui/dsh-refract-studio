/**
 * Refract Studio — DSH host plugin entry.
 *
 * Registers three model tools and, when the Web host is available, serves the
 * standalone editor/prototype pages. The right-sidebar Client tab uses a
 * srcDoc page generated from the same assets; the routes remain for direct
 * page access and for the editor's prototype link.
 */
import { loadAssets, renderEditor, renderPrototype } from './build.js';
import { makeToolDefinitions } from './tools.js';

export const name = 'dsh-refract-studio';
export const inject = ['tools'];

function htmlFor(kind) {
  const assets = loadAssets();
  const html = kind === 'prototype' ? renderPrototype(assets.design) : renderEditor(assets.design);
  // A srcDoc iframe inherits the Host page's base URL, so relative links such as
  // prototype.html would point at the Host root. The served page is mounted at
  // /refract-studio/, and base makes those links resolve there.
  return html.replace('<head>', '<head><base href="/refract-studio/">');
}

function serveHtml(request, response, kind) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { 'content-type': 'text/plain; charset=utf-8', allow: 'GET, HEAD' });
    response.end('method not allowed');
    return;
  }
  try {
    response.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    });
    response.end(request.method === 'HEAD' ? undefined : htmlFor(kind));
  } catch (error) {
    response.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('refract page unavailable: ' + String(error.message || error));
  }
}

export function apply(ctx) {
  for (const definition of makeToolDefinitions(ctx)) {
    ctx.effect(() => ctx.tools.register(definition), `dsh-refract-studio: tool ${definition.name}`);
  }

  // The Web host is optional: without it the tools still export files normally.
  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(() => webCtx.webServer.register({
      kind: 'exact',
      path: '/refract-studio/editor',
      handler: (request, response) => serveHtml(request, response, 'editor'),
    }), 'dsh-refract-studio: /editor');
    webCtx.effect(() => webCtx.webServer.register({
      kind: 'exact',
      path: '/refract-studio/prototype.html',
      handler: (request, response) => serveHtml(request, response, 'prototype'),
    }), 'dsh-refract-studio: /prototype');
  });
}
