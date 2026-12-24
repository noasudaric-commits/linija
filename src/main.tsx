import Rescue from './Rescue.tsx'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { prepareOffline } from './offline.ts'
import { finishLogin } from './account.ts'

await finishLogin()
void prepareOffline()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Rescue><App /></Rescue>
  </StrictMode>,
)

