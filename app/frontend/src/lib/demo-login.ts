// Referenced literally so Next.js inlines both values into the client bundle at build time.
export function isDemoLoginVisible(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_DEMO_LOGIN === "enabled";
}
