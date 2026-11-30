import { toDateInput } from './format'
import { createId } from './id'

export function invoiceTotal(invoice) {
  return Math.max(0, invoiceSubtotal(invoice) - (Number(invoice.discount) || 0))
    + invoiceTax(invoice)
}

export function invoiceSubtotal(invoice) {
  return (invoice.items || []).reduce(
    (sum, item) => sum + (Number(item.qty) || 0) * (Number(item.rate) || 0),
    0,
  )
}

export function invoiceTax(invoice) {
  const taxable = Math.max(0, invoiceSubtotal(invoice) - (Number(invoice.discount) || 0))
  return taxable * (Number(invoice.taxRate) || 0) / 100
}

export function invoiceStatus(invoice, today = new Date()) {
  if (invoice.status === 'sent' && invoice.dueDate < today.toISOString().slice(0, 10)) return 'overdue'
  return invoice.status
}

export function nextInvoiceNumber(invoices) {
  const year = new Date().getFullYear()
  const sequence = invoices.reduce((max, invoice) => {
    if (!String(invoice.number).startsWith(`INV-${year}-`)) return max
    const match = String(invoice.number).match(/(\d+)$/)
    return Math.max(max, match ? Number(match[1]) : 0)
  }, 0) + 1
  return `INV-${year}-${String(sequence).padStart(3, '0')}`
}

export function createInvoiceDraft(invoices, clientId = '') {
  const issueDate = toDateInput()
  const due = new Date()
  due.setDate(due.getDate() + 14)
  return {
    id: createId(),
    number: nextInvoiceNumber(invoices),
    clientId,
    currency: 'USD',
    lang: 'EN',
    status: 'draft',
    issueDate,
    dueDate: toDateInput(due),
    items: [{ desc: 'Розробка програмного забезпечення', qty: 1, unit: 'год', rate: 50 }],
    discount: 0,
    taxRate: 0,
    bankAccountType: 'IBAN',
    bankAccount: '',
    paidAt: '',
  }
}
