import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Download, Loader2, Printer, Table2 } from 'lucide-react';
import axios from '../../../plugin/axios';
import { cn, displayValue } from '../../../lib/utils';
import { toast } from 'react-toastify';
import {
  REPORT_LOGO_SRC,
  downloadReportFile,
  formatCurrency,
  formatDateShort,
  formatDateTime,
  type PreviewData,
  type ReportRecord,
} from './reportFiles';

type FooterAction = 'Generated' | 'Printed' | 'Download';

const escapeHtml = (value: unknown) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// Printable version of the report, laid out like the server's PDF template.
const buildPrintHtml = (report: ReportRecord, data: PreviewData) => {
  const title = report.title || `Report #${report.id}`;
  const logoUrl = new URL(REPORT_LOGO_SRC, window.location.origin).href;
  const headers = data.headers || [];
  const rows = data.rows || [];

  const summaryHtml = data.summary
    ? `<table class="summary-grid"><tbody><tr>
        <td><div class="summary-label">Male Count</div><div class="summary-value">${escapeHtml(data.summary.male_count ?? 0)}</div></td>
        <td><div class="summary-label">Female Count</div><div class="summary-value">${escapeHtml(data.summary.female_count ?? 0)}</div></td>
      </tr></tbody></table>`
    : '';

  let totalRow = '';
  if (report.type === 'Financial' && data.total != null) {
    totalRow = headers.length >= 3
      ? `<tr class="totals-row"><td colspan="${headers.length - 2}"></td><td>TOTAL</td><td>${escapeHtml(formatCurrency(data.total))}</td></tr>`
      : `<tr class="totals-row"><td colspan="${Math.max(headers.length, 1)}">TOTAL: ${escapeHtml(formatCurrency(data.total))}</td></tr>`;
  }

  const tableHtml = rows.length === 0
    ? '<div class="no-data">No records found for the selected period.</div>'
    : `<table class="data">
        <thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>
        <tbody>
          ${rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(displayValue(cell))}</td>`).join('')}</tr>`).join('')}
          ${totalRow}
        </tbody>
      </table>
      <div class="summary">Total records: ${rows.length}</div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${escapeHtml(title)}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: Arial, sans-serif; font-size: 9px; color: #1a1a1a; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .header { margin-bottom: 16px; border-bottom: 2px solid #2D6A4F; padding-bottom: 12px; display: grid; grid-template-columns: 96px 1fr 96px; align-items: center; }
  .header img { height: 76px; width: auto; }
  .header-text { text-align: center; }
  .agency { font-size: 11px; font-weight: bold; color: #2D6A4F; text-transform: uppercase; letter-spacing: 1px; }
  .title { font-size: 15px; font-weight: bold; text-transform: uppercase; margin: 4px 0; }
  .meta { font-size: 9px; color: #555; }
  table.data { width: 100%; border-collapse: collapse; margin-top: 14px; border: 1px solid #d1d5db; }
  table.data thead { display: table-header-group; }
  table.data tr { page-break-inside: avoid; }
  table.data th { background: #2D6A4F; color: #fff; padding: 6px 7px; border: 1px solid #d1d5db; text-align: left; font-size: 8.5px; text-transform: uppercase; letter-spacing: 0.5px; }
  table.data td { padding: 5px 7px; border: 1px solid #d1d5db; vertical-align: top; word-wrap: break-word; }
  table.data tbody tr:nth-child(even) td { background: #f9fafb; }
  .totals-row td { font-weight: bold; border-top: 2px solid #2D6A4F; background: #f0fdf4 !important; }
  .summary-grid { width: 100%; border-collapse: collapse; margin-top: 10px; }
  .summary-grid td { border: 1px solid #d1d5db; padding: 8px; background: #f8fafc; }
  .summary-label { font-size: 8px; text-transform: uppercase; color: #6b7280; }
  .summary-value { font-size: 14px; font-weight: bold; color: #2D6A4F; margin-top: 2px; }
  .summary { margin-top: 10px; color: #555; }
  .no-data { text-align: center; padding: 24px; color: #888; font-style: italic; }
  .footer { margin-top: 20px; color: #888; }
</style>
</head>
<body>
  <div class="header">
    <img src="${escapeHtml(logoUrl)}" alt="">
    <div class="header-text">
      <div class="agency">LGU Gingoog City &mdash; Office of the City Agriculturist</div>
      <div class="title">${escapeHtml(title)}</div>
      <div class="meta">
        Type: ${escapeHtml(report.type || 'N/A')} &nbsp;|&nbsp;
        Module: ${escapeHtml(report.module || 'N/A')} &nbsp;|&nbsp;
        Period: ${escapeHtml(formatDateShort(report.period_from))} &ndash; ${escapeHtml(formatDateShort(report.period_to))} &nbsp;|&nbsp;
        Generated by: ${escapeHtml(report.generated_by || 'N/A')} &nbsp;|&nbsp;
        Date: ${escapeHtml(formatDateTime(report.generated_at))}
      </div>
      ${report.notes ? `<div class="meta" style="margin-top:4px;font-style:italic;">Notes: ${escapeHtml(report.notes)}</div>` : ''}
    </div>
    <div></div>
  </div>
  ${summaryHtml}
  ${tableHtml}
  <div class="footer">LGU Gingoog City Agriculture Office &nbsp;|&nbsp; Printed: ${escapeHtml(formatDateTime(new Date().toISOString()))}</div>
</body>
</html>`;
};

