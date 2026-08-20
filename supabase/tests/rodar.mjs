// Harness de regressão das migrations: schema, policies e triggers.
//
// Por que existe: pela 13.1 a RLS é a única fronteira de segurança do app.
// Não há backend, e qualquer validação que more só no JavaScript é
// contornável pelo devtools. Fronteira de segurança sem teste de regressão
// quebra em silêncio quando alguém mexe numa policy meses depois.
//
// Como roda: `npm run test:sql`. Aplica o stub do Supabase, aplica as
// migrations na ordem do nome do arquivo e exercita as regras como usuário de
// verdade, via `set role authenticated` mais o claim da requisição.
//
// Limitação, também registrada na 13.10: isto é PGlite com auth stubado, não
// Supabase. Passar aqui não substitui verificar no projeto real.
import { PGlite } from '@electric-sql/pglite'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const MIGRATIONS = path.join(AQUI, '..', 'migrations')

const db = await PGlite.create()

let falhas = 0
const ok = (m) => console.log(`  ok    ${m}`)
const falhou = (m, e) => {
  falhas++
  console.log(`  FALHA ${m}\n        ${String(e).split('\n')[0]}`)
}

async function esperaOk(rotulo, fn) {
  try {
    const r = await fn()
    ok(rotulo)
    return r
  } catch (e) {
    falhou(rotulo, e)
  }
}

async function esperaErro(rotulo, fn, trecho) {
  try {
    await fn()
    falhou(rotulo, 'passou, mas devia ter sido recusado')
  } catch (e) {
    const msg = String(e)
    if (trecho && !msg.toLowerCase().includes(trecho.toLowerCase())) {
      falhou(rotulo, `recusou pelo motivo errado: ${msg.split('\n')[0]}`)
    } else {
      ok(`${rotulo} recusado`)
    }
  }
}

// Sessão: vira o role authenticated e publica o claim, como o PostgREST faz.
async function comoUsuario(id, fn) {
  await db.exec('set role authenticated')
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [id ?? ''])
  try {
    return await fn()
  } finally {
    await db.exec('reset role')
    await db.query(`select set_config('request.jwt.claim.sub', '', false)`)
  }
}

const semLinhaAfetada = (r) => {
  // RLS não levanta erro em update que não casa: ela simplesmente não vê a
  // linha. Zero linha afetada é a recusa.
  if (r.affectedRows === 0) throw new Error('RLS: nenhuma linha afetada')
  return r
}

console.log('\nmigrations')

await db.exec(await readFile(path.join(AQUI, 'stub_supabase.sql'), 'utf8'))

const arquivos = (await readdir(MIGRATIONS)).filter((f) => f.endsWith('.sql')).sort()
for (const f of arquivos) {
  try {
    await db.exec(await readFile(path.join(MIGRATIONS, f), 'utf8'))
    ok(f)
  } catch (e) {
    falhou(f, e)
    console.log('\nAbortando: migration não aplicada.')
    process.exit(1)
  }
}

console.log('\nestrutura')

// Nome explícito em tudo: migration futura que precise alterar índice anônimo
// é dolorosa. Este teste falha se alguém criar índice sem nomear.
{
  const r = await db.query(
    `select indexname from pg_indexes where schemaname = 'public' order by indexname`,
  )
  const nomes = r.rows.map((x) => x.indexname)
  const anonimos = nomes.filter((n) => !/_(pk|uk|idx)$/.test(n))
  if (anonimos.length === 0) ok(`${nomes.length} índices, todos com nome na convenção`)
  else falhou('índice fora da convenção de nomes', anonimos.join(', '))

  const esperados = [
    'casa_pk',
    'usuario_pk',
    'veiculo_pk',
    'posto_pk',
    'abastecimento_pk',
    'convite_pk',
    'veiculo_apelido_casa_uk',
    'convite_token_uk',
    'abastecimento_casa_data_idx',
    'abastecimento_veiculo_data_idx',
    'abastecimento_veiculo_odometro_idx',
    'casa_atualizado_em_idx',
    'usuario_casa_atualizado_em_idx',
    'veiculo_casa_atualizado_em_idx',
    'posto_casa_atualizado_em_idx',
    'abastecimento_casa_atualizado_em_idx',
  ]
  const faltando = esperados.filter((e) => !nomes.includes(e))
  if (faltando.length === 0) ok('todos os índices esperados existem')
  else falhou('índice esperado ausente', faltando.join(', '))
}

