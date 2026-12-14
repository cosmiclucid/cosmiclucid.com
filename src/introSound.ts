import { connectSiteSound, selectSiteTheme } from './components/experienceSound';

const disconnect = connectSiteSound();
const syncTheme = () => selectSiteTheme(location.pathname);
window.addEventListener('lucid-intro-start', syncTheme);
window.addEventListener('lucid-intro-end', syncTheme);
document.documentElement.setAttribute('data-intro-audio-ready', '');
if (import.meta.hot) import.meta.hot.dispose(() => {
  disconnect();
  window.removeEventListener('lucid-intro-start', syncTheme);
  window.removeEventListener('lucid-intro-end', syncTheme);
});
