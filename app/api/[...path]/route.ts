import { proxyToBackend } from "../../../lib/proxy.ts";

function proxy(request: Request): Promise<Response> {
  return proxyToBackend(request, ["content-type", "accept"]);
}

export {
  proxy as GET,
  proxy as POST,
  proxy as PUT,
  proxy as PATCH,
  proxy as DELETE,
};
