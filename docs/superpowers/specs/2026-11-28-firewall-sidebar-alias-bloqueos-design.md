# Firewall en la barra lateral, alias de tarjetas y bloqueos simples

Fecha: 2026-11-28 · Módulo Firewall (`modules/firewall`), versión de destino 0.5.0. No necesita
cambios en el núcleo.

## Para qué

El usuario quiere tres cosas, para usar el Firewall con menos pasos:

1. **Volver a tener el Firewall en la barra lateral.** No tiene que ser igual que antes, y
   además seguir en Ajustes › Motor de políticas.
2. **Poner alias a las tarjetas de red**, para ver «Fibra» o «LAN oficina» en lugar de `enp3s0`.
3. **Bloqueos simples como en UniFi** («Simple App Blocking»): bloquear Google, redes sociales,
   etc., eligiendo de una lista y sin el formulario completo de política.

Para quién: da igual (lo dijo el usuario). Por eso los bloqueos sirven para toda la red, una zona
o equipos concretos, con horario opcional, como en UniFi.

## Objetivos

- **Barra lateral:** el Firewall sale con su icono (escudo) y las mismas páginas que en Ajustes.
- **Alias:** se escriben en un sitio y se ven en todas las pantallas del Firewall que nombran
  tarjetas.
- **Bloqueo simple en ≤ 3 pasos:**
  1. qué bloquear (servicios o categorías de un catálogo con iconos, o dominios propios);
  2. a quién (toda la red / una zona / equipos);
  3. cuándo (siempre / horario).
- **Funciona en cualquier distro soportada** sin instalar nada nuevo.

## Fuera de alcance

- **DNS:** el usuario lo ha descartado expresamente. No se instala ni se gestiona ningún
  resolvedor, no se redirige el puerto 53 y no se tocan los DNS cifrados.
- Compilar nDPI dentro del ayudante.
- Alias en otros módulos (WireGuard): solo en el Firewall.

## Lo que no puede pasar (anti-objetivos)

- **Bloqueo silencioso de más:** un bloqueo que se lleva otros servicios sin avisar (p. ej.
  Google → YouTube/Gmail). Cada servicio con IPs compartidas lleva su aviso visible al elegirlo.
- **Perder el panel o el SSH por un bloqueo:** siguen valiendo las reglas fijas y la
  confirmación de 60 s.
- Un bloqueo que deja de cargar la tabla nft si un dominio no resuelve.

## Enfoques considerados (elegido: A)

- **A. Listas de dominios por servicio, bloqueando las IPs que resuelven** — elegido.
  - Reutiliza el destino Dominio de la 2.5c (`dominios.rs`, conjuntos `dom{id}_4/_6`).
  - No instala nada.
  - Límites: IPs compartidas (Google) y CDN que cambian de IP. Los dos se dicen en la interfaz.
- **B. Filtrado por DNS (Unbound gestionado por netctl):** más preciso, pero el usuario no quiere
  DNS.
- **C. Solo DPI (nDPI), como UniFi:** en las distros estables no hay nDPI ≥ 4.14, así que no
  funcionaría en el servidor del usuario.

Además de A: si `GET /apps` dice `disponible: true`, el bloqueo añade también la regla de App
de los servicios que tengan id de nDPI. Es más precisa y no hay que hacer nada para que se use.

## Diseño

### 1. Barra lateral

- `manifest.toml` vuelve a tener `[[menu]]` además de `[[ajustes]]`. El shell ya lo admite: el
  módulo sale en la barra si tiene `menu`, y con varias entradas se ven como
  «Firewall · Título» (comprobado en `web/shell/src/Lateral.svelte`).
- Entradas, en este orden:
  1. Bloqueos (`bloqueos`);
  2. Tabla de políticas (`tabla`);
  3. Zonas (`zonas`);
  4. Grupos (`grupos`);
  5. Registro (`registro`).
- **Bloqueos** es una página nueva que también sale en Ajustes › Motor de políticas, como primer
  icono. Las rutas son las mismas en los dos sitios.

### 2. Alias de tarjetas

- **Modelo:** `Config.alias: BTreeMap<String, String>` (tarjeta → alias), con `#[serde(default)]`.
  Un alias vacío borra la entrada.
- **Validación:**
  - máximo 32 caracteres;
  - sin caracteres de control;
  - no se repite entre tarjetas (sin distinguir mayúsculas).

  Si una tarjeta desaparece, su alias se conserva y vuelve a verse si reaparece (mía). La
  validación no exige que la tarjeta exista. El alias nunca entra en el script nft: los comentarios siguen usando el nombre real.
