// Passa cada pedido, tal como chega, ao worker principal (ver wrangler.toml).
export default {
  fetch: (pedido, env) => env.PRINCIPAL.fetch(pedido),
};
