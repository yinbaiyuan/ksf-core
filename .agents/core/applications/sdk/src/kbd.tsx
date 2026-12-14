import {forwardRef, type HTMLAttributes} from 'react';
import './kbd.css';

export type KbdProps = HTMLAttributes<HTMLElement> & {pressed?:boolean};
/** Visual keyboard notation only; does not register or handle shortcuts. */
export const Kbd = forwardRef<HTMLElement, KbdProps>(function Kbd({pressed = false, className = '', ...props}, ref) {
  return <kbd {...props} data-pressed={pressed||undefined} ref={ref} className={`ksf-kbd ${className}`.trim()}/>;
});
