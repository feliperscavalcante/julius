import { HashRouter, Route, Routes } from 'react-router-dom'
import HomePage from './pages/HomePage'

// HashRouter (URLs com #) funciona no GitHub Pages sem configuração extra de servidor.
export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
      </Routes>
    </HashRouter>
  )
}
