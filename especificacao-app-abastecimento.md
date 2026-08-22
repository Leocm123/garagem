# Garagem: App de Controle de Abastecimento

**Versão:** 1.10
**Data:** 22 de agosto de 2026
**Status:** Definição fechada, pronta para implementação

> **Alterações da 1.10.** A 13.8 ganhou a convenção que faltava para o defeito da 1.9 não voltar: erro do `supabase-js` não é instância de `Error`, e a extração de mensagem tem um caminho único com teste próprio. A varredura achou dois pontos ainda quebrados — cadastro e arquivamento de veículo, onde apelido duplicado e recusa de RLS culpavam a rede — e um certo por acaso. A 13.10 afinou a causa: a classe `PostgrestError` *estende* `Error`, e é o valor devolvido que não é instância dela.

> **Alterações da 1.9.** A 6.3 ganhou o lado do convidado da 5.10, que era o único caminho da especificação sem nenhuma linha de código: quem chega por link não passa pelo passo 1, o token atravessa o desvio do OAuth pelo armazenamento local, e a recusa tem quatro frases em vez de um erro genérico. A 13.10 registrou o quarto modo de falha, que é a camada de unidade concordar com a de integração e as duas estarem certas sobre coisas diferentes — o `PostgrestError` não é `Error`, e a tradução testada nunca recebia a mensagem que traduzia.

> **Alterações da 1.8.** As primeiras vindas do uso real, e quatro delas são a mesma classe de erro: decisão certa para a peça isolada e errada para o encaixe. A 5.9 passou o "Salvar como favorito?" para dentro do formulário de posto: a pergunta estava certa e o momento não, porque um diálogo depois do salvamento é uma segunda decisão empilhada numa ação encerrada (8.6). A 4.4 passou a dizer que posto arquivado sai do seletor e não sai do histórico, como a 5.8 já dizia para veículo. A 6.6 registrou que cadastrar veículo vive no cabeçalho da lista, porque a ausência disso deixou o segundo veículo da casa sem caminho. A 6.1 fixou Ajustes como quarta aba e entregou o canto superior do Início à exportação, porque a 6.8 tinha juntado exportação com configuração e o uso mostrou que uma é contextual ao mês na tela e a outra é rara e navegacional. A 8.5 deixou de mandar exibir `novo`: o token estava certo sozinho e a 6.4 o colava num molde escrito para percentual, produzindo "novo contra o mês anterior" — agora não há variação a exibir, como já era a regra da proporção. A 6.4 ganhou o mínimo de dois meses com gasto para o bloco de evolução, porque um ponto não tem mudança para mostrar, e passou a registrar o rótulo do maior mês, que era código sem lastro aqui. A 8.5 também ganhou a abreviação de três letras do eixo do gráfico, que ela afirmava não existir.

> **Alterações da 1.7.** A 13.10 e o README registram que a verificação no Supabase real foi feita, com o que exatamente foi confirmado — ela deixou de ser pendência, e a ressalva continua valendo só para mudança futura de policy, trigger ou função. A 8.5 ganhou os dois formatos que a 6.4 e a 6.7 já exibiam sem ter onde estarem definidos: rótulo de mês e proporção do total.

> **Alterações da 1.6.** A 13.6 ganhou a quarentena: linha ilegível é guardada com a origem e o `atualizado_em`, e todo pull tenta reprocessá-la antes de seguir. Sem isso o marcador era o único caminho de volta, e linha pulada antes de uma correção de mapper ficaria ausente naquele aparelho para sempre. A 13.10 passou a separar os dois modos de falha do método de verificar propriedade, porque o segundo — gerador que nunca visita a região onde o invariante importa — não aparece quebrando o código.

> **Alterações da 1.5.** A 13.6 ganhou o que a implementação da camada de sync mostrou faltar no pseudocódigo: marcador de `ultimo_sync` por tabela e não global, sob pena de perda silenciosa de linha; o push escrevendo de volta a linha devolvida pelo servidor, sem o que um relógio adiantado descarta a versão de verdade para sempre; uma operação pendente por registro em vez de fila acumulada; e as duas guardas do pull, pendente local e exclusão, que a 7.2 exigia sem dizer onde ficavam. Também ficou registrado que linha ilegível é contada e pulada, não propagada.

> **Alterações da 1.4.** A 13.10 ganhou os dois métodos de teste que a fase 1 mostrou valerem para as três camadas: propriedade nova precisa ser vista reprovando antes de entrar, e gerador plausível e gerador hostil respondem perguntas diferentes. A 6.4 e a 6.6 deixaram de reescrever a condição de exibição das métricas: quem decide é o domínio devolvendo `null`, e o único teste da tela é esse.

> **Alterações da 1.3.** A 5.3 ganhou a regra de âncora do intervalo, que estava implícita e por isso foi implementada errado da primeira vez: cheio regressivo não fecha intervalo **e não vira âncora**, enquanto intervalo descartado por falta de litros continua re-ancorando. A 5.5 passou a dizer que odômetro regressivo é aceito mas afeta o cálculo de consumo, com referência cruzada para a 5.3 — as duas regras estavam escritas sem se enxergar, e foi essa lacuna que gerou o defeito. A 5.3 e a 5.4 também passaram a dizer que resultado que arredonda para zero é ausência de dado, não medição.

> **Alterações da 1.2.** Duas formatações que faltavam na 8.5, e que a 6.4 e a 6.6 já mandavam exibir: custo por km e variação percentual entre meses. Levantadas durante a implementação do domínio, quando os cálculos das regras 5.4 e 6.4 ficaram prontos sem ter como serem escritos na tela.

> **Alterações da 1.1.** Decisões tomadas antes do início da implementação, incorporadas nas seções 4.1 a 4.6, 13.4, 13.5, 13.6 e 13.8: `atualizado_em` em todas as tabelas sincronizadas; criação de usuário exclusivamente via funções `criar_casa` e `aceitar_convite`, sem policy de insert em `usuario`; insert de `posto` liberado a qualquer membro; unicidade de cor de veículo e de apelido de posto tratadas apenas no cliente, sem constraint no banco; unidade inteira de `preco_litro` definida como milirreais; `with check` obrigatório em toda policy de update; schema de `convite` definido; `casa` espelhada no Dexie.

---

## 1. Visão geral

### 1.1 Problema

O controle de gastos com combustível de uma frota doméstica (3 carros e 1 moto) é feito hoje em um grupo de WhatsApp. Mensagens soltas, sem estrutura, sem histórico consultável e sem qualquer capacidade de análise. Não é possível responder perguntas básicas como "quanto gastamos esse mês" ou "qual veículo está consumindo mais".

### 1.2 Objetivo

Substituir o grupo de WhatsApp por um aplicativo web onde cada membro da casa registra os próprios abastecimentos em poucos segundos, e onde todos conseguem visualizar o gasto consolidado e por veículo.

### 1.3 Princípio norteador

**Registrar precisa ser mais rápido do que mandar mensagem no WhatsApp.** Qualquer decisão de produto que aumente o atrito do registro deve ser rejeitada ou tornada opcional. Análise é uma recompensa por preencher mais, nunca uma obrigação.

### 1.4 Métrica de sucesso

O grupo de WhatsApp para de ser usado para registrar abastecimento dentro de 30 dias após o lançamento.

---

## 2. Decisões fundamentais

| Decisão | Escolha | Consequência |
|---|---|---|
| Plataforma | Web app mobile-first, PWA instalável | Sem publicação em lojas, atualização instantânea, um único código |
| Modelo de uso | Multiusuário, cada pessoa registra o seu | Requer autenticação e sincronização |
| Autenticação | Google OAuth exclusivamente | Sem gestão de senha, sem fluxo de recuperação |
| Visibilidade | Todos os membros veem tudo | Camada de permissão praticamente inexistente |
| Divisão de despesas | Não existe | `pagante` é atributo informativo, não gera saldo nem dívida |
| Detalhe do registro | 3 campos obrigatórios, 5 opcionais | Registro em segundos, análise progressiva |
| Offline | Registro offline com sincronização posterior | Exige UUID no cliente, fila local e resolução de conflito |
| Foto de cupom | Fora de escopo | Sem storage de arquivos, sem custo de bucket |
| Dados históricos | Começar do zero | Sem rotina de importação |
| Período de análise | Mês calendário | Sem ciclo customizado |
| Anexo de comprovante | Não | Apenas dados estruturados |

---

## 3. Papéis e permissões

Existem apenas dois papéis. A simplicidade aqui é intencional.

### 3.1 Admin

- Tudo que um membro pode fazer
- Convidar e remover membros
- Criar, editar e arquivar veículos
- Criar, editar e arquivar postos
- Editar e excluir **qualquer** abastecimento
- Transferir o papel de admin para outro membro

### 3.2 Membro

- Registrar abastecimentos
- Visualizar todos os dados da casa, sem exceção
- Editar e excluir **apenas** os abastecimentos que ele mesmo registrou
- Criar postos novos durante o registro (via opção "Outro")
- Exportar dados

### 3.3 Regras de papel

- A primeira pessoa a criar a casa se torna admin automaticamente
- Uma casa sempre precisa ter no mínimo um admin
- Um admin não pode se rebaixar a membro se for o único admin
- Ao remover um membro, os abastecimentos dele permanecem no histórico com o nome preservado

---

## 4. Modelo de dados

Nomes de campo em português para manter coerência com o domínio. Todos os IDs são UUID v4. Todos os timestamps em UTC, apresentados em `America/Sao_Paulo`.

### 4.1 `casa`

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| `id` | uuid | sim | PK |
| `nome` | string(60) | sim | Ex: "Casa dos Moreno" |
| `criada_em` | timestamp | sim | |
| `atualizado_em` | timestamp | sim | Mantido por trigger, usado no pull incremental (13.6) |

**Restrições:**
- Uma casa nunca é criada por `insert` direto. A criação acontece exclusivamente pela função `criar_casa`, que cria a casa e o usuário admin na mesma transação. Ver 13.4
- Alteração restrita a admin da própria casa

### 4.2 `usuario`

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| `id` | uuid | sim | PK, **igual ao `id` de `auth.users`** do Supabase. Ver 13.4 |
| `casa_id` | uuid | sim | FK para `casa` |
| `email` | string | sim | Vem do Google, não editável |
| `nome` | string(60) | sim | Vem do Google, editável pelo usuário |
| `foto_url` | string | não | Avatar do Google |
| `papel` | enum | sim | `admin` ou `membro` |
| `criado_em` | timestamp | sim | |
| `atualizado_em` | timestamp | sim | Mantido por trigger, usado no pull incremental (13.6) |
| `removido_em` | timestamp | não | Soft delete, preserva histórico |

**Restrições:**
- Um usuário pertence a exatamente uma casa na v1. `casa_id` é `NOT NULL`
- **Não existe insert direto em `usuario`.** A linha é criada exclusivamente por uma das duas funções `SECURITY DEFINER` da seção 13.4: `criar_casa` (cria a casa e o usuário como `admin`) ou `aceitar_convite` (cria o usuário como `membro` na casa do convite). Permitir insert por policy deixaria qualquer autenticado que descobrisse um `casa_id` se inserir numa casa alheia
- Usuário autenticado **sem linha em `usuario`** é o critério de "não pertence a nenhuma casa" da seção 6.2, e é o que leva ao onboarding. Não existe usuário com `casa_id` nulo
- O próprio usuário pode alterar apenas `nome` e `foto_url`. `papel` e `removido_em` só por admin
- Não existe delete. A saída da casa é o soft delete em `removido_em`

