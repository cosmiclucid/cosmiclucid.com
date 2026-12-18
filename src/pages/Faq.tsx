import {Link} from 'react-router-dom';
import {X,ArrowUpRight,Plus} from 'lucide-react';
import './Faq.css';

const questions=[
  ['What can I hire you for?', 'I make films, shoot photos, produce music and build websites and apps. I also help brands plan and manage their social channels. You can book one service or bring me in for the whole project.'],
  ['What if I only have a rough idea?', 'Tell me who you want to reach and what you want them to do. A voice note, a sketch or a reference you love is enough to start the conversation.'],
  ['How much will my project cost?', 'A one-day shoot and a campaign with several locations need different budgets. Share the deliverables, dates and a budget range so I can suggest a scope and quote for your project.'],
  ['How early should I get in touch?', 'As soon as you have a launch date or an event in mind. Include any fixed deadlines in your message so I can check availability and plan time for feedback.'],
  ['Can you work with our existing brand?', 'Yes. Send your brand guide, logo and examples of past work. Tell me what people already recognise and which parts you want to rethink.'],
  ['Can I update my site after launch?', 'If you want to edit projects, photos or copy yourself, tell me before we start. I can set up those sections in a content management system and show you how to publish changes.'],
  ['Can I use the film in paid ads?', 'Tell me where the film will run, for how long and in which countries. We can then check music, footage and talent permissions for those uses before production.'],
  ['What should I include in my first message?', 'Tell me what you’re making, who it’s for and when it needs to go live. A link to your current site or a reference can help me understand the direction.'],
  ['Can we use footage we already have?', 'Yes. Send a sample and tell me where you want to publish it. I’ll check the framing, resolution and sound before we decide what else to shoot.'],
  ['Can one shoot cover my website and social channels?', 'Yes. We can plan wide shots for your homepage and vertical takes for reels, leaving room for captions and interface elements in both formats.'],
  ['How do we review a first draft?', 'For a film, send notes with timestamps. For a website, point to the screen or section you mean. One shared list helps me see what matters most to your team.'],
  ['How can I speak to Louis directly?', 'Choose “Book a Call” on the contact page. If you already have an invitation to my live room, open the link in your invitation.'],
];
export default function Faq({embedded=false}:{embedded?:boolean}){
 return <section className="louis-faq">
  {!embedded && <Link className="faq-close" to="/about#faq" aria-label="Close"><X size={20}/></Link>}
  <h1 id="faq-title">Frequently asked questions</h1>
  {questions.map(row=><details key={row[0]} name="faq">
    <summary>{row[0]}<Plus size={19}/></summary><p>{row[1]}</p>
  </details>)}
  <Link className="lucid-action" to="/contact">Contact me <ArrowUpRight size={16}/></Link>
 </section>
}
