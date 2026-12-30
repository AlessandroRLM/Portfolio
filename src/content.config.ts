import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const flagshipStepSchema = z.object({
  label: z.string().min(1),
  heading: z.string().min(1),
  body: z.string().min(1),
});

const cloudLayerSchema = z.object({
  name: z.string().min(1),
  tech: z.string().min(1),
  detail: z.string().min(1),
});

const shardSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  detail: z.string().min(1),
});

const workTileSchema = z.object({
  id: z.string().min(1),
  layout: z.enum(["lead", "adrs", "switchhosts", "cloud", "secondary"]),
  dotted: z.boolean().default(false),
  meta: z.string().min(1),
  badge: z.string().min(1),
  statPrimary: z.string().optional(),
  statSeparator: z.string().optional(),
  statSecondary: z.string().optional(),
  title: z.string().min(1),
  description: z.string().min(1),
  footerLeft: z.string().min(1),
  footerRight: z.string().optional(),
  repoUrl: z.string().url().optional(),
  repoLabel: z.string().optional(),
});

const scopeCardSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
});

const stackRowSchema = z.object({
  category: z.string().min(1),
  items: z.string().min(1),
});

const experienceBulletSchema = z.object({
  lead: z.string().min(1),
  body: z.string().min(1),
});

const experienceEntrySchema = z.object({
  role: z.string().min(1),
  organization: z.string().min(1),
  period: z.string().min(1),
  location: z.string().min(1),
  highlights: z.array(experienceBulletSchema).min(1),
});

const channelSchema = z.object({
  label: z.string().min(1),
  value: z.string().min(1),
  href: z.string().min(1),
  external: z.boolean().default(false),
});

export const portfolioSchema = z.object({
  locale: z.enum(["es", "en"]),
  ogLocale: z.string().min(1),
  ogLocaleAlternate: z.string().min(1),
  canonicalUrl: z.string().url(),
  alternateUrl: z.string().url(),
  alternatePath: z.string().min(1),
  alternateLangLabel: z.string().min(1),
  alternateLangName: z.string().min(1),
  alternateLangAria: z.string().min(1),
  resumePath: z.string().min(1),
  resumeLabel: z.string().min(1),
  resumeDownloadLabel: z.string().min(1),
  seo: z.object({
    title: z.string().min(1),
    description: z.string().min(1),
    ogTitle: z.string().min(1),
    ogDescription: z.string().min(1),
    ogImageAlt: z.string().min(1),
    twitterDescription: z.string().min(1),
    jobTitle: z.string().min(1),
  }),
  a11y: z.object({
    skipToContent: z.string().min(1),
    primaryNav: z.string().min(1),
    openMenu: z.string().min(1),
    switchTheme: z.string().min(1),
    vaultCanvasLabel: z.string().min(1),
  }),
  nav: z.object({
    brand: z.string().min(1),
    work: z.string().min(1),
    focus: z.string().min(1),
    experience: z.string().min(1),
    contact: z.string().min(1),
    themeDefaultLabel: z.string().min(1),
    anchors: z.object({
      top: z.string().min(1),
      work: z.string().min(1),
      focus: z.string().min(1),
      experience: z.string().min(1),
      contact: z.string().min(1),
    }),
  }),
  hero: z.object({
    title: z.string().min(1),
    subtitle: z.string().min(1),
    primaryCta: z.string().min(1),
    meta: z.array(z.string().min(1)).min(1),
    inspectOpenLabel: z.string().min(1),
    inspectCloseLabel: z.string().min(1),
    inspectHint: z.string().min(1),
  }),
  shards: z.array(shardSchema).min(1),
  flagship: z.object({
    title: z.string().min(1),
    summary: z.string().min(1),
    organization: z.string().min(1),
    scopeLabel: z.string().min(1),
    metricBefore: z.string().min(1),
    metricAfter: z.string().min(1),
    metricNote: z.string().min(1),
    steps: z.array(flagshipStepSchema).min(1),
    stack: z.string().min(1),
    period: z.string().min(1),
  }),
  cloudShowcase: z.object({
    title: z.string().min(1),
    summary: z.string().min(1),
    statusLabel: z.string().min(1),
    repoUrl: z.string().url(),
    repoLabel: z.string().min(1),
    layers: z.array(cloudLayerSchema).min(1),
    disclosure: z.string().min(1),
  }),
  work: z.object({
    title: z.string().min(1),
    summary: z.string().min(1),
    items: z.array(workTileSchema).min(1),
  }),
  scope: z.object({
    title: z.string().min(1),
    summary: z.string().min(1),
    tracks: z.array(scopeCardSchema).min(1),
    stack: z.array(stackRowSchema).min(1),
  }),
  experience: z.object({
    title: z.string().min(1),
    summary: z.string().min(1),
    entries: z.array(experienceEntrySchema).min(1),
  }),
  contact: z.object({
    title: z.string().min(1),
    summary: z.string().min(1),
    intro: z.string().min(1),
    channels: z.array(channelSchema).min(1),
    form: z.object({
      nameLabel: z.string().min(1),
      namePlaceholder: z.string().min(1),
      emailLabel: z.string().min(1),
      emailPlaceholder: z.string().min(1),
      companyLabel: z.string().min(1),
      companyPlaceholder: z.string().min(1),
      phoneLabel: z.string().min(1),
      phonePlaceholder: z.string().min(1),
      messageLabel: z.string().min(1),
      messagePlaceholder: z.string().min(1),
      submitLabel: z.string().min(1),
    }),
  }),
  footer: z.object({
    signature: z.string().min(1),
    resumeLabel: z.string().min(1),
  }),
});

const portfolio = defineCollection({
  loader: glob({ pattern: "*.json", base: "./src/content/portfolio" }),
  schema: portfolioSchema,
});

export const collections = { portfolio };
