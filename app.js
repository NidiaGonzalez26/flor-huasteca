firebase.initializeApp({
  apiKey: "AIzaSyDJr-KDb4Brs55rDYzoPSS7EqMWYNZO0Js",
  authDomain: "flor-huasteca.firebaseapp.com",
  projectId: "flor-huasteca",
  storageBucket: "flor-huasteca.firebasestorage.app",
  messagingSenderId: "372613834296",
  appId: "1:372613834296:web:ce3a62f616c267e45b28cd"
});
const auth = firebase.auth(), db = firebase.firestore();
db.enablePersistence({synchronizeTabs:true}).catch(()=>{});
const DUENA = "14cf0be6bb3dbb15e61f7c9c34c9963ae03aef22dbc8a34f81837fe4ba0d31f9";   // huella del correo de cocina

function dia_(){ const d = new Date(); return new Date(d - d.getTimezoneOffset()*60000).toISOString().slice(0,10); }

const INICIAL = {
  precios:{gordita:12,bocol:14,sope:25,migada:80,chilHuevo:90,chilCecina:120,chilAmbos:120,
           orden:90,ordenUno:120,ordenDos:150,pieza:18,piezaHuevo:30,piezaCecina:30,rellenaHuevo:10,huevos:80},
  guisos:["Deshebrada","Huevo verde","Chicharrón","Puerco verde","Frijoles con queso","Requesón","Papa con chorizo","Nopales con queso"],
  salsas:["Huasteca","Entomatadas","Ajonjolinadas","Enchorizadas","Enfrijoladas","Verdes"],
  estilos:["A la mexicana","Con chorizo","Revueltos","Fritos","Estrellados"],
  bebidas:[["Café",25],["Atole de piña (taza)",25],["Jamaica ½ L",25],["Jamaica 1 L",35],["Agua natural ½ L",10],["Agua natural 1 L",18],["Coca",30],
    ["Escuis piña",30],["Escuis fresa",30],["Escuis manzana",30],["Boing mango",25],["Boing fresa",25],["Boing uva",25],["Boing guanábana",25],
    ["Licuado de mango",40],["Licuado de fresa",40],["Chocomilk",40]].map(([n,p])=>({n,p})),
  agotado:{}
};
const PLATOS = {gordita:"Gorditas",bocol:"Bocoles",sope:"Sopes",migada:"Migadas",ench:"Enchiladas",chil:"Chilaquiles",huevos:"Huevos al gusto",bebida:"Bebidas"};
const ETIQUETAS = {gordita:"Gordita",bocol:"Bocol",sope:"Sope",migada:"Migada",chilHuevo:"Chilaquiles con huevo",chilCecina:"Chilaquiles con cecina",
  chilAmbos:"Chilaquiles huevo y cecina",orden:"Orden de enchiladas sola",ordenUno:"Orden con huevo o cecina",ordenDos:"Orden con huevo y cecina",
  pieza:"Enchilada por pieza",piezaHuevo:"Pieza: extra huevo",piezaCecina:"Pieza: extra cecina",rellenaHuevo:"Extra relleno de huevo",huevos:"Huevos al gusto"};

let menu = INICIAL, user = null, esDuena = false, tab = "tomar", carrito = [], mesa = "", nota = "", persona = 1, personas = 1;
let f = nuevoForm("gordita"), abiertas = new Map(), hoy = new Map(), pagaCon = {}, vistas = null, audio = null, pendiente = false, quitar = [], llevar = false, nombres = {};
let pagadas = new Map(), fechaVer = dia_(), viendo = new Set(), bajaPagadas = null;

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dinero = n => "$" + Number(n).toLocaleString("es-MX");
const dia = dia_;
const no = k => !!menu.agotado[k];
function nuevoForm(plato){ return {plato,cant:1,guisos:[],porGuiso:{},mixta:"",salsa:[],forma:"orden",huevo:false,cecina:false,relleno:"",color:"",estilo:"",otro:"",bebida:"",extra:"",extraP:""}; }
function aviso(t){ const a=$("#aviso"); a.textContent=t; a.style.display="block"; clearTimeout(a.t); a.t=setTimeout(()=>a.style.display="none",3500); }
const falla = e => aviso("No se pudo guardar: " + (e.code === "permission-denied" ? "este usuario no tiene permiso." : e.message));

