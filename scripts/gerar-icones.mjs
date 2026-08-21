import { deflateSync } from 'node:zlib'
import { writeFile } from 'node:fs/promises'

/**
 * Gera os ícones 192 e 512 do manifest (13.7).
 *
 * Codificador PNG à mão, com `zlib` do próprio Node, em vez de uma dependência
 * de imagem. São dois arquivos, gerados uma vez, e trazer `sharp` ou `resvg`
 * para o projeto significaria binário nativo no `npm install` de todo mundo por
 * causa de dois PNG.
 *
 * Ser script, e não arquivo binário solto no repositório, é o que torna o ícone
 * revisável: quem quiser mudar a marca muda a geometria aqui e roda de novo, em
 * vez de abrir um editor e commitar bytes que ninguém sabe de onde vieram.
 *
 * A marca é uma gota de combustível, que responde a 8.1: sóbrio, sem gradiente
 * e sem ilustração. O fundo usa o neutro 900 da escala da 8.3, o mesmo
 * `theme_color` do manifest, então a barra de status do celular continua a
 * superfície do app em vez de virar uma faixa de outra cor.
 */

const FUNDO = [23, 23, 23] // neutral-900, o mesmo theme_color
const MARCA = [250, 250, 250] // neutral-50

/** Um pixel dentro da gota? Coordenadas normalizadas de 0 a 1. */
function dentroDaGota(x, y) {
  // Círculo da base.
  const cx = 0.5
  const cy = 0.6
  const r = 0.23
  if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) return true

  // Triângulo do bico, encostado no círculo.
  const apice = 0.2
  const base = cy
  if (y < apice || y > base) return false
  const largura = ((y - apice) / (base - apice)) * r
  return Math.abs(x - cx) <= largura
}

function pixels(lado) {
  const dados = Buffer.alloc(lado * lado * 4)
  // 3x3 por pixel: sem isso a diagonal do bico fica serrilhada em 192px.
  const amostras = 3

  for (let linha = 0; linha < lado; linha += 1) {
    for (let coluna = 0; coluna < lado; coluna += 1) {
      let dentro = 0
      for (let sy = 0; sy < amostras; sy += 1) {
        for (let sx = 0; sx < amostras; sx += 1) {
          const x = (coluna + (sx + 0.5) / amostras) / lado
          const y = (linha + (sy + 0.5) / amostras) / lado
          if (dentroDaGota(x, y)) dentro += 1
        }
      }

      const peso = dentro / (amostras * amostras)
      const posicao = (linha * lado + coluna) * 4
      for (let canal = 0; canal < 3; canal += 1) {
        dados[posicao + canal] = Math.round(
          FUNDO[canal] + (MARCA[canal] - FUNDO[canal]) * peso,
        )
      }
      dados[posicao + 3] = 255
    }
  }

  return dados
}

const TABELA_CRC = Array.from({ length: 256 }, (_, indice) => {
  let valor = indice
  for (let bit = 0; bit < 8; bit += 1) {
    valor = valor & 1 ? 0xedb88320 ^ (valor >>> 1) : valor >>> 1
  }
  return valor >>> 0
})

function crc32(bytes) {
  let crc = 0xffffffff
  for (const byte of bytes) crc = TABELA_CRC[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function pedaco(tipo, dados) {
  const nome = Buffer.from(tipo, 'ascii')
  const tamanho = Buffer.alloc(4)
  tamanho.writeUInt32BE(dados.length)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([nome, dados])))
  return Buffer.concat([tamanho, nome, dados, crc])
}

function png(lado) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(lado, 0)
  ihdr.writeUInt32BE(lado, 4)
  ihdr[8] = 8 // bits por canal
  ihdr[9] = 6 // RGBA
  // 10, 11, 12 ficam em zero: deflate, sem filtro, sem entrelaçamento.

  const dados = pixels(lado)
  // Cada linha do PNG começa com o byte de filtro. Zero: sem filtro.
  const linhas = []
  for (let linha = 0; linha < lado; linha += 1) {
    linhas.push(Buffer.from([0]))
    linhas.push(dados.subarray(linha * lado * 4, (linha + 1) * lado * 4))
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pedaco('IHDR', ihdr),
    pedaco('IDAT', deflateSync(Buffer.concat(linhas), { level: 9 })),
    pedaco('IEND', Buffer.alloc(0)),
  ])
}

for (const lado of [192, 512]) {
  const caminho = `public/icone-${lado}.png`
  await writeFile(caminho, png(lado))
  console.log(`${caminho} gerado`)
}
