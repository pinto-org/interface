import TimeTabsSelector from "@/components/charts/TimeTabs";
import PageContainer from "@/components/ui/PageContainer";
import { Separator } from "@/components/ui/Separator";
import { ANALYTICS_EVENTS } from "@/constants/analytics-events";
import useRouterTabs, { UseRouterTabsOptions } from "@/hooks/useRouterTabs";
import { useSharedTimeTab } from "@/hooks/useSharedTimeTab";
import { useAutoConvertSupported } from "@/state/useAutoConvertData";
import { withTracking } from "@/utils/analytics";
import { useCallback, useMemo } from "react";
import AllExplorer from "./explorer/AllExplorer";
import AutoConvertExplorer from "./explorer/AutoConvertExplorer";
import FarmerExplorer from "./explorer/FarmerExplorer";
import FieldExplorer from "./explorer/FieldExplorer";
import PintoExplorer from "./explorer/PintoExplorer";
import SeasonsExplorer from "./explorer/SeasonsExplorer";
import SiloExplorer from "./explorer/SiloExplorer";
import TractorExplorer from "./explorer/TractorExplorer";

const TABS = [
  {
    urlSlug: "pinto",
    tabName: "Pinto",
  },
  {
    urlSlug: "silo",
    tabName: "Silo",
  },
  {
    urlSlug: "field",
    tabName: "Field",
  },
  {
    urlSlug: "seasons",
    tabName: "Seasons",
    description:
      "Seasons are how Pinto keeps time. Each Season is about 1 hour. Pinto adjusts the supply and various incentives every Season to facilitate price stability.",
  },
  {
    urlSlug: "tractor",
    tabName: "Tractor",
  },
  {
    urlSlug: "auto-convert",
    tabName: "AutoConvert",
  },
  {
    urlSlug: "farmer",
    tabName: "My Silo",
  },
  {
    urlSlug: "all",
    tabName: "All",
  },
];

const routerTabsOptions: UseRouterTabsOptions = {
  type: "path",
  key: "tab",
  pathname: "/explorer/:tab",
};
const Explorer = () => {
  const {
    isSupported: isAutoConvertSupported,
    data: autoConvertProbeData,
    isError: isAutoConvertError,
  } = useAutoConvertSupported();

  const visibleTabs = useMemo(
    () => (isAutoConvertSupported ? TABS : TABS.filter((t) => t.urlSlug !== "auto-convert")),
    [isAutoConvertSupported],
  );
  // Only redirect /explorer/auto-convert away on a definitive negative facet probe
  // (autoConvertProbeData === false). Keep it routable while loading or on transient RPC error
  // so upgraded users with deep links aren't redirected away by a temporary RPC blip.
  const confirmedUnsupported = autoConvertProbeData === false;
  const routerSlugs = useMemo(
    () => (confirmedUnsupported ? visibleTabs.map((t) => t.urlSlug) : TABS.map((t) => t.urlSlug)),
    [confirmedUnsupported, visibleTabs],
  );

  const [tab, handleChangeTab] = useRouterTabs(routerSlugs, routerTabsOptions);
  const [globalTimeTab, setGlobalTimeTab] = useSharedTimeTab();

  const activeTab =
    visibleTabs.find((t) => t.urlSlug === tab) ??
    (tab === "auto-convert" && !confirmedUnsupported ? TABS.find((t) => t.urlSlug === "auto-convert") : undefined) ??
    visibleTabs[0];

  const handleMainTabClickFactory = useCallback(
    (selection: string) => () => {
      const previousTab = activeTab?.urlSlug;
      const newTab = selection;
      const tabDescription = TABS.find((t) => t.urlSlug === selection)?.description || null;

      // Track the tab change and then execute the original handler
      withTracking(ANALYTICS_EVENTS.EXPLORER.MAIN_TAB_CLICK, () => handleChangeTab(selection), {
        previous_tab: previousTab,
        new_tab: newTab,
        tab_description: tabDescription,
      })();
    },
    [handleChangeTab, activeTab],
  );
  const description = activeTab.description;
  const removeBottomPadding = activeTab.urlSlug === "seasons"; //Remove on seasons table for the pagination to fit nicely on the bottm

  return (
    <PageContainer variant="xlAltExplorer" removeBottomPadding={removeBottomPadding}>
      <div className="flex flex-col w-full items-center">
        <div className="flex flex-col w-full gap-4 sm:gap-8">
          <div className="flex flex-col gap-2 sm:ml-4">
            <div className="flex justify-between items-center">
              <div className="pinto-h2 sm:pinto-h1 ml-[-3px]">Data</div>
              {/* Only show time selector when not on "All" or "AutoConvert" tab */}
              {activeTab.urlSlug !== "all" && activeTab.urlSlug !== "auto-convert" && (
                <div className="scale-110 sm:mr-4">
                  <TimeTabsSelector
                    tab={globalTimeTab}
                    setTab={setGlobalTimeTab}
                    context={{
                      component: "explorer_global",
                      explorer_tab: activeTab.urlSlug,
                      affects_all_charts: true,
                    }}
                  />
                </div>
              )}
            </div>
            <div className="flex gap-6 sm:gap-10 mt-4 sm:mt-8 overflow-x-auto overscroll-auto scrollbar-none  ml-[-1px]">
              {visibleTabs.map(({ tabName, urlSlug }) => (
                <div
                  key={tabName}
                  data-state={activeTab.urlSlug === urlSlug ? "active" : "inactive"}
                  onClick={handleMainTabClickFactory(urlSlug)}
                  className={`pinto-h4 sm:pinto-h3 shrink-0 cursor-pointer ${activeTab.urlSlug === urlSlug ? "text-pinto-primary sm:text-pinto-primary" : "text-pinto-light sm:text-pinto-light"} data-[state=inactive]:hover:text-pinto-green-3`}
                >
                  {tabName}
                </div>
              ))}
            </div>
          </div>
          {description && (
            <div className="hidden sm:grid px-4 grid-column-0">
              <span>Seasons</span>
              <span className="text-pinto-gray-4">{description}</span>
            </div>
          )}
          <Separator />
          {activeTab.urlSlug === "pinto" && <PintoExplorer />}
          {activeTab.urlSlug === "silo" && <SiloExplorer />}
          {activeTab.urlSlug === "field" && <FieldExplorer />}
          {activeTab.urlSlug === "seasons" && <SeasonsExplorer />}
          {activeTab.urlSlug === "tractor" && <TractorExplorer />}
          {activeTab.urlSlug === "auto-convert" && (isAutoConvertSupported || isAutoConvertError) && (
            <AutoConvertExplorer />
          )}
          {activeTab.urlSlug === "farmer" && <FarmerExplorer />}
          {activeTab.urlSlug === "all" && <AllExplorer />}
        </div>
      </div>
    </PageContainer>
  );
};
export default Explorer;
