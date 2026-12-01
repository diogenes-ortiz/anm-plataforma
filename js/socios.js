// ─── SOCIOS INTERNOS ──────────────────────────────────────────────────────────
// Tareas y notas que ven solo los socios. Se guardan en una fila aparte de la base
// ('socios'), que la base solo entrega a los socios: el equipo no la descarga.
(function(){
  const esc = UI.esc;
  const T = () => Store.all('socios','tasks');
  const socios = () => App.members().filter(m=>m.role==='admin');
  let verHechas = false, quien = 'todas';

  const Socios = {
    pendientes(){ const me = App.me(); return me ? T().filter(t=>t.status!=='done' && (!t.who || t.who===me.id || t.who==='ambos') && t.due && t.due<=UI.today()).length : 0; },
    nueva(id){
      const t = id ? Store.get('socios','tasks',id) : { who:'ambos', prio:'media' };
      UI.form({ title: id ? 'Tarea de socios' : '＋ Tarea de socios', values:t, fields:[
        { k:'title', label:'¿Qué hay que hacer?', req:true },
        { k:'who', label:'¿Quién?', type:'select', half:true, options:[['ambos','Los dos'], ...socios().map(m=>[m.id, App.short(m)])] },
        { k:'due', label:'Para cuándo', type:'date', half:true },
        { k:'prio', label:'Prioridad', type:'select', half:true, options:[['alta','🔥 Alta'],['media','Normal'],['baja','Baja']] },
        { k:'note', label:'Nota', type:'textarea', rows:2 },
      ], danger: id ? { label:'Eliminar', confirm:'¿Eliminar esta tarea?', fn:()=>{ Store.remove('socios','tasks',id); App.render(); } } : null,
      onSubmit:v=>{
        const r = Store.upsert('socios','tasks',{ ...t, ...v, status:t.status||'todo', by:t.by||App.me().id });
        // Aviso sin contar de qué se trata (los avisos los podría ver cualquiera del equipo en la base)
        if(!id && v.who && v.who!=='ambos' && v.who!==App.me().id) App.notify(v.who, `${App.short(App.me())} te dejó una tarea en Socios internos`, '#/socios');
        App.render(); return r; } });
    },
    toggle(id){ const t = Store.get('socios','tasks',id); if(!t) return;
      Store.upsert('socios','tasks',{ id, status: t.status==='done' ? 'todo' : 'done', doneAt: t.status==='done' ? null : new Date().toISOString() }); App.render(); },
    borrar(id){ if(confirm('¿Eliminar esta tarea?')){ Store.remove('socios','tasks',id); App.render(); } },
    hechas(){ verHechas = !verHechas; App.render(); },
    filtro(q){ quien = q; App.render(); },
    nota(v){ Store.upsert('socios','notes',{ id:'pad', text:v, by:App.me().id }); UI.toast('Notas guardadas','📝'); },
  };
  window.Socios = Socios;

  App.route('socios', ()=>{
    const me = App.me(), t = UI.today(), err = Store.docError('socios');
    const nombre = id => id==='ambos' || !id ? 'Los dos' : App.short(App.member(id)) || '—';
    const all = T().filter(x=>quien==='todas' || (quien==='mias' ? (x.who===me.id || x.who==='ambos' || !x.who) : x.who===quien));
    const abiertas = all.filter(x=>x.status!=='done').sort((a,b)=>(a.due||'9').localeCompare(b.due||'9') || ((b.prio==='alta')-(a.prio==='alta')));
    const hechas = all.filter(x=>x.status==='done').sort((a,b)=>(b.doneAt||'').localeCompare(a.doneAt||''));
    const fila = x => { const over = x.status!=='done' && x.due && x.due<t;
      return `<div class="li"><input type="checkbox" ${x.status==='done'?'checked':''} onchange="Socios.toggle('${x.id}')" style="width:18px;height:18px;cursor:pointer">
        <div class="grow" style="cursor:pointer" onclick="Socios.nueva('${x.id}')"><div class="b small" style="${x.status==='done'?'text-decoration:line-through;color:var(--text3)':''}">${x.prio==='alta'?'🔥 ':''}${esc(x.title)}</div>
          <div class="xs faint">${esc(nombre(x.who))}${x.note?' · '+esc(x.note):''}</div></div>
        ${x.due?`<span class="tag ${over?'t-red':x.due===t?'t-yellow':''}">${UI.fdate(x.due)}</span>`:''}
        <button class="icon-btn" title="Eliminar" onclick="Socios.borrar('${x.id}')">🗑</button></div>`; };
    const pad = Store.get('socios','notes','pad');
    return { title:'Socios internos', crumb:'Solo lo ven los socios', html:`
      ${err?`<div class="alert warn" style="margin-bottom:16px"><div class="ai">⚠️</div><div class="ad">Todavía no se puede guardar en la base (falta correr <b>supabase/socios.sql</b> en Supabase). Lo que cargues queda en este navegador y se sube solo cuando esté listo.</div></div>`:''}
      <div class="toolbar"><div class="chips">${[['todas','Todas'],['mias','Mías'],...socios().map(m=>[m.id, App.short(m)])].map(([k,l])=>`<button class="chip ${quien===k?'on':''}" onclick="Socios.filtro('${k}')">${esc(l)}</button>`).join('')}</div>
        <span class="grow"></span><span class="xs faint">🔒 Solo ${socios().map(m=>esc(App.short(m))).join(' y ')||'los socios'}</span><button class="btn p" onclick="Socios.nueva()">＋ Tarea</button></div>
      <div class="grid g3"><div class="span2 col" style="gap:18px">
        <div class="card"><div class="card-h"><h3>Pendientes</h3><span class="sub">${abiertas.length}</span></div>
          ${abiertas.length?`<div class="list">${abiertas.map(fila).join('')}</div>`:'<div class="empty small">Nada pendiente entre socios. 🎉</div>'}
          ${hechas.length?`<button class="btn xs g" style="margin-top:10px" onclick="Socios.hechas()">${verHechas?'Ocultar':'Ver'} hechas (${hechas.length})</button>${verHechas?`<div class="list" style="margin-top:8px">${hechas.slice(0,30).map(fila).join('')}</div>`:''}`:''}</div>
      </div><div class="col" style="gap:18px">
        <div class="card"><div class="card-h"><h3>📝 Notas de socios</h3></div>
          <textarea class="inp" rows="12" placeholder="Ideas, decisiones, temas para charlar entre los dos…" onchange="Socios.nota(this.value)">${esc(pad?.text||'')}</textarea>
          <p class="xs faint" style="margin-top:6px">Se guarda al salir del cuadro.${pad?.updatedAt?` Última edición ${UI.ago(pad.updatedAt)}.`:''}</p></div>
        <div class="card"><div class="card-h"><h3>⚙ Configuración</h3></div>
          <p class="small muted" style="margin-bottom:10px">Ajustes, accesos y Finanzas también son solo para socios.</p>
          <div class="row wrap"><a class="btn g sm" href="#/ajustes">Ajustes</a><a class="btn g sm" href="#/equipo">Accesos</a><a class="btn g sm" href="finanzas.html">Finanzas</a></div></div>
      </div></div>` };
  });
})();
