import { SampleHarness } from "@/components/SampleHarness";

export const metadata = { title: "Sample offer — style guide" };

/** The first-run sample offer, and the hook the browser check drives. Closed on a deployed site with the rest of /styleguide. */
export default function SampleGuide() {
  return <SampleHarness />;
}
