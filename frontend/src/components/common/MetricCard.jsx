import React from 'react';

export default function MetricCard({ title, value, subtitle, icon: Icon, trend, tone = 'amber' }) {
  const toneStyles = {
    amber: 'bg-amber-50 text-[#d98200] border-[#E6E0D4]',
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-200',
    red: 'bg-red-50 text-red-600 border-red-200',
    stone: 'bg-[#FAF7F2] text-[#9A5B00] border-[#E6E0D4]',
  };

  return (
    <div className="bg-white rounded-2xl border border-[#E6E0D4] p-5 shadow-[0_1px_3px_0_rgba(120,53,15,0.06),0_1px_2px_-1px_rgba(120,53,15,0.04)] hover:shadow-[0_10px_25px_-5px_rgba(120,53,15,0.10),0_4px_10px_-4px_rgba(120,53,15,0.05)] transition-shadow">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#64748b] truncate">{title}</p>
          <p className="text-2xl font-bold text-[#1e293b] tracking-tight mt-1.5 tabular-nums">
            {value}
          </p>
        </div>
        {Icon && (
          <div
            className={`h-10 w-10 rounded-xl border flex items-center justify-center shrink-0 ${
              toneStyles[tone] || toneStyles.amber
            }`}
          >
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
      {(subtitle || trend) && (
        <div className="mt-3 pt-3 border-t border-[#E6E0D4]/60 flex items-center justify-between text-xs">
          <span className="text-[#64748b]">{subtitle}</span>
          {trend && <span className="font-semibold text-[#9A5B00]">{trend}</span>}
        </div>
      )}
    </div>
  );
}
