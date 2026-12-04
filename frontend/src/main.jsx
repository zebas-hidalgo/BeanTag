import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
import { TimemoreScaleProvider } from './context/TimemoreScaleContext'
import './index.css'
import { installModalA11y, installThemeColorSync, registerServiceWorker } from './utils/a11yRuntime'
import { generateRecipeCardImage, generateCoffeeMenuCardImage, generateCoffeeStickerImage, generateWrappedStoryImage } from './utils/cardGenerator'

if (typeof window !== 'undefined') {
  installModalA11y();
  installThemeColorSync();
  registerServiceWorker();
  window.__generateRecipeCardImage = generateRecipeCardImage;
  window.__generateCoffeeMenuCardImage = generateCoffeeMenuCardImage;
  window.__generateCoffeeStickerImage = generateCoffeeStickerImage;
  window.__generateWrappedStoryImage = generateWrappedStoryImage;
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
