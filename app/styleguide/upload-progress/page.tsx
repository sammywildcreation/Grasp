import { UploadProgressHarness } from "@/components/UploadProgressHarness";

export const metadata = { title: "Upload progress — style guide" };

/** The upload screen's three bar states, and the hook the browser check drives. Closed on a deployed site with the rest of /styleguide. */
export default function UploadProgressGuide() {
  return <UploadProgressHarness />;
}
