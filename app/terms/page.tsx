import type { Metadata } from 'next';
import { LegalDocumentView } from '@/components/legal/LegalDocumentView';
import { loadLegalDocument } from '@/lib/legalDocs.server';
import { getTenantBranding } from '@/lib/tenantBranding.server';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const { brand } = getTenantBranding();
  return {
    title: `Terms of Service — ${brand.name}`,
    description: `Terms of Service for ${brand.name}.`,
  };
}

export default function TermsPage() {
  const doc = loadLegalDocument('terms-of-service');
  return <LegalDocumentView doc={doc} />;
}
