import type { ReactNode } from "react";
import { Sidebar } from "./Sidebar";

/**
 * The signed-in app shell: the floating rail plus the wide content column.
 *
 * Extracted from the passenger dashboard so the driver's screens (requests,
 * history, profile) and the shared profile page can sit under the same rail rather
 * than each re-deriving the outer flex layout. A second copy of these class strings
 * is exactly how a rail drifts from the content it frames — the page that gets
 * edited last is the one that is a few pixels off.
 *
 * The shell is deliberately just the frame. It owns no heading and fetches nothing,
 * so each page keeps its own document outline and its own data, and `Chrome`
 * withholds the global navbar/footer on these routes because the rail is already
 * the navigation (see `chrome.tsx`).
 */
export const AppShell = ({ children }: { children: ReactNode }) => (
  <div className="flex min-h-screen gap-6 p-6 max-[700px]:p-3">
    <Sidebar />
    <main className="mx-auto w-full max-w-[1320px] min-w-0 px-2 pt-6 pb-6 max-[700px]:px-0 max-[700px]:pb-[88px]">
      {children}
    </main>
  </div>
);
