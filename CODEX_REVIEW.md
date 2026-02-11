# CODEX_REVIEW — SOC-SIEM-AI

Fecha: 2026-02-11  
Alcance revisado: arquitectura, backend, frontend, despliegue Docker, seguridad, observabilidad, preparación de cumplimiento y paso a producción.

## 1) Skills y herramientas encontradas

Se ejecutó búsqueda de skills con `npx skills find` (tal como pediste) para compliance/auditoría:

- `mastepanoski/claude-skills@iso-42001-ai-governance`  
  Instalar: `npx skills add mastepanoski/claude-skills@iso-42001-ai-governance`
- `melodic-software/claude-code-plugins@security-frameworks`  
  Instalar: `npx skills add melodic-software/claude-code-plugins@security-frameworks`
- `alirezarezvani/claude-skills@isms-audit-expert`  
  Instalar: `npx skills add alirezarezvani/claude-skills@isms-audit-expert`
- `omer-metin/skills-for-antigravity@llm-security-audit`  
  Instalar: `npx skills add omer-metin/skills-for-antigravity@llm-security-audit`

Recomendación práctica: instalar como mínimo `iso-42001-ai-governance` + `isms-audit-expert` para convertir este review en plan de auditoría trazable.

## 2) Observación importante sobre “ISO 24001”

No he encontrado una referencia oficial clara en ISO para una norma de ciber/IA llamada “ISO 24001”.  
Sí existe oficialmente:

- `ISO/IEC 42001:2023` (AIMS - gestión de IA): https://www.iso.org/standard/42001
- `ISO/IEC 27001:2022` (ISMS - seguridad de la información): https://www.iso.org/standard/54534.html

Por eso, para no dejar huecos, este análisis toma:

- “ISO 24001” como **objetivo de gestión de seguridad** equivalente a enfoque ISMS (similar a 27001),
- ENS como marco regulatorio español (RD 311/2022),
- ISO/IEC 42001 para gobernanza IA.

## 3) Estado actual del proyecto (resumen ejecutivo)

### Fortalezas reales ya implementadas

- Arquitectura desacoplada y modular con colas + persistencia:
  - `docker-compose.yml`
  - `docs/ARCHITECTURE.md`
- Cadena de valor funcional de inteligencia:
  - Scraper (RSS/JSON/CSV), cola Redis, procesamiento IA, almacenamiento PostgreSQL, API FastAPI, frontend React.
- Auth base y planes `free/premium/pro`:
  - `services/api/app/models/user.py`
  - `services/api/app/routers/auth.py`
- Lógica freemium/pro en chat y feed personalizado:
  - `services/api/app/routers/chat.py`
  - `services/api/app/routers/articles.py`
- Ingesta de datos estratégicos para dashboards:
  - `services/scraper/app/workers/security_data_ingest.py`
  - `services/api/app/services/dashboard_ingest.py`
- Observabilidad base (Prometheus + Grafana + métricas por servicio):
  - `infra/prometheus/prometheus.yml`
  - `services/api/app/middleware/metrics.py`
  - `shared/soc_shared/metrics.py`
- Controles de seguridad básicos:
  - headers de seguridad, CORS, rate limit global, API key en rutas sensibles.
  - `services/api/app/main.py`
  - `services/api/app/middleware/auth.py`

### Riesgos/limitaciones relevantes

- Sin CI/CD ni tests automáticos reales (solo `conftest.py`):
  - `services/api/tests/conftest.py`
- Configuraciones de desarrollo activas y defaults débiles:
  - `API_DEBUG=true`, `JWT_SECRET=change-this-in-production` en `.env.example`
  - `services/api/app/config.py`
  - `.env.example`
- Exposición de puertos internos por defecto en compose:
  - postgres/redis/prometheus/elasticsearch/kibana/grafana.
  - `docker-compose.yml`
- Dockerfiles no hardenizados para producción:
  - imagen base sin usuario no-root; API arranca con `--reload`.
  - `services/api/Dockerfile`
- Sin trazabilidad formal de controles para certificación (evidencia, políticas, auditoría interna, gestión de riesgos formal).
- ENS/ISO 42001 requieren gobernanza documental + roles + ciclo auditado, no solo código.

## 4) Alineación por marco

## 4.1 Alineación tipo ISMS (referencia práctica para “ISO 24001/27001”)

Estado global estimado: **Parcial (40-50%)**

Cumple/parcial:

- Gestión de activos técnicos y arquitectura definida: parcial.
- Controles técnicos base (auth, headers, rate limit, logging, métricas): parcial.
- Gestión de vulnerabilidad y hardening formal: débil.
- Continuidad, auditoría interna, gestión de cambios y proveedores: incompleto.

Brechas principales:

- Falta `ISMS` formal (alcance, contexto, objetivos medibles, SoA, plan de tratamiento de riesgos).
- Sin evidencia operativa audit-ready (registros de revisión de dirección, auditoría interna, acciones correctivas).
- Sin pipeline de control continuo (SAST/DAST/dependency scanning en CI).

## 4.2 Alineación ENS (RD 311/2022)

Referencia: https://www.boe.es/buscar/act.php?id=BOE-A-2022-7191  
Estado global estimado: **Parcial-bajo (30-40%)**

Puntos a favor:

- Base de medidas técnicas: autenticación JWT, control de acceso por dependencia, registros estructurados, métricas, backups documentados (`docs/DEPLOYMENT.md`).
- Segmentación funcional por servicios y trazabilidad con `correlation_id`.

