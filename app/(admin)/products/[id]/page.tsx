import { AdminEntityDetailPage } from '@/components/admin/detail/AdminEntityDetailPage';

interface ProductDetailRouteProps {
  params: Promise<{ id: string }>;
}

export default async function ProductDetailRoute({ params }: ProductDetailRouteProps) {
  const { id } = await params;
  return <AdminEntityDetailPage entityType="product" id={id} />;
}