// Arma la línea del pedido a partir de lo elegido; regresa texto de error si falta algo.
function armarLinea(f){
  const P = menu.precios, det = [], usa = [f.plato];
  let nombre = PLATOS[f.plato], unit = 0, cant = f.cant;
  if (["gordita","bocol"].includes(f.plato)) {
    const xs = Object.entries(f.porGuiso).filter(([,n])=>n>0);
    if (!xs.length) return "Pon cuántas de cada guiso con +";
    cant = xs.reduce((s,[,n])=>s+n,0); det.push(xs.map(([g,n])=>n+" "+g).join(", ")); usa.push(...xs.map(([g])=>"g:"+g)); unit = P[f.plato];
    if (f.mixta.trim()) det.push("Nota: "+f.mixta.trim());
  } else if (["sope","migada"].includes(f.plato)) {
    if (!f.guisos.length) return "Elige al menos un guiso";
    det.push(f.guisos.join(" + ")); usa.push(...f.guisos.map(g=>"g:"+g)); unit = P[f.plato];
  } else if (f.plato === "ench") {
    if (!f.salsa.length) return "Elige la salsa";
    det.push(f.salsa.join(" + ")); usa.push(...f.salsa.map(x=>"s:"+x));
    if (f.forma === "orden") {
      const n = (f.huevo?1:0) + (f.cecina?1:0);
      nombre = "Orden de enchiladas (5)"; unit = [P.orden,P.ordenUno,P.ordenDos][n];
      if (f.huevo) { det.push("con huevo"); usa.push("i:Huevo"); }
      if (f.cecina) { det.push("con cecina"); usa.push("i:Cecina"); }
      if (!n) det.push("sin cecina ni huevo");
    } else {
      nombre = "Enchilada (pieza)"; unit = P.pieza;
      if (f.huevo) { det.push("con huevo"); usa.push("i:Huevo"); unit += P.piezaHuevo; }
      if (f.cecina) { det.push("con cecina"); usa.push("i:Cecina"); unit += P.piezaCecina; }
    }
    if (f.relleno === "huevo" && f.forma === "orden") { det.push("rellenas de huevo"); usa.push("i:Huevo"); unit += P.rellenaHuevo; }
    if (f.relleno === "queso") { det.push("rellenas de queso"); usa.push("i:Queso"); }
    if (f.forma === "orden" && f.mixta.trim()) det.push("Nota: "+f.mixta.trim());
  } else if (f.plato === "chil") {
    if (!f.color) return "Elige rojos o verdes";
    if (!f.huevo && !f.cecina) return "Elige huevo, cecina o ambos";
    det.push(f.color, [f.huevo&&"con huevo", f.cecina&&"con cecina"].filter(Boolean).join(" y "));
    usa.push("s:Chilaquiles "+f.color); if (f.huevo) usa.push("i:Huevo"); if (f.cecina) usa.push("i:Cecina");
    unit = f.huevo && f.cecina ? P.chilAmbos : f.cecina ? P.chilCecina : P.chilHuevo;
  } else if (f.plato === "huevos") {
    const estilo = f.estilo === "Otro" ? f.otro.trim() : f.estilo;
    if (!estilo) return "Elige o escribe cómo van los huevos";
    det.push(estilo); usa.push("i:Huevo"); if (f.estilo !== "Otro") usa.push("h:"+f.estilo); unit = P.huevos;
  } else {
    const b = menu.bebidas.find(b=>b.n===f.bebida);
    if (!b) return "Elige la bebida";
    nombre = b.n; unit = b.p; usa.push("b:"+b.n);
  }
  if (usa.some(no)) return "Algo de lo elegido ya se agotó";
  const extraP = Math.max(0, Number(f.extraP) || 0);
  if (f.extra.trim() || extraP) { det.push("Extra: " + (f.extra.trim() || "sin nombre") + (extraP ? " (+"+dinero(extraP)+" c/u)" : "")); unit += extraP; }
  return {nombre, detalle:det.join(", "), cant, unit, total:unit*cant, usa};
}

/* ---------- pantallas ---------- */
const chip = (a, v, texto, sel, agot) => `<button data-a="${a}" data-v="${esc(v)}" class="${sel&&!agot?"sel":""}" ${agot?"disabled":""}>${esc(texto)}${agot?" (agotado)":""}</button>`;
const campo = (id, valor, ph, modo="text") => `<input id="${esc(id)}" value="${esc(valor)}" placeholder="${esc(ph)}" inputmode="${modo}" autocomplete="off">`;