// O token do convite é a credencial de entrada na casa. Sem índice único, dois
// convites poderiam nascer com o mesmo token e aceitar_convite escolheria um
// deles de forma imprevisível.
{
  const r = await db.query(`
    select i.indisunique as unico
      from pg_index i
      join pg_class c on c.oid = i.indexrelid
     where c.relname = 'convite_token_uk'
  `)
  if (r.rows[0]?.unico === true) ok('convite.token tem índice único (convite_token_uk)')
  else falhou('convite.token tem índice único', JSON.stringify(r.rows))
}

// Nenhuma tabela sem RLS, e nenhuma policy de delete em nenhuma delas (5.7).
{
  const semRls = await db.query(`
    select c.relname from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
  `)
  if (semRls.rows.length === 0) ok('RLS habilitada em todas as tabelas')
  else falhou('tabela sem RLS', semRls.rows.map((x) => x.relname).join(', '))

  const delPolicies = await db.query(
    `select policyname from pg_policies where schemaname = 'public' and cmd = 'DELETE'`,
  )
  if (delPolicies.rows.length === 0) ok('nenhuma policy de delete (5.7)')
  else falhou('policy de delete existe', delPolicies.rows.map((x) => x.policyname).join(', '))
}

// --- dados de apoio ----------------------------------------------------
const PAI = '11111111-1111-4111-8111-111111111111'
const MAE = '22222222-2222-4222-8222-222222222222'
const FILHO = '33333333-3333-4333-8333-333333333333'

const criarAuthUser = (id, email, nome) =>
  db.query(
    `insert into auth.users (id, email, raw_user_meta_data)
     values ($1::uuid, $2::text,
             jsonb_build_object('full_name', $3::text, 'avatar_url', 'https://exemplo/foto.png'))`,
    [id, email, nome],
  )

await criarAuthUser(PAI, 'pai@casa.com', 'Pai')
await criarAuthUser(MAE, 'mae@casa.com', 'Mãe')
await criarAuthUser(FILHO, 'filho@casa.com', 'Filho')

console.log('\n13.4 portas de entrada')

let casaId
await comoUsuario(PAI, async () => {
  const r = await esperaOk('criar_casa cria casa e admin na mesma transação', () =>
    db.query(`select public.criar_casa('Casa dos Moreno') as id`),
  )
  casaId = r?.rows?.[0]?.id

  const u = await db.query(`select papel, nome, email from public.usuario where id = $1`, [PAI])
  if (u.rows[0]?.papel === 'admin') ok('primeiro usuário é admin (3.3)')
  else falhou('primeiro usuário é admin', u.rows[0]?.papel)

  if (u.rows[0]?.nome === 'Pai' && u.rows[0]?.email === 'pai@casa.com')
    ok('nome e e-mail vêm do token, não de parâmetro')
  else falhou('nome e e-mail vêm do token', JSON.stringify(u.rows[0]))

  await esperaErro(
    'segunda casa para quem já tem casa',
    () => db.query(`select public.criar_casa('Outra casa')`),
    'já pertence',
  )
})

await comoUsuario(null, async () => {
  await esperaErro(
    'criar_casa sem sessão',
    () => db.query(`select public.criar_casa('Casa de ninguém')`),
    'autenticado',
  )
})

console.log('\n5.10 convite')

let token
await comoUsuario(PAI, async () => {
  const r = await esperaOk('admin gera convite', () =>
    db.query(
      `insert into public.convite (casa_id, criado_por_id) values ($1, $2) returning token`,
      [casaId, PAI],
    ),
  )
  token = r?.rows?.[0]?.token
})

await comoUsuario(MAE, async () => {
  await esperaErro(
    'convidado lê a tabela convite',
    () =>
      db.query(`select * from public.convite`).then((r) => {
        if (r.rows.length === 0) throw new Error('RLS: nenhuma linha visível')
        return r
      }),
    'nenhuma linha',
  )

  await esperaOk('aceitar_convite entra na casa', () =>
    db.query(`select public.aceitar_convite($1)`, [token]),
  )

  const u = await db.query(`select papel, casa_id from public.usuario where id = $1`, [MAE])
  if (u.rows[0]?.papel === 'membro' && u.rows[0]?.casa_id === casaId)
    ok('entra como membro, na casa do convite')
  else falhou('entra como membro na casa do convite', JSON.stringify(u.rows[0]))
})

