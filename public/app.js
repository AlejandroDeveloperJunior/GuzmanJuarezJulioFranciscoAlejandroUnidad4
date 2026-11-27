const tbody = document.getElementById('citas-tbody');
const form = document.getElementById('cita-form');
const formMsg = document.getElementById('form-msg');
const searchInput = document.getElementById('search-input');
const estadoFilter = document.getElementById('estado-filter');

function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleString('es-MX', {
    year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit'
  });
}

async function loadHealth() {
  try {
    const res = await fetch('/api/health');
    const data = await res.json();
    const proto = (data.protocol || 'https').toUpperCase();
    document.getElementById('badge-proto').textContent = `${proto} / TLS Certificado`;
    document.getElementById('badge-db').textContent = data.database?.connected
      ? `${data.database.engine} Activo`
      : 'BD Sin Conexión';
    document.getElementById('badge-node').textContent = `Nodo: ${data.replica}`;

    document.getElementById('inf-host').textContent = data.host || window.location.host;
    document.getElementById('inf-proto').textContent = `${proto} (TLS 1.3 / Certificado Válido)`;
    document.getElementById('inf-replica').textContent = data.replica;
    document.getElementById('inf-db').textContent = data.database?.engine || 'PostgreSQL';
    document.getElementById('inf-lat').textContent = `${data.dbLatencyMs ?? '-'} ms`;
    document.getElementById('inf-uptime').textContent = `${data.uptimeSeconds ?? 0} s`;
  } catch (err) {
    document.getElementById('badge-db').textContent = 'Error de telemetría';
  }
}

async function loadCitas() {
  const params = new URLSearchParams();
  if (estadoFilter.value !== 'Todas') params.set('estado', estadoFilter.value);
  if (searchInput.value.trim()) params.set('q', searchInput.value.trim());

  const res = await fetch(`/api/citas?${params.toString()}`);
  const data = await res.json();
  const citas = data.citas || [];

  document.getElementById('kpi-total').textContent = citas.length;
  document.getElementById('kpi-prog').textContent = citas.filter(c => c.estado === 'Programada').length;
  document.getElementById('kpi-conf').textContent = citas.filter(c => c.estado === 'Confirmada').length;
  document.getElementById('kpi-comp').textContent = citas.filter(c => c.estado === 'Completada').length;

  if (citas.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="muted">No se encontraron citas con ese criterio.</td></tr>';
    return;
  }

  tbody.innerHTML = citas.map(c => `
    <tr>
      <td>
        <strong>${c.paciente}</strong><br />
        <span class="muted">${c.contacto}</span><br />
        <span class="muted">${c.motivo}</span>
      </td>
      <td>
        <strong>${c.especialidad}</strong><br />
        <span class="muted">${c.medico}</span>
      </td>
      <td>${formatDate(c.fecha_hora)}</td>
      <td><span class="pill pill-${c.estado}">${c.estado}</span></td>
      <td>
        <button class="btn btn-sm btn-ok" onclick="cambiarEstado(${c.id}, 'Confirmada')">Confirmar</button>
        <button class="btn btn-sm btn-done" onclick="cambiarEstado(${c.id}, 'Completada')">Completar</button>
        <button class="btn btn-sm btn-del" onclick="eliminarCita(${c.id})">Eliminar</button>
      </td>
    </tr>
  `).join('');
}

window.cambiarEstado = async (id, estado) => {
  await fetch(`/api/citas/${id}/estado`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ estado })
  });
  await loadCitas();
};

window.eliminarCita = async (id) => {
  await fetch(`/api/citas/${id}`, { method: 'DELETE' });
  await loadCitas();
};

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  formMsg.textContent = 'Guardando en PostgreSQL...';
  const payload = {
    paciente: document.getElementById('paciente').value,
    contacto: document.getElementById('contacto').value,
    especialidad: document.getElementById('especialidad').value,
    medico: document.getElementById('medico').value,
    fecha_hora: document.getElementById('fecha_hora').value,
    motivo: document.getElementById('motivo').value
  };
  const res = await fetch('/api/citas', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (res.ok) {
    form.reset();
    formMsg.textContent = 'Cita registrada correctamente en PostgreSQL.';
    await loadCitas();
    await loadHealth();
  } else {
    const err = await res.json();
    formMsg.textContent = err.error || 'Error al guardar.';
  }
});

document.getElementById('btn-lb-test').addEventListener('click', async () => {
  const box = document.getElementById('lb-results');
  box.innerHTML = '<div class="lb-chip">Ejecutando prueba de balanceo...</div>';
  const results = [];
  for (let i = 1; i <= 5; i++) {
    const t0 = performance.now();
    const res = await fetch('/api/health?probe=' + i);
    const data = await res.json();
    const ms = Math.round(performance.now() - t0);
    results.push(`<div class="lb-chip"><strong>Petición #${i}</strong><br/>Nodo: ${data.replica}<br/>HTTP ${res.status} · ${ms} ms</div>`);
  }
  box.innerHTML = results.join('');
});

searchInput.addEventListener('input', loadCitas);
estadoFilter.addEventListener('change', loadCitas);

// Fecha por defecto en el formulario
const tomorrow = new Date(Date.now() + 86400000);
tomorrow.setMinutes(0, 0, 0);
document.getElementById('fecha_hora').value = tomorrow.toISOString().slice(0, 16);

loadHealth();
loadCitas();
