export const fileTypes = {
  "image/png": [".png"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/webp": [".webp"],
  "application/octet-stream": [".paintproj"],
} satisfies Record<`${string}/${string}`, `.${string}`[]>;

export interface SourceFile {
  name: string;
  target?: {
    handle: FileSystemFileHandle;
    type: string;
    lastModified: number;
    size: number;
  };
}

export function sourceFile(file: File, handle?: FileSystemFileHandle): SourceFile {
  const name = file.name;
  const type = Object.entries(fileTypes).find(([, extensions]) =>
    extensions.some((ext) => name.toLowerCase().endsWith(ext)),
  )?.[0];
  if (!handle || !type || typeof handle.createWritable !== "function") return { name };
  return { name, target: { handle, type, lastModified: file.lastModified, size: file.size } };
}

export function encodeImage(canvas: HTMLCanvasElement, type: string) {
  if (type === "image/jpeg") {
    const opaque = document.createElement("canvas");
    opaque.width = canvas.width;
    opaque.height = canvas.height;
    const context = opaque.getContext("2d")!;
    context.fillStyle = "white";
    context.fillRect(0, 0, opaque.width, opaque.height);
    context.drawImage(canvas, 0, 0);
    canvas = opaque;
  }
  const { promise, resolve, reject } = Promise.withResolvers<Blob>();
  canvas.toBlob(
    (blob) => {
      if (blob?.type === type) resolve(blob);
      else reject(new Error("Unsupported image encoding"));
    },
    type,
    0.95,
  );
  return promise;
}
