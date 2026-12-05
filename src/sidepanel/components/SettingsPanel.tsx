import { Trash2 } from 'lucide-react';
import { Button, Dropdown, Toggle, Typography } from '@aure/ui';
import { toPersianDigits } from '@/shared/formatters';
import { QUALITY_OPTIONS } from '@/shared/quality';
import { useSettingsStore } from '@/stores/useSettingsStore';
import type { QualityOption } from '@/shared/types';

const CONCURRENT_OPTIONS: ReadonlyArray<{ label: string; value: number }> = Array.from(
  { length: 10 },
  (_, i) => ({
    label: `${toPersianDigits(i + 1)} دانلود همزمان`,
    value: i + 1,
  }),
);

interface SettingsPanelProps {
  disabled: boolean;
  completedCount: number;
  onClearCompletedCache: () => void;
  onExercisesSettingChange?: (checked: boolean) => void;
  onTextsAndAudioSettingChange?: (checked: boolean) => void;
}

export default function SettingsPanel({
  disabled,
  completedCount,
  onClearCompletedCache,
  onExercisesSettingChange,
  onTextsAndAudioSettingChange,
}: SettingsPanelProps) {
  const settings = useSettingsStore((s) => s.settings);
  const setQuality = useSettingsStore((s) => s.setQuality);
  const setDownloadCaptions = useSettingsStore((s) => s.setDownloadCaptions);
  const setDownloadAttachments = useSettingsStore((s) => s.setDownloadAttachments);
  const setIncludeExercises = useSettingsStore((s) => s.setIncludeExercises);
  const setIncludeTextsAndAudio = useSettingsStore((s) => s.setIncludeTextsAndAudio);
  const setSkipExisting = useSettingsStore((s) => s.setSkipExisting);
  const setMaxConcurrent = useSettingsStore((s) => s.setMaxConcurrent);

  return (
    <section className="glass rounded-3xl p-4 space-y-3.5">
      <div className="flex-center-between gap-2">
        <Typography variant="sm" weight="medium">
          کیفیت ویدیو
        </Typography>
        <Dropdown<QualityOption>
          value={settings.quality}
          options={QUALITY_OPTIONS}
          onValueChange={(val) => void setQuality(val)}
          disabled={disabled}
          align="end"
          labelVariant="xs"
        />
      </div>

      <div className="flex-center-between gap-2">
        <Typography variant="sm" weight="medium">
          تعداد دانلود همزمان
        </Typography>
        <Dropdown<number>
          value={settings.maxConcurrent}
          options={CONCURRENT_OPTIONS}
          onValueChange={(val) => void setMaxConcurrent(val)}
          disabled={disabled}
          align="end"
          labelVariant="xs"
        />
      </div>

      <div className="flex-center-between gap-2">
        <Typography variant="sm" weight="medium">
          دانلود زیرنویس (.vtt / .srt)
        </Typography>
        <Toggle
          size="md"
          checked={settings.downloadCaptions}
          onCheckedChange={(checked) => void setDownloadCaptions(checked)}
          disabled={disabled}
        />
      </div>

      <div className="flex-center-between gap-2">
        <Typography variant="sm" weight="medium">
          دانلود جزوه و فایل‌های ضمیمه (PDF و ...)
        </Typography>
        <Toggle
          size="md"
          checked={settings.downloadAttachments}
          onCheckedChange={(checked) => void setDownloadAttachments(checked)}
          disabled={disabled}
        />
      </div>

      <div className="flex-center-between gap-2">
        <Typography variant="sm" weight="medium">
          انتخاب خودکار تمرین‌ها و آزمون‌ها (HTML)
        </Typography>
        <Toggle
          size="md"
          checked={settings.includeExercises}
          onCheckedChange={(checked) => {
            void setIncludeExercises(checked);
            onExercisesSettingChange?.(checked);
          }}
          disabled={disabled}
        />
      </div>

      <div className="flex-center-between gap-2">
        <Typography variant="sm" weight="medium">
          انتخاب خودکار جلسات متنی و صوتی
        </Typography>
        <Toggle
          size="md"
          checked={settings.includeTextsAndAudio}
          onCheckedChange={(checked) => {
            void setIncludeTextsAndAudio(checked);
            onTextsAndAudioSettingChange?.(checked);
          }}
          disabled={disabled}
        />
      </div>

      <div className="flex-center-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Typography variant="sm" weight="medium" className="truncate">
            صرف‌نظر از فایل‌های موجود
          </Typography>
          {completedCount > 0 && (
            <Button
              size="icon-xs"
              variant="ghost-destructive"
              disabled={disabled}
              title={`پاک کردن سابقه ${toPersianDigits(completedCount)} مورد`}
              onClick={onClearCompletedCache}
            >
              <Trash2 className="size-4.5" />
            </Button>
          )}
        </div>
        <Toggle
          size="md"
          checked={settings.skipExisting}
          onCheckedChange={(checked) => void setSkipExisting(checked)}
          disabled={disabled}
        />
      </div>
    </section>
  );
}
