import type { Metadata } from 'next';
import { CustomerPortal } from '@/components/portal/CustomerPortal';

export const metadata: Metadata = {
  title: 'Cổng Khách Hàng · TM-Admin',
  description:
    'Tra cứu tiến độ đơn hàng trực tuyến và gửi yêu cầu báo giá đại lý, hỗ trợ bảo hành.',
};

export default function CustomerPortalPage() {
  return <CustomerPortal />;
}
