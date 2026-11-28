// Nombre visible de una tarjeta: «Alias (enp3s0)», o solo el nombre si no tiene alias.
export function nombreTarjeta(c, iface) {
  const a = c?.alias?.[iface];
  return a ? `${a} (${iface})` : iface;
}
