"use client";

import type { ComponentProps } from "react";

import { BillEditor } from "@/components/bill-editor";
import { useCatalog } from "@/lib/use-catalog";

/** The bill at checkout. The price list loads after the page; the server sets the price of each line. */
export function CheckoutBill(props: Omit<ComponentProps<typeof BillEditor>, "catalog" | "catalogState">) {
  return <BillEditor {...props} {...useCatalog(!props.readOnly)} />;
}
