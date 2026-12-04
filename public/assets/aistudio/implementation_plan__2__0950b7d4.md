# ActionCut — Visor Deportivo Inteligente con Recorte Automático de Acción

Aplicación web deportiva diseñada como un visor de cámara oscuro de alto contraste para exteriores. Permite grabar automáticamente episodios consecutivos de duración configurable (20 segundos por defecto), analizar el movimiento en tiempo real para recortar y eliminar los segundos sin acción dentro de cada episodio, y guardar los clips resultantes organizados por fechas tanto en una carpeta local específica del dispositivo como en una biblioteca interna persistente.

---

### Decisiones Confirmadas y Criterios Clave

> [!IMPORTANT]
> Las siguientes decisiones fueron confirmadas durante la fase de clarificación y rigen el comportamiento y la estética de la aplicación:

- **Almacenamiento Dual (Carpeta Local + Biblioteca Interna)**: Al seleccionar una carpeta destino mediante la API de acceso al sistema de archivos del navegador, cada clip procesado se escribe directamente en subcarpetas por fecha (`YYYY-MM-DD/`). Simultáneamente, se respalda en almacenamiento interno (`IndexedDB`) para garantizar disponibilidad inmediata, reproducción sin conexión y compatibilidad en navegadores que restrinjan el acceso directo a carpetas (con exportación directa o en paquete).
- **Recorte Automático Intra-Episodio**: El analizador de movimiento evalúa cuadro por cuadro durante la grabación. Al finalizar cada episodio, los intervalos sin movimiento por debajo del umbral configurado (respetando márgenes de seguridad pre/post jugada) se recortan automáticamente en segundo plano, conservando únicamente los segundos con acción deportiva.
- **Estética de Visor Oscuro de Alto Contraste**: Interfaz optimizada para visibilidad bajo luz solar en cancha, con fondo negro pizarra mate, tipografía tabular condensada de lectura rápida y acentos de alto contraste en lima voltio y rojo de grabación.

---

### 1. Visión General y Concepto

- **Qué hace**: Convierte la cámara del dispositivo en una grabadora deportiva autónoma por episodios. El usuario ajusta la duración del episodio (20 s por defecto, modificable manualmente entre 5 s y 120 s), apunta a la cancha e inicia la captura continua. El sistema graba episodio tras episodio sin pausas, mide la actividad de movimiento en vivo, elimina los tramos muertos dentro de cada clip y guarda únicamente las jugadas activas ordenadas por fecha.
- **Audiencia objetivo**: Entrenadores, jugadores, padres y analistas de deportes de campo o cancha (fútbol, baloncesto, tenis, béisbol, voleibol) que graban partidos largos desde la línea lateral y necesitan clips limpios sin horas de tiempos muertos.
- **Valor principal**: Ahorra espacio de almacenamiento y elimina la edición manual posterior al partido, entregando clips listos para revisar o compartir organizados por día de entrenamiento o partido.

---

### 2. Experiencia de Usuario y Diseño Visual

#### Flujos Principales de Usuario

1. **Configuración Inicial y Selección de Carpeta**:
   - Al abrir el visor, el usuario concede permiso de cámara (con selector de lente frontal/trasera y resolución) y opcionalmente vincula su **Carpeta Destino** local.
   - Si el navegador o entorno restringe la escritura directa en disco, la aplicación informa claramente el estado y mantiene activo el respaldo automático en la biblioteca interna organizada por fechas, permitiendo descargar clips individuales o por fecha.
2. **Grabación Continua por Episodios con Análisis en Vivo**:
   - El visor muestra la señal de cámara a gran escala junto con un medidor de movimiento en tiempo real (`0–100%`), la línea de umbral activo y un temporizador regresivo del episodio actual (ej. `00:14 / 00:20`).
   - El usuario puede ajustar la duración de los episodios con botones rápidos (`10s`, `20s`, `30s`, `60s`) o un control manual preciso antes o entre episodios.
   - También dispone de un **Modo Simulación Deportiva** opcional (en caso de probar sin cámara física disponible) para validar el motor de detección y recorte.
