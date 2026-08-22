import { useState } from 'react'

import { mensagemDoErro } from '@/dados/erro'
import { sair } from '@/dados/auth'
import { limparFrotaDeExemplo, semearFrotaDeExemplo } from '@/dados/semear-dev'
import {
  gerarConvite,
  removerMembro,
  salvarPerfil,
} from '@/features/ajustes/membros'
import { GerenciamentoDePostos } from '@/features/posto/gerenciamento'
import { esquemaPerfilDoUsuario, type Casa, type Posto, type Usuario } from '@/dominio'
import { Button } from '@/ui/button'
import { Input } from '@/ui/input'
import { Label } from '@/ui/label'

/**
 * Ajustes (6.8), a quarta aba da 6.1.
 *
 * **Exportação não está aqui.** Ela esteve na lista da 6.8 até a 1.8 e saiu
 * para o cabeçalho do Início: configuração é rara e navegacional, exportação é
 * frequente e contextual ao mês na tela. A divisão e o motivo estão na 6.1.
 *
 * **A dica de instalação mora aqui, e não só na 6.3.** No onboarding ela é o
 * passo 4, que só quem cria a casa atravessa — quem entra por convite nunca
 * passa por lá, e o critério de aceite 13 é o app instalável. Ação que só existe
 * no onboarding não existe.
 */

export function Ajustes({
  usuario,
  casa,
  usuarios,
  postos,
}: {
  usuario: Usuario
  casa: Casa | undefined
  usuarios: readonly Usuario[]
  postos: readonly Posto[]
}) {
  const ehAdmin = usuario.papel === 'admin'

  return (
    <div className="flex flex-col gap-8">
      <Perfil usuario={usuario} />
      <Membros usuario={usuario} usuarios={usuarios} ehAdmin={ehAdmin} />
      <GerenciamentoDePostos
        postos={postos}
        casaId={usuario.casa_id}
        ehAdmin={ehAdmin}
      />
      <Sobre casa={casa} />
    </div>
  )
}

/**
 * Perfil da 6.8: nome editável, foto, e-mail.
 *
 * `email` é exibição, e não por escolha de tela: o trigger
 * `usuario_protege_privilegios` recusa a alteração, porque o e-mail vem do
 * Google (4.2). A foto também é exibição — trocá-la exigiria armazenamento de
 * arquivo, que a 13.2 não tem na stack, e a 6.8 registra esse estreitamento.
 */
