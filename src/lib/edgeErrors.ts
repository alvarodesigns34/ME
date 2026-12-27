/**
 * Extracts structured JSON error messages returned by Supabase Edge Functions
 * even when `supabase.functions.invoke()` receives a non-2xx HTTP status and
 * places the Response object inside `error.context` while setting `data = null`.
 */
export interface EdgeErrorDetails {
  message: string;
  code?: string;
  locked?: boolean;
  status?: number;
}

export async function extractEdgeError(
  error: unknown,
  data: unknown,
  fallbackMessage: string,
): Promise<EdgeErrorDetails> {
  if (data && typeof data === "object" && !Array.isArray(data)) {
    const d = data as Record<string, unknown>;
    if (typeof d.error === "string" && d.error.trim()) {
      return {
        message: d.error.trim(),
        code: typeof d.code === "string" ? d.code : undefined,
        locked: Boolean(d.locked),
      };
    }
  }

  if (error && typeof error === "object") {
    const errObj = error as {
      message?: unknown;
      context?: unknown;
    };

    const ctx = errObj.context;
    if (ctx instanceof Response) {
      try {
        const cloned = ctx.clone();
        const json = (await cloned.json()) as Record<string, unknown> | null;
        if (json && typeof json === "object" && typeof json.error === "string" && json.error.trim()) {
          return {
            message: json.error.trim(),
            code: typeof json.code === "string" ? json.code : undefined,
            locked: Boolean(json.locked),
            status: ctx.status,
          };
        }
      } catch {
        // Response body was not JSON
      }
      return {
        message: fallbackMessage,
        status: ctx.status,
      };
    }

    if (typeof errObj.message === "string" && errObj.message.trim()) {
      const msg = errObj.message.trim();
      if (!msg.toLowerCase().includes("non-2xx")) {
        return { message: msg };
      }
    }
  }

  return { message: fallbackMessage };
}
