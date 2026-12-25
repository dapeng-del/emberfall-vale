// Emberfall Vale hand-in program (Node 22, standard library only).
// Copies the static game and its screenshots into the output folder,
// then asks the vendored make.fun library to summarise them as
// dossier.json for the judge. Run locally with:
//   MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const ENTRY_DIR = fileURLToPath(new URL('.', import.meta.url));
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const GAME_NAME = 'Emberfall Vale';

function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
}

function countFiles(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    total += entry.isDirectory() ? countFiles(join(dir, entry.name)) : 1;
  }
  return total;
}

function stageEntry(): void {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  copyTree(join(ENTRY_DIR, 'game'), join(OUTPUT_DIR, 'game'));
  const shots = join(ENTRY_DIR, 'screenshots');
  if (existsSync(shots)) copyTree(shots, join(OUTPUT_DIR, 'screenshots'));
  else mkdirSync(join(OUTPUT_DIR, 'screenshots'), { recursive: true });
  console.log(`${GAME_NAME}: staged ${countFiles(join(OUTPUT_DIR, 'game'))} game files`);
}

const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

stageEntry();
try {
  const dossier = buildDossier(OUTPUT_DIR, CAPS);
  const target = join(OUTPUT_DIR, 'dossier.json');
  writeFileSync(target, dossier);
  console.log(`${GAME_NAME}: dossier written (${statSync(target).size} bytes)`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`${GAME_NAME}: dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
