const fs=require('fs'),assert=require('assert'),crear=require('./gas.js');
let t='2026-12-21T15:00:00Z'; // lunes
const G=crear({ahora:()=>new Date(t).getTime()});
const code=fs.readFileSync(__dirname+'/../Codigo.gs','utf8');
const names=['instalar','doGet','apiCargar','apiGuardar','apiMarcar','apiBorrar','apiConfig','apiVistaPrevia','apiAvisarAhora','enviarAvisosDiarios','tocaAviso_','leer_','validar_'];
const A=new Function(...Object.keys(G.g),code+`;return{${names}}`)(...Object.values(G.g));
let n=0;const test=(d,f)=>{f();n++;console.log('ok',d)};
A.instalar();A.doGet();
const doc=(x={})=>({documento:'Contrato',accion:'enviar',destino:'Notaría',responsable:'Ana',correo:'ana@ejemplo.com',vence:'2026-12-24',...x});
test('reinstalar deja un solo disparador',()=>{A.instalar();assert.equal(G.triggers.length,1)});
let id;test('guardar y leer',()=>{const e=A.apiGuardar(doc());id=e.pendientes[0].id;assert.equal(e.pendientes[0].vence,'2026-12-24');assert(!('_fila'in e.pendientes[0]))});
test('validación',()=>{for(const x of [{documento:' '},{responsable:''},{correo:'a@b'},{correo:'a@b.cl,c@d.cl'},{vence:'2026-02-30'},{vence:''}])assert.throws(()=>A.apiGuardar(doc(x)))});
test('fórmulas quedan como texto',()=>{const e=A.apiGuardar(doc({documento:'=IMPORTXML("x")',vence:'2027-06-01'}));const p=e.pendientes[1];assert.equal(p.documento,'=IMPORTXML("x")');A.apiBorrar(p.id)});
const dia=d=>{t=d+'T15:00:00Z';const a=G.correos.length;A.enviarAvisosDiarios();return G.correos.length-a};
test('avisa 3, 1 y 0 días antes, sin repetir, sin fin de semana, insiste cada 2',()=>{
 assert.deepEqual(['2026-12-21','2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-26','2026-12-27','2026-12-28','2026-12-29','2026-12-30'].map(dia),[1,0,0,1,1,1,0,0,1,0,1])});
test('cambiar la fecha reinicia los avisos',()=>{const e=A.apiGuardar({...doc({vence:'2026-12-31'}),id});assert.equal(e.pendientes.length,1);assert.equal(e.pendientes[0].ultimoAviso,'');assert.equal(dia('2026-12-31'),1)});
test('listo no recibe avisos',()=>{A.apiMarcar(id,true);assert.equal(dia('2027-01-04'),0);assert.throws(()=>A.apiAvisarAhora(id))});
test('agrupa por persona, escapa HTML y manda resumen una vez',()=>{
 A.apiConfig({activo:true,hora:'9',diasAntes:['0','1','3','3'],insistirCada:'2',soloHabiles:true,diasCaduca:[30,7],resumenA:['Jefe@ejemplo.com']});assert.equal(G.triggers.length,1);assert.equal(G.triggers[0].h,9);
 A.apiGuardar(doc({documento:'<b>A</b>',vence:'2027-01-05'}));A.apiGuardar(doc({documento:'B',vence:'2027-01-04'}));
 assert.equal(dia('2027-01-05'),2);const [m,r]=G.correos.slice(-2);assert.equal(m.to,'ana@ejemplo.com');assert.match(m.subject,/^2 documentos por revisar, 1 fuera de plazo$/);assert(!m.htmlBody.includes('<b>A'));assert(!/https?:/.test(m.htmlBody+m.body));assert(m.body.includes('<b>A</b>')&&m.body.includes('B'));assert(!('name'in m));assert.equal(r.to,'jefe@ejemplo.com');assert.equal(dia('2027-01-05'),0)});
test('un correo que falla no frena al resto y se reintenta',()=>{
 A.apiGuardar(doc({correo:'falla@ejemplo.com',vence:'2027-01-06'}));A.apiGuardar(doc({correo:'luis@ejemplo.com',vence:'2027-01-06'}));t='2027-01-06T15:00:00Z';
 assert.throws(()=>A.enviarAvisosDiarios(),/falla@/);assert(G.correos.some(m=>m.to==='luis@ejemplo.com'));assert.equal(A.leer_().find(p=>p.correo.startsWith('falla')).ultimoAviso,'')});
test('sin cuota no marca como avisado',()=>{G.setCuota(0);const e=A.apiGuardar(doc({correo:'z@ejemplo.com',vence:'2027-01-07'}));const p=e.pendientes.at(-1);assert.throws(()=>A.apiAvisarAhora(p.id),/límite/);assert.equal(A.leer_().at(-1).ultimoAviso,'')});
test('avisos apagados',()=>{G.setCuota(50);A.apiConfig({activo:false,hora:8,diasAntes:[3],insistirCada:1,soloHabiles:false,diasCaduca:[30,7],resumenA:[]});assert.equal(dia('2027-01-20'),0)});
test('lo que caduca avisa 30, 15, 7, 1 y 0 días antes',()=>{const G2=crear({ahora:()=>new Date(t).getTime()});
 const B=new Function(...Object.keys(G2.g),code+';return{instalar,doGet,apiGuardar,apiConfig,enviarAvisosDiarios}')(...Object.values(G2.g));t='2027-02-01T15:00:00Z';B.instalar();B.doGet();
 B.apiGuardar(doc({accion:'renovar',documento:'Póliza',vence:'2027-04-30'}));const d=[];
 for(let i=0;i<89;i++){t=new Date(Date.parse('2027-02-01T15:00:00Z')+i*864e5).toISOString();const a=G2.correos.length;B.enviarAvisosDiarios();if(G2.correos.length>a)d.push(t.slice(5,10))}
 assert.deepEqual(d,['03-31','04-15','04-23','04-29','04-30']);assert.equal(G2.correos[0].subject,'Póliza: caduca en 30 días');
 B.apiConfig({activo:true,hora:8,diasAntes:[1],diasCaduca:[1],insistirCada:1,soloHabiles:true,resumenA:[],incluirEnlace:true});t='2027-05-03T15:00:00Z';B.enviarAvisosDiarios();
 const m=G2.correos.at(-1);assert(m.htmlBody.includes('/exec'));assert(m.body.includes('/exec'));assert.match(m.subject,/caducó hace 3 días/)});
console.log(n,'pruebas correctas');
