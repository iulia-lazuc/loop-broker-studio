import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ListingForm, type ExistingListing } from "@/components/ListingForm";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger
} from "@/components/ui/alert-dialog";
import { Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth-context";

export const Route = createFileRoute("/_authenticated/listings/$id/edit")({
  component: EditListing,
});

function EditListing() {
  const { id } = Route.useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [deleting, setDeleting] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ["listing", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("listings")
        .select("id,title,reference_id,price,currency,location,description,photo_urls,status,show_contact_cta")
        .eq("id", id)
        .single();
      if (error) throw error;
      return data as ExistingListing;
    },
  });

  const handleDelete = async () => {
    if (!user || !data) return;
    setDeleting(true);
    try {
      // delete storage folder
      const folder = `${user.id}/${id}`;
      const { data: files } = await supabase.storage.from("listing-photos").list(folder);
      if (files && files.length) {
        await supabase.storage.from("listing-photos").remove(files.map((f) => `${folder}/${f.name}`));
      }
      const { error } = await supabase.from("listings").delete().eq("id", id);
      if (error) throw error;
      toast.success("Listing deleted");
      qc.invalidateQueries({ queryKey: ["my-listings"] });
      navigate({ to: "/dashboard" });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDeleting(false);
    }
  };

  if (isLoading) return <div className="px-5 py-10"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;
  if (error || !data) return <div className="px-5 py-10 text-sm text-destructive">Couldn't load listing.</div>;

  return (
    <>
      <ListingForm existing={data} />
      <div className="px-5 pb-40 -mt-24">
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" className="w-full h-12 text-destructive hover:text-destructive hover:bg-destructive/5">
              <Trash2 className="h-4 w-4 mr-2" /> Delete listing
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this listing?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently remove the listing and its photos. This cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={handleDelete} disabled={deleting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                {deleting ? "Deleting…" : "Delete"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </>
  );
}
