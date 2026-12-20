// Aurora Rescue — Alpine Night Flight: hand-in program for make.fun.
// Copies game/ and screenshots/ into the output directory and writes
// dossier.json with the kit's buildDossier, byte for byte reproducible.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function handIn(): void {
  // Fail loudly here rather than handing in a hollow entry.
  if (!existsSync(join(here, 'game', 'index.html'))) {
    throw new Error('game/index.html is missing — nothing to hand in');
  }
  const shots = readdirSync(join(here, 'screenshots')).filter((n) => !n.startsWith('.'));
  if (shots.length < 3 || shots.length > 4) {
    throw new Error(`screenshots/ must hold 3 or 4 images, found ${shots.length}`);
  }
  mkdirSync(outDir, { recursive: true });
  for (const part of ['game', 'screenshots']) {
    rmSync(join(outDir, part), { recursive: true, force: true });
    cpSync(join(here, part), join(outDir, part), { recursive: true });
  }
  const dossier = buildDossier(here, CAPS);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log(`Aurora Rescue handed in: game/, screenshots/, dossier.json (${dossier.length} bytes) -> ${outDir}`);
}

handIn();
