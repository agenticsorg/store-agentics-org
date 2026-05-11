import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import SEO from "@/components/SEO";

export default function NotFound() {
  return (
    <div className="container py-24 text-center">
      <SEO title="Not Found" noindex />
      <h1 className="font-heading text-6xl font-bold uppercase">404</h1>
      <p className="mt-2 text-muted-foreground">This page doesn't exist.</p>
      <Button asChild className="mt-6"><Link to="/">Back home</Link></Button>
    </div>
  );
}
