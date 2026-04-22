#!/usr/bin/env node
/**
 * Creates a circular favicon from the source PNG.
 * Zooms out slightly (shows ~92% of image) and clips to circle.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcPath = path.join(__dirname, '../public/favicon_orig.png');
const outPath = path.join(__dirname, '../public/favicon.svg');

const buffer = fs.readFileSync(srcPath);
const base64 = buffer.toString('base64');
const dataUri = `data:image/png;base64,${base64}`;

// SVG: 32x32 viewBox, circle clip. scale 1.15 = zoom in (enlarge center within circle)
const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 32 32">
  <defs>
    <clipPath id="circle">
      <circle cx="16" cy="16" r="16"/>
    </clipPath>
  </defs>
  <g clip-path="url(#circle)">
    <g transform="translate(16,16) scale(1.25) translate(-16,-16)">
      <image href="${dataUri}" x="0" y="0" width="32" height="32" preserveAspectRatio="xMidYMid slice"/>
    </g>
  </g>
</svg>`;

fs.writeFileSync(outPath, svg);
console.log('Created favicon.svg (circular, zoomed out slightly)');
