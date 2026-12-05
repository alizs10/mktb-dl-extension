import type { ReactNode } from 'react';
import { Select } from '@base-ui/react/select';
import { ChevronDownIcon } from 'lucide-react';
import { BetterTypography } from '../common/BetterTypography';
import Button from './Button';
import { cn } from '@/lib/util';

type TypographyVariant = 'xxs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | (string & {});

export interface DropdownProps<T extends string | number> {
  value: T;
  options: readonly { label: string; value: T }[];
  onValueChange?: (value: T) => void;
  placeholder?: string;
  triggerVariant?: 'primary' | 'ghost';
  hideLabel?: boolean;
  icon?: ReactNode;
  triggerClassName?: string;
  labelVariant?: TypographyVariant;
  align?: 'start' | 'center' | 'end';
  title?: string;
  disabled?: boolean;
}

export default function Dropdown<T extends string | number>({
  value,
  options,
  onValueChange,
  placeholder = 'انتخاب...',
  triggerVariant = 'primary',
  hideLabel = false,
  icon,
  triggerClassName,
  labelVariant = 'xs',
  align = 'end',
  title,
  disabled,
}: DropdownProps<T>) {
  const selectedOption = options.find((opt) => String(opt.value) === String(value));
  const displayLabel = selectedOption ? selectedOption.label : placeholder;

  return (
    <Select.Root<T>
      value={value}
      disabled={disabled}
      onValueChange={(newValue) => {
        if (newValue === null) return;
        const matched = options.find((opt) => String(opt.value) === String(newValue));
        if (matched) onValueChange?.(matched.value);
      }}
    >
      <Select.Trigger
        render={
          <Button
            title={title ?? (hideLabel ? displayLabel : undefined)}
            variant={triggerVariant}
            size={hideLabel ? 'icon-sm' : 'sm'}
            disabled={disabled}
            className={cn('h-10 py-0', triggerClassName)}
            rightIcon={
              !icon ? (
                <Select.Icon className="transition-transform duration-200 data-popup-open:rotate-180">
                  <ChevronDownIcon className="size-4.5" />
                </Select.Icon>
              ) : (
                icon
              )
            }
          />
        }
      >
        {!hideLabel && (
          <BetterTypography variant={labelVariant} weight="medium" className="text-nowrap">
            {displayLabel}
          </BetterTypography>
        )}
      </Select.Trigger>

      <Select.Portal>
        <Select.Positioner
          side="bottom"
          align={align}
          sideOffset={6}
          alignItemWithTrigger={false}
          className="z-9999"
          style={{ zIndex: 9999 }}
        >
          <Select.Popup className="w-fit min-w-36 max-h-64 overflow-y-auto scrollbar-hide liquid-glass bg-background/85! px-2 py-2 space-y-1 rounded-3xl flex flex-col">
            {options.map((option) => (
              <Select.Item
                key={String(option.value)}
                value={option.value}
                render={
                  <Button
                    variant={String(value) === String(option.value) ? 'primary-active' : 'ghost'}
                    size="sm"
                    className="h-auto py-2 px-3.5 gap-x-1 min-w-0 justify-start w-full"
                  >
                    <Select.ItemText>
                      <BetterTypography variant="xs" weight="medium" className="w-full text-start text-nowrap">
                        {option.label}
                      </BetterTypography>
                    </Select.ItemText>
                  </Button>
                }
              />
            ))}
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
