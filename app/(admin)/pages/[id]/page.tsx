import { AdminEntityDetailPage } from '@/components/admin/detail/AdminEntityDetailPage';

interface PageDetailRouteProps {
  params: Promise<{ id: string }>;
}

export default async function StaticPageDetailRoute({ params }: PageDetailRouteProps) {
  const { id } = await params;
  return <AdminEntityDetailPage entityType="page" id={id} />;
}
