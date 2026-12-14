import { useLocation } from 'react-router-dom';
import { useLanguage } from '../i18n/LanguageProvider';
import { worlds } from './planetWorlds';

const invitations: Record<string, string[]> = {
  photography: ['Book a Shoot','Shooting buchen','Reservar sesión','Заказать съёмку'],
  film: ["Let’s Make a Film",'Film drehen','Crear una película','Снять фильм'],
  audio: ["Let’s Create Music",'Musik machen','Crear música','Создать музыку'],
  marketing: ['Grow My Brand','Marke aufbauen','Impulsar mi marca','Развить бренд'],
  websites: ['Build My Website','Website erstellen','Crear mi web','Создать сайт'],
  production: ['Start a Project','Projekt starten','Iniciar proyecto','Начать проект'],
  about: ['Talk to Louis','Mit Louis sprechen','Hablar con Louis','Написать Луису'],
  general: ['Contact Louis','Louis kontaktieren','Contactar a Louis','Связаться с Луисом'],
};

export function useContactAction() {
  const path = useLocation().pathname.replace(/\/$/, '');
  const index = ['en','de','es','ru'].indexOf(useLanguage().language);
  const world = worlds.find(w => w.path === path);
  const id = world?.id ?? (path.startsWith('/about/') ? 'about' : 'general');
  return {
    contact: ['Contact','Kontakt','Contacto','Контакт'][index],
    label: (invitations[id] ?? invitations.general)[index],
    to: path === '/contact' ? '/contact#subject' : world && id !== 'about' ? '/contact?service=' + id : '/contact',
    show: !['/contact','/about/live'].includes(path),
  };
}
