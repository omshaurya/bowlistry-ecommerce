import { api } from "./api";
// Cash on delivery finishes here. Online payment continues on PhonePe's page, which sends the
// customer back to the order page.
export async function pay(quoted, expected) {
  const order = await api("/orders/create", {
    method: "POST",
    body: { ...quoted, expected },
  });
  if (!order.redirect) return order;
  window.location.assign(order.redirect);
  // Keep the button busy until the browser leaves the page.
  return new Promise(() => {});
}
