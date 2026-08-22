import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from '@/app/App'
import { capturarConviteDaUrl } from '@/app/convite-recebido'

// Antes de montar o React, e antes de qualquer coisa que possa navegar: o
// desvio do OAuth (5.10) apaga a query, então o token precisa sair da URL e
// entrar no armazenamento agora.
capturarConviteDaUrl()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
