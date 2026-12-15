import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from '@/app/App'
import { capturarConviteDaUrl } from '@/app/convite-recebido'
import { capturarErroDeLoginDaUrl } from '@/app/erro-de-login'

// Antes de montar o React, e antes de qualquer coisa que possa navegar: o
// desvio do OAuth (5.10) apaga a query, então o token precisa sair da URL e
// entrar no armazenamento agora.
capturarConviteDaUrl()
// Também antes de o client do Supabase carregar: o erro da volta do login sai
// da URL aqui, para a tela de login exibir (6.2).
capturarErroDeLoginDaUrl()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
