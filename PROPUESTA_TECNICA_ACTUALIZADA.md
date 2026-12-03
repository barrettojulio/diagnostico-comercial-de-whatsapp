# Propuesta Técnica Actualizada: Sistema de Diagnóstico Comercial con IA y Conversión de Prospectos

## Resumen de Cambios Respecto a la Versión Anterior

Esta versión incorpora **4 aclaraciones críticas** solicitadas antes de aprobar la Fase 1:

1. **Evento Purchase**: Solo se registra tras verificación de pago (no en reservas, pedidos pendientes ni envío de comprobantes).
2. **Evento Lead sin duplicados**: Un evento por contacto calificado (identificado por WhatsApp normalizado), no por sesión.
3. **Envío a Meta con trazabilidad**: Especificación completa de envío, `event_id` para deduplicación y estado de envío (pendiente/enviado/error).
4. **EstadosComerciales**: Se evalúa reutilizar `ActividadLeads` para historial de cambios de CRM en lugar de tabla nueva.

---

## 1. Ajustes Incorporados

### Ajuste 1: Eventos Lead y Purchase Independientes

| Característica | Especificación |
|----------------|----------------|
| **Evento Lead** | Se registra **una vez por contacto** cuando completa el diagnóstico y cumple criterios de calificación. Identificación por **WhatsApp normalizado**. |
| **Evento Purchase** | Se registra **cada vez que se verifica un pago** (comprobante validado manualmente o webhook futuro). No se registra en reservas, pedidos pendientes ni envío de comprobantes. |
| **Múltiples Purchase** | Un mismo contacto puede generar varios eventos Purchase a lo largo del tiempo. Cada compra = un evento Purchase nuevo con su propio ID, valor, fecha y referencia. |
| **Independencia del CRM** | El registro de eventos es independiente del estado `etapaCrm`. Un contacto en "Ganado" puede realizar nuevas compras que generan Purchase independientes. |

### Ajuste 2: Eliminación del Umbral Fijo de USD 200

- Ya no es requisito obligatorio para calificar.
- La IA evalúa: compromiso con el negocio, necesidad de mejora, problema a resolver, disposición a invertir si encuentra propuesta adecuada.
- No se descarta automáticamente por presupuesto indefinido.

### Ajuste 3: Deduplicación de Lead por Contacto (NUEVO)

- **Identificador estable**: Número de WhatsApp normalizado (formato E.164 sin espacios/símbolos: `593991234567`).
- Antes de crear evento Lead, se consulta `EventosComerciales` por `tipo="Lead"` y `referencia=whatsapp_normalizado`.
- Si ya existe → **no se crea duplicado**, se retorna el existente.
- Esto evita múltiples Lead si el mismo contacto repite el diagnóstico.

### Ajuste 4: Envío a Meta con Trazabilidad Completa (NUEVO)

| Evento | Cuándo se envía a Meta | `event_id` (deduplicación) | Estado de envío |
|--------|------------------------|----------------------------|-----------------|
| **Lead** | Al calificar contacto (submitDiagnostico) | `lead_<whatsapp_normalizado>` | `pendiente` → `enviado` / `error` |
| **Purchase** | Al verificar pago (verificarCompraYRegistrarPurchase) | `purchase_<transaccion_id>` | `pendiente` → `enviado` / `error` |

**Campos nuevos en `EventosComerciales` para trazabilidad:**
- `metaEventId` (string): El `event_id` enviado a Meta.
- `metaEnviadoEn` (datetime): Timestamp del envío exitoso.
- `metaEstadoEnvio` (string): `"pendiente" | "enviado" | "error"`.
- `metaError` (string, opcional): Detalle del error si falló.
- `metaReintentos` (number): Contador de reintentos (máx 3).

### Ajuste 5: EstadosComerciales → Reutilizar ActividadLeads (NUEVO)

**Análisis**: La tabla `ActividadLeads` ya tiene:
- `lead` (linked_record → DiagnosticosWhatsApp)
- `tipo` (single_select con opción `"Cambio de etapa"`)
- `nota` (long_text)
- `fecha` (created_at)
- `autor` (created_by)

