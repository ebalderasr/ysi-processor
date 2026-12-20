# Revisión y rediseño de YSI Processor

## Alcance

La web es una aplicación estática en HTML, CSS y JavaScript. Lee CSV, agrupa
réplicas, recomienda descartes y genera cuatro exportaciones en el navegador.
El paquete Python es una implementación independiente para la línea de comandos.
No hay compilación, traducción dinámica ni service worker.

El rediseño aplica el sistema de Clonalyzer-2: superficies blancas, fondo
`#f6f8fb`, acento azul `#1a73e8`, tipografía del sistema y controles del kit.
La cabecera y el pie se generan desde la referencia, incluida su animación.
El logo propuesto es una Y abierta con dos lecturas convergentes; su forma queda
pendiente de revisión visual del autor antes de publicarla.

## Cambios

- Dos pasos, Setup y Results, con vuelta a configuración sin perder archivos.
- Un panel compartido para carga y QC; parámetros secundarios en Advanced.
- Referencia CSV plegable, plantilla descargable y columnas ausentes resaltadas.
- Barra fija con archivos y parámetros usados en el análisis.
- Resumen compacto, resultados por pozo, gráfica con valores visibles y una tabla
  de revisión que muestra las columnas útiles. Los CSV conservan todos sus campos.
- Cabecera con los diálogos de introducción y método, y pie compartido con cita.
- Resultados invalidados al cambiar archivos o parámetros, incluso durante una lectura.
- SD y CV indefinidos se muestran como un guion y se copian como celdas vacías.
  Esto corrige su presentación previa como cero, sin cambiar las estadísticas.
- Diseño adaptable, tablas con desplazamiento interno, foco visible y estados
  anunciados para lectores de pantalla.

Se preservan los algoritmos, la agrupación y los cuatro CSV de cada motor.
No se modifica el paquete Python.

## Diferencias previas entre motores

1. **Agrupación por placa.** En la web la clave es BatchName + WellId +
   ChemistryId. Python también incluye PlateSequenceName, tanto al asignar el
   índice de réplica como al analizar y resumir. Por ejemplo, P1 con lecturas
   1.00/1.01 y P2 con 1.02/1.50 para el mismo lote, pozo y analito produce un
   grupo en la web y dos en Python. Con parámetros por defecto, la web recomienda
   descartar 1.50 y obtiene una media limpia de 1.01. Python conserva dos grupos
   de dos lecturas con medias 1.005 y 1.260. Se necesita acordar el comportamiento
   antes de unificarlo.
2. **Concentraciones vacías.** La web convierte una cadena vacía o con espacios a
   cero mediante `Number()`; Python la convierte a NaN y la elimina. Son entradas
   distintas de un cero medido. Corregirlo cambiaría las salidas y requiere una
   revisión funcional independiente.
3. **Nombres de analitos.** La agrupación web distingue mayúsculas y minúsculas,
   pero el orden de columnas del pivote compara sin distinguirlas. Un nombre como
   `glucose` puede no aparecer correctamente en la tabla ni en la copia para
   Excel. El CSV de resumen conserva el nombre original. Falta definir una
   normalización común de nombres.

Las pruebas existentes de Python cubren descartes y generación de archivos;
no comprueban equivalencia con JavaScript ni estos casos entre placas.

## Verificación del rediseño

- `node --check assets/app.js`.
- `.venv/bin/python -m pytest -q`: 3 pruebas aprobadas. Pandas emite avisos
  preexistentes sobre fechas y el uso de `inplace`.
- Comparación con el JavaScript anterior: 765 filas, 150 grupos, tres
  configuraciones, casos con una réplica, ceros, valores constantes, negativos y
  no numéricos. Coinciden las estadísticas, las banderas, los metadatos y el
  contenido de los cuatro CSV.
- `tests/browser-smoke.cjs`: carga múltiple, arrastre, plantilla, cuatro descargas,
  portapapeles, navegación, invalidación de resultados, errores de formato y
  resultados sin SD/CV definidos.
- Chromium: anchos de 1440, 900, 610 y 390 px sin desbordamiento horizontal de página.
  Las tablas mantienen su propio desplazamiento.
- Diálogos: apertura, transición, cierre con botón, Escape y fondo.
- Pie: cita, copia, tres gráficas, pausa y preferencia de movimiento reducido.
- Ningún error de consola ni solicitud externa durante la prueba local.
- `hostcell_sync.py --check`: kit, cabecera, pie y logo conformes a la referencia.

Las capturas usan datos sintéticos de prueba. No se ha publicado el rediseño ni
se han comprobado por HTTP los enlaces externos de la suite.

## Mantenimiento del kit

Desde una copia local de Clonalyzer-2:

```bash
python3 scripts/hostcell_sync.py ../ysi-processor
python3 scripts/hostcell_sync.py ../ysi-processor --check
```

No editar los cuatro archivos compartidos de `assets/brand` ni el contenido
entre marcadores `hostcell:header` / `hostcell:footer`. La configuración está
en `hostcell.json` y los estilos propios en `assets/styles.css`.

## Ejecutar las pruebas

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m pytest -q
```

La prueba web requiere Node y Playwright, solo como herramientas de desarrollo:

```bash
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/browser-smoke.cjs
node tests/browser-smoke.cjs --capture
```

`--capture` regenera las vistas en `docs/screenshots` y el icono PNG de 180 px.
Para usar un navegador instalado en otra ubicación, definir `BROWSER_EXECUTABLE`.
