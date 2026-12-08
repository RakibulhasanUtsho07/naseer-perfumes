
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import type { ProductConcept } from "@/data/products";

export type CartProduct = Pick<
  ProductConcept,
  "slug" | "name" | "category" | "size" | "priceBDT"
>;

export type CartItem = CartProduct & {
  quantity: number;
};

type CartContextValue = {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  hasUnpricedItems: boolean;
  isHydrated: boolean;
  addItem: (product: CartProduct, quantity?: number) => void;
  removeItem: (slug: string) => void;
  updateQuantity: (slug: string, quantity: number) => void;
  clearCart: () => void;
};

const STORAGE_KEY = "naseer-perfumes-cart";
const EMPTY_CART = "[]";

// =====================================
// CART VALIDATION
// =====================================

function isCartItem(value: unknown): value is CartItem {
  if (!value || typeof value !== "object") {
    return false;
  }

  const item = value as Record<string, unknown>;

  return (
    typeof item.slug === "string" &&
    typeof item.name === "string" &&
    typeof item.category === "string" &&
    typeof item.size === "string" &&
    (
      item.priceBDT === null ||
      (
        typeof item.priceBDT === "number" &&
        Number.isFinite(item.priceBDT) &&
        item.priceBDT >= 0
      )
    ) &&
    typeof item.quantity === "number" &&
    Number.isInteger(item.quantity) &&
    item.quantity >= 1 &&
    item.quantity <= 99
  );
}

function validateCartSnapshot(
  saved: string | null
): string {
  if (!saved) {
    return EMPTY_CART;
  }

  try {
    const parsed: unknown = JSON.parse(saved);

    if (!Array.isArray(parsed)) {
      return EMPTY_CART;
    }

    return JSON.stringify(
      parsed.filter(isCartItem)
    );
  } catch {
    return EMPTY_CART;
  }
}

// =====================================
// EXTERNAL CART STORE
// =====================================

const listeners = new Set<() => void>();

let cachedSnapshot: string | null = null;

function getCartSnapshot(): string {
  if (typeof window === "undefined") {
    return EMPTY_CART;
  }

  if (cachedSnapshot !== null) {
    return cachedSnapshot;
  }

  try {
    cachedSnapshot = validateCartSnapshot(
      window.localStorage.getItem(STORAGE_KEY)
    );
  } catch {
    cachedSnapshot = EMPTY_CART;
  }

  return cachedSnapshot;
}

function getServerCartSnapshot(): string {
  // Consistent server and initial hydration snapshot.
  return EMPTY_CART;
}

function emitCartChange() {
  listeners.forEach((listener) => {
    listener();
  });
}

function subscribeCartStore(
  listener: () => void
): () => void {
  listeners.add(listener);

  if (typeof window === "undefined") {
    return () => {
      listeners.delete(listener);
    };
  }

  // Listen for changes from other browser tabs.
  function handleStorageChange(event: StorageEvent) {
    if (
      event.key !== STORAGE_KEY &&
      event.key !== null
    ) {
      return;
    }

    try {
      cachedSnapshot = validateCartSnapshot(
        window.localStorage.getItem(STORAGE_KEY)
      );
    } catch {
      cachedSnapshot = EMPTY_CART;
    }

    emitCartChange();
  }

  window.addEventListener(
    "storage",
    handleStorageChange
  );

  return () => {
    listeners.delete(listener);

    window.removeEventListener(
      "storage",
      handleStorageChange
    );
  };
}

// =====================================
// CART UPDATE
// =====================================

function updateCartStore(
  updater: (current: CartItem[]) => CartItem[]
) {
  const current = JSON.parse(
    getCartSnapshot()
  ) as CartItem[];

  const next = updater(current);

  // Cache the new immutable snapshot.
  cachedSnapshot = JSON.stringify(next);

  // Persist browser-side changes.
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        cachedSnapshot
      );
    } catch (error) {
      console.error(
        "Unable to persist shopping cart:",
        error
      );
    }
  }

  // Notify React subscribers.
  emitCartChange();
}

// =====================================
// HYDRATION STATUS
// =====================================