await comoUsuario(FILHO, async () => {
  await esperaErro(
    'reuso do mesmo convite',
    () => db.query(`select public.aceitar_convite($1)`, [token]),
    'já utilizado',
  )
  await esperaErro(
    'token inexistente',
    () => db.query(`select public.aceitar_convite('naoexiste')`),
    'inválido',
  )
})

const TOKEN_VENCIDO = 'vencido00000000000000000000000000'
await comoUsuario(PAI, () =>
  db.query(
    `insert into public.convite (casa_id, criado_por_id, token, expira_em)
     values ($1, $2, $3, now() - interval '1 day')`,
    [casaId, PAI, TOKEN_VENCIDO],
  ),
)
await comoUsuario(FILHO, async () => {
  await esperaErro(
    'convite expirado (7 dias, 5.10)',
    () => db.query(`select public.aceitar_convite($1)`, [TOKEN_VENCIDO]),
    'expirado',
  )
})

console.log('\n13.5 escrita de veiculo e posto')

let veiculoId
await comoUsuario(PAI, async () => {
  const r = await esperaOk('admin cria veículo', () =>
    db.query(
      `insert into public.veiculo
         (casa_id, apelido, tipo, cor, combustiveis_aceitos, combustivel_padrao)
       values ($1, 'Civic do pai', 'carro', 'azul',
               array['gasolina','etanol']::public.combustivel[], 'gasolina')
       returning id`,
      [casaId],
    ),
  )
  veiculoId = r?.rows?.[0]?.id

  await esperaErro(
    'combustivel_padrao fora dos aceitos (4.3)',
    () =>
      db.query(
        `insert into public.veiculo
           (casa_id, apelido, tipo, cor, combustiveis_aceitos, combustivel_padrao)
         values ($1, 'Errado', 'carro', 'verde',
                 array['gasolina']::public.combustivel[], 'diesel')`,
        [casaId],
      ),
    'veiculo_padrao_aceito_ck',
  )

  await esperaErro(
    'combustiveis_aceitos vazio (4.3)',
    () =>
      db.query(
        `insert into public.veiculo
           (casa_id, apelido, tipo, cor, combustiveis_aceitos, combustivel_padrao)
         values ($1, 'Vazio', 'carro', 'verde',
                 array[]::public.combustivel[], 'gasolina')`,
        [casaId],
      ),
    'veiculo_combustiveis_ck',
  )

  await esperaErro(
    'combustiveis_aceitos com repetição',
    () =>
      db.query(
        `insert into public.veiculo
           (casa_id, apelido, tipo, cor, combustiveis_aceitos, combustivel_padrao)
         values ($1, 'Repetido', 'carro', 'verde',
                 array['gasolina','gasolina']::public.combustivel[], 'gasolina')`,
        [casaId],
      ),
    'veiculo_combustiveis_ck',
  )

  await esperaErro(
    'apelido repetido na casa (4.3)',
    () =>
      db.query(
        `insert into public.veiculo
           (casa_id, apelido, tipo, cor, combustiveis_aceitos, combustivel_padrao)
         values ($1, 'Civic do pai', 'moto', 'rosa',
                 array['gasolina']::public.combustivel[], 'gasolina')`,
        [casaId],
      ),
    'veiculo_apelido_casa_uk',
  )

  await esperaOk('cor repetida é permitida, sem constraint (4.3)', () =>
    db.query(
      `insert into public.veiculo
         (casa_id, apelido, tipo, cor, combustiveis_aceitos, combustivel_padrao)
       values ($1, 'Gol', 'carro', 'azul',
               array['gasolina']::public.combustivel[], 'gasolina')`,
      [casaId],
    ),
  )
})

