#!/usr/bin/env node
/**
 * Supabase Keep-Alive script (zero external dependencies).
 *
 * Keeps a Supabase Free project active by executing a lightweight database ping:
 *   1. Calls `POST /rest/v1/rpc/keepalive_ping` (real Postgres write/read with
 *      10-minute debounce and 30-row auto-pruning).
 *   2. If the RPC migration hasn't been applied yet (HTTP 404 / PGRST202),
 *      automatically falls back to `GET /rest/v1/exercises?select=id&limit=1`
 *      and finally `GET /auth/v1/health`.
 */

const rawUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").trim();
const apiKey = (
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  ""
).trim();

const allowMissingSecrets =
  process.env.ALLOW_MISSING_SECRETS === "true" ||
  process.argv.includes("--allow-missing-env");

const branchName = (process.env.GITHUB_REF_NAME || "local").trim();
const eventName = (process.env.GITHUB_EVENT_NAME || "manual").trim();
const sourceTag = `${eventName}:${branchName}`.slice(0, 64);

if (!rawUrl || !apiKey) {
  const missing = [
    !rawUrl ? "SUPABASE_URL" : null,
    !apiKey ? "SUPABASE_ANON_KEY" : null,
  ]
    .filter(Boolean)
    .join(", ");

  if (allowMissingSecrets) {
    console.log(
      `[supabase-keepalive] Skipping ping on ${sourceTag}: missing ${missing} secret(s).`,
    );
    process.exit(0);
  }

  console.error(
    `[supabase-keepalive] Missing required environment variables: ${missing}`,
  );
  process.exit(1);
}

const baseUrl = rawUrl.replace(/\/+$/, "");
const commonHeaders = {
  apikey: apiKey,
  Authorization: `Bearer ${apiKey}`,
  Accept: "application/json",
};

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

async function run() {
  // 1. Primary path: keepalive_ping RPC (real Postgres activity)
  const rpcUrl = `${baseUrl}/rest/v1/rpc/keepalive_ping`;
  const rpcRes = await fetchWithTimeout(rpcUrl, {
    method: "POST",
    headers: {
      ...commonHeaders,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_source: sourceTag }),
  });

  if (rpcRes.ok) {
    const payload = await rpcRes.json().catch(() => ({ ok: true }));
    console.log(
      JSON.stringify({
        status: "ok",
        mode: "rpc",
        source: sourceTag,
        httpStatus: rpcRes.status,
        result: payload,
      }),
    );
    return;
  }

  const rpcErrBody = await rpcRes.text().catch(() => "");
  const isMissingRpc =
    rpcRes.status === 404 ||
    rpcErrBody.includes("PGRST202") ||
    rpcErrBody.includes("keepalive_ping");

  if (!isMissingRpc) {
    console.warn(
      `[supabase-keepalive] RPC returned HTTP ${rpcRes.status}; attempting REST fallback...`,
    );
  }

  // 2. Automatic fallback: lightweight read on public.exercises
  const restUrl = `${baseUrl}/rest/v1/exercises?select=id&limit=1`;
  const restRes = await fetchWithTimeout(restUrl, {
    method: "GET",
    headers: commonHeaders,
  });

  if (restRes.ok) {
    const rows = await restRes.json().catch(() => []);
    console.log(
      JSON.stringify({
        status: "ok",
        mode: "rest-fallback",
        source: sourceTag,
        httpStatus: restRes.status,
        rowsSeen: Array.isArray(rows) ? rows.length : 0,
      }),
    );
    return;
  }

  // 3. Final fallback: Auth health endpoint
  const healthUrl = `${baseUrl}/auth/v1/health`;
  const healthRes = await fetchWithTimeout(healthUrl, {
    method: "GET",
    headers: { apikey: apiKey },
  });

  if (healthRes.ok) {
    console.log(
      JSON.stringify({
        status: "ok",
        mode: "auth-health-fallback",
        source: sourceTag,
        httpStatus: healthRes.status,
      }),
    );
    return;
  }

  console.error(
    `[supabase-keepalive] All ping modes failed (rpc=${rpcRes.status}, rest=${restRes.status}, health=${healthRes.status}).`,
  );
  process.exit(1);
}

run().catch((err) => {
  console.error(
    "[supabase-keepalive] Unexpected error:",
    err instanceof Error ? err.message : String(err),
  );
  process.exit(1);
});
