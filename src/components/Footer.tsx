"use client";

import { Instagram, Youtube, Music, Mail } from 'lucide-react';
import './footer.css';

export function Footer() {
  const socialLinks = [
    { icon: Instagram, label: 'Instagram', href: 'https://www.instagram.com/cosmiclucid/?hl=de' },
    { icon: Youtube, label: 'YouTube', href: 'https://www.youtube.com/channel/UCpNoUAF2n8qAbYAo9DaftKw' },
    { icon: Music, label: 'LinkMe', href: 'https://link.me/cosmiclucid' },
    { icon: Mail, label: 'Email', href: 'mailto:louiskuschnir@gmail.com' },
  ];

  return (
    <footer className="lucid-footer">
      <div className="lucid-footer__brand">LOUIS LUCID</div>
      <div className="lucid-footer__social">
        {socialLinks.map(({ icon: Icon, label, href }) => (
          <a key={href} href={href} aria-label={label} title={label}
            target={href.startsWith('https:') ? '_blank' : undefined} rel="noopener noreferrer">
            <Icon size={19} strokeWidth={1.5} aria-hidden="true" />
          </a>
        ))}
      </div>
      <nav className="lucid-footer__legal" aria-label="Legal">
        <a href="/imprint">Imprint</a>
        <button type="button" onClick={() => window.dispatchEvent(new Event('open-cookie-settings'))}>Cookie settings</button>
        <a href="/privacy-policy">Privacy policy</a>
      </nav>
    </footer>
  );
}
