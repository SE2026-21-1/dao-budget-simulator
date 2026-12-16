import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './approved-dashboard.css'
// Must run before App's static imports can reject the runtime configuration.
import './runtimeStatus.ts'
import App from './App.tsx'
import { WalletProvider } from './chain/wallet.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <WalletProvider><App /></WalletProvider>
  </StrictMode>,
)