await comoUsuario(MAE, async () => {
  await esperaErro(
    'membro cria veículo (3.1)',
    () =>
      db.query(
        `insert into public.veiculo
           (casa_id, apelido, tipo, cor, combustiveis_aceitos, combustivel_padrao)
         values ($1, 'Onix da mãe', 'carro', 'verde',
                 array['gasolina']::public.combustivel[], 'gasolina')`,
        [casaId],
      ),
    'policy',
  )

  await esperaOk('membro cria posto (3.2 e 5.9)', () =>
    db.query(`insert into public.posto (casa_id, apelido) values ($1, 'Shell da Av. Brasil')`, [
      casaId,
    ]),
  )

  await esperaOk('posto com nome parecido passa, sem constraint (4.4)', () =>
    db.query(`insert into public.posto (casa_id, apelido) values ($1, 'shell av brasil')`, [casaId]),
  )

  await esperaErro(
    'membro edita posto',
    () =>
      db
        .query(`update public.posto set apelido = 'Renomeado' where casa_id = $1`, [casaId])
        .then(semLinhaAfetada),
    'nenhuma linha',
  )
})

console.log('\n4.5, 5.2 e 5.6 abastecimento')

const A1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'
await comoUsuario(MAE, async () => {
  await esperaOk('membro registra abastecimento com uuid do cliente (7.1)', () =>
    db.query(
      `insert into public.abastecimento
         (id, casa_id, veiculo_id, data, valor_total, registrado_por_id, pagante_id)
       values ($1, $2, $3, current_date, 250.00, $4, $4)`,
      [A1, casaId, veiculoId, MAE],
    ),
  )

  await esperaErro(
    'data futura (5.6, critério 8)',
    () =>
      db.query(
        `insert into public.abastecimento
           (id, casa_id, veiculo_id, data, valor_total, registrado_por_id, pagante_id)
         values (gen_random_uuid(), $1, $2, current_date + 5, 100.00, $3, $3)`,
        [casaId, veiculoId, MAE],
      ),
    'futura',
  )

  await esperaErro(
    'combustível fora dos aceitos do veículo (5.2)',
    () =>
      db.query(
        `insert into public.abastecimento
           (id, casa_id, veiculo_id, data, valor_total, combustivel,
            registrado_por_id, pagante_id)
         values (gen_random_uuid(), $1, $2, current_date, 100.00, 'diesel', $3, $3)`,
        [casaId, veiculoId, MAE],
      ),
    'não é aceito',
  )

  await esperaErro(
    'registrar em nome de outra pessoa (13.5)',
    () =>
      db.query(
        `insert into public.abastecimento
           (id, casa_id, veiculo_id, data, valor_total, registrado_por_id, pagante_id)
         values (gen_random_uuid(), $1, $2, current_date, 100.00, $3, $3)`,
        [casaId, veiculoId, PAI],
      ),
    'policy',
  )

  await esperaErro(
    'valor_total zero (4.5)',
    () =>
      db.query(
        `insert into public.abastecimento
           (id, casa_id, veiculo_id, data, valor_total, registrado_por_id, pagante_id)
         values (gen_random_uuid(), $1, $2, current_date, 0, $3, $3)`,
        [casaId, veiculoId, MAE],
      ),
    'abastecimento_valor_total_ck',
  )

  await esperaOk('odômetro regressivo é aceito pelo banco (5.5)', () =>
    db.query(
      `insert into public.abastecimento
         (id, casa_id, veiculo_id, data, valor_total, odometro,
          registrado_por_id, pagante_id)
       values (gen_random_uuid(), $1, $2, current_date, 100.00, 10, $3, $3)`,
      [casaId, veiculoId, MAE],
    ),
  )

  await esperaErro(
    'trocar registrado_por_id (4.5)',
    () => db.query(`update public.abastecimento set registrado_por_id = $1 where id = $2`, [PAI, A1]),
    'imutável',
  )

  await esperaErro(
    'mover registro para outra casa',
    () => db.query(`update public.abastecimento set casa_id = gen_random_uuid() where id = $1`, [A1]),
    'imutável',
  )

  await esperaOk('trocar pagante (5.7)', () =>
    db.query(`update public.abastecimento set pagante_id = $1 where id = $2`, [PAI, A1]),
  )

  const t = await db.query(
    `select atualizado_em > criado_em as avancou from public.abastecimento where id = $1`,
    [A1],
  )
  if (t.rows[0]?.avancou) ok('atualizado_em avança no update (13.6)')
  else falhou('atualizado_em avança no update', JSON.stringify(t.rows[0]))
})

