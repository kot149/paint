import { readFileSync } from "node:fs";
import { defineConfig } from "vite-plus";
import { VitePWA } from "vite-plugin-pwa";
import { viteSingleFile } from "vite-plugin-singlefile";
import { fileTypes } from "./src/files.ts";
import { icon, toolList } from "./src/tools.ts";

const fileHandler = { action: "./", accept: fileTypes, launch_type: "multiple-clients" };

const tools = toolList
  .map(([name, title, key], i) => {
    const label = `${title} (${key})`;
    const divider = [1, 5, 10].includes(i) ? "<b></b>" : "";
    return `${divider}<button type="button" title="${label}" aria-label="${label}">${icon(name, 20)}</button>`;
  })
  .join("");

const palette = [
  "ffffff",
  "c0c2cb",
  "71747e",
  "34353d",
  "101019",
  "ff645e",
  "ff9754",
  "ffd25c",
  "fff3ad",
  "71ce83",
  "44c9b0",
  "58c7ed",
  "578aff",
  "7362ed",
  "af78ed",
  "e778c3",
  "f893a5",
  "a16b56",
]
  .map(
    (hex) =>
      `<button type="button" title="#${hex}" aria-label="#${hex}" style="background:#${hex}"></button>`,
  )
  .join("");

export default defineConfig(({ mode }) => {
  const standalone = mode === "standalone";
  return {
    base: "./",
    lint: { options: { typeAware: true, typeCheck: true } },
    fmt: { printWidth: 100 },
    staged: { "*": "vp check --fix --deny-warnings" },
    build: { outDir: standalone ? "standalone" : "dist", copyPublicDir: !standalone },
    plugins: [
      {
        name: "paint-controls",
        transformIndexHtml(html) {
          const page = html.replace("<!--tools-->", tools).replace("<!--palette-->", palette);
          if (!standalone) {
            return {
              html: page,
              tags: [
                { tag: "link", attrs: { rel: "apple-touch-icon", href: "./apple-touch-icon.png" } },
              ],
            };
          }
          const license = readFileSync("public/lucide-LICENSE.txt", "utf8");
          return `${page}\n<!--\n${license}\n-->\n`;
        },
      },
      standalone
        ? viteSingleFile()
        : VitePWA({
            scope: "./",
            injectRegister: "inline",
            includeAssets: ["apple-touch-icon.png"],
            manifest: {
              name: "Paint 画像エディター",
              short_name: "Paint",
              lang: "ja",
              start_url: "./",
              scope: "./",
              display: "standalone",
              file_handlers: [fileHandler],
              background_color: "#24252b",
              theme_color: "#24252b",
              icons: [
                { src: "icon-192.png", sizes: "192x192", type: "image/png" },
                { src: "icon-512.png", sizes: "512x512", type: "image/png" },
              ],
            },
          }),
    ],
  };
});