Brechas ENS críticas:

- Falta categorización formal del sistema (Básica/Media/Alta) y perfilado ENS.
- Falta marco organizativo formal (roles ENS, política de seguridad aprobada, comité, gestión de riesgos conforme ENS).
- Falta evidenciar medidas del Anexo II y su auditoría.
- Exposición de puertos internos y configuraciones de dev incompatibles con conformidad.
- Falta plan de continuidad probado, gestión de incidentes formal ENS y auditorías periódicas con evidencias.

## 4.3 Alineación ISO/IEC 42001 (AIMS)

Referencia: https://www.iso.org/standard/42001  
Estado global estimado: **Parcial (35-45%)**

Puntos a favor:

- Ya hay uso formal de IA en procesos concretos (chat, enriquecimiento de artículos).
- Existe configuración de proveedor/modelo y componentes separados (`llm_service`, `ai-processor`).
- Se introdujo cierta personalización por perfil profesional en plan `pro`.

Brechas ISO 42001 clave:

- Falta AIMS formal (política IA, objetivos IA, alcance, responsables, supervisión, mejora continua con evidencias).
- Falta evaluación de riesgos IA sistemática (sesgo, seguridad del modelo, fiabilidad, privacidad, uso indebido).
- Falta gobernanza de prompts/modelos/versionado y criterios de aprobación.
- Falta monitoreo de desempeño de IA con métricas de calidad y seguridad (alucinación, toxicidad, consistencia).
- Falta proceso formal de incidentes de IA y control de cambios de modelo.

## 5) Features que faltan para mejorar “exponencialmente”

Impacto alto (producto + seguridad + operación):

1. Motor de alertas SOC real (reglas, umbrales, notificaciones, SLA de triage).
2. Correlación y priorización avanzada (MITRE ATT&CK, IoC confidence, scoring multiparámetro).
3. Case management básico (estado, owner, notas, timeline de investigación).
4. Pipeline de calidad de IA (evaluaciones offline/online, datasets de validación, guardrails de salida).
5. Detección de prompt abuse y policy filters para chat.
6. RBAC real por rol (analyst/admin/auditor) y auditoría de acciones de usuario.
7. SSO/OIDC para enterprise (no obligatorio ahora, pero clave para producción B2B).
8. CI/CD de seguridad (SAST, dependency scan, secrets scan, container scan, IaC scan).
9. Hardening de contenedores + runtime policies (non-root, read-only FS, seccomp/cap-drop).
10. DR real: backups automáticos + restore testado + RPO/RTO definidos.
11. SLA/SLO + alerting operativo (latencia API, backlog Redis, tasa de fallos IA).
12. Trazabilidad legal/compliance (evidencias, auditoría interna, registros de revisión de dirección).

## 6) Mínimo imprescindible para llevarlo a producción

Objetivo: pasar de entorno funcional a **producción operable y defendible** sin rediseño de arquitectura.

### Bloque P0 (obligatorio antes de exponer internet)

1. Endurecer configuración:
   - `API_DEBUG=false`, `JWT_SECRET` robusto, `API_KEY` robusto.
   - Rotar todas las credenciales.
2. Cerrar puertos internos:
   - no publicar postgres/redis/prometheus/elasticsearch/kibana al host público.
3. TLS obligatorio:
   - reverse proxy con HTTPS, HSTS, dominios reales.
4. Docker hardening:
   - quitar `--reload` en API.
   - ejecutar servicios con usuario no-root.
5. Backups y restore:
   - backup diario + prueba de restauración documentada.
6. Observabilidad operativa:
   - alertas mínimas (salud API, cola Redis, errores IA, caída de DB).

### Bloque P1 (2-4 semanas)

1. Test suite mínima automatizada:
   - auth, chat limits, my-news, dashboard endpoints, migraciones.
2. Pipeline CI:
   - lint + tests + security scans + imagenes.
3. Gestión formal de incidencias:
   - runbooks de seguridad + on-call + postmortem.
4. Trazabilidad compliance:
   - matriz control->evidencia para ENS e ISO 42001.

### Bloque P2 (4-8 semanas)

1. AIMS formal (ISO 42001):
   - política IA, riesgos IA, métricas de desempeño y revisión periódica.
2. ENS-ready:
   - categorización formal, perfilado de medidas, auditoría interna ENS.
3. ISMS-lite:
   - registro de riesgos, SoA inicial, plan de tratamiento.

## 7) Recomendación concreta de ruta (rápida y realista)

Semana 1:

- Cerrar exposición de puertos, TLS, secretos, debug off, no-root, quitar reload.

Semana 2:

- Tests críticos + CI básico + alertas + backup/restore validado.

Semana 3-4:

- Matriz ENS/ISO42001 con evidencias y procedimientos operativos.

Con eso, el proyecto pasa de “demo fuerte” a “producción inicial controlada”.

## 8) Conclusión

SOC-SIEM-AI está en un punto técnicamente sólido para iterar rápido: ya tiene ingesta multi-fuente, enriquecimiento IA, dashboards, auth/planes y observabilidad base.  
Lo que falta para producción y cumplimiento no es un cambio de arquitectura, sino **disciplina operacional y de gobernanza**:

- hardening y control continuo,
- pruebas y pipeline,
- evidencias de cumplimiento (ENS/ISO 42001/ISMS).

Si quieres, en el siguiente paso te preparo un **plan de ejecución por tickets** (P0/P1/P2) con estimación por horas y definición de “done” para cada control.

