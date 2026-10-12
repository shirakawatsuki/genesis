import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import s from './Field.module.css';
import { cx } from '@/lib/cx';
import { Icon, type IconName } from './Icon';
import { formatPhoneInput } from '@/lib/phone';

interface FieldShellProps {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  onDark?: boolean;
  className?: string;
  hideLabel?: boolean;
}

function Shell({ id, label, hint, error, onDark, className, hideLabel, children }: FieldShellProps & { id: string; children: ReactNode }) {
  return (
    <div className={cx(s.field, onDark && s.onDark, className)}>
      {label && (
        <label htmlFor={id} className={cx(s.label, hideLabel && 'sr-only')}>
          {label}
        </label>
      )}
      {children}
      {error ? (
        <span id={`${id}-err`} className={s.error} role="alert">
          <Icon name="alert" size={14} /> {error}
        </span>
      ) : hint ? (
        <span id={`${id}-hint`} className={s.hint}>
          {hint}
        </span>
      ) : null}
    </div>
  );
}

function describedBy(id: string, error?: string | null, hint?: ReactNode) {
  return error ? `${id}-err` : hint ? `${id}-hint` : undefined;
}

type InputProps = FieldShellProps & InputHTMLAttributes<HTMLInputElement> & { icon?: IconName };

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, onDark, className, hideLabel, icon, id: idProp, ...rest },
  ref,
) {
  const auto = useId();
  const id = idProp ?? auto;
  const input = (
    <input ref={ref} id={id} className={s.control} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, error, hint)} {...rest} />
  );
  return (
    <Shell id={id} label={label} hint={hint} error={error} onDark={onDark} className={className} hideLabel={hideLabel}>
      {icon ? (
        <div className={s.withIcon}>
          <Icon name={icon} size={18} />
          {input}
        </div>
      ) : (
        input
      )}
    </Shell>
  );
});

type PhoneInputProps = Omit<InputProps, 'onChange' | 'value'> & { value: string; onChange: (v: string) => void };

export const PhoneInput = forwardRef<HTMLInputElement, PhoneInputProps>(function PhoneInput({ value, onChange, ...rest }, ref) {
  return (
    <Input
      ref={ref}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      placeholder="+7 (7__) ___-__-__"
      value={value}
      onChange={(e) => onChange(formatPhoneInput(e.target.value))}
      onFocus={(e) => {
        if (!e.target.value) onChange('+7 (');
      }}
      {...rest}
    />
  );
});

type SelectProps = FieldShellProps & SelectHTMLAttributes<HTMLSelectElement>;

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hint, error, onDark, className, hideLabel, id: idProp, children, ...rest },
  ref,
) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <Shell id={id} label={label} hint={hint} error={error} onDark={onDark} className={className} hideLabel={hideLabel}>
      <div className={s.selectWrap}>
        <select ref={ref} id={id} className={s.control} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, error, hint)} {...rest}>
          {children}
        </select>
        <Icon name="chevronDown" size={16} />
      </div>
    </Shell>
  );
});

type TextareaProps = FieldShellProps & TextareaHTMLAttributes<HTMLTextAreaElement>;

export function Textarea({ label, hint, error, onDark, className, hideLabel, id: idProp, ...rest }: TextareaProps) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <Shell id={id} label={label} hint={hint} error={error} onDark={onDark} className={className} hideLabel={hideLabel}>
      <textarea id={id} className={s.control} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, error, hint)} {...rest} />
    </Shell>
  );
}
