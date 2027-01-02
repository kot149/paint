import { icon, toolList, type IconName } from "./tools";
import type { Area, Drag, Layer, Region, Snapshot, Transform } from "./editor";
import { encodeImage, fileTypes, sourceFile, type SourceFile } from "./files";

function $<K extends keyof HTMLElementTagNameMap>(selector: K): HTMLElementTagNameMap[K];
function $(selector: "#overlay" | "#art"): HTMLCanvasElement;
function $(
  selector: "#scale" | "#file" | "#hex" | "#opacity" | "#sz" | "#num" | "#al" | "#options input",
): HTMLInputElement;
function $(selector: "#undo" | "#redo" | "#up" | "#down" | "#merge" | "#remove"): HTMLButtonElement;
function $(selector: ".menu"): HTMLElement | null;
function $(selector: string): HTMLElement;
function $(selector: string) {
  return document.querySelector<HTMLElement>(selector)!;
}

const el = <K extends keyof HTMLElementTagNameMap>(t: K) => document.createElement(t),
  stage = $("#stage"),
  art = $("#art"),
  over = $("#overlay"),
  paper = $("#paper"),
  dialog = $("dialog"),
  form = $("form");
function button(
  parent: HTMLElement,
  name: IconName | null,
  label: string,
  fn: (button: HTMLButtonElement) => void,
  caption = "",
  cls = "",
) {
  let b = el("button");
  b.type = "button";
  b.title = label;
  b.setAttribute("aria-label", label);
  b.className = cls;
  b.innerHTML = (name ? icon(name, parent.id === "tools" ? 20 : 17) : "") + caption;
  b.onclick = () => {
    b.blur();
    fn(b);
  };
  parent.append(b);
  return b;
}
function divider(p: HTMLElement) {
  p.append(el("b"));
}
let timer: number;
function toast(t: string) {
  $("#toast").textContent = t;
  clearTimeout(timer);
  timer = window.setTimeout(() => ($("#toast").textContent = ""), 2500);
}
function modal(
  title: string,
  html: string,
  fn: (values: Record<string, string>) => void | false,
  ok = "適用",
) {
  form.innerHTML =
    "<h2>" +
    title +
    "</h2>" +
    html +
    '<div class="row"><button type="button">キャンセル</button><button class="primary">' +
    ok +
    "</button></div>";
  $("form button").onclick = () => dialog.close();
  form.onsubmit = (e) => {
    e.preventDefault();
    const values: Record<string, string> = {};
    for (const [key, value] of new FormData(form))
      if (typeof value === "string") values[key] = value;
    if (fn(values) !== false) dialog.close();
  };
  dialog.showModal();
}
let W = 1200,
  H = 800,
  layers: Layer[] = [],
  idx = -1,
  sel: Region | null = null,
  zoom = 1,
  X = 0,
  Y = 0,
  tool = 5,
  color = "#ff765a",
  size = 24,
  alpha = 100,
  tolerance = 35,
  source: SourceFile = { name: "無題.png" },
  historyBack: Snapshot[] = [],
  future: Snapshot[] = [],
  drag: Drag | null = null,
  space = false,
  grid = true;
const ctx = (c: HTMLCanvasElement) => c.getContext("2d", { willReadFrequently: true })!,
  current = () => layers[idx],
  active = () => current().c;
function canvas(w = W, h = H) {
  let c = el("canvas");
  c.width = w;
  c.height = h;
  return c;
}
function clone(c: HTMLCanvasElement) {
  let n = canvas(c.width, c.height);
  ctx(n).drawImage(c, 0, 0);
  return n;
}
function layer(name: string, c = canvas()) {
  let l = { name, c, opacity: 100, visible: true };
  layers.splice(++idx, 0, l);
  return l;
}
function composite(c: HTMLCanvasElement, ls = layers) {
  let g = ctx(c);
  g.clearRect(0, 0, W, H);
  for (let l of ls)
    if (l.visible) {
      g.globalAlpha = l.opacity / 100;
      g.drawImage(l.c, 0, 0);
    }
  g.globalAlpha = 1;
  return c;
}
function snapshot(): Snapshot {
  return {
    W,
    H,
    idx,
    source,
    sel,
    layers: layers.map((l) => ({ ...l, c: clone(l.c) })),
  };
}
function saveState(keepPaste = false) {
  historyBack.push(snapshot());
  // A new edit commits the pasted pixels. Moving the paste keeps its backing image.
  if (!keepPaste && sel?.paste) {
    const { paste: _paste, ...area } = sel;
    sel = area;
  }
  future = [];
  while (
    historyBack.length > 1 &&
    (historyBack.length > 30 ||
      historyBack.reduce(
        (n, s) => n + s.W * s.H * (s.layers.length + 1 + (s.sel?.paste ? 2 : 0)),
        0,
      ) > 48e6)
  )
    historyBack.shift();
}
function undo(redo = false) {
  let a = redo ? future : historyBack;
  if (!a.length) return;
  (redo ? historyBack : future).push(snapshot());
  let s = a.pop()!,
    fitNeeded = s.W !== W || s.H !== H;
  ({ W, H, idx, source, sel, layers } = s);
  if (fitNeeded) fit();
  refresh();
}
function change(fn: () => void) {
  saveState();
  fn();
  refresh();
}
function refresh() {
  draw();
  panel();
  $("#title").innerHTML = icon("image", 16);
  $("#title").append(source.name);
  $("#undo").disabled = !historyBack.length;
  $("#redo").disabled = !future.length;
}
function fit() {
  zoom = Math.min(1, (stage.clientWidth - 90) / W, (stage.clientHeight - 90) / H);
  zoom = Math.max(0.001, zoom);
  X = Math.round((stage.clientWidth - W * zoom) / 2);
  Y = Math.round((stage.clientHeight - H * zoom) / 2);
  position();
}
function magnify(z: number, x = stage.clientWidth / 2, y = stage.clientHeight / 2) {
  z = Math.min(64, Math.max(0.001, z));
  X = x - ((x - X) * z) / zoom;
  Y = y - ((y - Y) * z) / zoom;
  zoom = z;
  position();
}
function position() {
  Object.assign(paper.style, {
    left: X + "px",
    top: Y + "px",
    width: W * zoom + "px",
    height: H * zoom + "px",
  });
  art.style.imageRendering = zoom >= 1 ? "pixelated" : "auto";
  $("#percent").textContent = Math.round(zoom * 1000) / 10 + "%";
  $("#scale").valueAsNumber = Math.log2(zoom);
  overlay();
}
function draw() {
  if (art.width !== W || art.height !== H) {
    art.width = W;
    art.height = H;
  }
  composite(art);
  $("#dims").textContent = W + " × " + H + " px";
  position();
}
function handles(sel: Area) {
  return [X + (sel.x + sel.w) * zoom, Y + (sel.y + sel.h) * zoom];
}
function outlineBox(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  g.strokeStyle = "#111";
  g.strokeRect(x, y, width, height);
  g.setLineDash([5, 4]);
  g.strokeStyle = "white";
  g.strokeRect(x, y, width, height);
  g.setLineDash([]);
}
function overlay() {
  let g = ctx(over),
    w = over.width,
    h = over.height;
  g.clearRect(0, 0, w, h);
  if (grid && zoom >= 8) {
    g.fillStyle = "#7777";
    for (let i = Math.max(0, Math.ceil(-X / zoom)); i <= W && X + i * zoom < w; i++)
      g.fillRect(Math.round(X + i * zoom), Y, 1, H * zoom);
    for (let j = Math.max(0, Math.ceil(-Y / zoom)); j <= H && Y + j * zoom < h; j++)
      g.fillRect(X, Math.round(Y + j * zoom), W * zoom, 1);
  }
  const preview = drag?.type === "rectangle" ? drag : null;
  const area = preview ? preview.area : sel;
  $("#selection").textContent = area ? "選択  " + area.w + " × " + area.h + " px" : "";
  if (preview) {
    if (!area) return;
    const x = X + area.x * zoom,
      y = Y + area.y * zoom;
    const width = area.w * zoom,
      height = area.h * zoom;
    g.save();
    g.beginPath();
    g.rect(X, Y, W * zoom, H * zoom);
    g.clip();
    g.fillStyle = "rgba(255,121,87,.22)";
    g.fillRect(x, y, width, height);
    outlineBox(g, x, y, width, height);
    g.restore();
    return;
  }
  if (sel) {
    let [x, y] = handles(sel),
      a = X + sel.x * zoom,
      b = Y + sel.y * zoom;
    g.save();
    g.globalAlpha = 0.22;
    g.imageSmoothingEnabled = false;
    g.drawImage(sel.mask, X, Y, W * zoom, H * zoom);
    g.restore();
    outlineBox(g, a, b, x - a, y - b);
    if (tool !== 0) return;
    g.fillStyle = "#ff7859";
    g.fillRect(x - 5, y - 5, 10, 10);
    g.strokeRect(x - 5, y - 5, 10, 10);
    g.beginPath();
    g.arc(x + 20, y, 7, 0, 7);
    g.fill();
    g.stroke();
    g.fillStyle = "#222";
    g.fillText("↻", x + 15, y + 4);
  }
}
const layerList = $("#layers");
let draggedLayer: Layer | null = null;

