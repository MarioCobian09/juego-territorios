// Toca las danzas de `componer.ts` en un navegador sin ventana y las guarda en `public/audio` (ADR-0051).
/* global URL, Buffer, console, Blob, FileReader, OfflineAudioContext, AudioEncoder, AudioData */
// Uso, dentro de apps/client: node scripts/musica/generar.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { chromium } from "playwright-core";
import ts from "typescript";

const codigo = ts.transpileModule(readFileSync(new URL("componer.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2023 },
}).outputText;
// WebCodecs pide una página de confianza: localhost lo es.
const servidor = createServer((p, r) => {
  const js = p.url === "/componer.js";
  r.setHeader("content-type", js ? "text/javascript" : "text/html");
  r.end(js ? codigo : "<!doctype html>");
});
await new Promise((si) => servidor.listen(0, "127.0.0.1", si));
const navegador = await chromium.launch({ channel: "chrome" });
const direccion = `http://127.0.0.1:${servidor.address().port}/`;

/** Compone, iguala el volumen con el de la otra música y comprime en AAC. */
async function tocar([ambiente, i]) {
  const { componer } = await import("/componer.js");
  const HZ = 44100;
  const { buffer } = await componer(ambiente, i, HZ);
  const canales = [0, 1].map((c) => buffer.getChannelData(c));
  let suma = 0;
  for (const x of canales) for (const v of x) suma += v * v;
  const nivel = Math.sqrt(suma / (buffer.length * 2));
  const sube = 0.15 / nivel;
  let pico = 0;
  for (const x of canales)
    for (let k = 0; k < x.length; k++) {
      x[k] = Math.tanh(x[k] * sube * 0.95) / 0.98;
      pico = Math.max(pico, Math.abs(x[k]));
    }
  const trozos = [];
  const codificador = new AudioEncoder({
    output: (t) => {
      const b = new Uint8Array(t.byteLength);
      t.copyTo(b);
      trozos.push(b);
    },
    error: (e) => {
      throw e;
    },
  });
  codificador.configure({
    codec: "mp4a.40.2",
    sampleRate: HZ,
    numberOfChannels: 2,
    bitrate: 96000,
    aac: { format: "adts" },
  });
  const PASO = 4096;
  for (let en = 0; en < buffer.length; en += PASO) {
    const n = Math.min(PASO, buffer.length - en);
    const datos = new Float32Array(n * 2);
    canales.forEach((x, c) => datos.set(x.subarray(en, en + n), c * n));
    codificador.encode(
      new AudioData({
        format: "f32-planar",
        sampleRate: HZ,
        numberOfFrames: n,
        numberOfChannels: 2,
        timestamp: Math.round((en / HZ) * 1e6),
        data: datos,
      }),
    );
  }
  await codificador.flush();
  const archivo = new Blob(trozos);
  const vuelta = await new OfflineAudioContext(2, 1, HZ).decodeAudioData(
    await archivo.arrayBuffer(),
  );
  const base64 = await new Promise((si) => {
    const l = new FileReader();
    l.onload = () => si(l.result.split("base64,")[1]);
    l.readAsDataURL(archivo);
  });
  return { base64, segundos: vuelta.duration, pico };
}

const piezas = [
  ...[0, 1, 2, 3].map((i) => ["normal", i]),
  ...[0, 3].map((i) => ["ganando", i]),
  ...[0, 3].map((i) => ["perdiendo", i]),
];
const cuenta = {};
const conNombre = piezas.map(([a, i]) => [
  a,
  i,
  `reinos-${a}-0${(cuenta[a] = (cuenta[a] ?? 0) + 1)}`,
]);
await Promise.all(
  [0, 1, 2].map(async (k) => {
    const pagina = await navegador.newPage();
    await pagina.goto(direccion);
    for (const [a, i, nombre] of conNombre.filter((_, n) => n % 3 === k)) {
      const r = await pagina.evaluate(tocar, [a, i]);
      const bytes = Buffer.from(r.base64, "base64");
      writeFileSync(new URL(`../../public/audio/${nombre}.aac`, import.meta.url), bytes);
      console.log(
        `${nombre}: ${r.segundos.toFixed(1)} s, ${Math.round(bytes.length / 1024)} KB, pico ${r.pico.toFixed(2)}`,
      );
    }
  }),
);
await navegador.close();
servidor.close();