function vistaTomar(){
  let h = campo("mesa", mesa, "Mesa o nombre (si no, se pone número)") + `<h3>¿Quién pide?</h3><div class="fila">` +
    Array.from({length:personas},(_,i)=>chip("persona",i+1,nombres[i+1]||"Persona "+(i+1),persona===i+1)).join("") +
    `<button data-a="otraPersona">+ Otra persona</button></div>${campo("pnombre", nombres[persona]||"", "Nombre de la persona (opcional)")}<h3>¿Qué pide ${esc(nombres[persona]||"la persona "+persona)}?</h3><div class="fila">` +
    Object.entries(PLATOS).map(([k,n])=>chip("plato",k,n,f.plato===k,no(k))).join("") + `</div><div class="card">`;
  if (["gordita","bocol"].includes(f.plato))
    h += `<h3>¿Cuántas de cada guiso?</h3>` + [...menu.guisos, "Surtido", "Surtido que no pique"].map(g=>{ const n = f.porGuiso[g]||0, agot = no("g:"+g);
      return `<div class="linea"><div>${esc(g)}${agot?" (agotado)":""}</div><div class="fila"><button data-a="gmenos" data-v="${esc(g)}">−</button><span class="grande">${n}</span><button data-a="gmas" data-v="${esc(g)}" ${agot?"disabled":""}>+</button></div></div>`; }).join("") +
      `<h3>¿Alguna lleva 2 guisos?</h3><p>Cuéntala en un guiso y escribe aquí el otro.</p>${campo("mixta", f.mixta, "Ej. la de huevo lleva frijoles")}`;
  if (["sope","migada"].includes(f.plato))
    h += `<h3>Guisos (puedes elegir varios)</h3><div class="fila">${menu.guisos.map(g=>chip("guiso",g,g,f.guisos.includes(g),no("g:"+g))).join("")}</div>`;
  if (f.plato === "ench") {
    h += `<h3>${f.forma==="orden"?"Salsas (puedes elegir varias)":"Salsa"}</h3><div class="fila">${menu.salsas.map(s=>chip("salsa",s,s,f.salsa.includes(s),no("s:"+s))).join("")}</div>
      <h3>¿Orden o pieza?</h3><div class="fila">${chip("forma","orden","Orden de 5",f.forma==="orden")}${chip("forma","pieza","Por pieza",f.forma==="pieza")}</div>`;
    if (f.forma === "orden") h += `<h3>Acompañadas</h3><div class="fila">${chip("huevo","","Con huevo",f.huevo,no("i:Huevo"))}${chip("cecina","","Con cecina",f.cecina,no("i:Cecina"))}</div>`;
    else h += `<h3>Extras por pieza</h3><div class="fila">${chip("huevo","","Con huevo (+"+dinero(menu.precios.piezaHuevo)+")",f.huevo,no("i:Huevo"))}${chip("cecina","","Con cecina (+"+dinero(menu.precios.piezaCecina)+")",f.cecina,no("i:Cecina"))}</div>`;
    h += `<h3>Relleno</h3><div class="fila">${chip("relleno","","Sencillas",!f.relleno)}${chip("relleno","queso","Queso",f.relleno==="queso",no("i:Queso"))}${f.forma==="orden"?chip("relleno","huevo","Huevo (+"+dinero(menu.precios.rellenaHuevo)+")",f.relleno==="huevo",no("i:Huevo")):""}</div>`;
  }
  if (f.plato === "ench" && f.forma === "orden") h += `<h3>Nota de salsas (opcional)</h3>${campo("mixta", f.mixta, "Ej. 3 verdes y 2 huasteca")}`;
  if (f.plato === "chil")
    h += `<h3>Salsa</h3><div class="fila">${["rojos","verdes"].map(c=>chip("color",c,c,f.color===c,no("s:Chilaquiles "+c))).join("")}</div>
      <h3>Con</h3><div class="fila">${chip("huevo","","Huevo",f.huevo,no("i:Huevo"))}${chip("cecina","","Cecina",f.cecina,no("i:Cecina"))}</div>`;
  if (f.plato === "huevos") {
    h += `<h3>¿Cómo van?</h3><div class="fila">${menu.estilos.map(e=>chip("estilo",e,e,f.estilo===e,no("h:"+e)||no("i:Huevo"))).join("")}${chip("estilo","Otro","Otro (escribir)",f.estilo==="Otro",no("i:Huevo"))}</div>`;
    if (f.estilo === "Otro") h += campo("otro", f.otro, "Escribe cómo los quiere");
  }
  if (f.plato === "bebida")
    h += `<h3>¿Cuántas de cada bebida?</h3>` + menu.bebidas.map(b=>{ const n = f.porGuiso[b.n]||0, agot = no("b:"+b.n);
      return `<div class="linea"><div>${esc(b.n)} ${dinero(b.p)}${agot?" (agotado)":""}</div><div class="fila"><button data-a="gmenos" data-v="${esc(b.n)}">−</button><span class="grande">${n}</span><button data-a="gmas" data-v="${esc(b.n)}" ${agot?"disabled":""}>+</button></div></div>`; }).join("");
  if (!["gordita","bocol","bebida"].includes(f.plato)) h += `<h3>Cantidad</h3><div class="fila"><button data-a="menos">−</button><span class="grande">${f.cant}</span><button data-a="mas">+</button></div>`;
  h += `<h3>¿Dónde?</h3><div class="fila">${chip("llevar","","Comer aquí",!llevar)}${chip("llevar","si","🛍️ Para llevar",llevar)}</div>`;
  h += `<h3>Extra (opcional)</h3>${campo("extra", f.extra, "Qué extra o indicación")}${campo("extraP", f.extraP, "Costo extra por cada uno (si tiene)", "decimal")}
    <button class="pri" data-a="agregar">Agregar a ${esc(nombres[persona]||"persona "+persona)}</button></div>`;
  if (carrito.length) h += `<h2>Pedido</h2>` + porPersona(carrito, l=>`<button data-a="borrar" data-v="${carrito.indexOf(l)}">✕</button>`) +
    campo("nota", nota, "Nota para cocina (opcional)") +
    `<div id="barra"><button class="pri" data-a="enviar">Enviar a cocina · ${dinero(carrito.reduce((s,l)=>s+l.total,0))}</button></div>`;
  return h;
}
const linea = (l, boton="") => `<div class="linea"><div><b>${l.cant} × ${esc(l.nombre)}</b><div>${esc(l.detalle)}</div>${l.llevar?"<b>🛍️ PARA LLEVAR</b>":""}</div><div class="fila">${dinero(l.total)}${boton}</div></div>`;
// Junta las líneas por persona y muestra cuánto lleva cada quien.
function porPersona(items, boton=()=>""){
  const varias = items.some(l=>l.persona>1 || l.quien || (items===carrito && nombres[l.persona])), g = new Map();
  [...items].sort((a,b)=>(a.persona||1)-(b.persona||1)).forEach(l=>{ const p = l.persona||1; g.set(p, [...(g.get(p)||[]), l]); });
  return [...g].map(([p,ls])=>(varias ? `<h3>${esc(ls.find(l=>l.quien)?.quien || (items===carrito && nombres[p]) || "Persona "+p)}: ${dinero(ls.reduce((s,l)=>s+l.total,0))}</h3>` : "") + ls.map(l=>linea(l,boton(l))).join("")).join("");
}
// Sin mesa ni nombre: Pedido 1, 2, 3... empieza de nuevo cada día.
const siguientePedido = () => "Pedido " + (1 + Math.max(0, ...[...todas().values()].map(o=>Number(/^pedido (\d+)$/i.exec(o.mesa)?.[1]) || 0)));
const titulo = m => /^pedido \d+$/i.test(m) ? esc(m) : "Mesa: " + esc(m);
const hora = o => (o.creado ? o.creado.toDate() : new Date()).toLocaleTimeString("es-MX",{hour:"2-digit",minute:"2-digit"});
const lista = m => [...m.values()].sort((a,b)=>(a.creado?.seconds??9e12)-(b.creado?.seconds??9e12));
const todas = () => new Map([...hoy, ...abiertas]);

