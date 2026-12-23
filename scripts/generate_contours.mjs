// Draws the topographic map of the theme «Origen»: level curves of an invented mountain range.
// Being cuts of one same surface, they never cross. Output: frontend/src/assets/temas/contornos.svg
import { writeFileSync } from 'node:fs';
const [W, H, CELL] = [480, 960, 12];
const peaks = [[395, 150, 150, 110, 1], [110, 330, 130, 150, 0.72], [330, 560, 170, 120, 0.86], [70, 800, 150, 130, 0.95], [430, 880, 110, 140, 0.6], [240, 60, 90, 80, -0.25], [250, 720, 90, 110, -0.2]];
const height = (x, y) => peaks.reduce((sum, [px, py, a, b, h]) => sum + h * Math.exp(-(((x - px) / a) ** 2) - ((y - py) / b) ** 2), 0)
  + 0.05 * Math.sin(x / 46 + y / 70) + 0.035 * Math.cos(x / 31 - y / 52);
const curves = [];
for (let level = 0.08, n = 0; level < 1.1; level += 0.085, n += 1) {
  const links = new Map();
  const join = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) links.set(p.id, [...(links.get(p.id) || []), q]); points.set(a.id, a); points.set(b.id, b); };
  const points = new Map();
  for (let gx = 0; gx < W / CELL; gx += 1) for (let gy = 0; gy < H / CELL; gy += 1) {
    const at = (i, j) => height((gx + i) * CELL, (gy + j) * CELL) - level;
    const v = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)];
    const corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const cuts = [];
    for (let e = 0; e < 4; e += 1) {
      const f = (e + 1) % 4;
      if (v[e] > 0 === v[f] > 0) continue;
      const t = v[e] / (v[e] - v[f]);
      const x = (gx + corners[e][0] + t * (corners[f][0] - corners[e][0])) * CELL;
      const y = (gy + corners[e][1] + t * (corners[f][1] - corners[e][1])) * CELL;
      cuts.push({ x, y, id: `${x.toFixed(2)},${y.toFixed(2)}` });
    }
    for (let i = 0; i + 1 < cuts.length; i += 2) join(cuts[i], cuts[i + 1]);
  }
  const seen = new Set();
  const walk = (start) => { const line = [start]; seen.add(start.id); let next; while ((next = links.get(line.at(-1).id).find((p) => !seen.has(p.id)))) { line.push(next); seen.add(next.id); } return line; };
  const ends = [...points.values()].filter((p) => links.get(p.id).length === 1);
  for (const p of [...ends, ...points.values()]) {
    if (seen.has(p.id)) continue;
    const line = walk(p);
    if (line.length < 5) continue;
    const closed = links.get(p.id).length > 1;
    const thin = line.filter((_, i) => i % 2 === 0 || i === line.length - 1);
    const n0 = (v) => Math.round(v);
    let d = `M${n0(thin[0].x)} ${n0(thin[0].y)}`;
    for (let i = 1; i < thin.length - 1; i += 1) d += `Q${n0(thin[i].x)} ${n0(thin[i].y)} ${n0((thin[i].x + thin[i + 1].x) / 2)} ${n0((thin[i].y + thin[i + 1].y) / 2)}`;
    curves.push([n % 4 === 0, `${d}${closed ? 'Z' : `L${n0(thin.at(-1).x)} ${n0(thin.at(-1).y)}`}`]);
  }
}
const group = (main) => curves.filter(([m]) => m === main).map(([, d]) => d).join('');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" fill="none" stroke="#4B5A2A"><path stroke-opacity=".15" d="${group(false)}"/><path stroke-opacity=".3" stroke-width="1.3" d="${group(true)}"/></svg>`;
writeFileSync(new URL('../frontend/src/assets/temas/contornos.svg', import.meta.url), svg);
console.log(`${curves.length} curves, ${(svg.length / 1024).toFixed(1)} KB`);
