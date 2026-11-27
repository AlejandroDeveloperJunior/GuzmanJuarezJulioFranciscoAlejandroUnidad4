const express = require('express');
const helmet = require('helmet');
const path = require('path');
const os = require('os');
const { Pool } = require('pg');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const INSTANCE_ID =
  process.env.RAILWAY_REPLICA_ID ||
  process.env.INSTANCE_NAME ||
  os.hostname();

app.set('trust proxy', 1);
app.use(
  helmet({
    contentSecurityPolicy: false
  })
);
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Cabecera de trazabilidad para verificar el balanceo de cargas
app.use((req, res, next) => {
  res.setHeader('X-Served-By', INSTANCE_ID);
  res.setHeader('X-App-Stack', 'MediCloud-Node-PostgreSQL');
  next();
});

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl:
    process.env.DATABASE_SSL === 'true'
      ? { rejectUnauthorized: false }
      : false
});

async function initDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS citas (
      id SERIAL PRIMARY KEY,
      paciente VARCHAR(120) NOT NULL,
      contacto VARCHAR(120) NOT NULL,
      especialidad VARCHAR(80) NOT NULL,
      medico VARCHAR(120) NOT NULL,
      fecha_hora TIMESTAMP NOT NULL,
      motivo TEXT NOT NULL,
      estado VARCHAR(30) NOT NULL DEFAULT 'Programada',
      creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const { rows } = await pool.query('SELECT COUNT(*)::int AS total FROM citas');
  if (rows[0].total === 0) {
    await pool.query(`
      INSERT INTO citas (paciente, contacto, especialidad, medico, fecha_hora, motivo, estado)
      VALUES
        ('María Fernanda López', 'mf.lopez@correo.mx', 'Medicina General', 'Dr. Carlos Mendoza', NOW() + INTERVAL '1 day', 'Revisión periódica anual y control de presión arterial', 'Confirmada'),
        ('José Luis Hernández', 'jl.hernandez@correo.mx', 'Cardiología', 'Dra. Sofía Ramírez', NOW() + INTERVAL '2 days', 'Seguimiento de electrocardiograma y perfil lipídico', 'Programada'),
        ('Ana Sofía Martínez', 'ana.martinez@correo.mx', 'Pediatría', 'Dr. Roberto Silva', NOW() + INTERVAL '3 days', 'Control de vacunación y crecimiento', 'Confirmada'),
        ('Diego Alejandro Torres', 'diego.torres@correo.mx', 'Dermatología', 'Dra. Valeria Cruz', NOW() - INTERVAL '1 day', 'Evaluación dermatológica preventiva', 'Completada');
    `);
  }
}

app.get('/api/health', async (req, res) => {
  const started = Date.now();
  try {
    const dbRes = await pool.query(
      "SELECT version() AS version, NOW() AS server_time, (SELECT COUNT(*)::int FROM citas) AS total_citas"
    );
    res.json({
      status: 'ok',
      service: 'MediCloud Application Server',
      replica: INSTANCE_ID,
      hostname: os.hostname(),
      protocol: req.headers['x-forwarded-proto'] || req.protocol,
      host: req.headers['x-forwarded-host'] || req.get('host'),
      uptimeSeconds: Math.floor(process.uptime()),
      dbLatencyMs: Date.now() - started,
      database: {
        connected: true,
        engine: dbRes.rows[0].version.split(' ').slice(0, 2).join(' '),
        serverTime: dbRes.rows[0].server_time,
        totalCitas: dbRes.rows[0].total_citas
      }
    });
  } catch (err) {
    res.status(503).json({
      status: 'degraded',
      replica: INSTANCE_ID,
      database: { connected: false, error: err.message }
    });
  }
});

app.get('/api/citas', async (req, res) => {
  try {
    const { estado, q } = req.query;
    const params = [];
    const conditions = [];

    if (estado && estado !== 'Todas') {
      params.push(estado);
      conditions.push(`estado = $${params.length}`);
    }
    if (q && String(q).trim()) {
      params.push(`%${String(q).trim()}%`);
      conditions.push(
        `(paciente ILIKE $${params.length} OR medico ILIKE $${params.length} OR especialidad ILIKE $${params.length})`
      );
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT id, paciente, contacto, especialidad, medico, fecha_hora, motivo, estado, creado_en
       FROM citas ${where}
       ORDER BY fecha_hora ASC, id DESC`,
      params
    );
    res.json({ replica: INSTANCE_ID, total: result.rowCount, citas: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Error al consultar citas', detail: err.message });
  }
});

app.post('/api/citas', async (req, res) => {
  try {
    const { paciente, contacto, especialidad, medico, fecha_hora, motivo } = req.body;
    if (!paciente || !contacto || !especialidad || !medico || !fecha_hora || !motivo) {
      return res.status(400).json({ error: 'Todos los campos son obligatorios.' });
    }
    const result = await pool.query(
      `INSERT INTO citas (paciente, contacto, especialidad, medico, fecha_hora, motivo, estado)
       VALUES ($1, $2, $3, $4, $5, $6, 'Programada')
       RETURNING *`,
      [paciente.trim(), contacto.trim(), especialidad.trim(), medico.trim(), fecha_hora, motivo.trim()]
    );
    res.status(201).json({ replica: INSTANCE_ID, cita: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'No se pudo registrar la cita', detail: err.message });
  }
});

app.patch('/api/citas/:id/estado', async (req, res) => {
  try {
    const { estado } = req.body;
    const allowed = ['Programada', 'Confirmada', 'Completada', 'Cancelada'];
    if (!allowed.includes(estado)) {
      return res.status(400).json({ error: 'Estado no válido.' });
    }
    const result = await pool.query(
      'UPDATE citas SET estado = $1 WHERE id = $2 RETURNING *',
      [estado, Number(req.params.id)]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Cita no encontrada.' });
    }
    res.json({ replica: INSTANCE_ID, cita: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'No se pudo actualizar la cita', detail: err.message });
  }
});

app.delete('/api/citas/:id', async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM citas WHERE id = $1 RETURNING id', [
      Number(req.params.id)
    ]);
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Cita no encontrada.' });
    }
    res.json({ replica: INSTANCE_ID, deletedId: result.rows[0].id });
  } catch (err) {
    res.status(500).json({ error: 'No se pudo eliminar la cita', detail: err.message });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

initDatabase()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`[MediCloud] Servidor de aplicaciones (${INSTANCE_ID}) escuchando en puerto ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('[MediCloud] Error inicializando PostgreSQL:', err);
    process.exit(1);
  });
