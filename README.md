# Taller Final Cloud — Clon de Drive con LocalStack

Clon simple de Google Drive: subida por drag & drop, listado de los últimos 3 archivos y descarga. Los archivos se almacenan en un bucket S3 creado con Terraform sobre LocalStack.

## Tecnologías

| Herramienta | Uso |
|-------------|-----|
| **Docker** | Orquestar LocalStack, backend y frontend |
| **LocalStack** | Emular AWS S3 en local |
| **Terraform** | Crear el bucket S3 de forma declarativa |
| **Node.js + Express** | API REST para subir, listar y descargar archivos |
| **HTML/CSS/JS** | Frontend simple con drag & drop |

## Requisitos previos

- [Docker Desktop](https://www.docker.com/products/docker-desktop/)
- [Terraform](https://www.terraform.io/downloads) >= 1.0
- Git

## Variables de entorno

Copia el archivo de ejemplo:

```bash
cp .env.example .env
```

| Variable | Descripción | Valor por defecto |
|----------|-------------|-----------------|
| `AWS_ACCESS_KEY_ID` | Credencial para LocalStack | `test` |
| `AWS_SECRET_ACCESS_KEY` | Credencial para LocalStack | `test` |
| `AWS_REGION` | Región AWS | `us-east-1` |
| `AWS_ENDPOINT_URL` | Endpoint de LocalStack | `http://localhost:4566` |
| `S3_BUCKET_NAME` | Nombre del bucket | `drive-files` |

## Pasos para ejecutar

### 1. Levantar LocalStack

```bash
docker compose up -d localstack
```

Espera a que el healthcheck pase. Puedes verificar en: http://localhost:4566/_localstack/health

### 2. Crear la infraestructura con Terraform

```bash
cd terraform
terraform init
terraform apply -auto-approve
cd ..
```

Esto crea el bucket `drive-files` en LocalStack. Puedes verificarlo en el dashboard de LocalStack: http://localhost:4566

### 3. Levantar backend y frontend

```bash
docker compose up -d --build
```

### 4. Usar la aplicación

Abre http://localhost:3000 en el navegador.

1. Arrastra uno o más archivos a la zona de drop
2. La UI muestra los últimos 3 archivos subidos
3. Haz clic en **Descargar** para obtener cualquier archivo

## Estructura del proyecto

```
├── docker-compose.yml    # Orquestación de servicios
├── terraform/            # Infraestructura S3 (LocalStack)
│   ├── main.tf
│   ├── variables.tf
│   └── outputs.tf
├── backend/              # API REST (Node.js)
│   ├── src/
│   │   ├── index.js      # Rutas Express
│   │   └── s3.js         # Cliente S3
│   └── Dockerfile
├── frontend/             # UI drag & drop
│   ├── index.html
│   ├── styles.css
│   ├── app.js
│   ├── nginx.conf
│   └── Dockerfile
└── .env.example
```

## API del backend

| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/api/health` | Estado del servicio |
| `POST` | `/api/upload` | Subir archivo (multipart) |
| `GET` | `/api/files` | Últimos 3 archivos |
| `GET` | `/api/files/:key/download` | URL firmada de descarga |

## Detener todo

```bash
docker compose down
```

Para eliminar también los volúmenes de LocalStack:

```bash
docker compose down -v
```

## Colaborador

Agregar como colaborador en GitHub: [@EliasManque](https://github.com/EliasManque)