function clearDropLine() {
  layerList.querySelector("[data-drop]")?.removeAttribute("data-drop");
}
function endLayerDrag() {
  clearDropLine();
  layerList.querySelector(".dragging")?.classList.remove("dragging");
  draggedLayer = null;
}
// Rows run top to bottom, while the compositing array runs bottom to top.
function layerDestination(y: number, from: number) {
  clearDropLine();
  const rows = layerList.querySelectorAll<HTMLElement>(".row");
  const gap = Array.from(rows).findIndex((row, i) => {
    const rect = row.getBoundingClientRect();
    const middle = rect.top + rect.height / 2;
    return y < middle + (i < rows.length - 1 - from ? 1 : 0);
  });
  const boundary = gap < 0 ? 0 : rows.length - gap;
  const to = boundary > from ? boundary - 1 : boundary;
  if (to !== from) {
    if (gap < 0) rows[rows.length - 1].dataset.drop = "below";
    else rows[gap].dataset.drop = "above";
  }
  return to;
}
layerList.ondragover = (e) => {
  if (!draggedLayer) return;
  e.preventDefault();
  e.dataTransfer!.dropEffect = "move";
  layerDestination(e.clientY, layers.indexOf(draggedLayer));
};
layerList.ondragleave = (e) => {
  if (!(e.relatedTarget instanceof Node && layerList.contains(e.relatedTarget))) clearDropLine();
};
layerList.ondrop = (e) => {
  if (!draggedLayer) return;
  e.preventDefault();
  e.stopPropagation();
  const from = layers.indexOf(draggedLayer);
  const to = layerDestination(e.clientY, from);
  endLayerDrag();
  moveLayer(from, to);
};
function panel() {
  endLayerDrag();
  const p = layerList;
  p.replaceChildren();
  layers.forEach((l, i) => {
    let row = el("div");
    row.className = "row " + (idx === i ? "active" : "");
    row.draggable = layers.length > 1;
    row.ondragstart = (e) => {
      draggedLayer = l;
      e.dataTransfer!.effectAllowed = "move";
      e.dataTransfer!.setData("application/x-paint-layer", String(i));
      row.classList.add("dragging");
    };
    row.ondragend = endLayerDrag;
    row.onclick = () => {
      if (idx !== i && sel?.paste) clearSelection();
      idx = i;
      panel();
    };
    button(row, l.visible ? "eye" : "eye-off", "表示切替", () =>
      change(() => (l.visible = !l.visible)),
    ).addEventListener("click", (e) => e.stopPropagation());
    let t = canvas(108, 76),
      r = Math.min(108 / W, 76 / H);
    ctx(t).drawImage(l.c, (108 - W * r) / 2, (76 - H * r) / 2, W * r, H * r);
    t.className = "thumb";
    let name = el("span");
    name.textContent = l.name;
    row.append(t, name);
    row.ondblclick = () => {
      let n = prompt("レイヤー名", l.name);
      if (n) change(() => (l.name = n));
    };
    p.prepend(row);
  });
  $("#opacity").valueAsNumber = current().opacity;
  $(".opacity output").textContent = current().opacity + "%";
  $("#up").disabled = idx === layers.length - 1;
  $("#down").disabled = $("#merge").disabled = !idx;
  $("#remove").disabled = layers.length === 1;
}
let sliding = false;
$("#opacity").oninput = () => {
  if (!sliding) saveState();
  sliding = true;
  current().opacity = $("#opacity").valueAsNumber;
  $(".opacity output").textContent = current().opacity + "%";
  draw();
};
$("#opacity").onchange = () => {
  sliding = false;
  refresh();
};
function add() {
  change(() => layer("レイヤー " + (layers.length + 1)));
}
function moveLayer(from: number, to: number) {
  if (from === to || !layers[from] || !layers[to]) return;
  change(() => {
    const [moved] = layers.splice(from, 1);
    layers.splice(to, 0, moved);
    idx = to;
  });
}
function swap(d: number) {
  moveLayer(idx, idx + d);
}
function merge() {
  if (idx)
    change(() => {
      let bottom = layers[idx - 1];
      layers.splice(idx - 1, 2, {
        name: bottom.name,
        c: composite(canvas(), [bottom, current()]),
        visible: true,
        opacity: 100,
      });
      idx--;
    });
}
function removeLayer() {
  if (layers.length > 1)
    change(() => {
      layers.splice(idx, 1);
      idx = Math.max(0, idx - 1);
    });
}
function duplicate() {
  change(() => {
    let l = current();
    Object.assign(layer(l.name + " のコピー", clone(l.c)), {
      opacity: l.opacity,
      visible: l.visible,
    });
  });
}
function choose(t: number) {
  if (t === 10) return crop();
  tool = t;
  if (t === 0 || t > 4) lastS = -Infinity;
  over.style.cursor = t === 0 ? "move" : t === 11 ? "grab" : t === 12 ? "zoom-in" : "crosshair";
  if (sel) overlay();
  let p = $("#options"),
    [ic, name] = toolList[t];
  document
    .querySelectorAll("#tools button")
    .forEach((b, i) => b.classList.toggle("active", t === i));
  p.innerHTML = "<span>" + icon(ic) + name + "</span><b></b>";
  if ([5, 6, 7].includes(t)) {
    p.insertAdjacentHTML(
      "beforeend",
      'サイズ <input aria-label="サイズ" id="sz" type="range" min="1" max="300"><input id="num" type="number" min="1" max="300"> px <b></b> 不透明度 <input aria-label="不透明度" id="al" type="range"><output></output>',
    );
    const slider = $("#sz"),
      number = $("#num"),
      opacity = $("#al");
    slider.valueAsNumber = number.valueAsNumber = t === 6 ? 1 : size;
    slider.disabled = number.disabled = t === 6;
    slider.oninput = () => (number.valueAsNumber = size = slider.valueAsNumber);
    number.onchange = () => {
      number.valueAsNumber =
        slider.valueAsNumber =
        size =
          Math.max(1, Math.min(300, +number.value));
    };
    opacity.valueAsNumber = alpha;
    const updateOpacity = () => {
      alpha = opacity.valueAsNumber;
      $("#options output").textContent = alpha + "%";
    };
    opacity.oninput = updateOpacity;
    updateOpacity();
  } else if (t === 4 || t === 9) {
    p.insertAdjacentHTML(
      "beforeend",
      '許容値 <input aria-label="許容値" type="range" max="255" value="' +
        tolerance +
        '"><output>' +
        tolerance +
        "</output>",
    );
    $("#options input").oninput = () => {
      tolerance = $("#options input").valueAsNumber;
      $("#options output").textContent = String(tolerance);
    };
  } else
    p.append(
      [
        "ドラッグで移動 ・ 右下の四角で拡縮、丸で回転",
        "Shift で正方形",
        "ドラッグで囲んで選択",
        "Shift で真円",
        "",
        "",
        "",
        "",
        "表示色を取得",
        "",
        "",
        "ドラッグで表示位置を移動",
        "クリックで拡大 ・ 右クリックで縮小",
      ][t],
    );
  p.insertAdjacentHTML("beforeend", '<span class="grow"></span>');
  button(p, "scan", "アウトライン", outline, "アウトライン");
  button(p, "align-center", "中央寄せ", center, "中央寄せ");
}
let hue = 12,
  sat = 0.65,
  val = 1;
