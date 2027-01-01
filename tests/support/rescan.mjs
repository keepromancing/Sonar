// Turns the last line of a 3D scan's report back into the scan, to work on what a real phone heard:
//   const scanner = rescan(report); scanner.room();
import '../../app/scan.js';
const { Scanner, PACK } = globalThis.Scan;

export function rescan(report) {
  const [cell, mean, ...rows] = report.trim().split('\n').at(-1).trim().split('.');
  const scanner = new Scanner({ cell: +cell / 1e6 });
  const at = (sign) => PACK.signs.indexOf(sign);
  const part = (text, i) => (at(text[i]) * 64 + at(text[i + 1])) / 4096;
  const edge = (j) => Math.round((PACK.from + j * PACK.piece) / scanner.cell);
  scanner.mean = new Float32Array(mean.length);
  for (const text of rows) {
    const yaw = part(text, 0) * 2 * Math.PI, pitch = (part(text, 2) - 0.5) * Math.PI;
    const v = new Float32Array(mean.length);
    for (let j = 0; j < PACK.pieces; j++) {
      const two = at(text[4 + (j >> 1)]);
      v.fill((j % 2 ? two & 7 : two >> 3) / 7, edge(j), edge(j + 1));
    }
    scanner.pings.push({ u: [Math.cos(yaw) * Math.cos(pitch), Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch)], v });
    for (let i = 0; i < v.length; i++) scanner.mean[i] += v[i] / rows.length;
  }
  scanner.fine = Float32Array.from(mean, (sign) => at(sign) / 63); // the average came along in full
  scanner.redraw();
  return scanner;
}
