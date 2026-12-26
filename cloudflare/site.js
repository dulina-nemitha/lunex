/**
 * A missing file should be a 404, not the home page: crawlers and AI agents ask
 * for things like /.well-known/*.json and would read the HTML as a broken file.
 * Runs only for the addresses in run_worker_first (wrangler.jsonc). No card can
 * live at one of them: main.js ignores usernames that end in a file extension.
 */
export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request);
    const isFallback = (response.headers.get("content-type") || "").startsWith("text/html");
    return response.ok && isFallback ? new Response("Not found", { status: 404 }) : response;
  },
};
