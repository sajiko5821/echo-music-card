#!/usr/bin/env node
/**
 * Generates echo-music-card-dev.js from echo-music-card.js so local changes
 * can be tested on Home Assistant alongside the production card without
 * customElements / global scope / card picker name collisions.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcPath = path.join(rootDir, 'echo-music-card.js');
const outPath = path.join(rootDir, 'echo-music-card-dev.js');

const DEV_TAG = 'echo-music-card-dev';
const DEV_NAME = 'Echo Music Card (Dev)';

let code = fs.readFileSync(srcPath, 'utf8');

// 1. Replace primary custom element registration
const defineRegex = /customElements\.define\(\s*['"]echo-music-card['"]\s*,\s*EchoMusicCard\s*\);/;
if (!defineRegex.test(code)) {
  throw new Error('Could not find customElements.define("echo-music-card", EchoMusicCard) in echo-music-card.js');
}
code = code.replace(
  defineRegex,
  `if (!customElements.get('${DEV_TAG}')) {\n  customElements.define('${DEV_TAG}', EchoMusicCard);\n}`
);

// 2. Remove legacy spotify-show-card alias so it never collides with prod
const aliasRegex = /\n*\/\/ Backward compatibility alias[^\n]*\nif\s*\(\s*!customElements\.get\(\s*['"]spotify-show-card['"]\s*\)\s*\)\s*\{\s*customElements\.define\([^\n]+\);\s*\}\n*/;
if (aliasRegex.test(code)) {
  code = code.replace(aliasRegex, '\n\n');
}

// 3. Update window.customCards registration (and prevent duplicate entries)
const customCardsRegex = /window\.customCards\.push\(\{\s*type:\s*['"]echo-music-card['"],\s*name:\s*['"]Echo Music Card['"],\s*description:\s*(['"`])([\s\S]*?)\1\s*\}\);/;
if (!customCardsRegex.test(code)) {
  throw new Error('Could not find window.customCards.push entry for echo-music-card in echo-music-card.js');
}
code = code.replace(
  customCardsRegex,
  (_, quote, desc) =>
    `if (!window.customCards.some((c) => c.type === '${DEV_TAG}')) {\n` +
    `  window.customCards.push({\n` +
    `    type: '${DEV_TAG}',\n` +
    `    name: '${DEV_NAME}',\n` +
    `    description: ${quote}[DEV] ${desc}${quote}\n` +
    `  });\n` +
    `}`
);

// 4. Namespace console log prefixes for easier debugging
code = code.replaceAll('[EchoMusicCard]', '[EchoMusicCardDev]');

// 5. Wrap in an IIFE so class EchoMusicCard never collides in global scope
const header =
  `// AUTO-GENERATED DEV BUILD — do not edit directly.\n` +
  `// Generated from echo-music-card.js by scripts/build-dev.mjs\n` +
  `// Use \`type: custom:${DEV_TAG}\` in Home Assistant.\n` +
  `(() => {\n'use strict';\n\n`;
const footer = `\n})();\n`;

fs.writeFileSync(outPath, header + code + footer, 'utf8');
console.log(`Generated ${path.relative(rootDir, outPath)} (tag: <${DEV_TAG}>, type: custom:${DEV_TAG})`);
