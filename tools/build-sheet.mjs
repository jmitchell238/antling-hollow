/** Writes the whole sprite sheet as one SVG, ready to upload to Figma, plus its layout for the game. */
import { readFileSync, writeFileSync } from 'node:fs';

const [out = 'sheet.svg'] = process.argv.slice(2);
const sheet = new Function(`${readFileSync(new URL('./sprite-svg.js', import.meta.url), 'utf-8')}\nreturn sheet();`)();
const width = Math.max(...sheet.map((r) => r.cells.length * r.size));
const height = sheet.reduce((h, r) => h + r.size, 0);
const defs = [];
const groups = [];
for (const row of sheet) {
  row.cells.forEach((cell, i) => {
    const parts = /<defs>(.*?)<\/defs>(.*)<\/svg>$/s.exec(cell.svg());
    defs.push(parts[1]);
    groups.push(`<g id="${cell.name}" transform="translate(${i * row.size} ${row.y}) scale(${row.size / 100})">${parts[2]}</g>`);
  });
}
writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs>${defs.join('')}</defs>${groups.join('')}</svg>`);
console.log(width, height, groups.length, 'cells');
