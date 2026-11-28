# Firewall en la barra lateral y alias de tarjetas · Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (ejecución nativa, preferencia del usuario). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- el Firewall vuelve a la barra lateral (sigue también en Ajustes);
- las tarjetas de red tienen alias, visibles en todo el Firewall.

**Architecture:**
- `[[menu]]` en `manifest.toml`; el shell ya lo pinta.
- `Config.alias` en el modelo, validado.
- `PUT /interfaces/{i}/alias` con el patrón 202 de siempre.
- `nombreTarjeta()` en la UI y `texto_tarjeta()` en la API para todos los textos.

**Tech Stack:** Rust (axum, serde), Svelte 5, `node --test`.

**Spec:** `docs/superpowers/specs/2026-11-28-firewall-sidebar-alias-design.md`

## Global Constraints

- Firewall `0.5.0`; `nucleo_minimo = "0.3.0"` sin cambiar. Núcleo sin tocar.
- **Alias:**
  - máximo 32 caracteres;
  - sin caracteres de control;
  - no se repite entre tarjetas (sin distinguir mayúsculas);
  - vacío = borrar;
  - nunca entra en el script nft.
- **Formato visible:** `Alias (enp3s0)`; sin alias, `enp3s0`.
- Castellano llano, cada campo con ayuda, sin «Avanzado».
- El asistente inicial queda fuera: corre antes de que exista configuración, así que no puede
  haber alias.

## Review Focus

1. Un alias con espacios alrededor se guarda recortado, y uno con solo espacios borra el alias.
   Test: `alias_recorta_y_borra` (Task 1).
2. Un alias igual a otro con distinta capitalización se rechaza con un mensaje que nombra la
   otra tarjeta. Test: `alias_repetido` (Task 1).
3. Un alias con comillas o `{}` no cambia el script nft. Test: `alias_no_llega_a_nft` (Task 1).
4. El alias de una tarjeta que ya no está en `interfaces` se conserva y no da error. Test:
   `alias_huerfano_valido` (Task 1).
5. Una configuración de la 2.5 sin `alias` carga. Test: `fase25_sin_alias` (Task 1).

---

### Task 1: Alias en el modelo, la validación y la API

**Files:**
- Modify:
  - `modules/firewall/src/modelo.rs` (`Config.alias` y `Config::por_defecto`);
  - `src/validar.rs`;
  - `src/api.rs`.
- Test:
  - módulos `tests` de `validar.rs` y `nft.rs`;
  - `tests/api.rs`.

**Interfaces:**
- Produces:
  - `Config.alias: BTreeMap<String, String>`, con `#[serde(default)]`.
  - `validar::errores_alias(c: &Config) -> Vec<String>`, llamada desde `validar`. Mensajes
    exactos:
    - «El alias de {i} es demasiado largo: 32 caracteres como mucho.»
    - «El alias de {i} tiene caracteres no válidos.»
    - «El alias «{a}» ya lo tiene {otra}.»
  - `api::texto_tarjeta(c: &Config, i: &str) -> String`, que devuelve `"Alias (i)"` o `"i"`.
    La columna `interfaz` de `/tabla` y `Direccion::Interfaz` en `texto_dir` (`"Tarjeta …"`)
    pasan a usarla.
  - `PUT /interfaces/{i}/alias` con cuerpo `{alias: String, revision}`. Recorta el texto y, si
    queda vacío, borra el alias. Responde 202 `{pendiente, revision}`. El resumen del registro
    es «Alias de {i}: «{a}»».

- [ ] **Step 1: Tests que fallan.**
  - `alias_recorta_y_borra`, en la API:
    - un PUT con `"  Fibra  "` deja `config.alias.eth0 == "Fibra"`;
    - un PUT con `"   "` borra la clave.
  - `alias_repetido`, en `validar`: `eth0 = "Fibra"` y `eth1 = "fibra"` dan
    `El alias «fibra» ya lo tiene eth0.`, con el orden de BTreeMap.
  - `alias_largo_y_control`: 33 caracteres y `"a\nb"` dan sus dos mensajes.
  - `alias_huerfano_valido`: un alias de `eth9` (no está en `interfaces`) no da errores.
  - `alias_no_llega_a_nft`: `generar` con `alias.eth1 = "LAN \"x\" {y}"` es igual a `generar`
    sin alias.
  - `fase25_sin_alias`: carga `tests/datos/fase2.json` y comprueba que `alias.is_empty()`.
  - `tabla_usa_alias`, en la API: con `alias.eth0 = "Fibra"` y un NAT con `iface: "eth0"`, la
    fila NAT de `/tabla` tiene `interfaz == "Fibra (eth0)"`.