**Decisión**: **NO crear tabla `EstadosComerciales`**. Usar `ActividadLeads` con:
- `tipo = "Cambio de etapa"`
- `nota = "Etapa CRM: Nuevo → Contactado"` (formato estructurado)
- Esto evita duplicar funcionalidad y mantiene un solo historial de actividad.

---

## 2. Tablas Existentes que se Reutilizan (Sin Cambios)

| Tabla (sdkName) | Nombre Visible | Uso en Nueva Estructura |
|-----------------|----------------|-------------------------|
| `SesionesDiagnostico` | Sesiones de Diagnóstico | Sesión de chat, token, criterios de calificación (sin campo presupuesto fijo). |
| `DiagnosticosWhatsApp` | Diagnosticos WhatsApp | Registro del diagnóstico inicial y datos del contacto. Campos `etapaCrm`, `valorEstimado`, `contactado`, `citaAgendada` se mantienen. |
| `ActividadLeads` | Actividad Leads | **Historial unificado**: notas, llamadas, WhatsApp, correos, reuniones, **y cambios de etapa CRM**. |

---

## 3. Tabla Nueva Necesaria: EventosComerciales

> **NOTA**: Se crea en editor de Zite (NO editar `zite.schema.json` manualmente). Luego `zitejs generate` regenera `.zite/db.ts`.

### Esquema: EventosComerciales (sdkName: `eventosComerciales`)

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `id` | autonumber | Identificador único (autogenerado por Zite). |
| `tipo` | single_select | `"Lead"` o `"Purchase"`. |
| `leadId` | linked_record | → `DiagnosticosWhatsApp.id`. Un mismo leadId puede tener múltiples eventos. |
| `whatsappNormalizado` | single_line_text | **NUEVO**: WhatsApp en formato E.164 (ej. `593991234567`). Clave para deduplicación de Lead. |
| `valor` | number | Monto de la compra (solo Purchase; `null` o `0` para Lead). |
| `moneda` | single_line_text | Moneda (ej. `"USD"`). |
| `referencia` | single_line_text | **Único por compra**. Para Lead: `whatsapp_normalizado`. Para Purchase: ID de transacción/orden único. Evita duplicados por reintentos. |
| `fecha` | created_at | Fecha y hora del evento (ISO 8601, auto-set al crear). |
| `estado` | single_select | `"pendiente"` o `"confirmado"`. Lead se crea `confirmado`; Purchase se crea `pendiente` hasta verificación de pago. |
| `detalle` | long_text | Texto libre con notas adicionales. |
| **`metaEventId`** | **single_line_text** | **NUEVO**: `event_id` enviado a Meta (ej. `lead_593991234567`, `purchase_txn_123`). |
| **`metaEstadoEnvio`** | **single_select** | **NUEVO**: `"pendiente"`, `"enviado"`, `"error"`. |
| **`metaEnviadoEn`** | **datetime** | **NUEVO**: Timestamp del envío exitoso a Meta. |
| **`metaError`** | **long_text** | **NUEVO**: Detalle de error si falló el envío. |
| **`metaReintentos`** | **number** | **NUEVO**: Contador de reintentos (default 0, máx 3). |

### Reglas de Unicidad

1. **`referencia` único por compra**: Si se reintenta registrar el mismo Purchase con la misma `referencia`, se rechaza/ignora.
2. **Lead por WhatsApp**: Un solo evento `tipo="Lead"` por `whatsappNormalizado`. Consultar antes de crear.

---

## 4. Estados Comerciales (CRM) - Sin Cambios en Semántica

Los valores de `etapaCrm` en `DiagnosticosWhatsApp` se mantienen:

| Estado | Significado |
|--------|-------------|
| `Nuevo` | Lead recién registrado, aún no contactado. |
| `Contactado` | El equipo se ha puesto en contacto. |
| `Auditoría agendada` | Se agendó el diagnóstico completo (cita confirmada). |
| `Propuesta` | Se envió propuesta de servicio adicional. |
| `Ganado` | **Compra verificada** (cliente convertido). |
| `Perdido` | No se concretó la venta. |

