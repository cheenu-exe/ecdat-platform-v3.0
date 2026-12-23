// The Node build hook generates a bundled backend outside the public directory.
import handler from "../build/vercel-trpc.mjs";

export default function trpc(request, response) {
  return handler(request, response);
}
