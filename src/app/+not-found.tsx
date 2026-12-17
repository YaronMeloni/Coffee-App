import { Redirect, usePathname } from "expo-router";

import { strayPathTarget } from "@/lib/stray-path";

/** A link that matches no screen (usually a typo or a stray character) opens the closest real page instead of an error. */
export default function NotFound() {
  const pathname = usePathname();
  return <Redirect href={strayPathTarget(pathname)} />;
}
