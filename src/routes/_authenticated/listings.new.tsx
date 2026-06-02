import { createFileRoute } from "@tanstack/react-router";
import { ListingForm } from "@/components/ListingForm";

export const Route = createFileRoute("/_authenticated/listings/new")({
  component: NewListing,
});

function NewListing() {
  return <ListingForm />;
}
