import {randomInt,createHash,timingSafeEqual} from 'node:crypto';
import nodemailer from 'nodemailer';

export function smtp(env=process.env) {
  const {LUCID_SMTP_HOST:host,LUCID_SMTP_USER:user,LUCID_SMTP_PASSWORD:pass}=env;
  const port=Number(env.LUCID_SMTP_PORT || 465);
  if(!host || !user || !pass || ![465,587].includes(port))return null;
  const transport=nodemailer.createTransport({host,port,secure:port===465,requireTLS:true,
    auth:{user,pass},connectionTimeout:8000,socketTimeout:15000,disableFileAccess:true,disableUrlAccess:true});
  return (address,code)=>transport.sendMail({
    from:{name:'LUCIDVERSE',address:env.LUCID_SMTP_FROM || user},to:{address,name:''},
    subject:'LUCIDVERSE · Passwort zurücksetzen / Reset password',
    text:`Dein Einmalcode für louislucid.com gilt 15 Minuten. Gib ihn nur auf der Website ein. Falls du keinen Code angefordert hast, ignoriere diese Nachricht.\n\n${code}\n\nYour code for louislucid.com expires in 15 minutes. Enter it only on the website. Ignore this email if you did not request a reset.`
  });
}

const digest=value=>createHash('sha256').update(value).digest();
export function recovery(send,clock=Date.now){
  const pending=new Map();
  let requests=[];
  return {
    issue(email,name){
      if(!send)return {unavailable:true};
      const now=clock();
      requests=requests.filter(time=>time>now-60000);
      for(const [key,item] of pending)if(item.until<=now)pending.delete(key);
      if(requests.length>=20 || !name || pending.get(email)?.sent>now-60000)return {ok:true};
      requests.push(now);
      const code=String(randomInt(1e10)).padStart(10,'0');
      const item={name,hash:digest(code),sent:now,until:now+900000,left:5};
      pending.set(email,item);
      setImmediate(async()=>{
        if(pending.get(email)!==item)return;
        try {await send(email,code)}
        catch {
          if(pending.get(email)===item)pending.delete(email);
          console.warn('Password email delivery failed');
        }
      });
      return {ok:true};
    },
    consume(email,code){
      const item=pending.get(email);
      if(!item || item.until<=clock() || item.left<=0)return;
      item.left--;
      if(typeof code!=='string'||!timingSafeEqual(item.hash,digest(code)))return;
      pending.delete(email);
      return item.name;
    },
    revoke(name){
      for(const [key,item] of pending)if(item.name===name)pending.delete(key);
    }
  };
}
