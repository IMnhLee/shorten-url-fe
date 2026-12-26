const FORWARDED_REQUEST_HEADERS = ["content-type", "accept"];

// fetch() has already decoded the body, so the backend's framing and encoding
// headers no longer describe what we send to the browser.
const DROPPED_RESPONSE_HEADERS = [
  "content-encoding",
  "content-length",
  "transfer-encoding",
  "connection",
];

const TIMEOUT_MS = 30_000;

async function proxy(request: Request): Promise<Response> {
  const { pathname, search } = new URL(request.url);
  // Read per request so one image works in every environment.
  const backendUrl = process.env.BACKEND_URL || "http://localhost:8080";

  // Only these headers are forwarded. Origin in particular is left out: the
  // backend's CORS filter rejects origins it does not know.
  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const body = hasBody ? await request.arrayBuffer() : undefined;

  try {
    const res = await fetch(new URL(pathname + search, backendUrl), {
      method: request.method,
      headers,
      body,
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    const responseHeaders = new Headers(res.headers);
    for (const name of DROPPED_RESPONSE_HEADERS) responseHeaders.delete(name);

    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error(`Proxy ${request.method} ${pathname} failed:`, error);
    return new Response("Backend is unavailable", { status: 502 });
  }
}

export {
  proxy as GET,
  proxy as POST,
  proxy as PUT,
  proxy as PATCH,
  proxy as DELETE,
};
