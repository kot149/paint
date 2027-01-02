import type { SourceFile } from "./files";

export interface Layer {
  name: string;
  c: HTMLCanvasElement;
  opacity: number;
  visible: boolean;
}

export interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Pixels {
  base: HTMLCanvasElement;
  part: HTMLCanvasElement;
}

export interface Region extends Area {
  mask: HTMLCanvasElement;
  paste?: Pixels & { index: number; placement: DOMMatrix };
}

export interface Snapshot {
  W: number;
  H: number;
  idx: number;
  source: SourceFile;
  layers: Layer[];
  sel: Region | null;
}

export interface Transform extends Pixels {
  selection: Region | null;
  placement?: DOMMatrix;
}

export type Drag = { id: number; x: number; y: number } & (
  | { type: "pan"; left: number; top: number; cx: number; cy: number }
  | { type: "rectangle"; area: Area | null }
  | { type: "select"; points: [number, number][] }
  | { type: "paint"; px: number; py: number; ink: HTMLCanvasElement; base: HTMLCanvasElement }
  | ({ type: "move" | "scale" | "rotate" } & Transform)
);
