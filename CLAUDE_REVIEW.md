# SOC-SIEM-AI: Audit completo del proyecto

Fecha de revision: 11 de febrero de 2026
Revisor: Claude Opus 4.6 (Anthropic)
Alcance: Analisis integral del proyecto, alineacion normativa
(ISO 27001, ENS, ISO 42001) y hoja de ruta a produccion.

> **Nota:** El usuario referencio "ISO 24001", que no corresponde a un
> estandar reconocido. Este documento asume **ISO 27001:2022** (Sistemas
> de Gestion de Seguridad de la Informacion), que es el estandar
> aplicable al contexto de ciberseguridad del proyecto.

---

## 1. Resumen ejecutivo

SOC-SIEM-AI es una plataforma de inteligencia en ciberseguridad que
automatiza la recoleccion de amenazas desde fuentes RSS/JSON/CSV, las
analiza con modelos de IA (OpenAI, Anthropic, Ollama via LiteLLM), y
las presenta a traves de una API REST y un dashboard React. El proyecto
demuestra un nivel de madurez tecnica notable para un proyecto
individual, con patrones de produccion bien implementados.

### Fortalezas principales

- Arquitectura de microservicios desacoplada (4 servicios + shared pkg)
- Pipeline resiliente: reintentos, DLQ, idempotencia, deduplicacion
- Observabilidad completa: structlog JSON, Prometheus, Grafana, ELK
- Seguridad por capas: JWT + API Key + rate limiting + security headers
- Correlation ID end-to-end para trazabilidad total
- Documentacion exhaustiva (ARCHITECTURE, SECURITY, DEPLOYMENT, RUNBOOK)
- Sistema de suscripcion multi-tier (Free/Premium/Pro)

### Debilidades criticas

- **Zero tests automatizados** (solo existe `conftest.py` vacio)
- **Sin pipeline CI/CD**
- **Sin cifrado en reposo** para datos sensibles en PostgreSQL
- **JWT en localStorage** (vulnerable a XSS)
- **Sin politica formal de gestion de IA** (requerido por ISO 42001)
- **Sin registro de actividades de administracion** (audit log)
- **Sin backup automatizado**
- **Sin gestion de vulnerabilidades** en dependencias

---

## 2. Inventario tecnico del proyecto

### 2.1 Servicios y componentes

| Servicio | Tecnologia | Lineas aprox. | Estado |
|---|---|---|---|
| `services/api/` | FastAPI + SQLAlchemy async | ~2500 | Funcional |
| `services/scraper/` | APScheduler + httpx + feedparser | ~1200 | Funcional |
| `services/ai-processor/` | LiteLLM + Jinja2 + Redis consumer | ~800 | Funcional |
| `services/frontend/` | React 18 + TypeScript + Vite + Tailwind | ~3000 | Funcional |
| `shared/soc_shared/` | Schemas + logging + metrics + redis | ~400 | Funcional |
| `infra/` | Prometheus + Grafana + ELK configs | ~200 | Funcional |

### 2.2 Fuentes de inteligencia configuradas

| Tipo | Cantidad | Ejemplos |
|---|---|---|
| RSS | 15 | The Hacker News, BleepingComputer, CISA, Unit42, MSRC |
| JSON | 4 | CISA KEV, NVD CVE (recent + full), HuggingFace LLM Leaderboard |
| CSV | 2 | FIRST EPSS, FRED Semiconductor Prices |

### 2.3 Modelos de base de datos

9 tablas principales: `sources`, `articles`, `ai_analyses`, `tags`,
`article_tags`, `users`, `user_ai_usage`, `subscriptions`,
`user_profiles`. Mas 4 tablas de dashboard: `kev_item`, `epss_score`,
`ai_benchmark`, `price_series_point`.

### 2.4 Endpoints API

- **3 publicos**: health, register, login
- **12 protegidos** (JWT): articles, chat, profile, billing, dashboard
- **3 admin** (API Key): health/detailed, stats/overview, stats/trends
- **Rate limiting**: 60/min general, 10/min auth

---

## 3. Alineacion con ISO 27001:2022

ISO 27001:2022 define los requisitos para un Sistema de Gestion de
Seguridad de la Informacion (SGSI). Se estructura en clausulas (4-10)
y controles del Anexo A (93 controles en 4 temas).

### 3.1 Clausulas del SGSI

