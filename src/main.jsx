import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles/fonts.css';
import './styles/global.css';
import './styles/hover.css';
import OmerApp from './app/OmerApp.jsx';
import { startI18n } from './app/i18n.js';
import { api } from './services/api.js';
import { start, token } from './services/session.js';

startI18n();

// While the sign-in screen is set aside (LOGIN_SCREEN on the server) the browser gets its account by itself; otherwise the screen opens
const ready = token() ? Promise.resolve() : api.auth.guest().then((r) => start(r), () => {});

ready.then(() => createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <OmerApp />
  </React.StrictMode>
));
