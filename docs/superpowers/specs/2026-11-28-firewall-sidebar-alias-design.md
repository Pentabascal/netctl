# Firewall en la barra lateral y alias de tarjetas

Fecha: 2026-11-28 · Módulo Firewall (`modules/firewall`), versión 0.5.0. Sin cambios en el
núcleo.

## Para qué

- **Firewall en la barra lateral:** el usuario quiere volver a tenerlo a mano en la barra de la
  izquierda, aunque no sea como antes, y que siga también en Ajustes › Motor de políticas.
- **Alias de tarjetas:** quiere ponerles nombre, para ver «Fibra» o «LAN oficina» en lugar de
  `enp3s0`.

Los bloqueos simples tipo UniFi se pensaron y el usuario los ha quitado. Ya no forman parte de
esto.

## Enfoques

Solo hay una forma sensata de hacer cada parte:

- **Barra lateral:** el shell muestra un módulo en la barra si su `manifest.toml` tiene
  `[[menu]]` (comprobado en `web/shell/src/Lateral.svelte`; con varias entradas se ven como
  «Firewall · Título»). Se descartó repetir la página en el núcleo, porque duplicaría las rutas.
- **Alias:** se guardan en la configuración del Firewall. Se descartó guardarlos en el núcleo,
  porque solo el Firewall los usa hoy.

## Diseño

### Barra lateral

- `manifest.toml` vuelve a tener `[[menu]]`, además de los `[[ajustes]]`, con las mismas rutas:
  1. Tabla de políticas (`tabla`, icono `lista`);
  2. Zonas (`zonas`);
  3. Grupos (`grupos`);
  4. Registro (`registro`).

### Alias de tarjetas

- **Modelo:** `Config.alias: BTreeMap<String, String>` (tarjeta → alias), con `#[serde(default)]`.
  Un alias vacío borra la entrada.
- **Validación:**
  - máximo 32 caracteres;
  - sin caracteres de control;
  - no se puede repetir entre tarjetas (sin distinguir mayúsculas).

  El alias nunca entra en el script de nft. Si una tarjeta desaparece, su alias se conserva y
  vuelve a verse si la tarjeta reaparece.
- **API:** `PUT /interfaces/{i}/alias {alias, revision}` → 202 con `pendiente`, como cualquier
  otro cambio. `/tabla` y los textos de la API usan `texto_tarjeta(c, iface)`.
- **Dónde se edita:**
  - en la tabla de Zonas, con un lápiz junto a cada tarjeta;
  - en el panel de la zona.
- **Dónde se ve:** en todas las pantallas del Firewall que nombran tarjetas, como
  «Alias (enp3s0)», o solo el nombre si no tiene alias. Lo resuelve la función
  `nombreTarjeta(c, iface)` de la UI.
  - el esquema;
  - la tabla y el panel de Zonas;
  - los radios de Política, NAT y Reenvío;
  - la columna Interfaz de la Tabla de políticas;
  - el asistente inicial.

## Restricciones

- Firewall `0.5.0`; `nucleo_minimo` sigue en `0.3.0`.
- Las configuraciones de antes cargan igual, con un test sobre la de la 2.5.
- La interfaz sigue la línea de siempre:
  - castellano llano;
  - cada campo con su ayuda;
  - sin sección «Avanzado».
- Tests:
  - Rust: modelo, validación y API;
  - JS (`node --test`): `nombreTarjeta`.
- Revisión visual con la demo.