**Nota operacional: como remover alguém de vez.** Todas as FKs do modelo são `on delete restrict`, inclusive a de `usuario` para `auth.users`. Isso é proposital, para que um delete acidental não leve histórico embora, mas tem uma consequência prática: **apagar o usuário pelo painel do Supabase falha enquanto ele tiver abastecimentos registrados**, e sempre terá, porque a regra 3.3 manda preservar o histórico de quem saiu.

A saída correta para um pedido de remoção definitiva não é apagar a linha, é **anonimizar**: preencher `removido_em` e substituir `nome` e `email` por algo sem identificação, mantendo o `id`, a FK e todos os abastecimentos intactos. O histórico continua consistente, os totais de meses passados não mudam, e a pessoa deixa de estar identificada nos registros. Apagar a linha não é uma opção suportada pelo modelo.

### 4.3 `veiculo`

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| `id` | uuid | sim | PK |
| `casa_id` | uuid | sim | FK |
| `apelido` | string(30) | sim | Único dentro da casa. Ex: "Civic do pai" |
| `tipo` | enum | sim | `carro` ou `moto` |
| `cor` | enum | sim | Uma das 8 cores da paleta (seção 8.2) |
| `combustiveis_aceitos` | array de enum | sim | Mínimo 1 item. Valores: `gasolina`, `etanol`, `diesel`, `gnv` |
| `combustivel_padrao` | enum | sim | Deve estar contido em `combustiveis_aceitos` |
| `marca` | string(40) | não | |
| `modelo` | string(40) | não | |
| `ano` | integer | não | Entre 1950 e ano atual + 1 |
| `placa` | string(8) | não | Sem validação de formato |
| `meta_mensal` | decimal(10,2) | não | **Reservado para v2**, não usar na v1 |
| `arquivado_em` | timestamp | não | Soft delete |
| `criado_em` | timestamp | sim | |
| `atualizado_em` | timestamp | sim | Mantido por trigger, usado no pull incremental (13.6) |

**Restrições:**
- Um veículo nunca é excluído fisicamente, apenas arquivado
- Veículo arquivado não aparece no seletor do formulário nem na lista principal, mas continua no histórico e nos totais de meses passados
- `combustivel_padrao` deve estar contido em `combustiveis_aceitos`, garantido por `check` no banco
- `apelido` único entre os veículos da casa, garantido por índice único no banco
- `cor` deve ser única entre os veículos ativos da casa, mas **sem constraint no Postgres**. A regra tem exceção — quando as 8 cores estão em uso, a repetição é permitida com aviso — e uma constraint bloquearia o nono veículo. A verificação e o aviso vivem apenas no cliente. É validação de conveniência, não regra de segurança
- Criar e editar veículo exige conexão (7.4), portanto não passa pelo outbox

### 4.4 `posto`

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| `id` | uuid | sim | PK |
| `casa_id` | uuid | sim | FK |
| `apelido` | string(50) | sim | Ex: "Shell da Av. Brasil" |
| `bandeira` | enum | não | `shell`, `ipiranga`, `petrobras`, `ale`, `branca`, `outra` |
| `favorito` | boolean | sim | Default `false` |
| `arquivado_em` | timestamp | não | |
| `criado_em` | timestamp | sim | |
| `atualizado_em` | timestamp | sim | Mantido por trigger, usado no pull incremental (13.6) |

**Restrições:**
- **Nenhuma constraint de unicidade de `apelido` no banco.** A duplicata do tipo "Shell Av Brasil" e "shell av brasil" é cosmética, e garanti-la no Postgres exigiria extensão `unaccent`, função wrapper immutable e coluna gerada. Complexidade desproporcional para quatro pessoas cadastrando posto
- A prevenção fica no cliente, no momento da criação: normalizar o apelido digitado (minúsculas, sem acento, espaços colapsados) e comparar com os postos existentes da casa. Se houver semelhante, avisar "Já existe um posto com nome parecido: X. Usar esse?", com opção de criar mesmo assim
- Se passar duplicata, o admin arquiva a errada
- **Posto arquivado sai do seletor da 6.5 e não sai do resto.** Ele continua rotulando os abastecimentos antigos no histórico (6.7), no detalhe, no PDF (9.2) e continua disponível como filtro — é a mesma regra da 5.8 para veículo, pelo mesmo motivo: arquivar diz "não use mais", não "nunca existiu", e registro antigo sem nome de posto é dado perdido
- **Insert liberado a qualquer membro da casa**, conforme 3.2 e 5.9: o membro cria posto novo durante o registro pela opção "Outro". Update e arquivamento restritos a admin. Se um membro digitar errado, o admin corrige
- Criar posto exige conexão (7.4), portanto não passa pelo outbox

### 4.5 `abastecimento`

Entidade central.

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| `id` | uuid | sim | **Gerado no cliente**, ver seção 7 |
| `casa_id` | uuid | sim | FK |
| `veiculo_id` | uuid | sim | FK, veículo deve estar ativo no momento do registro |
| `data` | date | sim | Não pode ser futura |
| `valor_total` | decimal(10,2) | sim | Maior que 0, máximo 99999.99 |
| `litros` | decimal(8,3) | não | Maior que 0 se informado |
| `preco_litro` | decimal(6,3) | não | Derivado, ver 5.1 |
| `odometro` | integer | não | Maior ou igual a 0, máximo 9999999 |
| `tanque_cheio` | boolean | sim | Default `false` |
| `posto_id` | uuid | não | FK |
| `combustivel` | enum | não | Ver regra 5.2 |
| `registrado_por_id` | uuid | sim | FK para `usuario`, imutável após criação |
| `pagante_id` | uuid | sim | FK para `usuario`, editável |
| `observacao` | text(280) | não | Campo livre, útil para casos atípicos |
| `criado_em` | timestamp | sim | |
| `atualizado_em` | timestamp | sim | Usado na resolução de conflito |
| `deletado_em` | timestamp | não | Soft delete obrigatório por causa do offline |

**Índices recomendados:** `(casa_id, data DESC)`, `(veiculo_id, data DESC)`, `(veiculo_id, odometro)` filtrando `deletado_em IS NULL`.

#### Representação numérica

Os tipos da tabela acima são os do **Postgres**. No JavaScript, incluindo Dexie, formulário e funções de domínio, os mesmos campos são **inteiros na menor unidade**, conforme a convenção da seção 13.8. A conversão acontece em exatamente dois lugares: no mapper do sync (13.6) e na formatação para exibição (8.5).

| Campo | Postgres | JavaScript e Dexie | Fator | Exemplo |
|---|---|---|---|---|
| `valor_total` | `numeric(10,2)` | centavos, inteiro | 100 | `R$ 123,45` → `12345` |
| `litros` | `numeric(8,3)` | mililitros, inteiro | 1000 | `41,732 L` → `41732` |
| `preco_litro` | `numeric(6,3)` | **milirreais** por litro, inteiro | 1000 | `R$ 5,899/L` → `5899` |
| `odometro` | `integer` | quilômetros, inteiro | 1 | `84120 km` → `84120` |

`preco_litro` não cabe em centavos: `R$ 5,899/L` seriam 589,9 centavos, e float é proibido. Milirreais dão exatidão nas 3 casas que a seção 8.5 exige na exibição.

**Restrições:**
- Único conjunto de operações que funciona offline (7.4), portanto o único que passa pelo outbox
- `registrado_por_id` é imutável após a criação, garantido por trigger no banco além da policy
- Não existe delete físico. Exclusão é `update` em `deletado_em`, e a ausência de policy de delete (13.5) bloqueia o `DELETE` por padrão

### 4.6 `convite`

Materializa a regra 5.10. O convidado **nunca lê esta tabela**: a resolução do token acontece dentro da função `aceitar_convite` (13.4), que roda como `SECURITY DEFINER`.

| Campo | Tipo | Obrigatório | Regra |
|---|---|---|---|
| `id` | uuid | sim | PK |
| `casa_id` | uuid | sim | FK para `casa` |
| `token` | string | sim | Único. Gerado no banco, aleatório, opaco |
| `expira_em` | timestamp | sim | Criação + 7 dias |
| `usado_em` | timestamp | não | Preenchido no aceite. Convite usado é inválido |
| `usado_por_id` | uuid | não | FK para `usuario`. Quem aceitou |
| `criado_por_id` | uuid | sim | FK para `usuario`. O admin que gerou o link |
| `criado_em` | timestamp | sim | |

**Restrições:**
- Insert e select restritos a admin da própria casa. O convite é visível apenas para quem administra a casa
- Um convite é válido se `usado_em is null` e `expira_em > now()`. Ambas as condições são verificadas dentro de `aceitar_convite`
- Não faz parte do espelho do Dexie. É operação online, rara, e não alimenta nenhuma tela offline

---

## 5. Regras de negócio

### 5.1 Derivação de valores

O trio `valor_total`, `litros` e `preco_litro` é matematicamente redundante. `valor_total` é sempre obrigatório.

1. Se o usuário informar `litros`, calcular `preco_litro = valor_total / litros`, arredondado para 3 casas
2. Se o usuário informar `preco_litro`, calcular `litros = valor_total / preco_litro`, arredondado para 3 casas
3. Se informar ambos, respeitar o que foi digitado e recalcular o terceiro apenas se houver inconsistência maior que 1%. Nesse caso, exibir aviso e priorizar `valor_total` e `litros`
4. Se informar nenhum, ambos ficam nulos e o abastecimento entra apenas nos totais de gasto

### 5.2 Combustível

Combustível é propriedade do **veículo**, não do abastecimento. O formulário se adapta:

- Veículo com **um único** combustível aceito: campo não é exibido, preenchido automaticamente com `combustivel_padrao`
- Veículo com **dois ou mais** combustíveis aceitos (flex): exibir seletor com o padrão pré-selecionado, alterável em um toque
- O valor gravado em `abastecimento.combustivel` deve pertencer a `veiculo.combustiveis_aceitos`

### 5.3 Consumo médio (km/l)

Só é calculado pelo método **tanque a tanque**, entre dois abastecimentos consecutivos do mesmo veículo marcados como `tanque_cheio = true`, ambos com `odometro` preenchido.

```
consumo = (odometro_atual - odometro_anterior) / litros_do_intervalo
```

Onde `litros_do_intervalo` é a soma dos litros de todos os abastecimentos do intervalo, incluindo o que **fecha** e excluindo o que **abre**: o combustível do que abre foi gasto antes dele.

