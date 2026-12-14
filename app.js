// Credenciales de tu proyecto en Supabase:
const SUPABASE_URL = 'https://cwwepboogsubbbyvfxcg.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Jiqj1sa2NqusbpahkF74sg_QjhYKSN2';

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let db = {
  areas: [],
  habitos: [],
  registros_diarios: []
};

async function cargarDesdeBaseDeDatos() {
  const badge = document.getElementById('estado-bd');
  try {
    const [resAreas, resHabitos, resRegistros] = await Promise.all([
      supabaseClient.from('areas').select('*').order('id_area'),
      supabaseClient.from('habitos').select('*').order('id_habito'),
      supabaseClient.from('registros_diarios').select('*').order('fecha', { ascending: false }).order('id_registro', { ascending: false })
    ]);

    if (resAreas.error) throw resAreas.error;
    if (resHabitos.error) throw resHabitos.error;
    if (resRegistros.error) throw resRegistros.error;

    db.areas = resAreas.data;
    db.habitos = resHabitos.data;
    db.registros_diarios = resRegistros.data;

    badge.textContent = 'PostgreSQL Conectado ✓';
    renderizarTodo();
  } catch (err) {
    badge.textContent = 'Error de conexión';
    badge.style.background = 'rgba(244, 63, 94, 0.2)';
    badge.style.color = '#fda4af';
    alert('Error conectando a Supabase: ' + err.message);
  }
}

function renderizarTodo() {
  // 1. KPIs
  const totalHabitos = db.habitos.length;
  const totalRegistros = db.registros_diarios.length;
  const totalMinutos = db.registros_diarios.reduce((acc, r) => acc + r.minutos_dedicados, 0);

  document.getElementById('kpi-habitos').textContent = totalHabitos;
  document.getElementById('kpi-cumplidos').textContent = totalRegistros;
  document.getElementById('kpi-minutos').textContent = `${totalMinutos} min`;

  // 2. Selects
  document.getElementById('hab-area').innerHTML = db.areas
    .map(a => `<option value="${a.id_area}">${a.nombre}</option>`)
    .join('');

  document.getElementById('reg-habito').innerHTML = db.habitos
    .map(h => `<option value="${h.id_habito}">${h.titulo}</option>`)
    .join('');

  // 3. Gráfico por Área
  const totalesPorArea = db.areas.map(area => {
    const habitosDelArea = db.habitos.filter(h => h.id_area === area.id_area).map(h => h.id_habito);
    const minutos = db.registros_diarios
      .filter(r => habitosDelArea.includes(r.id_habito))
      .reduce((sum, r) => sum + r.minutos_dedicados, 0);
    return { ...area, minutos };
  }).sort((a, b) => b.minutos - a.minutos);

  const maxMinutos = Math.max(...totalesPorArea.map(a => a.minutos), 1);
  document.getElementById('grafico-areas').innerHTML = totalesPorArea.map(a => {
    const porcentaje = Math.round((a.minutos / maxMinutos) * 100);
    return `
      <div>
        <div class="bar-header">
          <span>${a.nombre}</span>
          <span>${a.minutos} min</span>
        </div>
        <div class="bar-track">
          <div class="bar-fill" style="width: ${porcentaje}%; background-color: ${a.color};"></div>
        </div>
      </div>
    `;
  }).join('');

  // 4. Tabla Progreso por Hábito
  const resumenHabitos = db.habitos.map(h => {
    const area = db.areas.find(a => a.id_area === h.id_area) || { nombre: 'General', color: '#6366F1' };
    const registros = db.registros_diarios.filter(r => r.id_habito === h.id_habito);
    const dias = registros.length;
    const total = registros.reduce((sum, r) => sum + r.minutos_dedicados, 0);
    const promedio = dias > 0 ? (total / dias).toFixed(1) : '0.0';
    return { ...h, area, dias, total, promedio };
  }).sort((a, b) => b.total - a.total);

  document.getElementById('tabla-resumen').innerHTML = resumenHabitos.map(item => `
    <tr>
      <td class="font-bold">${item.titulo}</td>
      <td><span class="pill" style="background: ${item.area.color}25; color: ${item.area.color};">${item.area.nombre}</span></td>
      <td class="text-center">${item.dias}</td>
      <td class="text-right text-indigo font-bold">${item.total} min</td>
      <td class="text-right text-muted">${item.promedio} min</td>
      <td class="text-right">
        <button class="btn-delete" onclick="eliminarHabito(${item.id_habito})">Borrar</button>
      </td>
    </tr>
  `).join('');

  // 5. Historial Reciente
  const historial = db.registros_diarios.slice(0, 10).map(reg => {
    const habito = db.habitos.find(h => h.id_habito === reg.id_habito);
    const area = habito ? db.areas.find(a => a.id_area === habito.id_area) : null;
    return {
      ...reg,
      habitoTitulo: habito ? habito.titulo : 'Hábito eliminado',
      areaNombre: area ? area.nombre : '-'
    };
  });

  document.getElementById('tabla-historial').innerHTML = historial.map(row => `
    <tr>
      <td class="text-muted mono">${row.fecha}</td>
      <td>${row.habitoTitulo}</td>
      <td class="text-muted">${row.areaNombre}</td>
      <td class="text-right text-green font-bold">+${row.minutos_dedicados} min</td>
      <td class="text-muted">${row.detalle || '-'}</td>
    </tr>
  `).join('');
}

// INSERT en registros_diarios
document.getElementById('form-registro').addEventListener('submit', async e => {
  e.preventDefault();
  const id_habito = parseInt(document.getElementById('reg-habito').value, 10);
  const fecha = document.getElementById('reg-fecha').value;
  const minutos_dedicados = parseInt(document.getElementById('reg-minutos').value, 10);
  const detalle = document.getElementById('reg-nota').value.trim() || '-';

  const { error } = await supabaseClient
    .from('registros_diarios')
    .insert([{ id_habito, fecha, minutos_dedicados, detalle }]);

  if (error) return alert('Error al guardar: ' + error.message);
  document.getElementById('reg-nota').value = '';
  await cargarDesdeBaseDeDatos();
});

// INSERT en habitos
document.getElementById('form-habito').addEventListener('submit', async e => {
  e.preventDefault();
  const titulo = document.getElementById('hab-titulo').value.trim();
  const id_area = parseInt(document.getElementById('hab-area').value, 10);
  const meta_minutos = parseInt(document.getElementById('hab-meta').value, 10);

  const { error } = await supabaseClient
    .from('habitos')
    .insert([{ id_area, titulo, meta_minutos }]);

  if (error) return alert('Error al crear hábito: ' + error.message);
  document.getElementById('hab-titulo').value = '';
  await cargarDesdeBaseDeDatos();
});

// DELETE en habitos
async function eliminarHabito(idHabito) {
  const { error } = await supabaseClient
    .from('habitos')
    .delete()
    .eq('id_habito', idHabito);

  if (error) return alert('Error al borrar: ' + error.message);
  await cargarDesdeBaseDeDatos();
}

// Inicio
document.getElementById('reg-fecha').valueAsDate = new Date();
cargarDesdeBaseDeDatos();