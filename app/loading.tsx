import { AppLoadingScreen } from '@/components/tm-ui/AppLoadingScreen';

export default function Loading() {
  return (
    <div className="min-h-screen w-full">
      <AppLoadingScreen variant="splash" phase="bundle" />
    </div>
  );
}
