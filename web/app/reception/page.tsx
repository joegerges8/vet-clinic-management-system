import { PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ComingSoon } from "@/components/coming-soon";
import { BoardSkeleton } from "@/components/skeletons";
import { buttonVariants } from "@/components/ui/button";
import { loadBoard } from "@/lib/board";
import { createClient } from "@/lib/supabase/server";

import { OwnerSearch } from "../customers/owner-search";
import { WaitingBoard } from "./waiting-board";

export const metadata: Metadata = { title: "Reception" };

export default function ReceptionHome() {
  return (
    <div className="space-y-8">
      <section className="max-w-3xl space-y-3">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold">Find a customer</h1>
          <Link href="/customers/new" className={buttonVariants()}>
            <PlusIcon /> New customer
          </Link>
        </div>
        <OwnerSearch />
      </section>

      {/* The search shows at once; the board streams in when its data is loaded. */}
      <Suspense fallback={<BoardSkeleton />}>
        <Board />
      </Suspense>

      <ComingSoon
        phase="Phases 4–5"
        items={["Checkout, payments and printed receipt", "Calendar and next appointments"]}
      />
    </div>
  );
}

/** Loads the open visits on the server, then hands them to the live board. */
async function Board() {
  const initial = await loadBoard(await createClient());
  return <WaitingBoard initial={initial} />;
}