**Condições de exibição:**
- Se não houver dois tanques cheios com odômetro, o consumo não é exibido. Não mostrar zero, traço ou placeholder de erro. O bloco simplesmente não aparece
- Abastecimentos parciais entre dois cheios entram no custo total, mas o cálculo do intervalo em que eles ocorrem fica impreciso. Nesse caso, somar os litros de todos os abastecimentos do intervalo (parciais + o cheio final) e marcar o resultado como aproximado
- Consumo médio do veículo é a média ponderada de todos os intervalos válidos, não a média simples. Ponderar por litro é somar as distâncias, somar os litros e dividir uma vez, o que também garante um único arredondamento no caminho todo
- Resultado que arredonda para zero é ausência de dado, não medição, e não é exibido. Só acontece com combinação absurda de volume e distância, mas exibir `0,0 km/L` contraria a primeira condição desta lista

#### Âncora do intervalo

O cálculo percorre os abastecimentos do veículo em ordem cronológica mantendo uma **âncora**, que é o cheio com odômetro que abriu o intervalo corrente. São três situações, e a diferença entre elas não é detalhe de implementação:

1. **Cheio com odômetro maior que o da âncora: fecha o intervalo e vira a nova âncora.** É o caso normal, o tanque a tanque do começo desta seção
2. **Cheio com odômetro menor ou igual ao da âncora: não fecha o intervalo e não vira âncora.** Os litros dele continuam no intervalo corrente, e o próximo cheio ainda mede a distância contra a âncora antiga. Re-ancorar num valor que a 5.5 já trata como suspeito de erro de digitação faria o intervalo seguinte medir uma distância que não existiu, e um único dígito trocado bastaria para o veículo exibir um consumo absurdo. Se o odômetro tiver sido realmente reiniciado, o efeito é o intervalo deixar de fechar, que é a ausência de número que esta seção prefere a um número errado
3. **Intervalo descartado por falta de litros: o cheio que fechou vira âncora normalmente.** Abastecimento sem `litros` dentro do intervalo faz a soma sair menor que o volume real e o consumo alto para cima, então o intervalo é descartado, e não marcado como aproximado. Mas o registro problemático está no meio do intervalo, não no cheio que o fechou, e por isso esse cheio abre o intervalo seguinte como qualquer outro. Sem essa distinção, um único abastecimento sem litros invalidaria todos os intervalos futuros do veículo

O que separa a situação 2 da 3 é **onde está o dado duvidoso**. Na 2 é o próprio cheio, que por isso não pode servir de referência de distância. Na 3 o cheio é confiável e só a contabilidade de litros daquele intervalo é que não fecha. Descartar é sempre por intervalo, nunca por veículo: os outros intervalos continuam valendo.

Cheio **sem** odômetro não é âncora e não fecha intervalo: entra no intervalo corrente como se fosse parcial, somando litro e tornando o resultado aproximado. O tanque foi enchido de verdade e aquele combustível foi gasto na distância que está sendo medida.

### 5.4 Custo por quilômetro (R$/km)

```
custo_por_km = soma(valor_total no período) / (maior_odometro - menor_odometro no período)
```

Exige no mínimo 2 registros com odômetro para o veículo no período. Caso contrário, não exibir.

A soma inclui **todo** `valor_total` do período, inclusive de registro sem odômetro: aquele combustível foi gasto rodando a mesma distância. A distância vem só dos registros que têm odômetro, porque são os únicos que a medem.

Também não exibir quando o maior e o menor odômetro forem iguais, que é distância zero, nem quando o resultado arredondar para zero. São os mesmos casos de ausência de dado da 5.3: `R$ 0,00/km` e uma divisão por zero na tela são piores que o bloco não aparecer.

### 5.5 Validações do odômetro

1. Se `odometro` for **menor** que o odômetro do último abastecimento anterior do mesmo veículo, exibir aviso não bloqueante: "Esse valor é menor que o último registrado (X km). Confere?" com opções "Corrigir" e "Salvar assim mesmo"
2. Se a diferença for **maior que 2000 km** desde o registro anterior, exibir o mesmo tipo de aviso
3. Nunca bloquear o salvamento. Registros fora de ordem cronológica e erros de digitação são legítimos e o usuário sabe melhor do que o app

**Odômetro regressivo é aceito, mas não é neutro para o cálculo.** O registro é gravado exatamente como foi digitado, e ao mesmo tempo o intervalo de consumo em que ele cai não fecha e ele não passa a ser referência de distância. Ver a âncora do intervalo na 5.3, situação 2.

As duas regras precisam ser lidas juntas, e a primeira versão desta especificação as escreveu sem que uma enxergasse a outra. Aceitar o registro é decisão de produto — quem está no posto sabe mais que o app. Não deixar esse registro contaminar a métrica é consequência direta dessa decisão, não uma regra separada: se o app aceita um dado que ele mesmo considera suspeito, ele não pode usar esse dado como base de medição.

### 5.6 Data

- Data futura é **bloqueada**
- Data retroativa é permitida sem limite
- O formulário abre sempre com a data de hoje
- Fuso horário fixo em `America/Sao_Paulo` para determinar o que é "hoje"

### 5.7 Edição e exclusão

- Pode editar ou excluir: o autor (`registrado_por_id`) ou qualquer admin
- `registrado_por_id` nunca muda
- `pagante_id` pode ser alterado
- Exclusão é sempre soft delete (`deletado_em`), obrigatório para o funcionamento do offline
- Registro excluído desaparece de toda a interface, incluindo totais históricos

### 5.8 Arquivamento de veículo

- Veículo vendido ou fora de uso é arquivado, nunca excluído
- Abastecimentos do veículo arquivado permanecem íntegros
- Meses passados mantêm o veículo na quebra por veículo
- Mês corrente não exibe veículo arquivado se ele não teve abastecimento no período
- Deve existir ação de desarquivar

### 5.9 Postos

- A lista do seletor exibe primeiro os favoritos, depois os demais por frequência de uso
- A opção "Outro" abre campo de texto livre, e é o caminho pelo qual um membro cria posto (3.2)
- **Favorito é um toggle dentro do próprio formulário de posto, no momento da criação.** A versão anterior desta regra pedia a pergunta "Salvar como favorito?" *depois* de salvar o abastecimento, e ela não sobrevive à 8.6: um segundo diálogo aparecendo em cima de um salvamento que a pessoa acabou de confirmar é uma segunda decisão empilhada numa ação que já terminou, e o caminho da 6.5 é abrir, digitar o valor e salvar. A pergunta é a mesma e o toque é um só; o que muda é que ela acontece enquanto a pessoa ainda está pensando no posto, e não depois de ela já ter ido embora
- Após 3 usos, um posto não favorito recebe sugestão automática de promoção

### 5.10 Convite de membros

- Admin gera um link de convite contendo token
- O token expira em 7 dias
- Ao abrir o link, o convidado faz login com Google e entra na casa como `membro`
- Um link já usado é invalidado

---

## 6. Telas e fluxos

### 6.1 Navegação

Tab bar inferior fixa com 4 abas e um botão de ação central em destaque:

```
[ Início ]   [ Veículos ]   ( + )   [ Histórico ]   [ Ajustes ]
```

O botão `(+)` é visualmente elevado e sempre acessível com o polegar.

**Ajustes é a quarta aba, não um botão no cabeçalho.** A versão anterior desta seção deixava a escolha "a critério do layout final", e ela foi exercida das duas formas: o canto superior do Início foi implementado primeiro e falhou por um motivo que só o uso mostra. Um rótulo de configuração ali fica encostado no seletor de mês, e quem abre o cabeçalho não está indo configurar coisa nenhuma — está querendo mandar aquele mês para o grupo. O rótulo escondia a única coisa que a folha fazia.

**O canto superior do Início é da exportação (seção 9), e aparece só no Início.** Exportação é sobre o mês que está no seletor logo abaixo dela, então precisa estar perto dele. Em Veículos, Histórico e Ajustes não há mês na tela para o botão se referir, e por isso ele não é renderizado nessas abas. A divisão que orienta as duas decisões: **configuração é rara e navegacional, e por isso mora numa aba; exportação é frequente e contextual, e por isso mora no cabeçalho do que ela exporta.**

### 6.2 Login

- Tela única com o nome do app e um botão "Entrar com Google"
- Após autenticar: se o usuário não pertence a nenhuma casa, vai para onboarding. Se pertence, vai direto ao Início

### 6.3 Onboarding

Somente para quem não tem casa.

1. Escolha: "Criar uma casa" ou "Tenho um convite"
2. Se criar: nome da casa
3. Cadastro do primeiro veículo: apelido, tipo, cor, combustíveis aceitos
4. Tela final com dica sobre instalar o app na tela inicial

A dica do passo 4 também vive permanentemente em "Sobre", na 6.8. Este passo é a primeira vez que ela aparece, não a única: quem entra por convite não atravessa este fluxo.

**Quem chega por link de convite não passa pelo passo 1.** O parâmetro `?convite=` na URL já é a escolha, e voltar a perguntar seria perguntar de novo o que a pessoa respondeu clicando. O ramo do convite abre direto e tenta o aceite sozinho: o convidado clicou no link e entrou com o Google, e um terceiro toque para confirmar não acrescenta decisão nenhuma.

**O token precisa sobreviver ao desvio do OAuth, e é isso que dita onde ele mora.** O `signInWithOAuth` manda o navegador para o Google e volta para a origem, sem query — o token se perde no caminho se ele existir só na URL. Então ele é lido e guardado no armazenamento local antes de qualquer navegação, e a URL é limpa na mesma hora. Limpar não é estética: token na barra de endereços entra no histórico do navegador e em qualquer captura de tela, e faria o recarregamento tentar aceitar de novo um convite já usado.

**Os passos 3 e 4 são de quem cria a casa, não de quem entra nela.** Quem aceita convite entra numa casa que já tem veículo, e o passo 3 pediria um segundo veículo a quem acabou de chegar. O passo 4 é o que a 6.8 replica em "Sobre", justamente porque o convidado nunca o vê aqui.

**A recusa do aceite tem quatro motivos e quatro frases, não uma.** A `aceitar_convite` (13.4) distingue convite inválido, expirado, já utilizado e usuário que já pertence a uma casa, e as ações do convidado são diferentes em cada caso — nos três primeiros, pedir outro link a quem convidou; no quarto, nada. Uma mensagem genérica de erro esconde justamente a parte acionável, e quem recebeu o link não tem como saber o que é um token nem por que ele venceu. O token recusado é descartado: guardá-lo faria a próxima abertura repetir o mesmo erro sem ninguém ter pedido.

**Também existe o caminho do link colado à mão.** É o de quem abriu o app antes de abrir o link, e o de quem usa navegador que bloqueia armazenamento local. O campo aceita a URL inteira ou só o token, porque as duas coisas chegam por WhatsApp.

### 6.4 Início (dashboard)

Ordem vertical fixa:

1. **Cabeçalho:** seletor de mês com setas para navegar. Mês corrente por padrão
2. **Total do mês:** número grande e dominante, em reais. Abaixo, em texto pequeno: "N abastecimentos" e a variação percentual contra o mês anterior, **esta apenas quando a 8.5 devolver valor** — sem mês anterior com gasto a cláusula inteira sai, e sobra só a contagem
3. **Quebra por veículo:** lista de cards, um por veículo com gasto no período, ordenada por valor decrescente. Cada card exibe:
   - Barra vertical fina na cor do veículo, à esquerda
   - Apelido
   - Valor absoluto em destaque
   - Percentual do total
   - `R$/km` em texto discreto, **apenas quando a 5.4 devolver valor**
