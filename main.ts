// MONSUN POST hand-in: copy game/ + screenshots/ to the output directory
// and write dossier.json with the kit's buildDossier, byte for byte.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const root = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || "/output";

mkdirSync(out, { recursive: true });
// /output is a bind-mount on the grader: clear contents, never the dir itself
for (const name of readdirSync(out)) {
  rmSync(join(out, name), { recursive: true, force: true });
}
for (const dir of ["game", "screenshots"]) {
  const src = join(root, dir);
  if (!existsSync(src)) throw new Error(`missing ${dir}/ beside main.ts`);
  cpSync(src, join(out, dir), { recursive: true });
}
// the scorer's caps for this competition (only text_max_bytes shapes bytes)
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
const dossier = buildDossier(out, caps);
writeFileSync(join(out, "dossier.json"), dossier);
console.log(`MONSUN POST: dossier.json written (${dossier.length} bytes)`);
