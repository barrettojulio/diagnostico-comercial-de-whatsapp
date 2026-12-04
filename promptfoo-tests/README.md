# Pruebas de Fernanda con Promptfoo

Estas pruebas llaman a la aplicación publicada y crean una sesión nueva en la base de datos por cada caso.

## Archivos
- `promptfooconfig.yaml`: tres escenarios de conversación.
- `fernanda-provider.mjs`: crea la sesión y envía las respuestas simuladas del cliente, turno por turno.

## Preparación
1. En PowerShell, entra a la carpeta donde ejecutaste `npx promptfoo@latest init`.
2. Copia estos dos archivos (`promptfooconfig.yaml` y `fernanda-provider.mjs`) a esa carpeta, reemplazando la configuración inicial si existe.
3. Ejecuta:

```powershell
npx promptfoo@latest eval
```

4. Abre los resultados:

```powershell
npx promptfoo@latest view
```

## Importante
- Cada ejecución crea sesiones reales en la base de datos de la aplicación publicada.
- No modifica el prompt ni el flujo de Fernanda.
- Las respuestas del cliente son guiones fijos para poder comparar el comportamiento entre ejecuciones; no requieren una API key adicional para simular al cliente.
- No ejecutes muchas veces seguidas: cada turno llama al modelo de Fernanda y puede generar consumo.
- Si la app no se ha sincronizado todavía con el último cambio, `/api/createSession` devolverá 404. Espera la sincronización de Zite antes de ejecutar.
