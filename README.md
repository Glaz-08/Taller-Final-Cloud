# Taller Final Cloud — Clon de Drive (LocalStack + React)

Integrante: Manuel Jerez, Julian Honores, Claudio Palta, Ignacio Rodriguez

Clon multiusuario de Google Drive: registro/login, carpetas, drag & drop, cola SQS para cargas (con cancelación), permisos de lectura/edición, compartir por nombre de usuario y descarga individual. Los archivos viven en un bucket S3 de LocalStack creado con Terraform.

## Cumplimiento del enunciado

| Requisito | Estado |
|-----------|--------|
| Subir imágenes, audio, video y documentos | Cumple |
| Drag & drop | Cumple |
| Crear directorios | Cumple |
| Multiusuario | Cumple |
| Cancelar carga en progreso | Cumple |
| Descarga de archivos individuales | Cumple |
| Permisos lectura / edición | Cumple |
| Compartir por nombre de usuario | Cumple |
| Frontend en React | Cumple |
| LocalStack para el bucket | Cumple |
| Contenerización Docker | Cumple |
| Colas para la carga de archivos (SQS) | Cumple |

## Tecnologías

| Herramienta | Uso |
|-------------|-----|
| **Docker Compose** | Orquesta LocalStack, backend y frontend |
| **LocalStack** | Emula AWS S3 y SQS en local |
| **Terraform** | Crea bucket S3 y cola SQS |
| **Node.js + Express** | API REST, autenticación JWT y worker SQS |
| **React + Vite** | Frontend obligatorio del taller |
| **Nginx** | Sirve el build de React y hace proxy a la API |

## Arquitectura

```
Usuario (React :3000)
        │
        ▼
   Backend Express (:3001)
        │
        ├── Auth JWT + metadata local (usuarios, carpetas, permisos)
        ├── Encola uploads en SQS
        └── Worker consume SQS → guarda archivo en S3 (LocalStack)
```

## Requisitos previos

- Docker Desktop
- Terraform >= 1.0
- Git

## Variables de entorno

```bash
cp .env.example .env
```

| Variable | Descripción | Default |
|----------|-------------|---------|
| `LOCALSTACK_AUTH_TOKEN` | Token de app.localstack.cloud | *(opcional según tu setup)* |
| `AWS_ACCESS_KEY_ID` | Credencial LocalStack | `test` |
| `AWS_SECRET_ACCESS_KEY` | Credencial LocalStack | `test` |
| `AWS_REGION` | Región | `us-east-1` |
| `AWS_ENDPOINT_URL` | Endpoint LocalStack | `http://localhost.localstack.cloud:4566` |
| `S3_BUCKET_NAME` | Bucket | `drive-files` |
| `SQS_QUEUE_NAME` | Cola de uploads | `drive-uploads` |

## Cómo ejecutar

### 1. Levantar LocalStack

```bash
docker compose up -d localstack
```

Health: http://localhost.localstack.cloud:4566/_localstack/health

### 2. Infraestructura con Terraform

```bash
cd terraform
terraform init
terraform apply -auto-approve
cd ..
```

Crea el bucket `drive-files` y la cola `drive-uploads`.

### 3. Backend + Frontend

```bash
docker compose up -d --build
```

### 4. Usar la app

Abre http://localhost:3000

1. Registra al menos 2 usuarios
2. Crea carpetas
3. Arrastra archivos (se encolan en SQS; puedes cancelar mientras están `uploading`/`queued`)
4. Comparte un archivo o carpeta con el otro usuario (permiso lectura o edición)
5. Descarga, renombra o elimina según permisos

## Estructura del proyecto

```
├── docker-compose.yml
├── terraform/                 # S3 + SQS
├── backend/
│   └── src/
│       ├── index.js           # Rutas API
│       ├── auth.js            # Registro/login JWT
│       ├── store.js           # Usuarios, items, jobs
│       ├── s3.js              # Cliente S3
│       ├── sqs.js             # Cliente SQS
│       └── worker.js          # Consumidor de la cola
└── frontend/                  # React + Vite
    └── src/
        ├── App.jsx
        ├── api.js
        └── styles.css
```

## API principal

| Método | Ruta | Descripción |
|--------|------|-------------|
| `POST` | `/api/auth/register` | Registrar usuario |
| `POST` | `/api/auth/login` | Login |
| `GET` | `/api/items?parentId=` | Listar carpeta actual |
| `POST` | `/api/folders` | Crear carpeta |
| `POST` | `/api/upload` | Encolar archivo (SQS) |
| `DELETE` | `/api/uploads/:jobId` | Cancelar carga |
| `GET` | `/api/files/:id/download` | Descargar |
| `PATCH` | `/api/items/:id` | Renombrar |
| `DELETE` | `/api/items/:id` | Eliminar |
| `POST` | `/api/items/:id/share` | Compartir por username |

## Alcance

**Puede hacer:** multiusuario, carpetas, drag & drop, cola SQS, cancelar carga, permisos read/edit, compartir interno, descarga individual, Docker + LocalStack + Terraform.

**No hace:** URLs públicas de compartir, descarga de carpetas completas, sync offline, ni AWS real en la nube.

## Detener

```bash
docker compose down
```

Con volúmenes:

```bash
docker compose down -v
```