// Veículo de outra casa: o trigger de coerência é o que impede apontar para
// fora, já que a RLS filtra a linha do abastecimento, não o destino da FK.
{
  const INTRUSO = '44444444-4444-4444-8444-444444444444'
  await criarAuthUser(INTRUSO, 'intruso@outra.com', 'Intruso')
  let veiculoDeOutraCasa
  await comoUsuario(INTRUSO, async () => {
    await db.query(`select public.criar_casa('Casa do intruso')`)
    const r = await db.query(
      `insert into public.veiculo
         (casa_id, apelido, tipo, cor, combustiveis_aceitos, combustivel_padrao)
       values (public.casa_do_usuario(), 'Carro alheio', 'carro', 'roxo',
               array['gasolina']::public.combustivel[], 'gasolina')
       returning id`,
    )
    veiculoDeOutraCasa = r.rows[0].id
  })

  await comoUsuario(MAE, async () => {
    await esperaErro(
      'apontar para veículo de outra casa',
      () =>
        db.query(
          `insert into public.abastecimento
             (id, casa_id, veiculo_id, data, valor_total, registrado_por_id, pagante_id)
           values (gen_random_uuid(), $1, $2, current_date, 100.00, $3, $3)`,
          [casaId, veiculoDeOutraCasa, MAE],
        ),
      'inexistente ou de outra casa',
    )
  })
}

console.log('\n5.7 e 5.8 permissão, arquivamento e exclusão')

const TOKEN_FILHO = 'filho000000000000000000000000000000'
await comoUsuario(PAI, () =>
  db.query(
    `insert into public.convite (casa_id, criado_por_id, token) values ($1, $2, $3)`,
    [casaId, PAI, TOKEN_FILHO],
  ),
)
await comoUsuario(FILHO, async () => {
  await db.query(`select public.aceitar_convite($1)`, [TOKEN_FILHO])

  await esperaErro(
    'membro edita abastecimento de outro membro (critério 9)',
    () =>
      db
        .query(`update public.abastecimento set valor_total = 1 where id = $1`, [A1])
        .then(semLinhaAfetada),
    'nenhuma linha',
  )

  await esperaOk('membro vê todos os dados da casa (seção 2)', () =>
    db.query(`select count(*)::int as n from public.abastecimento`).then((r) => {
      if (r.rows[0].n < 2) throw new Error('não viu os registros dos outros')
      return r
    }),
  )
})

await comoUsuario(PAI, async () => {
  await esperaOk('admin edita abastecimento de outro (critério 9)', () =>
    db
      .query(`update public.abastecimento set valor_total = 260.00 where id = $1`, [A1])
      .then(semLinhaAfetada),
  )

  // 5.8: veículo arquivado não aceita registro novo, mas o histórico dele
  // continua editável, senão meses passados congelariam.
  await db.query(`update public.veiculo set arquivado_em = now() where id = $1`, [veiculoId])

  await esperaErro(
    'registrar em veículo arquivado (5.8)',
    () =>
      db.query(
        `insert into public.abastecimento
           (id, casa_id, veiculo_id, data, valor_total, registrado_por_id, pagante_id)
         values (gen_random_uuid(), $1, $2, current_date, 100.00, $3, $3)`,
        [casaId, veiculoId, PAI],
      ),
    'arquivado',
  )

  await esperaOk('editar histórico de veículo arquivado (5.8)', () =>
    db
      .query(`update public.abastecimento set observacao = 'ajuste' where id = $1`, [A1])
      .then(semLinhaAfetada),
  )

  await db.query(`update public.veiculo set arquivado_em = null where id = $1`, [veiculoId])
  ok('desarquivar veículo (5.8)')

  await esperaOk('exclusão é soft delete em deletado_em (5.7)', () =>
    db
      .query(`update public.abastecimento set deletado_em = now() where id = $1`, [A1])
      .then(semLinhaAfetada),
  )

  await esperaErro(
    'delete físico de abastecimento (13.5)',
    () => db.query(`delete from public.abastecimento where id = $1`, [A1]),
    'permission denied',
  )
})

console.log('\n3.3 e 13.5 privilégios de usuario')

