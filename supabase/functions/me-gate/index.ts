import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";

const DEFAULT_ALLOWED_ORIGINS = [
  "https://alvarodesigns34.github.io",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

function getAllowedOrigins(): string[] {
  const custom = Deno.env.get("ME_ALLOWED_ORIGINS");
  if (!custom) return DEFAULT_ALLOWED_ORIGINS;
  return custom
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function getCorsHeaders(origin: string | null): {
  headers: Record<string, string>;
  allowed: boolean;
} {
  const allowedList = getAllowedOrigins();
  if (origin && !allowedList.includes(origin)) {
    return {
      allowed: false,
      headers: {
        "Vary": "Origin",
      },
    };
  }
  const allowOrigin = origin ?? allowedList[0];
  return {
    allowed: true,
    headers: {
      "Access-Control-Allow-Origin": allowOrigin,
      "Access-Control-Allow-Headers":
        "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Vary": "Origin",
    },
  };
}

function jsonResponse(
  body: unknown,
  status: number,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

/**
 * Computes a non-reversible HMAC-SHA256 client scope from trusted edge IP only.
 * Never mixes attacker-controlled User-Agent or leftmost X-Forwarded-For values.
 */
async function computeTrustedClientHash(
  req: Request,
  hmacSecret: string,
): Promise<string> {
  const xffParts = (req.headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const trustedIp =
    req.headers.get("cf-connecting-ip")?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    (xffParts.length > 0 ? xffParts[xffParts.length - 1] : "edge-default");

  const keyBytes = new TextEncoder().encode(hmacSecret);
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    cryptoKey,
    new TextEncoder().encode(trustedIp),
  );
  return Array.from(new Uint8Array(sig))
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req: Request) => {
  const cors = getCorsHeaders(req.headers.get("origin"));

  if (!cors.allowed) {
    return jsonResponse({ error: "Origen no permitido." }, 403, cors.headers);
  }

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors.headers });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Método no permitido." }, 405, cors.headers);
  }

  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (contentLength > 4096) {
    return jsonResponse({ error: "Solicitud demasiado grande." }, 413, cors.headers);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey =
    Deno.env.get("SUPABASE_ANON_KEY") ??
    Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    return jsonResponse(
      { error: "Configuración del servidor incompleta." },
      500,
      cors.headers,
    );
  }

  let rawText = "";
  try {
    rawText = await req.text();
  } catch {
    return jsonResponse({ error: "Solicitud inválida." }, 400, cors.headers);
  }
  if (rawText.length > 4096) {
    return jsonResponse({ error: "Solicitud demasiado grande." }, 413, cors.headers);
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return jsonResponse({ error: "JSON inválido." }, 400, cors.headers);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonResponse({ error: "Cuerpo inválido." }, 400, cors.headers);
  }

  const payload = body as { mode?: unknown; access_key?: unknown };
  const accessKey =
    typeof payload.access_key === "string" ? payload.access_key.trim() : "";
  const byteLen = new TextEncoder().encode(accessKey).length;

  if (accessKey.length < 4 || byteLen > 72) {
    return jsonResponse(
      { ok: false, error: "Introduce una clave de acceso válida." },
      400,
      cors.headers,
    );
  }

  const clientScope = await computeTrustedClientHash(req, serviceRoleKey);
  const internalClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (payload.mode === "verify") {
    const { data, error } = await internalClient.rpc("me_internal_verify_gate", {
      p_key: accessKey,
      p_client_scope: clientScope,
    });

    if (error || !data) {
      return jsonResponse(
        { ok: false, error: "No se pudo verificar la clave en este momento." },
        500,
        cors.headers,
      );
    }

    const result = data as {
      ok?: boolean;
      locked?: boolean;
      retry_after_minutes?: number;
    };

    if (result.locked) {
      return jsonResponse(
        {
          ok: false,
          locked: true,
          error: `Demasiados intentos fallidos. Espera ${result.retry_after_minutes ?? 15} minutos.`,
        },
        429,
        cors.headers,
      );
    }

    if (!result.ok) {
      return jsonResponse(
        {
          ok: false,
          locked: false,
          error: "Clave de acceso incorrecta.",
        },
        401,
        cors.headers,
      );
    }

    return jsonResponse({ ok: true }, 200, cors.headers);
  }

  if (payload.mode === "authorize") {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return jsonResponse(
        { ok: false, error: "Sesión requerida para autorizar la cuenta." },
        401,
        cors.headers,
      );
    }

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser();

    if (authError || !user) {
      return jsonResponse(
        { ok: false, error: "Sesión inválida o expirada." },
        401,
        cors.headers,
      );
    }

    const { data, error } = await internalClient.rpc("me_internal_authorize_user", {
      p_user_id: user.id,
      p_key: accessKey,
      p_client_scope: clientScope,
    });

    if (error || !data) {
      return jsonResponse(
        { ok: false, error: "No se pudo autorizar la cuenta." },
        500,
        cors.headers,
      );
    }

    const result = data as {
      ok?: boolean;
      authorized?: boolean;
      locked?: boolean;
      retry_after_minutes?: number;
    };

    if (result.locked) {
      return jsonResponse(
        {
          ok: false,
          authorized: false,
          locked: true,
          error: `Demasiados intentos fallidos. Espera ${result.retry_after_minutes ?? 15} minutos.`,
        },
        429,
        cors.headers,
      );
    }

    if (!result.ok || !result.authorized) {
      return jsonResponse(
        {
          ok: false,
          authorized: false,
          error: "Clave de acceso incorrecta.",
        },
        401,
        cors.headers,
      );
    }

    return jsonResponse({ ok: true, authorized: true }, 200, cors.headers);
  }

  return jsonResponse({ error: "Modo no soportado." }, 400, cors.headers);
});
