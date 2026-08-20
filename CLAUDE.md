Este projeto segue `especificacao-app-abastecimento.md`,
que é a fonte de verdade. Leia antes de qualquer alteração.

- Não implemente nada fora da especificação. A seção 10
  lista o que está explicitamente fora de escopo da v1.
- Em caso de ambiguidade, pergunte. Não invente regra.
- Dinheiro em centavos inteiros, litros em mililitros.
  Nunca float.
- A interface nunca lê da rede, sempre do Dexie.
- Regra de segurança vive na RLS, não no cliente.