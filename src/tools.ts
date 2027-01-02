import { icons } from "./icons.ts";

export type IconName = keyof typeof icons;

export function icon(name: IconName, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
}

export const toolList = [
  ["mouse-pointer-2", "移動", "M"],
  ["square-dashed", "矩形選択", "S"],
  ["lasso", "投げ縄選択", "SS"],
  ["circle-dashed", "楕円選択", "SSS"],
  ["wand-sparkles", "自動選択", "SSSS"],
  ["brush", "ブラシ", "B"],
  ["pencil", "鉛筆", "P"],
  ["eraser", "消しゴム", "E"],
  ["pipette", "カラーピッカー", "K"],
  ["paint-bucket", "塗りつぶし", "F"],
  ["crop", "クロップ", "Ctrl+Shift+X"],
  ["hand", "手のひら", "H"],
  ["zoom-in", "ズーム", "Z"],
] satisfies [IconName, string, string][];