export default function ReportFullPreview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const reportId = Number(id);

  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);
  const [previewData, setPreviewData] = useState<PreviewData | null>(null);
  const [report, setReport] = useState<ReportRecord | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [footerAction, setFooterAction] = useState<FooterAction>('Generated');

  useEffect(() => {
    if (!reportId || Number.isNaN(reportId)) {
      setIsLoading(false);
      setIsError(true);
      return;
    }

    let active = true;
    setIsLoading(true);
    setIsError(false);

    Promise.all([
      axios.get(`reports/${reportId}/preview`),
      axios.get('reports'),
    ])
      .then(([previewRes, reportsRes]) => {
        if (!active) return;
        setPreviewData(previewRes.data);
        const records = reportsRes?.data?.reports || [];
        const matched = records.find((r: ReportRecord) => Number(r.id) === reportId) || null;
        setReport(matched);
      })
      .catch(() => {
        if (!active) return;
        setIsError(true);
      })
      .finally(() => {
        if (!active) return;
        setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reportId]);

  const canDownload = useMemo(
    () => !!report && !!previewData && !isLoading && !isError,
    [report, previewData, isLoading, isError]
  );
  const canPrint = useMemo(
    () => canDownload,
    [canDownload]
  );

  const handleDownload = async () => {
    if (!report || !previewData) return;
    setIsDownloading(true);
    setFooterAction('Download');
    try {
      // Built in the browser from the preview data (the server-side file build timed out).
      await downloadReportFile(report, previewData);
    } catch {
      toast.error('Failed to download report.');
    } finally {
      setIsDownloading(false);
    }
  };

  // Opens the browser's print preview for the report, built from the preview data already
  // loaded on this page (no server round-trip, so it works even if file generation fails).
  const handlePrint = () => {
    if (!report || !previewData) return;
    setIsPrinting(true);
    setFooterAction('Printed');

    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument;
    const win = iframe.contentWindow;
    if (!doc || !win) {
      iframe.remove();
      setIsPrinting(false);
      toast.error('Unable to open print preview.');
      return;
    }

    doc.open();
    doc.write(buildPrintHtml(report, previewData));
    doc.close();

    let printed = false;
    const openPreview = () => {
      if (printed) return;
      printed = true;
      setIsPrinting(false);
      win.focus();
      win.print();
      // Remove the frame after the print dialog closes.
      setTimeout(() => iframe.remove(), 1000);
    };

    // Wait for the logo so it shows in the preview; fall back after 3s.
    const logo = doc.querySelector('img');
    if (logo && !logo.complete) {
      logo.addEventListener('load', openPreview);
      logo.addEventListener('error', openPreview);
      setTimeout(openPreview, 3000);
    } else {
      setTimeout(openPreview, 100);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 px-4 sm:px-6 lg:px-8 py-6">
      <div className="max-w-7xl mx-auto space-y-4">
        <div className="bg-white rounded-2xl border  shadow-sm p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/page/reports-management')}
                className="h-10 w-10 rounded-xl border border-slate-300 flex items-center justify-center text-slate-600 hover:text-primary hover:border-primary/30 transition-all cursor-pointer"
              >
                <ArrowLeft size={18} />
              </button>
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.25em] text-primary">Report Preview</p>
                <h1 className="text-lg sm:text-xl font-black text-slate-800 uppercase tracking-tight">
                  {report?.title || `Report #${reportId}`}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {canPrint && (
                <button
                  type="button"
                  onClick={handlePrint}
                  disabled={isPrinting}
                  className={cn(
                    'flex items-center gap-2 px-5 h-10 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all',
                    isPrinting
                      ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                      : 'bg-white border border-slate-300 text-slate-600 hover:text-primary hover:border-primary/30 cursor-pointer'
                  )}
                >
                  <Printer size={14} />
                  {isPrinting ? 'Preparing...' : 'Print Preview'}
                </button>
              )}
              <button
                type="button"
                onClick={handleDownload}
                disabled={!canDownload || isDownloading}
                className={cn(
                  'flex items-center gap-2 px-5 h-10 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all',
                  canDownload && !isDownloading
                    ? 'bg-primary text-white hover:opacity-90 cursor-pointer'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                )}
              >
                <Download size={14} />
                {isDownloading ? 'Downloading...' : `Download ${report?.format || 'File'}`}
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border  shadow-sm p-5 sm:p-6">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <Loader2 className="text-primary animate-spin" size={28} />
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Loading full preview...</p>
            </div>
          ) : isError ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3 text-center">
              <p className="text-[11px] font-black uppercase tracking-widest text-rose-500">Failed to load report preview</p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="text-[10px] font-black uppercase tracking-widest text-primary hover:underline cursor-pointer"
              >
                Try again
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="border-b-2 border-emerald-800 pb-4">
                <div className="grid grid-cols-[96px_1fr_96px] items-center gap-3">
                  <img
                    src={REPORT_LOGO_SRC}
                    alt="LGU Gingoog City Agriculture logo"
                    className="h-20 w-24 object-contain justify-self-start"
                    draggable={false}
                  />
                  <div className="text-center">
                    <p className="text-[11px] font-bold uppercase tracking-widest text-[#2D6A4F]">
                      LGU Gingoog City - Office of the City Agriculturist
                    </p>
                    <h2 className="mt-1 text-[15px] font-bold uppercase text-slate-900">
                      {report?.title || `Report #${reportId}`}
                    </h2>
                    <p className="mt-1 text-[10px] text-slate-600">
                      Type: {report?.type || 'N/A'} | Period: {formatDateShort(report?.period_from)} - {formatDateShort(report?.period_to)} | Generated by: {report?.generated_by || 'N/A'} | Created Date: {formatDateTime(report?.generated_at)}
                    </p>
                    {report?.notes && (
                      <p className="mt-1 text-[10px] italic text-slate-500">Notes: {report.notes}</p>
                    )}
                  </div>
                  <div aria-hidden="true" />
                </div>
              </div>

              {previewData?.summary && (
                <table className="w-full border-collapse">
                  <tbody>
                    <tr>
                      <td className="border border-slate-300 bg-slate-50 px-3 py-2">
                        <p className="text-[9px] uppercase text-slate-500">Male Count</p>
                        <p className="text-[20px] font-bold text-[#2D6A4F] leading-tight">{previewData.summary.male_count ?? 0}</p>
                      </td>
                      <td className="border border-slate-300 bg-slate-50 px-3 py-2">
                        <p className="text-[9px] uppercase text-slate-500">Female Count</p>
                        <p className="text-[20px] font-bold text-[#2D6A4F] leading-tight">{previewData.summary.female_count ?? 0}</p>
                      </td>
                    </tr>
                  </tbody>
                </table>
              )}

              {!previewData || previewData.rows.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 gap-2 text-center">
                  <Table2 size={32} className="text-slate-300 mb-1" />
                  <p className="text-[11px] italic text-slate-500">No records found for the selected period.</p>
                </div>
              ) : (
                /* -- Generic table for all other modules -- */
                <div className="overflow-auto">
                  <table className="w-full border-collapse text-left border border-slate-300">
                    <thead>
                      <tr className="bg-[#2D6A4F] text-white">
                        {previewData.headers.map((h, i) => (
                          <th key={i} className="border border-slate-300 px-2 py-2 text-[9px] uppercase tracking-[0.05em] font-bold">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {previewData.rows.map((row, ri) => (
                        <tr key={ri} className="odd:bg-white even:bg-slate-50">
                          {row.map((cell, ci) => (
                            <td key={ci} className="border border-slate-300 px-2 py-2 text-[10px] text-slate-800">
                              {displayValue(cell)}
                            </td>
                          ))}
                        </tr>
                      ))}

                      {report?.type === 'Financial' && previewData.total != null && (
                        (previewData.headers?.length || 0) >= 3 ? (
                          <tr className="bg-emerald-50">
                            <td
                              colSpan={(previewData.headers?.length || 1) - 2}
                              className="border border-slate-300 border-t-2 border-t-emerald-800"
                            />
                            <td className="border border-slate-300 border-t-2 border-t-emerald-800 px-2 py-2 text-[10px] font-bold text-slate-900">TOTAL</td>
                            <td className="border border-slate-300 border-t-2 border-t-emerald-800 px-2 py-2 text-[10px] font-bold text-slate-900">
                              {formatCurrency(previewData.total)}
                            </td>
                          </tr>
                        ) : (
                          <tr className="bg-emerald-50">
                            <td
                              colSpan={Math.max(previewData.headers?.length || 1, 1)}
                              className="border border-slate-300 border-t-2 border-t-emerald-800 px-2 py-2 text-[10px] font-bold text-slate-900"
                            >
                              TOTAL: {formatCurrency(previewData.total)}
                            </td>
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              <p className="text-[10px] text-slate-500">Total records: {previewData?.rows?.length || 0}</p>
              <p className="pt-3 border-t  text-[10px] text-slate-500">
                LGU Gingoog City Agriculture Office | {footerAction}: {formatDateTime(new Date().toISOString())}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}