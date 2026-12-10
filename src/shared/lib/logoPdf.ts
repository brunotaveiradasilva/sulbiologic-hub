// O logo da marca (o mesmo do componente Logo) desenhado num canvas, pra entrar nos PDFs como imagem:
// "SulBiologic" em Bricolage Grotesque extra-bold e "DISTRIBUIDORA" espaçado embaixo, em Azul Sul.
// As fontes já vêm com o app (@fontsource-variable em main.tsx); aqui só espera elas carregarem.

const AZUL_SUL = '#0E3A73'
const FONTE_NOME = '"Bricolage Grotesque Variable", "Bricolage Grotesque", sans-serif'
const FONTE_SUB = '"Inter Variable", "Inter", sans-serif'

/** Tamanho do nome em pixels do canvas: grande pra o logo sair nítido mesmo impresso. */
const TAMANHO = 160

export async function carregarLogo(): Promise<{ dados: string; proporcao: number }> {
  const tamanhoSub = Math.round(TAMANHO * 0.3)
  const fonteNome = `800 ${TAMANHO}px ${FONTE_NOME}`
  const fonteSub = `500 ${tamanhoSub}px ${FONTE_SUB}`
  await Promise.all([document.fonts.load(fonteNome, 'SulBiologic'), document.fonts.load(fonteSub, 'DISTRIBUIDORA')])

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  // Mesmo espaçamento entre letras do CSS (.logo-nome e .logo-sub).
  const espacoNome = `${-0.035 * TAMANHO}px`
  const espacoSub = `${0.42 * tamanhoSub}px`

  const medir = (fonte: string, espaco: string, texto: string) => {
    ctx.font = fonte
    ctx.letterSpacing = espaco
    return ctx.measureText(texto)
  }
  const nome = medir(fonteNome, espacoNome, 'SulBiologic')
  const sub = medir(fonteSub, espacoSub, 'DISTRIBUIDORA')
  // O espaço depois da última letra não conta pra centralizar (o CSS compensa com margin-right).
  const larguraSub = sub.width - 0.42 * tamanhoSub

  const respiro = Math.round(TAMANHO * 0.04)
  const alturaNome = nome.actualBoundingBoxAscent + nome.actualBoundingBoxDescent
  const alturaSub = sub.actualBoundingBoxAscent + sub.actualBoundingBoxDescent
  const vao = 0.55 * tamanhoSub
  canvas.width = Math.ceil(Math.max(nome.width, larguraSub) + respiro * 2)
  canvas.height = Math.ceil(alturaNome + vao + alturaSub + respiro * 2)

  // Redimensionar o canvas zera o contexto: fonte e espaçamento vão de novo antes de cada texto.
  ctx.fillStyle = AZUL_SUL
  ctx.textBaseline = 'alphabetic'
  const meio = canvas.width / 2
  ctx.font = fonteNome
  ctx.letterSpacing = espacoNome
  ctx.fillText('SulBiologic', meio - nome.width / 2, respiro + nome.actualBoundingBoxAscent)
  ctx.font = fonteSub
  ctx.letterSpacing = espacoSub
  ctx.globalAlpha = 0.8
  ctx.fillText('DISTRIBUIDORA', meio - larguraSub / 2, respiro + alturaNome + vao + sub.actualBoundingBoxAscent)

  return { dados: canvas.toDataURL('image/png'), proporcao: canvas.height / canvas.width }
}