function setColor(hex?: string) {
  if (hex) {
    let [r, g, b] = hex
        .slice(1)
        .match(/../g)!
        .map((v) => parseInt(v, 16) / 255),
      d = Math.max(r, g, b) - Math.min(r, g, b);
    val = Math.max(r, g, b);
    sat = val ? d / val : 0;
    if (d)
      hue =
        ((val === r ? (g - b) / d : val === g ? 2 + (b - r) / d : 4 + (r - g) / d) * 60 + 360) %
        360;
  }
  color =
    "#" +
    [5, 3, 1]
      .map((n) => {
        let k = (n + hue / 60) % 6;
        return Math.round(255 * val * (1 - sat * Math.max(0, Math.min(k, 4 - k, 1))))
          .toString(16)
          .padStart(2, "0");
      })
      .join("");
  $("#hex").value = color.slice(1).toUpperCase();
  $("#chip").style.background = color;
  $("#sv").style.backgroundColor = "hsl(" + hue + " 100% 50%)";
  $("#hue i").style.left = hue / 3.6 + "%";
  $("#sv i").style.left = sat * 100 + "%";
  $("#sv i").style.top = (1 - val) * 100 + "%";
}
for (let p of [$("#sv"), $("#hue")])
  p.onpointerdown = (e) => {
    p.setPointerCapture(e.pointerId);
    p.onpointermove = (e) => {
      if (!e.buttons) return;
      let b = p.getBoundingClientRect(),
        unit = (n: number) => Math.min(1, Math.max(0, n)),
        x = unit((e.clientX - b.x) / b.width);
      if (p.id === "sv") {
        sat = x;
        val = unit(1 - (e.clientY - b.y) / b.height);
      } else hue = x * 360;
      setColor();
    };
    p.onpointermove(e);
  };
$("#hex").onchange = () => {
  const hex = $("#hex").value;
  setColor(/^[a-f0-9]{6}$/i.test(hex) ? "#" + hex : color);
};
$("#chip").onclick = () => {
  let i = el("input");
  i.type = "color";
  i.value = color;
  i.oninput = () => setColor(i.value);
  i.click();
};
for (const swatch of document.querySelectorAll<HTMLButtonElement>("#palette button"))
  swatch.onclick = () => {
    swatch.blur();
    setColor(swatch.title);
  };
