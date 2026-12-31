import { externalLinks } from "@/constants/links";
import { ExclamationTriangleIcon } from "@radix-ui/react-icons";
import { useLayoutEffect, useRef } from "react";

export const renderAnnouncement = true;

export const ANNOUNCEMENT_BANNER_HEIGHT_VAR = "--announcement-banner-height";

/** CSS length resolving to the live measured banner height when active, or 0px when disabled. */
export const announcementHeightCss = renderAnnouncement ? `var(${ANNOUNCEMENT_BANNER_HEIGHT_VAR}, 2.5rem)` : "0px";

const LINK_CLASS =
  "font-medium underline underline-offset-2 text-amber-950 hover:text-amber-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-900 rounded-sm";

export default function AnnouncementBanner() {
  const bannerRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!renderAnnouncement || !bannerRef.current) {
      root.style.setProperty(ANNOUNCEMENT_BANNER_HEIGHT_VAR, "0px");
      return;
    }

    const element = bannerRef.current;
    const syncHeight = () => {
      const height = Math.ceil(element.getBoundingClientRect().height);
      root.style.setProperty(ANNOUNCEMENT_BANNER_HEIGHT_VAR, `${height}px`);
    };

    syncHeight();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(syncHeight);
      observer.observe(element);
      return () => {
        observer.disconnect();
        root.style.setProperty(ANNOUNCEMENT_BANNER_HEIGHT_VAR, "0px");
      };
    }

    window.addEventListener("resize", syncHeight);
    return () => {
      window.removeEventListener("resize", syncHeight);
      root.style.setProperty(ANNOUNCEMENT_BANNER_HEIGHT_VAR, "0px");
    };
  }, []);

  if (!renderAnnouncement) {
    return null;
  }

  return (
    <div
      ref={bannerRef}
      role="alert"
      className="w-full shrink-0 flex min-h-10 border-b border-amber-400 bg-amber-200 text-amber-950 px-3 py-2 sm:px-6 items-center justify-center"
    >
      <AnnouncementBannerContent />
    </div>
  );
}

const AnnouncementBannerContent = () => {
  return (
    <div className="flex flex-row items-center justify-center gap-2 text-center max-w-6xl">
      <ExclamationTriangleIcon className="w-4 h-4 shrink-0 text-amber-800" aria-hidden="true" />
      <p className="text-xs sm:text-sm leading-snug text-amber-950">
        <span className="font-semibold">Protocol Frozen.</span> The Pinto protocol has been paused and will be active
        again in several days. Please follow updates on{" "}
        <a href={externalLinks.discord} rel="noopener noreferrer" target="_blank" className={LINK_CLASS}>
          Discord
          <span className="sr-only"> (opens in new tab)</span>
        </a>{" "}
        and{" "}
        <a href={externalLinks.twitter} rel="noopener noreferrer" target="_blank" className={LINK_CLASS}>
          X<span className="sr-only"> (opens in new tab)</span>
        </a>
        .
      </p>
    </div>
  );
};