4. **Quebra por pessoa:** lista compacta com nome e valor pago no período
5. **Últimos abastecimentos:** 5 registros mais recentes, com link "Ver tudo" para o Histórico
6. **Evolução:** gráfico de barras dos últimos 6 meses, total da casa. Abaixo do gráfico, o valor do maior mês da série, em texto discreto. **O bloco aparece apenas com dois ou mais meses com gasto na janela**

**O mínimo de dois meses é o que faz o bloco significar alguma coisa.** Evolução é uma afirmação sobre mudança, e um ponto não tem mudança para mostrar: com um mês só, o gráfico é uma barra isolada entre cinco vazias e o rótulo do maior mês repete o número que a barra já é. Não é um caso degenerado a ser tolerado, é um bloco sem conteúdo, e a 8.6 pede que estado sem conteúdo não ocupe espaço.

**O rótulo do maior mês existe porque o gráfico não desenha eixo.** Sem ele as alturas são comparáveis entre si e ilegíveis em valor absoluto, e um eixo vertical num gráfico desta altura custaria mais espaço do que informa. Um número basta para dar escala ao resto — e é por isso que ele também não sobrevive ao caso de um mês, onde não há resto.

Vale para os dois lugares que exibem o bloco, o dashboard e o detalhe do veículo (6.6).

**Estado vazio:** se não houver abastecimentos no mês, substituir os blocos 2 a 5 por uma mensagem única com o botão de registrar.

**Quem decide se a métrica aparece é o domínio, não a tela.** Consumo (5.3), custo por km (5.4) e a variação contra o mês anterior (8.5) devolvem `null` quando não há dado suficiente, e o único teste que a tela faz é esse: se veio `null`, o bloco não é renderizado. A tela não conta registros, não compara odômetros, não verifica se o mês anterior teve gasto e não verifica se o resultado é zero — essas condições estão na 5.3, na 5.4 e na 8.5, e ficam em um lugar só. Regra de negócio escrita em dois lugares diverge com o tempo, e a que mora na tela é a que ninguém testa.

### 6.5 Novo abastecimento

Aberto pelo botão `(+)`. Tela cheia ou bottom sheet alto.

**Pré-preenchimento ao abrir:**
- Data: hoje
- Veículo: o último abastecido **por este usuário**
- Pagante: o usuário logado
- Tanque cheio: `false`

**Seção obrigatória, sempre visível:**
1. Seletor de veículo, horizontal, com chips coloridos
2. Campo de valor, teclado numérico, com foco automático ao abrir
3. Data

**Seção opcional, recolhida atrás de "Mais detalhes":**
4. Litros
5. Odômetro
6. Toggle "Enchi o tanque"
7. Posto
8. Combustível (apenas se veículo flex)
9. Pagante (apenas se diferente do usuário logado, acessível em um toque)
10. Observação

O caso comum precisa ser: abrir, digitar o valor, salvar. Três toques.

### 6.6 Veículos

**Lista:** um card por veículo ativo, com cor, apelido, gasto do mês corrente e o consumo médio quando a 5.3 devolver valor. Veículos arquivados ficam atrás de um filtro.

**A ação de cadastrar veículo vive no cabeçalho desta lista, para admin (3.1).** Está escrito porque a ausência disso custou um defeito: a primeira implementação só ofereceu o botão no estado vazio da lista, e o segundo veículo da casa ficou impossível de cadastrar — o único caminho existente era o passo 3 da 6.3, que roda uma vez e nunca mais. Quem entrou por convite não tinha caminho nenhum. **Ação que só existe no onboarding não existe:** o onboarding é atravessado por uma pessoa, uma vez, e tudo que ele oferece precisa ter um segundo lugar no app permanente.

**Detalhe do veículo:**
- Cabeçalho com apelido, cor, marca, modelo, placa
- Gasto do mês, gasto total acumulado
- Consumo médio e custo por km, cada um exibido só quando a métrica vier preenchida, como na 6.4. O consumo vem acompanhado do próprio flag de aproximação, e o aviso é obrigatório quando o flag estiver ligado
- Gráfico de evolução mensal do veículo
- Histórico filtrado desse veículo
- Ações: editar, arquivar

### 6.7 Histórico

- Lista cronológica reversa, agrupada por mês com subtotal em cada cabeçalho de grupo
- Cada linha: data, ponto colorido do veículo, apelido, posto, valor alinhado à direita com números tabulares
- Filtros: veículo, pessoa, posto, intervalo de datas, combustível
- Toque na linha abre o detalhe com opção de editar e excluir, respeitando a permissão da regra 5.7
- Paginação por scroll infinito

### 6.8 Ajustes

Quarta aba da 6.1.

- Perfil (nome editável, foto, e-mail)
- Membros da casa, com convite e remoção para admin
- Gerenciamento de postos
- Sobre e sair, incluindo a dica de instalação da 6.3 passo 4

**Exportação saiu desta lista e foi para o cabeçalho do Início.** Ela estava aqui porque exportar parecia coisa de ajustes, e o uso mostrou que não é: o resumo e o PDF são do mês que está no seletor do dashboard, e configuração é o que se faz uma vez e não se procura de novo. O motivo e a divisão estão na 6.1.

**A dica de instalação precisa de um lugar permanente, e é aqui.** Na 6.3 ela é o passo 4, que só quem cria a casa atravessa. Quem entra por convite nunca passa por lá, e o critério de aceite 13 é o app instalável — uma tela que aparece uma vez não sustenta um critério que vale para todo mundo da casa.

**Foto é exibição, não edição.** `foto_url` vem do Google (4.2), e trocar a foto exigiria armazenamento de arquivo, que a 13.2 não tem na stack. Isso é mudança de arquitetura e não de tela, e a 10 não excluiu o assunto — então fica registrado como estreitamento consciente desta lista, e não resolvido por invenção.

---

## 7. Sincronização offline

Esta é a única complexidade técnica real do projeto e merece atenção na implementação.

### 7.1 Estratégia

1. **UUID gerado no cliente** no instante do registro. O servidor nunca gera ID de abastecimento
2. Persistência local em IndexedDB, com a base local sendo a fonte de verdade da interface
3. **Outbox:** fila de operações pendentes (`criar`, `atualizar`, `deletar`) com timestamp local
4. Ao recuperar conexão, a fila é drenada em ordem
5. Leitura: sincronização incremental por `atualizado_em`, puxando o que mudou desde o último sync

### 7.2 Resolução de conflito

- **Last-write-wins** comparando `atualizado_em`
- Conflito real é quase impossível no uso previsto, já que cada pessoa registra o próprio abastecimento. Só edição simultânea do mesmo registro por autor e admin colidiria
- Exclusão sempre vence atualização, independente do timestamp
- Criação com UUID já existente é tratada como idempotente, não como erro

### 7.3 Interface

- Registro ainda não sincronizado exibe indicador discreto (ponto ou ícone de nuvem) na linha do histórico
- Banner sutil no topo quando offline: "Sem conexão. Seus registros serão enviados depois"
- Nunca bloquear o formulário por falta de conexão
- Nunca exibir spinner de carregamento sobre dados que já existem localmente

### 7.4 Escopo do offline

- **Registrar, editar e excluir abastecimento:** funciona offline
- **Criar ou editar veículo, posto e membro:** requer conexão. São operações raras e evitam classe inteira de conflito
- **Dashboard e histórico:** leem da base local, funcionam offline com os dados já sincronizados

---

## 8. Design

### 8.1 Direção

Sóbrio e funcional, referência de app bancário. Fundo neutro, sem gradiente decorativo, sem ilustração. A cor existe para **identificar veículo**, nunca para decorar. Hierarquia construída com tamanho, peso e espaçamento, não com cor.

### 8.2 Paleta de veículos

Oito cores fechadas, escolhidas na criação do veículo. Sem color picker livre, para garantir contraste e distinção mútua.

| Nome | Hex |
|---|---|
| Azul | `#2563EB` |
| Verde | `#059669` |
| Âmbar | `#D97706` |
| Vermelho | `#DC2626` |
| Roxo | `#7C3AED` |
| Ciano | `#0891B2` |
| Rosa | `#DB2777` |
| Ardósia | `#475569` |

**Aplicação da cor:** barra vertical de 3 a 4px na lateral do card, ponto de 8px ao lado do apelido em listas, preenchimento de fatia ou barra em gráficos, borda do chip selecionado no formulário. Nunca como fundo de bloco grande, nunca como cor de texto de conteúdo.

#### Cor de identidade e cor semântica são conjuntos disjuntos

Identidade e semântica são dois eixos separados, e nenhum hex pertence aos dois:

- **Cor de identidade** é a paleta de veículo acima. Responde "de qual veículo é isso"
- **Cor semântica** comunica consequência de ação, como perigo numa exclusão. Responde "o que acontece se eu tocar"

Reusar um hex da paleta de veículo como cor semântica é proibido. Se o Vermelho de veículo fosse também a cor de perigo, o mesmo vermelho passaria a significar "veículo Vermelho" ou "cuidado" conforme o contexto, e a leitura instantânea que justifica a paleta fechada se perde.

A cor semântica de perigo é um vermelho próprio, mais escuro e menos saturado que o Vermelho de veículo, para que os dois nunca sejam confundidos:

| Uso | Hex |
|---|---|
| Perigo sobre superfície clara | `#991B1B` |
| Perigo sobre superfície escura | `#B91C1C` |

**Cor nunca é o único portador da mensagem.** Toda ação destrutiva leva ícone e texto, além da cor, e confirmação conforme a 8.6. Qualquer cor semântica que venha a ser necessária depois segue as duas regras: fora da paleta de veículo, e nunca sozinha.

### 8.3 Neutros e tema

Suportar tema claro e escuro seguindo a preferência do sistema, com alternância manual em Ajustes. Definir os neutros como escala de 50 a 900 e usar exclusivamente essa escala para fundo, superfície, borda e texto.

### 8.4 Tipografia

- Família de interface neutra e legível (Inter, ou a stack nativa do sistema)
- **Números tabulares obrigatórios** em todo valor monetário, medida e data: `font-variant-numeric: tabular-nums`. Sem isso os valores não alinham em coluna e o app perde o ar de ferramenta séria
- Valor monetário sempre com peso maior que o rótulo que o acompanha
- Total do mês no dashboard: maior elemento tipográfico do app inteiro

### 8.5 Formatação