// Lo que falta por preparar; solo sale lo que se ocupa.
function resumen(os, encabezado="Por preparar"){
  const t = {};
  os.flatMap(o=>o.items).forEach(l=>{
    let k = l.usa?.[0];
    if (k === "ench") k = l.nombre.startsWith("Orden") ? "orden" : "pieza";
    t[k] = (t[k]||0) + l.cant;
  });
  const enchiladas = 5*(t.orden||0), piezas = t.pieza||0, huevos = 5*(t.huevos||0), tortillas = enchiladas + piezas + huevos;
  const filas = [["Gorditas",t.gordita],["Bocoles",t.bocol],["Sopes",t.sope],["Migadas",t.migada],
    ["Chilaquiles",t.chil],["Órdenes de huevo",t.huevos],["Tortillas",tortillas]].filter(([,n])=>n);
  if (!filas.length) return "";
  return `<div class="card resumen">${encabezado?`<h3>${encabezado}</h3>`:""}${filas.map(([x,n])=>`<div class="linea"><div>${x}</div><b class="grande">${n}</b></div>`).join("")}</div>`;
}
function vistaOrdenes(){
  const os = lista(todas()).filter(o=>o.estado==="nueva");
  return `<div class="fila"><h2>Órdenes por preparar (${os.length})</h2>${audio?"":`<button class="pri" data-a="sonido">Activar sonido</button>`}</div>` + resumen(os) + `<div class="rejilla">` +
    (os.map(o=>`<div class="card"><div class="titulo grande">${titulo(o.mesa)}</div><div class="chico">${hora(o)} · ${esc(o.mesero)}${o.porEnviar?" · por enviar":""}</div>
      ${resumen([o], "")}${porPersona(o.items)}${o.nota?`<p><b>Nota:</b> ${esc(o.nota)}</p>`:""}<p class="grande">${dinero(o.total)}</p>
      <div class="fila"><button class="pri" data-a="lista" data-v="${o.id}">Lista ✓</button>${esDuena?"":`<button data-a="cancelar" data-v="${o.id}">${quitar.includes(o.id)?"¿Seguro? Toca otra vez":"Borrar pedido"}</button>`}</div></div>`).join("") || "<p>No hay órdenes pendientes.</p>") + `</div>`;
}
function vistaCuentas(){
  const grupos = {};
  lista(abiertas).forEach(o=>(grupos[o.mesa.trim().toLowerCase()] ||= []).push(o));
  let h = `<h2>Cuentas abiertas</h2><div class="rejilla">` + (Object.entries(grupos).map(([k,os])=>{
    const total = os.reduce((s,o)=>s+o.total,0), da = Number(pagaCon[k]) || 0;
    return `<div class="card"><div class="titulo grande">${titulo(os[0].mesa)}</div>${porPersona(os.flatMap(o=>o.items))}
      <p class="grande">Total: ${dinero(total)}</p>${campo("paga:"+k, pagaCon[k]||"", "¿Con cuánto paga? (efectivo)", "decimal")}
      <p class="grande" data-cambio="${esc(k)}">${cambio(da,total)}</p>
      <div class="fila"><button class="pri" data-a="cobrar" data-v="${esc(k)}" data-p="efectivo">Cobrado en efectivo</button><button data-a="cobrar" data-v="${esc(k)}" data-p="transferencia">Por transferencia</button></div>
      <div class="fila" style="margin-top:12px"><button data-a="agregarA" data-v="${esc(k)}">+ Agregar más</button><button data-a="borrarCuenta" data-v="${esc(k)}">${quitar.includes("cta:"+k)?"¿Seguro? Toca otra vez":"Borrar cuenta"}</button></div></div>`;
  }).join("") || "<p>No hay cuentas abiertas.</p>") + `</div>`;
  if (esDuena) h += vistaCobradas();
  return h;
}
// Junta las cuentas cobradas: todo lo que se pagó junto sale en una sola.
function cuentasCobradas(){
  const g = {};
  lista(pagadas).filter(o=>o.pagada).forEach(o=>(g[o.pagoId || o.mesa.trim().toLowerCase()+"|"+o.pago] ||= []).push(o));
  return Object.entries(g).map(([k,os])=>({k, os, mesa:os[0].mesa, pago:os[0].pago, recibido:os[0].recibido, total:os.reduce((s,o)=>s+o.total,0)}));
}
const pagoCon = c => c.recibido >= c.total ? `Pagó con ${dinero(c.recibido)} · Cambio ${dinero(c.recibido-c.total)}` : "";
const fechaBonita = d => d.split("-").reverse().join("/");
function vistaCobradas(){
  const cs = cuentasCobradas();
  const suma = p => cs.filter(c=>c.pago===p).reduce((s,c)=>s+c.total,0);
  let h = `<h2>${fechaVer===dia()?"Cobrado hoy":"Cobrado el "+fechaBonita(fechaVer)}</h2>
    <input type="date" id="fecha" value="${fechaVer}" max="${dia()}">
    <div class="card">Efectivo: <b>${dinero(suma("efectivo"))}</b><br>Transferencia: <b>${dinero(suma("transferencia"))}</b><p class="grande">Total: ${dinero(suma("efectivo")+suma("transferencia"))}</p>
    <button class="pri" data-a="pdf">📄 PDF del día</button></div>`;
  h += cs.map(c=>{ const ver = viendo.has(c.k);
    return `<div class="card"><div class="linea"><div><b>${titulo(c.mesa)}</b><div class="chico">${hora(c.os[0])} · ${esc(c.pago)} · ${dinero(c.total)}</div></div><button data-a="ver" data-v="${esc(c.k)}">${ver?"Cerrar":"Ver"}</button></div>`+
      (ver ? porPersona(c.os.flatMap(o=>o.items)) + c.os.filter(o=>o.nota).map(o=>`<p><b>Nota:</b> ${esc(o.nota)}</p>`).join("") +
        `<p class="grande">Total: ${dinero(c.total)}</p><p>Pago: ${esc(c.pago)}${pagoCon(c)?"<br>"+pagoCon(c):""}</p>` +
        c.os.map((o,i)=>`<button data-a="cancelar" data-v="${o.id}">${quitar.includes(o.id)?"¿Seguro? Toca otra vez":c.os.length>1?"Borrar envío "+(i+1)+" ("+dinero(o.total)+")":"Borrar"}</button>`).join(" ") : "") + `</div>`;
  }).join("");
  return h + (cs.length ? "" : "<p>No hay cuentas cobradas en esta fecha.</p>");
}
function hacerPDF(){
  if (!window.jspdf) return aviso("No cargó el creador de PDF. Revisa el internet y abre de nuevo.");
  const doc = new jspdf.jsPDF({unit:"mm", format:"letter"});
  const limpio = t => String(t ?? "").replace(/[^\x20-\xFF]/g,"").trim();
  let y = 18;
  const renglon = (t, precio="", {tam=11, negrita=false}={}) => {
    doc.setFont("helvetica", negrita?"bold":"normal").setFontSize(tam);
    doc.splitTextToSize(limpio(t), 155).forEach((x,i)=>{
      if (y > 265) { doc.addPage(); y = 18; }
      doc.text(x, 15, y); if (!i && precio) doc.text(precio, 200, y, {align:"right"});
      y += tam*0.5;
    });
  };
  const productos = os => os.flatMap(o=>o.items).forEach(l=>
    renglon(`${l.cant} × ${l.nombre}${l.detalle?": "+l.detalle:""}${l.llevar?" (para llevar)":""}${l.quien?" - "+l.quien:""}`, dinero(l.total)));
  const cs = cuentasCobradas(), suma = p => cs.filter(c=>c.pago===p).reduce((s,c)=>s+c.total,0);
  renglon("Flor Huasteca", "", {tam:18, negrita:true}); renglon("Ventas del " + fechaBonita(fechaVer), "", {tam:13}); y += 4;
  cs.forEach(c=>{
    renglon(`${/^pedido \d+$/i.test(c.mesa)?c.mesa:"Mesa: "+c.mesa} · ${hora(c.os[0])} · ${c.pago}`, "", {negrita:true});
    productos(c.os); renglon("Total de la cuenta", dinero(c.total), {negrita:true});
    if (pagoCon(c)) renglon(pagoCon(c));
    y += 4;
  });
  renglon("Cuentas cobradas: " + cs.length, "", {tam:12});
  renglon("Efectivo", dinero(suma("efectivo")), {tam:12}); renglon("Transferencia", dinero(suma("transferencia")), {tam:12});
  renglon("TOTAL VENDIDO", dinero(suma("efectivo")+suma("transferencia")), {tam:14, negrita:true});
  const sin = lista(abiertas).filter(o=>o.dia===fechaVer);
  if (sin.length) {
    y += 6; renglon("Pedidos sin cobrar (no suman al total)", "", {tam:13, negrita:true});
    sin.forEach(o=>{ renglon(`${o.mesa} · ${hora(o)}`, dinero(o.total), {negrita:true}); productos([o]); });
  }
  const nombre = `ventas-${fechaVer}.pdf`, archivo = new File([doc.output("blob")], nombre, {type:"application/pdf"});
  if (navigator.canShare?.({files:[archivo]})) navigator.share({files:[archivo]}).catch(e=>{ if (e.name !== "AbortError") doc.save(nombre); });
  else doc.save(nombre);
}
function verPagadas(){
  bajaPagadas?.(); pagadas = new Map(); viendo = new Set();
  if (!esDuena) return;
  bajaPagadas = db.collection("ordenes").where("diaPago","==",fechaVer).onSnapshot(s=>{
    pagadas = new Map(s.docs.map(d=>[d.id,{id:d.id,...d.data()}])); if (tab === "cuentas") render();
  }, e => aviso("No se pueden leer los datos: " + e.message));
}
const cambio = (da,total) => !da ? "" : da >= total ? "Cambio: "+dinero(da-total) : "Faltan: "+dinero(total-da);