3. **Cola de Recorte Automático en Segundo Plano**:
   - Al concluir un episodio de 20 s, la cámara inicia de inmediato el siguiente episodio para no perder ninguna jugada, mientras el episodio recién cerrado pasa a una cola asíncrona de recorte.
   - El motor conserva solo los bloques donde hubo movimiento (más un margen configurable antes y después de cada ráfaga para no cortar el inicio o final de la jugada) y descarta por completo el episodio si no superó el umbral en ningún instante.
4. **Biblioteca Organizada por Fechas**:
   - Selector horizontal de carpetas por fecha (`2026-11-29`, días anteriores) con conteo de clips y tiempo de tiempos muertos ahorrado.
   - Al abrir un clip se muestra el reproductor con la línea de tiempo de intensidad de movimiento, marcadores de los tramos conservados frente a los eliminados, opción de descarga directa o resincronización con la carpeta local.

#### Identidad Visual y Tema

- **Dirección Estética**: Visor deportivo oscuro de alto contraste para exteriores (*Outdoor Tactical Viewfinder*), sin ruido visual ni elementos decorativos innecesarios.
- **Paleta de Color (Regla 60-30-10)**:
  - *60% Lienzo dominante*: Negro carbón mate (`#090B0E`) para minimizar reflejos en pantalla bajo sol directo.
  - *30% Superficies estructurales*: Gris pizarra técnico (`#141820` y `#1C222D`) con separadores finos (`rgba(255,255,255,0.10)`).
  - *10% Acento funcional*: Lima voltio de alta visibilidad (`#C4FF2E` con texto oscuro `#090B0E`) para acciones principales, indicador de movimiento activo y segmentos conservados; rojo señal (`#FF3B30`) reservado exclusivamente al estado de grabación activa.
- **Tipografía y Jerarquía**:
  - *Títulos y visor*: `Barlow Condensed` (peso 600–700) para encabezados y etiquetas de control compactas.
  - *Cuerpo y controles*: `Plus Jakarta Sans` (peso 400–600) con objetivos táctiles mínimos de `44×44 px` para uso con una mano en exteriores.
  - *Telemetría y tiempos*: `JetBrains Mono` con `tabular-nums` para cronómetros, duraciones, porcentajes de recorte y fechas.
- **Disciplina Visual**: Metadatos presentados como texto limpio separado por puntos (`2026-11-29 · 11.4 s · 43% recortado`), sin cápsulas decorativas ni tarjetas anidadas. En móviles, la barra de navegación fija respeta el límite de altura ergonómica inferior y en escritorio se despliega en diseño panorámico de doble columna (visor dominante + panel de control y cola de episodios).

---

### 3. Decisiones de Producto y Compromisos Técnicos

1. **Análisis de Movimiento Local en Tiempo Real vs. Análisis en la Nube**
   - *Enfoque elegido*: Diferenciación espacial de cuadros en un `<canvas>` oculto del lado del cliente (`~6–8 fps` de muestreo sobre cuadrícula de luminancia adaptativa).
   - *Por qué*: Funciona sin latencia, sin consumo de datos móviles en campos deportivos y sin costo por minuto de video.
   - *Alternativas descartadas*: Enviar fragmentos de video a una API remota cada 20 s introduciría demoras de red, fallos sin señal en canchas y consumo excesivo de ancho de banda.
2. **Recorte Asíncrono en Cola Paralela vs. Bloqueo entre Episodios**
   - *Enfoque elegido*: Grabación continua mediante rotación limpia de `MediaRecorder` y procesamiento de recorte en una cola secuencial en segundo plano que acelera la lectura de los tramos activos para ensamblar el clip final limpio.
   - *Por qué*: Garantiza que no se pierdan segundos cruciales de un partido entre episodios mientras el clip anterior se recorta y guarda.
   - *Alternativas descartadas*: Pausar la cámara para procesar cada episodio causaría huecos de varios segundos entre jugadas.
3. **Persistencia Híbrida (File System Access API + IndexedDB)**
   - *Enfoque elegido*: Guardado directo en subcarpetas `YYYY-MM-DD` dentro de la carpeta elegida por el usuario cuando el navegador concede el identificador de directorio, respaldado siempre en `IndexedDB`.
   - *Por qué*: Cumple el guardado directo en carpeta específica en navegadores compatibles (Chrome/Edge en escritorio y Android) sin perder funcionalidad en iOS Safari o entornos incrustados donde la API de carpetas esté restringida.

---