- Moeda: `R$ 1.234,56`, sempre com separador de milhar e duas casas
- Litros: 2 casas, sufixo ` L`
- Preço por litro: 3 casas, formato `R$ 5,899/L`
- Odômetro: separador de milhar, sufixo ` km`
- Consumo: 1 casa, sufixo ` km/L`
- Custo por km: 2 casas, formato `R$ 0,84/km`. Menos casas que o preço por litro de propósito: o preço por litro é um valor lido na bomba e conferido no cupom, o custo por km é uma média que muda a cada registro, e a terceira casa dele seria precisão falsa. A unidade interna continua em milirreais por km, para que o arredondamento aconteça só na exibição
- Rótulo de mês: `agosto de 2026`, no seletor do dashboard (6.4) e no cabeçalho de grupo do histórico (6.7). É a data em detalhe desta mesma lista sem o dia, e não um terceiro formato. A forma abreviada `agosto/2026` existe só no resumo do WhatsApp (9.1), onde a linha precisa ser curta. E a abreviação de três letras, `ago`, existe só no eixo do gráfico de evolução (6.4, bloco 6), onde o rótulo tem a largura de uma barra e nada mais caberia
- Proporção do total: `42%`, sem casa decimal e sem sinal, como no exemplo da 9.1 — `Civic do pai: R$ 520,00 (42%)`. Usada no card de veículo do dashboard (6.4) e na exportação. Não leva sinal porque a parte nunca é negativa nem maior que o todo, o que a distingue da variação entre meses abaixo. Total zero não produz percentual: não é `0%`, é ausência de número, e o bloco que o exibiria não tem o que exibir
- Variação percentual entre meses: sem casa decimal e com sinal sempre explícito, `+12%` ou `-8%`. Quando a variação arredondar para zero, exibir `0%` sem sinal: `+0%` e `-0%` parecem defeito. Quando os dois meses não tiveram gasto, também `0%`: não houve variação, e chamar de novidade um mês vazio seria mentir. E **quando o mês anterior não teve gasto e o atual teve, não há variação a exibir** — variação contra zero não é número, então não é `0%` nem palavra nenhuma, é ausência de número, e a cláusula que a exibiria não tem o que exibir. Vale a mesma regra da proporção acima, pelo mesmo motivo. A versão anterior desta linha mandava exibir `novo`, e o token estava certo isolado: o que não funcionou foi a composição, porque a 6.4 o substitui num molde escrito para percentual e o resultado lido em uso foi "novo contra o mês anterior". Substantivo onde a frase esperava número
- Data em listas: `12 ago`. Data em detalhe: `12 de agosto de 2026`

### 8.6 Regras de interação

- Área de toque mínima de 44x44px
- Ações primárias na metade inferior da tela, alcançáveis com o polegar
- Nenhuma ação destrutiva sem confirmação
- Nenhum modal com mais de uma decisão
- Estados vazios sempre com ação sugerida, nunca só texto

---

## 9. Exportação

### 9.1 Resumo do mês para WhatsApp

Botão que gera texto puro e aciona a Web Share API. Formato:

```
Abastecimentos de agosto/2026

Total: R$ 1.240,50 em 8 abastecimentos

Civic do pai: R$ 520,00 (42%)
Onix da mãe: R$ 380,50 (31%)
Gol: R$ 240,00 (19%)
Moto: R$ 100,00 (8%)

Quem pagou:
Leonardo: R$ 640,00
Pai: R$ 600,50
```

Esta funcionalidade é a ponte de transição para sair do grupo de WhatsApp sem atrito social. Merece prioridade alta na v1.

### 9.2 Relatório PDF mensal

Gerado no cliente, sem dependência de servidor. Conteúdo: cabeçalho com casa e mês, total, quebra por veículo, quebra por pessoa e tabela completa dos abastecimentos do período.

---

## 10. Fora de escopo da v1

Registrado aqui para não ser reintroduzido por engano durante a implementação:

- Foto ou anexo de cupom fiscal
- Acerto de contas, saldo entre pessoas, divisão de despesa
- Meta ou orçamento mensal (campo `meta_mensal` já reservado no modelo)
- Importação do histórico do WhatsApp
- Manutenção, IPVA, seguro, multa e qualquer despesa que não seja combustível
- Geolocalização e busca de postos por proximidade
- Notificações push
- Múltiplas casas por usuário
- Ciclo de período customizado

## 11. Candidatos para a v2

Em ordem sugerida de valor:

1. **Comparativo de custo por km entre veículos de combustíveis diferentes.** A frota é mista (flex, gasolina puro e diesel) e comparar R$/km real entre eles é uma análise que quase nenhum app de mercado entrega. É a maior oportunidade específica deste caso
2. Meta mensal por veículo ou geral, com alerta ao ultrapassar
3. Calculadora de vantagem etanol vs gasolina para o veículo flex, usando o preço real dos postos registrados
4. Evolução do preço médio por litro ao longo do tempo, por posto
5. Registro de outras despesas do veículo

---

## 12. Critérios de aceite da v1

A v1 está pronta quando todas as afirmações abaixo forem verdadeiras:

1. Um usuário novo consegue entrar com Google, criar uma casa e cadastrar um veículo sem instrução externa
2. Um abastecimento comum é registrado em 3 toques a partir da tela inicial
3. O formulário salva com apenas veículo, data e valor preenchidos
4. Um abastecimento registrado em modo avião aparece imediatamente no histórico e é sincronizado ao voltar a conexão, sem duplicar
5. O dashboard exibe o total do mês corrente e a quebra por veículo, com percentual correto
6. O consumo médio aparece para o veículo que tem dois tanques cheios com odômetro, e não aparece para os demais
7. Odômetro regressivo gera aviso e permite salvar
8. Data futura é rejeitada
9. Um membro não consegue editar o abastecimento de outro membro; um admin consegue
10. Veículo arquivado some do formulário mas continua nos totais de meses anteriores
11. O veículo flex mostra seletor de combustível; o veículo a diesel não mostra o campo
12. O resumo do mês gera texto correto e abre o compartilhamento nativo
13. O app é instalável na tela inicial e abre sem barra de navegador
14. Todos os valores monetários alinham em coluna no histórico

### Estado: os 14 aprovados

Fechado em 21 de agosto de 2026, contra o projeto Supabase de verdade, com OAuth do Google e uso confirmado no celular.

O critério **4** foi o último, e é o único que merece nota. Ele está verificado em três camadas — unidade e propriedade na camada de sync, o fluxo ponta a ponta no Playwright, e o procedimento manual no aparelho instalado. A 13.10 tem o detalhe das três, o procedimento manual escrito para ser repetível, e o registro de por que o teste automatizado ficou um tempo marcado como `fixme`: havia um defeito de verdade nos gatilhos da 13.6 embaixo do marcador, e ele foi consertado.

O critério **9** é o único cuja evidência é de camada diferente das outras: quem pode editar o quê é regra de RLS (13.1), então ela é verificada no harness SQL sobre PGlite, com a ressalva da 13.10 sobre esse harness não ser idêntico ao Supabase valendo integralmente.

---

## 13. Arquitetura técnica

### 13.1 Decisão central

**SPA local-first, sem backend próprio.** O cliente conversa direto com o Supabase. Não existe camada de API intermediária, não existe servidor de aplicação, não existe função serverless na v1.

A consequência mais importante disso: **toda regra de segurança precisa viver no banco, via Row Level Security.** Qualquer validação que exista apenas no JavaScript é contornável pelo devtools. O código do cliente valida para dar boa experiência; o Postgres valida para valer.

### 13.2 Stack

| Camada | Escolha | Motivo |
|---|---|---|
| Build e dev server | Vite | SPA estática limpa, sem SSR brigando com offline-first |
| UI | React 19 + TypeScript | Ecossistema maduro para PWA e IndexedDB |
| Estilo | Tailwind CSS | Escala de neutros e tokens batem com a seção 8 |
| Componentes | shadcn/ui | Primitivos acessíveis, visual sóbrio, código no projeto |
| Base local | Dexie (IndexedDB) | API sã sobre IndexedDB, `useLiveQuery` reativo |
| Backend | Supabase | Postgres, Auth Google e RLS no tier gratuito |
| Validação | Zod | Schema único compartilhado entre formulário e sync |
| Formulário | react-hook-form | Integra com Zod, poucas re-renderizações |
| Gráficos | Recharts | Suficiente para barras e evolução mensal |
| PDF | @react-pdf/renderer | Geração no cliente, sem servidor |
| Datas | date-fns + date-fns-tz | Fuso fixo `America/Sao_Paulo` |
| PWA | vite-plugin-pwa | Workbox configurado com pouca cerimônia |
| Hospedagem | Vercel, plano Hobby | Build estático, deploy por push |
| Domínio | `*.vercel.app` gratuito | Custo zero. Domínio próprio fica para depois |

**Descartados e por quê:**
- **Next.js:** SSR e server components não agregam num app que precisa funcionar offline e renderizar de base local. Só adicionaria configuração para depois ser desligada
- **Clojure e ClojureScript:** o trabalho pesado aqui é service worker, IndexedDB e PWA, onde o ferramental JS está muito à frente. Como não existe backend, a força do Clojure não entra em jogo
- **PowerSync e ElectricSQL:** resolvem conflito multiusuário pesado, problema que este app não tem. Ver 13.6

### 13.3 Estado e fluxo de dados

Regra inviolável: **a interface nunca lê da rede.** Todo componente lê do Dexie via `useLiveQuery`. A sincronização escreve no Dexie e a interface reage sozinha. Isso elimina spinner, estado de carregamento e tratamento de erro de rede espalhado pelos componentes.

```
Componente  <--(useLiveQuery)--  Dexie (IndexedDB)  <--(sync)-->  Supabase
```

Não é necessário TanStack Query nem cache de servidor. O Dexie **é** o cache. Estado de interface efêmero (aba ativa, sheet aberto) fica em `useState` local ou num store mínimo.

### 13.4 Autenticação

- Supabase Auth com provider Google, configurado num projeto do Google Cloud (gratuito)
- **`usuario.id` é igual ao `auth.users.id`.** Isso simplifica todas as policies, que passam a comparar direto com `auth.uid()`
- A chave `anon` do Supabase é pública por natureza e pode ir no bundle. A segurança vem inteiramente da RLS, não do sigilo da chave

**Não existe trigger em `auth.users` criando linha em `public.usuario`, e não existe policy de insert em `usuario`.** Um insert liberado permitiria que qualquer autenticado que descobrisse um `casa_id` se inserisse numa casa alheia, e a RLS não tem como distinguir "estou entrando na casa certa" de "estou invadindo". Entrar numa casa é uma operação com regra de negócio, não um insert.

As duas únicas portas de entrada são funções `SECURITY DEFINER`, que rodam com privilégio elevado e por isso **precisam validar tudo internamente**, sempre a partir de `auth.uid()` e nunca de um id recebido por parâmetro:

**`criar_casa(p_nome text) -> uuid`**
1. Rejeita se `auth.uid()` for nulo
2. Rejeita se já existir linha em `usuario` para `auth.uid()`. Um usuário pertence a exatamente uma casa (4.2), então quem já tem casa não cria outra
3. Insere a casa e o `usuario` com `papel = 'admin'`, lendo nome, e-mail e foto do próprio token, **na mesma transação**. Isso garante a regra 3.3 de que a primeira pessoa é admin e que nunca existe casa sem admin
4. Retorna o `casa_id`

**`aceitar_convite(p_token text) -> uuid`**
1. Rejeita se `auth.uid()` for nulo
2. Rejeita se já existir linha em `usuario` para `auth.uid()`
3. Busca o convite pelo token. Rejeita se não existir, se `usado_em` não for nulo ou se `expira_em` já passou
4. Insere o `usuario` com `papel = 'membro'` e o `casa_id` **do convite**, nunca de parâmetro
5. Marca o convite com `usado_em = now()` e `usado_por_id`, invalidando o link (5.10)
6. Passos 3 a 5 na mesma transação, com o convite travado por `for update` para que dois aceites simultâneos do mesmo link não passem os dois
7. Retorna o `casa_id`

