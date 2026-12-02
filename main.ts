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
//
// IMPORTANT (grader fix, 2 Dec 2026): in the grader /output is a
// root-owned mount point that the program (uid 65534) must NEVER delete,
// recreate, or chmod. The previous version called
// rmSync(outDir, { recursive: true, force: true }) on /output itself,
// which failed with EACCES and exited 1. This version only ever removes
// the ENTRIES INSIDE outDir, never outDir itself, and never calls
// rmSync / mkdirSync / chmodSync on outDir itself. The caller (grader)
// guarantees outDir already exists.
//
// A second grader detail: the repository is mounted read-only at /bot,
// so copied files arrive with mode 0444. The grader reads the output as
// another user, so every copied file is set to 0644 and every copied
// directory to 0755.

import { buildDossier } from './vendor/makefun-game.ts';
import {
  chmodSync,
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

// Remove only the entries inside `dir`, never `dir` itself.
function cleanChildren(dir: string): void {
  const names = readdirSync(dir).sort();
  for (const name of names) {
    rmSync(join(dir, name), { recursive: true, force: true });
  }
}

function copyTreeSorted(from: string, to: string): void {
  // `to` is always a child of outDir (game/ or screenshots/ or deeper),
  // never outDir itself, so creating/chmodding it here is safe.
  mkdirSync(to, { recursive: true });
  chmodSync(to, 0o755);
  const names = readdirSync(from).sort();
  for (const name of names) {
    const src = join(from, name);
    const dst = join(to, name);
    if (statSync(src).isDirectory()) {
      copyTreeSorted(src, dst);
    } else {
      cpSync(src, dst);
      chmodSync(dst, 0o644);
    }
  }
}

// Belt-and-braces pass after copying: walk every child of `dir` and force
// files to 0644 / directories to 0755, in case any copy path above left a
// mode behind (e.g. a file copied from the read-only /bot tree). Never
// touches `dir` itself.
function normalizeModes(dir: string): void {
  const names = readdirSync(dir).sort();
  for (const name of names) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      normalizeModes(p);
      chmodSync(p, 0o755);
    } else {
      chmodSync(p, 0o644);
    }
  }
}

function main(): void {
  const gameDir = join(repoRoot, 'game');
  if (!existsSync(gameDir) || !statSync(gameDir).isDirectory()) {
    throw new Error(`main.ts: no game/ directory next to ${repoRoot}`);
  }

  // outDir must already exist (the grader mounts /output for us). We
  // deliberately do NOT rmSync/mkdirSync/chmod it: it is not ours to
  // remove or recreate. Start from a clean output directory by clearing
  // only its contents, so stale files can never leak in.
  if (!existsSync(outDir) || !statSync(outDir).isDirectory()) {
    throw new Error(
      `main.ts: output directory does not exist (expected the grader to provide it): ${outDir}`,
    );
  }
  cleanChildren(outDir);

  copyTreeSorted(gameDir, join(outDir, 'game'));
  const shotsDir = join(repoRoot, 'screenshots');
  if (existsSync(shotsDir) && statSync(shotsDir).isDirectory()) {
    copyTreeSorted(shotsDir, join(outDir, 'screenshots'));
  }
  normalizeModes(outDir);

  const dossier = buildDossier(outDir, caps);
  const dossierPath = join(outDir, 'dossier.json');
  writeFileSync(dossierPath, dossier);
  chmodSync(dossierPath, 0o644);
  console.log(`wrote ${dossierPath} (${dossier.length} bytes)`);
}

main();