| Clausula | Requisito | Estado | Detalle |
|---|---|---|---|
| 4.1 | Contexto de la organizacion | No implementado | No existe documento de contexto ni partes interesadas |
| 4.2 | Partes interesadas | No implementado | No se identifican stakeholders ni requisitos |
| 4.3 | Alcance del SGSI | Parcial | `ARCHITECTURE.md` define el sistema pero no el alcance SGSI formal |
| 4.4 | SGSI y sus procesos | No implementado | No existe sistema de gestion formal |
| 5.1 | Liderazgo y compromiso | No implementado | No hay politica de seguridad de la informacion |
| 5.2 | Politica de SI | No implementado | `SECURITY.md` documenta controles tecnicos pero no es una politica formal |
| 5.3 | Roles y responsabilidades | No implementado | No hay RACI ni roles de seguridad definidos |
| 6.1 | Evaluacion de riesgos | No implementado | No existe analisis de riesgos formal |
| 6.2 | Objetivos de SI | No implementado | No hay objetivos medibles de seguridad |
| 6.3 | Planificacion de cambios | Parcial | Alembic gestiona cambios de DB pero no hay Change Management formal |
| 7.1-7.4 | Recursos y competencia | No aplicable | Proyecto individual |
| 7.5 | Informacion documentada | Parcial | Buena documentacion tecnica pero sin control de versiones documental |
| 8.1 | Planificacion operacional | Parcial | Docker Compose profiles + Makefile |
| 8.2 | Evaluacion de riesgos | No implementado | No hay proceso de evaluacion periodica |
| 8.3 | Tratamiento de riesgos | No implementado | No existe plan de tratamiento |
| 9.1 | Monitoreo y medicion | Implementado | Prometheus + Grafana + structlog + ELK |
| 9.2 | Auditoria interna | No implementado | No hay programa de auditoria |
| 9.3 | Revision por la direccion | No implementado | No hay proceso de revision |
| 10.1 | No conformidades | No implementado | No hay proceso de mejora continua |
| 10.2 | Mejora continua | No implementado | No hay proceso formal |

### 3.2 Controles del Anexo A (seleccion relevante)

#### Tema: Controles organizacionales (A.5)

| Control | Descripcion | Estado | Gap |
|---|---|---|---|
| A.5.1 | Politicas de SI | No implementado | Falta politica formal aprobada |
| A.5.2 | Roles y responsabilidades | No implementado | Falta RACI de seguridad |
| A.5.7 | Inteligencia de amenazas | **Implementado** | El core del proyecto |
| A.5.8 | SI en gestion de proyectos | Parcial | Security by design en arquitectura |
| A.5.23 | SI para servicios cloud | No implementado | Sin politica de uso de cloud |
| A.5.29 | SI durante disrupcion | No implementado | Sin plan BCP/DRP |
| A.5.30 | Preparacion TIC para continuidad | Parcial | Docker facilita recovery pero sin RTO/RPO |

#### Tema: Controles de personas (A.6)

| Control | Descripcion | Estado | Gap |
|---|---|---|---|
| A.6.1 | Seleccion | No aplicable | Proyecto individual |
| A.6.3 | Concienciacion | No aplicable | Proyecto individual |
| A.6.5 | Responsabilidades tras finalizacion | No implementado | Sin politica de offboarding |

#### Tema: Controles fisicos (A.7)

No aplican directamente al ser un proyecto containerizado. Serian
relevantes al desplegar en infraestructura propia.

#### Tema: Controles tecnologicos (A.8)

| Control | Descripcion | Estado | Gap |
|---|---|---|---|
| A.8.1 | Dispositivos de usuario | No aplicable | Backend containerizado |
| A.8.2 | Acceso privilegiado | Parcial | API Key para admin, pero sin RBAC |
| A.8.3 | Restriccion de acceso | **Implementado** | JWT + plan tiers + rate limiting |
| A.8.4 | Acceso a codigo fuente | Parcial | Git pero sin proteccion de ramas |
| A.8.5 | Autenticacion segura | **Implementado** | bcrypt + JWT + rate limiting en auth |
| A.8.6 | Gestion de capacidad | Parcial | Prometheus metrics pero sin alertas |
| A.8.7 | Proteccion contra malware | No implementado | Sin escaneo de dependencias |
| A.8.8 | Gestion de vulnerabilidades tecnicas | No implementado | Sin Dependabot/Snyk/Trivy |
| A.8.9 | Gestion de configuracion | **Implementado** | pydantic-settings + .env + Docker |
| A.8.10 | Eliminacion de informacion | No implementado | Sin politica de retencion/purga |
| A.8.11 | Enmascaramiento de datos | No implementado | Passwords hasheadas pero sin PII masking |
| A.8.12 | Prevencion de fuga de datos | Parcial | .gitignore protege .env pero sin DLP |
| A.8.15 | Registro de eventos | **Implementado** | structlog JSON + correlation ID + ELK |
| A.8.16 | Actividades de monitoreo | **Implementado** | Prometheus + Grafana dashboards |
| A.8.20 | Seguridad de redes | Parcial | Docker network isolation + CORS |
| A.8.24 | Uso de criptografia | Parcial | bcrypt para passwords, pero sin TLS interno |
| A.8.25 | Ciclo de vida de desarrollo seguro | Parcial | Security headers, pero sin SAST/DAST |
| A.8.26 | Requisitos de seguridad de apps | Parcial | OWASP documentado en SECURITY.md |
| A.8.28 | Codificacion segura | Parcial | Async/await, parameterized queries, pero sin revision formal |

