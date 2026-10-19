import { Children, Fragment, forwardRef, isValidElement, useId, useState, type InputHTMLAttributes, type ReactElement, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Dropdown, type DropdownOption } from './Dropdown';
import { DateSelect } from './DateSelect';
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

type SelectProps = FieldShellProps &
  Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'value' | 'defaultValue'> & {
    value?: string | number;
    defaultValue?: string | number;
    /** как у <select>: e.target.value — выбранное значение */
    onChange?: (e: { target: { value: string }; currentTarget: { value: string } }) => void;
  };

/** Пункты из <option> (в т. ч. из массивов) → список для Dropdown */
function optionsFrom(children: ReactNode): DropdownOption[] {
  const out: DropdownOption[] = [];
  const walk = (n: ReactNode) =>
    Children.forEach(n, (c) => {
      if (!isValidElement(c)) return;
      const el = c as ReactElement<{ value?: string | number; children?: ReactNode; disabled?: boolean }>;
      if (el.type === Fragment) return walk(el.props.children);
      if (el.type !== 'option') return;
      const text = Children.toArray(el.props.children).join('');
      out.push({ value: String(el.props.value ?? text), label: text, disabled: el.props.disabled });
    });
  walk(children);
  return out;
}

/**
 * Выпадающий список в стиле сайта. API как у <select> (value, onChange(e), <option> внутри),
 * но вместо системного списка — своё меню (компьютер) или шторка снизу (телефон), см. Dropdown.
 */
export function Select({ label, hint, error, onDark, className, hideLabel, id: idProp, children, value, defaultValue, onChange, disabled }: SelectProps) {
  const auto = useId();
  const id = idProp ?? auto;
  const options = optionsFrom(children);
  const [inner, setInner] = useState(String(defaultValue ?? options[0]?.value ?? ''));
  const current = value !== undefined ? String(value) : inner;
  const labelText = typeof label === 'string' ? label : Children.toArray(label).join('');
  return (
    <Shell id={id} label={label} hint={hint} error={error} onDark={onDark} className={className} hideLabel={hideLabel}>
      <Dropdown
        id={id}
        label={labelText}
        value={current}
        options={options}
        onDark={onDark}
        disabled={disabled}
        invalid={!!error}
        describedBy={describedBy(id, error, hint)}
        onChange={(v) => {
          if (value === undefined) setInner(v);
          onChange?.({ target: { value: v }, currentTarget: { value: v } });
        }}
      />
    </Shell>
  );
}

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

/** Поле «Когда» с подписью: DateSelect в оболочке поля формы */
export function DateField({ label, hint, error, onDark, className, hideLabel, id: idProp, value, onChange }: FieldShellProps & { id?: string; value: string; onChange: (v: string) => void }) {
  const auto = useId();
  const id = idProp ?? auto;
  const labelText = typeof label === 'string' ? label : Children.toArray(label).join('');
  return (
    <Shell id={id} label={label} hint={hint} error={error} onDark={onDark} className={className} hideLabel={hideLabel}>
      <DateSelect id={id} label={labelText} value={value} onChange={onChange} onDark={onDark} />
    </Shell>
  );
}
