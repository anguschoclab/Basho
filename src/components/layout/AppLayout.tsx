// App Layout - 3-pane FM-inspired layout with persistent Sidebar, Top Nav, and Right Event Log
import { ReactNode, useState } from "react";
import { useGame } from "@/state/game/useGame";
import { TopNavBar } from "@/components/layout/TopNavBar";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { EventLogPanel } from "@/components/layout/EventLogPanel";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { MobileEventLog } from "@/components/layout/MobileEventLog";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { useEventSounds } from "@/hooks/useEventSounds";
import { openSaveLoadDialog } from "@/components/menu/saveLoadDialogSignal";
import { MainContentPane } from "@/components/layout/MainContentPane";
import { FloatingShortcuts } from "@/components/layout/FloatingShortcuts";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { GameOverDialog } from "@/components/layout/GameOverDialog";
import { projectEventLogData } from "@/presenters/uiDigest";

/** Defines the structure for app layout props. */
interface AppLayoutProps {
  children: ReactNode;
  pageTitle?: string;
  subNavTabs?: Array<{ id: string; label: string; href?: string }>;
  activeSubTab?: string;
  breadcrumbItems?: Array<{ label: string; href: string; isCurrent?: boolean }>;
}

/**
 * FM-inspired three-pane application layout: sidebar, main content, and event log.
 */
export function AppLayout({
  children,
  pageTitle,
  subNavTabs,
  activeSubTab,
  breadcrumbItems,
}: AppLayoutProps) {
  const { state } = useGame();
  const world = state.world;
  const [eventLogOpen, setEventLogOpen] = useState(true);

  // Register keyboard shortcuts
  useKeyboardShortcuts({
    eventLogOpen,
    onToggleEventLog: () => setEventLogOpen((v) => !v),
    onOpenSaveLoad: openSaveLoadDialog,
  });
  useEventSounds();

  // Don't show layout on menu screen
  if (state.phase === "menu") {
    return <>{children}</>;
  }

  return (
    <SidebarProvider defaultOpen={true}>
      <div className="flex min-h-screen w-full bg-background text-foreground overflow-hidden">
        {/* Skip link — first tab stop; lets keyboard users bypass the
            sidebar/nav chrome straight into the page (WCAG 2.4.1). Hidden
            off-viewport until focused, then slides in. */}
        <a
          href="#main-content"
          onClick={(e) => {
            e.preventDefault();
            document.getElementById("main-content")?.focus();
          }}
          className="fixed left-4 top-4 z-[100] -translate-y-24 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-lg ring-offset-background motion-safe:transition-transform motion-safe:duration-200 focus:translate-y-0 focus:outline-hidden focus:ring-2 focus:ring-ring focus:ring-offset-2"
        >
          Skip to main content
        </a>

        {/* Left Pane: Sidebar */}
        <AppSidebar />

        {/* Middle and Right Panes: Inset contains TopNav, Content, and EventLog */}
        <SidebarInset className="flex flex-col flex-1 overflow-hidden relative">
          {/* Persistent Header */}
          <TopNavBar />

          {/* Breadcrumbs - shown when world is loaded */}
          {world && (
            <div className="px-4 py-2 border-b border-border/50 bg-card/30">
              <Breadcrumbs items={breadcrumbItems} world={world} />
            </div>
          )}

          <div className="flex flex-1 overflow-hidden">
            {/* Main Content Pane */}
            <MainContentPane
              pageTitle={pageTitle}
              subNavTabs={subNavTabs}
              activeSubTab={activeSubTab}
            >
              {children}
            </MainContentPane>

            {/* Right Pane: Event Log (Collapsible) */}
            {eventLogOpen && (
              <aside className="w-80 border-l border-border bg-card/50 hidden xl:flex flex-col animate-in slide-in-from-right duration-300">
                <EventLogPanel
                  className="h-full"
                  eventLogData={world ? projectEventLogData(world) : null}
                />
              </aside>
            )}
          </div>

          {/* Floaties & Hints */}
          <FloatingShortcuts eventLogOpen={eventLogOpen} setEventLogOpen={setEventLogOpen} />

          {/* Mobile Event Log FAB */}
          <MobileEventLog />
        </SidebarInset>

        {/* Ironman end-of-career surface (T1.2) */}
        {world && <GameOverDialog world={world} />}
      </div>
    </SidebarProvider>
  );
}
