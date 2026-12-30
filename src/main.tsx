import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import 'reactflow/dist/style.css';
import './style.css';

// After a new deployment an open tab may ask for files that no longer exist.
window.addEventListener('vite:preloadError', () => {
  if (sessionStorage.getItem('reloaded-for-update')) return;
  sessionStorage.setItem('reloaded-for-update', 'yes');
  window.location.reload();
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
