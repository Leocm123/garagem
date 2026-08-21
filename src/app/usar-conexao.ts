import { useEffect, useState } from 'react'

/**
 * Estado de conexão, para o banner da 7.3.
 *
 * `navigator.onLine` só sabe que existe interface de rede, não que o Supabase
 * responde. É bom o suficiente para o aviso: quem sabe a verdade é o push, e
 * enquanto houver operação na fila o histórico mostra o pendente na linha.
 */
export function useEstaOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine)

  useEffect(() => {
    const subiu = () => setOnline(true)
    const caiu = () => setOnline(false)
    window.addEventListener('online', subiu)
    window.addEventListener('offline', caiu)
    return () => {
      window.removeEventListener('online', subiu)
      window.removeEventListener('offline', caiu)
    }
  }, [])

  return online
}

