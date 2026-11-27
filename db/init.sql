-- Esquema de base de datos PostgreSQL para MediCloud (Unidad 4 - DWI)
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

CREATE INDEX IF NOT EXISTS idx_citas_estado ON citas(estado);
CREATE INDEX IF NOT EXISTS idx_citas_fecha ON citas(fecha_hora);

INSERT INTO citas (paciente, contacto, especialidad, medico, fecha_hora, motivo, estado)
SELECT * FROM (VALUES
    ('María Fernanda López', 'mf.lopez@correo.mx', 'Medicina General', 'Dr. Carlos Mendoza', NOW() + INTERVAL '1 day', 'Revisión periódica anual y control de presión arterial', 'Confirmada'),
    ('José Luis Hernández', 'jl.hernandez@correo.mx', 'Cardiología', 'Dra. Sofía Ramírez', NOW() + INTERVAL '2 days', 'Seguimiento de electrocardiograma y perfil lipídico', 'Programada'),
    ('Ana Sofía Martínez', 'ana.martinez@correo.mx', 'Pediatría', 'Dr. Roberto Silva', NOW() + INTERVAL '3 days', 'Control de vacunación y crecimiento', 'Confirmada'),
    ('Diego Alejandro Torres', 'diego.torres@correo.mx', 'Dermatología', 'Dra. Valeria Cruz', NOW() - INTERVAL '1 day', 'Evaluación dermatológica preventiva', 'Completada')
) AS seed(paciente, contacto, especialidad, medico, fecha_hora, motivo, estado)
WHERE NOT EXISTS (SELECT 1 FROM citas LIMIT 1);
