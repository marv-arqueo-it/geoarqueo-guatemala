'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
function nodo(tag){return {tag,textContent:'',children:[],append(...children){this.children.push(...children)}}}
const status=nodo('p');
const context=vm.createContext({
 document:{addEventListener(){},getElementById:()=>status,createElement:nodo,createTextNode:text=>({textContent:text})},
 console:{warn(){}}
});
vm.runInContext(fs.readFileSync(path.join(root,'js/app.js'),'utf8'),context);
const base=read('data/guatemala.json'), territorial=read('data/sitios-autorizados.json'), docs=read('data/documentacion-autorizada.json');
const prueba={id:'GT-PRUEBA-F9999',nombre:'Registro sintético',departamento:'Sacatepéquez',municipio:null,precision_geografica:'departamental',geometry:null};
const historico={id:base[0].id,nombre:base[0].nombre,departamento:base[0].departamento,municipio:base[0].municipio||null,precision_geografica:base[0].municipio?'municipal':'departamental',geometry:null};
const doc={id:prueba.id,campos:{temporalidad:'Ensayo cronológico',historia:'Texto sintético <b>no HTML</b>'},caracteristicas:{plazas:'documentado',edificios:'no_identificado'},referencia:'Referencia de ensayo, p. 1'};
const cat=context.combinarCatalogos(base,[prueba,historico]), combinado=(d,t=[prueba,historico])=>context.combinarDocumentacion(cat,t,d);
const original=JSON.stringify(cat);
assert.equal(combinado([]).length,base.length+1);
const enriched=combinado([doc]), r=enriched.at(-1);
assert.equal(r.id,prueba.id);
assert.equal(r.geometry,null);
assert.equal(r.periodo,'Ensayo cronológico');
assert.equal(r.documentacion_gestor.campos.historia,doc.campos.historia);
assert.equal(r.documentacion_gestor.referencia,doc.referencia);
assert.equal(context.hasFeature(r,1),true);
assert.equal(context.hasFeature(r,0),false);
assert.equal(context.hasFeature(r,2),false);
assert.equal(combinado([]).at(-1).documentacion_gestor,undefined);
assert.equal(JSON.stringify(cat),original); // sin mutar la lista original.
assert.equal(enriched[0],base[0]);
const legado=combinado([{...doc,id:historico.id}])[0];
assert.equal(legado.temporalidad,base[0].temporalidad);
assert.equal(legado.nombre,base[0].nombre);
assert.equal(legado.documentacion_gestor.id,historico.id);
for(const malo of [
 {...doc,id:'GT-AJENO'},
 {...doc,origenes:{}},
 {...doc,campos:{geometry:[1,2]}},
 {...doc,campos:{historia:null}},
 {...doc,campos:{historia:'https://ejemplo.test'}},
 {...doc,campos:{historia:'14.12345, -90.12345'}},
 {...doc,campos:{historia:'aportes-privados/archivo'}},
 {...doc,campos:{historia:'x'.repeat(5001)}},
 {...doc,campos:{},caracteristicas:{}},
 {...doc,caracteristicas:{plazas:'revision_requerida'}},
 {...doc,caracteristicas:{plazas:{estado:'documentado',evidencia:'privada'}}},
 {...doc,referencia:' '},
 {...doc,campos:JSON.parse('{"__proto__":"a"}')},
 {...doc,caracteristicas:{plazas:'constructor'}}
])assert.throws(()=>combinado([malo]));
assert.throws(()=>combinado([doc,doc]));
assert.throws(()=>combinado([doc],[historico])); // revocación territorial.
assert.throws(()=>combinado({id:doc.id}));
const current=context.combinarDocumentacion(context.combinarCatalogos(base,territorial),territorial,docs);
assert.equal(current.length,context.combinarCatalogos(base,territorial).length);
const {validate}=require('../scripts/importar_documentacion.cjs');
assert.equal(validate(base,[prueba],[doc],1).documentos_autorizados,1);
assert.equal(validate(base,[prueba],[],0,[doc]).retirados_desde_exportacion_previa,1);
assert.throws(()=>validate(base,[prueba],[doc],0));
// Renderizado seguro de secciones y estados: datos se insertan como nodos de texto.
const rootFiche=nodo('div');
context.renderDocumentacionGestor(rootFiche,doc,false);
const serial=JSON.stringify(rootFiche);
assert(serial.includes('Texto sintético <b>no HTML</b>'));
assert(serial.includes('No identificado en la documentación consultada'));
assert(serial.includes('Referencias bibliográficas'));
assert(!serial.includes('"tag":"b"'));
assert(!serial.includes('Arquitectura y distribución espacial'));
assert(!serial.includes('Galería documental'));
(async()=>{
 context.fetch=async url=>({ok:true,json:async()=>url.includes('sitios-autorizados')?[prueba]:[doc]});
 let rows=await context.cargarPublicacionesAutorizadas(base);
 assert.equal(rows.at(-1).documentacion_gestor.id,doc.id);
 context.fetch=async url=>({ok:true,json:async()=>url.includes('sitios-autorizados')?[prueba]:[{...doc,id:'GT-AJENO'}]});
 rows=await context.cargarPublicacionesAutorizadas(base);
 assert.equal(rows.length,base.length+1);
 assert.equal(rows.at(-1).documentacion_gestor,undefined);
 context.fetch=async url=>url.includes('sitios-autorizados')?({ok:true,json:async()=>[prueba]}):({ok:false,status:404});
 rows=await context.cargarPublicacionesAutorizadas(base);
 assert.equal(rows.length,base.length+1);
 assert.equal(rows.at(-1).documentacion_gestor,undefined);
 console.log('PASS: ETL-15F, documentación pública, filtros, esquema, revocación y preservación del inventario histórico');
})().catch(e=>{console.error(e);process.exitCode=1});
