import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
import { TimemoreScaleProvider } from './context/TimemoreScaleContext'
import './index.css'
import { installModalA11y, installThemeColorSync, registerServiceWorker } from './utils/a11yRuntime'

if (typeof window !== 'undefined') {
  installModalA11y();
  installThemeColorSync();
  registerServiceWorker();
  let cardGenPromise = null;
  const loadCardGenerator = () => (cardGenPromise ||= import('./utils/cardGenerator'));
  window.__generateRecipeCardImage = async (...args) => (await loadCardGenerator()).generateRecipeCardImage(...args);
  window.__generateCoffeeMenuCardImage = async (...args) => (await loadCardGenerator()).generateCoffeeMenuCardImage(...args);
  window.__generateCoffeeStickerImage = async (...args) => (await loadCardGenerator()).generateCoffeeStickerImage(...args);
  window.__generateWrappedStoryImage = async (...args) => (await loadCardGenerator()).generateWrappedStoryImage(...args);
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <TimemoreScaleProvider>
        <App />
      </TimemoreScaleProvider>
    </ErrorBoundary>
  </React.StrictMode>,
)
