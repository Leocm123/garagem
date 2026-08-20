# Prompts para o Claude Code

Coloque o arquivo `especificacao-app-abastecimento.md` na raiz do repositório antes de começar.

---

## Prompt inicial (fase 0: fundação)

```
Vou construir o Garagem, um PWA de controle de abastecimento para uso
familiar. A especificação completa está em
`especificacao-app-abastecimento.md`, na raiz do repositório.

Leia o documento inteiro antes de escrever qualquer código. Ele é a
fonte de verdade do projeto: modelo de dados, regras de negócio,
arquitetura e critérios de aceite estão todos definidos e fechados.

Como quero trabalhar:

- Implementação em fases. Não construa o app inteiro de uma vez.
  Cada fase termina com algo verificável, e eu reviso antes da próxima.
- Se algo na especificação estiver ambíguo, contraditório ou faltando,
  pergunte antes de decidir por conta própria. Não invente regra.
- Não adicione funcionalidade que não esteja na especificação. A
  seção 10 lista explicitamente o que está fora de escopo da v1.
- Prefira código direto e legível a abstração antecipada.
- Comentário só onde o motivo não for óbvio pelo código.

Nesta primeira fase, quero apenas a fundação:

1. Projeto Vite + React 19 + TypeScript configurado
2. Tailwind e shadcn/ui instalados, com os tokens da seção 8
   (paleta de 8 cores dos veículos, escala de neutros, tema claro e
   escuro, números tabulares)
3. Estrutura de pastas conforme a seção 13.9
4. Migrations SQL do schema completo da seção 4, incluindo enums,
   índices, constraints e o trigger de `atualizado_em`
5. Policies de RLS conforme a seção 13.5, para todas as tabelas
6. Client do Supabase configurado com as variáveis da seção 13.12

Sem telas ainda, sem sync ainda.

Antes de começar, me mostre um resumo do que entendeu do documento e
liste as dúvidas que ficaram.
```

---

## Fase 1: domínio puro

```
Agora as funções puras de domínio, em `src/dominio/`, sem nenhuma
dependência de React, Dexie ou Supabase.

1. Schemas Zod de todas as entidades da seção 4, com os tipos TS
   derivados via z.infer
2. Derivação de valor, litros e preço por litro (regra 5.1)
3. Consumo médio tanque a tanque, incluindo o tratamento de
   abastecimentos parciais no intervalo (regra 5.3)
4. Custo por quilômetro (regra 5.4)
5. Validações de odômetro (regra 5.5) e data (regra 5.6)
6. Formatação de moeda, litros, preço por litro, odômetro, consumo e
   data (seção 8.5)

Lembre da convenção da seção 13.8: dinheiro em centavos inteiros,
litros em mililitros, nada de float.

Escreva testes Vitest para cada uma dessas funções, cobrindo os casos
de borda. Quero especialmente os testes de consumo médio com parciais
no meio do intervalo, e o caso de dados insuficientes onde a métrica
não deve ser calculada.
```

---

## Fase 2: base local e sincronização

```
Agora a camada de dados, seções 13.3 e 13.6.

1. Definição do Dexie espelhando as tabelas, mais a tabela `outbox`
2. Escrita local com UUID gerado no cliente e enfileiramento no outbox
3. Push: drenar o outbox com upsert idempotente por id
4. Pull: buscar por `atualizado_em` maior que o último sync
5. Resolução de conflito last-write-wins, com deleção sempre vencendo
6. Gatilhos de sync: abertura do app, evento `online`, após escrita
   local, e `visibilitychange`

Restrição inviolável: a interface nunca lê da rede. Todo componente
vai ler do Dexie via useLiveQuery.

Esta é a parte mais delicada do projeto. Mantenha o sync isolado em
`src/dados/sync/`, sem nada de React dentro. Quando terminar, escreva
um teste que simule: escrever offline, voltar online, sincronizar, e
confirmar que não duplicou.
```

---

## Fase 3: registro de abastecimento

```
Agora a primeira tela de verdade, seção 6.5.

O botão (+) e o formulário de novo abastecimento. Requisito central:
o caso comum precisa ser abrir, digitar o valor e salvar. Três toques.

- Pré-preenchimento conforme a seção 6.5
- Três campos obrigatórios sempre visíveis, cinco opcionais recolhidos
  atrás de "Mais detalhes"
- Campo de combustível adaptativo pela regra 5.2: veículo de
  combustível único não mostra o campo
- Avisos não bloqueantes de odômetro, com opção de salvar assim mesmo
- Teclado numérico e foco automático no campo de valor

Junto, o mínimo de cadastro de veículo necessário para o formulário
funcionar.
```

---

## Fase 4: dashboard, veículos e histórico

```
As telas restantes: Início (6.4), Veículos (6.6), Histórico (6.7) e
a navegação da seção 6.1.

Siga a ordem vertical exata do dashboard descrita em 6.4. Atenção às
regras de exibição condicional: R$/km e consumo médio só aparecem
quando há dados suficientes. Quando não houver, o bloco não aparece.
Nada de zero, traço ou placeholder de erro.

Aplique a disciplina de cor da seção 8.2: cor só como acento pontual,
nunca como fundo de bloco.
```

---

## Fase 5: PWA e exportação

```
Fechamento da v1.

1. vite-plugin-pwa em modo autoUpdate, manifest e ícones (seção 13.7)
2. Indicador de registro pendente e banner de offline (13.6)
3. Resumo do mês para WhatsApp via Web Share API, no formato exato
   da seção 9.1
4. Relatório PDF mensal gerado no cliente (9.2)

Depois, percorra os 14 critérios de aceite da seção 12 e me diga
quais passam e quais não passam.
```

---

## Prompts de apoio

**Quando algo sair do combinado:**
```
Isso não está na especificação. Confere na seção X e me diga se eu
entendi errado ou se o documento precisa ser atualizado.
```

**Antes de fechar cada fase:**
```
Revise o que você acabou de escrever contra a especificação e me
aponte qualquer divergência, por menor que seja.
```
