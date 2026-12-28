import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build, type Plugin } from "vite";

const PAGES = { "/": "index.html", "/about": "about.html", "/contact": "contact.html" };
const DIST = "dist";
const RENDERER = path.resolve("node_modules/.prerender");

/** After the build, writes each page's text into its own HTML file, so that it can be read before the code has loaded. */
export const prerender = (): Plugin => ({
  name: "prerender",
  apply: (config, { command }) => command === "build" && !config.build?.ssr, // not to the build it starts itself
  async closeBundle() {
    const shell = readFileSync(`${DIST}/index.html`, "utf8");
    writeFileSync(`${DIST}/app.html`, shell); // for every other address: see public/_redirects
    const font = readdirSync(`${DIST}/assets`).find((name) => /latin-wght-normal.*\.woff2$/.test(name));
    if (!font) throw new Error("The font to load early is not in the build");
    const early = [`<link rel="preload" href="/assets/${font}" as="font" type="font/woff2" crossorigin />`];

    await build({
      logLevel: "error",
      build: { ssr: "src/prerender.tsx", outDir: RENDERER, copyPublicDir: false },
      ssr: { noExternal: true },
    });
    const { render } = await import(pathToFileURL(path.join(RENDERER, "prerender.js")).href);
    for (const [pathname, file] of Object.entries(PAGES)) {
      const { html, title } = render(pathname);
      const firstPhoto = pathname === "/" ? html.match(/\/samples\/[\w-]+\.webp[^"]*/)?.[0] : undefined;
      const links = firstPhoto ? [...early, `<link rel="preload" href="${firstPhoto}" as="image" fetchpriority="high" />`] : early;
      const page = shell
        .replace(/<title>.*<\/title>/, () => `${links.join("\n    ")}\n    <title>${title}</title>`)
        .replace('<div id="root"></div>', () => `<div id="root">${html}</div>`);
      if (!page.includes(html)) throw new Error(`${file} was not filled`);
      writeFileSync(`${DIST}/${file}`, page);
    }
  },
});