- [ ] **Step 2: Ver que fallan.**

  Run: `PATH=~/.cargo/bin:$PATH cargo test -p netctl-mod-firewall alias 2>&1 | tail -5`
  Expected: no compila o FAIL.
- [ ] **Step 3: Implementar** lo de *Interfaces*.
- [ ] **Step 4: Pasan.**

  Run: `cargo test -p netctl-mod-firewall 2>&1 | grep 'test result'` y
  `cargo clippy -p netctl-mod-firewall --all-targets`
  Expected: todo `ok` y clippy sin avisos.
- [ ] **Step 5: Commit.** `feat(firewall): alias de tarjetas en el modelo y la API`

### Task 2: Interfaz de alias y barra lateral

**Files:**
- Modify:
  - `modules/firewall/ui/src/estado.svelte.js` (`nombreTarjeta`);
  - `TablaZonas.svelte`, que gana un lápiz junto a cada tarjeta que abre `PanelAlias`;
  - `PanelZona.svelte`, con un campo de alias por tarjeta que guarda solo los que cambian;
  - `EsquemaZonas.svelte`;
  - `FormPolitica.svelte` y `FormNat.svelte`, en los radios de tarjetas;
  - `PanelReenvio.svelte` (Interfaz WAN);
  - `modules/firewall/manifest.toml` (`[[menu]]` y versión);
  - `modules/firewall/Cargo.toml` (versión).
- Create:
  - `modules/firewall/ui/src/PanelAlias.svelte`, un panel lateral pequeño con una tarjeta: campo
    «Alias» y la ayuda «Un nombre para reconocerla, por ejemplo Fibra o LAN oficina. Vacío =
    sin alias.»;
  - `ui/src/tarjetas.test.js`.

**Interfaces:**
- Consumes: `PUT /interfaces/{i}/alias` y `config.config.alias` (Task 1).
- Produces: `nombreTarjeta(c, iface) -> string`, exportada desde `estado.svelte.js`, donde `c`
  es `config.config`.

- [ ] **Step 1: Test que falla.** `tarjetas.test.js`:
  - `nombreTarjeta({alias:{eth0:'Fibra'}}, 'eth0') === 'Fibra (eth0)'`;
  - `nombreTarjeta({alias:{}}, 'eth1') === 'eth1'`;
  - `nombreTarjeta({}, 'eth1') === 'eth1'`.

  `estado.svelte.js` usa `$state` y `node --test` no lo carga, así que la función vive en
  `tarjetas.js` y `estado.svelte.js` la reexporta.
- [ ] **Step 2: Ver que falla.**

  Run: `node --test modules/firewall/ui/src/tarjetas.test.js`
  Expected: FAIL.
- [ ] **Step 3: Implementar.**
  - Todos los `texto:` y chips de tarjeta de los ficheros de arriba usan `nombreTarjeta`.
  - En `manifest.toml`, cuatro `[[menu]]` en este orden:
    1. «Tabla de políticas», `tabla`, icono `lista`;
    2. «Zonas», `zonas`, icono `zonas`;
    3. «Grupos», `grupos`, icono `clientes`;
    4. «Registro», `registro`, icono `reloj`.

    Los `[[ajustes]]` no cambian.
  - Versión `0.5.0` en `manifest.toml` y `Cargo.toml`.
- [ ] **Step 4: Pasan, compila y revisión visual.**

  Run: `node --test modules/firewall/ui/src/ && npm --prefix modules/firewall/ui run build 2>&1 | tail -2`
  Expected: PASS y `built`.

  Con la demo, se capturan la barra lateral con el Firewall y Zonas con un alias puesto.
- [ ] **Step 5: Commit.** `feat(firewall-ui): Firewall en la barra lateral y alias de tarjetas`
- [ ] **Step 6: Revisión final** con haiku (≤ 15 líneas). Se corrige lo importante.
