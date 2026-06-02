import { useState, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate, Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { compressImage } from "@/lib/image-utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { X, Upload, Loader2 } from "lucide-react";

const schema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  reference_id: z.string().trim().max(100).optional().or(z.literal("")),
  price: z.string().trim().optional().or(z.literal("")),
  currency: z.string().trim().min(1).max(8),
  location: z.string().trim().max(200).optional().or(z.literal("")),
  description: z.string().trim().max(5000).optional().or(z.literal("")),
});

export type ListingFormValues = z.infer<typeof schema>;

export type ExistingListing = {
  id: string;
  title: string;
  reference_id: string | null;
  price: number | null;
  currency: string | null;
  location: string | null;
  description: string | null;
  photo_urls: string[];
  status: string;
  show_contact_cta: boolean | null;
};

export function ListingForm({ existing }: { existing?: ExistingListing }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<string[]>(existing?.photo_urls ?? []);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [newPreviews, setNewPreviews] = useState<string[]>([]);
  const [status, setStatus] = useState<"active" | "inactive">((existing?.status as "active" | "inactive") ?? "active");
  const [showContactCta, setShowContactCta] = useState<boolean>(existing?.show_contact_cta ?? true);
  const [saving, setSaving] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<ListingFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: existing?.title ?? "",
      reference_id: existing?.reference_id ?? "",
      price: existing?.price?.toString() ?? "",
      currency: existing?.currency ?? "EUR",
      location: existing?.location ?? "",
      description: existing?.description ?? "",
    },
  });

  const handleFiles = (files: FileList | null) => {
    if (!files) return;
    const arr = Array.from(files);
    setNewFiles((prev) => [...prev, ...arr]);
    setNewPreviews((prev) => [...prev, ...arr.map((f) => URL.createObjectURL(f))]);
  };

  const removeExisting = (url: string) => setPhotos((p) => p.filter((u) => u !== url));
  const removeNew = (idx: number) => {
    setNewFiles((f) => f.filter((_, i) => i !== idx));
    setNewPreviews((p) => p.filter((_, i) => i !== idx));
  };

  const uploadPhotos = async (listingId: string): Promise<string[]> => {
    const urls: string[] = [];
    for (const file of newFiles) {
      const blob = await compressImage(file);
      const ext = "jpg";
      const path = `${user!.id}/${listingId}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("listing-photos").upload(path, blob, {
        contentType: "image/jpeg",
        cacheControl: "3600",
      });
      if (error) throw error;
      const { data } = supabase.storage.from("listing-photos").getPublicUrl(path);
      urls.push(data.publicUrl);
    }
    return urls;
  };

  const onSubmit = async (values: ListingFormValues) => {
    if (!user) return;
    setSaving(true);
    try {
      const payload = {
        title: values.title,
        reference_id: values.reference_id || null,
        price: values.price ? Number(values.price) : null,
        currency: values.currency || "EUR",
        location: values.location || null,
        description: values.description || null,
        status,
        show_contact_cta: showContactCta,
      };

      let listingId = existing?.id;
      if (!listingId) {
        const { data, error } = await supabase
          .from("listings")
          .insert({ ...payload, broker_id: user.id, photo_urls: [] })
          .select("id")
          .single();
        if (error) throw error;
        listingId = data.id;
      }

      const newUrls = await uploadPhotos(listingId!);
      const finalUrls = [...photos, ...newUrls];

      const { error: updErr } = await supabase
        .from("listings")
        .update({ ...payload, photo_urls: finalUrls })
        .eq("id", listingId!);
      if (updErr) throw updErr;

      // Clean up removed existing photos from storage
      if (existing) {
        const removed = existing.photo_urls.filter((u) => !photos.includes(u));
        const removedPaths = removed
          .map((u) => u.split("/listing-photos/")[1])
          .filter(Boolean);
        if (removedPaths.length) {
          await supabase.storage.from("listing-photos").remove(removedPaths);
        }
      }

      toast.success(existing ? "Listing updated" : "Listing created");
      navigate({ to: "/dashboard" });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="pb-32">
      <div className="px-5 pt-6 pb-4 flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">{existing ? "Edit listing" : "New listing"}</h1>
        <Link to="/dashboard" className="text-sm text-muted-foreground">Cancel</Link>
      </div>

      <div className="px-5 space-y-6">
        <Field label="Title" error={errors.title?.message}>
          <Input {...register("title")} className="h-12" placeholder="Sunny 2-bed apartment" />
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Reference">
            <Input {...register("reference_id")} className="h-12" placeholder="REF-001" />
          </Field>
          <Field label="Price">
            <div className="flex gap-2">
              <Input {...register("price")} type="number" inputMode="decimal" className="h-12 flex-1" placeholder="250000" />
              <Input {...register("currency")} className="h-12 w-20 uppercase" maxLength={8} />
            </div>
          </Field>
        </div>

        <Field label="Location">
          <Input {...register("location")} className="h-12" placeholder="Lisbon, Portugal" />
        </Field>

        <Field label="Description">
          <Textarea {...register("description")} rows={5} placeholder="Bright apartment with balcony…" />
        </Field>

        <div>
          <Label className="mb-3 block">Photos</Label>
          <div className="grid grid-cols-3 gap-2">
            {photos.map((url) => (
              <PhotoTile key={url} src={url} onRemove={() => removeExisting(url)} />
            ))}
            {newPreviews.map((src, i) => (
              <PhotoTile key={src} src={src} onRemove={() => removeNew(i)} />
            ))}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="aspect-square rounded-lg border border-dashed border-hairline flex flex-col items-center justify-center text-muted-foreground hover:bg-secondary/50 transition-colors"
            >
              <Upload className="h-5 w-5 mb-1" />
              <span className="text-xs">Add</span>
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }}
          />
        </div>

        <div className="border-t border-b border-hairline divide-y divide-hairline">
          <div className="flex items-center justify-between py-3">
            <div>
              <Label className="text-base">Active</Label>
              <p className="text-xs text-muted-foreground mt-0.5">Visible on your public page</p>
            </div>
            <Switch checked={status === "active"} onCheckedChange={(v) => setStatus(v ? "active" : "inactive")} />
          </div>
          <div className="flex items-center justify-between py-3">
            <div className="pr-4">
              <Label className="text-base">Show contact options</Label>
              <p className="text-xs text-muted-foreground mt-0.5">If off, this listing shows no contact buttons.</p>
            </div>
            <Switch checked={showContactCta} onCheckedChange={setShowContactCta} />
          </div>
        </div>
      </div>

      <div className="fixed bottom-0 inset-x-0 bg-background/95 backdrop-blur border-t border-hairline safe-bottom px-5 pt-3">
        <div className="mx-auto max-w-2xl">
          <Button type="submit" disabled={saving} className="w-full h-12 rounded-xl text-base">
            {saving ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving…</> : "Save"}
          </Button>
        </div>
      </div>
    </form>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

function PhotoTile({ src, onRemove }: { src: string; onRemove: () => void }) {
  return (
    <div className="relative aspect-square rounded-lg overflow-hidden bg-secondary">
      <img src={src} alt="" className="h-full w-full object-cover" />
      <button
        type="button"
        onClick={onRemove}
        className="absolute top-1 right-1 h-6 w-6 rounded-full bg-black/70 text-white flex items-center justify-center"
        aria-label="Remove photo"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
