import { esquemaData, type DataIso } from '@/dominio/esquemas/comum'

/**
 * Regra 5.6: data futura é bloqueada, data retroativa é livre, e quem decide
 * o que é "hoje" é o fuso fixo `America/Sao_Paulo`.
 *
 * O fuso é fixo por decisão de produto, não por conveniência: usar o fuso do
 * aparelho faria alguém viajando registrar um abastecimento de amanhã, ou ser
 * bloqueado de registrar o de hoje. A frota mora em um fuso só.
 *
 * O cálculo usa `Intl` com `timeZone`, que resolve horário de verão e
 * mudanças de regra pelo banco de dados de fusos do runtime. `date-fns-tz`
 * faria o mesmo por cima da mesma base; aqui não entra dependência porque o
 * domínio precisa de duas funções, não de uma biblioteca de datas.
 */

export const FUSO_DA_CASA = 'America/Sao_Paulo'

const partesEmSaoPaulo = new Intl.DateTimeFormat('en-US', {
  timeZone: FUSO_DA_CASA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/**
 * O dia de calendário corrente em São Paulo, em `AAAA-MM-DD`.
 *
 * `agora` é parâmetro para que a regra seja testável e para que a tela possa
 * congelar o "hoje" de uma sessão. Montado a partir de `formatToParts` em vez
 * de um `format` com locale escolhido a dedo, porque a ordem dos campos de um
 * locale é detalhe de apresentação e pode mudar entre versões de ICU.
 */
export function hojeEmSaoPaulo(agora: Date = new Date()): DataIso {
  const partes = partesEmSaoPaulo.formatToParts(agora)
  const parte = (tipo: Intl.DateTimeFormatPartTypes) =>
    partes.find((p) => p.type === tipo)?.value ?? ''
  return `${parte('year')}-${parte('month')}-${parte('day')}`
}

/** O ano corrente em São Paulo. Base do teto de `veiculo.ano` (4.3). */
export function anoEmSaoPaulo(agora: Date = new Date()): number {
  return Number(hojeEmSaoPaulo(agora).slice(0, 4))
}

/**
 * Comparação de dia de calendário, não de instante. Datas em `AAAA-MM-DD`
 * ordenam como string, então não há aritmética de tempo envolvida.
 */
export function dataEhFutura(
  data: DataIso,
  hoje: DataIso = hojeEmSaoPaulo(),
): boolean {
  return data > hoje
}

/**
 * A data de um abastecimento no formulário (5.6). O limite é reavaliado a
 * cada `parse`, e não capturado quando o módulo carrega: uma aba aberta na
 * virada da meia-noite continuaria recusando o registro de hoje.
 */
export const esquemaDataNaoFutura = esquemaData.refine(
  (data) => !dataEhFutura(data),
  { error: 'Data futura não é permitida' },
)
