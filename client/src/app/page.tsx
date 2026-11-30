import { HomeView } from "./_components/HomeView";

/* Route: / — redirects to the first repo's PR list (or onboarding). Thin route
   entry; the view lives in _components/HomeView. */
export default function HomePage() {
  return <HomeView />;
}
