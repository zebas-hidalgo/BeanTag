# ☕ BeanTag - Calibración y Gestión de Café de Especialidad

[![React](https://img.shields.io/badge/Frontend-React%20%2B%20Vite-blue?style=for-the-badge&logo=react)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Backend-Node.js%20%2B%20Express-green?style=for-the-badge&logo=node.js)](https://nodejs.org/)
[![SQLite](https://img.shields.io/badge/Database-SQLite-003B57?style=for-the-badge&logo=sqlite)](https://sqlite.org/)
[![Gemini](https://img.shields.io/badge/AI-Google%20Gemini%202.5-8E75C2?style=for-the-badge&logo=google-gemini)](https://ai.google.dev/)
[![Web NFC](https://img.shields.io/badge/Hardware-Web%20NFC%20%2B%20QR-FF6F00?style=for-the-badge&logo=nfc)](https://w3c.github.io/webnfc/)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](LICENSE)

**BeanTag** es una aplicación web progresiva (PWA) de calibración de café de especialidad, control de inventario y gestión de extracciones diseñada para baristas exigentes y entusiastas del café. Fusiona una estética **Warm Neo-Tactile Editorial** (elevación tonal, *Full-Pill*, `Bricolage Grotesque` + `Inter` + `JetBrains Mono` con `tabular-nums`) con herramientas de Inteligencia Artificial, tecnologías NFC/QR, balanza BLE (Timemore Dot) y asistentes de molienda de precisión para llevar un registro milimétrico de cada extracción y lote de café.

---

## ✨ Características Principales

* **📦 Gestión de Inventario (Cava & Portatubos):** Control detallado de lotes de café (Tostador, Origen, Variedad, Proceso, Altitud, Fecha de tueste, Fecha de congelación, Puntaje SCA, Notas de cata con rueda SCA y stock por bolsas o portatubos).
* **📱 Integración Web NFC, Códigos QR y Deep Link iOS (`beantag://`):** Vinculación instantánea de etiquetas NFC físicas (Web NFC API) a cada lote de café. Permite escanear tags desde el smartphone para abrir directamente la ficha del grano en modo lectura pública, con opción de códigos QR de respaldo y soporte iOS Capacitor/Sideloadly.
* **⚙️ Asistente de Dial-In para 8 Molinos Calibrados:** Conversión física unificada por micras $D_{50}$ entre **8 molinos** (*1Zpresso J-Max, 1Zpresso K-Ultra, Fellow Ode Gen 2, Comandante C40, Femobook A2, Kingrinder K6, Timemore C2/C3, Baratza Encore / ESP*), compensación por profundidad de cama al cambiar dosis y ajuste sensorial post-extracción (`sensoryTuner`).
* **🧠 Asistente Barista IA (Cascada Gemini + Groq):** Integración con Google Gemini en cascada automática (`gemini-2.5-flash` → `gemini-3-flash-preview` → `gemini-2.5-flash-lite`) y Groq (`openai/gpt-oss-120b` → `openai/gpt-oss-20b`, además de visión `qwen/qwen3.8-27b`), con respaldo físico determinístico *Barista Offline*. Analiza el perfil del grano, el método seleccionado (incluyendo límites de cámara y bypass en AeroPress Go 210 ml, AeroPress 250 ml y Pulsar Mini 400 ml) y la dosis exacta para recomendar y recalibrar recetas.
* **🧾 Colección de 8 Tarjetas Exportables Canvas (Receta, Carta y Stories):** Generador de imágenes descargables en alta resolución con la API de HTML5 Canvas en **8 estilos oficiales** (*Kissa, Cerámica, Botánico, Etiqueta, Origen, Tipográfica, Collage, Lata*):
  * **Ficha de Receta / Solo Grano:** Tarjetas editoriales y tickets con tabla de parámetros (Origen, Proceso, Ratio, Dosis, Tiempo, Molino) y sello SCA.
  * **Carta de Cafés (Menú de Cava):** Resumen visual del inventario activo adaptado a los 8 estilos.
  * **Stickers para Instagram Stories:** Formatos vertical (`960×1280`) y horizontal (`1280×720`), opacos o transparentes, con o sin telemetría de receta.
* **🎨 Sistema de 17 Temas Editoriales y OLED:** Selector dinámico y persistente con **17 temas** (*Automático*, 9 claros: *Crema, Terracota, Matcha Uji, Sakura, Yuzu Crema, Lavanda, Porcelana, Gesha Floral, Nórdico*; y 7 oscuros: *Tueste, Bosque, Cobre, Borgoña, Medianoche, Kissaten, Espresso OLED*), además de **Modo Barra OLED** en el cronómetro.
* **📱 Soporte PWA & Subruta `/beantag/`:** Instalable en dispositivos iOS/Android como aplicación web nativa con soporte completo para navegación en subrutas de servidores web.

---

## 🛠️ Stack Tecnológico

### Frontend
* **React 18 (Vite)** como SPA de alto rendimiento y renderizado rápido.
* **CSS3 Vanilla** para maquetación *Warm Neo-Tactile Editorial* adaptativa (tokens semánticos, *Full-Pill*, elevación tonal y `tabular-nums`) sin sobrecarga de librerías externas.
* **Lucide React** e iconos vectoriales propios (`CoffeeIcons`) para la iconografía del sistema.
* **HTML5 Canvas API** para la generación dinámica de tarjetas de compartido en alta resolución (8 estilos).
* **Web NFC API & CoreBluetooth (BLE)** para etiquetas NFC físicas y conexión con balanza Timemore Dot.

### Backend & Almacenamiento
* **Node.js & Express** para la API REST del servidor.
* **SQLite3** (modo WAL) como base de datos ligera, confiable y de alta velocidad.
* **Google Gemini API (`gemini-2.5-flash` → `gemini-3-flash-preview` → `gemini-2.5-flash-lite`) y Groq (`openai/gpt-oss-120b` → `openai/gpt-oss-20b`)** para el motor de recomendación inteligente de barismo.

---

## ⚙️ Instalación y Configuración Local

### Prerrequisitos
* Node.js (versión 22 o superior)
* npm

### 1. Clonar el Repositorio
```bash
git clone https://github.com/zebas-hidalgo/BeanTag.git
cd BeanTag
```

### 2. Instalar Dependencias
Instala las dependencias en la raíz del proyecto (utiliza `concurrently` para ejecutar frontend y backend en simultáneo):
```bash
npm install
```

O si prefieres instalarlas manualmente por separado:
```bash
# En el frontend
cd frontend && npm install

# En el backend
cd ../backend && npm install
```

### 3. Configurar Variables de Entorno (Opcional)
Puedes crear un archivo `.env` en la carpeta `backend` para modificar el puerto del servidor:
```env
PORT=5000
```
*Nota: La clave API de Gemini/Groq puede ir en el navegador (panel de Ajustes) o en el servidor (`GEMINI_API_KEY`, `GROQ_API_KEY`). `JWT_SECRET` se genera solo en `backend/.env` si falta.*

### 4. Iniciar en Entorno de Desarrollo
Ejecuta en la raíz del proyecto:
```bash
npm run dev
```

- **Frontend (Vite):** `http://localhost:5173`
- **Backend (Express):** `http://localhost:5000`

---

## 🔍 Auditoría de interfaz

Con la app corriendo (`npm run dev`), revisa contraste AA en Crema y Tueste, controles sin nombre, objetivos táctiles de menos de 44 px y el texto de los stickers (tamaño mínimo, márgenes y solapes):

```bash
npm i -D playwright && npx playwright install chromium   # solo la primera vez
npm run audit:ui                                         # http://localhost:5173
npm run audit:ui -- http://localhost:3000                # otra URL
```

Termina con código 1 si encuentra problemas, así que puede ir antes de `deploy.sh`.

## 🚀 Despliegue en Producción (VPS)

El proyecto incluye el script `deploy.sh` para empaquetar, subir e implementar automáticamente las actualizaciones a un servidor VPS con Nginx y PM2:

```bash
./deploy.sh
```

---

## 🛡️ Licencia

Este proyecto está liberado bajo la Licencia MIT. Consulta el archivo [LICENSE](LICENSE) para más detalles.

---

*Desarrollado con pasión para la comunidad del café de especialidad. ☕ BeanTag APP.*
