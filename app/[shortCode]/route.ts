import { proxyToBackend } from "../../lib/proxy.ts";

// The backend's codes are base62, stored in an 11 character column.
const SHORT_CODE = /^[0-9A-Za-z]{1,11}$/;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ shortCode: string }> }
): Promise<Response> {
  const { shortCode } = await params;
  if (!SHORT_CODE.test(shortCode)) {
    return new Response("Not found", { status: 404 });
  }

  // The backend records these two for the click stats.
  return proxyToBackend(request, ["referer", "user-agent"]);
}