const GRUPOS = () => [
  ["Platillos", Object.entries(PLATOS).map(([k,n])=>[k,n])],
  ["Guisos", menu.guisos.map(g=>["g:"+g,g])],
  ["Salsas", [...menu.salsas.map(s=>["s:"+s,s]), ["s:Chilaquiles rojos","Chilaquiles rojos"], ["s:Chilaquiles verdes","Chilaquiles verdes"]]],
  ["Huevo, cecina y queso", ["Huevo","Cecina","Queso"].map(n=>["i:"+n,n])],
  ["Huevos al gusto", menu.estilos.map(e=>["h:"+e,e])],
  ["Bebidas", menu.bebidas.map(b=>["b:"+b.n,b.n])]
];
function vistaHay(){
  return `<p>Toca algo para marcarlo <b>agotado</b> o volverlo a activar. Verde = sí hay.</p>` + GRUPOS().map(([t,xs],i)=>
    `<h2>${t}</h2><div class="fila"><button data-a="todo" data-v="${i}" data-p="si">Todo disponible</button><button data-a="todo" data-v="${i}" data-p="no">Todo agotado</button></div><div class="card fila">` +
    xs.map(([k,n])=>`<button data-a="hay" data-v="${esc(k)}" class="${no(k)?"":"sel"}">${esc(n)}${no(k)?": AGOTADO":""}</button>`).join("") + `</div>`).join("");
}
function vistaPrecios(){
  const fila = (t,id,p) => `<div class="linea"><div>${esc(t)}</div><div style="width:110px">${campo(id,p,"Precio","decimal")}</div></div>`;
  return `<h2>Precios de comida</h2>${Object.entries(ETIQUETAS).map(([k,t])=>fila(t,"p:"+k,menu.precios[k])).join("")}
    <h2>Bebidas</h2>${menu.bebidas.map((b,i)=>fila(b.n,"pb:"+i,b.p)).join("")}
    <p><button class="pri" data-a="guardarPrecios">Guardar precios</button></p>
    <h2>Agregar al menú</h2><div class="card">${campo("nuevoN","","Nombre")}${campo("nuevoP","","Precio (solo bebidas)","decimal")}
    <div class="fila">${[["guisos","Como guiso"],["salsas","Como salsa"],["estilos","Como huevos"],["bebidas","Como bebida"]].map(([v,t])=>`<button data-a="nuevo" data-v="${v}">${t}</button>`).join("")}</div></div>`;
}