function Perfil({ usuario }: { usuario: Usuario }) {
  const [nome, setNome] = useState(usuario.nome)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [salvo, setSalvo] = useState(false)

  const mudou = nome.trim() !== usuario.nome

  async function salvar() {
    const candidato = esquemaPerfilDoUsuario.safeParse({
      nome: nome.trim(),
      foto_url: usuario.foto_url,
    })
    if (!candidato.success) {
      setErro(candidato.error.issues[0]?.message ?? 'Nome inválido.')
      return
    }

    setSalvando(true)
    setErro(null)
    setSalvo(false)
    try {
      await salvarPerfil(usuario.id, candidato.data)
      setSalvo(true)
    } catch (falha) {
      setErro(
        mensagemDoErro(
          falha,
          'Não foi possível salvar. Editar perfil precisa de conexão (7.4).',
        ),
      )
    } finally {
      setSalvando(false)
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-medium">Perfil</h3>

      <div className="flex items-center gap-3">
        {usuario.foto_url !== null && (
          <img
            src={usuario.foto_url}
            alt=""
            className="size-11 shrink-0 rounded-full object-cover"
          />
        )}
        <p className="min-w-0 truncate text-xs text-muted-foreground">
          {usuario.email}
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="perfil-nome">Nome</Label>
        <Input
          id="perfil-nome"
          maxLength={60}
          value={nome}
          onChange={(evento) => {
            setNome(evento.target.value)
            setSalvo(false)
          }}
          className="h-11"
        />
      </div>

      {erro !== null && <p className="text-sm text-destructive">{erro}</p>}
      {salvo && <p className="text-xs text-muted-foreground">Nome salvo.</p>}

      <Button
        variant="outline"
        size="lg"
        className="h-11"
        disabled={salvando || !mudou || nome.trim() === ''}
        onClick={() => void salvar()}
      >
        {salvando ? 'Salvando…' : 'Salvar nome'}
      </Button>
    </section>
  )
}

/**
 * Membros da casa (6.8), com convite e remoção para admin.
 *
 * A remoção pede confirmação pela 8.6, e a regra do último admin da 3.3 não é
 * verificada aqui: o trigger a verifica com a casa travada, e a mensagem dele é
 * o que a tela mostra. Duplicar a regra no cliente seria decidir com uma leitura
 * que pode estar velha.
 */
function Membros({
  usuario,
  usuarios,
  ehAdmin,
}: {
  usuario: Usuario
  usuarios: readonly Usuario[]
  ehAdmin: boolean
}) {
  const [link, setLink] = useState<string | null>(null)
  const [gerando, setGerando] = useState(false)
  const [confirmando, setConfirmando] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  async function convidar() {
    setGerando(true)
    setErro(null)
    try {
      setLink(await gerarConvite(usuario.casa_id, usuario.id))
    } catch (falha) {
      setErro(
        mensagemDoErro(
          falha,
          'Não foi possível gerar o convite. Precisa de conexão (7.4).',
        ),
      )
    } finally {
      setGerando(false)
    }
  }

  async function remover(id: string) {
    setErro(null)
    try {
      await removerMembro(id)
      setConfirmando(null)
    } catch (falha) {
      setErro(mensagemDoErro(falha, 'Não foi possível remover.'))
    }
  }

  async function compartilhar(texto: string) {
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ text: texto })
        return
      }
      await navigator.clipboard.writeText(texto)
      setErro(null)
    } catch (falha) {
      // `instanceof Error` está certo aqui, e é o único lugar em que ele
      // aparece fora da 13.8: `navigator.share` rejeita com `DOMException`, que
      // **é** instância de `Error` (verificado em `dados/erro.test.ts`). E o que
      // interessa é o `name`, não a mensagem — cancelar não é falha.
      if (falha instanceof Error && falha.name === 'AbortError') return
      // O link já está na tela para seleção manual, então isto é aviso e não
      // falha de fluxo.
      setErro('Não deu para compartilhar. Selecione o link acima e copie.')
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-medium">Membros da casa</h3>

      {usuarios.map((membro) => (
        <div
          key={membro.id}
          className="flex items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2.5"
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">
              {membro.nome}
              {membro.id === usuario.id && ' (você)'}
            </p>
            <p className="text-xs text-muted-foreground">
              {membro.papel === 'admin' ? 'Admin' : 'Membro'}
            </p>
          </div>

          {ehAdmin && membro.id !== usuario.id && (
            <Button
              variant="ghost"
              size="xs"
              className="shrink-0"
              onClick={() => setConfirmando(membro.id)}
            >
              Remover
            </Button>
          )}
        </div>
      ))}

      {/* 8.6: nenhuma ação destrutiva sem confirmação. */}
      {confirmando !== null && (
        <div className="flex flex-col gap-2 rounded-lg bg-muted p-3">
          <p className="text-xs">
            Remover {usuarios.find((item) => item.id === confirmando)?.nome} da
            casa? Os abastecimentos dele continuam no histórico, com o nome
            preservado.
          </p>
          <div className="flex gap-2">
            <Button
              variant="destructive"
              size="sm"
              onClick={() => void remover(confirmando)}
            >
              Remover
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmando(null)}>
              Cancelar
            </Button>
          </div>
        </div>
      )}

      {ehAdmin && (
        <>
          <Button
            variant="outline"
            size="lg"
            className="h-11"
            disabled={gerando}
            onClick={() => void convidar()}
          >
            {gerando ? 'Gerando…' : 'Convidar alguém'}
          </Button>

          {link !== null && (
            <div className="flex flex-col gap-2">
              <p className="text-xs text-muted-foreground">
                O link vale por 7 dias e serve uma vez só (5.10).
              </p>
              <p className="overflow-x-auto rounded-lg bg-muted p-2.5 text-xs break-all">
                {link}
              </p>
              <Button size="sm" onClick={() => void compartilhar(link)}>
                Compartilhar link
              </Button>
            </div>
          )}
        </>
      )}

      {erro !== null && <p className="text-sm text-destructive">{erro}</p>}
    </section>
  )
}

/** Sobre e sair (6.8), com a dica de instalação da 6.3 passo 4. */
function Sobre({ casa }: { casa: Casa | undefined }) {
  return (
    <section className="flex flex-col gap-3 border-t pt-6">
      <h3 className="text-sm font-medium">Sobre</h3>

      {casa !== undefined && (
        <p className="text-xs text-muted-foreground">Casa: {casa.nome}</p>
      )}

      <p className="text-xs text-muted-foreground">
        Instale o Garagem na tela inicial do celular: no Android, o menu do
        navegador tem "Adicionar à tela inicial"; no iPhone, o botão de
        compartilhar tem "Adicionar à Tela de Início". Ele abre como app, e
        registrar abastecimento passa a ser mais rápido que mandar mensagem no
        grupo.
      </p>

      {import.meta.env.DEV && (
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void semearFrotaDeExemplo()}
          >
            Semear frota de exemplo
          </Button>
          <Button variant="ghost" size="sm" onClick={() => void limparFrotaDeExemplo()}>
            Limpar
          </Button>
        </div>
      )}

      <Button variant="ghost" size="lg" className="h-11" onClick={() => void sair()}>
        Sair
      </Button>
    </section>
  )
}
