import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../styles.css'
import './landing.css'
import { sky } from '../sky'
import Landing from './Landing'

sky.start()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Landing />
  </StrictMode>,
)
