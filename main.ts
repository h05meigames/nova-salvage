// NOVA SALVAGE — the hand-in program (Node 22, standard library only).
//
// Copies game/ and screenshots/ from this repository into the output
// directory and writes dossier.json there with buildDossier from
// vendor/makefun-game.ts. Outside the grader, MAKEFUN_OUTPUT_DIR stands
// in for /output:
//
//   MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The output is deterministic: files are copied in sorted path order and
// the dossier is a pure function of the copied tree, so two runs over
// the same repository produce byte-identical output.

import { buildDossier } from './vendor/makefun-game.ts';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
};

function copyTreeSorted(from: string, to: string): void {
  // cpSync already walks deterministically enough for the dossier (which
  // sorts its own listing), but sorting here keeps the on-disk tree
  // identical between runs on every filesystem.
  mkdirSync(to, { recursive: true });
  const names = readdirSync(from).sort();
  for (const name of names) {
    const src = join(from, name);
    const dst = join(to, name);
    if (statSync(src).isDirectory()) {
      copyTreeSorted(src, dst);
    } else {
      cpSync(src, dst);
    }
  }
}

function main(): void {
  const gameDir = join(repoRoot, 'game');
  if (!existsSync(gameDir) || !statSync(gameDir).isDirectory()) {
    throw new Error(`main.ts: no game/ directory next to ${repoRoot}`);
  }

  // Start from a clean output directory so stale files can never leak in.
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  copyTreeSorted(gameDir, join(outDir, 'game'));
  const shotsDir = join(repoRoot, 'screenshots');
  if (existsSync(shotsDir) && statSync(shotsDir).isDirectory()) {
    copyTreeSorted(shotsDir, join(outDir, 'screenshots'));
  }

  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log(`wrote ${join(outDir, 'dossier.json')} (${dossier.length} bytes)`);
}

main();
