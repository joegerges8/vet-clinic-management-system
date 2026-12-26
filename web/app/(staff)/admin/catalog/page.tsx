import type { Metadata } from "next";

import { CatalogList } from "./catalog-list";

export const metadata: Metadata = { title: "Price list" };

/** Admin: the clinic's price list (services, vaccines, medications, products). */
export default function CatalogPage() {
  return (
    <div className="max-w-5xl space-y-4">
      <div>
        <h1 className="text-2xl font-medium tracking-[-0.02em]">Price list</h1>
        <p className="text-sm text-muted-foreground">
          What the vets and reception can put on a bill. A new price applies to items billed from now on; bills already
          made keep their price. The cost (what the clinic pays) is seen by admins and reception, and is used for the
          profit on the dashboard.
        </p>
      </div>
      <CatalogList />
    </div>
  );
}
