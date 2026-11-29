import { redirect } from 'next/navigation';
import { getPathForTab, isValidNavTab } from '@/lib/adminRoutes';

interface AdminHomePageProps {
  searchParams: Promise<{ tab?: string | string[] }>;
}

export default async function AdminHomePage({ searchParams }: AdminHomePageProps) {
  const params = await searchParams;
  const rawTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  if (rawTab && isValidNavTab(rawTab) && rawTab !== 'dashboard') {
    redirect(getPathForTab(rawTab));
  }
  return null;
}