Os parâmetros levam prefixo `p_` porque colidiriam com o nome da coluna dentro do corpo da função, e o plpgsql recusa referência ambígua. Consequência no cliente: `supabase.rpc('criar_casa', { p_nome })` e `supabase.rpc('aceitar_convite', { p_token })`.

Consequência para o cliente: depois do login com Google, o app consulta `usuario` por `auth.uid()`. Se a linha existe, vai para o Início. Se não existe, vai para o onboarding, que chama uma das duas funções via `supabase.rpc`.

### 13.5 Row Level Security

Duas funções auxiliares resolvem quase tudo. Ambas são `security definer` para não recursar na RLS da própria tabela `usuario`, e ambas filtram `removido_em`: quem saiu da casa não é membro nem admin de nada.

```sql
create or replace function public.casa_do_usuario()
returns uuid language sql stable security definer set search_path = public as $$
  select casa_id from usuario
  where id = auth.uid() and removido_em is null
$$;

create or replace function public.eh_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(
    (select papel = 'admin' from usuario
     where id = auth.uid() and removido_em is null),
    false)
$$;
```

**Regra geral de toda policy de update do projeto: o `with check` é obrigatório e espelha o `using`.** Sem ele, o `using` autoriza a linha de origem mas nada impede que o update mova a linha para fora do escopo — trocar o `casa_id` e empurrar o registro para outra casa, por exemplo. `using` diz quais linhas posso tocar; `with check` diz em que estado posso deixá-las. As duas cláusulas são necessárias.

Policies de `abastecimento`, que materializam a regra 5.7:

```sql
alter table abastecimento enable row level security;

create policy ler on abastecimento for select
  using (casa_id = casa_do_usuario());

create policy criar on abastecimento for insert
  with check (casa_id = casa_do_usuario()
              and registrado_por_id = auth.uid());

create policy alterar on abastecimento for update
  using (casa_id = casa_do_usuario()
         and (registrado_por_id = auth.uid() or eh_admin()))
  with check (casa_id = casa_do_usuario()
              and (registrado_por_id = auth.uid() or eh_admin()));
```

**Não criar policy de `delete` em nenhuma tabela.** A exclusão é sempre soft delete, portanto um `update` em `deletado_em`, `arquivado_em` ou `removido_em`. Sem policy de delete, o `DELETE` físico fica bloqueado por padrão, que é exatamente o desejado.

Nas demais tabelas, a leitura é sempre liberada para a casa inteira (`casa_id = casa_do_usuario()`), coerente com a decisão de que todos veem tudo. A escrita varia por tabela e **não** é uniformemente restrita a admin:

| Tabela | Insert | Update | Delete |
|---|---|---|---|
| `casa` | Nenhum. Só via `criar_casa` | `eh_admin()` e casa própria | Nenhum |
| `usuario` | Nenhum. Só via `criar_casa` e `aceitar_convite` | `id = auth.uid()` para `nome` e `foto_url`; `eh_admin()` para `papel` e `removido_em` | Nenhum |
| `veiculo` | `eh_admin()` | `eh_admin()` | Nenhum |
| `posto` | Qualquer membro da casa | `eh_admin()` | Nenhum |
| `abastecimento` | Membro da casa, com `registrado_por_id = auth.uid()` | Autor ou admin | Nenhum |
| `convite` | `eh_admin()` | Nenhum. Só via `aceitar_convite` | Nenhum |

Notas sobre as duas linhas que fogem do padrão:

- **`posto` aceita insert de qualquer membro** porque a 3.2 e a 5.9 dão ao membro o direito de criar posto durante o registro, pela opção "Outro". O que ele não pode é editar nem arquivar posto existente
- **`usuario` tem dois updates com escopos diferentes** de coluna. O Postgres não restringe coluna por policy, então a separação é feita por trigger que rejeita alteração de `papel`, `casa_id` ou `removido_em` quando `auth.uid()` não é admin. A regra 3.3 de casa nunca ficar sem admin também vive nesse trigger

Triggers obrigatórios. É onde vive tudo que policy não sabe expressar: policy autoriza linha, não sabe dizer "esta coluna não mudou" nem comparar a linha nova com a antiga.

- `atualizado_em = now()` em todo update de `casa`, `usuario`, `veiculo`, `posto` e `abastecimento`. O pull incremental e a resolução de conflito dependem inteiramente desse campo (13.6), e o timestamp é sempre do servidor: se o cliente mandasse o dele, um relógio adiantado venceria toda edição alheia para sempre
- Colunas imutáveis de `abastecimento`: `id`, `casa_id`, `registrado_por_id` (4.5) e `criado_em`
- Coerência de `abastecimento`, em insert e update:
  - data não futura, com fuso fixo em `America/Sao_Paulo` (5.6). Vive em trigger porque `check` exige função immutable e `now()` é stable
  - `veiculo_id`, `posto_id`, `pagante_id` e `registrado_por_id` pertencendo à mesma casa do registro. Sem isso, quem descobrisse o uuid de um veículo de outra casa poderia apontar para ele
  - veículo ativo na criação (4.5), mas não na edição: abastecimento antigo de veículo arquivado continua editável e excluível (5.8)
  - `combustivel` contido em `veiculo.combustiveis_aceitos` (5.2), verificado só quando o valor entra ou muda, para que remover um combustível do veículo depois não congele o histórico
- Colunas privilegiadas de `usuario`: `id`, `casa_id`, `email` e `criado_em` imutáveis para todos, `papel` e `removido_em` só por admin, mais a regra 3.3 do último admin

**Ano do veículo:** a 4.3 pede "entre 1950 e ano atual + 1", que também depende de `now()` e por isso não cabe em `check`. Como é metadado decorativo, sem efeito em nenhum cálculo de dinheiro, o banco fica com a faixa grosseira de 1950 a 2100 e o limite exato vive no schema Zod do formulário. É a única regra da especificação cuja fronteira exata não está no banco.

### 13.6 Camada de sincronização

Escrita à mão. O escopo real é pequeno porque o modelo já foi desenhado para isso: UUID no cliente, soft delete e last-write-wins.

**Tabelas no Dexie:** espelho de `casa`, `abastecimento`, `veiculo`, `posto` e `usuario`, mais uma tabela `outbox`. `casa` entra no espelho — é uma linha só, e o nome da casa aparece no cabeçalho do relatório PDF (9.2), que precisa funcionar offline. `convite` fica fora: é operação online e rara, e não alimenta nenhuma tela.

Todas as cinco tabelas espelhadas têm `atualizado_em` mantido por trigger (13.5), porque o pull é incremental por esse campo. Sem ele em `casa`, `veiculo`, `posto` e `usuario`, o pull dessas tabelas não teria por onde filtrar.

**`outbox`:** `{ id, tipo: 'upsert' | 'delete', tabela, payload, criado_local_em, tentativas, erro }`

Na prática, apenas `abastecimento` passa pelo outbox. Veículo, posto e membro exigem conexão (7.4) e são escritos direto no Supabase, com o Dexie atualizado pelo pull seguinte. E apenas `upsert` é enfileirado: exclusão é soft delete, portanto um update, e delete físico não tem policy que o permita (13.5).

**Uma operação pendente por registro.** Editar duas vezes antes de o push rodar substitui o payload da operação existente em vez de enfileirar outra. O upsert manda a linha inteira, então duas operações do mesmo `id` seriam a versão velha seguida da nova: trabalho dobrado, e uma janela em que a tela mostra o estado antigo depois de a primeira subir. A posição na fila continua sendo a da primeira alteração pendente, que é a ordem em que as coisas aconteceram.

**Mapper de unidades:** a fronteira onde inteiro vira decimal e vice-versa. O Dexie guarda os inteiros da menor unidade (centavos, mililitros, milirreais, quilômetros) definidos em 4.5, e o Postgres guarda os `numeric` da seção 4. Toda tradução acontece em um único módulo do sync, em duas funções por tabela: uma para o push, outra para o pull. Nenhum outro lugar do código divide ou multiplica por 100 ou 1000, exceto os formatadores de exibição da 8.5.

**Escrita local**
1. Gerar UUID v4 no cliente
2. Gravar no Dexie e a interface já reflete
3. Enfileirar a operação no `outbox`
4. Disparar o push de forma otimista, sem bloquear a interface

**Push**
```
para cada op do outbox, ordenado por criado_local_em:
  upsert no Supabase com onConflict = 'id'
  se sucesso        -> remover op do outbox
  se erro de rede   -> parar o loop, tentar de novo depois
  se erro de regra  -> marcar op com erro e exibir ao usuário
```
O `upsert` por `id` torna o reenvio idempotente. Reenviar a mesma operação duas vezes nunca duplica registro.

**O push escreve de volta a linha que o servidor devolve** (`.select()` no upsert), antes de remover a operação da fila. Não é otimização: o `atualizado_em` local é provisório, posto pelo relógio do aparelho, e o do servidor é o que vale (13.5). Sem essa escrita, um relógio **adiantado** deixaria a linha local com timestamp maior que o do servidor para sempre, e o pull passaria a descartar a versão de verdade por parecer mais antiga — o registro nunca mais se reconciliaria, sem nenhum sintoma visível.

**Pull**
```
desde = localStorage['ultimo_sync.<tabela>']  (ISO, default 1970)
linhas = select * from tabela where atualizado_em > desde order by atualizado_em
para cada linha:
  local = dexie.get(linha.id)
  se local ausente ou linha.atualizado_em > local.atualizado_em:
    dexie.put(linha)
ultimo_sync.<tabela> = max(atualizado_em recebido)
```

**Um marcador por tabela, nunca um global.** Se `abastecimento` chegou até 12:00 e `posto` só até 11:00, um marcador único gravaria o máximo entre os dois e a próxima sincronização pediria `posto` a partir de 12:00 — tudo que mudou nessa tabela entre 11:00 e 12:00 nunca mais seria buscado. Não é lentidão, é perda silenciosa de dado.

**Duas guardas em cima do last-write-wins**, que a 7.2 exige e o pseudocódigo não mostra:

- **Registro com operação pendente no outbox não é sobrescrito pelo pull.** Ele tem alteração que o servidor ainda não viu, e aceitar a versão remota apagaria a edição de quem está com o aparelho na mão. O empate se resolve quando o push sobe e escreve de volta a linha do servidor
- **`deletado_em` preenchido localmente vence**, independente do timestamp. Ressuscitar registro excluído é o pior resultado possível: o total do mês volta a contar algo que a pessoa já apagou

**Linha que o mapper não consegue ler vai para a quarentena e é pulada, não propagada.** Coluna nova que este cliente ainda não conhece, ou `numeric` com escala inesperada, faria uma exceção travar a sincronização inteira para sempre, porque toda tentativa seguinte partiria do mesmo marcador e bateria na mesma linha. Uma linha faltando é ruim; o app parar de sincronizar é pior.

