import { z } from 'zod'

/**
 * Enums da seção 4, na mesma ordem dos `create type` da migration de enums.
 * Ficam num módulo próprio porque `veiculo` e `abastecimento` compartilham
 * `combustivel`, e o domínio não deve ter um schema importando o outro só
 * para pegar um enum.
 *
 * Estes valores são a fonte de verdade dos tipos TS (13.8). A paleta de cores
 * mora aqui como enum, e `ui/cores-veiculo.ts` é que deriva rótulo e hex a
 * partir dela: a direção da dependência é interface → domínio, nunca o
 * contrário.
 */

export const esquemaPapelUsuario = z.enum(['admin', 'membro'])
export type PapelUsuario = z.infer<typeof esquemaPapelUsuario>

export const esquemaTipoVeiculo = z.enum(['carro', 'moto'])
export type TipoVeiculo = z.infer<typeof esquemaTipoVeiculo>

/** As oito cores fechadas da seção 8.2, na ordem da tabela. */
export const esquemaCorVeiculo = z.enum([
  'azul',
  'verde',
  'ambar',
  'vermelho',
  'roxo',
  'ciano',
  'rosa',
  'ardosia',
])
export type CorVeiculo = z.infer<typeof esquemaCorVeiculo>

export const esquemaCombustivel = z.enum(['gasolina', 'etanol', 'diesel', 'gnv'])
export type Combustivel = z.infer<typeof esquemaCombustivel>

export const esquemaBandeiraPosto = z.enum([
  'shell',
  'ipiranga',
  'petrobras',
  'ale',
  'branca',
  'outra',
])
export type BandeiraPosto = z.infer<typeof esquemaBandeiraPosto>
