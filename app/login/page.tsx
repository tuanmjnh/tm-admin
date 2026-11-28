import type { Metadata } from 'next';
import { LoginView } from '@/components/auth/LoginView';

export const metadata: Metadata = {
  title: 'Đăng nhập quản trị · TM-Admin',
  description:
    'Đăng nhập tài khoản quản trị để truy cập không gian điều hành TM-Admin.',
};

export default function LoginPage() {
  return <LoginView />;
}
