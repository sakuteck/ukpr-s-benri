import { ToolType } from '../types';
import {
  buildStructuredDataJson,
  DEFAULT_SITE_ORIGIN,
  TOOL_ROUTES,
  ToolRouteEntry,
} from './seoRoutesData';

export type { ToolRouteEntry };

const ROUTE_BY_TOOL = new Map<ToolType, ToolRouteEntry>();
const TOOL_BY_PATH = new Map<string, ToolType>();

for (const entry of TOOL_ROUTES) {
  const toolEnum = entry.id as ToolType;
  ROUTE_BY_TOOL.set(toolEnum, entry);
  TOOL_BY_PATH.set(entry.path, toolEnum);
}

export function normalizePathname(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  const cleaned = pathname.replace(/\/index\.html$/i, '').replace(/\/+$/, '');
  return cleaned || '/';
}

export function getToolPath(tool: ToolType): string {
  return ROUTE_BY_TOOL.get(tool)?.path ?? '/';
}

export function getToolByPath(pathname: string): ToolType | null {
  const normalized = normalizePathname(pathname);
  return TOOL_BY_PATH.get(normalized) ?? null;
}

export function getToolSeoMeta(tool: ToolType): ToolRouteEntry {
  return ROUTE_BY_TOOL.get(tool) ?? TOOL_ROUTES[0];
}

function upsertMetaTag(
  selectorAttr: 'name' | 'property',
  attrValue: string,
  content: string
) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${selectorAttr}="${attrValue}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(selectorAttr, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(href: string) {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function syncDocumentSeo(tool: ToolType): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const meta = getToolSeoMeta(tool);
  const origin = window.location.origin || DEFAULT_SITE_ORIGIN;
  const canonicalUrl = `${origin.replace(/\/+$/, '')}${meta.path}`;

  document.title = meta.title;
  upsertMetaTag('name', 'description', meta.description);
  upsertMetaTag('property', 'og:title', meta.title);
  upsertMetaTag('property', 'og:description', meta.description);
  upsertMetaTag('property', 'og:url', canonicalUrl);
  upsertMetaTag('name', 'twitter:title', meta.title);
  upsertMetaTag('name', 'twitter:description', meta.description);
  upsertCanonicalLink(canonicalUrl);

  let script = document.getElementById('tool-jsonld') as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = 'tool-jsonld';
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = buildStructuredDataJson(meta, origin);
}
