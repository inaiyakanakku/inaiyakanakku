import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { AppDialogHost } from '@/components/common/AppDialogHost';
import './index.css';

// Safely intercept and log unhandled promise rejections without crashing the UI
if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    console.warn('[Handled Uncaught Promise Rejection]:', event.reason);
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary isRoot>
      <App />
      <AppDialogHost />
    </ErrorBoundary>
  </React.StrictMode>,
);