function render(forzar){
  if (!user) return;
  if (!forzar && document.activeElement?.tagName === "INPUT") { pendiente = true; return; }
  pendiente = false;
  const tabs = [["tomar","Tomar pedido"],["ordenes","Órdenes"],["cuentas","Cuentas"]].concat(esDuena?[["hay","Disponibilidad"],["precios","Precios"]]:[]);
  if (!esDuena && tab === "ordenes") tab = "tomar";
  const y = scrollY;
  $("#app").innerHTML = `<header><b>🌺 Flor Huasteca</b><button data-a="salir">Salir</button></header><nav>` +
    tabs.filter(([k])=>esDuena||k!=="ordenes").map(([k,t])=>`<button data-a="tab" data-v="${k}" class="${tab===k?"sel":""}">${t}</button>`).join("") +
    `</nav><main>${({tomar:vistaTomar,ordenes:vistaOrdenes,cuentas:vistaCuentas,hay:vistaHay,precios:vistaPrecios})[tab]()}</main>`;
  scrollTo(0,y);
}
function vistaEntrar(){
  $("#app").innerHTML = `<header><b>🌺 Flor Huasteca</b></header><main style="max-width:420px"><h2>Entrar</h2>
    <form id="entrar"><input type="email" name="c" placeholder="Correo" required><input type="password" name="p" placeholder="Contraseña" required>
    <button class="pri" style="width:100%">Entrar</button></form></main>`;
  $("#entrar").onsubmit = e => { e.preventDefault(); const t = e.target;
    auth.signInWithEmailAndPassword(t.c.value.trim(), t.p.value).catch(()=>aviso("No pude entrar. Revisa correo, contraseña e internet.")); };
}

