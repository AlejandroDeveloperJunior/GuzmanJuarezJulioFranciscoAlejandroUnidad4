// Pruebas de liberación y humo (Smoke & Release Tests) contra la aplicación desplegada
const BASE_URL = process.env.APP_URL || 'http://localhost:3000';

async function runTests() {
  console.log(`Ejecutando pruebas de liberación contra: ${BASE_URL}`);

  // 1. Verificar disponibilidad del Frontend
  const homeRes = await fetch(`${BASE_URL}/`);
  if (homeRes.status !== 200) throw new Error(`Frontend HTTP ${homeRes.status}`);
  const html = await homeRes.text();
  if (!html.includes('MediCloud')) throw new Error('HTML no contiene título esperado MediCloud');
  console.log('[OK] 1. Frontend disponible (HTTP 200)');

  // 2. Verificar endpoint de salud, base de datos y balanceo
  const healthRes = await fetch(`${BASE_URL}/api/health`);
  if (healthRes.status !== 200) throw new Error(`Healthcheck HTTP ${healthRes.status}`);
  const health = await healthRes.json();
  if (health.status !== 'ok' || !health.database?.connected) {
    throw new Error('Base de datos PostgreSQL no conectada');
  }
  console.log(`[OK] 2. Salud y BD verificadas (${health.database.engine}, nodo ${health.replica}, ${health.dbLatencyMs} ms)`);

  // 3. Verificar lectura CRUD (GET /api/citas)
  const listRes = await fetch(`${BASE_URL}/api/citas`);
  if (listRes.status !== 200) throw new Error(`GET /api/citas HTTP ${listRes.status}`);
  const listData = await listRes.json();
  console.log(`[OK] 3. Consulta PostgreSQL exitosa (${listData.total} citas registradas)`);

  // 4. Verificar escritura, actualización y limpieza CRUD (POST -> PATCH -> DELETE)
  const createRes = await fetch(`${BASE_URL}/api/citas`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      paciente: 'Prueba Automatizada QA',
      contacto: 'qa@medicloud.mx',
      especialidad: 'Medicina General',
      medico: 'Dr. Control Calidad',
      fecha_hora: new Date(Date.now() + 86400000).toISOString(),
      motivo: 'Validación de flujo completo pre-liberación'
    })
  });
  if (createRes.status !== 201) throw new Error(`POST /api/citas HTTP ${createRes.status}`);
  const created = await createRes.json();
  const id = created.cita.id;
  console.log(`[OK] 4. Inserción en PostgreSQL exitosa (ID=${id})`);

  const patchRes = await fetch(`${BASE_URL}/api/citas/${id}/estado`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ estado: 'Confirmada' })
  });
  if (patchRes.status !== 200) throw new Error(`PATCH /api/citas/${id}/estado HTTP ${patchRes.status}`);
  console.log(`[OK] 5. Actualización de estado exitosa (ID=${id} -> Confirmada)`);

  const delRes = await fetch(`${BASE_URL}/api/citas/${id}`, { method: 'DELETE' });
  if (delRes.status !== 200) throw new Error(`DELETE /api/citas/${id} HTTP ${delRes.status}`);
  console.log(`[OK] 6. Eliminación de registro de prueba exitosa (ID=${id})`);

  // 5. Prueba de distribución de carga (5 peticiones)
  const replicas = new Set();
  for (let i = 0; i < 5; i++) {
    const r = await fetch(`${BASE_URL}/api/health`);
    const j = await r.json();
    replicas.add(j.replica);
  }
  console.log(`[OK] 7. Prueba de balanceo completada. Réplicas activas observadas: ${[...replicas].join(', ')}`);
  console.log('TODAS LAS PRUEBAS DE LIBERACION PASARON CORRECTAMENTE.');
}

runTests().catch((err) => {
  console.error('ERROR EN PRUEBAS DE LIBERACION:', err.message);
  process.exit(1);
});
