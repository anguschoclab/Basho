/**
 * TransferMarketPage.tsx
 *
 * Rikishi transfer market — composition shell. Derived state lives in
 * ../hooks/useTransferMarket.ts and tab sections in
 * ../components/transfers/TransferMarketSections.tsx.
 */

import { useState } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import { PageHeader } from "@/components/layout/page-shell/index";
import { OFFICE_TABS } from "@/constants/ui/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MarketplaceTab, OwnListingsTab } from "@/components/transfers/TransferMarketSections";
import { useTransferMarket } from "@/hooks/useTransferMarket";
import { formatYen } from "@/lib/engineUtils";
import { LoadingPanel } from "@/components/ui/LoadingPanel";

export default function TransferMarketPage() {
  const [activeTab, setActiveTab] = useState("market");
  const market = useTransferMarket();

  if (!market.world) {
    return (
      <AppLayout subNavTabs={OFFICE_TABS} activeSubTab="transfers" pageTitle="Transfer Market">
        <LoadingPanel title="Loading Market Records" description="Fetching transfer listings..." />
      </AppLayout>
    );
  }

  return (
    <AppLayout pageTitle="Transfer Market" subNavTabs={OFFICE_TABS} activeSubTab="transfers">
      <div className="space-y-6">
        <PageHeader
          eyebrow="STABLE OFFICE"
          title="Transfer Market"
          lede="Contracted rikishi changing stables. Terms are private to the parties; the market hears only rumors of scale."
          actions={
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Stable Funds
              </p>
              <p className="font-mono text-lg font-bold">{formatYen(market.playerFunds)}</p>
            </div>
          }
        />

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList>
            <TabsTrigger value="market">Marketplace</TabsTrigger>
            <TabsTrigger value="own">My Listings</TabsTrigger>
          </TabsList>

          <TabsContent value="market" className="mt-4">
            <MarketplaceTab market={market} />
          </TabsContent>

          <TabsContent value="own" className="mt-4">
            <OwnListingsTab market={market} />
          </TabsContent>
        </Tabs>
      </div>
    </AppLayout>
  );
}
