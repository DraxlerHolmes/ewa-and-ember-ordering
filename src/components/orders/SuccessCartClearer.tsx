"use client";

import { useEffect } from "react";

export function SuccessCartClearer() {
  useEffect(() => {
    try {
      window.localStorage.removeItem("ewa-ember-cart-v1");
    } catch {
      // Ignore storage errors
    }
  }, []);

  return null;
}
