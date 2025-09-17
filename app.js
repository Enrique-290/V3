
// ====== Storage ======
const DB = { get:(k,fb)=>{try{return JSON.parse(localStorage.getItem(k))??fb}catch{return fb}}, set:(k,v)=>localStorage.setItem(k,JSON.stringify(v)) };

// ====== Estado ======
const state = {
  productos: DB.get('productos', []),
  servicios: DB.get('servicios', [
    {clave:'VIS', nombre:'Visita', tipo:'visita', duracion_dias:1, precio:50},
    {clave:'SEM', nombre:'Semana', tipo:'semana', duracion_dias:7, precio:150},
    {clave:'MES', nombre:'Mensualidad', tipo:'mes', duracion_dias:30, precio:300},
    {clave:'S6M', nombre:'6 Meses', tipo:'6m', duracion_dias:180, precio:1500},
    {clave:'ANU', nombre:'Anualidad', tipo:'12m', duracion_dias:365, precio:2500},
    {clave:'VIP', nombre:'VIP', tipo:'otro', duracion_dias:90, precio:900}
  ]),
  clientes: DB.get('clientes', []),
  ventas: DB.get('ventas', []),
  compras: DB.get('compras', []),
  caja: DB.get('caja', {abierta:false, apertura:0, movimientos:[]}),
  config: DB.get('config', {negocio:'Dinamita Gym', sucursal_id:'', direccion:'', telefono:'', whatsapp:'', iva_pct:0, folio_prefix:'DG-2025-', logo_url:'', ticket_ancho_mm:58, pie:'Gracias por su compra 💥', pin_admin:'1234', pin_cajero:'0000'}),
  carrito: [], pagos: [], rol: DB.get('rol','cajero')
};

// ====== Login ======
const overlay = document.getElementById('loginOverlay');
document.getElementById('rolBadge').textContent = 'Rol: '+state.rol;
if(!DB.get('auth_ok', false)){ overlay.classList.add('show'); }
document.getElementById('btnLogin').onclick = ()=>{
  const rol = document.getElementById('loginRol').value;
  const pin = document.getElementById('loginPin').value;
  if((rol==='admin' && pin===state.config.pin_admin) || (rol==='cajero' && pin===state.config.pin_cajero)){
    state.rol = rol; DB.set('rol', rol); DB.set('auth_ok', true); overlay.classList.remove('show');
    document.getElementById('rolBadge').textContent = 'Rol: '+state.rol;
  }else alert('PIN incorrecto');
};
document.getElementById('btnResetPin').onclick = ()=>{ state.config.pin_admin='1234'; state.config.pin_cajero='0000'; DB.set('config',state.config); DB.set('auth_ok',false); alert('PIN restablecido'); };

// ====== Sidebar ======
const sidebar = document.getElementById('sidebar');
document.getElementById('collapseBtn').onclick = ()=>{ sidebar.classList.toggle('collapsed'); };
document.getElementById('btnSidebar').onclick = ()=>{ sidebar.classList.toggle('show'); };

// ====== Router ======
const view = document.getElementById('view');
const routes = {
  '/ventas': renderVentasView,
  '/productos': renderProductosView,
  '/servicios': renderServiciosView,
  '/compras': renderComprasView,
  '/clientes': renderClientesView,
  '/reportes': renderReportesView,
  '/config': renderConfigView
};
function router(){ const r = location.hash.replace('#','') || '/ventas'; const fn = routes[r] || renderVentasView; view.innerHTML=''; fn(view); sidebar.classList.remove('show'); }
window.addEventListener('hashchange', router); router();