### 4. Arquitectura Técnica y Estrategia de Datos

#### Diagrama de Sistema y Flujo de Datos

```
┌────────────────────────────────────────────────────────────────────────────┐
│                           ACTIONCUT (SPA EN NAVEGADOR)                     │
├───────────────────────────────┬────────────────────────────────────────────┤
│   VISOR Y CAPTURA EN VIVO     │     MOTOR DE ANÁLISIS Y RECORTE            │
│                               │                                            │
│  [Cámara WebRTC / Simulador]  │   ┌──────────────────────────────────┐     │
│             │                 ├──▶│ Muestreo Canvas (Luminancia/Grid)│     │
│             ▼                 │   └───────────────┬──────────────────┘     │
│  [Rotador de Episodios N seg] │                   ▼                        │
│   (Auto 20s / Manual 5-120s)  │   [Detector de Ráfagas + Buffer Pre/Post]  │
│             │                 │                   │                        │
│             └────────┬────────┴───────────────────┘                        │
│                      ▼                                                     │
│         [Cola de Recorte Asíncrona]                                        │
│    (Elimina segmentos sin movimiento)                                      │
└──────────────────────┬─────────────────────────────────────────────────────┘
                       │ Clip Final + Línea de Tiempo de Acción
         ┌─────────────┴─────────────┐
         ▼                           ▼
┌────────────────────────┐  ┌─────────────────────────────┐
│  CARPETA LOCAL (FS API)│  │   BIBLIOTECA INTERNA (IDB)  │
│  Carpeta/YYYY-MM-DD/   │  │   Organizada por fechas     │
│  clip_HH-mm-ss.webm    │  │   + Metadatos y miniaturas  │
└────────────────────────┘  └─────────────────────────────┘
```

#### Modelo de Datos y Estado

- **Configuración de Grabación (`RecorderConfig`)**: Duración del episodio en segundos (`20` por defecto, rango `5–120`), modo continuo activo/inactivo, umbral de sensibilidad de movimiento (`0–100`), duración mínima de segmento activo, margen de seguridad previo/posterior (`preRollMs`, `postRollMs`), cámara activa y estado de audio.
- **Línea de Tiempo de Movimiento (`MotionTimelineSample`)**: Arreglo de muestras por episodio `{ timestampMs, intensity, isActive }` usado tanto para decidir qué tramos recortar como para graficar el perfil de acción en el reproductor.
- **Episodio Guardado (`SavedClipRecord`)**: Identificador único, fecha de carpeta (`YYYY-MM-DD`), marca temporal de creación, duración original, duración final tras el recorte, porcentaje de tiempo muerto eliminado, blob de video final, miniatura capturada, estado de sincronización con carpeta local (`synced` | `pending` | `local-only`), etiqueta opcional de sesión/deporte y muestras de movimiento.
- **Cola de Procesamiento (`ProcessingJob`)**: Estado en vivo de los episodios pendientes o en recorte (`queued`, `analyzing`, `trimming`, `saving`, `discarded-no-action`, `error`).

#### Mapeo de Componentes Interactivos y Manejadores

- **Barra Superior (Contrato de 3 Zonas)**: Marca `ActionCut`, navegación entre vistas (`Visor en Vivo`, `Biblioteca por Fechas`, `Ajustes`) y acción primaria contextual (`Vincular Carpeta` / carpeta activa).
- **Panel de Visor en Vivo**: Selector de cámara, botón maestro de inicio/detención de grabación continua, indicador de episodio actual con progreso circular/lineal, barra en vivo de intensidad de movimiento frente al umbral, selector rápido y control deslizante manual de segundos por episodio (`5–120 s`), y acceso a la cola de clips recién procesados.
- **Panel de Ajustes de Detección**: Calibración de sensibilidad, ajuste de márgenes pre/post jugada (para conservar el inicio y remate de cada acción), umbral de descarte de episodios vacíos y opción de guardar en carpeta local con verificación de permisos.
- **Biblioteca por Fechas**: Selector horizontal de carpetas de fecha (`YYYY-MM-DD`), métricas agregadas del día (total de clips, tiempo total de acción frente a tiempo ahorrado), cuadrícula de clips con miniatura y visor modal/integrado con reproductor y gráfica de movimiento para revisar, descargar o eliminar clips.