await comoUsuario(MAE, async () => {
  await esperaOk('membro edita o próprio nome', () =>
    db.query(`update public.usuario set nome = 'Mãe Moreno' where id = $1`, [MAE]),
  )

  await esperaErro(
    'membro se promove a admin',
    () => db.query(`update public.usuario set papel = 'admin' where id = $1`, [MAE]),
    'Somente admin',
  )

  await esperaErro(
    'membro altera o próprio e-mail (4.2)',
    () => db.query(`update public.usuario set email = 'outro@casa.com' where id = $1`, [MAE]),
    'não é editável',
  )

  await esperaErro(
    'membro muda de casa (4.2)',
    () => db.query(`update public.usuario set casa_id = gen_random_uuid() where id = $1`, [MAE]),
    'imutável',
  )

  await esperaErro(
    'membro edita o nome de outro',
    () =>
      db
        .query(`update public.usuario set nome = 'Alterado' where id = $1`, [PAI])
        .then(semLinhaAfetada),
    'nenhuma linha',
  )

  await esperaErro(
    'insert direto em usuario (13.4)',
    () =>
      db.query(
        `insert into public.usuario (id, casa_id, email, nome)
         values (gen_random_uuid(), $1, 'invasor@x.com', 'Invasor')`,
        [casaId],
      ),
    'permission denied',
  )
})

await comoUsuario(PAI, async () => {
  await esperaErro(
    'único admin se rebaixa (3.3)',
    () => db.query(`update public.usuario set papel = 'membro' where id = $1`, [PAI]),
    'pelo menos um admin',
  )

  await esperaErro(
    'único admin se remove (3.3)',
    () => db.query(`update public.usuario set removido_em = now() where id = $1`, [PAI]),
    'pelo menos um admin',
  )

  await esperaOk('admin promove membro (3.1)', () =>
    db.query(`update public.usuario set papel = 'admin' where id = $1`, [MAE]),
  )

  await esperaOk('com dois admins, um pode se rebaixar (3.3)', () =>
    db.query(`update public.usuario set papel = 'membro' where id = $1`, [PAI]),
  )
})

// Membro removido perde tudo, mas o histórico dele fica (3.3).
await comoUsuario(MAE, async () => {
  await db.query(`update public.usuario set removido_em = now() where id = $1`, [FILHO])
})
await comoUsuario(FILHO, async () => {
  const r = await db.query(`select count(*)::int as n from public.abastecimento`)
  if (r.rows[0].n === 0) ok('membro removido não lê mais nada da casa')
  else falhou('membro removido não lê mais nada', `viu ${r.rows[0].n} linhas`)
})
{
  const r = await db.query(
    `select count(*)::int as n from public.abastecimento where registrado_por_id = $1`,
    [MAE],
  )
  if (r.rows[0].n > 0) ok('histórico de quem saiu permanece (3.3)')
  else falhou('histórico de quem saiu permanece', 'sumiu')
}

console.log('\n13.6 sync')

await comoUsuario(MAE, async () => {
  const B1 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'
  const antes = await db.query(`select count(*)::int as n from public.abastecimento`)
  for (let i = 0; i < 3; i++) {
    await db.query(
      `insert into public.abastecimento
         (id, casa_id, veiculo_id, data, valor_total, registrado_por_id, pagante_id)
       values ($1, $2, $3, current_date, 99.90, $4, $4)
       on conflict (id) do update set valor_total = excluded.valor_total`,
      [B1, casaId, veiculoId, MAE],
    )
  }
  const depois = await db.query(`select count(*)::int as n from public.abastecimento`)
  if (depois.rows[0].n === antes.rows[0].n + 1)
    ok('upsert por id três vezes não duplica (13.6, critério 4)')
  else falhou('upsert idempotente', `${antes.rows[0].n} -> ${depois.rows[0].n}`)

  const pull = await db.query(
    `select count(*)::int as n from public.abastecimento
      where atualizado_em > now() - interval '1 hour'`,
  )
  if (pull.rows[0].n > 0) ok('pull incremental por atualizado_em enxerga as linhas')
  else falhou('pull incremental', 'nenhuma linha')
})

console.log('\nanon')

await db.exec('set role anon')
await esperaErro(
  'anon lê abastecimento',
  () => db.query(`select * from public.abastecimento`),
  'permission denied',
)
await esperaErro(
  'anon chama criar_casa',
  () => db.query(`select public.criar_casa('Casa do anon')`),
  'permission denied',
)
await db.exec('reset role')

console.log(falhas === 0 ? '\nTudo passou.\n' : `\n${falhas} falha(s).\n`)
process.exit(falhas === 0 ? 0 : 1)
