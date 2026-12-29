import type { Metadata } from 'next';
import { LegalDocumentView } from '@/components/legal/LegalDocumentView';
import { loadLegalDocumentAsync } from '@/lib/legalDocs.server';
import { getTenantBranding } from '@/lib/tenantBranding.server';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const { brand } = getTenantBranding();
  const doc = await loadLegalDocumentAsync('terms-of-service');
  return {
    title: doc.seo?.en.title || `Terms of Service — ${brand.name}`,
    description: doc.seo?.en.description || `Terms of Service for ${brand.name}.`,
  };
}

export default async function TermsPage() {
  const doc = await loadLegalDocumentAsync('terms-of-service');
  return <LegalDocumentView doc={doc} />;
}
