import type { Metadata } from "next";

import { CatalogList } from "@/app/(staff)/admin/catalog/catalog-list";

export const metadata: Metadata = { title: "Price list" };

/** Reception: the same price list as the admin's, with the same functions. */
export default function PricesPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Price list</h1>
        <p className="text-sm text-muted-foreground">
          A new price applies to items billed from now on; bills already made keep their price. The cost is what the
          clinic pays.
        </p>
      </div>
      <CatalogList />
    </div>
  );
}
