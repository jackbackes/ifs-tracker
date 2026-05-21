import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import StorageGate from './components/StorageGate'
import BridgeBoot from './sync/BridgeBoot'
import './styles/index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <StorageGate>
        <BridgeBoot />
        <App />
      </StorageGate>
    </BrowserRouter>
  </React.StrictMode>,
)