// A selection is an alpha mask in document coordinates.
function bounds(c: HTMLCanvasElement) {
  let d = ctx(c).getImageData(0, 0, W, H).data,
    x = W,
    y = H,
    r = -1,
    b = -1;
  for (let i = 0; i < W * H; i++)
    if (d[i * 4 + 3]) {
      let a = i % W,
        j = Math.floor(i / W);
      x = Math.min(a, x);
      y = Math.min(j, y);
      r = Math.max(r, a);
      b = j;
    }
  return r < 0 ? null : { x, y, w: r - x + 1, h: b - y + 1, mask: c };
}
function maskCanvas() {
  let c = canvas();
  ctx(c).fillStyle = "#ff7957";
  return c;
}
function all() {
  let c = maskCanvas();
  ctx(c).fillRect(0, 0, W, H);
  sel = { mask: c, x: 0, y: 0, w: W, h: H };
  overlay();
}
function combine(c: HTMLCanvasElement, m: HTMLCanvasElement, mode: GlobalCompositeOperation) {
  let g = ctx(c);
  g.save();
  g.globalCompositeOperation = mode;
  g.drawImage(m, 0, 0);
  g.restore();
  return c;
}
function selected(c = active()) {
  return sel ? combine(clone(c), sel.mask, "destination-in") : clone(c);
}
function erase(fill = false) {
  change(() => {
    let g = ctx(active());
    if (sel) combine(active(), sel.mask, "destination-out");
    else g.clearRect(0, 0, W, H);
    if (fill) {
      let c = canvas();
      ctx(c).fillStyle = color;
      ctx(c).fillRect(0, 0, W, H);
      g.drawImage(selected(c), 0, 0);
    }
  });
}
function flood(x: number, y: number) {
  let c = canvas(),
    g = ctx(c),
    img = g.createImageData(W, H),
    out = new Uint32Array(img.data.buffer),
    d = ctx(active()).getImageData(0, 0, W, H).data,
    start = y * W + x,
    k = start * 4,
    q = new Int32Array(W * H),
    n = 0;
  function visit(i: number) {
    if (out[i]) return;
    for (let j = 0; j < 4; j++) if (Math.abs(d[i * 4 + j] - d[k + j]) > tolerance) return;
    out[i] = 0xff5779ff;
    q[n++] = i;
  }
  visit(start);
  while (n) {
    let i = q[--n];
    if (i % W) visit(i - 1);
    if (i % W !== W - 1) visit(i + 1);
    if (i >= W) visit(i - W);
    if (i < W * (H - 1)) visit(i + W);
  }
  g.putImageData(img, 0, 0);
  return c;
}
function extract(): Transform {
  if (sel?.paste?.index === idx) {
    return { ...sel.paste, selection: sel };
  }
  let part = selected(),
    base = sel ? combine(clone(active()), sel.mask, "destination-out") : canvas();
  return { part, base, selection: sel };
}
function transform(d: Transform, matrix: DOMMatrix) {
  let out = clone(d.base),
    g = ctx(out);
  const placement = d.placement ? matrix.multiply(d.placement) : matrix;
  g.setTransform(placement);
  g.imageSmoothingEnabled = zoom < 8;
  g.drawImage(d.part, 0, 0);
  g.resetTransform();
  current().c = out;
  if (d.selection) {
    let m = canvas();
    ctx(m).imageSmoothingEnabled = false;
    ctx(m).setTransform(matrix);
    ctx(m).drawImage(d.selection.mask, 0, 0);
    sel = bounds(m);
    if (sel && d.placement) {
      sel.paste = { index: idx, base: d.base, part: d.part, placement };
    }
  }
}
function center() {
  let d = extract(),
    b = bounds(d.part);
  if (!b) return toast("対象のピクセルがありません");
  change(() =>
    transform(
      d,
      new DOMMatrix().translate(Math.round((W - b.w) / 2) - b.x, Math.round((H - b.h) / 2) - b.y),
    ),
  );
}
function outline() {
  modal(
    "アウトライン",
    '<label>太さ（px）<input name="radius" type="number" min="1" max="100" value="4" required></label><label>色<input type="color" name="stroke" value="' +
      color +
      '"></label>',
    ({ radius, stroke }) => {
      let part = selected();
      if (!bounds(part)) return toast("対象のピクセルがありません");
      change(() => {
        let out = canvas(),
          g = ctx(out);
        g.fillStyle = stroke;
        g.fillRect(0, 0, W, H);
        combine(out, part, "destination-in");
        // Build horizontal spans incrementally, then stack them into a disk.
        let r = +radius,
          result = canvas(),
          span = clone(out),
          last = 0;
        for (let y = r; y >= 0; y--) {
          let width = Math.round(Math.sqrt(r * r - y * y));
          for (let x = last + 1; x <= width; x++) {
            ctx(span).drawImage(out, x, 0);
            ctx(span).drawImage(out, -x, 0);
          }
          last = width;
          ctx(result).drawImage(span, 0, y);
          if (y) ctx(result).drawImage(span, 0, -y);
        }
        combine(active(), result, "destination-over");
      });
    },
  );
}
function resize(w: number, h: number, x = 0, y = 0, algorithm?: string) {
  for (let l of layers) {
    let c = canvas(w, h),
      g = ctx(c);
    if (algorithm) {
      g.imageSmoothingEnabled = algorithm !== "pixelated";
      g.imageSmoothingQuality = algorithm === "high" ? "high" : "low";
      g.drawImage(l.c, 0, 0, w, h);
    } else g.drawImage(l.c, x, y);
    l.c = c;
  }
  W = w;
  H = h;
  sel = null;
  fit();
}
function crop() {
  if (!sel) return toast("クロップする範囲を選択してください");
  const { mask, w, h, x, y } = sel;
  change(() => {
    for (let l of layers) combine(l.c, mask, "destination-in");
    resize(w, h, -x, -y);
  });
}
function valid(w: number, h: number) {
  if (w > 0 && h > 0 && w <= 16384 && h <= 16384 && w * h <= 24000000) return true;
  alert("各辺は 1〜16384 px、合計は 2400 万画素以内にしてください");
  return false;
}
function dimensions(mode: 0 | 1 | 2) {
  let scale = mode === 1,
    create = mode === 0;
  let anchors = ["左上", "上", "右上", "左", "中央", "右", "左下", "下", "右下"];
  modal(
    ["新規作成", "画像のリサイズ", "キャンバスサイズ"][mode],
    (scale
      ? '<label>単位<select name="unit"><option>px</option><option>%</option></select></label>'
      : "") +
      '<label>幅<input type="number" name="w" value="' +
      W +
      '" min="1" required></label><label>高さ<input type="number" name="h" value="' +
      H +
      '" min="1" required></label>' +
      (scale
        ? '<label>縦横比を固定<input name="lock" type="checkbox" checked></label><label>補間方法<select name="algo"><option value="high">高品質（ブラウザー標準）</option><option value="low">線形補間</option><option value="pixelated">最近傍法</option></select></label>'
        : create
          ? '<label>背景<select name="bg"><option>透明</option><option>白</option></select></label>'
          : '<label>アンカー<select name="anchor">' +
            anchors
              .map(
                (n, i) =>
                  '<option value="' +
                  i +
                  '" ' +
                  (i === 4 ? "selected" : "") +
                  ">" +
                  n +
                  "</option>",
              )
              .join("") +
            "</select></label>"),
    (v) => {
      let pct = v.unit === "%",
        w = Math.round(+v.w * (pct ? W / 100 : 1)),
        h = Math.round(+v.h * (pct ? H / 100 : 1));
      if (!valid(w, h)) return false;
      change(() => {
        if (create) {
          layers = [];
          idx = -1;
          source = { name: "無題.png" };
          resize(w, h);
          layer("背景");
          if (v.bg === "白") {
            ctx(active()).fillStyle = "white";
            ctx(active()).fillRect(0, 0, w, h);
          }
          choose(5);
        } else {
          let a = +v.anchor || 0;
          resize(
            w,
            h,
            Math.round(((w - W) * (a % 3)) / 2),
            Math.round(((h - H) * Math.floor(a / 3)) / 2),
            v.algo,
          );
        }
      });
    },
  );
  if (!scale) return;
  const unit = form.querySelector("select")!;
  const w = form.querySelector<HTMLInputElement>('[name="w"]')!;
  const h = form.querySelector<HTMLInputElement>('[name="h"]')!;
  const lock = form.querySelector<HTMLInputElement>('[name="lock"]')!;
  unit.onchange = () => {
    let pct = unit.value === "%";
    w.valueAsNumber = pct ? 100 : W;
    h.valueAsNumber = pct ? 100 : H;
    w.step = h.step = w.min = h.min = pct ? "0.01" : "1";
  };
  function linked(a: HTMLInputElement, b: HTMLInputElement, f: number) {
    if (!lock.checked || !a.value) return;
    b.valueAsNumber =
      unit.value === "%" ? a.valueAsNumber : Math.max(1, Math.round(a.valueAsNumber * f));
  }
  w.oninput = lock.onchange = () => linked(w, h, H / W);
  h.oninput = () => linked(h, w, W / H);
}
function download(blob: Blob, suffix: string, name = source.name) {
  let a = el("a");
  a.href = URL.createObjectURL(blob);
  a.download = name.replace(/\.[^.]*$/, "") + suffix;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function exportPNG() {
  const name = source.name;
  art.toBlob((b) => (b ? download(b, ".png", name) : toast("PNGを保存できませんでした")));
}

function projectBlob() {
  return new Blob([
    JSON.stringify({
      W,
      H,
      idx,
      layers: layers.map((l) => ({ ...l, c: l.c.toDataURL() })),
    }),
  ]);
}

let saving = false;
async function save() {
  if (saving) return;
  const { name, target } = source;
  if (!target) return exportPNG();
  const { handle, type } = target;
  const project = type === "application/octet-stream";
  const detail = project
    ? "レイヤーを含むプロジェクトを保存します。"
    : "表示中のレイヤーを合成します。レイヤー情報や元画像のメタデータは残りません。" +
      (type === "image/jpeg" ? "透明部分は白になります。" : "");
  if (!confirm(`「${name}」を上書きしますか？\\n${detail}`)) return;
  saving = true;
  try {
    const [permission, blob] = await Promise.all([
      handle.requestPermission({ mode: "readwrite" }),
      project ? projectBlob() : encodeImage(art, type),
    ]);
    if (permission !== "granted") return toast("書き込みが許可されませんでした");
    const file = await handle.getFile();
    if (file.lastModified !== target.lastModified || file.size !== target.size)
      return toast("元ファイルが変更されています。別のファイルに保存してください");
    const stream = await handle.createWritable();
    await stream.write(blob);
    await stream.close();
    const saved = await handle.getFile();
    target.lastModified = saved.lastModified;
    target.size = saved.size;
    toast(`${name} を保存しました`);
  } catch {
    toast("上書きできませんでした。ファイルメニューから別のファイルに保存してください");
  } finally {
    saving = false;
  }
}

async function openHandle(handle: FileSystemFileHandle) {
  try {
    await openFile(await handle.getFile(), false, handle);
  } catch {
    toast("ファイルを開けませんでした");
  }
}

async function openFile(file: File | undefined, paste = false, handle?: FileSystemFileHandle) {
  if (!file) return;
  try {
    if (!paste && file.name.toLowerCase().endsWith(".paintproj")) {
      const s = JSON.parse(await file.text());
      if (
        !Number.isInteger(s.W) ||
        !Number.isInteger(s.H) ||
        !valid(s.W, s.H) ||
        !Number.isInteger(s.idx) ||
        !Array.isArray(s.layers) ||
        !s.layers[s.idx]
      )
        throw Error();
      const loaded: Layer[] = [];
      for (const { name, visible, opacity, c } of s.layers) {
        if (
          typeof name !== "string" ||
          typeof visible !== "boolean" ||
          !Number.isFinite(opacity) ||
          opacity < 0 ||
          opacity > 100 ||
          typeof c !== "string" ||
          !c.startsWith("data:image/png;base64,")
        )
          throw Error();
        let im = new Image();
        im.src = c;
        await im.decode();
        const image = canvas(s.W, s.H);
        ctx(image).drawImage(im, 0, 0);
        loaded.push({ name, visible, opacity, c: image });
      }
      change(() => {
        layers = loaded;
        idx = s.idx;
        W = s.W;
        H = s.H;
        sel = null;
        source = sourceFile(file, handle);
        fit();
      });
      return;
    }
    let im = await createImageBitmap(file);
    if (paste) return pasteImage(im);
    if (!valid(im.width, im.height)) return;
    change(() => {
      layers = [];
      idx = -1;
      resize(im.width, im.height);
      source = sourceFile(file, handle);
      layer("背景");
      ctx(active()).drawImage(im, 0, 0);
    });
  } catch {
    toast("画像を読み込めませんでした");
  }
}
let clip: HTMLCanvasElement | undefined;
async function copy() {
  let b = sel || { x: 0, y: 0, w: W, h: H };
  const image = canvas(b.w, b.h);
  ctx(image).drawImage(selected(), -b.x, -b.y);
  clip = image;
  try {
    const { promise, resolve, reject } = Promise.withResolvers<Blob>();
    const item = new ClipboardItem({ "image/png": promise });
    image.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG encoding failed"))));
    await navigator.clipboard.write([item]);
    toast("コピーしました");
  } catch {
    toast("アプリ内にコピーしました");
  }
}
function pasteImage(im: ImageBitmap | HTMLCanvasElement) {
  const w = Math.max(W, im.width),
    h = Math.max(H, im.height);
  const overflow = w > W || h > H;
  function apply(newLayer: boolean) {
    const grow = overflow && new FormData(form).get("grow") === "expand";
    if (grow && !valid(w, h)) return false;
    change(() => {
      if (grow) resize(w, h, 0, 0);
      if (newLayer) layer("貼り付け");
      const width = Math.min(W, im.width),
        height = Math.min(H, im.height);
      sel = { x: 0, y: 0, w: width, h: height, mask: maskRect(0, 0, width, height) };
      if (!newLayer) {
        // Keep the original layer intact under the paste until positioning is done.
        const part = canvas(width, height);
        ctx(part).drawImage(im, 0, 0);
        sel.paste = { index: idx, base: active(), part, placement: new DOMMatrix() };
        current().c = clone(active());
      }
      ctx(active()).drawImage(im, 0, 0);
      if (tool !== 0) toast("Mキーで貼り付けた画像を移動できます");
    });
  }
  modal(
    "貼り付け先を選択",
    '<div id="pasteTarget"></div>' +
      (overflow
        ? `<div>キャンバスを${w}×${h}pxに拡張しますか？</div>
           <div id="pasteSize" role="radiogroup" aria-label="キャンバスの拡張">
             <label><input type="radio" name="grow" value="clip">拡張しない</label>
             <label><input type="radio" name="grow" value="expand" checked>拡張する</label>
           </div>
           <small>拡張しない場合は、はみ出した部分が切り取られます。</small>`
        : ""),
    () => apply(true),
    "新しいレイヤー",
  );
  const target = $("#pasteTarget");
  target.textContent =
    "現在のレイヤー：" + current().name + (!current().visible ? "（非表示）" : "");
  const existing = button(
    $("form .row"),
    null,
    "現在のレイヤーに貼り付け",
    () => {
      if (apply(false) !== false) dialog.close();
    },
    "現在のレイヤー",
  );
  $("form .row").insertBefore(existing, $("form .primary"));
  if (overflow) {
    $("#pasteSize input:checked").focus();
    $("#pasteSize").onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        form.requestSubmit();
      }
    };
  } else $("form .primary").focus();
}
async function readClip() {
  try {
    for (let item of await navigator.clipboard.read()) {
      let t = item.types.find((s) => s.startsWith("image/"));
      if (t) return pasteImage(await createImageBitmap(await item.getType(t)));
    }
  } catch {}
  if (clip) pasteImage(clip);
  else toast("画像をコピーし、Ctrl+V で貼り付けてください");
}
function typing() {
  return (
    document.activeElement?.matches(
      "input[type=text],input:not([type]),input[type=number],textarea",
    ) || dialog.open
  );
}
window.addEventListener(
  "paste",
  (e) => {
    if (typing()) return;
    e.preventDefault();
    let f = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/"));
    if (f) void openFile(f, true);
    else if (clip) pasteImage(clip);
    else toast("画像がありません");
  },
  true,
);
$("#file").onchange = () => {
  const input = $("#file");
  void openFile(input.files?.[0]);
  input.value = "";
};
window.ondragover = (e) => e.preventDefault();
window.ondrop = async (e) => {
  e.preventDefault();
  const file = e.dataTransfer?.files[0];
  const item = Array.from(e.dataTransfer?.items ?? []).find((item) => item.kind === "file");
  const handle = await item?.getAsFileSystemHandle?.().catch(() => null);
  if (handle?.kind === "file" && handle instanceof FileSystemFileHandle) await openHandle(handle);
  else await openFile(file);
};
function maskRect(x: number, y: number, w: number, h: number) {
  let c = maskCanvas();
  ctx(c).fillRect(x, y, w, h);
  return c;
}
const point = (e: PointerEvent): [number, number] => {
  let r = stage.getBoundingClientRect();
  return [(e.clientX - r.x - X) / zoom, (e.clientY - r.y - Y) / zoom];
};
function hit(x: number, y: number): "move" | "scale" | "rotate" | undefined {
  if (!sel || tool !== 0) return;
  let [a, b] = handles(sel),
    dx = x * zoom + X - a,
    dy = y * zoom + Y - b;
  if (Math.abs(dy) < 10) {
    if (Math.abs(dx) < 10) return "scale";
    if (Math.abs(dx - 20) < 10) return "rotate";
  }
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  if (ctx(sel.mask).getImageData(Math.floor(x), Math.floor(y), 1, 1).data[3]) return "move";
}
function paint(d: Extract<Drag, { type: "paint" }>, x: number, y: number) {
  let g = ctx(d.ink);
  g.strokeStyle = g.fillStyle = color;
  g.lineCap = g.lineJoin = "round";
  g.lineWidth = size;
  if (tool === 6) {
    let n = Math.ceil(Math.max(Math.abs(x - d.px), Math.abs(y - d.py))) || 1;
    for (let i = 0; i <= n; i++)
      g.fillRect(
        Math.floor(d.px + ((x - d.px) * i) / n),
        Math.floor(d.py + ((y - d.py) * i) / n),
        1,
        1,
      );
  } else {
    g.beginPath();
    g.moveTo(d.px, d.py);
    g.lineTo(x, y);
    g.stroke();
    g.beginPath();
    g.arc(x, y, size / 2, 0, 7);
    g.fill();
  }
  d.px = x;
  d.py = y;
  let target = ctx(active());
  target.clearRect(0, 0, W, H);
  target.drawImage(d.base, 0, 0);
  target.save();
  target.globalAlpha = alpha / 100;
  if (tool === 7) target.globalCompositeOperation = "destination-out";
  target.drawImage(sel ? selected(d.ink) : d.ink, 0, 0);
  target.restore();
}
over.oncontextmenu = (e) => e.preventDefault();
// Use the same clipped rectangle for the preview and the final selection.
function updateRectangle(
  d: Extract<Drag, { type: "rectangle" }>,
  x: number,
  y: number,
  square: boolean,
) {
  let a = Math.round(d.x),
    b = Math.round(d.y);
  let w = Math.round(x) - a,
    h = Math.round(y) - b;
  if (square) {
    a = Math.max(0, Math.min(W, a));
    b = Math.max(0, Math.min(H, b));
    const left = x < a || (x === a && a === W);
    const up = y < b || (y === b && b === H);
    const side = Math.min(
      Math.round(Math.max(Math.abs(x - a), Math.abs(y - b))),
      left ? a : W - a,
      up ? b : H - b,
    );
    w = left ? -side : side;
    h = up ? -side : side;
  }
  const x0 = Math.max(0, Math.min(a, a + w));
  const y0 = Math.max(0, Math.min(b, b + h));
  const x1 = Math.min(W, Math.max(a, a + w));
  const y1 = Math.min(H, Math.max(b, b + h));
  d.area = x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}
