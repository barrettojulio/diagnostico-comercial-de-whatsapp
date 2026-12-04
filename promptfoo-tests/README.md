# Pruebas de Fernanda con Promptfoo

La batería contiene 15 escenarios conversacionales y llama a la aplicación publicada. Cada caso crea una sesión nueva en la base de datos.

## Archivos

- `promptfooconfig.yaml`: 15 escenarios que cubren calificación, descarte, información pendiente, autoridad compartida, urgencia, presupuesto y respuestas ambiguas.
- `fernanda-provider.mjs`: crea la sesión y envía las respuestas simuladas del cliente, turno por turno.
- `fernanda-assertions.js`: valida cierre, secuencia, una pregunta por intervención, ausencia de asesoría anticipada, criterios válidos, coherencia de calificación y estado comercial explícito.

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
- La batería espera una clasificación comercial explícita: `calificado`, `descartado` o `pendiente`. Actualmente el backend devuelve principalmente `califica` y los criterios; todavía no expone ese estado comercial como campo independiente. Por eso el control `estado_comercial_persistido` debe señalar esa brecha hasta que se implemente.
- El estado técnico de la sesión (`En proceso`, `Completada`, `Expirada`) no debe sustituir el estado comercial del prospecto.
- Promptfoo prueba el API conversacional. No simula el formulario visual de captura de contacto. La captura de nombres completos, WhatsApp y nombre del negocio requiere una prueba de interfaz aparte; el flujo actual la solicita después de que el prospecto califica.
- Cada ejecución crea sesiones reales en la base de datos. No modifica el prompt ni el flujo de Fernanda.
- Las respuestas simuladas son guiones fijos. Los controles son deterministas y no sustituyen una revisión humana.
- Un resultado de 100 % solo significa que pasaron los controles configurados; no demuestra que Fernanda sea perfecta.
- No ejecutes muchas veces seguidas: cada turno llama al modelo y puede generar consumo.
- Si Zite todavía no sincronizó el cambio funcional que se quiere evaluar, primero hay que sincronizar la app publicada. Los cambios de esta batería de pruebas, por sí solos, no requieren sincronizar Zite.
