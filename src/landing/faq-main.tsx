import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../styles.css'
import './landing.css'
import { sky } from '../sky'
import Faq from './Faq'

sky.start()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Faq />
  </StrictMode>,
)