function subscribeHydration() {
  return () => {};
}

function getHydrationSnapshot() {
  return typeof window !== "undefined";
}

function getServerHydrationSnapshot() {
  return false;
}

// =====================================
// CART CONTEXT
// =====================================

const CartContext = createContext<
  CartContextValue | undefined
>(undefined);

export function CartProvider({
  children,
}: {
  children: ReactNode;
}) {
  // Subscribe to localStorage-backed cart.
  const snapshot = useSyncExternalStore(
    subscribeCartStore,
    getCartSnapshot,
    getServerCartSnapshot
  );

  // Parse the cached JSON snapshot.
  const items = useMemo(
    () => JSON.parse(snapshot) as CartItem[],
    [snapshot]
  );

  // Determine when browser hydration is complete.
  const isHydrated = useSyncExternalStore(
    subscribeHydration,
    getHydrationSnapshot,
    getServerHydrationSnapshot
  );

  // =====================================
  // ADD ITEM
  // =====================================

  const addItem = useCallback(
    (product: CartProduct, quantity = 1) => {
      const requestedQuantity = Number.isFinite(quantity) ? Math.floor(quantity) : 1;
      const safeQuantity = Math.min(99, Math.max(1, requestedQuantity));
      updateCartStore((current) => {
        const existing = current.find(
          (item) => item.slug === product.slug
        );

        if (existing) {
          return current.map((item) =>
            item.slug === product.slug
              ? {
                  ...item,
                  ...product,
                  quantity: Math.min(
                    item.quantity + safeQuantity,
                    99
                  ),
                }
              : item
          );
        }

        return [
          ...current,
          {
            ...product,
            quantity: safeQuantity,
          },
        ];
      });
    },
    []
  );

  // =====================================
  // REMOVE ITEM
  // =====================================

  const removeItem = useCallback(
    (slug: string) => {
      updateCartStore((current) =>
        current.filter(
          (item) => item.slug !== slug
        )
      );
    },
    []
  );

  // =====================================
  // UPDATE QUANTITY
  // =====================================

  const updateQuantity = useCallback(
    (slug: string, quantity: number) => {
      if (!Number.isFinite(quantity)) {
        return;
      }

      if (quantity <= 0) {
        removeItem(slug);
        return;
      }

      const safeQuantity = Math.min(
        Math.floor(quantity),
        99
      );

      updateCartStore((current) =>
        current.map((item) =>
          item.slug === slug
            ? {
                ...item,
                quantity: safeQuantity,
              }
            : item
        )
      );
    },
    [removeItem]
  );

  // =====================================
  // CLEAR CART
  // =====================================

  const clearCart = useCallback(() => {
    updateCartStore(() => []);
  }, []);

  // =====================================
  // DERIVED VALUES
  // =====================================

  const itemCount = useMemo(
    () =>
      items.reduce(
        (total, item) => total + item.quantity,
        0
      ),
    [items]
  );

  const subtotal = useMemo(
    () =>
      items.reduce(
        (total, item) =>
          total +
          (item.priceBDT ?? 0) * item.quantity,
        0
      ),
    [items]
  );

  const hasUnpricedItems = useMemo(
    () =>
      items.some(
        (item) => item.priceBDT === null
      ),
    [items]
  );

  // =====================================
  // CONTEXT VALUE
  // =====================================

  const value = useMemo(
    () => ({
      items,
      itemCount,
      subtotal,
      hasUnpricedItems,
      isHydrated,
      addItem,
      removeItem,
      updateQuantity,
      clearCart,
    }),
    [
      items,
      itemCount,
      subtotal,
      hasUnpricedItems,
      isHydrated,
      addItem,
      removeItem,
      updateQuantity,
      clearCart,
    ]
  );

  return (
    <CartContext.Provider value={value}>
      {children}
    </CartContext.Provider>
  );
}

// =====================================
// CART HOOK
// =====================================

export function useCart() {
  const context = useContext(CartContext);

  if (!context) {
    throw new Error(
      "useCart must be used inside CartProvider"
    );
  }

  return context;
}
