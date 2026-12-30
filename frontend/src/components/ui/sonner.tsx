"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";

export function Toaster(props: ToasterProps) {
  return (
    <Sonner
      theme="light"
      toastOptions={{
        style: {
          background: "#FFFFFF",
          color: "#202823",
          border: "1px solid rgba(32, 40, 35, 0.12)",
          borderRadius: "16px",
        },
      }}
      {...props}
    />
  );
}
