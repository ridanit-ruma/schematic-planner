#!/usr/bin/env node
/**
 * Times MCP calls against a running API on a 100-node plan.
 *
 * For a scratch database only: it registers an account, which on an empty
 * database makes that account the instance owner.
 *
 *   BENCH_API_URL=http://127.0.0.1:3101 node scripts/bench-mcp.mjs
 */
const API = (process.env.BENCH_API_URL ?? 'http://127.0.0.1:3001').replace(/\/+$/, '');
const NODES = Number(process.env.BENCH_NODES ?? 100);
const APPLIES = Number(process.env.BENCH_APPLIES ?? 20);

async function call(path, { token, method = 'GET', body } = {}) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(token !== undefined && { Authorization: `Bearer ${token}` }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(`${method} ${path}: ${response.status} ${JSON.stringify(json)}`);
  return json;
}

function spec() {
  const slug = (i) => `n${String(i).padStart(3, '0')}`;
  const nodes = Array.from({ length: NODES }, (_, i) => ({
    slug: slug(i),
    title: `Part ${i}`,
    body: `What part ${i} does, in a sentence or two so the card has a body.`,
  }));
  const edges = [];
  for (let i = 1; i < NODES; i += 1)
    edges.push({ kind: 'flows_to', from: slug(i - 1), to: slug(i) });
  for (let i = 0; i + 7 < NODES; i += 5)
    edges.push({ kind: 'depends_on', from: slug(i + 7), to: slug(i) });
  return { title: 'Bench plan', nodes, edges };
}

function stats(label, samples, sizes) {
  const sorted = [...samples].sort((a, b) => a - b);
  const at = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  const bytes = Math.round(sizes.reduce((a, b) => a + b, 0) / sizes.length);
  console.log(
    `${label.padEnd(12)} n=${String(samples.length).padStart(3)}  median ${at(0.5).toFixed(1).padStart(7)} ms` +
      `  p95 ${at(0.95).toFixed(1).padStart(7)} ms  reply ${String(bytes).padStart(7)} bytes`,
  );
}

async function main() {
  // One account per scratch database: after the first, sign-up is by invitation.
  const credentials = { email: 'bench@example.invalid', password: 'correct-horse-battery' };
  const { accessToken: token } = await call('/auth/login', {
    method: 'POST',
    body: credentials,
  }).catch(() =>
    call('/auth/register', { method: 'POST', body: { ...credentials, name: 'Bench' } }),
  );
  const [workspace] = await call('/workspaces', { token });
  const [project] = await call(`/workspaces/${workspace.id}/projects`, { token });
  const plan = await call(`/projects/${project.id}/plans`, {
    method: 'POST',
    token,
    body: { title: 'Bench plan', spec: spec() },
  });
  const { key } = await call('/auth/api-keys', { method: 'POST', token, body: { name: 'bench' } });

  let id = 0;
  const mcp = async (method, params) => {
    id += 1;
    const started = performance.now();
    const response = await fetch(`${API}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
    });
    const text = await response.text();
    const ms = performance.now() - started;
    const json = JSON.parse(text);
    if (json.error !== undefined || json.result?.isError === true) {
      throw new Error(`${method}: ${text.slice(0, 400)}`);
    }
    return { ms, bytes: Buffer.byteLength(text) };
  };

  const run = async (label, n, make) => {
    const samples = [];
    const sizes = [];
    for (let i = 0; i < n; i += 1) {
      const { ms, bytes } = await make(i);
      samples.push(ms);
      sizes.push(bytes);
    }
    stats(label, samples, sizes);
  };

  const tool = (name, args) => mcp('tools/call', { name, arguments: args });

  await run('tools/list', 5, () => mcp('tools/list', {}));
  await run('list_plans', 5, () => tool('list_plans', {}));
  await run('get_plan', 5, () => tool('get_plan', { planId: plan.id }));
  await run('apply_ops', APPLIES, (i) =>
    tool('apply_ops', {
      planId: plan.id,
      ops: [
        { op: 'upsert_node', node: { slug: 'n000', body: `Edited ${i} times.` } },
        { op: 'upsert_node', node: { slug: `added-${i}`, title: `Added ${i}` } },
        { op: 'upsert_edge', edge: { kind: 'flows_to', from: 'n000', to: `added-${i}` } },
      ],
    }),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
