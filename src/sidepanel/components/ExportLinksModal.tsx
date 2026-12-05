import { useState } from 'react';
import { Copy, Download } from 'lucide-react';
import {
  Badge,
  Button,
  Modal,
  ModalHeader,
  Skeleton,
  TextArea,
  Typography,
  toast,
} from '@aure/ui';
import { toPersianDigits } from '@/shared/formatters';
import type { ExportLinksResult } from '@/shared/types';
import { sanitizePathSegment } from '@/shared/urlParser';

interface ExportLinksModalProps {
  open: boolean;
  title: string;
  courseTitle: string;
  isLoading: boolean;
  result: ExportLinksResult | null;
  onClose: () => void;
}

type ExportFormat = 'urls' | 'aria2';

export default function ExportLinksModal({
  open,
  title,
  courseTitle,
  isLoading,
  result,
  onClose,
}: ExportLinksModalProps) {
  const [format, setFormat] = useState<ExportFormat>('urls');

  const formattedText = !result
    ? ''
    : result.links
        .map((link) => (format === 'aria2' ? `${link.url}\n  out=${link.filename}` : link.url))
        .join('\n');

  const handleCopy = async () => {
    if (!formattedText) return;
    try {
      await navigator.clipboard.writeText(formattedText);
      toast.success(`${toPersianDigits(result?.links.length ?? 0)} لینک در حافظه کپی شد`);
    } catch {
      toast.error('دسترسی به کلیپ‌بورد امکان‌پذیر نبود');
    }
  };

  const handleDownloadTxt = () => {
    if (!formattedText) return;
    const blob = new Blob([formattedText], { type: 'text/plain;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `${sanitizePathSegment(courseTitle, 'course')}-links.txt`;
    a.click();
    URL.revokeObjectURL(blobUrl);
  };

  return (
    <Modal open={open} onClose={onClose} size="md">
      <ModalHeader title={title || 'خروجی لینک‌های دانلود'} onClose={onClose} />

      <div className="p-4 pt-2 space-y-3">
        {isLoading ? (
          <div className="space-y-3 py-2">
            <Typography variant="xs" className="text-muted-foreground block">
              در حال دریافت لینک‌های مستقیم از سرور مکتب‌خونه...
            </Typography>
            <Skeleton className="h-36 w-full rounded-2xl" />
          </div>
        ) : result ? (
          <>
            <div className="flex-center-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                <Badge variant="default" size="xs">
                  {toPersianDigits(result.links.length)} لینک مستقیم
                </Badge>
                {result.skippedUnitCount > 0 && (
                  <Badge variant="secondary" size="xs">
                    {toPersianDigits(result.skippedUnitCount)} مورد بدون لینک مستقیم (محتوای HTML)
                  </Badge>
                )}
                {result.failedUnitCount > 0 && (
                  <Badge variant="destructive" size="xs">
                    {toPersianDigits(result.failedUnitCount)} خطا
                  </Badge>
                )}
              </div>

              <div className="flex items-center gap-1">
                <Button
                  size="xs"
                  variant={format === 'urls' ? 'primary-active' : 'ghost'}
                  onClick={() => setFormat('urls')}
                >
                  IDM / ساده
                </Button>
                <Button
                  size="xs"
                  variant={format === 'aria2' ? 'primary-active' : 'ghost'}
                  onClick={() => setFormat('aria2')}
                >
                  Aria2
                </Button>
              </div>
            </div>

            {result.links.length > 0 ? (
              <TextArea
                readOnly
                dir="ltr"
                rows={9}
                value={formattedText}
                className="font-mono text-xs leading-relaxed"
                onFocus={(e) => e.currentTarget.select()}
              />
            ) : (
              <Typography variant="xs" className="text-muted-foreground block py-4 text-center">
                هیچ لینک دانلود مستقیمی برای موارد انتخاب‌شده یافت نشد (ممکن است فقط محتوای متنی یا آزمون باشند).
              </Typography>
            )}

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="primary-active"
                className="flex-1"
                disabled={result.links.length === 0}
                rightIcon={<Copy className="size-4" />}
                onClick={() => void handleCopy()}
              >
                کپی همه لینک‌ها
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={result.links.length === 0}
                rightIcon={<Download className="size-4" />}
                onClick={handleDownloadTxt}
              >
                فایل txt
              </Button>
            </div>
          </>
        ) : null}
      </div>
    </Modal>
  );
}
