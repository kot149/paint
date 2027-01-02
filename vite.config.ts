import { readFileSync } from "node:fs";
import { defineConfig } from "vite-plus";
import { viteSingleFile } from "vite-plugin-singlefile";
import { icon, toolList } from "./src/tools.ts";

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
          if (!standalone) return page;
          const license = readFileSync("public/lucide-LICENSE.txt", "utf8");
          return `${page}\n<!--\n${license}\n-->\n`;
        },
      },
      standalone && viteSingleFile(),
    ],
  };
});
