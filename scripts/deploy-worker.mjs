// Deploys worker/worker.js as elso7ab-rooms via the Cloudflare connector.
// Fetches the Supabase service key via the Management API helper at runtime;
// the key is never printed or written to disk.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';

const REF = 'tggilftggqetcxiadxwd';
const SUPABASE_URL = `https://${REF}.supabase.co`;
const API_PY = `${homedir()}/workspace/custom-connectors/custom.supabase/bin/api.py`;

function fetchServiceKey() {
  const out = execFileSync('python3', [API_PY, 'request', '--method', 'GET', '--path', `/v1/projects/${REF}/api-keys`], { encoding: 'utf8' });
  const parsed = JSON.parse(out);
  const keys = parsed.result || parsed;
  const list = Array.isArray(keys) ? keys : [];
  const usable = list.filter((k) => k && k.api_key && !String(k.api_key).includes('•') && !String(k.api_key).includes('*'));
  const pick =
    usable.find((k) => k.name === 'service_role') ||
    usable.find((k) => k.type === 'secret') ||
    usable.find((k) => k.name === 'secret');
  if (!pick) throw new Error(`no usable service key among: ${list.map((k) => `${k.name}/${k.type}`).join(', ')}`);
  console.log(`service key source: name=${pick.name} type=${pick.type} (value hidden)`);
  return pick.api_key;
}

function cfExecute(code) {
  const args = JSON.stringify({ code });
  const out = execFileSync('/opt/hatch/bin/cloudflare', ['execute', '--arguments-json', args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const parsed = JSON.parse(out);
  const text = parsed.content?.[0]?.text ?? out;
  return text;
}

const serviceKey = fetchServiceKey();
const workerSource = readFileSync(new URL('../worker/worker.js', import.meta.url), 'utf8');

const metadata = {
  main_module: 'worker.js',
  compatibility_date: '2025-06-01',
  // Preserve dashboard-set secrets (e.g. GEMINI_API_KEY for the judge
  // fallback chain) across deploys; explicit bindings below still win.
  keep_bindings: ['secret_text'],
  bindings: [
    { type: 'durable_object_namespace', name: 'PARTY_ROOM', class_name: 'PartyRoom' },
    { type: 'ai', name: 'AI' },
    // Shared AI-judge verdict cache (all rooms). Namespace: elso7ab-judge-cache.
    { type: 'kv_namespace', name: 'JUDGE_CACHE', namespace_id: '57d6cab1663041ffa1db77975b8db710' },
    { type: 'plain_text', name: 'AI_JUDGE_MODEL', text: process.env.AI_JUDGE_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast' },
    { type: 'plain_text', name: 'SUPABASE_URL', text: SUPABASE_URL },
    { type: 'secret_text', name: 'SUPABASE_SERVICE_KEY', text: serviceKey },
  ],
  migrations: { tag: 'v1', new_sqlite_classes: ['PartyRoom'] },
};

const code = `async () => {
  const source = ${JSON.stringify(workerSource)};
  const metadata = ${JSON.stringify(metadata)};
  async function upload(meta) {
    const form = new FormData();
    form.append("metadata", new Blob([JSON.stringify(meta)], { type: "application/json" }));
    form.append("worker.js", new Blob([source], { type: "application/javascript+module" }), "worker.js");
    return cloudflare.request({ method: "PUT", path: \`/accounts/\${accountId}/workers/scripts/elso7ab-rooms\`, body: form });
  }
  let up;
  try {
    up = await upload(metadata);
  } catch (e) {
    // Redeploy after v1 migration landed: retry without migrations.
    if (!String(e.message).toLowerCase().includes("migration")) throw e;
    const { migrations, ...rest } = metadata;
    up = await upload(rest);
  }
  const sub = await cloudflare.request({ method: "POST", path: \`/accounts/\${accountId}/workers/scripts/elso7ab-rooms/subdomain\`, body: { enabled: true } });
  const dom = await cloudflare.request({ method: "GET", path: \`/accounts/\${accountId}/workers/subdomain\` });
  return { uploaded: up.success, scriptId: up.result?.id, subdomainEnabled: sub.success, subdomain: dom.result?.subdomain };
}`;

const result = cfExecute(code);
console.log(result);
