# KanakkuPro — Enterprise GST Billing, CRM & Visual ERP Platform

[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19.0-61dafb.svg)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/TailwindCSS-v4-38bdf8.svg)](https://tailwindcss.com/)
[![Tests](https://img.shields.io/badge/Vitest-36%20suites%20passing-brightgreen.svg)](https://vitest.dev/)

KanakkuPro is a full-featured Indian GST billing, invoicing, document studio, inventory management, and custom ERP platform built with React 19, Tailwind CSS v4, Express, and embedded PostgreSQL (PGlite).

---

## 📖 Developer Knowledge Base

For complete architecture diagrams, feature descriptions, component dependency tables, API documentation, and extension instructions, see:

👉 **[DEVELOPER_KNOWLEDGE_BASE.md](./MD/DEVELOPER_KNOWLEDGE_BASE.md)**

---

## 🚀 Quick Start

### 1. Prerequisites
- Node.js (v18+ recommended)
- npm (v9+)

### 2. Installation
```bash
npm install
```

### 3. Run Development Server
Runs both Vite frontend (`http://localhost:5173`) and Express backend (`http://localhost:5001`) concurrently:
```bash
npm run dev
```

### 4. Run Test Suite
Runs all 36 test files and 256 tests against embedded PostgreSQL with migrations:
```bash
npm test
```

### 5. Production Build
```bash
npm run build
```

---

## 🛠️ Architecture Highlights
- **Zero-Popup Workflows**: Deep full-page creation and editing modes (`isCreating = true`).
- **Deep Permalinks & History**: Browser Back/Forward buttons and page reloads (`F5`) always preserve the exact entity and configuration state.
- **Single-Rule Bar Toolbars**: Streamlined, single-row editor toolbars maximizing vertical workspace.
- **Document Studio**: WYSIWYG template designer with PDFKit backend rendering and ESC/POS thermal printer support.
- **Visual Module Builder**: Drag-and-drop custom modules with 23+ data field types, multi-column sections, and subforms.
- **Screen Freeze Customizer**: Globally customizable modal backdrop colors, blur, and opacity.
