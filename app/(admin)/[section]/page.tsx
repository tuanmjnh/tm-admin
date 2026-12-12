import { notFound, redirect } from 'next/navigation';
import {
  ADMIN_TAB_TO_PATH,
  getTabFromSlug,
  PATH_ALIAS_REDIRECTS,
} from '@/lib/adminRoutes';

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.values(ADMIN_TAB_TO_PATH)
    .filter((path) => path !== '/' && !path.slice(1).includes('/'))
    .map((path) => ({ section: path.slice(1) }));
}

interface AdminSectionPageProps {
  params: Promise<{ section: string }>;
}

export default async function AdminSectionPage({ params }: AdminSectionPageProps) {
  const { section } = await params;
  const slug = section.trim().toLowerCase();
  const aliasTarget = PATH_ALIAS_REDIRECTS[`/${slug}`];
  if (aliasTarget) {
    redirect(aliasTarget);
  }
  if (!getTabFromSlug(slug)) {
    notFound();
  }
  return null;
}
