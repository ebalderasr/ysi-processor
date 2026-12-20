# Revisión y rediseño de YSI Processor

## Alcance

La web es una aplicación estática en HTML, CSS y JavaScript. Lee CSV, agrupa
réplicas, recomienda descartes y genera cuatro exportaciones en el navegador.
El paquete Python es una implementación independiente para la línea de comandos.
No hay compilación, traducción dinámica ni service worker.

El rediseño aplica el sistema de Clonalyzer-2: superficies blancas, fondo
`#f6f8fb`, acento azul `#1a73e8`, tipografía del sistema y controles del kit.
La cabecera y el pie se generan desde la referencia. La ilustración del pie
se adapta al procesamiento de réplicas de YSI por petición del autor.
El logo es una Y abierta con dos lecturas convergentes.
La publicación fue autorizada por el autor en esta sesión.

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
- Integración de los cambios de `origin/main` hasta `d2fcfc3`: modo simple como
  opción inicial, corrección por control disponible en ambos modos, cinco
  exportaciones y agrupación por archivo y placa. Se preservan sus funciones
  numéricas, sus cambios Python, las figuras y la separación de dependencias.

Se preservan los algoritmos, la agrupación y los CSV del remoto más reciente.
Los cambios Python publicados por el autor se incluyen mediante merge.

## Diferencias previas entre motores

1. **Agrupación por placa: diferencia resuelta por el remoto.** Durante la revisión
   inicial la web combinaba placas y Python las separaba. Los cambios publicados
   posteriormente en `origin/main` hacen que ambos agrupen por SourceFile +
   PlateSequenceName + BatchName + WellId + ChemistryId. Se conserva esa decisión
   y se comprueba que pozos repetidos entre archivos y placas sigan separados.
2. **Concentraciones vacías.** La web convierte una cadena vacía o con espacios a
   cero mediante `Number()`; Python la convierte a NaN y la elimina. Son entradas
   distintas de un cero medido. Corregirlo cambiaría las salidas y requiere una
   revisión funcional independiente.
3. **Nombres de analitos.** La agrupación web distingue mayúsculas y minúsculas,
   pero el orden de columnas del pivote compara sin distinguirlas. Un nombre como
   `glucose` puede no aparecer correctamente en la tabla ni en la copia para
   Excel. El CSV de resumen conserva el nombre original. Falta definir una
   normalización común de nombres.

Las pruebas Python cubren descartes, generación de archivos y separación entre
placas. La prueba web verifica ambos modos y la separación entre archivos y placas.

## Verificación del rediseño

- `node --check assets/app.js`.
- `.venv/bin/python -m pytest -q`: 4 pruebas aprobadas. Pandas emite avisos
  preexistentes sobre el uso de `inplace`.
- Comparación con el JavaScript del remoto `d2fcfc3`: 765 filas, 150 pozos, tres
  configuraciones, casos con una réplica, ceros, valores constantes, negativos y
  no numéricos. Coinciden las estadísticas, las banderas, los metadatos y el
  contenido de los CSV, también para modo simple y correcciones por control.
- `tests/browser-smoke.cjs`: carga múltiple, arrastre, plantilla, cinco descargas,
  portapapeles, navegación, invalidación de resultados, errores de formato y
  resultados sin SD/CV definidos, corrección multiplicativa y aditiva en ambos
  modos y aviso de control ausente.
- Chromium: anchos de 1440, 900, 610 y 390 px sin desbordamiento horizontal de página.
  Las tablas mantienen su propio desplazamiento.
- Diálogos: apertura, transición, cierre con botón, Escape y fondo.
- Pie: cita, copia, placa R24 con tres pozos llenos → zoom con tres valores
  dentro de cada pozo → tres barras de media, pausa y preferencia de movimiento
  reducido. Las tres réplicas de cada grupo conservan
  el color gris, cian o violeta durante la transformación.
- Ningún error de consola ni solicitud externa durante la prueba local.
- `hostcell_sync.py --check`: kit, cabecera, pie y logo conformes a la referencia.

Las capturas usan datos sintéticos de prueba. GitHub Pages publica la raíz de
`main` en https://ebalderasr.github.io/ysi-processor/ después del push.
No se han comprobado por HTTP todos los enlaces externos de la suite.

## Mantenimiento del kit

Desde una copia local de Clonalyzer-2:

```bash
python3 scripts/hostcell_sync.py ../ysi-processor
python3 scripts/hostcell_sync.py ../ysi-processor --check
```

No editar los cuatro archivos compartidos de `assets/brand` ni el contenido
entre marcadores `hostcell:header` / `hostcell:footer`. La configuración está
en `hostcell.json` y los estilos propios en `assets/styles.css`.

La animación propia de YSI está en `assets/ysi-footer.js` y `assets/ysi-footer.css`.
El script se carga antes de `signature.js` y monta la ilustración en el contenedor
del pie, desactivando allí el renderizador predeterminado. El kit y sus controles
de cita permanecen idénticos al original y pasan la comprobación de sincronización.
Se usa una R24 de tres filas por ocho posiciones: tres pozos ocupados, uno de cada
color, y veintiuno vacíos. El ciclo de 12.5 s amplía los tres pozos y muestra tres
lecturas dentro de cada uno, reúne cada triplicado en su media y reinicia;
la paleta, las transiciones cúbicas y
el desfase entre grupos siguen el estilo de Clonalyzer. Con movimiento reducido
se muestra la placa quieta. Fuera de pantalla o con la pestaña oculta se pausa.
Los números son ilustrativos y no utilizan archivos cargados.

## Ejecutar las pruebas

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt
.venv/bin/python -m pytest -q
```

La prueba web requiere Node y Playwright, solo como herramientas de desarrollo:

```bash
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/browser-smoke.cjs
node tests/browser-smoke.cjs --capture
node tests/browser-smoke.cjs --capture-footer
```

`--capture` regenera las vistas en `docs/screenshots` y el icono PNG de 180 px.
`--capture-footer` actualiza solo las cuatro capturas de la animación, incluida
la vista móvil; ambos modos ejecutan toda la prueba web.
Para usar un navegador instalado en otra ubicación, definir `BROWSER_EXECUTABLE`.