### 3.3 Resumen ISO 27001

| Categoria | Implementado | Parcial | No implementado |
|---|---|---|---|
| Clausulas SGSI (4-10) | 1 | 4 | 12 |
| Controles Anexo A evaluados | 7 | 10 | 11 |
| **Nivel de alineacion estimado** | | | **~25%** |

> **Veredicto ISO 27001:** El proyecto tiene controles tecnicos solidos
> (autenticacion, logging, monitoring) pero carece completamente de
> la capa de gestion (politicas, riesgos, auditorias, mejora continua).
> Para certificacion se requiere un esfuerzo significativo en
> documentacion de gobierno.

---

## 4. Alineacion con ENS (Esquema Nacional de Seguridad)

El ENS (Real Decreto 311/2022) establece la politica de seguridad
para la Administracion electronica en Espana. Se estructura en
principios basicos, requisitos minimos y medidas de seguridad agrupadas
en marcos organizativo, operacional y de proteccion.

### 4.1 Categorizacion del sistema

Para un sistema que procesa inteligencia de ciberseguridad, la
categorizacion probable es:

| Dimension | Nivel estimado | Justificacion |
|---|---|---|
| Confidencialidad | MEDIO | Datos de amenazas (no clasificados pero sensibles) |
| Integridad | ALTO | Decisiones de seguridad basadas en estos datos |
| Disponibilidad | MEDIO | Impacto operacional si no esta disponible |
| Autenticidad | MEDIO | Fuentes deben ser verificables |
| Trazabilidad | ALTO | Necesaria para investigaciones |
| **Categoria del sistema** | **MEDIA** | Mayor nivel individual |

### 4.2 Marco organizativo [org]

| Medida | Descripcion | Nivel requerido | Estado | Gap |
|---|---|---|---|---|
| org.1 | Politica de seguridad | BASICO | No implementado | Falta politica formal |
| org.2 | Normativa de seguridad | MEDIO | No implementado | Sin normativa detallada |
| org.3 | Procedimientos de seguridad | MEDIO | Parcial | RUNBOOK.md cubre operaciones |
| org.4 | Proceso de autorizacion | MEDIO | No implementado | Sin proceso formal |

### 4.3 Marco operacional [op]

| Medida | Descripcion | Nivel | Estado | Gap |
|---|---|---|---|---|
| op.pl.1 | Analisis de riesgos | BASICO | No implementado | Sin analisis MAGERIT |
| op.pl.2 | Arquitectura de seguridad | MEDIO | **Implementado** | ARCHITECTURE.md + SECURITY.md |
| op.pl.3 | Adquisicion de nuevos componentes | MEDIO | Parcial | Docker images pero sin proceso formal |
| op.pl.4 | Dimensionamiento/gestion de capacidad | MEDIO | Parcial | Prometheus pero sin alertas |
| op.pl.5 | Componentes certificados | MEDIO | No implementado | Sin catalogo de componentes certificados |
| op.acc.1 | Identificacion | BASICO | **Implementado** | Email como identificador unico |
| op.acc.2 | Requisitos de acceso | BASICO | **Implementado** | JWT + plan tiers |
| op.acc.3 | Segregacion de funciones | MEDIO | Parcial | Admin vs user pero sin RBAC |
| op.acc.4 | Proceso de gestion de derechos | MEDIO | Parcial | Plan tiers pero sin workflow de aprobacion |
| op.acc.5 | Mecanismo de autenticacion | MEDIO | **Implementado** | bcrypt + JWT + rate limiting |
| op.acc.6 | Acceso local | MEDIO | No aplicable | Servicio containerizado |
| op.acc.7 | Acceso remoto | MEDIO | Parcial | HTTPS (guia) pero sin VPN/MFA |
| op.exp.1 | Inventario de activos | BASICO | Parcial | docker-compose.yml lista servicios |
| op.exp.2 | Configuracion de seguridad | MEDIO | **Implementado** | pydantic-settings + security headers |
| op.exp.3 | Gestion de la configuracion | MEDIO | **Implementado** | Git + Alembic + Docker |
| op.exp.4 | Mantenimiento y actualizaciones | MEDIO | No implementado | Sin politica de patching |
| op.exp.5 | Gestion de cambios | MEDIO | Parcial | Git pero sin Change Advisory Board |
| op.exp.6 | Proteccion contra codigo danino | MEDIO | No implementado | Sin escaneo de malware/deps |
| op.exp.7 | Gestion de incidentes | MEDIO | Parcial | DLQ + alertas pero sin proceso CSIRT |
| op.exp.8 | Registro de actividad | MEDIO | **Implementado** | structlog + correlation ID + ELK |
| op.exp.9 | Registro de gestion | MEDIO | No implementado | Sin audit log de acciones admin |
| op.exp.10 | Proteccion de registros | MEDIO | Parcial | ELK almacena pero sin proteccion de integridad |
| op.ext.1 | Contratacion y ANS | MEDIO | No implementado | Sin SLAs definidos con proveedores AI |
| op.ext.2 | Gestion diaria | MEDIO | Parcial | RUNBOOK.md cubre operaciones basicas |
| op.mon.1 | Deteccion de intrusiones | MEDIO | No implementado | Sin IDS/IPS |
| op.mon.2 | Sistema de metricas | MEDIO | **Implementado** | Prometheus + Grafana |
| op.mon.3 | Vigilancia | MEDIO | Parcial | Metricas pero sin alertas automaticas |
| op.cont.1 | Analisis de impacto | MEDIO | No implementado | Sin BIA formal |
| op.cont.2 | Plan de continuidad | MEDIO | Parcial | Docker facilita pero sin plan formal |
| op.cont.3 | Pruebas periodicas | MEDIO | No implementado | Sin pruebas de DR |

