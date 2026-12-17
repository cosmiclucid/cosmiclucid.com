export const contactStages = ['Neu', 'Im Gespräch', 'Angebot', 'Kunde', 'Abgeschlossen'];
export const phases = ['Anfrage', 'Gespräch', 'Angebot', 'Gewonnen', 'Verloren'];
export const blankContact = {id:'', revision:0, name:'', company:'', email:'', phone:'', stage:'Neu', next:'', notes:''};
export const blankDeal = {id:'', revision:0, title:'', contactId:'', stage:phases[0], amount:0, next:''};
export type Contact = typeof blankContact;
export type Deal = typeof blankDeal;
export type Activity = {id:string, contactId:string, kind:string, body:string, stamp:number};
export type Task = {
  id:string, revision:number, title:string, contactId:string, next:string,
  priority:'Niedrig'|'Normal'|'Hoch', done:boolean
};
export const newTask = (next:string,contactId=''):Task =>
  ({id:'',revision:0,contactId,title:'',priority:'Normal',done:false,next});
export type Inquiry = {id:string,stamp:number,name:string,email:string,subject:string,message:string};
export type Data = {contacts:Contact[], deals:Deal[], activities:Activity[], tasks:Task[], inquiries:Inquiry[]};
export const openDeal = (deal:Deal)=>phases.indexOf(deal.stage)<3;
const euro = new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR',minimumFractionDigits:0});
export const money = (cents:number)=>euro.format(cents/100);
export const total = (deals:Deal[])=>money(deals.reduce((sum,d)=>sum+d.amount,0));
export const displayDate = (date:string)=>date.split('-').reverse().join('.');
