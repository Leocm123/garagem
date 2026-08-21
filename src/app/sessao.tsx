import type { Session } from '@supabase/supabase-js'
import { useEffect, useState, type ReactNode } from 'react'

import { observarSessao, sessaoAtual } from '@/dados/auth'
import { useUsuarioLogado } from '@/dados/consultas'
import { INICIO_DOS_TEMPOS, ultimoSync } from '@/dados/sync/marcador'
import { iniciarSincronizacao, sincronizar } from '@/dados/sync'
import { contextoDeSessao, type Sessao } from '@/app/contexto-de-sessao'
import type { Usuario } from '@/dominio'

export function ProvedorDeSessao({ children }: { children: ReactNode }) {
  const [sessaoDeAuth, setSessaoDeAuth] = useState<Session | null | undefined>(undefined)
  const idDeAuth = sessaoDeAuth?.user.id ?? null
  const usuario = useUsuarioLogado(idDeAuth)

  // Quem já sincronizou alguma vez não passa pela fase de espera de novo.
  const [jaSincronizou, setJaSincronizou] = useState(
    () => ultimoSync('usuario') !== INICIO_DOS_TEMPOS,
  )

  useEffect(() => {
    void sessaoAtual().then(setSessaoDeAuth)

    // O client chega por `import()` dinâmico, então a inscrição também. Guardar
    // a promessa e desligar por ela cobre o caso de desmontar antes de o chunk
    // carregar, que deixaria uma inscrição órfã.
    const inscricao = observarSessao(setSessaoDeAuth)
    return () => {
      void inscricao.then((desligar) => desligar())
    }
  }, [])

  // Os gatilhos da 13.6 ligam junto com a sessão e desligam com ela: sem sessão
  // não há o que sincronizar, e insistir só produziria erro de RLS em série.
  useEffect(() => {
    if (idDeAuth === null) return
    const desligar = iniciarSincronizacao()

    // O flag só sobe quando a primeira sincronização de fato aconteceu. Se ela
    // caiu por falta de conexão, continuar esperando é melhor que oferecer
    // "criar casa" para quem já tem uma: criar é irreversível na v1.
    void sincronizar()
      .then((resultado) => {
        if (!resultado.pull.interrompidoPorRede) setJaSincronizou(true)
      })
      .catch(() => {})

    return desligar
  }, [idDeAuth])

  const valor = decidir(sessaoDeAuth, usuario, jaSincronizou)
  return <contextoDeSessao.Provider value={valor}>{children}</contextoDeSessao.Provider>
}

function decidir(
  sessaoDeAuth: Session | null | undefined,
  usuario: Usuario | null | undefined,
  jaSincronizou: boolean,
): Sessao {
  if (sessaoDeAuth === undefined) return { fase: 'carregando' }
  if (sessaoDeAuth === null) return { fase: 'sem-sessao' }

  const idDeAuth = sessaoDeAuth.user.id
  // `undefined` é o Dexie ainda respondendo; `null` é a resposta "não existe".
  if (usuario === undefined) return { fase: 'carregando' }
  if (usuario !== null) return { fase: 'pronta', usuario }

  return jaSincronizou
    ? { fase: 'sem-casa', idDeAuth }
    : { fase: 'primeiro-sync', idDeAuth }
}
