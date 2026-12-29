import type { Metadata } from 'next';
import { LegalDocumentView } from '@/components/legal/LegalDocumentView';
import { loadLegalDocumentAsync } from '@/lib/legalDocs.server';
import { getTenantBranding } from '@/lib/tenantBranding.server';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const { brand } = getTenantBranding();
  const doc = await loadLegalDocumentAsync('privacy-policy');
  return {
    title: doc.seo?.en.title || `Privacy Policy — ${brand.name}`,
    description:
      doc.seo?.en.description ||
      `Privacy Policy and Google OAuth data usage disclosure for ${brand.name}.`,
  };
}

export default async function PrivacyPage() {
  const doc = await loadLegalDocumentAsync('privacy-policy');
  return <LegalDocumentView doc={doc} />;
}