/* ---------- acciones ---------- */
const ref = () => db.doc("config/menu");
const guardarMenu = () => ref().set(menu).then(()=>aviso("Guardado")).catch(falla);
document.addEventListener("click", ev => {
  const b = ev.target.closest("[data-a]"); if (!b) return;
  const a = b.dataset.a, v = b.dataset.v;
  if (a === "salir") return auth.signOut();
  if (a === "tab") { tab = v; quitar = []; }
  else if (a === "agregarA") {
    const os = lista(abiertas).filter(o=>o.mesa.trim().toLowerCase()===v);
    if (!os.length) return;
    if (carrito.length && mesa.trim().toLowerCase() !== v) return aviso("Primero envía o vacía el pedido que estás tomando.");
    mesa = os[0].mesa; personas = Math.max(personas, ...os.flatMap(o=>o.items.map(l=>l.persona||1)));
    os.forEach(o=>o.items.forEach(l=>{ if (l.quien) nombres[l.persona||1] = l.quien; })); persona = 1; tab = "tomar"; render(true); scrollTo(0,0); return aviso("Agrega lo nuevo y envíalo a cocina");
  }
  else if (a === "borrarCuenta") {
    if (!quitar.includes("cta:"+v)) quitar.push("cta:"+v);
    else {
      const lote = db.batch();
      lista(abiertas).filter(o=>o.mesa.trim().toLowerCase()===v).forEach(o=>lote.delete(db.doc("ordenes/"+o.id)));
      lote.commit().catch(falla); quitar = quitar.filter(x=>x!=="cta:"+v); delete pagaCon[v]; aviso("Cuenta borrada");
    }
  }
  else if (a === "llevar") llevar = v === "si";
  else if (a === "plato") f = nuevoForm(v);
  else if (a === "persona") persona = Number(v);
  else if (a === "otraPersona") persona = ++personas;
  else if (a === "salsa") f.salsa = f.forma !== "orden" ? [v] : f.salsa.includes(v) ? f.salsa.filter(x=>x!==v) : [...f.salsa, v];
  else if (a === "gmas" || a === "gmenos") f.porGuiso[v] = Math.max(0, (f.porGuiso[v]||0) + (a === "gmas" ? 1 : -1));
  else if (a === "guiso") f.guisos = f.guisos.includes(v) ? f.guisos.filter(x=>x!==v) : [...f.guisos, v];
  else if (["relleno","color","estilo","bebida"].includes(a)) f[a] = v;
  else if (a === "forma") { f.forma = v; f.salsa = []; f.mixta = ""; f.huevo = f.cecina = false; f.relleno = ""; }
  else if (a === "huevo" || a === "cecina") f[a] = !f[a];
  else if (a === "menos") f.cant = Math.max(1, f.cant-1);
  else if (a === "mas") f.cant++;
  else if (a === "agregar") {
    // Las bebidas pueden ser varias a la vez: cada una es su propia línea.
    const forms = f.plato !== "bebida" ? [f] : Object.entries(f.porGuiso).filter(([,n])=>n>0).map(([bebida,cant])=>({...f, bebida, cant}));
    if (!forms.length) return aviso("Pon cuántas de cada bebida con +");
    const ls = forms.map(armarLinea), mal = ls.find(l=>typeof l === "string"); if (mal) return aviso(mal);
    ls.forEach(l=>carrito.push({...l, persona, llevar})); llevar = false; f = nuevoForm(f.plato); aviso("Agregado");
  }
  else if (a === "borrar") carrito.splice(v,1);
  else if (a === "enviar") {
    const mala = carrito.find(l=>l.usa.some(no));
    if (mala) return aviso("Ya se agotó algo de: " + mala.nombre + " (" + mala.detalle + "). Quítalo.");
    const quien = mesa.trim() || siguientePedido();
    db.collection("ordenes").add({mesa:quien, nota:nota.trim(), items:carrito.map(l=>({...l, quien:(nombres[l.persona]||"").trim()})), total:carrito.reduce((s,l)=>s+l.total,0),
      mesero:user.email.split("@")[0], estado:"nueva", pagada:false, pago:null, dia:dia(), diaPago:null,
      creado:firebase.firestore.FieldValue.serverTimestamp()}).catch(falla);
    carrito = []; mesa = nota = ""; persona = personas = 1; nombres = {}; aviso((navigator.onLine ? "Enviado a cocina: " : "Se enviará al volver el internet: ") + quien);
  }
  else if (a === "ver") viendo.has(v) ? viendo.delete(v) : viendo.add(v);
  else if (a === "pdf") return hacerPDF();
  else if (a === "sonido") { audio = new AudioContext(); audio.resume(); pitar(); despierta(); }
  else if (a === "lista") db.doc("ordenes/"+v).update({estado:"lista"}).catch(falla);
  else if (a === "cancelar") {
    if (quitar.includes(v)) db.doc("ordenes/"+v).delete().catch(falla); else quitar.push(v);
  }
  else if (a === "cobrar") {
    const lote = db.batch(), pagoId = v+"|"+Date.now(), recibido = b.dataset.p === "efectivo" ? Number(pagaCon[v]) || null : null;
    lista(abiertas).filter(o=>o.mesa.trim().toLowerCase()===v).forEach(o=>lote.update(db.doc("ordenes/"+o.id),{pagada:true,pago:b.dataset.p,diaPago:dia(),pagoId,recibido}));
    lote.commit().catch(falla); delete pagaCon[v]; aviso("Cuenta cobrada");
  }
  else if (a === "hay") ref().set({agotado:{[v]:!no(v)}},{merge:true}).catch(falla);
  else if (a === "todo") {
    const agot = {...menu.agotado};
    GRUPOS()[v][1].forEach(([k])=>agot[k] = b.dataset.p === "no");
    ref().set({agotado:agot},{merge:true}).catch(falla);
  }
  else if (a === "guardarPrecios") {
    const campos = [...document.querySelectorAll('input[id^="p:"],input[id^="pb:"]')];
    if (campos.some(i=>i.value.trim()==="" || !(Number(i.value)>=0))) return aviso("Revisa los precios: solo números");
    campos.forEach(i=>{ const [t,k] = i.id.split(":"); if (t==="p") menu.precios[k] = Number(i.value); else menu.bebidas[k].p = Number(i.value); });
    guardarMenu();
  }
  else if (a === "nuevo") {
    const n = $("#nuevoN").value.trim(), p = Number($("#nuevoP").value);
    if (!n) return aviso("Escribe el nombre");
    if (v === "bebidas" && !(p > 0)) return aviso("Escribe el precio de la bebida");
    if (menu[v].some(x=>(x.n||x)===n)) return aviso("Ya está en el menú");
    menu[v].push(v === "bebidas" ? {n,p} : n); guardarMenu();
  }
  render(true);
});
document.addEventListener("input", ev => {
  const {id, value} = ev.target;
  if (id === "pnombre") nombres[persona] = value; else if (id === "mesa") mesa = value; else if (id === "nota") nota = value;
  else if (["extra","extraP","otro","mixta"].includes(id)) f[id] = value;
  else if (id.startsWith("paga:")) {
    const k = id.slice(5); pagaCon[k] = value;
    const total = lista(abiertas).filter(o=>o.mesa.trim().toLowerCase()===k).reduce((s,o)=>s+o.total,0);
    ev.target.parentElement.querySelector("[data-cambio]").textContent = cambio(Number(value),total);
  }
});
document.addEventListener("change", ev => {
  if (ev.target.id === "fecha") { fechaVer = ev.target.value || dia(); verPagadas(); ev.target.blur(); render(true); }
});
document.addEventListener("focusout", () => setTimeout(()=>{ if (pendiente) render(); }, 300));

