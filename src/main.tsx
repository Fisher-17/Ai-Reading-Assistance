import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/theme.css';
import './index.css';
import { applyThemeOnBoot } from './store/useThemeStore';

// 先套用主题，再渲染，避免首屏闪一下白底
applyThemeOnBoot();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
