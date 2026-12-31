import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Plugin } from "vite";

export function offlinePlugin(): Plugin {
  let directory = "dist";
  return {
    name: "lastlook-offline-assets",
    apply: "build",
    configResolved(config) {
      directory = config.build.outDir;
    },
    async closeBundle() {
      const paths: string[] = [];
      async function walk(relative = "") {
        for (const entry of await readdir(join(directory, relative), {
          withFileTypes: true,
        })) {
          const path = relative ? `${relative}/${entry.name}` : entry.name;
          if (entry.isDirectory()) await walk(path);
          else if (path !== "sw.js" && !path.endsWith(".map")) paths.push(path);
        }
      }
      await walk();
      paths.sort();
      const hash = createHash("sha256");
      for (const path of paths) {
        hash.update(path);
        hash.update(await readFile(join(directory, path)));
      }
      const cache = `lastlook-assets-${hash.digest("hex").slice(0, 16)}`;
      // Only build-time application assets enter this cache. Files supplied by
      // the user, extracted text, reports and requests outside this list do not.
      await writeFile(
        join(directory, "sw.js"),
        `
const CACHE = ${JSON.stringify(cache)};
const ASSETS = ${JSON.stringify(paths.map((p) => `/${p}`))};
const ALLOWED = new Set(ASSETS);
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try { await cache.addAll(ASSETS.map(url => new Request(url, {cache: "reload"}))); }
    catch (error) { await caches.delete(CACHE); throw error; }
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    // Retain one prior asset version so an already-open tab can finish work.
    const old = (await caches.keys()).filter(key => key.startsWith("lastlook-assets-") && key !== CACHE);
    await Promise.all(old.slice(0, -1).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (event.request.mode === "navigate" && (url.pathname === "/" || url.pathname === "/index.html")) {
    event.respondWith(fetch(event.request).catch(() => caches.open(CACHE).then(cache => cache.match("/index.html"))));
  } else if (ALLOWED.has(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      return (await cache.match(url.pathname)) || fetch(event.request);
    })());
  } else if (url.pathname.startsWith("/assets/")) {
    // A previous tab may still request a hashed worker from the prior build.
    event.respondWith(caches.match(url.pathname).then(cached => cached || fetch(event.request)));
  }
});
`,
      );
    },
  };
}