Mas pular **e deixar o marcador passar por cima** troca um problema visível por um invisível, que é pior. Se a causa era um defeito de mapper corrigido depois, aquela linha fica ausente **neste aparelho para sempre**, porque o `ultimo_sync` já passou dela, enquanto aparece normalmente para quem sincronizou depois da correção. Dois aparelhos da mesma casa mostrando totais diferentes, sem nenhum sintoma que aponte a causa. Divergência silenciosa entre dispositivos é pior que erro visível.

Daí a **quarentena**, uma tabela local com a linha bruta como ela chegou, a tabela de origem, o `atualizado_em` e a contagem de tentativas:

- **Todo pull tenta reprocessar a quarentena antes de seguir.** É o que dá caminho de volta para a linha depois de uma correção de mapper, sem depender do marcador
- **O que decide a saída da quarentena é voltar a ser legível, não ser aplicada.** Linha que passa pelo mapper e é recusada pela regra de conflito cumpriu seu ciclo; quarentena é sobre legibilidade, e conflito é outra decisão. Misturar as duas deixaria entrada presa para sempre
- **Linha que chega legível substitui a entrada guardada dela**, que é o caso de alguém ter corrigido o dado no servidor
- **Linha sem `id` utilizável é guardada sob uma impressão digital do conteúdo**, para que a mesma linha ruim não crie uma entrada nova a cada pull
- **A quarentena não tem teto de tamanho.** Um limite protegeria contra crescimento local em troca de descartar exatamente a linha que o mecanismo existe para não perder

O resultado do pull carrega quantas linhas foram recuperadas, quantas ficaram ilegíveis e o tamanho da quarentena, para a interface poder dizer que algo não foi lido em vez de a pessoa descobrir sozinha que um registro não aparece no outro aparelho.

**Gatilhos de sincronização:** ao abrir o app, no evento `online`, após cada escrita local bem sucedida, e no `visibilitychange` quando a aba volta a ficar visível.

**Resolução de conflito**
- Last-write-wins comparando `atualizado_em`
- `deletado_em` preenchido sempre vence, independente do timestamp
- Cadastro de veículo, posto e membro exige conexão. São operações raras e isso elimina uma classe inteira de conflito

**Interface:** registro presente no `outbox` recebe indicador discreto de pendente na linha do histórico. Banner sutil quando offline. O formulário nunca bloqueia por falta de conexão.

### 13.7 PWA

- `vite-plugin-pwa` em modo `autoUpdate`
- Estratégia de cache: precache de todo o app shell, sem cache de requisição ao Supabase, já que os dados vêm do Dexie
- Manifest com `display: standalone`, ícones 192 e 512, `theme_color` acompanhando o tema
- Aviso de nova versão disponível com ação de recarregar

### 13.8 Convenções de código

- **Dinheiro em centavos como inteiro** em todo o JavaScript. Float em real gera erro de arredondamento nos totais. Converter apenas na exibição. No Postgres, `numeric(10,2)`
- Litros e odômetro também como inteiros na menor unidade (mililitros e quilômetros) pelo mesmo motivo
- **Preço por litro em milirreais** (milésimos de real) como inteiro. Centavos não representariam `R$ 5,899/L` sem float. A tabela de representação numérica completa está em 4.5, e a conversão acontece só no mapper do sync (13.6) e nos formatadores (8.5)
- Schemas Zod como fonte única de verdade dos tipos, com os tipos TS derivados via `z.infer`
- Cálculos de domínio (consumo, custo por km, derivação de preço) isolados em funções puras, sem acesso a Dexie ou React
- **Erro vindo do `supabase-js` não é instância de `Error`, e existe um caminho único para extrair a mensagem dele.** O que `.from()` e `.rpc()` devolvem em `error` é objeto literal com `message`, `code`, `details` e `hint` — `constructor: Object`, `instanceof Error` falso. A biblioteca *também* exporta uma classe `PostgrestError` que estende `Error`, e é isso que faz o contrário parecer verdade: quem confere a classe conclui que está tudo bem, quem confere o valor descobre que não. Já `auth.*` devolve `AuthApiError`, que **é** `Error`. A consequência de escrever `falha instanceof Error ? falha.message : 'genérico'` é descartar em silêncio o texto do `raise exception`, e foi assim que os três motivos de recusa da 5.10 viraram um só e que apelido duplicado passou a culpar a rede
- **Toda extração de mensagem de erro passa por `mensagemDoErro`, e toda rejeição do Supabase que suba como exceção passa por `comoErro`**, as duas em `dados/erro.ts`, com teste próprio sobre a forma **de verdade** dos erros e não sobre a que a tipagem promete. São as duas metades da mesma garantia, e a redundância é de propósito: a primeira acerta mesmo que alguém esqueça a segunda. `instanceof Error` fora desse arquivo só é legítimo para distinguir `name` — o `AbortError` do `navigator.share`, que é `DOMException` e é `Error` de verdade. Conserto caso a caso não serve aqui: o defeito não foi escrever a linha errada, foi a linha certa não existir, então cada tela reinventou a mesma e todas erraram igual

### 13.9 Estrutura de pastas sugerida

```
src/
  app/            rotas e layout
  features/
    abastecimento/
    veiculo/
    posto/
    dashboard/
    ajustes/
    exportacao/
  dominio/        funções puras de cálculo, schemas Zod
  dados/
    dexie.ts      definição da base local
    supabase.ts   client
    sync/         push, pull, outbox
  ui/             componentes compartilhados, tokens
```

### 13.10 Testes

Três camadas, cada uma cobrindo um risco diferente:

**1. Vitest nas funções puras de `dominio/`.** Consumo médio com parciais no meio, derivação de preço, formatação monetária e validação de odômetro são os alvos de maior valor.

Exemplo escolhido a dedo não é suficiente nesta camada, e isso não é opinião: o defeito da âncora de intervalo da 5.3 atravessou 132 verificações de exemplo sem ser notado e apareceu no primeiro caso que não foi escolhido por nós. Exemplo prova que um caso funciona; propriedade prova que uma afirmação vale para o conjunto. As duas convivem, com `fast-check` para a segunda.

**2. Harness SQL sobre PGlite para migrations, policies e triggers.** Em `supabase/tests/`, rodando com `npm run test:sql`. Aplica um stub do que o Supabase fornece (`auth.users`, `auth.uid()`, os roles `anon` e `authenticated`), aplica as migrations na ordem e exercita as regras como usuário de verdade, via `set role` mais o claim da requisição.

Esta camada existe porque, pela 13.1, a RLS é a **única** fronteira de segurança do app. Não há backend, e o que mora só no JavaScript é contornável pelo devtools. Fronteira de segurança sem teste de regressão quebra em silêncio quando alguém mexe numa policy meses depois. O harness cobre pelo menos: as duas portas de entrada da 13.4, o ciclo de vida do convite, quem escreve o quê em cada tabela, os triggers de imutabilidade e coerência, a regra 3.3 do último admin, o soft delete e a idempotência do upsert por `id`. Também verifica a estrutura: RLS habilitada em toda tabela, nenhuma policy de delete, e todo índice com nome na convenção do projeto.

**Limitação, que precisa ficar explícita:** o harness roda sobre PGlite com autenticação stubada, e isso **não é idêntico ao Supabase**. Roles, o comportamento de `auth.uid()` e o formato do nome e do e-mail vindos do `raw_user_meta_data` do Google se comportam diferente no ambiente real. Passar no harness não substitui verificar no projeto de verdade, e nenhuma mudança de policy deve ir para produção só com o verde local.

**Verificação no ambiente real: feita.** Em 20 de agosto de 2026, depois da fase 3, o caminho inteiro foi exercitado num projeto Supabase de verdade, com Google OAuth configurado e uso em celular:

- as cinco migrations aplicadas na ordem, sem erro
- login com Google, e `criar_casa` criando casa e admin
- **nome e e-mail vindos do `raw_user_meta_data` chegando corretos na linha de `usuario`**, que era a dúvida específica desta ressalva
- cadastro de veículo, que exige conexão (7.4)
- registro de abastecimento pelo celular, com o fluxo da 6.5

Isso encerra a pendência de "conferir no projeto de verdade" para o schema, as funções de entrada e o fluxo de registro. O que **continua valendo** é a parte prospectiva da ressalva: mudança de policy, de trigger ou das funções `SECURITY DEFINER` precisa ser reverificada no ambiente real, porque o verde do harness não cobre roles nem o formato do metadado do Google.

**3. Playwright em um único fluxo crítico:** registrar offline, voltar a ficar online, confirmar que sincronizou sem duplicar.

Não perseguir cobertura ampla de interface. O retorno está nos cálculos, na fronteira de segurança e no sync.

#### O critério de aceite 4 é verificado em três camadas

Ele tem tratamento próprio aqui porque é o único comportamento do projeto em que uma falha significa dado errado no bolso de quatro pessoas em vez de tela feia — e porque a história de como ele foi verificado é a parte mais instrutiva do projeto.

**Camada de unidade e de propriedade, em `src/dados/sync/`.** `sync.test.ts` exercita `empurrar` e `puxar` contra o servidor em memória do `servidor-falso.ts`, e `propriedades.test.ts` sustenta as afirmações que valem para qualquer entrada — "drenar o outbox nunca duplica registro" e "nenhuma resposta do servidor faz o pull lançar" — sobre roteiros sorteados de operação com queda de conexão e desvio de relógio.

`gatilhos.test.ts` cobre o **compositor**, e ele existe porque a ausência dele custou um defeito. As duas outras exercitam `empurrar` e `puxar` diretamente, o que é o certo para o algoritmo e deixa de fora exatamente o pedaço que decide *quando* eles rodam. Ver a lição abaixo.

**Camada ponta a ponta, em `testes-e2e/sync-offline.spec.ts`.** Dois cenários, e a divisão entre eles não é arbitrária: é a limitação do Playwright descrita a seguir.

**Camada manual, no aparelho de verdade.** Nenhuma das duas anteriores prova que o app instalado na tela inicial de um celular de verdade, com modo avião de verdade e um projeto Supabase de verdade, faz a coisa certa. O procedimento está escrito abaixo para ser repetível.

#### A limitação do Playwright com service worker

**O Playwright não intercepta requisição de página controlada por service worker.** Enquanto o service worker está no comando, o `fetch` do app não passa pelo `context.route`: ele vai para a rede de verdade, e o push falha contra o host de teste, que não existe.

A consequência é estrutural e não tem contorno honesto: **um único teste não consegue observar as duas metades do critério 4 ao mesmo tempo.** Ou o service worker está ativo, e aí o app abre sem rede mas o servidor em memória fica inalcançável; ou está bloqueado, e aí o servidor em memória responde mas não há service worker para servir a abertura offline.

Então o arquivo tem dois blocos, cada um no contexto em que o seu assunto é observável:

- **`drenar a fila ao voltar a conexão`**, com `serviceWorkers: 'block'`. O assunto é o app falando com o servidor, e o service worker não participa dessa decisão
- **`abrir sem rede depois de instalado`**, com service worker ativo. O assunto é ele

Isso é **cobertura completa em duas metades**, não uma lacuna. Não há pendência aberta aqui, e não vale gastar sessão futura tentando unir os dois: desligar a rede pelo CDP em vez de por rota não resolve, porque o problema não é como a rede cai — é que o servidor em memória vive numa camada que o service worker contorna.