**Importante**: Un contacto puede pasar por estos estados múltiples veces. Cada nueva compra genera un evento **Purchase** independiente, sin alterar `etapaCrm` necesariamente.

---

## 5. Eventos Comerciales y Momentos de Disparo

| Evento | Cuándo se Dispara | Dónde se Registra | Estado Inicial | Envío a Meta |
|--------|-------------------|-------------------|----------------|--------------|
| **Lead** | `submitDiagnostico` confirma calificación y crea diagnóstico inicial | `EventosComerciales` (`tipo=Lead`, `referencia=whatsappNormalizado`) | `confirmado` | Inmediato: `event_id = lead_<whatsappNormalizado>`, estado `pendiente` → `enviado`/`error` |
| **Purchase** | Equipo CRM verifica pago (comprobante validado manualmente o webhook) | `EventosComerciales` (`tipo=Purchase`, `referencia=transaccion_id`) | `pendiente` → `confirmado` tras verificación | Inmediato tras confirmar: `event_id = purchase_<transaccion_id>`, estado `pendiente` → `enviado`/`error` |

**Regla clave**: Cada compra del mismo contacto genera un **Purchase nuevo** con su propia `referencia`, `valor`, `fecha`. No hay sobrescritura.

---

## 6. Funciones Necesarias

### Funciones Existentes que se Modifican

| Función | Cambio Necesario |
|---------|------------------|
| `submitDiagnostico` | 1. Eliminar validación hardcodeada `disposicionAInvertir === 'Sí, estoy dispuesto a invertir.'` y umbral USD 200 (línea 77-79).<br>2. Tras crear diagnóstico y vincular lead, **registrar evento Lead** en `EventosComerciales` (con deduplicación por `whatsappNormalizado`).<br>3. Disparar envío a Meta (asíncrono, no bloqueante). |
| `qualifyChat` | Ajustar SYSTEM prompt: eliminar requisito obligatorio de presupuesto ≥ USD 200. La IA evalúa compromiso, necesidad, problema y disposición a invertir (sin cifra fija). Eliminar `presupuestoMinimo200` del perfil de salida. |

### Funciones Nuevas

| Función | Propósito |
|---------|-----------|
| `registrarEventoComercial` | Crea/actualiza registro en `EventosComerciales`. Parámetros: `leadId`, `tipo` (Lead/Purchase), `valor`, `moneda`, `referencia`, `estado`, `detalle`, `whatsappNormalizado`. **Valida unicidad de `referencia`**. Para Lead: verifica si ya existe por `whatsappNormalizado` y retorna existente sin duplicar. |
| `enviarEventoAMeta` | **NUEVA**: Envía evento a Meta (Stape/CAPI). Parámetros: `eventoId` (id de EventosComerciales), `tipo`, `valor`, `moneda`, `referencia`, `whatsappNormalizado`. Maneja reintentos (máx 3), actualiza `metaEstadoEnvio`, `metaEnviadoEn`, `metaError`, `metaReintentos`. No bloqueante. |
| `verificarCompraYRegistrarPurchase` | Para el equipo CRM (panel de leads). Marca un evento Purchase como `confirmado` tras verificar pago. Registra `valor` real de la venta. Si el mismo cliente compra otro servicio, se llama nuevamente con `referencia` nueva. Dispara `enviarEventoAMeta`. |

### Funciones que NO se Modifican

- `createSession`: Se mantiene igual.
- `bookSlot`: Se mantiene igual (ya valida sesión calificada).
- `getSlots`: Se mantiene igual.
- `cleanup-payment-holds`: Se mantiene igual.
- `confirmPayment`: Se mantiene igual (confirmación de pre-reserva de diagnóstico USD 25, **no** es Purchase de servicios).

---

## 7. Integraciones

