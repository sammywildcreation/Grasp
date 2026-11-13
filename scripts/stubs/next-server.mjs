// Stands in for `next/cache` and `next/headers` in component tests: they resolve, and calling them is a test bug.
const refuse = (name) => () => { throw new Error(`${name} is not available in a component test`); };
export const revalidatePath = refuse("revalidatePath");
export const revalidateTag = refuse("revalidateTag");
export const cookies = refuse("cookies");
export const headers = refuse("headers");
export const useRouter = refuse("useRouter");
export const usePathname = refuse("usePathname");
export const useSearchParams = refuse("useSearchParams");
export const redirect = refuse("redirect");
export const notFound = refuse("notFound");
