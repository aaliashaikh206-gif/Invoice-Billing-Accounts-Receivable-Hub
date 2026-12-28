import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatCurrency, formatDate } from './formatters';

export function downloadInvoicePDF(invoice, client, settings) {
  const doc = new jsPDF();
  const companyName = settings?.companyName || 'Qwerty Nova';
  const companyAddress = settings?.address || '450 Enterprise Way, Suite 300, Austin, TX 78701';
  const taxId = settings?.taxId || 'GSTIN: 29AAACQ1234F1Z5';

  // Golden-Yellow Top Bar
  doc.setFillColor(227, 150, 0);
  doc.rect(0, 0, 210, 6, 'F');

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(30, 41, 59);
  doc.text(companyName, 14, 22);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(companyAddress, 14, 28);
  doc.text(taxId, 14, 33);

  // Invoice Title & Meta
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(154, 91, 0);
  doc.text('INVOICE', 196, 22, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text(`Invoice #: ${invoice.invoiceNumber}`, 196, 29, { align: 'right' });
  doc.text(`Issue Date: ${formatDate(invoice.issueDate)}`, 196, 34, { align: 'right' });
  doc.text(`Due Date: ${formatDate(invoice.dueDate)}`, 196, 39, { align: 'right' });
  doc.text(`Status: ${invoice.computedStatus || invoice.status}`, 196, 44, { align: 'right' });

  // Bill To
  doc.setDrawColor(230, 224, 212);
  doc.line(14, 50, 196, 50);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text('BILL TO', 14, 58);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);
  doc.text(client?.company || invoice.clientName || 'Client', 14, 64);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  if (client?.name) doc.text(`Attn: ${client.name}`, 14, 69);
  if (client?.billingAddress) doc.text(client.billingAddress, 14, 74);
  if (client?.email) doc.text(client.email, 14, 79);

  // Line Items Table
  const rows = (invoice.items || []).map((item, idx) => [
    idx + 1,
    item.name,
    item.quantity,
    formatCurrency(item.unitPrice),
    formatCurrency((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0)),
  ]);

  autoTable(doc, {
    startY: 88,
    head: [['#', 'Description', 'Qty', 'Unit Price', 'Amount']],
    body: rows,
    theme: 'grid',
    headStyles: {
      fillColor: [217, 130, 0],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
    },
    styles: {
      fontSize: 9,
      textColor: [30, 41, 59],
      lineColor: [230, 224, 212],
    },
    columnStyles: {
      0: { cellWidth: 12, halign: 'center' },
      2: { cellWidth: 20, halign: 'right' },
      3: { cellWidth: 32, halign: 'right' },
      4: { cellWidth: 34, halign: 'right' },
    },
  });

  const finalY = doc.lastAutoTable.finalY + 10;
  const labelX = 135;
  const valueX = 196;

  doc.setFontSize(9.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Subtotal:', labelX, finalY);
  doc.setTextColor(30, 41, 59);
  doc.text(formatCurrency(invoice.subtotal), valueX, finalY, { align: 'right' });

  doc.setTextColor(100, 116, 139);
  doc.text('Discount:', labelX, finalY + 6);
  doc.setTextColor(30, 41, 59);
  doc.text(`-${formatCurrency(invoice.discountAmount)}`, valueX, finalY + 6, { align: 'right' });

  doc.setTextColor(100, 116, 139);
  doc.text(`GST / Tax (${invoice.taxRate}%):`, labelX, finalY + 12);
  doc.setTextColor(30, 41, 59);
  doc.text(formatCurrency(invoice.taxAmount), valueX, finalY + 12, { align: 'right' });

  doc.setDrawColor(230, 224, 212);
  doc.line(labelX, finalY + 16, valueX, finalY + 16);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);
  doc.text('Total:', labelX, finalY + 23);
  doc.text(formatCurrency(invoice.total), valueX, finalY + 23, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(5, 150, 105);
  doc.text('Amount Paid:', labelX, finalY + 29);
  doc.text(formatCurrency(invoice.paidAmount || 0), valueX, finalY + 29, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(180, 83, 9);
  doc.text('Balance Due:', labelX, finalY + 35);
  doc.text(formatCurrency(invoice.balance ?? invoice.total), valueX, finalY + 35, { align: 'right' });

  if (invoice.notes) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('Notes & Payment Terms', 14, finalY + 12);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    doc.text(invoice.notes, 14, finalY + 18, { maxWidth: 110 });
  }

  doc.save(`${invoice.invoiceNumber}.pdf`);
}
