import { AnimatePresence, motion } from 'framer-motion';
import { CircleCheckIcon, CircleIcon } from 'lucide-react';
import Button from './Button';
import { cn } from '@/lib/util';

type CheckboxSize = 'sm' | 'md' | 'lg';

interface CheckboxProps {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  className?: string;
  size?: CheckboxSize;
}

const SIZE_CONFIG: Record<
  CheckboxSize,
  { buttonSize: 'icon-xs' | 'icon-sm' | 'icon'; iconClass: string }
> = {
  sm: { buttonSize: 'icon-xs', iconClass: 'size-5' },
  md: { buttonSize: 'icon-sm', iconClass: 'size-6' },
  lg: { buttonSize: 'icon', iconClass: 'size-7' },
};

export default function Checkbox({
  checked,
  onChange,
  disabled,
  className,
  size = 'md',
}: CheckboxProps) {
  const config = SIZE_CONFIG[size];

  return (
    <Button
      className={cn('overflow-clip shrink-0', className)}
      variant={checked ? 'success' : 'ghost'}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onChange();
      }}
      size={config.buttonSize}
    >
      <AnimatePresence mode="wait" initial={false}>
        {checked ? (
          <motion.div
            key="circle-check"
            initial={{ y: -18 }}
            animate={{ y: 0 }}
            exit={{ y: 18 }}
            transition={{ ease: 'linear', duration: 0.1 }}
          >
            <CircleCheckIcon className={cn('text-success', config.iconClass)} />
          </motion.div>
        ) : (
          <motion.div
            key="circle"
            initial={{ y: -18 }}
            animate={{ y: 0 }}
            exit={{ y: 18 }}
            transition={{ ease: 'linear', duration: 0.1 }}
          >
            <CircleIcon className={cn('text-muted-foreground', config.iconClass)} />
          </motion.div>
        )}
      </AnimatePresence>
    </Button>
  );
}
