export const baseUrl = (import.meta.env.VITE_API_BASE_URL || "/api").replace(
  /\/$/,
  "",
);
export const demoBuild = import.meta.env.VITE_USE_MOCKS === "true";
if (new URLSearchParams(location.search).has("live"))
  sessionStorage.removeItem("lt:demo");
export const live = !demoBuild && sessionStorage.getItem("lt:demo") !== "1";
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function request<T>(
  path: string,
  method = "GET",
  data?: unknown,
  options: {
    signal?: AbortSignal;
    query?: Record<string, string>;
    timeout?: number;
  } = {},
): Promise<T> {
  if (!live) throw new Error("Live requests are disabled in demo mode.");
  const url = new URL(baseUrl + path, location.origin);
  for (const [k, v] of Object.entries(options.query ?? {}))
    url.searchParams.set(k, v);
  const timeout = AbortSignal.timeout(options.timeout ?? 90000);
  const multipart = data instanceof FormData;
  try {
    const response = await fetch(url, {
      method,
      credentials: "include",
      signal: options.signal
        ? AbortSignal.any([timeout, options.signal])
        : timeout,
      headers:
        data === undefined || multipart
          ? {}
          : { "Content-Type": "application/json" },
      body: multipart ? data : JSON.stringify(data),
    });
    if (!response.ok) {
      const detail = (await response.json().catch(() => null))?.detail;
      if (response.status === 401 && path !== "/auth/login")
        window.dispatchEvent(new Event("labtrace:expired"));
      throw new ApiError(
        response.status,
        typeof detail === "string"
          ? detail
          : Array.isArray(detail)
            ? detail
                .map((e) => e.loc.slice(1).join(".") + " · " + e.msg)
                .join(", ")
            : "Request failed (" + response.status + ")",
      );
    }
    return response.status === 204 ? (undefined as T) : await response.json();
  } catch (error) {
    if (error instanceof ApiError || options.signal?.aborted) throw error;
    throw new Error(
      timeout.aborted
        ? "Request timed out. Check the record before retrying."
        : "Unable to reach LabTrace. Check the API and retry.",
    );
  }
}
export const message = (e: unknown) =>
  e instanceof Error ? e.message : "Request failed";
