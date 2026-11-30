<script>
  // Crear o cambiar una zona: nombre (solo las creadas por ti) y sus tarjetas de red.
  import { untrack } from 'svelte';
  import { PanelLateral, Bloque, Campo, Boton, Aviso, Chip } from '@netctl/kit';
  import { aplicado, textoError, nombreTarjeta } from './estado.svelte.js';

  /** zona: null = nueva. lista: GET /interfaces. */
  let { api, config, zona = null, lista = [], oncerrar } = $props();

  const c = $derived(config.config);
  const nueva = untrack(() => !zona);
  const deSerie = untrack(() => zona && zona.tipo !== 'personalizada');
  let nombre = $state(untrack(() => zona?.nombre ?? ''));
  let elegidas = $state(untrack(() => (zona ? Object.entries(c.interfaces).filter(([, z]) => z === zona.id).map(([i]) => i) : [])));
  let ocupado = $state(false);
  let error = $state('');
  let usos = $state([]);
  // Alias de las tarjetas: se guardan solo los que cambian, antes de la zona (si uno falla no queda
  // una zona creada a medias que se duplicaría al reintentar).
  let alias = $state(untrack(() => ({ ...(c.alias ?? {}) })));
  // Igual que el servidor: caracteres (no unidades UTF-16), máximo 32.
  const largo = (a) => [...(a ?? '').trim()].length;
  const aliasMal = (a) => largo(a) > 32;

  /** Texto del primer problema con los alias, o '' si están bien (mismas reglas que el servidor). */
  function problemaAlias() {
    const vistos = new Map();
    const todos = { ...(c.alias ?? {}), ...alias };
    for (const [i, a] of Object.entries(todos)) {
      const t = (a ?? '').trim();
      if (!t) continue;
      if (largo(t) > 32) return `El alias de ${i} tiene más de 32 caracteres.`;
      const k = t.toLowerCase();
      if (vistos.has(k)) return `El alias «${t}» ya lo usa ${vistos.get(k)}.`;
      vistos.set(k, i);
    }
    return '';
  }

  const nombreZona = (id) => c.zonas.find((z) => z.id === id)?.nombre ?? id;
  const tarjetas = $derived(lista.filter((i) => i.nombre !== 'lo' && c.interfaces[i.nombre] !== 'gateway'));

  function alternar(i) {
    elegidas = elegidas.includes(i) ? elegidas.filter((x) => x !== i) : [...elegidas, i];
  }

  async function guardar() {
    ocupado = true;
    error = '';
    try {
      const mal = problemaAlias();
      if (mal) {
        error = mal;
        return;
      }
      let revision = c.revision;
      for (const i of tarjetas.map((t) => t.nombre)) {
        const a = (alias[i] ?? '').trim();
        if (a !== (c.alias?.[i] ?? '')) {
          const r = await api.put(`/interfaces/${i}/alias`, { alias: a, revision });
          aplicado(r);
          revision = r.revision;
        }
      }
      const cuerpo = { nombre, tarjetas: elegidas, revision };
      aplicado(nueva ? await api.post('/zonas', cuerpo) : await api.put(`/zonas/${zona.id}`, cuerpo));
      oncerrar();
    } catch (e) {
      error = textoError(e);
    } finally {
      ocupado = false;
    }
  }

  async function borrar() {
    ocupado = true;
    error = '';
    usos = [];
    try {
      aplicado(await api.del(`/zonas/${zona.id}?revision=${c.revision}`));
      oncerrar();
    } catch (e) {
      error = textoError(e);
      usos = e?.datos?.usos ?? [];
    } finally {
      ocupado = false;
    }
  }
</script>

<PanelLateral abierto titulo={nueva ? 'Crear zona' : zona.nombre} {oncerrar}>
  <Bloque>
    {#if nueva}
      <Aviso tipo="info">
        Crea zonas para separar más tus redes. Cada tarjeta solo puede estar en una zona, y una zona nueva no puede
        llegar a las demás salvo a internet y a esta máquina, hasta que tú lo cambies en la matriz.
      </Aviso>
    {/if}
    <Campo
      etiqueta="Nombre de la zona"
      bind:valor={nombre}
      desactivado={deSerie}
      placeholder="Por ejemplo: Cámaras"
      ayuda={deSerie ? 'Las zonas de serie no se pueden renombrar.' : 'Para reconocerla en la matriz y en las políticas.'}
    />
    <div class="tarjetas" role="group" aria-label="Tarjetas de red">
      <span class="etq">Tarjetas de red</span>
      {#each tarjetas as i (i.nombre)}
        {@const otra = c.interfaces[i.nombre] && c.interfaces[i.nombre] !== zona?.id}
        <label class="tarjeta">
          <input type="checkbox" checked={elegidas.includes(i.nombre)} onchange={() => alternar(i.nombre)} />
          <span class="n">{nombreTarjeta(c, i.nombre)}</span>
          <span class="ip">{(i.ips ?? []).filter((x) => !x.startsWith('fe80')).join(', ') || '—'}</span>
          {#if otra}<Chip color="gris">ahora en {nombreZona(c.interfaces[i.nombre])}</Chip>{/if}
          {#if !i.existe}<Chip color="ambar">Ya no está</Chip>{/if}
          <input
            class="alias"
            class:mal={aliasMal(alias[i.nombre])}
            bind:value={alias[i.nombre]}
            onclick={(e) => e.stopPropagation()}
            placeholder="Alias (opcional)"
            maxlength="64"
            aria-label="Alias de {i.nombre}"
            title="Un nombre para reconocerla, por ejemplo Fibra o LAN oficina. Vacío = sin alias. Hasta 32 caracteres."
          />
        </label>
      {:else}
        <span class="ip">No hay tarjetas de red.</span>
      {/each}
      <span class="ip">Si eliges una tarjeta que está en otra zona, se mueve a esta. El alias es un nombre para reconocerla (por ejemplo «Fibra» o «LAN oficina»); vacío = sin alias.</span>
    </div>
  </Bloque>
  {#if error}<Aviso tipo="error">{error}{#if usos.length}: {usos.join(', ')}{/if}</Aviso>{/if}
  {#snippet pie()}
    {#if !nueva && !deSerie}<Boton variante="peligro" icono="papelera" desactivado={ocupado} onclick={borrar}>Borrar</Boton>{/if}
    <span class="hueco"></span>
    <Boton onclick={oncerrar}>Cancelar</Boton>
    <Boton variante="primario" cargando={ocupado} desactivado={!nombre.trim() || Object.values(alias).some(aliasMal)} onclick={guardar}>{nueva ? 'Crear' : 'Guardar'}</Boton>
  {/snippet}
</PanelLateral>

<style>
  .tarjetas {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .etq {
    font-size: 11.5px;
    color: var(--texto-2);
  }
  .tarjeta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 8px;
    min-height: 30px;
    cursor: pointer;
  }
  .n {
    font-weight: 500;
  }
  .ip {
    color: var(--texto-2);
    font-size: 12px;
  }
  .hueco {
    flex: 1;
  }
  .alias {
    flex-basis: 100%;
    margin-left: 24px;
    max-width: calc(100% - 24px);
    height: 26px;
    padding: 0 8px;
    background: var(--campo);
    border: 1px solid transparent;
    border-radius: var(--radio-pq);
    color: var(--texto);
    font: inherit;
    font-size: 12.5px;
  }
  .alias.mal {
    border-color: var(--rojo);
  }
</style>