stage.onpointerdown = (e) => {
  if (drag) return;
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  stage.setPointerCapture(e.pointerId);
  let [x, y] = point(e),
    ix = Math.floor(x),
    iy = Math.floor(y),
    action = hit(x, y);
  let d = { x, y, px: x, py: y, id: e.pointerId };
  if (e.button === 1 || tool === 11 || space) {
    drag = { ...d, type: "pan", left: X, top: Y, cx: e.clientX, cy: e.clientY };
    return;
  }
  if (action) {
    saveState(true);
    drag = { ...d, ...extract(), type: e.button === 2 ? "rotate" : action };
    return;
  }
  if (tool === 12) {
    magnify(zoom * (e.button === 2 ? 0.8 : 1.25), x * zoom + X, y * zoom + Y);
    return;
  }
  const outside = ix < 0 || iy < 0 || ix >= W || iy >= H;
  if (tool === 1 || (tool === 0 && outside && e.button === 0)) {
    sel = null;
    drag = { ...d, type: "rectangle", area: null };
    updateRectangle(drag, x, y, false);
    overlay();
    return;
  }
  if (outside) return;
  if (tool === 0) {
    saveState(true);
    drag = { ...d, ...extract(), type: "move" };
    return;
  }
  if (tool === 8) {
    let rgba = ctx(art).getImageData(ix, iy, 1, 1).data;
    setColor("#" + Array.from(rgba.slice(0, 3), (n) => n.toString(16).padStart(2, "0")).join(""));
    return;
  }
  if (tool === 4) {
    sel = bounds(flood(ix, iy));
    overlay();
    return;
  }
  if (tool === 9) {
    change(() => {
      let m = flood(ix, iy),
        g = ctx(m);
      g.globalCompositeOperation = "source-in";
      g.fillStyle = color;
      g.fillRect(0, 0, W, H);
      ctx(active()).drawImage(selected(m), 0, 0);
    });
    return;
  }
  if (tool <= 3) {
    sel = null;
    overlay();
    drag = { ...d, type: "select", points: [[x, y]] };
    return;
  }
  saveState();
  drag = { ...d, type: "paint", ink: canvas(), base: clone(active()) };
  paint(drag, x, y);
  draw();
};
stage.onpointermove = (e) => {
  let [x, y] = point(e),
    d = drag;
  $("#coords").textContent = Math.floor(x) + ", " + Math.floor(y) + " px";
  if (!d) {
    let action = hit(x, y);
    over.style.cursor =
      space || tool === 11
        ? "grab"
        : action === "rotate"
          ? "alias"
          : action === "scale"
            ? "nwse-resize"
            : (tool === 0 && x >= 0 && x < W && y >= 0 && y < H) || action
              ? "move"
              : tool === 12
                ? "zoom-in"
                : "crosshair";
    return;
  }
  if (e.pointerId !== d.id) return;
  let dx = x - d.x,
    dy = y - d.y;
  if (d.type === "pan") {
    X = d.left + e.clientX - d.cx;
    Y = d.top + e.clientY - d.cy;
    position();
    return;
  }
  if (d.type === "rectangle") {
    updateRectangle(d, x, y, e.shiftKey);
    overlay();
    return;
  }
  if (d.type === "select") {
    let m = maskCanvas(),
      g = ctx(m);
    if (tool === 2) {
      d.points.push([x, y]);
      g.beginPath();
      for (let p of d.points) g.lineTo(...p);
      g.fill();
    } else {
      const u = Math.round(d.x),
        v = Math.round(d.y);
      let w = Math.round(x) - u,
        h = Math.round(y) - v;
      if (e.shiftKey) {
        const left = w < 0 || (w === 0 && u === W);
        const up = h < 0 || (h === 0 && v === H);
        const s = Math.max(Math.abs(w), Math.abs(h));
        w = left ? -s : s;
        h = up ? -s : s;
      }
      g.beginPath();
      g.ellipse(u + w / 2, v + h / 2, Math.abs(w / 2), Math.abs(h / 2), 0, 0, Math.PI * 2);
      g.fill();
    }
    sel = bounds(m);
    overlay();
    return;
  }
  if (d.type === "paint") paint(d, x, y);
  else {
    let b = d.selection,
      m = new DOMMatrix();
    if (d.type === "move") m.translateSelf(Math.round(dx), Math.round(dy));
    else if (!b) return;
    else if (d.type === "scale") {
      let sx = Math.max(1, b.w + Math.round(dx)) / b.w,
        sy = Math.max(1, b.h + Math.round(dy)) / b.h;
      if (e.shiftKey) sx = sy = Math.abs(sx - 1) > Math.abs(sy - 1) ? sx : sy;
      m.translateSelf(b.x, b.y).scaleSelf(sx, sy).translateSelf(-b.x, -b.y);
    } else {
      let cx = b.x + b.w / 2,
        cy = b.y + b.h / 2,
        a = ((Math.atan2(y - cy, x - cx) - Math.atan2(d.y - cy, d.x - cx)) * 180) / Math.PI;
      if (e.shiftKey) a = Math.round(a / 15) * 15;
      m.translateSelf(cx, cy).rotateSelf(a).translateSelf(-cx, -cy);
    }
    transform(d, m);
  }
  draw();
};
stage.onpointerup = (e) => {
  if (drag?.type !== "rectangle" || drag.id !== e.pointerId) return;
  updateRectangle(drag, ...point(e), e.shiftKey);
  const area = drag.area;
  drag = null;
  if (area) sel = { ...area, mask: maskRect(area.x, area.y, area.w, area.h) };
  overlay();
};
stage.onlostpointercapture = (e) => {
  if (drag?.id === e.pointerId) {
    drag = null;
    refresh();
  }
};
stage.onwheel = (e) => {
  e.preventDefault();
  if (drag) return;
  let r = stage.getBoundingClientRect(),
    delta = e.deltaY * (e.deltaMode ? 18 : 1);
  if (e.ctrlKey || e.metaKey)
    magnify(zoom * Math.exp(-delta * 0.002), e.clientX - r.left, e.clientY - r.top);
  else {
    X -= e.deltaX + (e.shiftKey ? delta : 0);
    if (!e.shiftKey) Y -= delta;
    position();
  }
};
async function open() {
  if (typeof showOpenFilePicker !== "function") return $("#file").click();
  try {
    const [handle] = await showOpenFilePicker({
      types: [{ description: "画像・プロジェクト", accept: fileTypes }],
    });
    await openHandle(handle);
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "AbortError")) $("#file").click();
  }
}
function clearSelection() {
  sel = null;
  overlay();
}
function help() {
  modal(
    "操作ガイド",
    '<div style="line-height:2">S を 650 ms 以内に連打して選択ツールを切り替えます。<br>Shift を押しながらドラッグすると正方形・真円になります。<br>選択ツールでは範囲内からも選択し直せます。Mで移動ツールに切り替え、ドラッグで移動、右下の四角で拡縮、丸で回転。Shift で縦横比固定・15° 刻みの回転。<br>ホイールで移動、Ctrl＋ホイールでズーム。Space＋ドラッグで表示位置を移動。<br>レイヤー名はダブルクリックで変更できます。<br>PNG は表示結果、プロジェクトはレイヤーを保存します。</div>',
    () => {},
    "閉じる",
  );
  $("form button").remove();
}
const menus: Record<string, [string, () => void, string?][]> = {
  ファイル: [
    ["新規作成", () => dimensions(0)],
    ["開く", open, "Ctrl+O"],
    ["保存", save, "Ctrl+S"],
    ["PNG で保存", exportPNG, "Ctrl+Shift+S"],
    ["プロジェクトを保存", () => download(projectBlob(), ".paintproj")],
  ],
  編集: [
    ["元に戻す", () => undo(), "Ctrl+Z"],
    ["やり直し", () => undo(true), "Ctrl+Y"],
    ["コピー", copy, "Ctrl+C"],
    ["貼り付け", readClip, "Ctrl+V"],
    ["全選択", all, "Ctrl+A"],
    ["選択解除", clearSelection, "Esc"],
    ["削除", () => erase(), "Delete"],
    ["塗りつぶし", () => erase(true), "Backspace"],
  ],
  画像: [
    ["選択範囲でクロップ", crop, "Ctrl+Shift+X"],
    ["リサイズ", () => dimensions(1), "Ctrl+R"],
    ["キャンバスサイズ", () => dimensions(2), "Ctrl+Shift+R"],
    ["アウトライン", outline],
    ["中央寄せ", center],
  ],
  レイヤー: [
    ["新規レイヤー", add],
    ["複製", duplicate],
    ["上へ移動", () => swap(1)],
    ["下へ移動", () => swap(-1)],
    ["下と結合", merge],
    ["削除", removeLayer],
  ],
  表示: [
    ["全体を表示", fit, "Ctrl+0"],
    ["実際のサイズ", () => magnify(1), "Ctrl+1"],
    [
      "ピクセルグリッド切替",
      () => {
        grid = !grid;
        overlay();
      },
    ],
    ["操作ガイド", help, "?"],
  ],
};
function closeMenu() {
  $(".menu")?.remove();
}
document.addEventListener("pointerdown", (e) => {
  if (e.target instanceof Element && !e.target.closest(".menu,nav")) closeMenu();
});
for (let [name, entries] of Object.entries(menus))
  button(
    $("nav"),
    null,
    name,
    (b) => {
      let same = $(".menu")?.dataset.name === name;
      closeMenu();
      if (same) return;
      let p = el("div");
      p.className = "menu";
      p.dataset.name = name;
      p.style.left = b.getBoundingClientRect().left + "px";
      p.style.top = "48px";
      for (let [label, fn, key] of entries)
        button(
          p,
          null,
          label,
          () => {
            closeMenu();
            fn();
          },
          label + "<small>" + (key || "") + "</small>",
        );
      document.body.append(p);
    },
    name,
  );
