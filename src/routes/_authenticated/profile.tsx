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
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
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
  bio: z.string().trim().max(1000).optional().or(z.literal("")),
  public_email: z.string().trim().max(200).optional().or(z.literal("")),
  instagram_url: z.string().trim().max(300).optional().or(z.literal("")),
  facebook_url: z.string().trim().max(300).optional().or(z.literal("")),
  tiktok_url: z.string().trim().max(300).optional().or(z.literal("")),
  linkedin_url: z.string().trim().max(300).optional().or(z.literal("")),
  website_url: z.string().trim().max(300).optional().or(z.literal("")),
});

type FormValues = z.infer<typeof schema>;

function ProfilePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [enableWhatsapp, setEnableWhatsapp] = useState(true);
  const [enableCall, setEnableCall] = useState(true);
  const [enableAppointment, setEnableAppointment] = useState(true);

  const { register, handleSubmit, reset, watch, setValue } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      full_name: "", phone: "", brand_name: "", slug: "", bio: "", public_email: "",
      instagram_url: "", facebook_url: "", tiktok_url: "", linkedin_url: "", website_url: "",
    },
  });

  const slugValue = watch("slug");
  const brandValue = watch("brand_name");
  const nameValue = watch("full_name");

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await (supabase.from("profiles" as never) as any)
        .select("*")
        .eq("id", user.id)
        .maybeSingle();
      if (data) {
        reset({
          full_name: data.full_name ?? "",
          phone: data.phone ?? "",
          brand_name: data.brand_name ?? "",
          slug: data.slug ?? "",
          bio: data.bio ?? "",
          public_email: data.public_email ?? "",
          instagram_url: data.instagram_url ?? "",
          facebook_url: data.facebook_url ?? "",
          tiktok_url: data.tiktok_url ?? "",
          linkedin_url: data.linkedin_url ?? "",
          website_url: data.website_url ?? "",
        });
        setLogoUrl(data.logo_url ?? null);
        setAvatarUrl(data.avatar_url ?? null);
        setEnableWhatsapp(data.enable_whatsapp ?? true);
        setEnableCall(data.enable_call ?? true);
        setEnableAppointment(data.enable_appointment ?? true);
      }
      setLoading(false);
    })();
  }, [user, reset]);

  const handleLogo = (f: File | null) => {
    setLogoFile(f);
    setLogoPreview(f ? URL.createObjectURL(f) : null);
  };
  const handleAvatar = (f: File | null) => {
    setAvatarFile(f);
    setAvatarPreview(f ? URL.createObjectURL(f) : null);
  };

  const uploadImage = async (file: File, folder: string) => {
    const blob = await compressImage(file, 800, 0.85);
    const path = `${user!.id}/${folder}/${crypto.randomUUID()}.jpg`;
    const { error: upErr } = await supabase.storage.from("listing-photos").upload(path, blob, {
      contentType: "image/jpeg", cacheControl: "3600",
    });
    if (upErr) throw upErr;
    return supabase.storage.from("listing-photos").getPublicUrl(path).data.publicUrl;
  };

  const onSubmit = async (values: FormValues) => {
    if (!user) return;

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
      let newAvatarUrl = avatarUrl;
      if (logoFile) newLogoUrl = await uploadImage(logoFile, "logo");
      if (avatarFile) newAvatarUrl = await uploadImage(avatarFile, "avatar");

      const { error } = await (supabase.from("profiles" as never) as any).upsert({
        id: user.id,
        full_name: values.full_name || null,
        phone: values.phone || null,
        brand_name: values.brand_name || null,
        logo_url: newLogoUrl,
        avatar_url: newAvatarUrl,
        slug: finalSlug || null,
        bio: values.bio || null,
        public_email: values.public_email || null,
        instagram_url: values.instagram_url || null,
        facebook_url: values.facebook_url || null,
        tiktok_url: values.tiktok_url || null,
        linkedin_url: values.linkedin_url || null,
        website_url: values.website_url || null,
        enable_whatsapp: enableWhatsapp,
        enable_call: enableCall,
        enable_appointment: enableAppointment,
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
        <p className="text-sm text-muted-foreground mt-1">Branding, contact, and your public page.</p>
      </div>

      <div className="px-5 space-y-8 mx-auto max-w-2xl">
        {/* Avatar */}
        <div className="flex items-center gap-4">
          <div className="h-20 w-20 rounded-full bg-secondary overflow-hidden flex items-center justify-center">
            {avatarPreview || avatarUrl ? (
              <img src={avatarPreview ?? avatarUrl!} alt="" className="h-full w-full object-cover" />
            ) : (
              <Upload className="h-5 w-5 text-muted-foreground" />
            )}
          </div>
          <div>
            <p className="text-sm font-medium">Profile photo</p>
            <Button type="button" variant="outline" size="sm" onClick={() => avatarInputRef.current?.click()} className="rounded-xl mt-2">
              {avatarUrl || avatarPreview ? "Change photo" : "Upload photo"}
            </Button>
            <input ref={avatarInputRef} type="file" accept="image/*" className="hidden"
              onChange={(e) => handleAvatar(e.target.files?.[0] ?? null)} />
          </div>
        </div>

        {/* Logo */}
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 rounded-xl bg-secondary overflow-hidden flex items-center justify-center">
            {logoPreview || logoUrl ? (
              <img src={logoPreview ?? logoUrl!} alt="" className="h-full w-full object-cover" />
            ) : (
              <Upload className="h-4 w-4 text-muted-foreground" />
            )}
          </div>
          <div>
            <p className="text-sm font-medium">Brand logo</p>
            <Button type="button" variant="outline" size="sm" onClick={() => logoInputRef.current?.click()} className="rounded-xl mt-2">
              {logoUrl || logoPreview ? "Change logo" : "Upload logo"}
            </Button>
            <input ref={logoInputRef} type="file" accept="image/*" className="hidden"
              onChange={(e) => handleLogo(e.target.files?.[0] ?? null)} />
          </div>
        </div>

        <div className="space-y-2">
          <Label>Account email</Label>
          <Input value={user?.email ?? ""} disabled className="h-12" />
          <p className="text-xs text-muted-foreground">Used for login. Not shown publicly.</p>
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
          <Label>About</Label>
          <Textarea {...register("bio")} rows={4} placeholder="A short paragraph about who you are and what you do." />
        </div>

        <div className="pt-2">
          <h2 className="text-sm font-medium mb-3">Public contact</h2>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Phone (international, no +)</Label>
              <Input {...register("phone")} type="tel" placeholder="40712345678" className="h-12" />
              <p className="text-xs text-muted-foreground">Used for WhatsApp and call buttons on your public page.</p>
            </div>
            <div className="space-y-2">
              <Label>Public email</Label>
              <Input {...register("public_email")} type="email" placeholder="hello@example.com" className="h-12" />
            </div>
          </div>
        </div>

        <div className="pt-2">
          <h2 className="text-sm font-medium mb-3">Social & web</h2>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Instagram URL</Label>
              <Input {...register("instagram_url")} placeholder="https://instagram.com/…" className="h-12" />
            </div>
            <div className="space-y-2">
              <Label>Facebook URL</Label>
              <Input {...register("facebook_url")} placeholder="https://facebook.com/…" className="h-12" />
            </div>
            <div className="space-y-2">
              <Label>TikTok URL</Label>
              <Input {...register("tiktok_url")} placeholder="https://tiktok.com/@…" className="h-12" />
            </div>
            <div className="space-y-2">
              <Label>LinkedIn URL</Label>
              <Input {...register("linkedin_url")} placeholder="https://linkedin.com/in/…" className="h-12" />
            </div>
            <div className="space-y-2">
              <Label>Website URL</Label>
              <Input {...register("website_url")} placeholder="https://…" className="h-12" />
            </div>
          </div>
        </div>

        <div className="pt-2">
          <h2 className="text-sm font-medium mb-1">Contact methods</h2>
          <p className="text-xs text-muted-foreground mb-3">Which contact options appear on your public landing page.</p>
          <div className="divide-y divide-hairline border-t border-b border-hairline">
            <ToggleRow
              label="WhatsApp"
              hint="Opens a WhatsApp chat with you."
              checked={enableWhatsapp}
              onChange={setEnableWhatsapp}
            />
            <ToggleRow
              label="Call"
              hint="One-tap dial to your phone number."
              checked={enableCall}
              onChange={setEnableCall}
            />
            <ToggleRow
              label="Appointment (callback request)"
              hint="Visitor leaves name, phone and a preferred time window — you call back."
              checked={enableAppointment}
              onChange={setEnableAppointment}
            />
          </div>
        </div>


        <div className="space-y-2 pt-2">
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

function ToggleRow({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between py-3">
      <div className="pr-4">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

