import openpyxl
from openpyxl.styles import Font, Alignment, PatternFill

src = r"c:\Users\manue\Downloads\Rubrica (1).xlsx"
out = r"c:\Users\manue\Downloads\Rubrica_evaluada_Drive.xlsx"
wb = openpyxl.load_workbook(src)
ws = wb.active

evals = {
    2: (
        3,
        "Drag&drop en React; archivos van a bucket S3 LocalStack via cola SQS. Probado en UI y API.",
    ),
    3: (
        3,
        "Compartir con permiso read/edit; editor puede renombrar/eliminar. Probado: Bob renombro carpeta compartida.",
    ),
    4: (3, 'POST /api/folders + UI "Crear carpeta". Probado creando Docs.'),
    5: (
        3,
        "Cancelar en uploading/queued (XHR abort + DELETE /uploads/:jobId). Probado: job cancelled.",
    ),
    6: (
        3,
        "Share interno por username de archivos y carpetas; hijos heredan permiso del directorio.",
    ),
    7: (
        3,
        "Sin restriccion de tipo; prueba .png .pdf .docx -> completed en S3.",
    ),
    8: (
        3,
        "docker-compose: localstack + backend + frontend. Contenedores Up y healthy.",
    ),
    9: (3, "Registro/login JWT multiusuario. Probado alice/bob."),
    10: (
        0,
        "PENDIENTE: presentacion Canva/PPT con las 6 diapositivas del enunciado.",
    ),
    11: (
        2,
        "Arquitectura software existe (React-API-worker-S3). Falta justificarla oralmente/en PPT para 3.",
    ),
    12: (
        2,
        "Infra coherente (LocalStack S3+SQS, Terraform, Docker). Falta justificacion formal en presentacion.",
    ),
    13: (0, "PENDIENTE: metodologia != Scrum explicada en presentacion."),
    14: (0, "PENDIENTE: division de tareas por integrante en presentacion."),
}

for r in range(2, 15):
    for c in range(2, 6):
        ws.cell(r, c).value = None

col_for = {3: 2, 2: 3, 1: 4, 0: 5}
green = PatternFill("solid", fgColor="C6EFCE")
yellow = PatternFill("solid", fgColor="FFEB9C")
red = PatternFill("solid", fgColor="FFC7CE")
fill_for = {3: green, 2: yellow, 1: yellow, 0: red}

ws.cell(1, 9).value = "Evidencia / Observacion"
ws.cell(1, 9).font = Font(bold=True)

total = 0
for row, (score, evidence) in evals.items():
    cell = ws.cell(row, col_for[score])
    cell.value = score
    cell.fill = fill_for[score]
    cell.alignment = Alignment(horizontal="center")
    ws.cell(row, 9).value = evidence
    total += score

ws.cell(4, 8).value = total
ws.cell(5, 7).value = "Obtenido calculado"
ws.cell(5, 8).value = total
tech = sum(evals[r][0] for r in range(2, 10))
pres = sum(evals[r][0] for r in range(10, 15))
ws.cell(6, 7).value = "% tecnico (filas 1-8)"
ws.cell(6, 8).value = f"{tech}/24 = {round(tech / 24 * 100)}%"
ws.cell(7, 7).value = "% presentacion (filas 9-13)"
ws.cell(7, 8).value = f"{pres}/15 = {round(pres / 15 * 100)}%"

ws.column_dimensions["A"].width = 70
ws.column_dimensions["I"].width = 90

wb.save(out)
print("SAVED", out)
print("TOTAL", total, "/ 39")
print("TECH", tech, "/ 24")
print("PRES", pres, "/ 15")