let quick = $("#quick");
button(quick, "undo-2", "元に戻す", () => undo()).id = "undo";
button(quick, "redo-2", "やり直し", () => undo(true)).id = "redo";
divider(quick);
button(quick, "folder-open", "開く", open, "開く");
button(quick, "download", "保存", save, "保存", "primary");
document.querySelectorAll<HTMLButtonElement>("#tools button").forEach((button, i) => {
  button.onclick = () => {
    button.blur();
    choose(i);
  };
});
$("#colorHead").insertAdjacentHTML("afterbegin", icon("palette", 17));
$("#layerHead").insertAdjacentHTML("afterbegin", icon("layers", 17));
button($("#pip"), "pipette", "カラーピッカー", () => choose(8));
button($("#layerHead"), "plus", "新規レイヤー", add);
for (let [id, ic, n, f] of [
  ["new", "square-plus", "追加", add],
  ["dup", "copy", "複製", duplicate],
  ["up", "arrow-up", "上へ", () => swap(1)],
  ["down", "arrow-down", "下へ", () => swap(-1)],
  ["merge", "combine", "下と結合", merge],
  ["remove", "trash-2", "削除", removeLayer],
] as const)
  button($("#actions"), ic, n, f).id = id;
let bar = $("footer");
bar.innerHTML =
  icon("scan", 15) +
  '<span id="dims"></span><b></b>' +
  icon("crosshair", 15) +
  '<span id="coords">0, 0 px</span><span id="selection" class="optional"></span><span class="grow"></span>';
