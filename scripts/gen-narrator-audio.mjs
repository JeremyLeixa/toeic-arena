// gen-narrator-audio.mjs — la voix d'Aldric (ElevenLabs « Old Wizard ») pour un moment de src/narrator.js.
//
// Pourquoi ce script : les dix premiers MP3 ont été faits à la main sur le site, et ni l'identifiant de la
// voix ni les réglages n'étaient notés nulle part (retrouvés le 2026-12-17 par la liste des voix du compte).
//
//   node scripts/gen-narrator-audio.mjs train_intro games_intro   → public/audio/narrator/<fichier>.mp3
//   --force   régénère même si le fichier existe (sinon : skip)
//
// Affiche le début et la fin de chaque ligne (horodatage ElevenLabs). Après : durationSec par ffprobe,
// recaler les sous-titres dans narrator.js sur ces débuts, puis npm run check:assets. Coût : 1 crédit par caractère.
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const API_KEY = process.env.ELEVENLABS_API_KEY;
if (!API_KEY) { console.error("ELEVENLABS_API_KEY manquante (.env)"); process.exit(1); }

const VOICE_ID = "JoYo65swyP8hH6fVMeTO"; // Old Wizard - Deep, Engaging Storyteller
const MODEL_ID = "eleven_multilingual_v2";
const VOICE_SETTINGS = { stability: 0.5, similarity_boost: 0.75 };

// Le texte anglais dit par Aldric. Une ligne = un sous-titre de narrator.js (même ordre) : le saut de ligne
// double donne la pause que silencedetect retrouve ensuite.
const SCRIPTS = {
  train_intro: { file: "11_train_intro.mp3", lines: [
    "Squire. This is the Training Hall.",
    "Four doors stand before you.",
    "Exercises — the seven Parts of the trial. Begin there.",
    "Grammar and Vocab — to forge your foundations.",
    "Tips and Strategy — to learn the enemy's tricks.",
    "And the Mock Exams. Each may be faced only once. Enter them ready.",
  ] },
  games_intro: { file: "12_games_intro.mp3", lines: [
    "So. You have found the Games.",
    "Do not be fooled — this is training too.",
    "Words, sentences, the ear: each game sharpens a blade.",
    "Every round earns experience.",
    "Play. And when you are ready — challenge a classmate.",
  ] },
};

const args = process.argv.slice(2), FORCE = args.includes("--force");
const ids = args.filter((a) => !a.startsWith("--"));
if (!ids.length) { console.log("Usage : node scripts/gen-narrator-audio.mjs <" + Object.keys(SCRIPTS).join("|") + "> [--force]"); process.exit(0); }

for (const id of ids) {
  const s = SCRIPTS[id];
  if (!s) { console.error("Moment inconnu : " + id); process.exitCode = 1; continue; }
  const out = path.join(ROOT, "public", "audio", "narrator", s.file);
  if (fs.existsSync(out) && !FORCE) { console.log("skip " + s.file + " (existe, --force pour régénérer)"); continue; }
  const text = s.lines.join("\n\n");
  // Point d'accès « with-timestamps » : le MP3 et l'instant de chaque caractère, donc le début exact de chaque
  // ligne (plus fiable que silencedetect, qui ne voit pas une transition sans pause de 0,35 s).
  const res = await fetch("https://api.elevenlabs.io/v1/text-to-speech/" + VOICE_ID + "/with-timestamps?output_format=mp3_44100_128", {
    method: "POST",
    headers: { "xi-api-key": API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ text, model_id: MODEL_ID, voice_settings: VOICE_SETTINGS }),
  });
  if (!res.ok) { console.error(id + " : HTTP " + res.status + " " + (await res.text()).slice(0, 300)); process.exitCode = 1; continue; }
  const j = await res.json();
  fs.writeFileSync(out, Buffer.from(j.audio_base64, "base64"));
  const starts = j.alignment.character_start_times_seconds, ends = j.alignment.character_end_times_seconds;
  let pos = 0;
  s.lines.forEach((line, i) => {
    console.log("     ligne " + (i + 1) + " : " + starts[pos].toFixed(2) + " → " + ends[pos + line.length - 1].toFixed(2) + "  " + line);
    pos += line.length + 2;
  });
  console.log("ok   " + s.file + " (" + text.length + " caractères)");
}
