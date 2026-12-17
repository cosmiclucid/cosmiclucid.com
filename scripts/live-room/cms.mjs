import {createHash as profileHash} from 'node:crypto';
import {linkSync,writeFileSync,unlinkSync,readFileSync as readParser} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {homedir} from 'node:os';
import {join} from 'node:path';

const base='/live-room/cms/';
const builtin=/^\/(lucidverse\/web-studio\/work[0-4]\.jpg|amnesia-art\/amnesia\.webp)$/;
const emailPattern=/^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const inquiryLimits={name:120,email:254,subject:180,message:4000};
const maxPending=250;
function check(condition,status=400){if(!condition)throw Object.assign(new Error(),{status})}
function validDate(value){
  return value===''||(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)
    &&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value);
}
async function body(req,limit){
  const chunks=[];
  let size=0;
  for await(const part of req){
    size+=part.length;
    check(size<=limit,413);
    chunks.push(part);
  }
  return Buffer.concat(chunks);
}
export function createCMS(admin,dir=process.env.LUCID_CALL_DATA_DIR || join(homedir(),'Library/Application Support/Lucid Callroom')){
  const db=new DatabaseSync(join(dir,'portfolio.sqlite'));
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS versions(id INTEGER PRIMARY KEY AUTOINCREMENT, live INTEGER, stamp INTEGER, content TEXT);
    CREATE TABLE IF NOT EXISTS contacts(id TEXT PRIMARY KEY, revision INTEGER NOT NULL, content TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS parser_review(item TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS deals(
      id TEXT PRIMARY KEY, revision INTEGER NOT NULL,
      contactId TEXT NOT NULL REFERENCES contacts(id) ON DELETE RESTRICT,
      title TEXT NOT NULL, stage TEXT NOT NULL, amount INTEGER NOT NULL, next TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS deals_by_contact ON deals(contactId);
    CREATE TABLE IF NOT EXISTS tasks(
      id TEXT PRIMARY KEY, revision INTEGER NOT NULL,
      contactId TEXT NOT NULL REFERENCES contacts(id) ON DELETE RESTRICT,
      title TEXT NOT NULL, next TEXT NOT NULL, priority TEXT NOT NULL,
      done INTEGER NOT NULL CHECK(done IN (0,1))
    );
    CREATE INDEX IF NOT EXISTS tasks_by_contact ON tasks(contactId);
    CREATE TABLE IF NOT EXISTS activities(
      id TEXT PRIMARY KEY, contactId TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
      kind TEXT NOT NULL, body TEXT NOT NULL, stamp INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS activities_by_contact ON activities(contactId);
    CREATE TABLE IF NOT EXISTS inquiries(
      id TEXT PRIMARY KEY, stamp INTEGER NOT NULL,
      name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE,
      subject TEXT NOT NULL, message TEXT NOT NULL,
      UNIQUE(name,email,subject,message)
    );
    CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY, label TEXT, bytes BLOB);`);
  function transaction(action){
    db.exec('BEGIN IMMEDIATE');
    try{
      const result=action();
      db.exec('COMMIT');
      return result;
    }catch(error){
      db.exec('ROLLBACK');
      throw error;
    }
  }
  function contacts(){
    return db.prepare('SELECT * FROM contacts ORDER BY rowid DESC').all()
      .map(({id,revision,content})=>({id,revision,...JSON.parse(content)}));
  }
  // Only authenticated owner requests can enqueue work. The web service never launches processes.
  const queuePath=join(dir,'parser-request.json');
  function parserFile(name){
    try{return JSON.parse(readParser(join(dir,name),'utf8'))}
    catch(e){if(e.code==='ENOENT')return null;throw e}
  }
  function parserState(){
    const snapshot=parserFile('parser.json');
    check(snapshot,503);
    const runs=snapshot.runs??[];
    const pending=parserFile('parser-request.json');
    let current=null;
    for(const job of [parserFile('parser-active.json'),pending]){
      if(!job||runs.some(r=>r.id===job.id))continue;
      const {profiles,...status}=job;
      if(Date.now()-Date.parse(job.started)>12*60000){
        runs.unshift({...status,status:'error',phase:'Zeitlimit überschritten',errors:['Keine aktuelle Rückmeldung vom VPS.']});
      }else{
        current=status;
        break;
      }
    }
    return {...snapshot,runs,current};
  }
  function profilesFromText(kind,text){
    check(['web','fitness'].includes(kind)&&typeof text==='string'&&text.length<=10000);
    const rows=text.trim().split(/\r?\n/).filter(s=>s.trim());
    check(rows.length&&rows.length<=12);
    const profiles=new Map();
    for(const row of rows){
      const cells=row.split(';').map(s=>s.trim());
      check(cells.length>=2&&cells.length<=3);
      const [name,account,website='']=cells;
      check(name.length>1&&name.length<=120&&!/[<>\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(name));
      const handle=account.toLowerCase().replace(/^@/,'');
      if(handle)check(/^(?!.*\.\.)(?!accounts$|explore$|direct$|stories$|reels?$|about$|developer$|legal$|privacy$|share$|tv$|tags$|www$)[a-z0-9_][a-z0-9._]{1,28}[a-z0-9_]$/.test(handle));
      check(handle||(kind==='web'&&website));
      let url='';
      if(website){
        const u=new URL(website);
        check(u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&/\.(de|at|ch|com)$/.test(u.hostname)
          &&!/(^|\.)(facebook|fb|instagram|meta|whatsapp|messenger|youtube|linkedin|tiktok|threads|fbcdn|google|twitter|xing|pinterest|bitly|indeed)\./.test(u.hostname));
        url=u.origin+u.pathname;
        check(url.length<=500);
      }
      const id='profile_'+profileHash('sha256').update(handle?'@'+handle:new URL(url).hostname).digest('hex').slice(0,24);
      profiles.set(id,{id,name,handle,url});
    }
    return [...profiles.values()];
  }
  function startParser(data,importing){
    const mode=importing?data.kind:data.mode;
    const country=data.country??'DACH';
    const term=importing?'Profilimport':data.term??'';
    check(['all','web','fitness'].includes(mode)&&['DACH','DE','AT','CH'].includes(country));
    check(typeof term==='string'&&term.length<=60&&!/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(term));
    const job={id:randomUUID(),started:new Date().toISOString(),mode,country,term:term.trim(),
      status:'queued',phase:'Wartet auf den VPS',trigger:importing?'import':'manual'};
    if(importing)job.profiles=profilesFromText(mode,data.text);
    check(!parserState().current,409);
    const stale=parserFile('parser-request.json');
    if(stale&&Date.now()-Date.parse(stale.started)>12*60000)unlinkSync(queuePath);
    const tmp=queuePath+'.'+job.id;
    writeFileSync(tmp,JSON.stringify(job),{mode:0o600,flag:'wx'});
    try{linkSync(tmp,queuePath)}catch(e){if(e.code==='EEXIST')check(false,409);throw e}
    finally{unlinkSync(tmp)}
    return {id:job.id};
  }
  const normalized=s=>s.toLowerCase().replace(/[^a-z0-9äöü]/g,'');
  const digits=s=>s.replace(/\D/g,'').slice(-8);
  function contactLookup(list){
    const byName=new Map(),byTag=new Map(),byPhone=new Map(),byProfile=new Map();
    for(const c of list){
      for(const name of [c.name,c.company])if(normalized(name))byName.set(normalized(name),c);
      if(digits(c.phone).length===8)byPhone.set(digits(c.phone),c);
      for(const m of c.notes.matchAll(/\[Lucid Parser (meta|web|fitness):([\w-]+)\]/g))
        byTag.set((m[1]==='fitness'?'fitness':'web')+':'+m[2],c);
      for(const m of c.notes.matchAll(/instagram\.com\/([\w.]{1,30})\//ig))byProfile.set(m[1].toLowerCase(),c);
    }
    return (x,kind)=>byTag.get(kind+':'+x.id)??byName.get(normalized(x.name))??
      (kind==='web'?byPhone.get(digits(x.phone||'')):byProfile.get(x.handle?.toLowerCase()));
  }
  function pitch(x){
    const text=x.name+' '+x.reason+' '+x.term;
    const topic=/garten|landschaft|naturpool/i.test(text)?'Gartenplanung':/dachreinigung/i.test(text)?'Dachreinigung':/dach|bedach/i.test(text)?'Dacharbeiten':/zimmerei|holzbau/i.test(text)?'Holzbau':/fenster/i.test(text)?'Fensterbau':/sanierung/i.test(text)?'Sanierung':x.term==='Profilimport'?'Ihr Projektangebot':x.term;
    const input=/dach/i.test(topic)?'Dachfläche und Fotos':/garten/i.test(topic)?'Grundstücksgröße und Fotos':/holzbau/i.test(topic)?'Bauort und Skizzen':'Projektort und Wunschtermin';
    const intro='Bei '+x.name+' geht es um '+topic+'. ';
    if(/kein Telefonlink/i.test(x.reason)&&/Formular vorhanden/i.test(x.reason))return intro+'Wie erreichen mobile Besucher Sie bei Rückfragen zum Formular? Würde eine direkte Anrufoption helfen?';
    if(/Telefonlink vorhanden/i.test(x.reason))return intro+'Welche Angaben fehlen Ihnen beim ersten Anruf? Könnten Interessenten '+input+' vorab über die Website übermitteln?';
    if(/Buchung|Formular vorhanden/i.test(x.reason))return intro+'Erhalten Sie über die vorhandene Anfrage schon '+input+' oder muss Ihr Team nachfragen?';
    return intro+'Wie gelangen Kunden von der Anzeige zu einem Angebot? Wäre eine kurze Anfrage mit Angaben zu '+input+' hilfreich?';
  }
  function reviewPool(){
    return (parserFile('parser-review.json')??[]).map(x=>({...x,pitch:x.pitch||pitch(x)}));
  }
  function reviewList(){
    const lookup=contactLookup(contacts());
    const done=new Set(db.prepare('SELECT item FROM parser_review').all().map(row=>row.item));
    const unique=new Map();
    for(const x of reviewPool().sort((a,b)=>b.started.localeCompare(a.started))){
      const c=lookup(x,'web');
      const key=c?.id||x.phone||x.name.toLowerCase();
      if(unique.has(key))continue;
      unique.set(key,{...x,phone:x.phone||c?.phone||'',contactId:c?.id,reviewed:done.has('web:'+x.id)});
    }
    return [...unique.values()].sort((a,b)=>b.score-a.score);
  }
  function parserView(){
    const state=parserState(),list=contacts(),saved=new Set(),scores=new Map();
    const matchingContact=contactLookup(list);
    const reviewed=db.prepare('SELECT item FROM parser_review').all().map(row=>row.item);
    for(const r of state.runs){
      for(const kind of ['web','fitness']){
        for(const x of (kind==='web'?r.prospects:r.accounts)??[]){
          const c=matchingContact(x,kind);
          if(!c)continue;
          saved.add(kind+':'+x.id);
          if(kind==='web'&&!scores.has(c.id)&&!c.notes.startsWith('[Lucid Parser fitness:'))scores.set(c.id,x.score);
        }
      }
    }
    const leads=list.filter(c=>/^\[Lucid Parser (meta|parser|web|fitness):/.test(c.notes))
      .map(({id,name,company,phone,stage,notes})=>({id,name,company,phone,stage,notes,
        score:scores.get(id)??(Number(notes.match(/\b(?:Score|Priorität) (\d{1,3})\/100/)?.[1])||null)}));
    return {...state,leads,saved:[...saved],reviewed};
  }
  function processProspect({kind,id,runId,reviewed},review){
    check(['web','fitness'].includes(kind)&&typeof id==='string'&&/^(?:\d{10,22}|profile_[a-f0-9]{24})$/.test(id));
    const fitness=kind==='fitness';
    const items=r=>(fitness?r.accounts:r.prospects)??[];
    const archived=!fitness&&(review||runId==='review')&&reviewPool().find(x=>x.id===id);
    const run=archived?{date:archived.date,prospects:[archived]}:parserState().runs.find(r=>(review||r.id===runId)&&items(r).some(x=>x.id===id));
    check(run,404);
    const item=kind+':'+id;
    if(review){
      check(typeof reviewed==='boolean');
      db.prepare(reviewed?'INSERT OR IGNORE INTO parser_review(item) VALUES(?)':'DELETE FROM parser_review WHERE item=?').run(item);
      return {ok:true};
    }
    // Only the ID comes from the client. Never import client-supplied scores or phone numbers.
    const x=items(run).find(x=>x.id===id);
    check(fitness?/^[\w.]{3,30}$/.test(x.handle):/^\+4[139][1-9]\d{7,11}$/.test(x.phone));
    const tag=fitness?'fitness':id.startsWith('profile_')?'web':'meta';
    const source=id.startsWith('profile_')?x.source:'https://www.facebook.com/ads/library/?id='+id;
    const details=fitness?['Fitness · Geschäftskonto zur Kooperationsprüfung',x.theme,'https://www.instagram.com/'+x.handle+'/']:
      ['Websites · '+x.country+' · Score '+x.score+'/100',x.reason,'Geschäftsnummer auf '+(x.phoneSource||x.website),
       ...(x.phoneSource&&x.phoneSource!==x.website?['Zielseite '+x.website]:[]),
       x.pitch?'Gesprächsansatz – '+x.pitch:'Gesprächsidee – Wie kommen mobile Besucher von der Website zur Angebotsanfrage?'];
    const notes=[`[Lucid Parser ${tag}:${id}] ${run.date}`,...new Set([...details,source]),
      'Manuell zur Prüfung übernommen. Ansprechpartner offen. Kontaktzulässigkeit ungeprüft. Keine Kontaktfreigabe.'].join('\n');
    return transaction(()=>{
      const found=contactLookup(contacts())(x,kind);
      if(found)return {ok:true,created:false};
      changeContact({id:'',revision:0,name:x.name,company:x.name,stage:'Neu',phone:fitness?'':x.phone,email:'',next:'',notes},false);
      return {ok:true,created:true};
    });
  }
  function crm(){
    return {
      contacts:contacts(),
      deals:db.prepare('SELECT * FROM deals ORDER BY rowid DESC').all(),
      activities:db.prepare('SELECT * FROM activities ORDER BY stamp DESC, rowid DESC').all(),
      tasks:db.prepare('SELECT * FROM tasks ORDER BY rowid DESC').all()
        .map(row=>({...row,done:Boolean(row.done)})),
      inquiries:db.prepare('SELECT * FROM inquiries ORDER BY stamp DESC, rowid DESC').all(),
    };
  }
  function hasContact(id){
    return typeof id==='string'&&db.prepare('SELECT 1 FROM contacts WHERE id=?').get(id);
  }
  function changeDeal({id,revision,contactId,title,stage,amount,next},remove){
    check(typeof id==='string'&&Number.isSafeInteger(revision));
    if(remove){
      check(db.prepare('DELETE FROM deals WHERE id=? AND revision=?').run(id,revision).changes,409);
      return;
    }
    check(hasContact(contactId));
    check(typeof title==='string'&&title.trim()&&title.length<=120);
    check(['Anfrage','Gespräch','Angebot','Gewonnen','Verloren'].includes(stage));
    check(Number.isSafeInteger(amount)&&amount>=0&&amount<=99999999999&&validDate(next));
    const values=[contactId,title.trim(),stage,amount,next];
    if(!id){
      check(revision===0);
      db.prepare('INSERT INTO deals(id,revision,contactId,title,stage,amount,next) VALUES(?,1,?,?,?,?,?)')
        .run(randomUUID(),...values);
    }else{
      check(db.prepare(`UPDATE deals SET contactId=?,title=?,stage=?,amount=?,next=?,revision=revision+1
        WHERE id=? AND revision=?`).run(...values,id,revision).changes,409);
    }
  }
  function changeTask({id,revision,contactId,title,next,priority,done},remove){
    check(typeof id==='string'&&Number.isSafeInteger(revision));
    if(remove){
      check(db.prepare('DELETE FROM tasks WHERE id=? AND revision=?').run(id,revision).changes,409);
      return;
    }
    check(hasContact(contactId));
    check(typeof title==='string'&&title.trim()&&title.length<=160);
    check(next!==''&&validDate(next));
    check(['Niedrig','Normal','Hoch'].includes(priority)&&typeof done==='boolean');
    const values=[contactId,title.trim(),next,priority,Number(done)];
    if(!id){
      check(revision===0);
      db.prepare('INSERT INTO tasks(id,revision,contactId,title,next,priority,done) VALUES(?,1,?,?,?,?,?)')
        .run(randomUUID(),...values);
    }else{
      check(db.prepare(`UPDATE tasks SET contactId=?,title=?,next=?,priority=?,done=?,revision=revision+1
        WHERE id=? AND revision=?`).run(...values,id,revision).changes,409);
    }
  }
  function changeActivity({id,contactId,kind,body},remove){
    if(remove){
      check(typeof id==='string'&&id);
      check(db.prepare('DELETE FROM activities WHERE id=?').run(id).changes,409);
      return;
    }
    check(hasContact(contactId)&&['Notiz','Anruf','E-Mail','Meeting'].includes(kind));
    check(typeof body==='string'&&body.trim()&&body.length<=4000);
    addActivity(contactId,kind,body.trim(),Date.now());
  }
  function addActivity(contactId,kind,body,stamp){
    db.prepare('INSERT INTO activities(id,contactId,kind,body,stamp) VALUES(?,?,?,?,?)')
      .run(randomUUID(),contactId,kind,body,stamp);
  }
  function changeContact(data,remove){
    const {id,revision}=data;
    check(typeof id==='string'&&Number.isSafeInteger(revision));
    if(remove){
      check(db.prepare(`DELETE FROM contacts WHERE id=? AND revision=?
        AND NOT EXISTS (SELECT 1 FROM deals WHERE contactId=contacts.id)
        AND NOT EXISTS (SELECT 1 FROM tasks WHERE contactId=contacts.id)`).run(id,revision).changes,409);
      return;
    }
    const contact={};
    for(const [field,max] of Object.entries({name:120,company:120,email:254,phone:60,stage:30,next:10,notes:4000})){
      check(typeof data[field]==='string'&&data[field].length<=max);
      contact[field]=data[field].trim();
    }
    const {name,email,stage,next}=contact;
    check(name&&['Neu','Im Gespräch','Angebot','Kunde','Abgeschlossen'].includes(stage));
    check(!email||emailPattern.test(email));
    check(validDate(next));
    const content=JSON.stringify(contact);
    if(!id){
      check(revision===0);
      const createdId=randomUUID();
      db.prepare('INSERT INTO contacts VALUES(?,1,?)').run(createdId,content);
      return createdId;
    }else{
      check(db.prepare('UPDATE contacts SET content=?,revision=revision+1 WHERE id=? AND revision=?').run(content,id,revision).changes,409);
    }
  }
  let inquiryAttempts=[];
  function limitInquiries(address){
    const now=Date.now();
    // Only the socket peer is known. A reverse proxy may share the same limit for all clients.
    inquiryAttempts=inquiryAttempts.filter(entry=>entry.time>now-60000);
    check(inquiryAttempts.length<60&&inquiryAttempts.filter(entry=>entry.address===address).length<20,429);
    inquiryAttempts.push({time:now,address});
  }
  function submitInquiry(data){
    check(data&&typeof data==='object'&&Object.keys(data).length===Object.keys(inquiryLimits).length);
    const inquiry={};
    for(const [field,max] of Object.entries(inquiryLimits)){
      const value=data[field];
      check(typeof value==='string'&&value.length<=max&&value.trim());
      check(!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value));
      check(field==='message'||!/[\r\n\t]/.test(value));
      inquiry[field]=value.trim();
    }
    const {name,email,subject,message}=inquiry;
    check(emailPattern.test(email));
    transaction(()=>{
      check(db.prepare('SELECT count(*) AS total FROM inquiries').get().total<maxPending,503);
      db.prepare('INSERT INTO inquiries(id,stamp,name,email,subject,message) VALUES(?,?,?,?,?,?) ON CONFLICT(name,email,subject,message) DO NOTHING')
        .run(randomUUID(),Date.now(),name,email,subject,message);
    });
  }
  function acceptInquiry({id,contactId,next}){
    check(typeof id==='string'&&id&&typeof contactId==='string'&&next!==''&&validDate(next));
    return transaction(()=>{
      const inquiry=db.prepare('DELETE FROM inquiries WHERE id=? RETURNING *').get(id);
      check(inquiry,409);
      const {name,email,subject,message,stamp}=inquiry;
      const matches=contacts().filter(contact=>contact.email.toLowerCase()===email.toLowerCase());
      check(contactId?matches.some(contact=>contact.id===contactId):matches.length===0,409);
      const acceptedContactId=contactId||changeContact({
        id:'',revision:0,name,email,company:'',phone:'',stage:'Neu',next:'',notes:''
      });
      addActivity(acceptedContactId,'Anfrage',subject+'\n\n'+message,stamp);
      const title=('Antwort auf '+subject).slice(0,160).replace(/[\uD800-\uDBFF]$/,'');
      changeTask({id:'',revision:0,contactId:acceptedContactId,title,next,priority:'Normal',done:false});
      return acceptedContactId;
    });
  }
  const latest=live=>db.prepare('SELECT * FROM versions '+(live?'WHERE live=1 ':'')+'ORDER BY id DESC LIMIT 1').get();
  const items=row=>row?JSON.parse(row.content):[];
  function state(){
    const row=latest(false);
    return {revision:row?.id??0,items:items(row),published:latest(true)?.id??0,
      media:db.prepare('SELECT id,label,length(bytes) AS size FROM media ORDER BY rowid DESC').all(),
      history:db.prepare('SELECT id,stamp,content FROM versions WHERE live=1 ORDER BY id DESC LIMIT 10').all()
        .map(r=>({id:r.id,stamp:r.stamp,items:items(r)}))};
  }
  async function handle(req,res){
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    function json(data,code=200){
      res.writeHead(code,{'Content-Type':'application/json'});
      res.end(JSON.stringify(data));
    }
    try{
      const path=req.url.split('?')[0];
      const get=req.method==='GET';
      if(get&&path===base+'public')return json({items:items(latest(true))});
      const {host,origin}=req.headers;
      const local=['localhost','127.0.0.1'].includes(host?.split(':')[0]);
      const allowed=local?'http://'+host:'https://louislucid.com';
      if(path===base+'inquiry'){
        check(req.method==='POST'&&(origin===allowed||(!local&&origin==='https://www.louislucid.com')),403);
        check(/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']??''),415);
        limitInquiries(req.socket.remoteAddress);
        submitInquiry(JSON.parse((await body(req,32768)).toString()));
        return json({ok:true},202);
      }
      const authorized=()=>admin(/^Bearer ([\w-]{43})$/.exec(req.headers.authorization??'')?.[1]);
      if(get&&path.startsWith(base+'image/')){
        check(items(latest(true)).some(p=>p.img===path)||authorized(),404);
        const row=db.prepare('SELECT bytes FROM media WHERE id=?').get(path.slice((base+'image/').length));
        check(row,404);
        res.writeHead(200,{'Content-Type':'image/webp','Content-Security-Policy':"default-src 'none'"});
        return res.end(row.bytes);
      }
      check(authorized(),403);
      if(get&&path===base+'session')return json({ok:true});
      if(get&&path===base+'state')return json(state());
      if(get&&path===base+'parser/list')return json(reviewList());
      if(get&&path===base+'parser')return json(parserView());
      if(get&&path===base+'contacts')return json(contacts());
      if(get&&path===base+'crm')return json(crm());
      check(req.method==='POST'&&origin===allowed,403);
      if(['parser/start','parser/import','parser/save','parser/review'].includes(path.slice(base.length))&&path.startsWith(base)){
        const data=JSON.parse((await body(req,16384)).toString());
        check(authorized(),403);
        if(path===base+'parser/start'||path===base+'parser/import')return json(startParser(data,path===base+'parser/import'),202);
        return json(processProspect(data,path===base+'parser/review'));
      }
      if(path===base+'inquiries/accept'||path===base+'inquiries/delete'){
        const data=JSON.parse((await body(req,32768)).toString());
        check(authorized(),403);
        if(path===base+'inquiries/accept'){
          const acceptedContactId=acceptInquiry(data);
          return json({...crm(),acceptedContactId});
        }
        check(typeof data.id==='string'&&data.id);
        check(db.prepare('DELETE FROM inquiries WHERE id=?').run(data.id).changes,409);
        return json(crm());
      }
      const mutation=/^\/live-room\/cms\/(contacts|deals|activities|tasks)(\/delete)?$/.exec(path);
      if(mutation){
        const data=JSON.parse((await body(req,32768)).toString());
        check(authorized(),403);
        const [,resource,remove]=mutation;
        const change={contacts:changeContact,deals:changeDeal,activities:changeActivity,tasks:changeTask}[resource];
        change(data,Boolean(remove));
        return json(resource==='contacts'?contacts():crm());
      }
      if(path===base+'upload'){
        const data=await body(req,4*1024*1024);
        check(authorized(),403);
        check(req.headers['content-type']==='image/webp'&&data.length>=20&&data.toString('ascii',0,4)==='RIFF'&&data.toString('ascii',8,12)==='WEBP'&&data.readUInt32LE(4)===data.length-8);
        check(db.prepare('SELECT coalesce(sum(length(bytes)),0) AS total FROM media').get().total+data.length<=512*1024*1024,413);
        const id=randomUUID();
        const label=new URL(req.url,'http://local').searchParams.get('label')?.slice(0,90)||'Cover';
        db.prepare('INSERT INTO media VALUES(?,?,?)').run(id,label,data);
        return json({id,label,size:data.length});
      }
      check(path===base+'save'||path===base+'publish',404);
      const data=JSON.parse((await body(req,65536)).toString());
      check(authorized(),403);
      check(data.revision===(latest(false)?.id??0),409);
      check(Array.isArray(data.items)&&data.items.length>0&&data.items.length<=40);
      const projects=data.items.map(({title,type,path,img})=>{
        for(const v of [title,type,path,img])check(typeof v==='string'&&v.trim()&&v===v.trim());
        check(title.length<=80&&type.length<=70&&path.length<=512&&!/[\\\s\u0000-\u001f]/.test(path));
        const url=new URL(path,'https://louislucid.com');
        check((/^https:\/\//.test(path)||/^\/(?!\/)/.test(path))&&url.protocol==='https:'&&!url.username&&!url.password);
        const prefix=base+'image/';
        check(builtin.test(img)||(img.startsWith(prefix)&&db.prepare('SELECT 1 FROM media WHERE id=?').get(img.slice(prefix.length))));
        return {title,type,path,img};
      });
      db.prepare('INSERT INTO versions(live,stamp,content) VALUES(?,?,?)').run(Number(path===base+'publish'),Date.now(),JSON.stringify(projects));
      json(state());
    }catch(error){if(!res.headersSent)json({error:true},error.status??400)}
  }
  return {handle,close:()=>db.close()};
}
