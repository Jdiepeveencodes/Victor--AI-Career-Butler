import { defineChannel, GET, POST } from "@grok/agent-sdk/channels";
import * as z from "zod/v4";
import { browserHold, browserShot, clickBrowser, readBrowser, typeBrowser } from "../lib/browser.js";
import { victorRouteAuth } from "../lib/http-auth.js";

const VIEW = `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>Victor browser</title>
  <style>
    body { margin: 0; background: #111; color: #ececec; font: 14px/1.4 ui-sans-serif, system-ui, sans-serif; }
    header { padding: 12px 16px; border-bottom: 1px solid #333; }
    img { display: block; width: min(1280px, 100%); height: auto; cursor: crosshair; background: #000; }
    form { display: flex; gap: 8px; padding: 12px 16px; }
    input { flex: 1; padding: 8px 10px; border-radius: 8px; border: 1px solid #444; background: #1c1c1c; color: inherit; }
    button { padding: 8px 12px; border: 0; border-radius: 8px; background: #ececec; color: #111; }
  </style>
</head>
<body>
  <header>
    <strong>Victor browser.</strong>
    When a check is waiting, finish it in the Chrome window, then reply continue. The card is only a preview during that wait.
  </header>
  <img id="page" alt="Application page" src="shot">
  <form id="keys">
    <input name="text" autocomplete="off" placeholder="Type into the field you clicked">
    <button type="submit">Type</button>
  </form>
  <script>
    const page = document.getElementById("page");
    page.addEventListener("click", (event) => {
      const rect = page.getBoundingClientRect();
      const x = (event.clientX - rect.left) * (page.naturalWidth / rect.width);
      const y = (event.clientY - rect.top) * (page.naturalHeight / rect.height);
      fetch("click", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ x, y }) })
        .then(() => { page.src = "shot?t=" + Date.now(); });
    });
    document.getElementById("keys").addEventListener("submit", (event) => {
      event.preventDefault();
      const input = event.target.elements.text;
      const text = input.value;
      input.value = "";
      fetch("type", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) })
        .then(() => { page.src = "shot?t=" + Date.now(); });
    });
    setInterval(() => { page.src = "shot?t=" + Date.now(); }, 2000);
  </script>
</body>
</html>`;

export default defineChannel({
  auth: victorRouteAuth(),
  routes: [
    GET("/view", {
      querySchema: z.object({}),
      async handler() {
        return new Response(VIEW, { headers: { "content-type": "text/html; charset=utf-8" } });
      },
    }),
    GET("/status", {
      querySchema: z.object({}),
      async handler() {
        const hold = browserHold();
        if (hold.paused && hold.page !== undefined) {
          return Response.json({ title: hold.page.title, pageUrl: hold.page.pageUrl, needsSignIn: true, paused: true });
        }
        try {
          const page = await readBrowser();
          return Response.json({ title: page.title, pageUrl: page.pageUrl, needsSignIn: page.needsSignIn, paused: false });
        } catch {
          return new Response("Victor's browser is not open.", { status: 404 });
        }
      },
    }),
    GET("/shot", {
      querySchema: z.object({ t: z.string().optional() }),
      async handler() {
        const png = await browserShot();
        if (png === undefined) return new Response("Victor's browser is not open.", { status: 404 });
        return new Response(new Uint8Array(png), { headers: { "content-type": "image/png", "cache-control": "no-store" } });
      },
    }),
    POST("/click", {
      bodySchema: z.object({
        x: z.number().min(0).max(4000),
        y: z.number().min(0).max(4000),
      }),
      async handler(_request, { body }) {
        if (browserHold().paused) return Response.json({ ok: false, paused: true }, { status: 409 });
        await clickBrowser(body.x, body.y);
        return Response.json({ ok: true });
      },
    }),
    POST("/type", {
      bodySchema: z.object({
        text: z.string().min(1).max(500),
      }),
      async handler(_request, { body }) {
        if (browserHold().paused) return Response.json({ ok: false, paused: true }, { status: 409 });
        await typeBrowser(body.text);
        return Response.json({ ok: true });
      },
    }),
  ],
});
