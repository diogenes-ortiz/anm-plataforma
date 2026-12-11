// ─── VENTAS (antes Crecimiento) ───────────────────────────────────────────────
// Los prospectos se traen del Google Sheet comercial (hoja "Base") con "⟳ Traer del Sheet".
// CRM: prospectos con puntaje de "ganas", armador de mensajes por toques, seguimiento,
// pipeline, ex clientes y métricas. (Nada económico acá: eso vive en Finanzas.)
(function(){
  const { esc, $ } = UI;
  const L = () => Store.all('growth','leads');

  const STAGES = [
    ['objetivo','Queremos contactar','🎯'], ['contactado','Contactado','📨'], ['reunion','Reunión','🤝'],
    ['ppt','Armando la PPT','🖼️'], ['propuesta','Propuesta enviada','📄'], ['negociacion','Negociación','⚖️'], ['revisitar','Revisitar en 90 días','⏳'], ['ganado','Pasó a cliente','🏆'],
    ['perdido','Perdido / no avanzó','🪦'], ['ex','Ex cliente','↩️'],
  ];
  const OPEN = ['objetivo','contactado','reunion','ppt','propuesta','negociacion','revisitar'];
  const PPT_ST = [['armar','Por armar'],['armando','En armado'],['revision','En revisión interna'],['lista','Lista para presentar'],['presentada','Presentada']];
  const stage = k => STAGES.find(s=>s[0]===k) || STAGES[0];
  const stageIdx = k => STAGES.findIndex(s=>s[0]===k);
  const SOURCES = ['Hunter (investigación)','Referido','Instagram','LinkedIn','Web / formulario','Evento','Prospección propia','Ex cliente','Otro'];
  const TOUCH_ALL = [['etapa','↪ Cambio de etapa']];
  const TOUCH = [['whatsapp','💬 WhatsApp'],['email','✉️ Email'],['linkedin','in LinkedIn'],['llamada','📞 Llamada'],['reunion','🤝 Reunión'],['dm','📱 DM redes'],['visita','🚶 Visita'],['otro','· Otro']];
  // ── Google Sheet comercial ──────────────────────────────────────────────────
  const SHEET_DEFAULT = 'https://docs.google.com/spreadsheets/d/12tFUReC3DW2ITdN05VjbJDxzkGRdLmva68ZpKITbG30/edit';
  const sheetUrl = () => Store.setting('salesSheet', SHEET_DEFAULT);
  const sheetId = u => (String(u).match(/\/d\/([a-zA-Z0-9_-]+)/)||[])[1];
  const normTxt = x => (x||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\s+/g,' ').trim();
  function csvRows(t){   // CSV con comillas
    const rows = []; let row = [], cell = '', q = false; t = String(t||'');
    for(let i=0;i<t.length;i++){ const ch = t[i];
      if(q){ if(ch==='"'){ if(t[i+1]==='"'){ cell += '"'; i++; } else q = false; } else cell += ch; continue; }
      if(ch==='"') q = true; else if(ch===','){ row.push(cell); cell = ''; }
      else if(ch==='\n' || ch==='\r'){ if(ch==='\r' && t[i+1]==='\n') i++; row.push(cell); cell = ''; rows.push(row); row = []; }
      else cell += ch; }
    row.push(cell); rows.push(row); return rows;
  }
  const fecha = v => { const m = String(v||'').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); if(!m) return ''; const y = m[3].length===2 ? '20'+m[3] : m[3]; return `${y}-${UI.pad(+m[2])}-${UI.pad(+m[1])}`; };
  const ESTADO = { 'nuevo':'objetivo', 'a contactar':'objetivo', 'contactado':'contactado', 'respondio':'contactado', 'reunion agendada':'reunion', 'reunion':'reunion',
    'propuesta enviada':'propuesta', 'propuesta':'propuesta', 'negociacion':'negociacion', 'en negociacion':'negociacion', 'cerrado':'ganado', 'ganado':'ganado', 'cliente':'ganado',
    'perdido':'perdido', 'no interesado':'perdido', 'descartado':'perdido', 'revisitar 90 dias':'revisitar', 'revisitar':'revisitar' };
  // Lee la hoja "Base": EMPRESA, CARGADA EL, TIPO DE NEGOCIO, LINK, CONTACTO, CANAL, OPORTUNIDAD DETECTADA, SERVICIO, ULTIMO CONTACTO, ESTADO, PROXIMO PASO, CUANDO, NOTAS
  function sheetToLeads(csv){
    const rows = csvRows(csv), h = rows.findIndex(r=>r.some(c=>normTxt(c)==='empresa'));
    if(h<0) throw new Error('No encontré la columna EMPRESA en la hoja');
    const head = rows[h].map(normTxt), col = name => head.findIndex(c=>c===name || c.startsWith(name));
    const C = { empresa:col('empresa'), cargada:col('cargada'), tipo:col('tipo de negocio'), link:col('link'), contacto:col('contacto'), canal:col('canal'), oport:col('oportunidad'),
      servicio:col('servicio'), ultimo:col('ultimo contacto'), estado:col('estado'), paso:col('proximo paso'), cuando:col('cuando'), notas:col('notas') };
    const v = (r,k) => C[k]>=0 ? String(r[C[k]]||'').trim() : '';
    return rows.slice(h+1).filter(r=>v(r,'empresa') && !/^ejemplo/i.test(v(r,'empresa'))).map(r=>{
      const est = normTxt(v(r,'estado')), stage = ESTADO[est] || (est.startsWith('revisitar') ? 'revisitar' : est ? 'contactado' : 'objetivo');
      const ultimo = fecha(v(r,'ultimo')), cuando = fecha(v(r,'cuando')), link = v(r,'link');
      return { company:v(r,'empresa'), industry:v(r,'tipo'), contactName:v(r,'contacto'), channel:v(r,'canal'), gap:v(r,'oport'), service:v(r,'servicio'),
        lastContact:ultimo, nextAction:v(r,'paso'), notes:v(r,'notas'), stage, sheetStatus:v(r,'estado'),
        web: /instagram\.com/i.test(link) ? '' : link, instagram: /instagram\.com/i.test(link) ? (link.match(/instagram\.com\/([^/?#]+)/i)||[])[1]||'' : '',
        nextFollowUp: cuando || (stage==='revisitar' && ultimo ? UI.addDays(ultimo, 90) : ''), loadedAt: fecha(v(r,'cargada')), source:'Sheet comercial' };
    });
  }
  const label = (opts,v) => (opts.find(o=>o[0]===v)||[,v])[1];

  // Enfoques de propuesta y lo que le podemos aportar en cada caso
  const PITCH = {
    rescate:     { t:'Rescatar presencia y convertirla', e:'🛟', aporte:['Una presencia digital a la altura de su trayectoria','Web / landing pensada para convertir consultas','Google Business + Meta local para aparecer cuando los buscan','WhatsApp como canal de ventas ordenado'] },
    demanda:     { t:'Generación de demanda + WhatsApp', e:'📈', aporte:['Campañas por necesidad (“me falta presión”, “renovar el baño”) en vez de por producto','Click-to-WhatsApp y formularios de presupuesto','Reels técnicos y de showroom que explican y venden','Retargeting del catálogo para no perder a quien ya miró'] },
    performance: { t:'Performance, CRM y omnicanal', e:'🎯', aporte:['Medir qué campañas terminan en venta (sucursal, obra, online)','CRM y seguimiento de leads de punta a punta','Pauta omnicanal con creatividades testeadas','Contenido para arquitectos, obras y profesionales'] },
  };
  const CREDENCIAL = 'Conocemos el rubro: trabajamos con MiPileta, que comparte canal con muchas casas de sanitarios.';
  const aporteOf = l => (l.aporte && l.aporte.trim()) ? l.aporte : [...(PITCH[l.pitch]?.aporte||[]), CREDENCIAL].map(x=>'• '+x).join('\n');

  // ── Ganas (1 a 5 🔥) ────────────────────────────────────────────────────────
  const flames = (n, id) => `<span class="ganas" title="Ganas de trabajar con ellos">${[1,2,3,4,5].map(i=>
    `<span class="${i<=(n||0)?'on':''}" ${id?`onclick="event.stopPropagation();Growth.setGanas('${id}',${i})"`:''}>🔥</span>`).join('')}</span>`;

  // ── Plantillas de mensajes (secuencia de toques) ────────────────────────────
  const DEFAULT_TPL = [
    { id:'t1', name:'1º toque · observación concreta', text:'{saludo}, ¿cómo estás? Soy {yo}, de ANM Content Studio.\n\nEstuve mirando la presencia digital de {empresa} y vi algo bastante concreto: {oportunidad}\n\nSe me ocurrió una forma de arrancar: {pieza}\n\n¿Te parece si te lo muestro en una llamada de 15 minutos?' },
    { id:'t2', name:'2º toque · aportar una idea', text:'{saludo}! Te escribo de nuevo porque armamos algo pensando en {empresa}.\n\nEn concreto, lo que les podríamos sumar:\n{aporte}\n\nSi te sirve, te lo mando armado para que lo veas con el equipo.' },
    { id:'t3', name:'3º toque · credencial del rubro', text:'{saludo}, último mensaje para no molestar 🙂\n\nTrabajamos con MiPileta, que comparte canal con ustedes, así que conocemos bien cómo se mueve el rubro. Creo que en {empresa} hay una oportunidad clara: {oportunidad}\n\nSi en algún momento lo quieren charlar, acá estoy.' },
    { id:'t4', name:'Recontacto · ex cliente', text:'{saludo}, ¿cómo va todo en {empresa}? Hace un tiempo que no hablamos y quería contarte en qué estamos en ANM. ¿Te va un café o una llamada corta?' },
  ];
  const templates = () => Store.setting('msgTemplates', DEFAULT_TPL);
  function fill(tpl, l){
    const me = App.me(), first = (l.contactName||'').trim().split(' ')[0];
    const lc = s => s ? s.charAt(0).toLowerCase()+s.slice(1) : '';
    return tpl.replace(/\{saludo\}/g, first ? 'Hola '+first : 'Hola')
      .replace(/\{nombre\}/g, first || '')
      .replace(/\{empresa\}/g, l.company)
      .replace(/\{yo\}/g, me?.name || '')
      .replace(/\{oportunidad\}/g, lc(l.gap) || 'hay espacio para que lo digital trabaje mucho más para las ventas.')
      .replace(/\{pieza\}/g, lc(l.pieza) || 'una propuesta concreta pensada para ustedes.')
      .replace(/\{aporte\}/g, aporteOf(l));
  }
  const waNumber = l => {
    if(l.whatsapp) return l.whatsapp.replace(/\D/g,'');
    const d = (l.phone||'').split(/[·\/]/)[0].replace(/\D/g,'');
    if(d.startsWith('549')) return d;
    if(d.startsWith('54')) return '549'+d.slice(2);
    if(d.length===10 && d.startsWith('11')) return '549'+d;
    return '';
  };

  // Alertas de Ventas: con clave para poder descartarlas (BUG-18) y sin avisar por
  // prospectos que ya son clientes activos (BUG-21)
  const normN = x => (x||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]/g,'');
  const yaEsCliente = l => (window.Ops ? Ops.activeClients() : []).some(c=>normN(c.name)===normN(l.company));
  function allAlerts(){
    const t = UI.today(), out = [];
    L().filter(inUnit).forEach(l=>{
      const link = '#/crecimiento/lead/'+l.id;
      if(OPEN.includes(l.stage) && yaEsCliente(l)) return;
      if(OPEN.includes(l.stage) && l.nextFollowUp && l.nextFollowUp<=t)
        out.push({ key:`g-fu-${l.id}-${l.nextFollowUp}`, level:l.nextFollowUp<t?'danger':'warn', icon:'📞', title:`Toca contactar: ${l.company}`, desc:`${l.nextAction||'Hacer seguimiento'} · ${l.nextFollowUp<t?'vencido '+UI.fdate(l.nextFollowUp):'hoy'}`, link, to:l.ownerId });
      else if(OPEN.includes(l.stage) && l.stage!=='objetivo' && UI.diffDays(UI.day(l.stageAt||l.createdAt))>21 && !l.nextFollowUp)
        out.push({ key:`g-cold-${l.id}-${l.stage}`, level:'warn', icon:'🧊', title:`${l.company} se enfrió`, desc:`Hace ${UI.diffDays(UI.day(l.stageAt||l.createdAt))} días en “${stage(l.stage)[1]}” y sin próximo contacto.`, link, to:l.ownerId });
      if(l.stage==='ppt' && UI.diffDays(UI.day(l.stageAt||l.createdAt))>5)
        out.push({ key:`g-ppt-${l.id}`, level:'warn', icon:'🖼️', title:`PPT de ${l.company}: hace ${UI.diffDays(UI.day(l.stageAt||l.createdAt))} días en armado`, desc:'Un prospecto interesado se enfría si la propuesta tarda. ¿Qué falta para presentarla?', link, to:l.ownerId });
      if(l.stage==='ex' && l.winbackDate && l.winbackDate<=t && !yaEsCliente(l))
        out.push({ key:`g-wb-${l.id}-${l.winbackDate}`, level:'warn', icon:'↩️', title:`Momento de recontactar a ${l.company}`, desc:`Ex cliente${l.churnReason?' · se fue por: '+l.churnReason:''}`, link, to:l.ownerId });
    });
    return out;
  }
  function alerts(){ const d = window.Ops ? Ops.dismissedKeys() : new Set(); return allAlerts().filter(a=>!d.has(a.key)); }
  const inUnit = l => !l.units?.length || App.matchUnit(l.units);
  const byGanas = (a,b) => (b.ganas||0)-(a.ganas||0) || (a.rank||999)-(b.rank||999) || a.company.localeCompare(b.company);

  // ── Vistas ──────────────────────────────────────────────────────────────────
  // 'Hoy toca contactar' (viewToday) quedó fuera por ahora: Ventas abre en el Pipeline
  const TABS = [['pipeline','Pipeline'],['clientes','⭐ Clientes actuales'],['contactos','Base de contactos'],['ex','Ex clientes'],['mensajes','Mensajes'],['metricas','Métricas']];
  let q = '', stageF = '', ganasF = 0;
  const qRender = UI.debounce(()=>{ const pos = document.activeElement?.selectionStart; App.render(); const i = UI.$('.search input'); if(i){ i.focus(); try{ i.setSelectionRange(pos,pos); }catch(e){} } });

  App.route('crecimiento', ([tab='pipeline', id])=>{
    if(tab==='lead') return leadDetail(id);
    const tabs = `<div class="tabs">${TABS.map(([k,l])=>`<a href="#/crecimiento/${k}" class="${tab===k?'active':''}">${l}</a>`).join('')}</div>`;
    const views = { pipeline:viewPipeline, clientes:viewPortfolio, contactos:viewContacts, ex:viewEx, mensajes:viewTemplates, metricas:viewMetrics };
    const v = (views[tab]||viewPipeline)();
    const sheetBar = `<div class="row wrap" style="gap:8px;margin:-6px 0 14px"><span class="small muted grow">${Store.setting('salesSheetAt','') ? `Datos del Sheet comercial · actualizado ${UI.ago(Store.setting('salesSheetAt'))}` : 'Los prospectos salen del Google Sheet comercial.'} <a href="${esc(sheetUrl())}" target="_blank">Abrir Sheet ↗</a></span>${App.isAdmin()?'<button class="btn sm p" onclick="Growth.syncSheet()">⟳ Traer del Sheet</button>':''}</div>`;
    return { title:'Ventas', crumb:'Prospectos y seguimiento comercial', html: tabs + (tab==='clientes' ? '' : sheetBar) + `<div class="toolbar">${App.unitBar()}</div>` + v.html, after:v.after };
  });

  function leadRow(l, action=true){
    const s = stage(l.stage), over = l.nextFollowUp && l.nextFollowUp<UI.today();
    return `<div class="li click" onclick="App.go('#/crecimiento/lead/${l.id}')">
      <div class="grow"><div class="row" style="gap:8px"><span class="b">${esc(l.company)}</span>${l.validate?'<span class="tag t-yellow">validar</span>':''}</div>
        <div class="xs faint ellip">${esc([l.contactName, l.industry, l.city].filter(Boolean).join(' · '))}</div>
        ${l.nextAction?`<div class="xs" style="margin-top:3px">→ ${esc(l.nextAction)}</div>`:''}</div>
      ${flames(l.ganas, l.id)}
      <span class="tag hide-m">${s[2]} ${s[1]}${l.touches?` · ${l.touches} toque${l.touches>1?'s':''}`:''}</span>
      ${l.nextFollowUp?`<span class="tag ${over?'t-red':l.nextFollowUp===UI.today()?'t-yellow':''}">${UI.fdate(l.nextFollowUp)}</span><button class="icon-btn" title="Posponer o sacar el seguimiento" onclick="event.stopPropagation();Growth.snooze('${l.id}')">⏰</button>`:''}
      ${action?`<button class="btn xs p" onclick="event.stopPropagation();Growth.compose('${l.id}')">✉️ Mensaje</button>`:''}</div>`;
  }

  function viewToday(){
    const t = UI.today(), leads = L().filter(inUnit);
    const due = leads.filter(l=>OPEN.includes(l.stage) && l.nextFollowUp && l.nextFollowUp<=t).sort((a,b)=>a.nextFollowUp.localeCompare(b.nextFollowUp)||byGanas(a,b));
    const fresh = leads.filter(l=>l.stage==='objetivo' && !l.touches).sort(byGanas);
    const week = leads.filter(l=>OPEN.includes(l.stage) && l.nextFollowUp>t && l.nextFollowUp<=UI.addDays(t,7)).sort((a,b)=>a.nextFollowUp.localeCompare(b.nextFollowUp));
    const wk = Game.weekStart(), sent = Store.all('growth','interactions').filter(x=>UI.day(x.at)>=wk && x.type!=='etapa').length;
    const hasHunter = leads.some(l=>l.source==='Hunter (investigación)');
    return { html:`
      <div class="grid g4" style="margin-bottom:22px">
        <div class="card kpi"><div class="l">Toca hoy</div><div class="v" style="color:${due.length?'var(--red)':'var(--green)'}">${due.length}</div><div class="s">seguimientos pendientes</div></div>
        <div class="card kpi"><div class="l">Sin contactar</div><div class="v">${fresh.length}</div><div class="s">prospectos esperando el 1º mensaje</div></div>
        <div class="card kpi"><div class="l">Contactos esta semana</div><div class="v">${sent}</div><div class="s">meta: 10 🎯</div><div class="bar" style="margin-top:8px"><div style="width:${Math.min(sent/10,1)*100}%"></div></div></div>
        <div class="card kpi"><div class="l">En conversación</div><div class="v">${leads.filter(l=>['reunion','ppt','propuesta','negociacion'].includes(l.stage)).length}</div><div class="s">reunión, PPT o negociación</div></div>
      </div>
      <div class="toolbar"><div class="small muted grow">Tu lista del día: primero los seguimientos vencidos, después los prospectos con más 🔥 ganas. Tocá “✉️ Mensaje” para armarlo y mandarlo en un clic.</div>
<button class="btn p" onclick="Growth.editLead()">＋ Prospecto</button></div>
      <div class="grid g3"><div class="span2 col" style="gap:18px">
        <div class="card"><div class="card-h"><h3>📞 Seguimientos de hoy</h3><span class="sub">${due.length}</span></div>${due.length?`<div class="list">${due.map(l=>leadRow(l)).join('')}</div>`:'<div class="empty small">Nada vencido. 🎉</div>'}</div>
        <div class="card"><div class="card-h"><h3>🎯 Para escribirles por primera vez</h3><span class="sub">ordenados por ganas</span></div>${fresh.length?`<div class="list">${fresh.slice(0,15).map(l=>leadRow(l)).join('')}</div>${fresh.length>15?`<a class="xs" href="#/crecimiento/contactos">Ver los ${fresh.length} →</a>`:''}`:'<div class="empty small">No hay prospectos sin contactar.</div>'}</div>
      </div><div class="col" style="gap:18px">
        ${(()=>{ const ppts = leads.filter(l=>l.stage==='ppt').sort(byGanas); return `<div class="card"><div class="card-h"><h3>🖼️ PPTs en armado</h3><span class="sub">${ppts.length}</span></div>${ppts.length?`<div class="list">${ppts.map(l=>`<div class="li click" onclick="App.go('#/crecimiento/lead/${l.id}')"><div class="grow"><div class="small b ellip">${esc(l.company)}</div><div class="xs faint">${esc(label(PPT_ST,l.pptStatus||'armar'))} · hace ${UI.diffDays(UI.day(l.stageAt||l.createdAt))} días</div></div>${l.pptLink?'<span class="tag t-green">link ✓</span>':''}</div>`).join('')}</div>`:'<div class="small faint">Cuando alguien se interese, pasalo a “Armando la PPT” y se crea la tarea sola.</div>'}</div>`; })()}
        <div class="card"><div class="card-h"><h3>📅 Próximos 7 días</h3></div>${week.length?`<div class="list">${week.map(l=>`<div class="li click" onclick="App.go('#/crecimiento/lead/${l.id}')"><div class="grow small b ellip">${esc(l.company)}</div><span class="tag">${UI.fdate(l.nextFollowUp)}</span></div>`).join('')}</div>`:'<div class="small faint">Sin seguimientos agendados.</div>'}</div>
        <div class="card small"><div class="card-h"><h3>Cómo funciona la secuencia</h3></div>
          <div class="muted" style="line-height:1.7">1º toque: una observación concreta de su negocio.<br>2º toque (4 días después): aportar una idea, no “¿viste mi mensaje?”.<br>3º toque: credencial del rubro (MiPileta).<br>Cada envío queda registrado y agenda solo el próximo contacto.</div></div>
      </div></div>` };
  }

  function viewPipeline(){
    const leads = L().filter(inUnit);
    const cols = STAGES.filter(s=>OPEN.includes(s[0])||s[0]==='ganado');
    const lanes = cols.map(([k,l,e])=>{
      let items = leads.filter(x=>x.stage===k);
      if(k==='ganado') items = items.filter(x=>UI.diffDays(UI.day(x.stageAt||x.updatedAt))<=60);
      items.sort(byGanas);
      return `<div class="lane" data-lane="${k}"><div class="lane-h">${e} ${l} <span class="n">${items.length}</span></div>
        ${items.map(leadCard).join('')}
        ${k==='objetivo'?`<button class="btn g sm" style="width:100%;justify-content:center" onclick="Growth.editLead()">＋ Agregar</button>`:''}</div>`;
    }).join('');
    return { html:`<div class="toolbar"><div class="small muted grow">Arrastrá las tarjetas para cambiar de etapa. Si alguien se interesa → “Armando la PPT” (se crea la tarea). Al soltarlo en “Pasó a cliente” se crea en Operaciones.</div>
      <button class="btn g" onclick="Growth.logTouch()">＋ Registrar contacto</button><button class="btn p" onclick="Growth.editLead()">＋ Prospecto</button></div>
      <div class="board" id="lboard">${lanes}</div>`,
      after:()=>UI.kanban($('#lboard'), (id,st)=>Growth.setStage(id,st)) };
  }

  function leadCard(l){
    const over = l.nextFollowUp && l.nextFollowUp<UI.today() && OPEN.includes(l.stage);
    if(l.stage==='ganado') return `<div class="kc" data-drag="${l.id}" onclick="App.go('${l.opsClientId?'#/ops/cliente/'+l.opsClientId:'#/crecimiento/lead/'+l.id}')"><div class="t">🏆 ${esc(l.company)}</div><div class="xs" style="color:var(--green)">${l.opsClientId?'Es cliente → ver en Operaciones':'Ganado'}</div></div>`;
    const pptTag = l.stage==='ppt' ? `<div class="m" style="margin-top:6px"><span class="tag t-purple">🖼️ ${esc(label(PPT_ST,l.pptStatus||'armar'))}</span></div>` : '';
    return `<div class="kc ${over?'over':''}" data-drag="${l.id}" onclick="App.go('#/crecimiento/lead/${l.id}')">
      <div class="t">${esc(l.company)}</div><div class="xs faint ellip">${esc([l.contactName,l.industry].filter(Boolean).join(' · '))}</div>
      <div class="m" style="margin-top:8px">${flames(l.ganas, l.id)}<span class="grow"></span>${UI.avatar(App.member(l.ownerId),'sm')}</div>
      ${pptTag}${l.nextFollowUp?`<div class="m" style="margin-top:6px"><span class="tag ${over?'t-red':''}">📞 ${UI.fdate(l.nextFollowUp)}</span>${l.touches?`<span class="xs faint">${l.touches} toque${l.touches>1?'s':''}</span>`:''}</div>`:''}</div>`;
  }

  function viewContacts(){
    let leads = L().filter(inUnit);
    if(stageF) leads = leads.filter(l=>l.stage===stageF);
    if(ganasF) leads = leads.filter(l=>(l.ganas||0)>=ganasF);
    if(q) leads = leads.filter(l=>[l.company,l.contactName,l.industry,l.city,l.notes,l.email,l.gap].join(' ').toLowerCase().includes(q.toLowerCase()));
    leads.sort(byGanas);
    const hasHunter = L().some(l=>l.source==='Hunter (investigación)');
    return { html:`<div class="toolbar"><div class="search grow"><input class="inp" placeholder="Buscar empresa, persona, rubro, zona…" value="${esc(q)}" oninput="Growth.setQ(this.value)"></div>
      <select class="inp sm" onchange="Growth.setStageF(this.value)"><option value="">Todas las etapas</option>${STAGES.map(s=>`<option value="${s[0]}" ${stageF===s[0]?'selected':''}>${s[2]} ${s[1]}</option>`).join('')}</select>
      <select class="inp sm" onchange="Growth.setGanasF(+this.value)"><option value="0">Cualquier nivel de ganas</option>${[5,4,3].map(n=>`<option value="${n}" ${ganasF===n?'selected':''}>${'🔥'.repeat(n)} o más</option>`).join('')}</select>
      <button class="btn g" onclick="Growth.importCsv()">⇡ CSV</button><button class="btn p" onclick="Growth.editLead()">＋ Contacto</button></div>
      ${leads.length?`<div class="card"><div class="list">${leads.map(l=>leadRow(l)).join('')}</div></div>`:'<div class="card empty"><div class="big">🎯</div>No hay contactos con estos filtros.</div>'}` };
  }

  function viewEx(){
    const ex = L().filter(l=>l.stage==='ex').filter(inUnit).sort((a,b)=>(a.winbackDate||'9').localeCompare(b.winbackDate||'9'));
    const lost = L().filter(l=>l.stage==='perdido').filter(inUnit);
    const reasons = {}; [...ex.map(l=>l.churnReason), ...lost.map(l=>l.lostReason)].filter(Boolean).forEach(r=>reasons[r]=(reasons[r]||0)+1);
    return { html:`<div class="grid g3"><div class="span2">
      <div class="card"><div class="card-h"><h3>↩️ Ex clientes</h3><span class="sub">${ex.length}</span><span class="grow"></span><button class="btn sm p" onclick="Growth.editLead(null,{stage:'ex'})">＋ Ex cliente</button></div>
        ${ex.length?`<div class="list">${ex.map(l=>`<div class="li click" onclick="App.go('#/crecimiento/lead/${l.id}')"><div class="grow"><div class="b">${esc(l.company)}</div><div class="xs faint">${l.churnedAt?'Se fue '+UI.fdate(l.churnedAt,{abs:true}):''}${l.churnReason?' · '+esc(l.churnReason):''}</div></div>
          ${flames(l.ganas, l.id)}${l.winbackDate?`<span class="tag ${l.winbackDate<=UI.today()?'t-yellow':''}">Recontactar ${UI.fdate(l.winbackDate)}</span>`:''}<button class="btn xs p" onclick="event.stopPropagation();Growth.compose('${l.id}','t4')">✉️</button></div>`).join('')}</div>`
        :'<div class="empty small">Cuando des de baja un cliente en Operaciones, te ofrezco guardarlo acá para recuperarlo después.</div>'}</div>
      <div class="card" style="margin-top:18px"><div class="card-h"><h3>🪦 Oportunidades perdidas</h3><span class="sub">${lost.length}</span></div>
        ${lost.length?`<div class="list">${lost.map(l=>`<div class="li click" onclick="App.go('#/crecimiento/lead/${l.id}')"><div class="grow"><div class="b small">${esc(l.company)}</div><div class="xs faint">${esc(l.lostReason||'Sin motivo registrado')}</div></div><span class="xs faint">${UI.ago(l.stageAt)}</span></div>`).join('')}</div>`:'<div class="empty small">Nada por acá</div>'}</div>
      </div><div class="card"><div class="card-h"><h3>¿Por qué se van o no avanzan?</h3></div>
        ${Object.keys(reasons).length?Object.entries(reasons).sort((a,b)=>b[1]-a[1]).map(([r,n])=>`<div style="margin-bottom:12px"><div class="row small"><span class="grow">${esc(r)}</span><b>${n}</b></div><div class="bar"><div style="width:${n/Math.max(...Object.values(reasons))*100}%;background:var(--red)"></div></div></div>`).join(''):'<div class="small faint">Registrá los motivos para detectar patrones.</div>'}</div></div>` };
  }

  // ── ⭐ Clientes actuales: portfolio para mandar por WhatsApp (links + servicios) ──
  // Vive en Ventas (growth/portfolio) para que también lo vea el rol Solo Ventas.
  const PF = () => Store.all('growth','portfolio').sort((a,b)=>(a.orden??999)-(b.orden??999) || a.name.localeCompare(b.name));
  const pfLinks = c => [['🌐', c.web], ['📸', c.instagram], ...String(c.otros||'').split('\n').map(l=>l.trim()).filter(Boolean).map(l=>{ const i = l.search(/https?:\/\//); return i>0 ? ['🔗 '+l.slice(0,i).replace(/[:\-–\s]+$/,''), l.slice(i).trim()] : ['🔗', l]; })].filter(x=>x[1]);
  const pfServ = c => [...(c.units||[]).map(u=>App.unit(u).label), ...String(c.extra||'').split(',').map(x=>x.trim()).filter(Boolean)];
  const fixUrl = u => !u ? '' : /^https?:\/\//i.test(u) ? u : 'https://'+u.replace(/^@/,'instagram.com/');
  function pfTexto(list, intro){
    const L = intro ? [intro, ''] : [];
    list.forEach((c,i)=>{ if(i) L.push('');
      L.push(`*${c.name}*${c.rubro?` — ${c.rubro}`:''}`);
      const sv = pfServ(c); if(sv.length) L.push(`✅ ${sv.join(' · ')}`);
      pfLinks(c).forEach(([ic,u])=>L.push(`${ic} ${fixUrl(u)}`)); });
    return L.join('\n');
  }
  // Links públicos encontrados (web e Instagram oficiales). Se usan para completar los que están vacíos.
  const LINKS_CONOCIDOS = {
    mipileta:        { web:'mipileta.com.ar' },
    hidronorte:      { web:'https://hidronorte.com.ar/' },
    coarmi:          { web:'https://www.coarmi.com.ar/', instagram:'https://www.instagram.com/coarmi___/' },
    froz:            { web:'https://frozice.com/', instagram:'https://www.instagram.com/frozicearg/' },
    matchpointpadel: { web:'https://matchpointpadel.com.ar/' },
    matchpoint:      { web:'https://matchpointpadel.com.ar/' },
  };
  // Links que se corrigieron: si el cliente tiene el viejo, se reemplaza por el correcto
  const LINKS_VIEJOS = ['instagram.com/froz.heladeriabar', 'hidronorte.com.ar', 'coarmi.com.ar'];
  const pfKey = x => (x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');
  function pfCompletar(){ let n = 0;
    PF().forEach(c=>{ const k = LINKS_CONOCIDOS[pfKey(c.name)]; if(!k) return; const patch = {};
      const viejo = v => !v || LINKS_VIEJOS.includes(v);
      if(k.web && viejo(c.web) && c.web!==k.web) patch.web = k.web; if(k.instagram && viejo(c.instagram) && c.instagram!==k.instagram) patch.instagram = k.instagram;
      if(Object.keys(patch).length){ Store.upsert('growth','portfolio',{ id:c.id, ...patch }); n++; } });
    return n; }
  function viewPortfolio(){
    const all = PF(), list = all.filter(c=>c.visible!==false && App.matchUnit(c.units||[]));
    const ocultos = all.filter(c=>c.visible===false).length;
    const puedeOps = window.Ops && App.me()?.role!=='ventas';
    return { html:`<div class="toolbar"><div class="small muted grow">Los clientes con los que trabajamos, con sus links y lo que hacemos para cada uno. Filtrá por servicio arriba (por ejemplo, solo <b>Web</b>) y copiá para mandar por WhatsApp.</div>
        ${puedeOps?'<button class="btn g" onclick="Growth.pfSync()">⟳ Traer de Operaciones</button>':`<button class="btn g" onclick="Growth.pfLinks()">🔗 Completar links</button>`}<button class="btn g" onclick="Growth.pfEdit()">＋ Cliente</button>
        <button class="btn p" ${list.length?'':'disabled'} onclick="Growth.pfCopyAll()">📋 Copiar ${list.length===all.length?'todos':`estos ${list.length}`}</button></div>
      ${list.length ? `<div class="grid g2">${list.map(c=>{ const lk = pfLinks(c); return `<div class="card"><div class="card-h"><h3>${esc(c.name)}</h3>${c.rubro?`<span class="sub">${esc(c.rubro)}</span>`:''}<span class="grow"></span>
          <button class="btn xs g" title="Copiar para WhatsApp" onclick="Growth.pfCopy('${c.id}')">📋 Copiar</button><button class="icon-btn" title="Editar" onclick="Growth.pfEdit('${c.id}')">✎</button></div>
          <div class="row wrap" style="gap:6px;margin-bottom:10px">${App.unitTags(c.units||[])}${String(c.extra||'').split(',').map(x=>x.trim()).filter(Boolean).map(x=>`<span class="tag">${esc(x)}</span>`).join(' ')}</div>
          ${lk.length?`<div class="list">${lk.map(([ic,u])=>`<div class="li" style="padding:6px 0"><span style="min-width:24px">${esc(ic)}</span><a class="grow small ellip" href="${esc(UI.safeUrl(fixUrl(u)))}" target="_blank">${esc(fixUrl(u).replace(/^https?:\/\/(www\.)?/,''))}</a><button class="icon-btn" title="Copiar link" onclick="UI.copy(${esc(JSON.stringify(fixUrl(u)))})">📋</button></div>`).join('')}</div>`
            :'<div class="small faint">Sin links todavía. Tocá ✎ para cargar la web, el Instagram u otros.</div>'}</div>`; }).join('')}</div>`
        : `<div class="empty">${all.length?'No hay clientes con ese servicio.':`Todavía no hay clientes cargados.${puedeOps?' Tocá “⟳ Traer de Operaciones” para sumar los activos.':''}`}</div>`}
      ${ocultos?`<p class="xs faint" style="margin-top:12px">${ocultos} cliente${ocultos!==1?'s':''} oculto${ocultos!==1?'s':''} (no se copian). Editalos para volver a mostrarlos.</p>`:''}` };
  }

  function viewTemplates(){
    const tpls = templates();
    return { html:`<div class="toolbar"><div class="small muted grow">Plantillas para armar mensajes en un clic. Variables: <code>{saludo}</code> <code>{nombre}</code> <code>{empresa}</code> <code>{oportunidad}</code> <code>{pieza}</code> <code>{aporte}</code> <code>{yo}</code> — se completan con los datos de cada prospecto.</div>
      <button class="btn g" onclick="Growth.editTemplate()">＋ Plantilla</button></div>
      <div class="grid g2">${tpls.map(t=>`<div class="card"><div class="card-h"><h3>${esc(t.name)}</h3><span class="grow"></span><button class="btn xs g" onclick="Growth.editTemplate('${t.id}')">✎ Editar</button></div><div class="small muted prewrap">${esc(t.text)}</div></div>`).join('')}</div>` };
  }

  function viewMetrics(){
    const leads = L().filter(inUnit);
    const won = leads.filter(l=>l.stage==='ganado'), lost = leads.filter(l=>l.stage==='perdido');
    const contacted = leads.filter(l=>(l.touches||0)>0 || stageIdx(l.stage)>=1);
    const rate = won.length+lost.length ? Math.round(won.length/(won.length+lost.length)*100) : null;
    const reply = contacted.length ? Math.round(leads.filter(l=>['reunion','ppt','propuesta','negociacion','ganado'].includes(l.stage)).length/contacted.length*100) : null;
    const cycle = won.filter(l=>l.stageAt&&l.createdAt).map(l=>UI.diffDays(UI.day(l.createdAt), UI.day(l.stageAt)));
    const avgCycle = cycle.length ? Math.round(cycle.reduce((a,b)=>a+b,0)/cycle.length) : null;
    const touches = Store.all('growth','interactions').filter(t=>t.type!=='etapa');
    const funnel = STAGES.filter(s=>OPEN.includes(s[0])||s[0]==='ganado').map(s=>({ s, n:leads.filter(l=>l.stage===s[0] || (stageIdx(l.stage)>stageIdx(s[0]) && !['perdido','ex'].includes(l.stage))).length }));
    const max = Math.max(1, ...funnel.map(f=>f.n));
    const bySrc = {}; leads.forEach(l=>{ const k = l.source||'Sin dato'; bySrc[k] = bySrc[k]||{ n:0, adv:0 }; bySrc[k].n++; if(['reunion','ppt','propuesta','negociacion','ganado'].includes(l.stage)) bySrc[k].adv++; });
    return { html:`<div class="grid g4" style="margin-bottom:22px">
      <div class="card kpi"><div class="l">Prospectos abiertos</div><div class="v">${leads.filter(l=>OPEN.includes(l.stage)).length}</div><div class="s">${contacted.length} ya contactados</div></div>
      <div class="card kpi"><div class="l">Tasa de respuesta</div><div class="v" style="color:var(--blue-l)">${reply!=null?reply+'%':'—'}</div><div class="s">contactados que llegaron a reunión</div></div>
      <div class="card kpi"><div class="l">Tasa de cierre</div><div class="v" style="color:var(--green)">${rate!=null?rate+'%':'—'}</div><div class="s">${won.length} ganados · ${lost.length} perdidos</div></div>
      <div class="card kpi"><div class="l">Ciclo de venta</div><div class="v">${avgCycle!=null?avgCycle+' d':'—'}</div><div class="s">de alta a cierre</div></div></div>
      <div class="grid g2"><div class="card"><div class="card-h"><h3>Embudo</h3><span class="sub">cuántos llegaron a cada etapa</span></div>
        ${funnel.map(f=>`<div style="margin-bottom:12px"><div class="row small"><span class="grow">${f.s[2]} ${f.s[1]}</span><b>${f.n}</b></div><div class="bar" style="height:12px"><div style="width:${f.n/max*100}%"></div></div></div>`).join('')}</div>
      <div class="col" style="gap:18px"><div class="card"><div class="card-h"><h3>¿De dónde vienen las mejores oportunidades?</h3></div>
        ${Object.entries(bySrc).sort((a,b)=>b[1].n-a[1].n).map(([k,v])=>`<div style="margin-bottom:10px"><div class="row small"><span class="grow b">${esc(k)}</span><span class="faint">${v.adv}/${v.n} avanzaron</span></div><div class="bar"><div style="width:${v.n?v.adv/v.n*100:0}%;background:var(--green)"></div></div></div>`).join('')||'<div class="small faint">Sin datos</div>'}</div>
      <div class="card"><div class="card-h"><h3>Actividad comercial reciente</h3><span class="sub">${touches.filter(t=>UI.day(t.at)>=Game.weekStart()).length} esta semana</span></div>
        <div class="list">${touches.sort((a,b)=>b.at.localeCompare(a.at)).slice(0,8).map(t=>{ const l = Store.get('growth','leads',t.leadId); return `<div class="li">${UI.avatar(App.member(t.by),'sm')}<div class="grow"><div class="small b ellip">${esc(l?.company||'—')}</div><div class="xs faint ellip">${esc(label([...TOUCH,...TOUCH_ALL],t.type))} · ${esc(t.text||'')}</div></div><span class="xs faint">${UI.ago(t.at)}</span></div>`; }).join('')||'<div class="small faint">Sin actividad</div>'}</div></div></div></div>` };
  }

  // ── Presentación (PPT) ──────────────────────────────────────────────────────
  function brief(l){
    return [`PROPUESTA ANM · ${l.company}`, '',
      `Contacto: ${[l.contactName, l.role].filter(Boolean).join(' — ')||'—'}`, `Rubro: ${l.industry||'—'}${l.city?' · '+l.city:''}`, '',
      'POR QUÉ NOS INTERESA', l.why||'—', '', 'OPORTUNIDAD QUE VEMOS', l.gap||'—', '', 'CON QUÉ ENTRARÍAMOS', l.pieza||'—', '',
      'LO QUE LES APORTAMOS', aporteOf(l), '', `Enfoque: ${PITCH[l.pitch]?.t||'—'}`, '',
      'ESTRUCTURA SUGERIDA DE LA PPT', '1. Quiénes somos (ANM + caso MiPileta)', '2. Lo que vimos de su marca (diagnóstico)', '3. La oportunidad', '4. Propuesta: qué haríamos los primeros 90 días', '5. Equipo y forma de trabajo', '6. Próximos pasos'].join('\n');
  }
  function pptCard(l){
    const st = l.pptStatus || (l.stage==='ppt'?'armar':'');
    const task = l.pptTaskId && Store.get('ops','tasks',l.pptTaskId);
    return `<div class="card" style="border-color:color-mix(in srgb,var(--purple) 45%,transparent)"><div class="card-h"><h3>🖼️ Presentación (PPT)</h3><span class="grow"></span>
        <select class="inp sm" onchange="Growth.setPpt('${l.id}',{pptStatus:this.value})"><option value="">—</option>${PPT_ST.map(([k,t])=>`<option value="${k}" ${k===st?'selected':''}>${t}</option>`).join('')}</select></div>
      <div class="row wrap" style="gap:8px;margin-bottom:12px">
        <input class="inp grow" style="min-width:220px" placeholder="Link a la PPT (Canva, Google Slides, Drive…)" value="${esc(l.pptLink||'')}" onchange="Growth.setPpt('${l.id}',{pptLink:this.value.trim()})">
        ${l.pptLink?`<a class="btn sm g" target="_blank" href="${esc(UI.safeUrl(l.pptLink))}">Abrir ↗</a>`:''}</div>
      <div class="row wrap" style="gap:8px"><button class="btn sm g" onclick="Growth.copyBrief('${l.id}')">📋 Copiar brief para la PPT</button>
        ${task?`<a class="btn sm g" href="#/ops/tareas">✅ Tarea: ${esc(task.status==='done'?'hecha':App.member(task.assigneeId)?.name||'sin asignar')}</a>`:`<button class="btn sm g" onclick="Growth.pptTask('${l.id}')">＋ Crear tarea “Armar PPT”</button>`}
        ${l.stage==='ppt'&&st==='lista'?`<button class="btn sm p" onclick="Growth.setStage('${l.id}','propuesta')">📄 Marcar como presentada</button>`:''}</div>
      <p class="xs faint" style="margin-top:10px">El brief junta la oportunidad, la pieza de entrada y lo que les aportamos, listo para pegar en Canva o Slides.</p></div>`;
  }

  // ── Ficha del prospecto ─────────────────────────────────────────────────────
  function leadDetail(id){
    const l = Store.get('growth','leads',id);
    if(!l) return { title:'Contacto', html:'<div class="empty">No encontrado. <a href="#/crecimiento">Volver</a></div>' };
    const st = stage(l.stage), wa = waNumber(l);
    const touches = Store.all('growth','interactions').filter(t=>t.leadId===id).sort((a,b)=>b.at.localeCompare(a.at));
    const links = [l.web&&`<a href="${esc(UI.safeUrl(l.web))}" target="_blank">🌐 Web</a>`, l.email&&`<a href="mailto:${esc(l.email)}">✉️ ${esc(l.email)}</a>`,
      wa&&`<a href="${UI.waLink('',wa)}" target="_blank">💬 WhatsApp</a>`, l.phone&&`<span>📞 ${esc(l.phone)}</span>`,
      l.linkedin&&`<a href="${esc(UI.safeUrl(l.linkedin))}" target="_blank">in LinkedIn</a>`, l.instagram&&`<a href="https://instagram.com/${esc(l.instagram.replace('@',''))}" target="_blank">📷 ${esc(l.instagram)}</a>`].filter(Boolean);
    const pitch = PITCH[l.pitch];
    const html = `<div class="row" style="margin-bottom:20px"><a href="#/crecimiento" class="btn g sm">← Ventas</a></div>
      <div class="hero" style="margin-bottom:22px"><div class="grow"><div class="row wrap"><span class="tag">${st[2]} ${st[1]}</span>${l.rank?`<span class="tag t-blue">Hunter #${l.rank}</span>`:''}${l.validate?'<span class="tag t-yellow">Validar tamaño y dueño antes</span>':''}</div>
        <h2 style="margin-top:8px">${esc(l.company)}</h2>
        <div class="small muted" style="margin-top:6px">${esc([l.contactName && (l.contactName+(l.role?' ('+l.role+')':'')), l.industry, l.city].filter(Boolean).join(' · '))}</div>
        <div class="row wrap small" style="margin-top:10px;gap:14px">${links.join('')}</div>
        <div class="row" style="margin-top:14px;gap:12px"><span class="xs faint b">GANAS DE TRABAJAR CON ELLOS</span>${flames(l.ganas, id)}</div></div>
        <div class="col" style="align-items:stretch;min-width:220px"><button class="btn p" onclick="Growth.compose('${id}')">✉️ Armar y mandar mensaje</button>
          <select class="inp" onchange="Growth.setStage('${id}',this.value)">${STAGES.map(x=>`<option value="${x[0]}" ${x[0]===l.stage?'selected':''}>${x[2]} ${x[1]}</option>`).join('')}</select>
          <div class="row"><button class="btn g sm grow" onclick="Growth.logTouch('${id}')">＋ Registrar contacto</button><button class="btn g sm" onclick="Growth.editLead('${id}')">✎</button></div>
          ${['reunion','ppt','propuesta','negociacion'].includes(l.stage)?`<button class="btn ok" onclick="if(confirm('¿${esc(l.company).replace(/'/g,'')} ya es cliente? Pasa a Operaciones.'))Growth.setStage('${id}','ganado')">🏆 ¡Es cliente!</button>`:''}</div></div>
      <div class="grid g3"><div class="span2 col" style="gap:18px">
        ${l.stage==='ganado'?`<div class="alert info" style="margin:0;border-color:var(--green);background:var(--green-d)"><div class="ai">🏆</div><div class="grow"><div class="at">¡Es cliente!</div><div class="ad">Ya pasó a Operaciones: el seguimiento, tareas y calendario siguen ahí.</div></div>${l.opsClientId?`<a class="btn sm ok" href="#/ops/cliente/${l.opsClientId}">Ver en Operaciones →</a>`:`<button class="btn sm ok" onclick="Growth.toClient('${id}')">Crear en Operaciones</button>`}</div>`:''}
        ${['reunion','ppt','propuesta','negociacion'].includes(l.stage)||l.pptLink?pptCard(l):''}
        ${l.nextFollowUp||l.nextAction?`<div class="alert ${l.nextFollowUp&&l.nextFollowUp<UI.today()?'danger':'info'}" style="margin:0"><div class="ai">📞</div><div class="grow"><div class="at">${esc(l.nextAction||'Hacer seguimiento')}</div><div class="ad">${l.nextFollowUp?UI.fdate(l.nextFollowUp,{abs:true}):'Sin fecha'}${l.touches?` · ${l.touches} toque${l.touches>1?'s':''} hechos`:''}</div></div>${l.nextFollowUp?`<button class="btn sm g" onclick="Growth.snooze('${id}')">⏰ Posponer / sacar</button>`:''}</div>`:''}
        <div class="card"><div class="card-h"><h3>💪 Lo que le podemos aportar</h3>${pitch?`<span class="tag t-purple">${pitch.e} ${esc(pitch.t)}</span>`:''}<span class="grow"></span><button class="btn xs g" onclick="Growth.editLead('${id}')">Editar</button></div>
          ${l.gap?`<div class="xs faint b" style="margin-bottom:4px">OPORTUNIDAD QUE VEMOS</div><div class="small" style="margin-bottom:14px">${esc(l.gap)}</div>`:''}
          ${l.pieza?`<div class="xs faint b" style="margin-bottom:4px">CON QUÉ ENTRARÍAMOS</div><div class="small" style="margin-bottom:14px">${esc(l.pieza)}</div>`:''}
          <div class="xs faint b" style="margin-bottom:4px">PUNTOS FUERTES DE ANM PARA ELLOS</div><div class="small prewrap">${esc(aporteOf(l))}</div></div>
        <div class="card"><div class="card-h"><h3>Historial de contactos</h3><span class="sub">${touches.length}</span></div>
          ${touches.length?`<div class="tl">${touches.map(t=>`<div class="tl-i"><div class="when">${UI.fdate(UI.day(t.at),{abs:true})} · ${esc(label([...TOUCH,...TOUCH_ALL],t.type))} · ${esc(App.member(t.by)?.name||'')}</div><div class="small prewrap">${esc(t.text||'')}</div></div>`).join('')}</div>`:'<div class="empty small">Todavía no hubo contacto. Arrancá con “✉️ Armar y mandar mensaje”.</div>'}</div>
      </div><div class="col" style="gap:18px">
        ${l.why?`<div class="card small"><div class="card-h"><h3>¿Por qué nos interesa?</h3></div><div class="muted">${esc(l.why)}</div></div>`:''}
        <div class="card small"><div class="card-h"><h3>Datos</h3></div>
          <div class="list">${[...(l.channel?[['Canal',l.channel]]:[]),...(l.service?[['Servicio',l.service]]:[]),...(l.lastContact?[['Último contacto',UI.fdate(l.lastContact,{abs:true})]]:[]),...(l.notes?[['Notas',l.notes]]:[]),['Fuente',l.source||'—'],['Responsable',App.member(l.ownerId)?.name||'—'],['Alta',UI.fdate(UI.day(l.createdAt),{abs:true})],['En esta etapa',l.stageAt?UI.ago(l.stageAt):'—'],
            ...(l.lostReason?[['Motivo de pérdida',l.lostReason]]:[]),...(l.churnReason?[['Motivo de baja',l.churnReason]]:[])].map(([k,v])=>`<div class="li"><span class="faint grow">${k}</span><b>${esc(v)}</b></div>`).join('')}</div>
          ${l.alt?`<div class="xs muted" style="margin-top:10px"><b>Otros contactos:</b> ${esc(l.alt)}</div>`:''}</div>
        ${l.notes?`<div class="card"><div class="card-h"><h3>Notas</h3></div><div class="small prewrap muted">${esc(l.notes)}</div></div>`:''}
      </div></div>`;
    return { title:l.company, crumb:'Ventas · Prospecto', html };
  }

  // ── Acciones ────────────────────────────────────────────────────────────────
  const Growth = {
    pfLinks(){ const m = pfCompletar(); UI.toast(m ? `Links completados en ${m} cliente${m!==1?'s':''}` : 'No había links para completar','🔗'); App.render(); },
    pfCopy(id){ const c = Store.get('growth','portfolio',id); if(c){ UI.copy(pfTexto([c])); UI.toast('Copiado: pegalo en WhatsApp','📋'); } },
    pfCopyAll(){ const list = PF().filter(c=>c.visible!==false && App.matchUnit(c.units||[])); UI.copy(pfTexto(list, 'Algunos clientes con los que trabajamos 👇')); UI.toast(`${list.length} clientes copiados: pegalo en WhatsApp`,'📋'); },
    pfEdit(id){
      const c = id ? Store.get('growth','portfolio',id) : { units:[], visible:true };
      UI.form({ title: id ? `✎ ${c.name}` : '＋ Cliente actual', values:{ ...c, oculto: c.visible===false }, fields:[
        { k:'name', label:'Nombre', req:true, half:true }, { k:'rubro', label:'Rubro', half:true, placeholder:'Ej: piletas, gastronomía' },
        { k:'units', label:'Qué le hacemos', type:'multi', options:App.unitOpts() },
        { k:'extra', label:'Otros servicios (separados por coma)', placeholder:'Ej: Tienda online, Fotografía de producto' },
        { k:'web', label:'Página web', half:true, placeholder:'mipileta.com.ar' }, { k:'instagram', label:'Instagram', half:true, placeholder:'instagram.com/mipileta o @mipileta' },
        { k:'otros', label:'Otros links (uno por línea, con nombre si querés)', type:'textarea', rows:3, placeholder:'Landing navidad: https://…\nCaso de éxito: https://…' },
        { k:'oculto', label:'', type:'check', text:'Ocultar (no se muestra ni se copia)' },
      ], danger: id ? { label:'Eliminar', confirm:`¿Sacar a ${c.name} de Clientes actuales?`, fn:()=>{ Store.remove('growth','portfolio',id); App.render(); } } : null,
      onSubmit:v=>{ const vis = !v.oculto; delete v.oculto; Store.upsert('growth','portfolio',{ ...(id?{ id }:{}), ...v, visible:vis }); App.render(); } });
    },
    // Suma los clientes activos de Operaciones que todavía no están (con sus servicios); no pisa lo cargado
    pfSync(){
      if(!window.Ops) return;
      const norm = x => (x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');
      const ya = PF(); let n = 0;
      Ops.activeClients().filter(c=>!Ops.isOneShot(c)).forEach(c=>{
        if(ya.some(p=>p.opsClientId===c.id || norm(p.name)===norm(c.name))) return;
        Store.upsert('growth','portfolio',{ name:c.name, units:c.units||[], opsClientId:c.id, visible:true }); n++; });
      const m = pfCompletar();
      UI.toast(n||m ? `${n?`${n} cliente${n!==1?'s':''} sumado${n!==1?'s':''}`:'Clientes al día'}${m?` · links completados en ${m}`:''}. Revisá los que faltan con ✎` : 'Ya estaban todos','⭐'); App.render();
    },
    // Posponer o sacar un seguimiento (para no saturar, darle más tiempo, recontactar en un mes…)
    snooze(id){
      const l = Store.get('growth','leads',id); if(!l) return;
      const t = UI.today(), opts = [[7,'En 1 semana'],[14,'En 2 semanas'],[30,'En 1 mes'],[60,'En 2 meses'],[90,'En 3 meses']];
      const box = UI.modal(`<h2>⏰ Seguimiento de ${esc(l.company)}<button class="icon-btn x" data-close>✕</button></h2>
        <div class="small muted" style="margin:-6px 0 12px">${l.nextFollowUp?`Hoy está para el <b>${UI.fdate(l.nextFollowUp,{abs:true})}</b>.`:'No tiene fecha de seguimiento.'} ¿Cuándo lo volvemos a contactar?</div>
        <div class="fld"><label>Motivo (opcional)</label><input class="inp" id="sz-why" placeholder="Ej: no saturarlo, nos pidió más tiempo, cierran el año…"></div>
        <div class="list">${opts.map(([d,lab])=>`<div class="li click" data-d="${d}"><span>📅</span><div class="grow b small">${lab}</div><span class="xs faint">${UI.fdate(UI.addDays(t,d),{abs:true})}</span></div>`).join('')}
          <div class="li"><span>🗓️</span><div class="grow b small">Otra fecha</div><input type="date" class="inp sm" id="sz-date" style="width:auto" min="${t}"><button class="btn xs p" id="sz-go">Listo</button></div>
          <div class="li click" data-d="none"><span>🚫</span><div class="grow"><div class="b small" style="color:var(--red)">Sacar el seguimiento</div><div class="xs faint">Deja de aparecer en “Tu foco de hoy” y en alertas. Podés volver a ponerle fecha cuando quieras.</div></div></div></div>`);
      const apply = fecha => {
        const why = box.querySelector('#sz-why').value.trim();
        Store.upsert('growth','leads',{ id, nextFollowUp:fecha||'' });
        Store.upsert('growth','interactions',{ leadId:id, at:new Date().toISOString(), by:App.me().id, type:'etapa',
          text: fecha ? `⏰ Seguimiento pospuesto al ${UI.fdate(fecha,{abs:true})}${why?' · '+why:''}` : `🚫 Se sacó el seguimiento${why?' · '+why:''}` });
        UI.close(true); UI.toast(fecha ? `Lo recontactamos el ${UI.fdate(fecha,{abs:true})}` : 'Seguimiento sacado','⏰'); App.render();
      };
      box.querySelectorAll('[data-d]').forEach(el=>el.onclick = ()=>apply(el.dataset.d==='none' ? '' : UI.addDays(t, +el.dataset.d)));
      box.querySelector('#sz-go').onclick = ()=>{ const v = box.querySelector('#sz-date').value; if(!v) return UI.toast('Elegí una fecha','📅'); apply(v); };
    },
    // ⟳ Traer del Sheet: la lista de Ventas pasa a ser igual a la hoja "Base" del Sheet comercial
    async syncSheet(){
      const id = sheetId(sheetUrl());
      UI.toast('Leyendo el Sheet…','⟳');
      try{
        const r = await fetch(`https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&sheet=Base`);
        if(!r.ok) throw new Error('El Sheet respondió '+r.status);
        Growth.previewSheet(await r.text());
      }catch(e){ Growth.sheetManual(e.message); }
    },
    // Si Google no deja leerlo directo: se sube el CSV descargado (Archivo → Descargar → CSV, hoja Base)
    sheetManual(err){
      const box = UI.modal(`<h2>⟳ Traer del Sheet<button class="icon-btn x" data-close>✕</button></h2>
        <div class="alert warn" style="margin-bottom:12px"><div class="ai">⚠️</div><div class="ad">No pude leer el Sheet directo${err?` (${esc(err)})`:''}. Revisá que esté compartido como <b>“Cualquier persona con el enlace · Lector”</b>, o subí el CSV: en el Sheet, abrí la hoja <b>Base</b> → Archivo → Descargar → CSV.</div></div>
        <div class="fld"><label>Link del Sheet</label><input class="inp" id="sh-url" value="${esc(sheetUrl())}"></div>
        <div class="fld"><label>…o subí el CSV de la hoja Base</label><input class="inp" type="file" id="sh-file" accept=".csv,text/csv"></div>
        <div class="mfoot"><button class="btn g" data-close>Cancelar</button><button class="btn p" id="sh-go">Continuar</button></div>`);
      box.querySelector('#sh-go').onclick = ()=>{
        const url = box.querySelector('#sh-url').value.trim(), f = box.querySelector('#sh-file').files[0];
        if(url && url!==sheetUrl()) Store.setSetting('salesSheet', url);
        if(f){ const rd = new FileReader(); rd.onload = ()=>{ UI.close(true); Growth.previewSheet(rd.result); }; rd.readAsText(f); }
        else { UI.close(true); Growth.syncSheet(); }
      };
    },
    previewSheet(csv){
      let rows; try{ rows = sheetToLeads(csv); }catch(e){ return Growth.sheetManual(e.message); }
      if(!rows.length) return Growth.sheetManual('la hoja Base no tiene empresas');
      const actuales = L(), key = l => normTxt(l.company);
      const nuevas = rows.filter(r=>!actuales.some(l=>key(l)===key(r))), cambian = rows.filter(r=>actuales.some(l=>key(l)===key(r)));
      const salen = actuales.filter(l=>!rows.some(r=>key(r)===key(l)));
      const box = UI.modal(`<h2>⟳ Traer del Sheet<button class="icon-btn x" data-close>✕</button></h2>
        <p class="small muted" style="margin-bottom:12px">Ventas va a quedar igual que el Sheet (${rows.length} empresas).</p>
        <div class="list"><div class="li"><b class="grow">＋ Nuevas</b><span>${nuevas.length}</span></div><div class="li"><b class="grow">↻ Se actualizan</b><span>${cambian.length}</span></div>
          <div class="li"><b class="grow" style="color:var(--red)">🗑 Se quitan (no están en el Sheet)</b><span>${salen.length}</span></div></div>
        ${salen.length?`<details style="margin-top:10px"><summary class="small muted" style="cursor:pointer">Ver las que se quitan</summary><div class="small" style="margin-top:6px">${salen.map(l=>esc(l.company)).join(' · ')}</div></details>`:''}
        <div class="mfoot"><button class="btn g" data-close>Cancelar</button><button class="btn p" id="sh-ok">Actualizar Ventas</button></div>`);
      box.querySelector('#sh-ok').onclick = ()=>{
        const now = new Date().toISOString(), me = App.me()?.id;
        rows.forEach(r=>{ const ex = actuales.find(l=>key(l)===key(r));
          const changed = ex && ex.stage!==r.stage;
          Store.upsert('growth','leads',{ ...(ex ? { id:ex.id } : { ownerId:me, ganas:3, createdAt: r.loadedAt ? r.loadedAt+'T12:00:00' : now }), ...r, ...(changed||!ex ? { stageAt:now } : {}) }); });
        salen.forEach(l=>{ Store.remove('growth','leads',l.id); Store.all('growth','interactions').filter(x=>x.leadId===l.id).forEach(x=>Store.remove('growth','interactions',x.id)); });
        Store.setSetting('salesSheetAt', now);
        UI.close(true); UI.toast(`Ventas actualizado: ${rows.length} empresas`,'✅'); App.render();
      };
    },
    STAGES, OPEN, alerts,
    copyBrief(id){ UI.copy(brief(Store.get('growth','leads',id))); },
    setPpt(id, patch){
      const l = Store.get('growth','leads',id);
      Store.upsert('growth','leads',{ id, ...patch });
      if(patch.pptStatus==='presentada' && l.stage==='ppt') return Growth.setStage(id,'propuesta');
      if(patch.pptStatus==='lista' && l.pptStatus!=='lista'){ Game.log('lead_advance', `PPT lista: ${l.company}`, { icon:'🖼️' }); }
      App.render();
    },
    pptTask(id, quiet){
      const l = Store.get('growth','leads',id); if(!l || (l.pptTaskId && Store.get('ops','tasks',l.pptTaskId))) return;
      const t = Store.upsert('ops','tasks',{ title:`Armar PPT para ${l.company}`, clientId:'', unit:(l.units||[])[0]||'', assigneeId:l.ownerId||App.me().id, due:UI.addDays(UI.today(),3), status:'todo', priority:'alta', desc:brief(l)+`\n\nFicha: #/crecimiento/lead/${id}` });
      Store.upsert('growth','leads',{ id, pptTaskId:t.id, pptStatus:l.pptStatus||'armar' });
      if(t.assigneeId!==App.me().id) App.notify(t.assigneeId, `🖼️ Te toca armar la PPT para ${l.company} (para el ${UI.fdate(t.due,{abs:true})})`, '#/crecimiento/lead/'+id);
      if(!quiet){ UI.toast('Tarea “Armar PPT” creada','🖼️'); App.render(); }
    },
    // Crea (o vincula) el cliente en Operaciones
    toClient(id){
      const l = Store.get('growth','leads',id); if(!l) return;
      let c = Store.all('ops','clients').find(x=>x.name.toLowerCase()===l.company.toLowerCase());
      if(!c){
        const status = 'Cliente nuevo — viene del CRM. ¡Arranca el onboarding!';
        c = Store.upsert('ops','clients',{ name:l.company, units:l.units?.length?l.units:['otros'], ownerId:l.ownerId, health:'ok', active:true, contactName:l.contactName, contactPhone:l.whatsapp||l.phone, contactEmail:l.email, link:l.pptLink||'', notes:[l.gap&&'Oportunidad: '+l.gap, l.pieza&&'Entramos con: '+l.pieza, l.notes].filter(Boolean).join('\n'), status });
        Store.upsert('ops','updates',{ clientId:c.id, at:new Date().toISOString(), by:App.me().id, health:'ok', text:status });
        Store.upsert('ops','tasks',{ title:`Onboarding de ${l.company}: kickoff, accesos y brief`, clientId:c.id, unit:(l.units||[])[0]||'', assigneeId:l.ownerId||App.me().id, due:UI.addDays(UI.today(),5), status:'todo', priority:'alta' });
      } else if(c.active===false) Store.upsert('ops','clients',{ id:c.id, active:true });
      Store.upsert('growth','leads',{ id, opsClientId:c.id });
      UI.toast(`${l.company} pasó a Operaciones como cliente`,'🗂️');
      if(App.isAdmin()) setTimeout(()=>UI.toast('Recordá cargar su retainer en Finanzas','💡'), 900);
      App.render();
    },
    setQ(v){ q = v; qRender(); },
    setStageF(v){ stageF = v; App.render(); }, setGanasF(v){ ganasF = v; App.render(); },
    setGanas(id, n){ const l = Store.get('growth','leads',id); Store.upsert('growth','leads',{ id, ganas: l.ganas===n ? n-1 : n }); App.render(); },

    // Armador de mensajes: elige plantilla, completa datos, manda por el canal y registra el toque
    compose(id, tplId){
      const l = Store.get('growth','leads',id); if(!l) return;
      const tpls = templates();
      const def = tplId || (l.stage==='ex' ? 't4' : tpls[Math.min(l.touches||0, 2)]?.id) || tpls[0].id;
      const wa = waNumber(l);
      const box = UI.modal(`<h2>✉️ Mensaje para ${esc(l.company)}<button class="icon-btn x" data-close>✕</button></h2>
        <div class="fld"><label>Plantilla</label><select class="inp" id="cm-tpl">${tpls.map(t=>`<option value="${t.id}" ${t.id===def?'selected':''}>${esc(t.name)}</option>`).join('')}</select></div>
        <div class="fld"><label>Mensaje (podés editarlo)</label><textarea class="inp" id="cm-text" rows="11"></textarea></div>
        <div class="small muted" style="margin-bottom:12px">Para: <b>${esc(l.contactName||'—')}</b>${l.role?' · '+esc(l.role):''} ${wa?'· 💬 '+esc(wa):''} ${l.email?'· ✉️ '+esc(l.email):''}</div>
        <div class="row wrap">
          <button class="btn p" id="cm-wa" ${wa?'':'disabled style="opacity:.4" title="No hay WhatsApp cargado"'}>💬 WhatsApp</button>
          <button class="btn p" id="cm-mail" ${l.email?'':'disabled style="opacity:.4" title="No hay email cargado"'}>✉️ Email</button>
          <button class="btn g" id="cm-li">in LinkedIn</button>
          <button class="btn g" id="cm-copy">📋 Copiar</button></div>
        <p class="xs faint" style="margin-top:12px">Al enviar se registra el toque, pasa a “Contactado” y se agenda el próximo contacto en 4 días.</p>`, true);
      const ta = box.querySelector('#cm-text'), sel = box.querySelector('#cm-tpl');
      const load = ()=>{ ta.value = fill(tpls.find(t=>t.id===sel.value).text, l); };
      sel.onchange = load; load();
      const done = channel => { Growth.recordSend(id, channel, sel.options[sel.selectedIndex].text, ta.value); UI.close(true); };
      box.querySelector('#cm-wa').onclick = ()=>{ if(!wa) return; window.open(UI.waLink(ta.value, wa), '_blank'); done('whatsapp'); };
      box.querySelector('#cm-mail').onclick = ()=>{ if(!l.email) return; location.href = UI.mailLink(l.email, `${l.company} + ANM`, ta.value); done('email'); };
      box.querySelector('#cm-li').onclick = ()=>{ UI.copy(ta.value); window.open(UI.safeUrl(l.linkedin) || `https://www.linkedin.com/search/results/all/?keywords=${encodeURIComponent((l.contactName||'')+' '+l.company)}`, '_blank'); done('linkedin'); };
      box.querySelector('#cm-copy').onclick = ()=>{ UI.copy(ta.value); if(confirm('¿Lo registro como enviado?')) done('otro'); };
    },

    recordSend(id, channel, tplName, text){
      const l = Store.get('growth','leads',id);
      const n = (l.touches||0)+1;
      Store.upsert('growth','interactions',{ leadId:id, at:new Date().toISOString(), by:App.me().id, type:channel, text:`${tplName}\n\n${text}` });
      Store.upsert('growth','leads',{ id, touches:n, lastTouchAt:new Date().toISOString(), nextFollowUp:UI.addDays(UI.today(), 4),
        nextAction: n>=3 ? 'Último seguimiento: llamar o cerrar como “no avanzó”' : `${n+1}º toque` });
      Game.log('interaction', `Mensaje a ${l.company} (${n}º toque)`, { icon:'✉️' });
      if(l.stage==='objetivo') Growth.setStage(id, 'contactado', true); else App.render();
    },

    editLead(id, preset={}){
      const l = id ? Store.get('growth','leads',id) : { stage:'objetivo', ownerId:App.me().id, ganas:3, ...preset };
      UI.form({ title: id ? 'Editar prospecto' : 'Nuevo prospecto', values:{ ...l, aporte:l.aporte||'' }, wide:true, fields:[
        { k:'company', label:'Empresa / marca', req:true, half:true }, { k:'industry', label:'Rubro', half:true },
        { k:'contactName', label:'Persona de contacto', half:true }, { k:'role', label:'Cargo', half:true },
        { k:'email', label:'Email', type:'email', half:true }, { k:'whatsapp', label:'WhatsApp', half:true, placeholder:'5491112345678' },
        { k:'phone', label:'Teléfono', half:true }, { k:'city', label:'Zona / ciudad', half:true },
        { k:'web', label:'Web', half:true }, { k:'linkedin', label:'LinkedIn del contacto', half:true },
        { k:'stage', label:'Etapa', type:'select', options:STAGES.map(s=>[s[0],s[2]+' '+s[1]]), half:true }, { k:'source', label:'¿Cómo llegó?', type:'select', options:[['','—'],...SOURCES.map(s=>[s,s])], half:true },
        { k:'ganas', label:'Ganas de trabajar con ellos (1 a 5)', type:'select', options:[[1,'🔥'],[2,'🔥🔥'],[3,'🔥🔥🔥'],[4,'🔥🔥🔥🔥'],[5,'🔥🔥🔥🔥🔥']], half:true }, { k:'ownerId', label:'Responsable', type:'select', options:App.memberOpts(), half:true },
        { k:'pitch', label:'Enfoque de propuesta', type:'select', options:[['','—'],...Object.entries(PITCH).map(([k,p])=>[k,p.e+' '+p.t])], half:true },
        { k:'units', label:'Servicios de interés', type:'multi', options:App.unitOpts() },
        { k:'gap', label:'Oportunidad que vemos', type:'textarea', rows:2, placeholder:'Ej: la web tiene textos de plantilla; no hay campañas por necesidad…' },
        { k:'pieza', label:'Con qué entraríamos', type:'textarea', rows:2, placeholder:'Ej: mockup de home + campaña de una línea' },
        { k:'aporte', label:'Puntos fuertes que le aportamos (vacío = según el enfoque)', type:'textarea', rows:3 },
        { k:'nextAction', label:'Próxima acción', half:true }, { k:'nextFollowUp', label:'Fecha de contacto', type:'date', half:true },
        ...(l.stage==='ex' ? [{ k:'churnReason', label:'¿Por qué se fue?', half:true }, { k:'winbackDate', label:'Volver a contactar el', type:'date', half:true }] : []),
        { k:'notes', label:'Notas', type:'textarea', rows:3 },
      ], danger: id ? { label:'Eliminar', confirm:'¿Eliminar el prospecto y su historial?', fn:()=>{ Store.remove('growth','leads',id); App.go('#/crecimiento'); } } : null,
      onSubmit:v=>{
        v.ganas = +v.ganas || 0;
        const stageChanged = id && v.stage!==l.stage;
        const r = Store.upsert('growth','leads',{ ...l, ...v, stage:l.stage, stageAt:l.stageAt||new Date().toISOString() });
        if(!id){ Game.log('lead', `Nuevo prospecto: ${v.company}`, { icon:'🎯' }); if(v.stage!=='objetivo') Growth.setStage(r.id, v.stage, true); App.go('#/crecimiento/lead/'+r.id); }
        else if(stageChanged) Growth.setStage(id, v.stage);
        else App.render();
      } });
    },

    setStage(id, st, quiet){
      const l = Store.get('growth','leads',id); if(!l || l.stage===st) return;
      const extra = {};
      if(st==='perdido'){ const r = prompt(`¿Por qué no avanzó ${l.company}? (no respondió, timing, eligieron a otro…)`); if(r===null) return App.render(); extra.lostReason = r; extra.nextFollowUp = ''; }
      if(st==='ex'){ extra.churnedAt = UI.today(); extra.winbackDate = UI.addDays(UI.today(), 90); }
      if(st==='ganado') extra.nextFollowUp = '';
      if(st==='propuesta'){ extra.pptStatus = 'presentada'; extra.pptSentAt = UI.today(); extra.nextFollowUp = UI.addDays(UI.today(),3); extra.nextAction = 'Seguimiento de la propuesta'; }
      Store.upsert('growth','leads',{ id, stage:st, stageAt:new Date().toISOString(), ...extra });
      Store.upsert('growth','interactions',{ leadId:id, at:new Date().toISOString(), by:App.me().id, type:'etapa', text:`Etapa: ${stage(l.stage)[1]} → ${stage(st)[1]}` });
      if(st==='ppt'){ Growth.pptTask(id, true); UI.toast(`Tarea “Armar PPT” creada para ${l.company}`,'🖼️'); }
      if(st==='ganado'){
        Game.log('lead_won', `¡Ganamos a ${l.company}!`, { icon:'🏆' }); UI.confetti(140);
        App.notify('all', `🏆 ¡Nuevo cliente: ${l.company}!`, '#/crecimiento/lead/'+id);
        return Growth.toClient(id);
      } else if(stageIdx(st)>stageIdx(l.stage) && OPEN.includes(st) && !quiet) Game.log('lead_advance', `${l.company} → ${stage(st)[1]}`, { icon:'➡️' });
      App.render();
    },

    logTouch(id){
      const leads = L().filter(l=>l.stage!=='perdido').sort((a,b)=>a.company.localeCompare(b.company));
      if(!leads.length) return Growth.editLead();
      const l = id ? Store.get('growth','leads',id) : null;
      UI.form({ title:'Registrar contacto', submit:'Guardar', values:{ leadId:id||'', type:'llamada', nextFollowUp:UI.addDays(UI.today(),4), nextAction:l?.nextAction||'' }, fields:[
        ...(id ? [] : [{ k:'leadId', label:'Con quién', type:'select', options:leads.map(x=>[x.id,x.company]), req:true }]),
        { k:'type', label:'Canal', type:'select', options:TOUCH },
        { k:'text', label:'¿Qué pasó?', type:'textarea', req:true, rows:3, placeholder:'Atendió el dueño, pidió que le mandemos el caso MiPileta.' },
        { k:'nextAction', label:'Próxima acción', half:true }, { k:'nextFollowUp', label:'Próximo contacto', type:'date', half:true },
      ], onSubmit:v=>{
        const lid = id || v.leadId, lead = Store.get('growth','leads',lid);
        Store.upsert('growth','interactions',{ leadId:lid, at:new Date().toISOString(), by:App.me().id, type:v.type, text:v.text });
        Store.upsert('growth','leads',{ id:lid, nextAction:v.nextAction, nextFollowUp:v.nextFollowUp, touches:(lead.touches||0)+1, lastTouchAt:new Date().toISOString() });
        Game.log('interaction', `Contacto con ${lead.company}`, { icon:'🤝' });
        if(lead.stage==='objetivo') Growth.setStage(lid,'contactado', true); else App.render();
      } });
    },

    editTemplate(id){
      const tpls = templates(), t = id ? tpls.find(x=>x.id===id) : { name:'', text:'{saludo}, ' };
      UI.form({ title: id ? 'Editar plantilla' : 'Nueva plantilla', values:t, fields:[
        { k:'name', label:'Nombre', req:true }, { k:'text', label:'Texto', type:'textarea', rows:10, req:true, hint:'Variables: {saludo} {nombre} {empresa} {oportunidad} {pieza} {aporte} {yo}' },
      ], danger: id ? { label:'Eliminar', confirm:'¿Eliminar la plantilla?', fn:()=>{ Store.setSetting('msgTemplates', tpls.filter(x=>x.id!==id)); App.render(); } } : null,
      onSubmit:v=>{ Store.setSetting('msgTemplates', id ? tpls.map(x=>x.id===id?{ ...x, ...v }:x) : [...tpls, { id:Store.uid(), ...v }]); App.render(); } });
    },

    importHunter(){
      const list = window.HUNTER_PROSPECTS || [];
      const have = new Set(L().map(l=>l.company.toLowerCase()));
      const nuevos = list.filter(p=>!have.has(p.company.toLowerCase()));
      if(!nuevos.length) return UI.toast('La lista ya está cargada','👌');
      if(!confirm(`Voy a cargar ${nuevos.length} prospectos del informe Hunter (sanitarios, grifería, bombas, calefacción) en “Queremos contactar”, con su oportunidad, contacto y pieza de entrada.\n\nLas 🔥 ganas arrancan según el ranking del informe y las podés cambiar. ¿Seguimos?`)) return;
      const units = { rescate:['web','social'], demanda:['pauta','social'], performance:['pauta'] };
      nuevos.forEach(p=>Store.upsert('growth','leads',{
        company:p.company, industry:p.industry, city:p.city||'', contactName:p.contactName||'', role:p.role||'', email:p.email||'', phone:p.phone||'', whatsapp:p.whatsapp||'',
        web:p.web||'', linkedin:p.linkedin||'', instagram:p.instagram||'', alt:p.alt||'', why:p.why, gap:p.gap, pieza:p.pieza, pitch:p.pitch, rank:p.r, validate:!!p.validate,
        ganas: p.r<=5?5 : p.r<=20?4 : p.r<=39?3 : 2, units:units[p.pitch]||[], stage:'objetivo', stageAt:new Date().toISOString(), source:'Hunter (investigación)', ownerId:App.me().id,
      }));
      Game.log('lead', `Cargó ${nuevos.length} prospectos de la lista Hunter`, { icon:'🎯', xp:25 });
      App.go('#/crecimiento/pipeline');
    },

    importCsv(){
      UI.form({ title:'Importar contactos (CSV)', submit:'Importar', fields:[
        { k:'csv', label:'Pegá el CSV (primera fila = encabezados)', type:'textarea', rows:10, req:true, hint:'Columnas reconocidas: empresa, contacto, cargo, email, whatsapp, telefono, web, rubro, zona, fuente, oportunidad, notas. Separador coma o punto y coma.' },
      ], onSubmit:v=>{
        const rows = UI.parseCsv(v.csv); if(rows.length<2) return UI.toast('Faltan filas','⚠️');
        const heads = rows[0].map(h=>h.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,''));
        const map = { empresa:'company', marca:'company', company:'company', contacto:'contactName', nombre:'contactName', cargo:'role', email:'email', mail:'email', whatsapp:'whatsapp', telefono:'phone', instagram:'instagram', web:'web', rubro:'industry', zona:'city', ciudad:'city', fuente:'source', oportunidad:'gap', notas:'notes' };
        let n = 0; const have = new Set(L().map(l=>l.company.toLowerCase()));
        rows.slice(1).forEach(cells=>{ const rec = { stage:'objetivo', ownerId:App.me().id, stageAt:new Date().toISOString(), ganas:3 };
          heads.forEach((h,i)=>{ if(map[h]) rec[map[h]] = (cells[i]||'').trim(); });
          if(rec.company && !have.has(rec.company.toLowerCase())){ Store.upsert('growth','leads',rec); have.add(rec.company.toLowerCase()); n++; } });
        UI.toast(`${n} contactos importados`,'⇡'); App.render();
      } });
    },

    fromChurn(c){
      const reason = prompt(`¿Por qué se fue ${c.name}? (opcional)`) || '';
      const ex = L().find(l=>l.company.toLowerCase()===c.name.toLowerCase());
      const data = { company:c.name, units:c.units, contactName:c.contactName, whatsapp:c.contactPhone, email:c.contactEmail, stage:'ex', stageAt:new Date().toISOString(), churnedAt:UI.today(), churnReason:reason, winbackDate:UI.addDays(UI.today(),90), ownerId:c.ownerId||App.me().id, ganas:3 };
      Store.upsert('growth','leads', ex ? { ...ex, ...data } : data);
      UI.toast(`${c.name} guardado en Ex clientes`,'↩️');
    },
  };
  window.Growth = Growth;
})();