#### A lição que o `fixme` deixou

O teste de drenagem passou um tempo marcado como `fixme`, com a hipótese registrada de que a falha era limitação do harness. **Não era.** Era defeito de verdade na 13.6, e o marcador estava escondendo ele.

`sincronizar` deduplicava chamada concorrente devolvendo a promessa em andamento e **descartando** o gatilho. Só que uma sincronização que já passou pelo push não responde por um gatilho que chegou depois disso: o caso real é o posto com sinal ruim, em que salvar dispara o push otimista, o push tropeça na rede, e o sinal volta um segundo depois — com o evento `online` caindo numa sincronização que ainda está rodando mas cuja única tentativa de push já falhou. O gatilho era descartado, nada mais tentava, e o registro ficava pendente até alguém reabrir o app. Sem erro, sem sintoma. O conserto está descrito em `sync/index.ts`.

Três coisas valem mais que o conserto:

1. **A asserção de ausência era vácua, e foi ela que jogou o diagnóstico no lugar errado.** `toHaveCount(0)` logo depois de `page.reload()` passa na hora, porque a lista ainda não desenhou. É o terceiro modo de falha do método, e a regra da âncora está com ele
2. **O `reload` mascarava o gatilho de verdade.** Reabrir é um dos quatro gatilhos da 13.6 e drenava a fila, então o teste "funcionava por outro caminho" e o `online` quebrado ficava invisível. Quando um teste tem mais de um caminho para o mesmo efeito, ele precisa exercitar **o caminho que ele diz exercitar**, sozinho
3. **A verificação manual bem sucedida não é prova de que o automatizado está errado.** É o caso registrado adiante, em "manual verde e automatizado vermelho"

**Verificação manual no aparelho, feita em 21 de agosto de 2026** e escrita para ser repetível:

1. Abrir o app pelo ícone na tela inicial, não pelo navegador. É o que garante que se está testando o app instalado, com service worker no comando
2. Ativar o modo avião
3. Registrar um abastecimento pelo fluxo da 6.5
4. Conferir que ele aparece na lista **na hora**, com o indicador de pendente da 7.3
5. Desativar o modo avião e **não tocar em nada**. Não reabrir, não trocar de aba, não puxar para atualizar: o gatilho em teste é o evento `online`, e qualquer um dos outros três da 13.6 mascara o resultado
6. Conferir que o indicador de pendente some sozinho
7. Conferir no Table Editor do Supabase que a linha chegou, **uma vez só**

O passo 5 é o que dá valor ao procedimento, e é o passo que a leitura descuidada corta.

Isso encerra o critério 4. O que continua valendo é a mesma parte prospectiva da ressalva do harness SQL: mexer na camada de sync pede rodar as três camadas de novo, porque cada uma vê um modo de falha que as outras duas não veem.

#### Três métodos que valem para as três camadas

**Toda propriedade nova precisa ser vista reprovando antes de entrar.** Escreveu a propriedade, quebre de propósito o código que ela cobre, confirme que ela falha, desfaça. Propriedade que nunca foi vista reprovando não prova nada: ela pode estar afirmando algo trivialmente verdadeiro, medindo a coisa errada, ou nem chegando na asserção. É o mesmo raciocínio de conferir que o alarme dispara antes de confiar nele, e custa um minuto. As duas propriedades da âncora de intervalo foram verificadas assim, e a mensagem do commit registra com que números elas falharam na versão defeituosa.

**São quatro modos de falha diferentes, e cada um é mais difícil de ver que o anterior.** A verificação é parecida; o que muda é a pergunta que ela responde.

1. **Propriedade verde por engano.** Nunca foi vista reprovando, e pode estar afirmando algo trivial, medindo outra coisa ou nem alcançando a asserção. Aparece na hora em que se quebra o código: ela continua passando
2. **Propriedade correta com gerador cego.** Ela reprova quando o código é quebrado, então parece boa, mas o gerador nunca visita a região onde o invariante importa — e a versão defeituosa que ela deveria pegar em produção passaria. Não aparece quebrando o código de qualquer jeito: aparece quando se pergunta *qual entrada tornaria este invariante falso, e o gerador chega nela?*
3. **Asserção que passa por chegar cedo demais.** Ela mede a coisa certa, sobre o dado certo, e passa porque foi avaliada num instante em que a resposta certa ainda não existia. Não aparece quebrando o código nem consertando o gerador: aparece quando se pergunta *o que prova que o momento de medir chegou?*

O segundo modo apareceu duas vezes neste projeto, sempre pela mesma pergunta. Na 13.6, "o estado local converge para o do servidor" reprovava quando o push era quebrado, mas o gerador usava relógio local atrasado, o caso em que o pull conserta qualquer descuido; só com desvio de relógio sorteado a propriedade passou a cobrir o que dizia cobrir. E "nenhuma linha recebida desaparece sem rastro" reprovava com e sem o mecanismo que ela testa, porque o gerador produzia linha que o servidor nem devolvia — a propriedade estava errada, não o código.

O terceiro apareceu uma vez, e custou uma sessão inteira. No teste ponta a ponta do critério 4, um `toHaveCount(0)` sobre o indicador de pendente rodava logo depois de `page.reload()` e passava **porque a lista ainda não tinha desenhado**. Zero elementos era verdade, e era verdade pelo motivo errado. O teste seguia para conferir o servidor antes de qualquer push ter rodado, a falha aparecia num ponto que não era o do problema, e o diagnóstico foi para o lugar errado — "o push não reencontra a operação na fila" — quando o defeito real estava no descarte de gatilho da 13.6.

4. **Duas camadas verdes sobre a mesma regra, e o meio entre elas quebrado.** Cada uma prova a sua metade e nenhuma prova a junção. Não aparece quebrando o código, nem consertando o gerador, nem ancorando a medição: aparece quando se pergunta *quem testa o caminho entre o que produz o dado e o que o consome?*

O quarto apareceu uma vez, no lado do convidado da 5.10, e é o mais barato de reproduzir. O harness SQL provava que a `aceitar_convite` recusa com três mensagens distintas. A unidade provava que cada mensagem vira a frase certa para o convidado. As duas verdes, e na tela os três casos diziam "não foi possível agora, confira sua conexão" — porque o valor que `.rpc()` devolve em `error` é objeto literal e **não** é instância de `Error` — apesar de a biblioteca exportar uma classe `PostgrestError` que estende `Error`, o que fazia a verificação apressada concluir o contrário — então o `falha instanceof Error ? falha.message : generico` da interface descartava a mensagem antes de ela chegar na tradução. A convenção que fechou isso está na 13.8. A unidade não via porque ela chama a tradução com a string na mão, que é justamente o passo que estava faltando. Quem viu foi o teste ponta a ponta, que é o único que atravessa banco, camada de dados e tela na mesma execução. A lição não é "escreva mais teste ponta a ponta": é que **duas camadas verdes não somam cobertura quando existe código entre elas que nenhuma das duas executa.**

**Asserção de ausência precisa de âncora que prove que o momento certo chegou.** Contar zero é o resultado que uma página vazia dá de graça, então ela nunca se sustenta sozinha. A âncora pode ser esperar por presença antes — a navegação apareceu, a linha desenhou — ou não navegar: a versão consertada afirma a ausência na mesma página em que o indicador estava visível uma linha acima, e aí zero só pode significar que ele sumiu. A regra vale para toda asserção negativa, em qualquer camada: `toHaveCount(0)`, `not.toBeVisible`, lista vazia, `deletado_em` nulo.

Então o método completo tem quatro passos: **quebre o código; pergunte se o gerador alcança o caso difícil; pergunte o que ancora o instante da medição; e pergunte quem executa o caminho entre uma camada e a outra.** Quando a resposta do segundo for não, o conserto é no gerador, e vale registrar na mensagem do commit qual região ele passou a visitar. Quando a do terceiro for "nada", a asserção não vale nada ainda.

#### Manual verde e automatizado vermelho: o automatizado estava certo

Vale registrar como caso, porque a intuição empurra para o lado errado e neste projeto ela empurrou.

O critério 4 foi verificado à mão no celular, com modo avião de verdade e o Supabase de verdade, e **passou**. O teste ponta a ponta do mesmo critério **falhava**. A conclusão natural — e a que ficou registrada por uma sessão — foi que o app estava correto e o harness era limitado. Estava invertida: o defeito era real, e era o automatizado que o estava mostrando.

A razão é que o cenário do defeito **não é reproduzível à mão**. Ele exige que o gatilho `online` chegue depois de o push ter falhado por rede e antes de aquela sincronização terminar — uma janela de milissegundos. No celular, desativar o modo avião leva segundos, e nesse tempo a sincronização do salvamento já encerrou: o gatilho encontra o caminho livre e funciona. O harness produz a sobreposição de graça, porque ali as duas coisas acontecem no mesmo instante.

A lição não é que o manual valha menos. É que **as camadas não são redundantes, são complementares**, e por isso divergência entre elas é informação e não ruído:

- o manual vê o que só existe no aparelho de verdade — service worker no comando, ícone na tela inicial, rede de celular, RLS e triggers reais
- o automatizado vê o que só existe sob controle de tempo — a ordem exata dos gatilhos, a janela estreita, o relógio adiantado

**Quando as duas discordam, a pergunta certa não é qual acreditar, é qual condição uma delas alcança que a outra não alcança.** Foi essa pergunta que achou o defeito, e nenhuma quantidade de repetição manual teria achado.

**Gerador plausível e gerador hostil respondem perguntas diferentes, e misturar os dois produz teste que mente.** Invariante de faixa — "consumo entre 1 e 50 km/L", "custo por km positivo" — só faz sentido sobre dado que um uso real produziria, e afirmar isso sobre entrada arbitrária seria falso. Invariante de robustez e de estrutura — "nada lança", "nunca duplica", "a soma das distâncias não passa da amplitude dos odômetros" — precisa exatamente do contrário: qualquer combinação que os limites do modelo permitam, incluindo as absurdas. Um gerador só não cobre as duas, e o que resolve é ter dois, cada um com o seu conjunto de afirmações.

A distinção reaparece inteira na camada de sync (13.6), e é bom entrar na fase com ela clara: "drenar o outbox nunca duplica registro" e "nenhuma resposta do servidor faz o pull lançar" valem para qualquer entrada; "o estado local depois do sync é igual ao do servidor" só vale para uma sequência coerente de operações.

### 13.11 Custos e limites

| Item | Custo |
|---|---|
| Vercel Hobby | Gratuito, uso não comercial |
| Supabase free | Gratuito |
| Domínio `*.vercel.app` | Gratuito |
| Google Cloud (OAuth) | Gratuito |

**Atenção:** projeto Supabase no plano gratuito é pausado após período sem atividade. O uso semanal esperado deste app evita isso, mas vale conhecer o comportamento. Limites de tier gratuito mudam com frequência e devem ser conferidos nos sites oficiais antes do início.

### 13.12 Variáveis de ambiente

```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

Ambas públicas por natureza. Nenhuma chave de service role deve existir no projeto, já que não há backend.