button(bar, "minus", "縮小", () => magnify(zoom / 1.25));
bar.insertAdjacentHTML(
  "beforeend",
  '<input id="scale" aria-label="ズーム" type="range" min="-5" max="6" step=".01">',
);
button(bar, "plus", "拡大", () => magnify(zoom * 1.25));
bar.insertAdjacentHTML("beforeend", '<output id="percent"></output><b></b>');
button(bar, "maximize", "全体を表示", fit);
$("#scale").oninput = () => magnify(2 ** $("#scale").valueAsNumber);
let lastS = -Infinity,
  count = 0;
window.onkeydown = (e) => {
  if (typing() || e.isComposing) return;
  if (e.key === "Escape" && $(".menu")) {
    closeMenu();
    return;
  }
  let k = e.key.toLowerCase(),
    ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && k === "v") return;
  let commands: Record<string, (() => void) | null> = ctrl
    ? {
        a: all,
        c: copy,
        s: e.shiftKey ? exportPNG : save,
        o: open,
        z: () => undo(e.shiftKey),
        y: () => undo(true),
        r: () => dimensions(e.shiftKey ? 2 : 1),
        x: e.shiftKey ? crop : null,
        0: fit,
        1: () => magnify(1),
      }
    : {
        escape: clearSelection,
        delete: () => erase(),
        backspace: () => erase(true),
        " ": () => (space = true),
        "?": help,
        s: () => {
          let now = performance.now();
          count = now - lastS < 650 ? (count % 4) + 1 : 1;
          lastS = now;
          choose(count);
        },
      };
  let t = toolList.findIndex((a) => a[2].toLowerCase() === k),
    fn = commands[k] || (!ctrl && t >= 0 ? () => choose(t) : null);
  if (fn) {
    e.preventDefault();
    closeMenu();
    if (!drag && !e.repeat) fn();
  }
};
window.onkeyup = (e) => {
  if (e.key === " ") space = false;
};
window.onblur = () => (space = false);
new ResizeObserver(() => {
  over.width = stage.clientWidth;
  over.height = stage.clientHeight;
  fit();
}).observe(stage);
layer("背景");
choose(5);
setColor(color);
fit();
refresh();

interface FileLaunchQueue {
  setConsumer(callback: (launch: { files: FileSystemFileHandle[] }) => void): void;
}

const { launchQueue } = window as Window & { launchQueue?: FileLaunchQueue };
launchQueue?.setConsumer(({ files }) => {
  if (files[0]) void openHandle(files[0]);
});
