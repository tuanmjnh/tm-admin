import { AdminEntityDetailPage } from '@/components/admin/detail/AdminEntityDetailPage';

interface PostDetailRouteProps {
  params: Promise<{ id: string }>;
}

export default async function PostDetailRoute({ params }: PostDetailRouteProps) {
  const { id } = await params;
  return <AdminEntityDetailPage entityType="post" id={id} />;
}
