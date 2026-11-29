import printJS from 'print-js'
import { exportToCsv, exportToJson, exportToExcel } from '~~/shared/utils/helper'

export const useQuotationExport = () => {
  const { t } = useI18n()
  const { formatDate } = useDateTime()
  const { formatCurrency } = useCurrency()
  const toast = useToast()

  const exportSingleQuotation = async (quotation: any, format: 'excel' | 'csv' | 'json') => {
    if (!quotation) return
    const filename = `quotation_${quotation.code || 'data'}_${Date.now()}`

    if (format === 'json') {
      exportToJson(filename, quotation)
      toast.add({ title: t('quotations.export_success'), color: 'success' })
      return
    }

    if (format === 'csv') {
      const headers = [
        t('quotations.code'),
        t('quotations.created_at'),
        t('quotations.valid_until'),
        t('quotations.sku'),
        t('quotations.item'),
        t('common.quantity'),
        t('quotations.quoted_price'),
        t('common.total'),
        t('quotations.status')
      ]

      const rows = (quotation.items || []).map((item: any) => [
        quotation.code || '',
        formatDate(quotation.createdAt),
        quotation.validUntil ? formatDate(quotation.validUntil) : '',
        item.sku || '',
        item.itemName || '',
        item.quantity || 1,
        item.quotedPrice || 0,
        (item.quantity || 1) * (item.quotedPrice || 0),
        quotation.status || ''
      ])

      exportToCsv(filename, headers, rows)
      toast.add({ title: t('quotations.export_success'), color: 'success' })
      return
    }

    if (format === 'excel') {
      const columns = [
        { header: t('quotations.sku'), key: 'sku', width: 16 },
        { header: t('quotations.item'), key: 'itemName', width: 32 },
        { header: t('common.quantity'), key: 'quantity', width: 12 },
        { header: t('quotations.quoted_price'), key: 'quotedPrice', width: 18 },
        { header: t('common.total'), key: 'total', width: 20 },
        { header: t('quotations.note'), key: 'note', width: 25 }
      ]

      const rows = (quotation.items || []).map((item: any) => ({
        sku: item.sku || '',
        itemName: item.itemName || '',
        quantity: item.quantity || 1,
        quotedPrice: item.quotedPrice || 0,
        total: (item.quantity || 1) * (item.quotedPrice || 0),
        note: item.note || ''
      }))

      rows.push({
        sku: '',
        itemName: t('quotations.subtotal'),
        quantity: '',
        quotedPrice: '',
        total: quotation.itemsPrice || 0,
        note: ''
      })

      if (quotation.discountAmount) {
        rows.push({
          sku: '',
          itemName: t('quotations.discount'),
          quantity: '',
          quotedPrice: '',
          total: -quotation.discountAmount,
          note: ''
        })
      }

      if (quotation.shippingFee) {
        rows.push({
          sku: '',
          itemName: t('quotations.shipping_fee'),
          quantity: '',
          quotedPrice: '',
          total: quotation.shippingFee,
          note: ''
        })
      }

      rows.push({
        sku: '',
        itemName: t('quotations.total_amount'),
        quantity: '',
        quotedPrice: '',
        total: quotation.totalAmount || 0,
        note: ''
      })

      await exportToExcel(filename, [
        {
          name: quotation.code || 'Quotation',
          columns,
          rows
        }
      ])
      toast.add({ title: t('quotations.export_success'), color: 'success' })
    }
  }

  const exportBatchQuotations = async (quotationsList: any[], format: 'excel' | 'csv' | 'json') => {
    if (!quotationsList?.length) return
    const filename = `quotations_batch_${Date.now()}`

    if (format === 'json') {
      exportToJson(filename, quotationsList)
      toast.add({ title: t('quotations.export_success'), color: 'success' })
      return
    }

    if (format === 'csv') {
      const headers = [
        t('quotations.code'),
        t('quotations.customer'),
        t('quotations.created_at'),
        t('quotations.valid_until'),
        t('quotations.items_count'),
        t('quotations.total_amount'),
        t('quotations.status')
      ]

      const rows = quotationsList.map((q: any) => [
        q.code || '',
        q.customer?.fullName || q.customer?.name || q.shippingAddress?.fullName || '',
        formatDate(q.createdAt),
        q.validUntil ? formatDate(q.validUntil) : '',
        q.items?.length || 0,
        q.totalAmount || 0,
        q.status || ''
      ])

      exportToCsv(filename, headers, rows)
      toast.add({ title: t('quotations.export_success'), color: 'success' })
      return
    }

    if (format === 'excel') {
      const summaryColumns = [
        { header: t('quotations.code'), key: 'code', width: 18 },
        { header: t('quotations.customer'), key: 'customer', width: 26 },
        { header: t('quotations.created_at'), key: 'createdAt', width: 18 },
        { header: t('quotations.valid_until'), key: 'validUntil', width: 18 },
        { header: t('quotations.items_count'), key: 'itemsCount', width: 14 },
        { header: t('quotations.total_amount'), key: 'totalAmount', width: 20 },
        { header: t('quotations.status'), key: 'status', width: 16 }
      ]

      const summaryRows = quotationsList.map((q: any) => ({
        code: q.code || '',
        customer: q.customer?.fullName || q.customer?.name || q.shippingAddress?.fullName || '',
        createdAt: formatDate(q.createdAt),
        validUntil: q.validUntil ? formatDate(q.validUntil) : '',
        itemsCount: q.items?.length || 0,
        totalAmount: q.totalAmount || 0,
        status: q.status || ''
      }))

      const itemColumns = [
        { header: t('quotations.code'), key: 'code', width: 18 },
        { header: t('quotations.sku'), key: 'sku', width: 16 },
        { header: t('quotations.item'), key: 'itemName', width: 32 },
        { header: t('common.quantity'), key: 'quantity', width: 12 },
        { header: t('quotations.quoted_price'), key: 'quotedPrice', width: 18 },
        { header: t('common.total'), key: 'total', width: 20 }
      ]

      const itemRows: Record<string, any>[] = []
      for (const q of quotationsList) {
        for (const it of q.items || []) {
          itemRows.push({
            code: q.code || '',
            sku: it.sku || '',
            itemName: it.itemName || '',
            quantity: it.quantity || 1,
            quotedPrice: it.quotedPrice || 0,
            total: (it.quantity || 1) * (it.quotedPrice || 0)
          })
        }
      }

      await exportToExcel(filename, [
        {
          name: 'Quotations',
          columns: summaryColumns,
          rows: summaryRows
        },
        {
          name: 'Items',
          columns: itemColumns,
          rows: itemRows
        }
      ])
      toast.add({ title: t('quotations.export_success'), color: 'success' })
    }
  }

  const printDocument = (printableId: string, documentTitle?: string) => {
    const el = document.getElementById(printableId)
    if (!el) return

    const internalStyles = Array.from(document.querySelectorAll('style'))
      .map(s => s.innerHTML)
      .join('\n')

    const externalStyles = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
      .map(l => (l as HTMLLinkElement).href)

    printJS({
      printable: printableId,
      type: 'html',
      documentTitle: documentTitle || t('quotations.quote_title'),
      css: externalStyles,
      style: internalStyles + `
        * {
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        #${printableId} {
          padding: 0 !important;
          margin: 0 !important;
          width: 100% !important;
          background-color: white !important;
          color: black !important;
        }
        @page {
          size: A4 portrait;
          margin: 12mm 10mm 12mm 10mm;
        }
        .no-print {
          display: none !important;
        }
        @media print {
          body {
            margin: 0 !important;
            padding: 0 !important;
            background: white !important;
          }
          .page-break-inside-avoid {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
      `,
      scanStyles: false
    })
  }

  return {
    exportSingleQuotation,
    exportBatchQuotations,
    printDocument
  }
}
