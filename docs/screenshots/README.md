# Vista previa del rediseño

Capturas en Chromium con movimiento reducido. Los CSV son sintéticos y están
definidos en [browser-smoke.cjs](../../tests/browser-smoke.cjs).

| Vista | Captura |
|---|---|
| Configuración, escritorio (1440 px) | [01-setup.png](01-setup.png) |
| Resultados, escritorio (1440 px) | [02-results.png](02-results.png) |
| Resultados, móvil (390 px) | [03-mobile-results.png](03-mobile-results.png) |
| Configuración, móvil (390 px) | [04-mobile-setup.png](04-mobile-setup.png) |
| Corrección por control, escritorio | [05-control-correction.png](05-control-correction.png) |
| Animación: placa R24 con tres pozos ocupados | [06-footer-r24.png](06-footer-r24.png) |
| Animación: zoom con tres lecturas dentro de cada pozo | [07-footer-readings.png](07-footer-readings.png) |
| Animación: tres barras de media | [08-footer-means.png](08-footer-means.png) |
| Animación: zoom con lecturas, móvil (390 px) | [09-footer-readings-mobile.png](09-footer-readings-mobile.png) |

Regenerar con `node tests/browser-smoke.cjs --capture`.
Para actualizar solo las capturas de la animación: `node tests/browser-smoke.cjs --capture-footer`.
Ver requisitos e instrucciones en la [revisión](../review.md#ejecutar-las-pruebas).
