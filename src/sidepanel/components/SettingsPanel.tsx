import { Trash2 } from 'lucide-react';
import { Button, Dropdown, Slider, Toggle, Typography } from '@aure/ui';
import { toPersianDigits } from '@/shared/formatters';
import { QUALITY_OPTIONS } from '@/shared/quality';
import { useSettingsStore } from '@/stores/useSettingsStore';
import type { QualityOption } from '@/shared/types';

interface SettingsPanelProps {
  disabled: boolean;
  completedCount: number;
  onClearCompletedCache: () => void;
}

export default function SettingsPanel({
  disabled,
  completedCount,
  onClearCompletedCache,
}: SettingsPanelProps) {
  const settings = useSettingsStore((s) => s.settings);
  const setQuality = useSettingsStore((s) => s.setQuality);
  const setDownloadCaptions = useSettingsStore((s) => s.setDownloadCaptions);
  const setSkipExisting = useSettingsStore((s) => s.setSkipExisting);
  const setMaxConcurrent = useSettingsStore((s) => s.setMaxConcurrent);

  return (
    <section className="glass rounded-3xl p-4 space-y-3.5">
      <div className="flex-center-between gap-2">
        <Typography variant="md" weight="medium">
          کیفیت ویدیو
        </Typography>
        <Dropdown<QualityOption>
          value={settings.quality}
          options={QUALITY_OPTIONS}
          onValueChange={(val) => void setQuality(val)}
          disabled={disabled}
          align="end"
          labelVariant="sm"
        />
      </div>

      <div className="space-y-2">
        <div className="flex-center-between gap-2">
          <Typography variant="md" weight="medium">
            تعداد دانلود همزمان
          </Typography>
          <Typography variant="sm" weight="medium" className="text-muted-foreground tabular-nums">
            {toPersianDigits(settings.maxConcurrent)} دانلود همزمان
          </Typography>
        </div>
        <div dir="ltr">
          <Slider
            value={settings.maxConcurrent}
            onChange={(val) => void setMaxConcurrent(val)}
            min={1}
            max={10}
            step={1}
            disabled={disabled}
            aria-label="تعداد دانلود همزمان"
          />
        </div>
      </div>

      <div className="flex-center-between gap-2">
        <Typography variant="md" weight="medium">
          دانلود زیرنویس (.vtt / .srt)
        </Typography>
        <Toggle
          size="md"
          checked={settings.downloadCaptions}
          onCheckedChange={(checked) => void setDownloadCaptions(checked)}
          disabled={disabled}
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex-center-between gap-2">
          <Typography variant="md" weight="medium" className="truncate">
            صرف‌نظر از فایل‌های موجود
          </Typography>
          <Toggle
            size="md"
            checked={settings.skipExisting}
            onCheckedChange={(checked) => void setSkipExisting(checked)}
            disabled={disabled}
          />
        </div>
        {completedCount > 0 && (
          <div className="flex-center-between gap-2">
            <Typography variant="md" weight="medium" className="text-muted-foreground">
              سابقه {toPersianDigits(completedCount)} دانلود ذخیره شده
            </Typography>
            <Button
              size="sm"
              variant="ghost-destructive"
              disabled={disabled}
              onClick={onClearCompletedCache}
              leftIcon={<Trash2 className="size-4" />}
            >
              <Typography variant="sm">
                پاک کردن سابقه
              </Typography>
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
