import type { Metadata } from 'next';
import { LegalDocumentView } from '@/components/legal/LegalDocumentView';
import { loadLegalDocument } from '@/lib/legalDocs.server';
import { getTenantBranding } from '@/lib/tenantBranding.server';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const { brand } = getTenantBranding();
  return {
    title: `Privacy Policy — ${brand.name}`,
    description: `Privacy Policy and Google OAuth data usage disclosure for ${brand.name}.`,
  };
}

export default function PrivacyPage() {
  const doc = loadLegalDocument('privacy-policy');
  return <LegalDocumentView doc={doc} />;
}
