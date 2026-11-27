# MediCloud — Sistema Web de Gestión de Citas Médicas (Unidad 4 · DWI)

**Alumno:** Alejandro Guzmán Juárez  
**Materia:** Desarrollo Web Integral (DWI)  
**Actividad:** Saber Hacer — Unidad 4: Despliegue de Aplicación Web Contenerizada en la Nube  

## Descripción del Caso de Estudio
**Clínica Integral MediCloud** requería migrar su registro de citas médicas hacia una infraestructura web moderna, contenerizada y de alta disponibilidad en servicios de cómputo en la nube, garantizando persistencia relacional, balanceo de cargas, acceso mediante dominio público y cifrado de extremo a extremo con certificados SSL/TLS.

## Arquitectura de Infraestructura
- **Aplicación Web y Servidor de Aplicaciones:** Node.js + Express (y versión compatible Bun/Railway) con API REST (`/api/citas`, `/api/health`) e interfaz web responsiva.
- **Servidor de Base de Datos:** PostgreSQL con esquema relacional (`db/init.sql`) y volumen persistente.
- **Contenedorización:** `Dockerfile` multi-etapa con usuario no privilegiado y `HEALTHCHECK`, orquestado con `docker-compose.yml`.
- **Balanceo de Cargas:** Nginx (`nginx/nginx.conf`) con algoritmo `least_conn` sobre réplicas `app1` y `app2` en entorno Docker local, y balanceo administrado en la nube mediante réplicas en Railway.
- **Configuración de Dominio y Certificados de Seguridad:** Terminación HTTPS con TLS 1.2/1.3, redirección HTTP -> HTTPS (301), cabeceras HSTS y certificado SSL/TLS administrado automáticamente en la nube.

## Ejecución Local con Docker Compose
```bash
sh nginx/generate-certs.sh
docker compose up --build -d
```

## Pruebas de Liberación
```bash
APP_URL=https://<tu-dominio-desplegado> npm test
```
