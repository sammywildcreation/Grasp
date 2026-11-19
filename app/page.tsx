import { redirect } from "next/navigation";

/**
 * `/` has no screen. The proxy sends a signed-in visitor to Home and everyone
 * else to sign-in before this renders; this is the same answer for the one
 * case where the proxy did not run, so the root can never be a blank or 404.
 */
export default function Root() {
  redirect("/login");
}
