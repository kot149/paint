// A deterministic illustration, painted directly into four independent layers.
function sunset() {
  let seed = 177,
    rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let c;
  function next(name) {
    c = layer(name).c.getContext("2d");
  }
  function gradient(y, h, colors) {
    let g = c.createLinearGradient(0, y, 0, y + h);
    colors.forEach((color, i) =>
      g.addColorStop(i / (colors.length - 1), color),
    );
    return g;
  }
  function box(x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function poly(points, color) {
    c.fillStyle = color;
    c.beginPath();
    for (let p of points) c.lineTo(...p);
    c.fill();
  }
  function noise(amount) {
    let pixels = c.getImageData(0, 0, W, H),
      d = pixels.data;
    for (let i = 0; i < d.length; i += 4) {
      let k = (rand() - 0.5) * amount;
      for (let j = 0; j < 3; j++) d[i + j] += k;
    }
    c.putImageData(pixels, 0, 0);
  }
  next("夕空");
  box(
    0,
    0,
    W,
    H,
    gradient(0, 525, ["#805f91", "#e67e87", "#ffac78", "#ffda91"]),
  );
  let glow = c.createRadialGradient(697, 300, 95, 697, 300, 360);
  glow.addColorStop(0, "#ffdb8388");
  glow.addColorStop(1, "#ff976000");
  box(0, 0, W, H, glow);
  c.fillStyle = "#fff1b8";
  c.beginPath();
  c.arc(697, 302, 110, 0, 7);
  c.fill();
  for (let i = 0; i < 34; i++) {
    let x = rand() * 1400 - 100,
      y = rand() * 285 + 35;
    if (x > 470 && x < 830 && y < 235) continue;
    let w = 40 + rand() * 240;
    for (let j = 0; j < 16; j++) {
      let a = x + rand() * w * 0.7,
        b = y + rand() * 13;
      poly(
        [
          [a, b],
          [a + w * 0.6, b - 3],
          [a + 35, b - 3 - rand() * 6],
        ],
        "#ffd19935",
      );
    }
  }
  noise(16);
  function pine(x, y, h, color) {
    box(x - h * 0.012, y - h, h * 0.024, h, color);
    for (let j = 0; j < 26; j++) {
      let t = j / 29,
        r = h * (0.02 + 0.15 * t),
        b = y - h * (1 - t * 0.93);
      for (let s of [-1, 1]) {
        let w = s * r * (0.55 + rand() * 0.55);
        poly(
          [
            [x, b - h * 0.05],
            [x + w * 0.62, b + h * 0.034],
            [x + w, b + h * 0.067],
            [x + w * 0.65, b + h * 0.06],
            [x + w * 0.82, b + h * 0.085],
            [x, b + h * 0.055],
          ],
          color,
        );
      }
    }
  }
  function ridge(ys, color, trees = 0, base = 526) {
    let path = [[0, base]],
      jitter = 0;
    for (let x = 0; x < W; x++) {
      let u = (x / W) * (ys.length - 1),
        i = Math.floor(u);
      jitter = jitter * 0.94 + (rand() - 0.5) * 3;
      let y =
        ys[i] +
        (ys[i + 1] - ys[i]) * (u - i) +
        jitter +
        Math.sin(x / 19) * 4 +
        Math.sin(x / 7) * 1.5;
      path.push([x, y]);
      if (trees && rand() < 0.35) pine(x, y + 3, rand() * trees + 4, color);
    }
    poly([...path, [W, base]], color);
  }
  next("山並み");
  ridge(
    [
      318, 277, 325, 289, 337, 312, 258, 324, 360, 336, 365, 310, 284, 322, 233,
      295, 297,
    ],
    "#de7974",
  );
  ridge(
    [278, 320, 347, 372, 336, 372, 404, 375, 411, 381, 324, 354, 306, 271],
    "#af5969",
  );
  ridge([342, 381, 397, 428, 451, 434, 414, 390, 341, 357, 319], "#794461", 7);
  ridge([304, 361, 375, 425, 453, 479, 500, 522, 532, 530, 537], "#503858", 15);
  ridge([541, 540, 535, 529, 515, 488, 466, 460, 419, 406, 362], "#382f50", 24);
  noise(15);
  next("湖面");
  box(
    0,
    520,
    1200,
    280,
    gradient(520, 280, ["#ffb180", "#da7376", "#784764", "#343054"]),
  );
  for (let i = 0; i < 4500; i++) {
    let t = rand(),
      y = 520 + t * 280,
      x = rand() * 1200;
    box(
      x,
      y,
      rand() * (20 + t * 80),
      rand() * 2 + 0.3,
      rand() < 0.51 ? "#59295038" : "#ffc48d37",
    );
  }
  for (let i = 0; i < 460; i++) {
    let t = rand(),
      w = rand() * 68 + 2;
    box(
      697 + (rand() - rand()) * (75 + t * 126) - w / 2,
      521 + t * 265,
      w,
      rand() * 2 + 0.6,
      "rgba(255,238,164," + (1 - t) * 0.92 + ")",
    );
  }
  noise(20);
  next("森と鳥");
  let dark = "#191c36";
  ridge(
    [
      519, 557, 594, 635, 703, 736, 792, 835, 842, 844, 841, 820, 772, 684, 625,
      601, 562,
    ],
    dark,
    29,
    801,
  );
  for (let i = 0; i < 95; i++) {
    let x = rand() ** 1.6 * 417;
    pine(x, 563 + x * 0.49, (1 - x / 460) * (30 + rand() * 240), dark);
  }
  for (let i = 0; i < 90; i++) {
    let x = rand() ** 1.6 * 280;
    pine(1200 - x, 606 + x * 0.6, (1 - x / 300) * (20 + rand() * 210), dark);
  }
  for (let [x, y, w] of [
    [382, 214, 19],
    [438, 180, 25],
    [482, 218, 12],
    [524, 163, 13],
    [356, 169, 10],
    [465, 136, 9],
  ]) {
    c.beginPath();
    c.moveTo(x - w, y - w * 0.38);
    c.quadraticCurveTo(x - w * 0.42, y - w * 0.4, x, y);
    c.quadraticCurveTo(x + w * 0.26, y - w * 0.49, x + w, y - w * 0.55);
    c.quadraticCurveTo(x + w * 0.39, y - w * 0.31, x, y + w * 0.21);
    c.quadraticCurveTo(x - w * 0.43, y - w * 0.23, x - w, y - w * 0.38);
    c.fillStyle = dark;
    c.fill();
  }
  noise(10);
}