### 4.4 Marco de proteccion [mp]

| Medida | Descripcion | Nivel | Estado | Gap |
|---|---|---|---|---|
| mp.if.1-9 | Proteccion de instalaciones | MEDIO | No aplicable | Cloud/containerizado |
| mp.per.1-4 | Gestion de personal | MEDIO | No aplicable | Proyecto individual |
| mp.eq.1-3 | Proteccion de equipos | BASICO | No aplicable | Cloud/containerizado |
| mp.com.1 | Perimetro seguro | BASICO | Parcial | Docker networks + firewall guide |
| mp.com.2 | Proteccion de la confidencialidad | MEDIO | Parcial | HTTPS en guia pero sin TLS mutuo |
| mp.com.3 | Proteccion de la integridad | MEDIO | No implementado | Sin firma digital de mensajes |
| mp.com.4 | Separacion de flujos | MEDIO | **Implementado** | Redis queues separadas + Docker networks |
| mp.si.1 | Datos de caracter personal | MEDIO | No implementado | Sin RGPD/LOPDGDD compliance |
| mp.si.2 | Calificacion de informacion | MEDIO | No implementado | Sin esquema de clasificacion |
| mp.si.3 | Cifrado | MEDIO | Parcial | bcrypt passwords; sin cifrado en reposo |
| mp.si.4 | Firma electronica | MEDIO | No implementado | Sin firma de datos |
| mp.si.5 | Limpieza de documentos | BASICO | No implementado | Sin politica de sanitizacion |
| mp.sw.1 | Desarrollo | MEDIO | Parcial | Buenas practicas pero sin SDLC formal |
| mp.sw.2 | Aceptacion y puesta en servicio | MEDIO | No implementado | Sin testing gate |
| mp.info.1 | Datos de caracter personal | MEDIO | No implementado | Sin DPA/evaluacion de impacto |
| mp.info.2 | Calificacion de informacion | MEDIO | No implementado | Sin etiquetado |
| mp.info.3 | Cifrado de informacion | MEDIO | No implementado | Sin cifrado de DB |
| mp.info.4 | Firma de informacion | ALTO | No implementado | Sin firma digital |
| mp.info.5 | Sellos de tiempo | ALTO | Parcial | Timestamps en logs pero sin TSA |
| mp.info.6 | Limpieza de documentos | BASICO | No implementado | Sin politica |
| mp.info.9 | Copias de seguridad | BASICO | No implementado | Sin backup automatizado |
| mp.s.1 | Proteccion de email | No aplicable | Sin email | |
| mp.s.2 | Proteccion de servicios web | MEDIO | **Implementado** | Security headers + CORS + rate limit |
| mp.s.3 | Proteccion de DNS | No aplicable | Sin DNS propio | |
| mp.s.4 | Proteccion frente a DoS | MEDIO | Parcial | Rate limiting pero sin WAF |

### 4.5 Resumen ENS

| Marco | Implementado | Parcial | No implementado | No aplicable |
|---|---|---|---|---|
| Organizativo (org) | 0 | 1 | 3 | 0 |
| Operacional (op) | 8 | 9 | 10 | 1 |
| Proteccion (mp) | 2 | 5 | 12 | 5 |
| **Total** | **10** | **15** | **25** | **6** |
| **Nivel de alineacion estimado** | | | | **~30%** |

> **Veredicto ENS:** Buen nivel en controles operacionales tecnicos
> (metricas, logging, configuracion, autenticacion) pero gaps
> significativos en marco organizativo, proteccion de datos, continuidad
> de negocio y gestion de vulnerabilidades. Para cumplimiento ENS
> categoria MEDIA se requiere trabajo considerable en documentacion
> y procesos.

---

## 5. Alineacion con ISO 42001:2023

ISO 42001:2023 es el primer estandar internacional para Sistemas de
Gestion de Inteligencia Artificial (SGAI). Establece requisitos para
organizaciones que desarrollan, proveen o utilizan sistemas de IA.

### 5.1 Clausulas del SGAI