function pitar(){
  if (!audio) return;
  [0,.3,.6].forEach(t=>{ const o=audio.createOscillator(), g=audio.createGain(); o.frequency.value=880; g.gain.value=.4;
    o.connect(g).connect(audio.destination); o.start(audio.currentTime+t); o.stop(audio.currentTime+t+.18); });
}
function despierta(){ if (esDuena) navigator.wakeLock?.request("screen").catch(()=>{}); }
document.addEventListener("visibilitychange", ()=>{ if (!document.hidden && user) { despierta(); if (diaEscuchado !== dia()) escuchar(); } });

/* ---------- datos en vivo ---------- */
let bajas = [], diaEscuchado = "";
function escuchar(){
  bajas.forEach(x=>x()); diaEscuchado = dia(); vistas = null; fechaVer = diaEscuchado; verPagadas();
  const leer = s => new Map(s.docs.map(d=>[d.id,{id:d.id,...d.data(),porEnviar:d.metadata.hasPendingWrites}]));
  const error = e => aviso("No se pueden leer los datos: " + e.message);
  bajas = [
    ref().onSnapshot(s=>{
      if (s.exists) menu = {...INICIAL, ...s.data(), precios:{...INICIAL.precios, ...s.data().precios}};
      else if (esDuena && !s.metadata.fromCache) ref().set(INICIAL).catch(falla);
      // Corrige el nombre que quedó guardado con falta de ortografía.
      menu.salsas = menu.salsas.map(x=>x==="Enchirizadas"?"Enchorizadas":x);
      if (menu.agotado?.["s:Enchirizadas"] !== undefined) menu.agotado["s:Enchorizadas"] ??= menu.agotado["s:Enchirizadas"];
      render();
    }, error),
    db.collection("ordenes").where("pagada","==",false).onSnapshot({includeMetadataChanges:true}, s=>{
      abiertas = leer(s);
      const nuevas = [...abiertas.values()].filter(o=>o.estado==="nueva").map(o=>o.id);
      if (esDuena && vistas && nuevas.some(id=>!vistas.has(id))) pitar();
      vistas = new Set([...(vistas||[]), ...nuevas]);
      if (tab === "ordenes" || tab === "cuentas") render();
    }, error),
    db.collection("ordenes").where("dia","==",diaEscuchado).onSnapshot(s=>{ hoy = leer(s); if (tab === "ordenes" || tab === "cuentas") render(); }, error)
  ];
}
auth.onAuthStateChanged(async u => {
  bajas.forEach(x=>x()); bajas = []; bajaPagadas?.(); bajaPagadas = null; pagadas = new Map(); user = u; carrito = []; persona = personas = 1; nombres = {}; abiertas = new Map(); hoy = new Map();
  if (!u) return vistaEntrar();
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(u.email.toLowerCase()));
  esDuena = [...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,"0")).join("") === DUENA;
  tab = esDuena ? "ordenes" : "tomar";
  render(true); escuchar(); despierta();
});
addEventListener("online", ()=>$("#red").style.display="none");
addEventListener("offline", ()=>$("#red").style.display="block");
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
