/**
 * Resolve agent-supplied output paths without allowing escapes.
 * Tools may only write below the current session workspace; absolute paths,
 * drive letters, UNC paths, and `..` segments are rejected.
 */
import path from 'node:path';

export function sessionCwd(ctx, exec) {
  try {
    const sessions = ctx && typeof ctx.get === 'function' ? ctx.get('sessions') : undefined;
    const id = exec && exec.agent && exec.agent.id;
    const session = sessions && id && typeof sessions.get === 'function' ? sessions.get(id) : undefined;
    if (session && session.header && session.header.cwd) return session.header.cwd;
  } catch {
    // fall through to the process directory
  }
  return process.cwd();
}

export function resolveWorkspacePath(ctx, exec, rel, label = 'output_dir') {
  const raw = String(rel || '').trim();
  if (!raw) throw new Error(label + ' 不能为空');
  if (raw.length > 240) throw new Error(label + ' 过长');
  if (/^[A-Za-z]:|^\\\\|^\//.test(raw)) throw new Error(label + ' 必须是工作区内的相对路径');
  if (raw.split(/[\\/]/).some((part) => part === '..')) throw new Error(label + ' 不能包含 ..');
  const cwd = sessionCwd(ctx, exec);
  const abs = path.resolve(cwd, raw);
  const root = path.resolve(cwd);
  if (abs !== root && !abs.startsWith(root + path.sep)) throw new Error(label + ' 越出工作区');
  return abs;
}
