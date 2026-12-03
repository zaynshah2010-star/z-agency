import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <div className="text-center">
        <p className="type-display text-[56px] text-brass">404</p>
        <h1 className="mt-2 text-lg font-medium text-chalk">We couldn't find that page</h1>
        <p className="mt-2 text-sm text-mute">Check the link, or head back to the start.</p>
        <ButtonLink href="/" variant="secondary" className="mt-6">
          Go home
        </ButtonLink>
      </div>
    </main>
  );
}
