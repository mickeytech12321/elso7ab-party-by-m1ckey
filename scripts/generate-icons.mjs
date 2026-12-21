/**
 * Generates PWA PNG icons from the inline bus SVG.
 * Runs automatically via predev/prebuild so binary icons stay out of git.
 */
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';

const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 512 512'><rect width='512' height='512' rx='96' fill='#0A0E1A'/><g transform='translate(66,86) scale(3.17)'><circle cx='18' cy='16' r='3.5' fill='#2DD4BF'/><circle cx='100' cy='12' r='3' fill='#FBBF24'/><rect x='86' y='22' width='7' height='3.5' rx='1.5' fill='#FB7185'/><polygon points='60,6 76,34 44,34' fill='#FB7185' stroke='#0A0E1A' stroke-width='3'/><circle cx='60' cy='6' r='5' fill='#FBBF24' stroke='#0A0E1A' stroke-width='3'/><rect x='12' y='36' width='96' height='58' rx='14' fill='#182036' stroke='#2DD4BF' stroke-width='4'/><rect x='12' y='72' width='96' height='8' fill='#2DD4BF'/><rect x='20' y='44' width='20' height='22' rx='5' fill='#0D1326'/><circle cx='30' cy='55' r='6' fill='#FBBF24'/><rect x='44' y='44' width='20' height='22' rx='5' fill='#0D1326'/><circle cx='54' cy='55' r='6' fill='#FB7185'/><rect x='68' y='44' width='20' height='22' rx='5' fill='#0D1326'/><circle cx='78' cy='55' r='6' fill='#5EEAD4'/><circle cx='24' cy='86' r='3.5' fill='#FBBF24'/><circle cx='96' cy='86' r='3.5' fill='#FBBF24'/><circle cx='32' cy='98' r='8' fill='#0A0E1A' stroke='#94A3C7' stroke-width='3'/><circle cx='88' cy='98' r='8' fill='#0A0E1A' stroke='#94A3C7' stroke-width='3'/></g></svg>`;

await mkdir('public/icons', { recursive: true });
const buf = Buffer.from(svg);
await sharp(buf).resize(192, 192).png().toFile('public/icons/icon-192.png');
await sharp(buf).resize(512, 512).png().toFile('public/icons/icon-512.png');
await sharp(buf).resize(512, 512).png().toFile('public/icons/icon-maskable-512.png');
await sharp(buf).resize(180, 180).png().toFile('public/icons/apple-touch-icon.png');
console.log('PWA icons generated');