- **API:** `PUT /interfaces/{i}/alias {alias, revision}` → 202 con `pendiente`, como todo cambio.
- **Dónde se edita:**
  - en la tabla de Zonas, con un lápiz junto a cada tarjeta;
  - en el panel de la zona.
- **Dónde se ve** (formato «Alias (enp3s0)»; sin alias, solo el nombre):
  - el esquema;
  - la tabla de Zonas;
  - el panel de zona;
  - los radios de tarjetas en Política, NAT y Reenvío;
  - la columna Interfaz de la Tabla de políticas;
  - el asistente inicial.
- **Funciones compartidas:** `nombreTarjeta(c, iface)` en la UI y `texto_tarjeta(c, iface)` en
  la API, para los textos de `/tabla`.

### 3. Bloqueos simples

**Catálogo** (`modules/firewall/src/catalogo.rs`, datos en el código y probados):

- Cada servicio tiene:
  - `id` (p. ej. `"tiktok"`);
  - `nombre`;
  - `categoria`;
  - `dominios: &[&str]`, de la raíz (cada dominio se resuelve tal cual, ver más abajo);
  - `ndpi: &[&str]`: nombres de protocolo nDPI, que se casan con `/apps` por nombre;
  - `aviso: Option<&str>` para los de IPs compartidas.
- Categorías y servicios iniciales:
  - **Redes sociales:** Facebook, Instagram, TikTok, X (Twitter), Snapchat, Pinterest, Reddit,
    LinkedIn.
  - **Mensajería:** WhatsApp, Telegram, Discord, Signal.
  - **Vídeo y música:** YouTube, Netflix, Twitch, Disney+, Prime Video, Spotify.
  - **Juegos:** Steam, Epic Games, Roblox, Xbox Live, PlayStation Network, Riot Games.
  - **Google:** Buscador de Google, Gmail, Google Drive.
  - **IA:** ChatGPT, Gemini, Claude.

  El builder ajusta la lista. Debe dejar al menos esas categorías y unos 25 servicios.
- **Avisos de IPs compartidas** (texto exacto):
  - en Google, YouTube y Gmail: «Comparte servidores con otros servicios de Google: puede cortar
    también YouTube, Gmail o Maps.»;
  - en Facebook, Instagram y WhatsApp: «Comparte servidores con Facebook/Instagram/WhatsApp.»
- **Ruta:** `GET /catalogo` devuelve
  `{categorias:[{id,nombre,servicios:[{id,nombre,aviso,app:bool}]}]}`. `app` es true si nDPI está
  disponible y tiene alguno de sus nombres.

**Modelo:**

- `Bloqueo` tiene estos campos:
  - `id`;
  - `nombre`;
  - `servicios: Vec<String>`, que son ids del catálogo, o `cat:<categoria>` para la categoría
    entera, incluidos los servicios que se añadan en el futuro;
  - `dominios: Vec<String>` (propios, validados con `es_dominio`);
  - `a_quien`, de tipo `AQuien`;
  - `horario: Horario` (el mismo tipo que las reglas);
  - `activo: bool`;
  - `descripcion`.
- `AQuien` es una de estas tres:
  - `Todos`: todas las zonas internas, es decir, todas menos Externa y Esta máquina;
  - `Zonas(Vec<String>)`;
  - `Equipos(Vec<Direccion>)`: solo `Equipo`, `Ip` o `Mac`.
- `Config.bloqueos: Vec<Bloqueo>`, con `#[serde(default)]`.
- **Validación:**
  - al menos un servicio o un dominio;
  - ids que existan en el catálogo;
  - zonas que existan y no sean Externa ni Gateway;
  - las direcciones pasan por `validar_dir`;
  - el horario pasa por `errores_horario`.

**nftables:**

- Conjuntos por bloqueo `blq{id}_4` y `blq{id}_6`, que se llenan como los de dominio. Se
  generaliza `dominios::refrescar` para que reciba también los nombres de los bloqueos:
  - servicios expandidos más dominios propios;
  - con caducidad de 1 h por IP;
  - se refresca cada 5 min, sin recargar la tabla.
- **Reglas en la cadena `forward`**, antes de las reglas propias y de
  `ct state established,related accept`, para cortar también las conexiones ya abiertas:
  - `iifname {tarjetas de las zonas de a_quien}`, si son zonas;
  - o, si son equipos (mía): `ether saddr` para un `Equipo` (va por su MAC y le sigue aunque
    cambie de IP), `ip saddr`/`ip6 saddr` para una `Ip` y `ether saddr` para una `Mac`;
  - con `oifname {externas}`;
  - y `ip daddr @blq{id}_4` (y la de v6) `reject`.
  - Se usa `reject` y no `drop`, para que las apps fallen rápido en vez de quedarse cargando.
  - Horario igual que en las reglas (`horario_txt`).
  - Comentario `b{id}_{nombre_seguro}`.
