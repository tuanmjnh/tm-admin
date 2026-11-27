import type { Metadata } from 'next';
import { SupplierPortal } from '@/components/portal/SupplierPortal';

export const metadata: Metadata = {
  title: 'Cổng Nhà Cung Cấp · TM-Admin',
  description:
    'Tra cứu tiến độ phiếu đặt hàng nhập kho và gửi thông báo giao hàng hoặc báo giá cung ứng.',
};

export default function SupplierPortalPage() {
  return <SupplierPortal />;
}
