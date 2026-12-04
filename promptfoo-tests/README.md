# Pruebas de Fernanda con Promptfoo

La batería contiene 15 escenarios conversacionales y llama a la aplicación publicada. Cada caso crea una sesión nueva en la base de datos.

## Archivos

- `promptfooconfig.yaml`: 15 escenarios que cubren calificación, descarte, información pendiente, autoridad compartida, urgencia, presupuesto y respuestas ambiguas.
- `fernanda-provider.mjs`: crea la sesión, envía respuestas simuladas y repite cada solicitud para comprobar que los reintentos no duplican turnos. Al finalizar, vuelve a leer la sesión mediante `getSession` para comprobar el estado, los criterios y el vínculo con el lead.
- `fernanda-assertions.js`: valida cierre, secuencia, una pregunta por intervención, ausencia de asesoría anticipada, criterios válidos, coherencia de calificación, persistencia y vínculo con CRM.

## Preparación

Desde la carpeta local del repositorio:

```powershell
git pull

Copy-Item ".\promptfoo-tests\fernanda-provider.mjs" "$HOME\promptfoo-pruebas\" -Force
Copy-Item ".\promptfoo-tests\fernanda-assertions.js" "$HOME\promptfoo-pruebas\" -Force
Copy-Item ".\promptfoo-tests\promptfooconfig.yaml" "$HOME\promptfoo-pruebas\" -Force

cd "$HOME\promptfoo-pruebas"
npx promptfoo@latest eval
```

Para revisar los resultados:

```powershell
npx promptfoo@latest view
```

## Cómo interpretar los resultados

- Los casos aprobados se conservan como regresiones: no se eliminan; sirven para detectar si una corrección rompe un comportamiento que ya funcionaba.
- Los casos fallidos se revisan por control específico. No se corrige el prompt a ciegas ni se cambia una regla solo para hacer pasar el test.
- La API devuelve y persiste el estado comercial (`calificado`, `descartado`, `pendiente` o `proceso_confirmado`) por separado del estado técnico de la sesión. El provider vuelve a leer la sesión para comprobar que los criterios y el estado quedaron guardados.
- El estado técnico de la sesión (`En proceso`, `Completada`, `Expirada`) no debe sustituir el estado comercial del prospecto.
- Promptfoo prueba el API conversacional y la persistencia de la base de datos. No ejecuta los componentes visuales ni el selector de país. El provider guarda los tres datos directamente por API con valores de prueba; por tanto, no demuestra que la interfaz los solicite uno por uno ni que el selector funcione. Eso requiere una prueba de navegador (por ejemplo, Playwright).
- Cada ejecución crea sesiones reales en la base de datos. No modifica el prompt ni el flujo de Fernanda.
- Las respuestas simuladas son guiones fijos. Los controles son deterministas y no sustituyen una revisión humana.
- Un resultado de 100 % solo significa que pasaron los controles configurados; no demuestra que Fernanda sea perfecta.
- No ejecutes muchas veces seguidas: cada turno llama al modelo y puede generar consumo.
- Si Zite todavía no sincronizó el cambio funcional que se quiere evaluar, primero hay que sincronizar la app publicada. Los cambios de esta batería de pruebas, por sí solos, no requieren sincronizar Zite.
