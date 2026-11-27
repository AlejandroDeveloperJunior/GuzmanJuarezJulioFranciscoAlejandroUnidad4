#!/bin/sh
# Script para generar certificados TLS/SSL autofirmados en entorno local/staging
mkdir -p "$(dirname "$0")/certs"
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout "$(dirname "$0")/certs/privkey.pem" \
  -out "$(dirname "$0")/certs/fullchain.pem" \
  -subj "/C=MX/ST=CDMX/L=Ciudad de Mexico/O=MediCloud DWI/CN=medicloud.local"
echo "Certificados SSL/TLS generados en nginx/certs/"
