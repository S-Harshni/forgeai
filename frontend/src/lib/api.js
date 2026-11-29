/* API client. On the static GitHub Pages copy (window.FORGE_STATIC) reads are served from exported JSON
   and the agent replays its recorded answers; anything that needs a model says so instead of faking it. */
export const STATIC = typeof window !== "undefined" && !!window.FORGE_STATIC;
export const LIVE_URL = "https://forgeai-frk3.onrender.com";
export const REPO = "https://github.com/S-Harshni/forgeai";

const cache = new Map();
async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(r.status === 404 ? "Not found" : r.statusText);
  return r.json();
}
const norm = (q) => q.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

async function staticApi(path, opts = {}) {
  const [p, qs] = path.split("?");
  const params = new URLSearchParams(qs || "");
  if (!opts.method || opts.method === "GET") {
    if (p === "/api/health") return { static: true, models_ready: false };
    if (p === "/api/runs") return getJSON("data/runs.json");
    if (p === "/api/overview") return getJSON("data/overview.json");
    if (p === "/api/tools") return getJSON("data/tools.json");
    if (p === "/api/samples") return getJSON("data/samples.json");
    let m = p.match(/^\/api\/runs\/([\w-]+)$/);
    if (m) return getJSON(`data/runs/${m[1]}.json`);
    m = p.match(/^\/api\/runs\/([\w-]+)\/documents$/);
    if (m) return getJSON(`data/docs/${m[1]}.json`);
    m = p.match(/^\/api\/runs\/([\w-]+)\/documents\/preview$/);
    if (m) {
      const d = await getJSON(`data/docs/${m[1]}.json`);
      const pv = d.previews?.[params.get("file")];
      if (!pv) throw new Error("Preview not included in the static copy");
      return pv;
    }
  }
  const chat = p.match(/^\/api\/runs\/([\w-]+)\/chat$/);
  if (chat) {
    const run = await api(`/api/runs/${chat[1]}`);
    const q = norm(JSON.parse(opts.body).question);
    const t = run.transcripts.find((x) => norm(x.question) === q);
    if (!t) throw new Error(`This static copy replays recorded answers only. Pick a suggested question, or ask anything on the live app (${LIVE_URL}).`);
    return { ...t, replay: true, latency_ms: 0, retrieved_text: run.chunks || {},
      sources: (t.citations || []).map((c) => ({ id: c, text: run.chunks?.[c] || (t.tool_calls || []).find((x) => `tool:${x.tool}` === c)?.result || "" })) };
  }
  throw new Error(`This is the static copy of ForgeAI, which has no model behind it. Use the live app to run this: ${LIVE_URL}`);
}

export async function api(path, opts) {
  if (STATIC) return staticApi(path, opts);
  const r = await fetch(path, opts);
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    throw new Error(body.detail || `${r.status} ${r.statusText}`);
  }
  return r.json();
}
export const postJSON = (path, body, method = "POST") =>
  api(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** Cached run fetch (runs are large); pass fresh=true after a mutation. */
export async function getRun(name, fresh) {
  if (fresh || !cache.has(name)) cache.set(name, api(`/api/runs/${name}`).catch((e) => { cache.delete(name); throw e; }));
  return cache.get(name);
}
export const forgetRun = (name) => cache.delete(name);
export const exportUrl = (name) => (STATIC ? `${REPO}/tree/main/runs/${name}` : `/api/runs/${name}/export`);
