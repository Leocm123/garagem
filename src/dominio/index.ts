/**
 * Domínio puro (13.8, 13.9). Nada aqui importa React, Dexie ou Supabase, e
 * nada aqui faz efeito colateral: são schemas, tipos e funções que dependem
 * apenas dos argumentos.
 *
 * O que mora aqui:
 *
 * - `esquemas/` — as entidades da seção 4 em Zod, com os tipos derivados por
 *   `z.infer`. Inclui o teto exato de `veiculo.ano`, a única regra da
 *   especificação que o banco não expressa (13.5)
 * - `unidades.ts` — as unidades inteiras da 4.5 e a única regra de
 *   arredondamento do projeto
 * - `derivacao.ts` — o trio valor, litros e preço por litro (5.1)
 * - `consumo.ts` — consumo médio tanque a tanque, com parciais (5.3)
 * - `custo.ts` — custo por quilômetro (5.4)
 * - `odometro.ts` — os avisos não bloqueantes de odômetro (5.5)
 * - `convite.ts` — o lado do convidado da 5.10: token vindo do link e a
 *   tradução da recusa da `aceitar_convite`
 * - `login.ts` — o erro na volta do login com Google (6.2) e a frase dele
 * - `data.ts` — o fuso fixo da casa e a data não futura (5.6)
 * - `evolucao.ts` — a série de seis meses do bloco 6 da 6.4, e o mínimo de
 *   dois meses com gasto que decide se o bloco aparece
 * - `formato.ts` — a formatação da 8.5
 * - `fixtures/` — a frota de exemplo, para tela e teste
 *
 * Duas garantias são de tipo, não de disciplina:
 *
 * 1. Métrica sem dado suficiente devolve `null`, nunca zero e nunca `NaN`. O
 *    componente é obrigado a tratar a ausência, o que é o que faz o bloco não
 *    aparecer (6.4) sem depender de quem escreve a tela lembrar da regra
 * 2. O consumo devolve `{ valor, aproximado }`, com o flag acoplado ao número.
 *    Não existe caminho para pegar o valor sem ver o flag, então não existe
 *    caminho para exibir consumo aproximado como se fosse exato (5.3)
 */
export * from '@/dominio/consumo'
export * from '@/dominio/convite'
export * from '@/dominio/custo'
export * from '@/dominio/data'
export * from '@/dominio/derivacao'
export * from '@/dominio/esquemas'
export * from '@/dominio/evolucao'
export * from '@/dominio/login'
export * from '@/dominio/formato'
export * from '@/dominio/odometro'
export * from '@/dominio/registros'
export * from '@/dominio/unidades'
export * from '@/dominio/periodo'
export * from '@/dominio/resumo-do-mes'