// ====== Utils ======
function el(tag, attrs={}, html=''){ const e=document.createElement(tag); Object.entries(attrs).forEach(([k,v])=> e.setAttribute(k,v)); e.innerHTML=html; return e; }
function input(name, placeholder, type='text', extra=''){ return `<input name="${name}" placeholder="${placeholder}" ${extra} ${type?`type="${type}"`:''} />`; }
function exportCSV(filename, data){ const text='data:text/csv;charset=utf-8,'+toCSV(data); const a=document.createElement('a'); a.href=encodeURI(text); a.download=filename; document.body.appendChild(a); a.click(); a.remove(); }
function toCSV(arr){ if(!arr||!arr.length) return ''; const cols=Object.keys(arr[0]); const rows=arr.map(o=> cols.map(c=> JSON.stringify(o[c]??'')).join(',')); return cols.join(',')+'\\n'+rows.join('\\n'); }
function importCSV(file, key){
  const reader=new FileReader(); reader.onload=()=>{ const text=reader.result.trim(); const [head,...lines]=text.split(/\\r?\\n/); const cols=head.split(','); const arr = lines.map(line=>{ const vals=line.split(','); const o={}; cols.forEach((c,i)=> o[c]=JSON.parse(vals[i]||'\"\"')); return o; }); state[key]=arr; DB.set(key, state[key]); alert('Importado '+arr.length+' en '+key); };
  reader.readAsText(file);
}
function downloadJSON(filename, obj){ const a=document.createElement('a'); a.href='data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(obj)); a.download=filename; a.click(); }
function restoreJSON(file){
  const reader=new FileReader(); reader.onload=()=>{ const o=JSON.parse(reader.result); ['productos','servicios','clientes','ventas','compras','caja','config'].forEach(k=>{ if(o[k]) state[k]=o[k]; DB.set(k,state[k]); }); alert('Restaurado'); location.hash='#/ventas'; };
  reader.readAsText(file);
}

// ====== Ventas ======
function renderVentasView(root){
  const wrap = el('div',{class:'panel'});
  wrap.innerHTML = `
    <h2>Ventas</h2>
    <div class="row"><select id="clienteVenta"></select><a href="#/clientes" class="ghost">+ Cliente</a></div>
    <div class="row"><input id="buscador" placeholder="Buscar por nombre, SKU o clave..." /><input id="barcode" placeholder="Escáner (Enter)" /></div>
    <div id="resultados" class="grid"></div>
    <div class="panel">
      <h3>Carrito</h3>
      <table id="carritoTabla"><thead><tr><th>Clave</th><th>Concepto</th><th>Cant</th><th>Precio</th><th>Sub</th><th></th></tr></thead><tbody></tbody></table>
      <div class="row">
        <div><b>Pagos</b></div>
        <select id="metodoPago"><option>Efectivo</option><option>Tarjeta</option><option>Transferencia</option><option>Otro</option></select>
        <input id="montoPago" type="number" step="0.01" placeholder="Monto" />
        <button id="agregarPago">Agregar pago</button>
        <div id="listaPagos"></div>
      </div>
      <div class="totales">
        <div>Subtotal: $<span id="subtotal">0.00</span></div>
        <div>IVA (<span id="ivaPctLabel">0</span>%): $<span id="iva">0.00</span></div>
        <div class="total">TOTAL: $<span id="total">0.00</span></div>
        <div class="total">Pagado: $<span id="pagado">0.00</span></div>
        <div class="total">Cambio: $<span id="cambio">0.00</span></div>
      </div>
    </div>
    <div class="paybar"><button id="btnCobrar">Cobrar (F2)</button><button id="btnCancelar">Cancelar</button></div>
  `;
  root.appendChild(wrap);

  const sel = wrap.querySelector('#clienteVenta'); sel.innerHTML = '<option value="">Sin cliente</option>'+state.clientes.map(c=>`<option value="${c.id}">${c.nombre}</option>`).join('');

  const resultados = wrap.querySelector('#resultados');
  function filtrar(q){
    q=(q||'').toLowerCase();
    const p = state.productos.filter(x=>(x.nombre+x.sku).toLowerCase().includes(q)).map(x=>({clave:x.sku,nombre:x.nombre,precio:+x.precio,type:'producto'}));
    const s = state.servicios.filter(x=>(x.nombre+x.clave).toLowerCase().includes(q)).map(x=>({clave:x.clave,nombre:x.nombre,precio:+x.precio,type:'servicio'}));
    return [...s,...p];
  }
  function renderRes(list){
    resultados.innerHTML='';
    list.forEach(it=>{
      const d=el('div',{class:'card'});
      d.innerHTML=`<h4>${it.nombre}</h4><div>${it.type==='producto'?'SKU':'Clave'}: ${it.clave}</div><div>$${it.precio.toFixed(2)} • ${it.type}</div><button>Agregar</button>`;
      d.querySelector('button').onclick=()=>addCarrito(it.clave,1,it.type);
      resultados.appendChild(d);
    });
  }
  renderRes(filtrar(''));
  wrap.querySelector('#buscador').oninput = e=> renderRes(filtrar(e.target.value));
  wrap.querySelector('#barcode').addEventListener('keydown', e=>{ if(e.key==='Enter'){ addCarrito(e.target.value.trim(),1,'producto'); e.target.value=''; } });

  const body = wrap.querySelector('#carritoTabla tbody');
  function renderCart(){
    body.innerHTML='';
    state.carrito.forEach((i,idx)=>{
      const sub=i.cant*i.precio; const tr=el('tr',{},`
        <td>${i.clave}</td><td>${i.nombre} ${i.type==='servicio'?'(servicio)':''}</td>
        <td><input type="number" min="1" value="${i.cant}" data-idx="${idx}" class="cant"/></td>
        <td>$${i.precio.toFixed(2)}</td><td>$${sub.toFixed(2)}</td>
        <td><button data-del="${idx}">✖</button></td>`);
      body.appendChild(tr);
    });
    body.querySelectorAll('.cant').forEach(inp=> inp.onchange=()=>{ state.carrito[inp.dataset.idx].cant=+inp.value; calcTot(); });
    body.querySelectorAll('button[data-del]').forEach(b=> b.onclick=()=>{ state.carrito.splice(+b.dataset.del,1); calcTot(); });
    calcTot();
  }
  function addCarrito(clave,cant,type){
    let item = state.carrito.find(i=>i.clave===clave && i.type===type);
    if(!item){
      if(type==='producto'){ const p=state.productos.find(x=>x.sku===clave); if(!p) return alert('SKU no encontrado'); item={clave,nombre:p.nombre,precio:+p.precio,cant:0,type}; }
      else { const s=state.servicios.find(x=>x.clave===clave); if(!s) return alert('Servicio no encontrado'); item={clave,nombre:s.nombre,precio:+s.precio,cant:0,type,duracion_dias:s.duracion_dias||null}; }
      state.carrito.push(item);
    }
    item.cant += +cant||1; renderCart();
  }
  function calcTot(){
    const subtotal = state.carrito.reduce((a,i)=>a+i.cant*i.precio,0);
    const iva = subtotal * (+(state.config.iva_pct||0)/100);
    const total = subtotal + iva;
    const pagado = state.pagos.reduce((a,p)=>a+(+p.monto||0),0);
    const cambio = Math.max(0, pagado-total);
    wrap.querySelector('#ivaPctLabel').textContent = +(state.config.iva_pct||0);
    wrap.querySelector('#subtotal').textContent=subtotal.toFixed(2);
    wrap.querySelector('#iva').textContent=iva.toFixed(2);
    wrap.querySelector('#total').textContent=total.toFixed(2);
    wrap.querySelector('#pagado').textContent=pagado.toFixed(2);
    wrap.querySelector('#cambio').textContent=cambio.toFixed(2);
    return {subtotal,iva,total,pagado,cambio};
  }
  const listaPagos = wrap.querySelector('#listaPagos');
  function renderPagos(){ listaPagos.innerHTML = state.pagos.map((p,i)=>`<span class="badge">${p.metodo}: $${(+p.monto).toFixed(2)} <a data-rm="${i}" href="#">x</a></span>`).join(' ');
    listaPagos.querySelectorAll('a[data-rm]').forEach(a=> a.onclick=(e)=>{ e.preventDefault(); state.pagos.splice(+a.dataset.rm,1); renderPagos(); calcTot(); }); }
  renderPagos();
  wrap.querySelector('#agregarPago').onclick = ()=>{ const m=wrap.querySelector('#metodoPago').value; const monto=+wrap.querySelector('#montoPago').value; if(!monto) return; state.pagos.push({metodo:m,monto}); renderPagos(); calcTot(); wrap.querySelector('#montoPago').value=''; };

  wrap.querySelector('#btnCobrar').onclick = ()=>{
    if(state.carrito.length===0) return alert('Carrito vacío');
    const t=calcTot(); if(t.pagado+0.0001<t.total) return alert('Pagos insuficientes');
    state.carrito.forEach(i=>{ if(i.type==='producto'){ const p=state.productos.find(x=>x.sku===i.clave); if(p) p.stock -= i.cant; }}); DB.set('productos',state.productos);
    const folio=(state.config.folio_prefix||'V')+Date.now();
    const venta={folio, fecha:new Date().toISOString(), sucursal: state.config.sucursal_id||'', cliente: wrap.querySelector('#clienteVenta').value||'', pagos:state.pagos, ...t,
      items: state.carrito.map(i=>({clave:i.clave,nombre:i.nombre,cant:i.cant,precio:i.precio,type:i.type,dias:i.duracion_dias||null}))};
    state.ventas.push(venta); DB.set('ventas',state.ventas);
    if(venta.cliente){ const cli=state.clientes.find(c=>c.id===venta.cliente); if(cli){ const hoy=new Date(); venta.items.filter(it=>it.type==='servicio'&&it.dias).forEach(it=>{ const fin=new Date(hoy); fin.setDate(fin.getDate()+(it.dias*it.cant)); cli.membresia={nombre:it.nombre,inicio:hoy.toISOString(),fin:fin.toISOString()}; }); DB.set('clientes',state.clientes);}}
    if(state.caja.abierta){ venta.pagos.forEach(p=> state.caja.movimientos.push({tipo:'Venta '+p.metodo, monto:+p.monto, fecha:new Date().toISOString(), nota:venta.folio})); DB.set('caja',state.caja); }
    state._ultimo_venta=venta; DB.set('_ultimo_venta',venta);
    state.carrito=[]; state.pagos=[];
    imprimirTicket(venta, true);
    router();
  };
  wrap.querySelector('#btnCancelar').onclick = ()=>{ state.carrito=[]; state.pagos=[]; router(); };
}

// ====== Productos ======
function renderProductosView(root){
  const wrap=el('div',{class:'panel'});
  wrap.innerHTML = `
    <h2>Productos</h2>
    <form id="formProducto" class="grid-form">
      ${input('sku','SKU')} ${input('nombre','Nombre')}
      ${input('costo','Costo','number','step="0.01"')} ${input('precio','Precio','number','step="0.01"')}
      ${input('stock','Stock','number','step="1"')} <button>Guardar / Actualizar</button>
    </form>
    <div class="row"><input id="buscarProductos" placeholder="Buscar..." /><button id="exportProductos">Exportar CSV</button><label class="filebtn">Importar CSV<input type="file" id="importProductos" accept=".csv"></label></div>
    <table id="tablaProductos"><thead><tr><th>SKU</th><th>Nombre</th><th>Costo</th><th>Precio</th><th>Stock</th><th></th></tr></thead><tbody></tbody></table>`;
  root.appendChild(wrap);
  const body = wrap.querySelector('#tablaProductos tbody');
  function render(){
    const q=(wrap.querySelector('#buscarProductos').value||'').toLowerCase();
    const list=state.productos.filter(p=>(p.nombre+p.sku).toLowerCase().includes(q));
    body.innerHTML=''; list.forEach(p=>{
      const tr=el('tr',{},`<td>${p.sku}</td><td>${p.nombre}</td><td>$${(+p.costo).toFixed(2)}</td><td>$${(+p.precio).toFixed(2)}</td><td>${(+p.stock)}</td>
      <td><button data-e="${p.sku}">Editar</button> <button data-b="${p.sku}">Borrar</button></td>`);
      body.appendChild(tr);
    });
    body.querySelectorAll('button[data-e]').forEach(b=> b.onclick=()=>{ const p=state.productos.find(x=>x.sku===b.dataset.e); ['sku','nombre','costo','precio','stock'].forEach(k=> wrap.querySelector('#formProducto')[k].value=p[k]); });
    body.querySelectorAll('button[data-b]').forEach(b=> b.onclick=()=>{ const i=state.productos.findIndex(x=>x.sku===b.dataset.b); if(i>=0){ state.productos.splice(i,1); DB.set('productos',state.productos); render(); } });
  }
  wrap.querySelector('#buscarProductos').oninput=render;
  wrap.querySelector('#formProducto').onsubmit=(e)=>{ e.preventDefault(); const fd=new FormData(e.target); const d=Object.fromEntries(fd.entries()); d.costo=+d.costo; d.precio=+d.precio; d.stock=+d.stock; const ix=state.productos.findIndex(p=>p.sku===d.sku); if(ix>=0) state.productos[ix]=Object.assign(state.productos[ix],d); else state.productos.push(d); DB.set('productos',state.productos); e.target.reset(); render(); };
  wrap.querySelector('#exportProductos').onclick=()=> exportCSV('productos.csv', state.productos);
  wrap.querySelector('#importProductos').onchange=e=> importCSV(e.target.files[0], 'productos');
  render();
}

// ====== Servicios ======
function renderServiciosView(root){
  const wrap=el('div',{class:'panel'});
  wrap.innerHTML = `
    <h2>Servicios (Membresías)</h2>
    <form id="formServicio" class="grid-form">
      ${input('clave','Clave')} ${input('nombre','Nombre')}
      <select name="tipo"><option value="visita">Visita</option><option value="semana">Semana</option><option value="mes">Mensualidad</option><option value="6m">6 meses</option><option value="12m">Anualidad</option><option value="otro">Otro</option></select>
      ${input('duracion_dias','Duración (días)','number')} ${input('precio','Precio','number','step="0.01"')}
      <button>Guardar / Actualizar</button>
    </form>
    <div class="row"><input id="buscarServicios" placeholder="Buscar..." /><button id="exportServicios">Exportar CSV</button><label class="filebtn">Importar CSV<input type="file" id="importServicios" accept=".csv"></label></div>
    <table id="tablaServicios"><thead><tr><th>Clave</th><th>Nombre</th><th>Tipo</th><th>Días</th><th>Precio</th><th></th></tr></thead><tbody></tbody></table>`;
  root.appendChild(wrap);
  const body=wrap.querySelector('#tablaServicios tbody');
  function render(){
    const q=(wrap.querySelector('#buscarServicios').value||'').toLowerCase();
    const list=state.servicios.filter(s=>(s.nombre+s.clave+s.tipo).toLowerCase().includes(q));
    body.innerHTML=''; list.forEach(s=>{
      const tr=el('tr',{},`<td>${s.clave}</td><td>${s.nombre}</td><td>${s.tipo}</td><td>${s.duracion_dias??''}</td><td>$${(+s.precio).toFixed(2)}</td>
      <td><button data-e="${s.clave}">Editar</button> <button data-b="${s.clave}">Borrar</button></td>`);
      body.appendChild(tr);
    });
    body.querySelectorAll('button[data-e]').forEach(b=> b.onclick=()=>{ const s=state.servicios.find(x=>x.clave===b.dataset.e); ['clave','nombre','tipo','duracion_dias','precio'].forEach(k=> wrap.querySelector('#formServicio')[k].value=s[k]??''); });
    body.querySelectorAll('button[data-b]').forEach(b=> b.onclick=()=>{ const i=state.servicios.findIndex(x=>x.clave===b.dataset.b); if(i>=0){ state.servicios.splice(i,1); DB.set('servicios',state.servicios); render(); } });
  }
  wrap.querySelector('#formServicio').onsubmit=(e)=>{ e.preventDefault(); const fd=new FormData(e.target); const d=Object.fromEntries(fd.entries()); d.precio=+d.precio; d.duracion_dias=d.duracion_dias?+d.duracion_dias:null; const ix=state.servicios.findIndex(s=>s.clave===d.clave); if(ix>=0) state.servicios[ix]=Object.assign(state.servicios[ix],d); else state.servicios.push(d); DB.set('servicios',state.servicios); e.target.reset(); render(); };
  wrap.querySelector('#buscarServicios').oninput=render;
  wrap.querySelector('#exportServicios').onclick=()=> exportCSV('servicios.csv', state.servicios);
  wrap.querySelector('#importServicios').onchange=e=> importCSV(e.target.files[0], 'servicios');
  render();
}

// ====== Compras ======
function renderComprasView(root){
  const wrap=el('div',{class:'panel'});
  wrap.innerHTML = `
    <h2>Compras (Entrada)</h2>
    <form id="formCompra" class="grid-form">
      ${input('sku','SKU existente')} ${input('cantidad','Cantidad','number','step="1"')}
      ${input('costo','Costo unitario (opcional)','number','step="0.01"')} <button>Registrar Entrada</button>
    </form>
    <div id="logCompras" class="list"></div>`;
  root.appendChild(wrap);
  const log=wrap.querySelector('#logCompras');
  function logRow(e){ const d=el('div',{class:'card'}); d.textContent=`${new Date(e.fecha).toLocaleString()} • ${e.sku} +${e.cantidad} ${e.costo?(' $'+(+e.costo).toFixed(2)) : ''}`; log.prepend(d); }
  wrap.querySelector('#formCompra').onsubmit=(e)=>{ e.preventDefault(); const fd=new FormData(e.target); const d=Object.fromEntries(fd.entries()); d.cantidad=+d.cantidad; d.costo=d.costo?+d.costo:null; const p=state.productos.find(p=>p.sku===d.sku); if(!p) return alert('SKU no existe'); p.stock+=d.cantidad; if(d.costo!=null) p.costo=d.costo; DB.set('productos',state.productos); const entrada={...d, fecha:new Date().toISOString()}; state.compras.push(entrada); DB.set('compras',state.compras); e.target.reset(); logRow(entrada); };
  state.compras.slice(-10).forEach(logRow);
}

// ====== Clientes ======
function renderClientesView(root){
  const wrap=el('div',{class:'panel'});
  wrap.innerHTML = `
    <h2>Clientes</h2>
    <form id="formCliente" class="grid-form">
      ${input('id','ID (auto si vacío)')} ${input('nombre','Nombre')} ${input('telefono','Teléfono')} ${input('email','Email')}
      <button>Guardar / Actualizar</button>
    </form>
    <div class="row"><input id="buscarClientes" placeholder="Buscar..." /><button id="exportClientes">Exportar CSV</button><label class="filebtn">Importar CSV<input type="file" id="importClientes" accept=".csv"></label></div>
    <table id="tablaClientes"><thead><tr><th>ID</th><th>Nombre</th><th>Teléfono</th><th>Email</th><th>Membresía</th><th>Vence</th><th></th></tr></thead><tbody></tbody></table>`;
  root.appendChild(wrap);
  const body=wrap.querySelector('#tablaClientes tbody');
  function estadoM(c){ if(!c.membresia||!c.membresia.fin) return {txt:'Sin membresía',cls:'badge-bad'}; const fin=new Date(c.membresia.fin); const ok=fin>=new Date(); return {txt:ok?'Activa':'Vencida',cls:ok?'badge-ok':'badge-bad', fin}; }
  function render(){
    const q=(wrap.querySelector('#buscarClientes').value||'').toLowerCase();
    const list=state.clientes.filter(c=>(c.nombre+(c.telefono||'')+(c.email||'')).toLowerCase().includes(q));
    body.innerHTML=''; list.forEach(c=>{ const est=estadoM(c); const tr=el('tr',{},`<td>${c.id}</td><td>${c.nombre}</td><td>${c.telefono||''}</td><td>${c.email||''}</td><td><span class="${est.cls}">${est.txt}</span></td><td>${est.fin?new Date(est.fin).toLocaleDateString():''}</td><td><button data-e="${c.id}">Editar</button> <button data-b="${c.id}">Borrar</button></td>`); body.appendChild(tr); });
    body.querySelectorAll('button[data-e]').forEach(b=> b.onclick=()=>{ const c=state.clientes.find(x=>x.id===b.dataset.e); ['id','nombre','telefono','email'].forEach(k=> wrap.querySelector('#formCliente')[k].value=c[k]||''); });
    body.querySelectorAll('button[data-b]').forEach(b=> b.onclick=()=>{ const i=state.clientes.findIndex(x=>x.id===b.dataset.b); if(i>=0){ state.clientes.splice(i,1); DB.set('clientes',state.clientes); render(); } });
  }
  wrap.querySelector('#formCliente').onsubmit=(e)=>{ e.preventDefault(); const fd=new FormData(e.target); const d=Object.fromEntries(fd.entries()); if(!d.id) d.id='C'+Date.now(); const ix=state.clientes.findIndex(c=>c.id===d.id); if(ix>=0) state.clientes[ix]=Object.assign(state.clientes[ix],d); else state.clientes.push(d); DB.set('clientes',state.clientes); e.target.reset(); render(); };
  wrap.querySelector('#buscarClientes').oninput=render;
  wrap.querySelector('#exportClientes').onclick=()=> exportCSV('clientes.csv', state.clientes);
  wrap.querySelector('#importClientes').onchange=e=> importCSV(e.target.files[0], 'clientes');
  render();
}

// ====== Reportes & Caja ======
function renderReportesView(root){
  const wrap=el('div',{class:'panel'});
  wrap.innerHTML=`
    <h2>Reportes & Caja</h2>
    <div class="row">
      <input id="desde" type="date" /><input id="hasta" type="date" />
      <button id="filtrarVentas">Filtrar</button><button id="exportVentas">Exportar Ventas CSV</button>
      <button id="reimprimirUltimo">Reimprimir último ticket</button>
      <button id="backupJSON">Respaldo JSON</button><label class="filebtn">Restaurar JSON<input type="file" id="restoreJSON" accept=".json"></label>
    </div>
    <table id="tablaVentas"><thead><tr><th>Folio</th><th>Fecha</th><th>Sucursal</th><th>Métodos</th><th>Total</th><th>Items</th></tr></thead><tbody></tbody></table>
    <hr/><h3>Caja</h3>
    <div class="row">
      <input id="aperturaCaja" type="number" step="0.01" placeholder="Apertura" /><button id="btnAbrirCaja">Abrir Caja</button>
      <input id="montoMov" type="number" step="0.01" placeholder="Monto" /><select id="tipoMov"><option>Entrada</option><option>Salida</option></select>
      <input id="notaMov" placeholder="Nota" /><button id="btnMov">Registrar Movimiento</button>
      <button id="corteX">Corte X</button><button id="corteZ">Corte Z (Reset)</button>
    </div>
    <div id="resumenCaja" class="list"></div>`;
  root.appendChild(wrap);

  const tbody = wrap.querySelector('#tablaVentas tbody');
  function renderVentas(){
    const d1 = wrap.querySelector('#desde').value;
    const d2 = wrap.querySelector('#hasta').value;
    let list = state.ventas;
    if(d1) list = list.filter(v=> v.fecha >= new Date(d1).toISOString());
    if(d2) list = list.filter(v=> v.fecha <= new Date(d2+'T23:59:59').toISOString());
    tbody.innerHTML='';
    list.slice().reverse().forEach(v=>{
      const tr=el('tr',{},`<td>${v.folio}</td><td>${new Date(v.fecha).toLocaleString()}</td><td>${v.sucursal||''}</td><td>${v.pagos.map(p=>p.metodo+':$'+(+p.monto).toFixed(0)).join(', ')}</td><td>$${v.total.toFixed(2)}</td><td>${v.items.length}</td>`);
      tbody.appendChild(tr);
    });
  }
  function renderCaja(){
    const div=wrap.querySelector('#resumenCaja');
    const ventasHoy = state.ventas.filter(v=> new Date(v.fecha).toDateString() === new Date().toDateString());
    const totalHoy = ventasHoy.reduce((a,v)=>a+v.total,0);
    const movs = state.caja.movimientos||[];
    const saldoMovs = movs.reduce((a,m)=> a + (m.tipo==='Salida'?-m.monto:+m.monto), 0);
    const saldo = (state.caja.apertura||0) + saldoMovs;
    div.innerHTML = `<div class="card">Caja: ${state.caja.abierta?'ABIERTA':'CERRADA'} | Apertura: $${(+state.caja.apertura).toFixed(2)} | Saldo Movs: $${saldoMovs.toFixed(2)} | Saldo caja: $${saldo.toFixed(2)}</div>
    <div class="card">Ventas de hoy: $${totalHoy.toFixed(2)} (${ventasHoy.length} tickets)</div>`;
  }
  wrap.querySelector('#filtrarVentas').onclick=renderVentas;
  wrap.querySelector('#exportVentas').onclick=()=> exportCSV('ventas.csv', state.ventas);
  wrap.querySelector('#backupJSON').onclick=()=> downloadJSON('dinamita_backup.json', {productos:state.productos, servicios:state.servicios, clientes:state.clientes, ventas:state.ventas, compras:state.compras, caja:state.caja, config:state.config});
  wrap.querySelector('#restoreJSON').onchange=e=> restoreJSON(e.target.files[0]);
  wrap.querySelector('#reimprimirUltimo').onclick=()=>{ const v=DB.get('_ultimo_venta',null); if(!v) return alert('No hay venta reciente'); imprimirTicket(v,true); };
  wrap.querySelector('#btnAbrirCaja').onclick=()=>{ state.caja.abierta=true; state.caja.apertura=+(wrap.querySelector('#aperturaCaja').value||0); state.caja.movimientos=[]; DB.set('caja',state.caja); renderCaja(); };
  wrap.querySelector('#btnMov').onclick=()=>{ if(!state.caja.abierta) return alert('Caja cerrada'); const tipo=wrap.querySelector('#tipoMov').value; const monto=+(wrap.querySelector('#montoMov').value||0); const nota=wrap.querySelector('#notaMov').value||''; state.caja.movimientos.push({tipo,monto,nota,fecha:new Date().toISOString()}); DB.set('caja',state.caja); renderCaja(); };
  wrap.querySelector('#corteX').onclick=()=> alert('Corte X generado (visual).');
  wrap.querySelector('#corteZ').onclick=()=>{ state.caja.abierta=false; state.caja.apertura=0; state.caja.movimientos=[]; DB.set('caja',state.caja); alert('Corte Z realizado.'); renderCaja(); };
  renderVentas(); renderCaja();
}

// ====== Config ======
function renderConfigView(root){
  const wrap=el('div',{class:'panel'});
  wrap.innerHTML = `
    <h2>Config</h2>
    <form id="formConfig" class="grid-form">
      ${input('negocio','Nombre del Negocio','text','value="'+(state.config.negocio||'')+'"')}
      ${input('sucursal_id','ID Sucursal (opcional)','text','value="'+(state.config.sucursal_id||'')+'"')}
      ${input('direccion','Dirección (ticket)','text','value="'+(state.config.direccion||'')+'"')}
      ${input('telefono','Teléfono (ticket)','text','value="'+(state.config.telefono||'')+'"')}
      ${input('iva_pct','IVA % (default 0)','number','step="0.01" value="'+(state.config.iva_pct||0)+'"')}
      ${input('folio_prefix','Prefijo Folio','text','value="'+(state.config.folio_prefix||'DG-2025-')+'"')}
      ${input('logo_url','URL Logo (ticket)','text','value="'+(state.config.logo_url||'')+'"')}
      ${input('ticket_ancho_mm','Ancho ticket mm (58)','number','step="1" value="'+(state.config.ticket_ancho_mm||58)+'"')}
      ${input('whatsapp','WhatsApp (QR, 10 dígitos MX)','text','value="'+(state.config.whatsapp||'')+'"')}
      <textarea name="pie" placeholder="Pie de ticket">Gracias por su compra 💥</textarea>
      ${input('pin_admin','PIN Admin','text','value="'+(state.config.pin_admin||'1234')+'"')}
      ${input('pin_cajero','PIN Cajero','text','value="'+(state.config.pin_cajero||'0000')+'"')}
      <button>Guardar</button>
    </form>`;
  root.appendChild(wrap);
  wrap.querySelector('#formConfig').onsubmit=(e)=>{
    e.preventDefault();
    const fd=new FormData(e.target); state.config = Object.fromEntries(fd.entries());
    state.config.iva_pct=+state.config.iva_pct||0; state.config.ticket_ancho_mm=+state.config.ticket_ancho_mm||58;
    DB.set('config',state.config); alert('Configuración guardada');
  };
}

// ====== Ticket ======
const ticketToggle = document.getElementById('ticketToggle');
const ticketSec = document.getElementById('ticket'); ticketToggle.onclick = ()=> ticketSec.classList.toggle('hidden');
document.getElementById('btnPrintTicket').onclick = ()=> window.print();

function drawQR(canvas, text){
  const ctx = canvas.getContext('2d');
  ctx.fillStyle='#000'; ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#fff'; for(let y=0;y<canvas.height;y+=6){ for(let x=0;x<canvas.width;x+=6){ if(((x*y)+text.length)%11<5) ctx.fillRect(x,y,4,4);}}
}

function imprimirTicket(v, doPrint=false){
  const ancho = +state.config.ticket_ancho_mm||58;
  document.querySelector('.ticket-paper').style.width = Math.round(ancho*3.78)+'px';
  const logo = document.getElementById('t-logo');
  if(state.config.logo_url){ logo.src = state.config.logo_url; logo.style.display='block'; } else { logo.style.display='none'; }
  document.getElementById('t-negocio').textContent = state.config.negocio||'Dinamita Gym';
  document.getElementById('t-sucursal').textContent = state.config.sucursal_id?('Suc: '+state.config.sucursal_id):'';
  document.getElementById('t-direccion').textContent = state.config.direccion||'';
  document.getElementById('t-telefono').textContent = state.config.telefono||'';
  document.getElementById('t-whatsapp').textContent = state.config.whatsapp?('WhatsApp: +52 '+state.config.whatsapp):'';
  document.getElementById('t-folio').textContent = 'Folio: '+v.folio;
  document.getElementById('t-fecha').textContent = new Date(v.fecha).toLocaleString();

  const lines = [];
  lines.push('Cant  Descripción             Importe');
  lines.push('-------------------------------------');
  v.items.forEach(it=>{
    const cant = String(it.cant).padEnd(4,' ');
    const desc = (it.nombre+' ').padEnd(22,' ').slice(0,22);
    const imp = ('$'+(it.cant*it.precio).toFixed(2)).padStart(8,' ');
    lines.push(`${cant} ${desc} ${imp}`);
  });
  lines.push('-------------------------------------');
  document.getElementById('t-lines').textContent = lines.join('\\n');

  document.getElementById('t-subtotal').textContent = v.subtotal.toFixed(2);
  document.getElementById('t-iva').textContent = v.iva.toFixed(2);
  document.getElementById('t-total').textContent = v.total.toFixed(2);
  document.getElementById('t-metodo').textContent = v.pagos.map(p=>p.metodo+': $'+(+p.monto).toFixed(2)).join(' | ');

  const qr = document.getElementById('qr');
  const wa = state.config.whatsapp;
  if(wa){ drawQR(qr, 'https://wa.me/52'+wa); } else { const ctx=qr.getContext('2d'); ctx.clearRect(0,0,qr.width,qr.height); }

  ticketSec.classList.remove('hidden');
  if(doPrint) window.print();
}
