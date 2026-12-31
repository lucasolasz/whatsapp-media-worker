import { readFile, writeFile } from "node:fs/promises";
import { crc32, deflateSync } from "node:zlib";
import libheif from "libheif-js/wasm-bundle.js";
import sharp from "sharp";

// Programa à parte, chamado pelo conversao.mjs: node decodificador-heic.mjs <foto.heic> <foto.png>
// Em outro processo, uma foto feita para derrubar o decodificador não leva o worker junto,
// e a memória (centenas de MB numa foto de 48 MP) volta inteira no fim.

/** Assinatura e IHDR: o perfil de cor vem logo depois. */
const BYTES_CABECALHO_PNG = 33;

/** O mesmo PNG com o perfil de cor da foto. Sem ele, as cores do iPhone (Display P3) sairiam apagadas. */
function comPerfilDeCor(png, perfil) {
  const corpo = Buffer.concat([Buffer.from("iCCPfoto\0\0", "latin1"), deflateSync(perfil)]);
  const bloco = Buffer.alloc(corpo.length + 8);
  bloco.writeUInt32BE(corpo.length - 4);
  corpo.copy(bloco, 4);
  bloco.writeUInt32BE(crc32(corpo), corpo.length + 4);
  return Buffer.concat([
    png.subarray(0, BYTES_CABECALHO_PNG),
    bloco,
    png.subarray(BYTES_CABECALHO_PNG),
  ]);
}

const [entrada, saida] = process.argv.slice(2);

const imagens = new libheif.HeifDecoder().decode(await readFile(entrada));
// Uma foto pode trazer outras imagens junto, como a miniatura.
const imagem = imagens.find((candidata) => candidata.is_primary()) ?? imagens[0];
if (!imagem) throw new Error("o arquivo não tem imagem");

const [width, height] = [imagem.get_width(), imagem.get_height()];
const pixels = { data: new Uint8ClampedArray(width * height * 4), width, height };
// O libheif já aplica a rotação da foto.
if (!(await new Promise((resolve) => imagem.display(pixels, resolve)))) {
  throw new Error("a foto está corrompida");
}

const png = await sharp(pixels.data, { raw: { width, height, channels: 4 } })
  .removeAlpha()
  .png({ compressionLevel: 1 })
  .toBuffer();
const { icc } = await sharp(entrada).metadata();
await writeFile(saida, icc ? comPerfilDeCor(png, icc) : png);