| Clausula | Requisito | Estado | Detalle |
|---|---|---|---|
| 4 | Contexto | No implementado | No se documentan stakeholders de IA ni contexto |
| 5.1 | Liderazgo | No implementado | Sin compromiso formal con IA responsable |
| 5.2 | Politica de IA | No implementado | Sin politica de uso etico/responsable de IA |
| 5.3 | Roles de IA | No implementado | Sin roles especificos de gobernanza de IA |
| 6.1 | Riesgos de IA | No implementado | Sin evaluacion de riesgos de IA |
| 6.2 | Objetivos de IA | Parcial | Pipeline definido pero sin objetivos medibles de calidad AI |
| 7.1-7.3 | Recursos de IA | Parcial | LiteLLM abstrae proveedores |
| 7.4 | Concienciacion de IA | No implementado | Sin formacion sobre riesgos de IA |
| 7.5 | Documentacion SGAI | No implementado | Sin documentacion formal del sistema AI |
| 8.2 | Evaluacion de impacto de IA | No implementado | Sin AIIA (AI Impact Assessment) |
| 8.3 | Ciclo de vida del sistema de IA | Parcial | Pipeline definido: ingest -> summarize -> classify -> extract |
| 8.4 | Gestion de datos de IA | Parcial | Deduplicacion + normalizacion pero sin data governance |
| 9.1 | Monitoreo del rendimiento de IA | Parcial | Prometheus metrics (latencia, errores) pero sin metricas de calidad |
| 9.2 | Auditoria del sistema de IA | No implementado | Sin auditoria de outputs de IA |
| 10 | Mejora del sistema de IA | No implementado | Sin proceso de mejora de calidad AI |

### 5.2 Controles del Anexo B (Controles de IA)

| Control | Descripcion | Estado | Gap critico |
|---|---|---|---|
| B.2 | Politica de IA | No implementado | Sin politica escrita de uso de IA |
| B.3 | IA interna | Parcial | Pipeline definido pero sin gobernanza |
| B.4 | Responsabilidad de IA | No implementado | Sin asignacion de responsabilidad sobre outputs AI |
| B.5 | Evaluacion de impacto de IA | No implementado | Sin AIIA |
| B.6 | Ciclo de vida de IA | Parcial | 3 etapas definidas (summarize/classify/extract) |
| B.7 | Datos para IA | Parcial | Normalizacion + dedup, pero sin validacion de calidad |
| B.8 | Transparencia de IA | Parcial | `model_used` registrado pero sin explicabilidad |
| B.9 | Uso responsable de IA | No implementado | Sin guidelines de uso responsable |
| B.10 | Proveedores de IA de terceros | Parcial | LiteLLM abstrae pero sin evaluacion de proveedores |
| B.11 | Sesgo y equidad de IA | No implementado | Sin evaluacion de sesgo |
| B.12 | Supervision humana de IA | No implementado | Sin human-in-the-loop |

### 5.3 Analisis especifico del pipeline de IA

El proyecto tiene un pipeline de IA de 3 etapas:

```
Articulo -> Summarizer -> Classifier -> Entity Extractor -> DB
              (LLM)        (LLM)           (LLM)
```

**Aspectos positivos del pipeline de IA:**
- Abstraccion de proveedor via LiteLLM (portabilidad)
- Prompts versionados en Jinja2 templates
- Temperatura conservadora (0.3) para consistencia
- Registro del modelo usado por analisis
- Reintentos con backoff exponencial
- Dead Letter Queue para items fallidos
- Metricas de latencia y errores por etapa

**Gaps criticos del pipeline de IA:**

| Gap | Riesgo | Severidad |
|---|---|---|
| Sin validacion de calidad de outputs | Clasificaciones incorrectas afectan decisiones de seguridad | CRITICO |
| Sin deteccion de alucinaciones | CVEs inventados, threat actors inexistentes | CRITICO |
| Sin human-in-the-loop | Usuarios confian ciegamente en outputs de IA | ALTO |
| Sin metricas de precision/recall | Imposible medir calidad del sistema AI | ALTO |
| Sin versionado de prompts | Cambios en prompts sin trazabilidad | MEDIO |
| Sin A/B testing de modelos | Imposible comparar calidad entre modelos | MEDIO |
| Sin rate limiting hacia proveedores | Costes descontrolados | MEDIO |
| Sin fallback entre proveedores | Single point of failure en provider AI | MEDIO |
| Sin registro de costes por llamada | Sin visibilidad de gasto AI | MEDIO |
| Sin politica de retencion de datos AI | Datos crudos almacenados indefinidamente | BAJO |

### 5.4 Resumen ISO 42001

| Categoria | Implementado | Parcial | No implementado |
|---|---|---|---|
| Clausulas SGAI (4-10) | 0 | 4 | 11 |
| Controles Anexo B | 0 | 5 | 6 |
| **Nivel de alineacion estimado** | | | **~15%** |

