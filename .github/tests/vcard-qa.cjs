// Validate the production vCard generator, not a separate reimplementation.
const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const source=fs.readFileSync('script.js','utf8');
const from=source.indexOf('function dial(phone) {');
const to=source.indexOf('\n// Use the person',from);
const first=source.indexOf('function parseVCardName(');
const last=source.indexOf("\n$('#flip').addEventListener",first);
assert(from>=0&&to>from&&first>=0&&last>first,'Production vCard helpers found');
const sandbox=vm.createContext({});
vm.runInContext(source.slice(from,to)+'\n'+source.slice(first,last),sandbox);
const make=vm.runInContext('makeVCard',sandbox);
const cases=[
  ['Michul Halperin','Marketing Design','+972 53 385 0032','N:Halperin;Michul;;;'],
  ['Daniel Sherman','Donor Relations','+972 54 246 7158','N:Sherman;Daniel;;;'],
  ['Avraham (Avi) Maurer','Donor Relations Specialist','+972 2 350 1107','N:Maurer;Avraham;;;'],
  ['Aviva Wallick','Director of Advancement','+972 2 502 6592','N:Wallick;Aviva;;;'],
  ['Leah Groner','Communications Manager','+972 55 299 1215','N:Groner;Leah;;;'],
  ['Rabbi Mark Roth','Tzedaka.life','+972 58 687 7241','N:Roth;Mark;;Rabbi;'],
  ['Meital Fishhaut','Director of Sales & Tourism Relations','+972 2 996 6939','N:Fishhaut;Meital;;;'],
  ['Shlomo Lebowitz','Experience Team Leader','+972 58 779 5472','N:Lebowitz;Shlomo;;;']
];
function unfolded(text){return text.replace(/\r\n[ \t]/g,'');}
for(const [name,title,number,structured] of cases){
 const person={name,title,email:'Test@pantrypackers.org',phones:[{number}],qrUrl:'https://pantrypackers.org/'};
 const vcf=make(person);
 const flat=unfolded(vcf);
 assert(flat.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\n'),'VCF 3.0 opening');
 assert(flat.includes('\r\n'+structured+'\r\n'),name+' structured N');
 assert(flat.includes('\r\nFN:'+name+'\r\n'),name+' display name');
 assert(flat.includes('\r\nTITLE:'+title+'\r\n'),name+' job title');
 assert(flat.includes('\r\nORG:Pantry Packers\r\n'),name+' organization');
 assert(flat.includes('\r\nEMAIL;TYPE=WORK:Test@pantrypackers.org\r\n'),name+' email');
 assert(flat.includes('\r\nTEL;TYPE=WORK:'+number.replace(/[^\d+]/g,'')+'\r\n'),name+' phone');
 assert(flat.endsWith('END:VCARD\r\n'),'VCF termination');
 assert(vcf.split('\r\n').every(l=>Buffer.byteLength(l,'utf8')<=75),name+' RFC line folding');
 if(name==='Avraham (Avi) Maurer')assert(flat.includes('\r\nNICKNAME:Avi\r\n'),'Avi nickname retained');
}
const custom=make({name:'Rabbi Alexander M. Roth',title:'Community; Partnerships, Europe',email:'a@example.org',phones:[{number:'+1 718 907 8000'}],qrUrl:'https://example.org'});
assert(unfolded(custom).includes('N:Roth;Alexander;M.;Rabbi;'));
assert(unfolded(custom).includes('TITLE:Community\\; Partnerships\\, Europe'));
assert(unfolded(custom).includes('TEL;TYPE=WORK:+17189078000'));
const unicode=make({name:'Élie Ben-David',title:'Café 🥯 '.repeat(19),email:'a@example.org',phones:[],qrUrl:'https://example.org'});
assert(unicode.split('\r\n').every(l=>Buffer.byteLength(l,'utf8')<=75),'Unicode line folding in bytes');
const photo=make({name:'Michul Halperin',title:'Marketing Design',email:'a@example.org',phones:[],qrUrl:'https://example.org'},'a'.repeat(500));
assert(unfolded(photo).includes('PHOTO;ENCODING=b;TYPE=JPEG:'+'a'.repeat(500)));
assert(photo.split('\r\n').every(l=>Buffer.byteLength(l,'utf8')<=75),'Photo line folding');
console.log('PASS: 8 employee vCards, required N/FN, title, organization, phone, email, nickname, escaping, Unicode folding, photo');
