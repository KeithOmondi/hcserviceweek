// src/main.tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { Toaster } from 'react-hot-toast';
import App from './App.tsx';
import './index.css';
import { store } from './store/store.ts';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Provider store={store}>
      <App />
      <Toaster
        position="top-right"
        toastOptions={{
          style: { fontSize: '14px' },
          success: { style: { background: '#163328', color: '#fff' }, iconTheme: { primary: '#E3B65C', secondary: '#163328' } },
          error: { style: { background: '#7f1d1d', color: '#fff' } },
        }}
      />
    </Provider>
  </StrictMode>
);