> **Veredicto ISO 42001:** Esta es el area con mayor gap. El proyecto
> usa IA como componente central pero sin ningun tipo de gobernanza
> formal. No hay evaluacion de impacto, no hay validacion de calidad
> de outputs, no hay supervision humana, y no hay politica de IA
> responsable. Para alineacion con ISO 42001 se requiere un cambio
> fundamental en como se gestiona el componente de IA.

---

## 6. Matriz de gaps cruzada (las 3 normas)

Esta tabla identifica los gaps que afectan a multiples normas
simultaneamente, priorizados por impacto.

| # | Gap | ISO 27001 | ENS | ISO 42001 | Prioridad |
|---|---|---|---|---|---|
| 1 | Sin tests automatizados | A.8.25 | mp.sw.2 | 8.3 | **P0-CRITICO** |
| 2 | Sin pipeline CI/CD | A.8.25 | mp.sw.1 | 8.3 | **P0-CRITICO** |
| 3 | Sin evaluacion de riesgos | 6.1 | op.pl.1 | 6.1 | **P0-CRITICO** |
| 4 | Sin politica de seguridad | 5.2 | org.1 | 5.2 | **P1-ALTO** |
| 5 | Sin audit log | A.8.15 | op.exp.9 | 9.2 | **P1-ALTO** |
| 6 | Sin gestion de vulnerabilidades | A.8.8 | op.exp.6 | - | **P1-ALTO** |
| 7 | Sin backup automatizado | A.8.13 | mp.info.9 | - | **P1-ALTO** |
| 8 | Sin cifrado en reposo | A.8.24 | mp.info.3 | B.7 | **P1-ALTO** |
| 9 | Sin validacion outputs AI | - | - | B.7, B.12 | **P1-ALTO** |
| 10 | Sin plan de continuidad | A.5.29 | op.cont.2 | - | **P2-MEDIO** |
| 11 | JWT en localStorage (XSS) | A.8.5 | op.acc.5 | - | **P2-MEDIO** |
| 12 | Sin RBAC | A.8.2 | op.acc.3 | B.4 | **P2-MEDIO** |
| 13 | Sin MFA | A.8.5 | op.acc.7 | - | **P2-MEDIO** |
| 14 | Sin RGPD/LOPDGDD | A.5.34 | mp.si.1 | B.7 | **P2-MEDIO** |
| 15 | Sin alertas automaticas | A.8.16 | op.mon.3 | 9.1 | **P2-MEDIO** |
| 16 | Sin TLS interno | A.8.24 | mp.com.2 | - | **P3-BAJO** |

---

## 7. Features para mejora exponencial

Estas son las funcionalidades que mayor impacto tendrian en el valor
del proyecto, ordenadas por ROI (impacto/esfuerzo).

### 7.1 Tier 1: Multiplicadores de valor (alto impacto, esfuerzo medio)

#### 7.1.1 Validacion de calidad de IA con feedback loop

Implementar un sistema donde los analistas puedan marcar outputs de IA
como correctos/incorrectos, creando un dataset de ground truth para
medir precision y mejorar prompts iterativamente.

```
Output AI -> Dashboard -> Analista valida -> Feedback -> Mejora prompts
                               |
                          Ground truth DB -> Metricas precision/recall
```

**Impacto:** Pasa de "caja negra" a sistema de IA medible y mejorable.
Requisito fundamental de ISO 42001.

#### 7.1.2 Motor de correlacion de amenazas

Correlacionar automaticamente articulos que mencionan los mismos CVEs,
threat actors o sectores. Crear grafos de relacion entre entidades.

```
Articulo A (menciona CVE-2025-1234) --+
                                       +--> Cluster de amenaza
Articulo B (menciona CVE-2025-1234) --+     con timeline y contexto
```

**Impacto:** Transforma la plataforma de "agregador de noticias" a
"sistema de inteligencia correlacionada". Diferenciador competitivo
masivo.

#### 7.1.3 Alertas en tiempo real con reglas personalizables

