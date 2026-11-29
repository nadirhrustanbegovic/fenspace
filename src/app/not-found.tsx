import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main
      id="main-content"
      className="flex min-h-[70dvh] flex-col items-center justify-center gap-4 px-4 text-center"
    >
      <Logo />
      <h1 className="text-2xl font-semibold tracking-tight text-brand-navy">Page not found</h1>
      <p className="max-w-md text-muted-foreground">
        The page you&apos;re looking for doesn&apos;t exist or may have moved.
      </p>
      <Button asChild size="lg">
        <Link href="/">Go to the home page</Link>
      </Button>
    </main>
  );
}
