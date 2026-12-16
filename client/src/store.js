import { create } from "zustand";
import { persist } from "zustand/middleware";
export const useShop = create(
  persist(
    (set) => ({
      cart: [],
      wishlist: [],
      dark: true,
      drawer: false,
      add: (p, n = 1) =>
        set((s) => {
          const old = s.cart.find((x) => x._id === p._id);
          if (old)
            return {
              cart: s.cart.map((x) =>
                x._id === p._id
                  ? { ...x, quantity: Math.min(x.quantity + n, 10, p.stock) }
                  : x,
              ),
              drawer: true,
            };
          return {
            cart: [
              ...s.cart,
              {
                _id: p._id,
                name: p.name,
                slug: p.slug,
                price: p.price,
                images: p.images,
                stock: p.stock,
                quantity: Math.min(n, 10, p.stock),
              },
            ],
            drawer: true,
          };
        }),
      quantity: (id, n) =>
        set((s) => ({
          cart: s.cart.map((x) =>
            x._id === id
              ? { ...x, quantity: Math.max(1, Math.min(n, 10, x.stock)) }
              : x,
          ),
        })),
      remove: (id) =>
        set((s) => ({ cart: s.cart.filter((x) => x._id !== id) })),
      clear: () => set({ cart: [] }),
      toggleWish: (id) =>
        set((s) => ({
          wishlist: s.wishlist.includes(id)
            ? s.wishlist.filter((x) => x !== id)
            : [...s.wishlist, id],
        })),
      setDrawer: (drawer) => set({ drawer }),
      toggleDark: () => set((s) => ({ dark: !s.dark })),
    }),
    {
      name: "bowlistry-shopping-preferences",
      // Version 1 made dark mode the default: everyone starts in dark mode once, then their choice is kept.
      version: 1,
      migrate: (state, version) =>
        version < 1 ? { ...state, dark: true } : state,
      partialize: (s) => ({
        cart: s.owner ? [] : s.cart,
        wishlist: s.wishlist,
        dark: s.dark,
      }),
    },
  ),
);