Permitir a usuarios definir reglas (por ejemplo, "alertame si severity >= 8 AND
sector = financial") y recibir notificaciones via webhook, email o
Slack.

**Impacto:** Convierte la plataforma de pasiva (el usuario consulta)
a activa (la plataforma notifica). Esencial para operaciones SOC.

#### 7.1.4 Integracion MITRE ATT&CK automatizada

Mapear automaticamente los articulos analizados a tacticas y tecnicas
MITRE ATT&CK usando el LLM. La pagina `/mitre` ya existe en el
frontend pero necesita datos reales.

**Impacto:** Anade lenguaje estandar de la industria. Esencial para
reportes y comunicacion entre equipos de seguridad.

### 7.2 Tier 2: Profesionalizacion (impacto medio, esfuerzo medio)

#### 7.2.1 RBAC (Role-Based Access Control)

Roles: `viewer`, `analyst`, `admin`, `super_admin`. Permisos granulares
por recurso y accion.

#### 7.2.2 API de exportacion (STIX/TAXII)

Exportar inteligencia en formato STIX 2.1, servir via TAXII 2.1.
Permite integracion con SIEMs comerciales (Splunk, QRadar, Sentinel).

#### 7.2.3 Dashboard de costes AI

Panel que muestre tokens consumidos, coste por articulo, coste por
modelo, tendencias. Esencial para control presupuestario.

#### 7.2.4 Multi-tenancy

Permitir que multiples organizaciones usen la misma instancia con
datos segregados. Necesario para modelo SaaS.

### 7.3 Tier 3: Diferenciadores avanzados (alto impacto, alto esfuerzo)

#### 7.3.1 RAG (Retrieval-Augmented Generation) sobre historico

Permitir preguntas sobre el corpus completo de inteligencia:
"Que campanas de ransomware han afectado al sector salud en los
ultimos 6 meses?"

#### 7.3.2 Prediccion de amenazas

Usar patrones historicos para predecir probabilidad de explotacion
de vulnerabilidades. Combinar datos EPSS con inteligencia propia.

#### 7.3.3 Playbooks automatizados

Definir respuestas automaticas ante ciertos tipos de inteligencia
(por ejemplo, bloquear IoCs detectados en un firewall via API).

---

## 8. Minimo viable para produccion (MVP Produccion)

Esta seccion define el trabajo minimo absolutamente necesario para
desplegar este sistema en un entorno de produccion real con un nivel
de riesgo aceptable.

### 8.1 Checklist critico (MUST-HAVE)

Estos items son bloqueantes para produccion. Sin ellos, el despliegue
es irresponsable.

#### 8.1.1 Tests automatizados (estimacion: 3-5 dias)

- [ ] Tests unitarios para cada procesador AI (summarizer, classifier,
  entity_extractor) con mocks de LLM
- [ ] Tests de integracion para el pipeline completo
  (scrape -> normalize -> publish -> process -> store)
- [ ] Tests de API para todos los endpoints con fixtures de DB
- [ ] Tests de autenticacion y autorizacion (JWT, API Key, plan tiers)
- [ ] Tests de rate limiting
- [ ] Cobertura minima: 70%

#### 8.1.2 Pipeline CI/CD (estimacion: 1-2 dias)

- [ ] GitHub Actions workflow: lint -> test -> build -> push images
- [ ] Pre-commit hooks: ruff + mypy + prettier
- [ ] Container image scanning (Trivy)
- [ ] Branch protection en main

#### 8.1.3 Seguridad de tokens (estimacion: 0.5 dias)

- [ ] Migrar JWT de localStorage a httpOnly cookies
- [ ] Implementar CSRF protection
- [ ] Refresh token rotation

#### 8.1.4 Secretos y configuracion (estimacion: 0.5 dias)

- [ ] Generar JWT_SECRET seguro (>= 256 bits)
- [ ] Rotar API_KEY por defecto
- [ ] Deshabilitar `API_DEBUG=true` en produccion
- [ ] Validar que CORS_ORIGINS no sea wildcard
- [ ] Verificar que `POSTGRES_PASSWORD` no sea la de ejemplo

#### 8.1.5 Backup automatizado (estimacion: 0.5 dias)

- [ ] Cron job para `pg_dump` diario
- [ ] Retencion: 7 diarios + 4 semanales
- [ ] Verificacion periodica de restauracion
- [ ] Script de restore documentado

#### 8.1.6 Gestion de vulnerabilidades (estimacion: 0.5 dias)

- [ ] Dependabot o Renovate para dependencias Python y npm
- [ ] Trivy para imagenes Docker
- [ ] Alertas de vulnerabilidades criticas

#### 8.1.7 Alertas de monitoreo (estimacion: 1 dia)

- [ ] Alertas Prometheus/Alertmanager:
  - API latency > 2s (p95)
  - Error rate > 5%
  - Queue depth > 100
  - DLQ depth > 0
  - Disk usage > 80%
  - Service down
- [ ] Canal de notificacion (Slack/email/PagerDuty)

#### 8.1.8 Rate limiting hacia proveedores AI (estimacion: 0.5 dias)

- [ ] Limitar requests/min hacia OpenAI/Anthropic
- [ ] Presupuesto diario maximo configurable
- [ ] Alerta cuando se alcance 80% del presupuesto

### 8.2 Checklist importante (SHOULD-HAVE)

Estos items no son bloqueantes estrictos pero generan riesgo
significativo sin ellos.

#### 8.2.1 Audit log (estimacion: 1-2 dias)

- [ ] Tabla `audit_log` con: user_id, action, resource, timestamp, ip
- [ ] Registrar: login, logout, cambios de perfil, acceso a datos
- [ ] Endpoint admin para consultar audit logs
- [ ] Retencion minima: 90 dias

#### 8.2.2 Frontend Dockerfile (estimacion: 0.5 dias)

- [ ] Multi-stage build: node -> nginx
- [ ] nginx config con security headers
- [ ] Health check endpoint

#### 8.2.3 TLS end-to-end (estimacion: 0.5 dias)

- [ ] Certificado Let's Encrypt via certbot
- [ ] Nginx reverse proxy con TLS termination
- [ ] Redireccion HTTP -> HTTPS
- [ ] HSTS header en produccion

#### 8.2.4 Politica de retencion de datos (estimacion: 0.5 dias)

- [ ] Cron job para purgar articulos > N dias
- [ ] Configurable via env var
- [ ] Log de items purgados

#### 8.2.5 Healthcheck robusto (estimacion: 0.5 dias)

- [ ] Healthcheck en todos los servicios (scraper, ai-processor)
- [ ] Docker HEALTHCHECK en todos los Dockerfiles
- [ ] Restart policy: `unless-stopped`

### 8.3 Resumen de esfuerzo

| Categoria | Items | Esfuerzo estimado |
|---|---|---|
| MUST-HAVE (bloqueante) | 8 | 7-10 dias |
| SHOULD-HAVE (recomendado) | 5 | 3-4 dias |
| **Total MVP Produccion** | **13** | **10-14 dias** |

> **Veredicto produccion:** Con 2-3 semanas de trabajo enfocado, el
> proyecto puede estar en un estado aceptable para produccion en un
> entorno controlado (equipo pequeno, datos no clasificados). Para
> un entorno enterprise o regulado, se necesitan ademas los items de
> las secciones 3, 4 y 5 (normativas).

---

## 9. Hoja de ruta recomendada

### Fase 1: Produccion minima (semanas 1-3)

Completar todos los items MUST-HAVE y SHOULD-HAVE de la seccion 8.
Objetivo: despliegue seguro con monitoring y alertas.

### Fase 2: Calidad AI (semanas 4-6)

- Implementar feedback loop de calidad (7.1.1)
- Metricas de precision/recall por modelo
- Deteccion basica de alucinaciones (CVEs validos, etc.)
- Versionado de prompts con changelog
- Dashboard de costes AI (7.2.3)

### Fase 3: Inteligencia avanzada (semanas 7-10)

- Motor de correlacion de amenazas (7.1.2)
- MITRE ATT&CK mapping automatico (7.1.4)
- Alertas personalizables (7.1.3)
- RBAC (7.2.1)

### Fase 4: Normativa (semanas 11-14)

- Analisis de riesgos formal (MAGERIT para ENS)
- Politica de seguridad de la informacion
- Politica de IA responsable
- AI Impact Assessment (ISO 42001)
- Evaluacion RGPD/LOPDGDD
- Audit log completo

### Fase 5: Enterprise (semanas 15+)

- API STIX/TAXII (7.2.2)
- Multi-tenancy (7.2.4)
- RAG sobre historico (7.3.1)
- Playbooks automatizados (7.3.3)

---

## 10. Conclusiones

### Nivel de madurez actual

| Dimension | Nivel (1-5) | Comentario |
|---|---|---|
| Arquitectura | 4/5 | Microservicios bien desacoplados, patrones solidos |
| Codigo | 4/5 | Type hints, async, idempotencia, correlation IDs |
| Seguridad tecnica | 3/5 | Buenos controles pero gaps en JWT storage y cifrado |
| Observabilidad | 4/5 | Excelente (structlog + Prometheus + Grafana + ELK) |
| Documentacion | 4/5 | Exhaustiva y bien estructurada |
| Testing | 1/5 | Casi inexistente |
| CI/CD | 0/5 | No existe |
| Gobernanza SI | 1/5 | Documentacion tecnica pero sin SGSI formal |
| Gobernanza AI | 1/5 | Pipeline funcional pero sin gobernanza |
| Production-readiness | 2/5 | Buen codigo pero sin los procesos necesarios |

### Puntuacion global por normativa

| Normativa | Alineacion | Para certificacion se necesita |
|---|---|---|
| ISO 27001:2022 | ~25% | SGSI formal, analisis de riesgos, politicas, auditorias |
| ENS (Cat. MEDIA) | ~30% | Marco organizativo, MAGERIT, continuidad, proteccion datos |
| ISO 42001:2023 | ~15% | SGAI completo, politica IA, AIIA, validacion, supervision humana |

### Valoracion final

SOC-SIEM-AI es un proyecto tecnico de alta calidad con una arquitectura
bien disenada y patrones de produccion correctos. La principal fortaleza
esta en el pipeline de datos resiliente y la observabilidad. Las
principales carencias estan en testing, CI/CD y toda la capa de
gobierno y gestion que las normativas requieren.

El camino a produccion es realista (2-3 semanas para MVP) y el camino
a cumplimiento normativo es ambicioso pero estructurado (3-4 meses
para alineacion significativa con las tres normas).

El proyecto tiene potencial para convertirse en una plataforma de
inteligencia de amenazas competitiva si se implementan las features de
correlacion, alertas y exportacion STIX/TAXII.

---

*Revision generada automaticamente por Claude Opus 4.6 (Anthropic)
el 11 de febrero de 2026. Esta revision no sustituye una auditoria
formal por un organismo acreditado.*