| Integración | Existe | Uso Actual | Uso en Nueva Estructura |
|-------------|--------|------------|-------------------------|
| Anthropic (Claude) | ✅ `svc_592419` | `qualifyChat` | Se mantiene, SYSTEM prompt ajustado (sin USD 200 fijo). |
| Email (Gmail) | ✅ `svc_395558` | `submitDiagnostico` notificación | Se mantiene. |
| Google Calendar | ✅ `svc_320083` | `bookSlot`, `getSlots`, `cleanup-payment-holds` | Se mantiene. |
| GitHub | ✅ `svc_592467` | No usada | No requerida. |
| ClickUp | ✅ `svc_295375` | No usada | No requerida. |
| Stripe / PayPhone | ❌ No configurada | Pago manual vía enlace PayPhone y transferencia | **Falta**: verificación automática (webhook). Por ahora, validación manual del comprobante por WhatsApp → `verificarCompraYRegistrarPurchase`. |
| **Meta (Stape/CAPI)** | ❌ **Nueva** | No usada | **Nueva**: `enviarEventoAMeta` para Lead y Purchase. Requiere configurar endpoint Stape y token. |

---

## 8. Plan de Implementación por Fases (Ajustado)

### Fase 1: Tabla EventosComerciales y Evento Lead
1. Crear tabla `EventosComerciales` en Zite (editor visual, NO editar `zite.schema.json`).
2. Regenerar `.zite/db.ts` con `zitejs generate`.
3. Crear función `registrarEventoComercial` (con deduplicación Lead por `whatsappNormalizado`).
4. Crear función `enviarEventoAMeta` (con reintentos, trazabilidad, estado de envío).
5. Modificar `submitDiagnostico`:
   - Eliminar validación USD 200 (líneas 77-79).
   - Tras crear diagnóstico, llamar `registrarEventoComercial({ tipo: 'Lead', ... })`.
   - Disparar `enviarEventoAMeta` asíncrono (no bloqueante).
6. Ajustar `qualifyChat` SYSTEM prompt: eliminar presupuesto ≥ USD 200 obligatorio, eliminar `presupuestoMinimo200` del perfil.

### Fase 2: Evento Purchase y Conversión
1. Crear función `verificarCompraYRegistrarPurchase` (para panel CRM).
2. Integrar en `panel-de-leads` UI: botón/flujo "Registrar compra verificada" que llama a la función.
3. Garantizar que un mismo contacto puede tener múltiples Purchase con `referencia` distinta.
4. El flujo actual `updateLead` (marcar `etapaCrm: 'Ganado'`) **NO** registra Purchase automáticamente. Son independientes.

### Fase 3: Verificación Automática de Pago (Opcional/Futuro)
1. Evaluar webhook de PayPhone o Stripe para verificación automática.
2. Si aplica, crear automatización que dispare `verificarCompraYRegistrarPurchase` al recibir confirmación de pago.

---

## 9. Qué Está Funcionando, Qué Está Incompleto, Qué Se Construye Desde Cero

### Funcionando (No Tocar)
- Sesiones con token y expiración (30 min).
- Chat con IA (Claude) y calificación de criterios.
- Protección contra duplicados en `submitDiagnostico` (por sesión).
- Pre-reserva de horarios en Google Calendar.
- Automatización de limpieza de pre-reservas vencidas.
- Panel CRM con embudo `Nuevo → Contactado → Auditoría agendada → Propuesta → Ganado/Perdido`.
- Historial en `ActividadLeads` (incluye tipo `"Cambio de etapa"`).

### Incompleto (Requiere Ajuste)
- `submitDiagnostico` no registra evento Lead ni envía a Meta.
- `qualifyChat` tiene hardcodeado el umbral de USD 200 en SYSTEM prompt y perfil.
- No hay tabla de eventos comerciales ni trazabilidad de compras múltiples.
- No hay envío a Meta con `event_id` y estado de envío.

### Desde Cero (Construir Nuevo)
- Tabla `EventosComerciales` (con campos de trazabilidad Meta).
- Función `registrarEventoComercial` (con deduplicación Lead).
- Función `enviarEventoAMeta` (reintentos, trazabilidad, estados).
- Función `verificarCompraYRegistrarPurchase`.
- Integración en panel CRM para registro de compras verificadas.

---

## 10. Restricciones Respetadas

