import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { compressImage } from "@/lib/image-utils";
import { slugify, isValidSlug, isReservedSlug } from "@/lib/slug";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2, Upload } from "lucide-react";

export const Route = createFileRoute("/_authenticated/profile")({
  component: ProfilePage,
});

const schema = z.object({
  full_name: z.string().trim().max(200).optional().or(z.literal("")),
  phone: z.string().trim().max(50).optional().or(z.literal("")),
  brand_name: z.string().trim().max(200).optional().or(z.literal("")),
  slug: z.string().trim().max(60).optional().or(z.literal("")),
});

type FormValues = z.infer<typeof schema>;

function ProfilePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const { register, handleSubmit, reset, watch, setValue } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { full_name: "", phone: "", brand_name: "", slug: "" },
  });

  const slugValue = watch("slug");
  const brandValue = watch("brand_name");
  const nameValue = watch("full_name");

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await (supabase.from("profiles" as never) as any)
        .select("full_name,phone,brand_name,logo_url,slug")
        .eq("id", user.id)
        .maybeSingle();
      if (data) {
        reset({
          full_name: data.full_name ?? "",
          phone: data.phone ?? "",
          brand_name: data.brand_name ?? "",
          slug: data.slug ?? "",
        });
        setLogoUrl(data.logo_url ?? null);
      }
      setLoading(false);
    })();
  }, [user, reset]);

  const handleLogo = (f: File | null) => {
    setLogoFile(f);
    setLogoPreview(f ? URL.createObjectURL(f) : null);
  };

  const onSubmit = async (values: FormValues) => {
    if (!user) return;

    // Determine final slug
    let finalSlug = (values.slug || "").trim().toLowerCase();
    if (!finalSlug) {
      const base = values.brand_name || values.full_name || "";
      finalSlug = slugify(base);
    }

    if (finalSlug) {
      if (!isValidSlug(finalSlug)) {
        toast.error("Slug can only contain lowercase letters, numbers, and hyphens.");
        return;
      }
      if (isReservedSlug(finalSlug)) {
        toast.error(`"${finalSlug}" is a reserved word. Please choose another.`);
        return;
      }
      // Uniqueness check
      const { data: existing } = await (supabase.from("profiles" as never) as any)
        .select("id")
        .eq("slug", finalSlug)
        .neq("id", user.id)
        .maybeSingle();
      if (existing) {
        toast.error("This URL is already taken. Please choose another.");
        return;
      }
    }

    setSaving(true);
    try {
      let newLogoUrl = logoUrl;
      if (logoFile) {
        const blob = await compressImage(logoFile, 800, 0.85);
        const path = `${user.id}/logo/${crypto.randomUUID()}.jpg`;
        const { error: upErr } = await supabase.storage.from("listing-photos").upload(path, blob, {
          contentType: "image/jpeg", cacheControl: "3600",
        });
        if (upErr) throw upErr;
        newLogoUrl = supabase.storage.from("listing-photos").getPublicUrl(path).data.publicUrl;
      }

      const { error } = await (supabase.from("profiles" as never) as any).upsert({
        id: user.id,
        full_name: values.full_name || null,
        phone: values.phone || null,
        brand_name: values.brand_name || null,
        logo_url: newLogoUrl,
        slug: finalSlug || null,
      });
      if (error) throw error;
      toast.success("Profile saved");
      navigate({ to: "/dashboard" });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="px-5 py-10"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;

  const previewSlug = slugValue || slugify(brandValue || nameValue || "");

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="pb-32">
      <div className="px-5 pt-8 pb-6">
        <h1 className="text-3xl font-semibold tracking-tight">My Profile</h1>
        <p className="text-sm text-muted-foreground mt-1">Branding and contact details.</p>
      </div>

      <div className="px-5 space-y-6">
        <div className="flex items-center gap-4">
          <div className="h-20 w-20 rounded-full bg-secondary overflow-hidden flex items-center justify-center">
            {logoPreview || logoUrl ? (
              <img src={logoPreview ?? logoUrl!} alt="" className="h-full w-full object-cover" />
            ) : (
              <Upload className="h-5 w-5 text-muted-foreground" />
            )}
          </div>
          <div>
            <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()} className="rounded-xl">
              {logoUrl || logoPreview ? "Change logo" : "Upload logo"}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleLogo(e.target.files?.[0] ?? null)}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label>Email</Label>
          <Input value={user?.email ?? ""} disabled className="h-12" />
        </div>
        <div className="space-y-2">
          <Label>Full name</Label>
          <Input {...register("full_name")} className="h-12" />
        </div>
        <div className="space-y-2">
          <Label>Brand name</Label>
          <Input {...register("brand_name")} className="h-12" />
        </div>
        <div className="space-y-2">
          <Label>Phone</Label>
          <Input {...register("phone")} type="tel" className="h-12" />
        </div>

        <div className="space-y-2">
          <Label>Public URL</Label>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">/</span>
            <Input
              {...register("slug")}
              placeholder={slugify(brandValue || nameValue || "") || "your-name"}
              className="h-12"
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v) setValue("slug", slugify(v));
              }}
            />
          </div>
          {previewSlug && (
            <p className="text-xs text-muted-foreground">
              Your page: <span className="text-foreground">/{previewSlug}</span>
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Lowercase letters, numbers, and hyphens only. Leave blank to auto-generate.
          </p>
        </div>
      </div>

      <div className="fixed bottom-0 inset-x-0 bg-background/95 backdrop-blur border-t border-hairline safe-bottom px-5 pt-3">
        <div className="mx-auto max-w-2xl">
          <Button type="submit" disabled={saving} className="w-full h-12 rounded-xl text-base">
            {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>
    </form>
  );
}
