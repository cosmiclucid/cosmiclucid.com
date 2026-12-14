import './LucidDial.css';
import { useId } from 'react';

export function LucidDial() {
  const metal = useId();
  return <svg className="site-settings__emblem" viewBox="0 0 40 40" fill="none" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={metal} x1="5" y1="35" x2="29" y2="8" gradientUnits="userSpaceOnUse">
            <stop stopColor="#0001a0"/><stop offset="1" stopColor="#7f00ff"/>
          </linearGradient>

        </defs>
        <path className="site-settings__gear" d="M16.4 3.2h7.2l1 3.8 2.7 1.5 3.8-1 3.6 6.2-2.8 2.8v3l2.8 2.8-3.6 6.2-3.8-1-2.7 1.5-1 3.8h-7.2l-1-3.8-2.7-1.5-3.8 1-3.6-6.2 2.8-2.8v-3l-2.8-2.8 3.6-6.2 3.8 1L15.4 7z" transform="translate(0 1.9)" fill="#151127" fillOpacity=".72" stroke={`url(#${metal})`} strokeWidth="1.45" strokeLinejoin="round"/>
        <image href="/louis/lucid-mark.png" x="11.5" y="11.5" width="17" height="17"/>
      </svg>;
}