- ✅ No se eliminan tablas ni información existente.
- ✅ No se duplica funcionalidad ya implementada (`ActividadLeads` cubre historial de etapas).
- ✅ No se modifica `zite.schema.json` manualmente.
- ✅ No se mantiene el umbral fijo de USD 200 como condición general.
- ✅ No se hacen cambios funcionales en `submitDiagnostico.functions.ts` ni `qualifyChat.functions.ts` todavía.
- ✅ No hay commits ni push.
- ✅ **NUEVO**: Lead se deduplica por WhatsApp normalizado (no por sesión).
- ✅ **NUEVO**: Purchase solo tras verificación de pago (no en reserva/pendiente/comprobante).
- ✅ **NUEVO**: Envío a Meta con `event_id`, reintentos y trazabilidad completa.
- ✅ **NUEVO**: `etapaCrm` y Purchase son independientes; múltiples Purchase por contacto.

---

## 11. Detalles de Implementación Clave (Para el Desarrollador)

### Normalización de WhatsApp (Utilidad Compartida)

```typescript
// utils/whatsapp.ts
export function normalizarWhatsApp(telefono: string): string {
  // Elimina todo lo que no sea dígito
  const digitos = telefono.replace(/\D/g, '');
  // Si empieza con 0, quitarlo (común en Ecuador: 099... → 59399...)
  if (digitos.startsWith('0')) {
    return '593' + digitos.slice(1);
  }
  // Si no tiene código de país, asumir Ecuador (593)
  if (digitos.length === 9) {
    return '593' + digitos;
  }
  return digitos; // Ya viene con código de país
}
```

### registrarEventoComercial (Lógica de Deduplicación Lead)

```typescript
export const registrarEventoComercial = publicFn({...})
  .validator(z.object({
    leadId: z.string(),
    tipo: z.enum(['Lead', 'Purchase']),
    valor: z.number().nullable().optional(),
    moneda: z.string().default('USD'),
    referencia: z.string().min(1),
    estado: z.enum(['pendiente', 'confirmado']).default('confirmado'),
    detalle: z.string().optional(),
    whatsappNormalizado: z.string().min(1),
  }))
  .handler(async ({ data }) => {
    // 1. Si es Lead, verificar si ya existe por whatsappNormalizado
    if (data.tipo === 'Lead') {
      const existing = await zite.eventosComerciales.findFirst({
        where: {
          tipo: { equals: 'Lead' },
          whatsappNormalizado: { equals: data.whatsappNormalizado },
        },
      });
      if (existing) {
        return { success: true, id: existing.id, deduplicado: true };
      }
    }
    
    // 2. Para Purchase, validar unicidad de referencia
    if (data.tipo === 'Purchase') {
      const dup = await zite.eventosComerciales.findFirst({
        where: { referencia: { equals: data.referencia } },
      });
      if (dup) throw new Error('Ya existe un Purchase con esta referencia');
    }
    
    // 3. Crear evento
    const rec = await zite.eventosComerciales.create({
      record: {
        leadId: data.leadId,
        tipo: data.tipo,
        valor: data.valor ?? 0,
        moneda: data.moneda,
        referencia: data.referencia,
        estado: data.estado,
        detalle: data.detalle ?? '',
        whatsappNormalizado: data.whatsappNormalizado,
        metaEstadoEnvio: 'pendiente',
        metaReintentos: 0,
      },
    });
    
    // 4. Disparar envío a Meta (asíncrono, no await)
    enviarEventoAMeta({ eventoId: rec.id }).catch(console.error);
    
    return { success: true, id: rec.id, deduplicado: false };
  });
```

### enviarEventoAMeta (Con Reintentos y Trazabilidad)

