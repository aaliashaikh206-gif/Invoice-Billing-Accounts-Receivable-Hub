import React from 'react';

const STATUS_MAP = {
  Confirmed: "bg-emerald-50 text-emerald-600 border-emerald-200",
  Rejected: "bg-red-50 text-red-600 border-red-200",
  Paid: 'bg-emerald-50 text-emerald-600 border-emerald-200',
  Completed: 'bg-emerald-50 text-emerald-600 border-emerald-200',
  Applied: 'bg-emerald-50 text-emerald-600 border-emerald-200',
  Current: 'bg-emerald-50 text-emerald-600 border-emerald-200',

  'Partially Paid': 'bg-amber-50 text-[#d98200] border-amber-200',
  Pending: 'bg-amber-50 text-amber-600 border-amber-200',
  Issued: 'bg-amber-50 text-[#9A5B00] border-amber-200',
  '1-30 Days': 'bg-amber-50 text-amber-600 border-amber-200',
  Sent: 'bg-[#FAF7F2] text-[#9A5B00] border-[#E6E0D4]',

  Overdue: 'bg-red-50 text-red-600 border-red-200',
  '31-60 Days': 'bg-orange-50 text-orange-600 border-orange-200',
  '60+ Days': 'bg-red-50 text-red-600 border-red-200',

  Draft: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function StatusBadge({ status }) {
  const classes = STATUS_MAP[status] || 'bg-[#FAF7F2] text-[#64748b] border-[#E6E0D4]';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${classes}`}
    >
      {status}
    </span>
  );
}
