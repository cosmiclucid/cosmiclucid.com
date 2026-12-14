import {Link} from 'react-router-dom';
import {X,ArrowUpRight,Plus} from 'lucide-react';
import {useLanguage} from '../i18n/LanguageProvider';
import './Faq.css';

const questions=[
 ['What can I hire you for?', 'I make films, shoot photos, produce music and build websites and apps. I also help brands plan and manage their social channels. You can book one service or bring me in for the whole project.',
 'Wofür kann ich dich buchen?', 'Ich drehe Filme, fotografiere, produziere Musik und entwickle Websites und Apps. Außerdem plane und betreue ich Social-Media-Kanäle. Du kannst mich für einzelne Leistungen oder für das gesamte Projekt buchen.'],
 ['What if I only have a rough idea?', 'Tell me who you want to reach and what you want them to do. A voice note, a sketch or a reference you love is enough to start the conversation.',
 'Was, wenn ich erst eine grobe Idee habe?', 'Sag mir, wen du erreichen willst und was diese Menschen tun sollen. Eine Sprachnachricht, eine Skizze oder eine Referenz reicht für den Anfang.'],
 ['How much will my project cost?', 'A one-day shoot and a campaign with several locations need different budgets. Share the deliverables, dates and a budget range so I can suggest a scope and quote for your project.',
 'Was kostet mein Projekt?', 'Ein einzelner Drehtag braucht ein anderes Budget als eine Kampagne an mehreren Orten. Nenne mir die gewünschten Ergebnisse, Termine und deinen Budgetrahmen, damit ich dir ein Angebot machen kann.'],
 ['How early should I get in touch?', 'As soon as you have a launch date or an event in mind. Include any fixed deadlines in your message so I can check availability and plan time for feedback.',
 'Wie früh sollte ich anfragen?', 'Sobald du einen Launch oder ein Event planst. Schreib mir alle festen Termine, damit ich meine Verfügbarkeit prüfen und Zeit für Feedback einplanen kann.'],
 ['Can you work with our existing brand?', 'Yes. Send your brand guide, logo and examples of past work. Tell me what people already recognise and which parts you want to rethink.',
 'Kannst du mit unserer bestehenden Marke arbeiten?', 'Ja. Schick mir euren Styleguide, euer Logo und Beispiele. Welche Elemente sollen wiedererkennbar bleiben und was möchtet ihr neu denken?'],
 ['Can I update my site after launch?', 'If you want to edit projects, photos or copy yourself, tell me before we start. I can set up those sections in a content management system and show you how to publish changes.',
 'Kann ich die Website später selbst aktualisieren?', 'Sag mir zum Start, welche Projekte, Bilder oder Texte du selbst pflegen willst. Ich kann diese Bereiche in einem CMS einrichten und dir das Veröffentlichen zeigen.'],
 ['Can I use the film in paid ads?', 'Tell me where the film will run, for how long and in which countries. We can then check music, footage and talent permissions for those uses before production.',
 'Darf ich den Film in Anzeigen einsetzen?', 'Sag mir, wo, wie lange und in welchen Ländern der Film laufen soll. So können wir die passenden Rechte für Musik, Material und Mitwirkende vor der Produktion klären.'],
 ['What should I include in my first message?', 'Tell me what you’re making, who it’s for and when it needs to go live. A link to your current site or a reference can help me understand the direction.',
 'Was gehört in meine erste Nachricht?', 'Was planst du, für wen und bis wann? Ein Link zu deiner aktuellen Seite oder ein Beispiel hilft mir, die Richtung zu verstehen.'],
 ['Can we use footage we already have?', 'Yes. Send a sample and tell me where you want to publish it. I’ll check the framing, resolution and sound before we decide what else to shoot.',
 'Kannst du vorhandenes Videomaterial verwenden?', 'Ja. Schick mir eine Probe und sag mir, wo du sie veröffentlichen möchtest. Ich prüfe Bildausschnitt, Auflösung und Ton, bevor wir ergänzende Aufnahmen planen.'],
 ['Can one shoot cover my website and social channels?', 'Yes. We can plan wide shots for your homepage and vertical takes for reels, leaving room for captions and interface elements in both formats.',
 'Kann ein Dreh Website und Social Media abdecken?', 'Ja. Wir planen breite Aufnahmen für die Startseite und Hochformat für Reels. Dabei lassen wir Platz für Untertitel und Bedienelemente.'],
 ['How do we review a first draft?', 'For a film, send notes with timestamps. For a website, point to the screen or section you mean. One shared list helps me see what matters most to your team.',
 'Wie geben wir Feedback zum ersten Entwurf?', 'Bei Filmen helfen Zeitangaben, bei Websites die jeweilige Ansicht oder der Abschnitt. Eine gemeinsame Liste zeigt mir, was eurem Team besonders wichtig ist.'],
 ['How can I speak to Louis directly?', 'Choose “Book a Call” on the contact page. If you already have an invitation to my live room, open the link in your invitation.',
 'Wie spreche ich direkt mit Louis?', 'Wähle die Terminbuchung auf der Kontaktseite. Wenn du bereits eine Einladung in meinen Live-Raum hast, öffne einfach den Einladungslink.'],
];
export default function Faq({embedded=false}:{embedded?:boolean}){
 const de=useLanguage().language==='de';
 return <section className="louis-faq">
  {!embedded && <Link className="faq-close" to="/about#faq" aria-label={de?'Schließen':'Close'}><X size={20}/></Link>}
  <h1 id="faq-title">{de?'Häufige Fragen':'Frequently asked questions'}</h1>
  {questions.map(row=><details key={row[0]} name="faq">
    <summary>{row[de?2:0]}<Plus size={19}/></summary><p>{row[de?3:1]}</p>
  </details>)}
  <Link className="lucid-action" to="/contact">{de?'Kontakt':'Contact me'} <ArrowUpRight size={16}/></Link>
 </section>
}
