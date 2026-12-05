import { useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { SonnerToaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RouterProvider } from "@tanstack/react-router";
import { GameProvider } from "@/state/game/GameContext";
import { OpfsQuotaListener } from "@/components/app-shell/OpfsQuotaListener";
import { ThemeProvider } from "@/components/app-shell/ThemeProvider";
import { TitleBar } from "@/components/app-shell/TitleBar";
import { router } from "@/app/routes";
import { WorkerInitializer } from "@/components/worker/WorkerInitializer";
import { GlobalErrorBanner } from "@/components/layout/GlobalErrorBanner";

import { ErrorBoundary } from "@/components/app-shell/ErrorBoundary";

const App = () => {
  useEffect(() => {
    // Sweep stale Radix body locks after each navigation. A dialog that
    // unmounts mid-close-animation during a route change (e.g. the End
    // Basho AlertDialog when the basho_recap phase effect navigates to
    // /recap) can leave pointer-events:none on <body> — deadlocking all
    // user input with no dialog visible. Radix's close animation runs
    // ~150-200ms; sweep after it settles and only when nothing is open.
    const unsub = router.subscribe("onResolved", () => {
      window.setTimeout(() => {
        const anyOpen = document.querySelector(
          '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]'
        );
        if (!anyOpen) {
          if (document.body.style.pointerEvents === "none") {
            document.body.style.pointerEvents = "";
          }
          // Orphaned scrim: a data-state=open overlay whose dialog content
          // already unmounted mid-close-animation. Radix itself marks it
          // aria-hidden (visually/inertly closed) but it still intercepts
          // every pointer event — a dead click shield over the whole app.
          // No live dialog owns it, so remove it.
          document
            .querySelectorAll(
              'div.fixed.inset-0[data-state="open"][aria-hidden="true"][class*="bg-scrim"]'
            )
            .forEach((el) => el.remove());
        }
      }, 400);
    });
    return unsub;
  }, []);

  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark">
        <TooltipProvider>
          <GameProvider>
            <WorkerInitializer />
            <GlobalErrorBanner />
            <Toaster />
            <OpfsQuotaListener />
            <SonnerToaster />
            <TitleBar />
            <RouterProvider router={router} />
          </GameProvider>
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
};

export default App;
