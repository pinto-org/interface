import { useEffect, useState } from "react";

function getPageScrollTop(): number {
  return Math.max(window.scrollY || 0, document.documentElement?.scrollTop || 0, document.body?.scrollTop || 0);
}

export const ScrollHideComponent = ({ children }) => {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    const handleScroll = () => {
      // Check if we're at the top of the page regardless of whether window or body is the scroll root
      const isTop = getPageScrollTop() < 50;
      setIsVisible(isTop);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    document.body.addEventListener("scroll", handleScroll, { passive: true });

    // Initial check
    handleScroll();

    // Cleanup
    return () => {
      window.removeEventListener("scroll", handleScroll);
      document.body.removeEventListener("scroll", handleScroll);
    };
  }, []);

  return (
    <div className={`transition-opacity duration-150 ${isVisible ? "opacity-100" : "opacity-0 pointer-events-none"}`}>
      {children}
    </div>
  );
};
