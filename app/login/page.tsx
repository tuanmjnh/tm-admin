import type { Metadata } from 'next';
import { LoginView } from '@/components/auth/LoginView';

export const metadata: Metadata = {
  title: 'Đăng nhập · TM-Admin',
  description:
    'Đăng nhập tài khoản Quản trị, Khách hàng hoặc Nhà cung cấp để truy cập không gian làm việc phù hợp.',
};

export default function LoginPage() {
  return <LoginView />;
}