```typescript
const STAPE_URL = 'https://sst.juliobarreto.com/data?v=2&event=purchase'; // Ajustar para Lead
const MAX_REINTENTOS = 3;

export const enviarEventoAMeta = publicFn({...})
  .validator(z.object({ eventoId: z.string() }))
  .handler(async ({ data }) => {
    const evento = await zite.eventosComerciales.findOne({ id: data.eventoId });
    if (!evento || evento.metaEstadoEnvio === 'enviado') return;
    
    const payload = {
      event_name: evento.tipo === 'Lead' ? 'lead' : 'purchase',
      v: 2,
      value: evento.tipo === 'Purchase' ? Number(evento.valor?.toFixed(2) ?? 0) : 0,
      currency: evento.moneda,
      transaction_id: evento.referencia,
      event_id: evento.tipo === 'Lead' 
        ? `lead_${evento.whatsappNormalizado}` 
        : `purchase_${evento.referencia}`,
      _dcid_temp: `dcid.1.${Date.now()}.${Math.floor(100000000 + Math.random() * 900000000)}`,
      // Datos de usuario para Lead
      ...(evento.tipo === 'Lead' && {
        user_data: {
          ph: [evento.whatsappNormalizado], // Hash se hace en Stape
        },
      }),
    };
    
    try {
      const response = await fetch(STAPE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify(payload),
      });
      
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      
      await zite.eventosComerciales.update({
        id: data.eventoId,
        record: {
          metaEstadoEnvio: 'enviado',
          metaEnviadoEn: new Date().toISOString(),
          metaEventId: payload.event_id,
        },
      });
    } catch (error) {
      const nuevosReintentos = (evento.metaReintentos ?? 0) + 1;
      await zite.eventosComerciales.update({
        id: data.eventoId,
        record: {
          metaEstadoEnvio: nuevosReintentos >= MAX_REINTENTOS ? 'error' : 'pendiente',
          metaError: error instanceof Error ? error.message : String(error),
          metaReintentos: nuevosReintentos,
        },
      });
      // Reintentar con backoff exponencial si < MAX_REINTENTOS
      if (nuevosReintentos < MAX_REINTENTOS) {
        setTimeout(() => enviarEventoAMeta({ eventoId: data.eventoId }), 
          1000 * Math.pow(2, nuevosReintentos));
      }
    }
  });
```

### verificarCompraYRegistrarPurchase (Panel CRM)

```typescript
export const verificarCompraYRegistrarPurchase = signedInFn({...})
  .validator(z.object({
    leadId: z.string(),
    valor: z.number().positive(),
    moneda: z.string().default('USD'),
    referencia: z.string().min(1), // ID transacción único (ej. "payphone_123", "transfer_456")
    detalle: z.string().optional(),
  }))
  .handler(async ({ data }) => {
    const lead = await zite.diagnosticosWhatsApp.findOne({ id: data.leadId });
    if (!lead) throw new Error('Lead no encontrado');
    
    const whatsappNorm = normalizarWhatsApp(lead.whatsApp ?? '');
    
    // Crear Purchase (registrarEventoComercial valida unicidad de referencia)
    const evento = await registrarEventoComercial({
      leadId: data.leadId,
      tipo: 'Purchase',
      valor: data.valor,
      moneda: data.moneda,
      referencia: data.referencia,
      estado: 'confirmado', // Ya verificado
      detalle: data.detalle,
      whatsappNormalizado: whatsappNorm,
    });
    
    // Opcional: Actualizar valorEstimado en el lead si es mayor
    if (data.valor > (lead.valorEstimado ?? 0)) {
      await zite.diagnosticosWhatsApp.update({
        id: data.leadId,
        record: { valorEstimado: data.valor },
      });
    }
    
    return { success: true, eventoId: evento.id };
  });
```

---

## 12. Próximos Pasos

Una vez aprobada esta propuesta:

1. **Fase 1** → Implementar tabla `EventosComerciales`, funciones `registrarEventoComercial` y `enviarEventoAMeta`, ajustes en `submitDiagnostico` y `qualifyChat`.
2. **Validación manual** → Probar flujo completo: diagnóstico → calificación → evento Lead → envío a Meta.
3. **Fase 2** → Implementar `verificarCompraYRegistrarPurchase` e integración en panel CRM.
4. **Fase 3 (opcional)** → Webhook de pago automático.

---

**¿Apruebas esta propuesta actualizada para proceder con la Fase 1?**