- **Bloqueo hacia la propia máquina** (`input`/`output`): no.
- **Con nDPI disponible:**
  - se añade además `ct mark { ids de los servicios }` en la misma regla, con OR, como regla
    aparte;
  - y la cadena `dpi` cubre esas parejas: se reutiliza `parejas_app`, ampliado a bloqueos.
- **Contadores:** `parse_contadores` agrupa también `b{id}`.

**API:**

- Rutas:
  - `GET /bloqueos`: lista, con `conexiones` cortadas (contador) y `avisos`;
  - `POST /bloqueos`;
  - `PUT /bloqueos/{id}`;
  - `DELETE /bloqueos/{id}`;
  - `POST /bloqueos/{id}/{activar|desactivar}`.

  Todas siguen el patrón 202 `{pendiente, revision}`.
- **`/tabla`:** gana el tipo `"bloqueo"`, con la acción «Bloquear» y el destino como lista de
  servicios. Los filtros de la Tabla suman «Bloqueo simple».

**Interfaz (página Bloqueos, al estilo de la lista de UniFi):**

- **Arriba:** «Crear bloqueo» y la lista de bloqueos. Cada fila lleva:
  - nombre;
  - los iconos o nombres de los servicios;
  - a quién;
  - horario;
  - el contador «n conexiones cortadas hoy»;
  - interruptor de activo.
- **Panel lateral (`PanelBloqueo.svelte`)** con tres bloques, en orden:
  1. **Qué:** buscador y rejilla de servicios con casillas, agrupados por categoría. Cada
     categoría tiene la casilla «Toda la categoría». Debajo, el campo «Otros dominios», con el
     componente `ElegirDominios` que ya existe. Los avisos de IPs compartidas salen al marcar.
  2. **A quién:** radios Toda la red / Zonas / Equipos. Zonas usa casillas con alias; Equipos usa
     `SelectorEquipo varios`.
  3. **Cuándo:** radios Siempre / Horario, con los mismos controles de horario que Política.

  Nombre automático si se deja vacío: «Bloquear TikTok, Instagram…». Los campos tienen su «i»
  con ejemplo. No hay sección «Avanzado».
- **Al guardar** (decisión del builder, marcada como mía): el 202 no espera al DNS. Justo
  después se lanza en segundo plano una resolución de los nombres nuevos, así que los conjuntos
  se llenan en segundos sin esperar al refresco de 5 min. Un dominio que no resuelve no impide
  guardar: queda con el aviso «No se pudo resolver «…»; se reintenta en 5 minutos.», como ya
  hace el destino Dominio.
- **Tamaño** (mía): los conjuntos nft no llevan `size`, así que crecen solos. Para que una
  configuración no se dispare:
  - máximo 300 dominios por bloqueo (propios más los del catálogo expandidos);
  - máximo 64 bloqueos.

  Pasar de ahí es un error de validación con su texto.
- **Primera vez** (lista vacía): estado vacío con atajos de un clic, «Bloquear redes sociales»,
  «Bloquear juegos», «Bloquear vídeo». Abren el panel ya rellenado.
- **Aviso fijo y discreto en la página:** «Se bloquean las direcciones de cada servicio. Algunos
  comparten servidores con otros y una VPN o un proxy los salta.»

## Restricciones

- Firewall `0.5.0` y `nucleo_minimo` igual que ahora (`0.3.0`).
- Interfaz en castellano llano, tema oscuro, ≤ 3 pasos, sin «Avanzado» y cada campo con ayuda
  (preferencia del usuario).
- Las configuraciones de antes cargan igual (`#[serde(default)]`), con un test sobre la de la
  2.5.
- Todo lo del usuario que llega a nft pasa por validación. Los alias y nombres de bloqueo solo
  van a comentarios con `nombre_seguro`.
- Tests:
  - Rust: modelo, validar, nft, dominios, api y `nft_real`, que carga un script con bloqueos;
  - JS (`node --test`): para la lógica del panel.
- Revisión visual con la demo.

## Lo que queda al builder

- La lista exacta de dominios de cada servicio (razonable y comprobable a mano), y qué servicios
  llevan nombre nDPI.
- Cómo se dibujan los iconos de servicio: iniciales en un círculo de color, que no son marcas
  registradas. **No se usan logotipos de las marcas.**
- El orden exacto de las reglas de bloqueo frente a las reglas que cortan establecidas: ambas
  van antes del `established`, y los bloqueos primero.
