import { useEffect, useState } from "react";
import { getIsMobileView } from "../Utilities";

export const useMobileDrawerHeight = (open: boolean): number | undefined => {
  const [height, setHeight] = useState<number | undefined>(undefined);

  useEffect(() => {
    if (!open || typeof window === "undefined") {
      setHeight(undefined);
      return;
    }

    const vv = window.visualViewport;
    const updateHeight = () => {
      const layoutWidth = document.documentElement.clientWidth || window.innerWidth;
      const effectiveWidth = vv ? Math.min(layoutWidth, vv.width) : layoutWidth;

      if (!getIsMobileView(effectiveWidth)) {
        setHeight(undefined);
        return;
      }

      const visibleHeight = Math.round(vv ? vv.height : window.innerHeight);
      setHeight(visibleHeight > 0 ? visibleHeight : undefined);
    };

    updateHeight();
    window.addEventListener("resize", updateHeight);
    vv?.addEventListener("resize", updateHeight);

    return () => {
      window.removeEventListener("resize", updateHeight);
      vv?.removeEventListener("resize", updateHeight);
    };
  }, [open]);

  return height;
};
