import { useEffect, useId, useRef, useState } from 'react';
import Icon from './Icon';

// A glass icon button that opens a small panel under it (alerts, settings).
// Closes on Escape, on a click outside, or when focus leaves it.
export default function Popover({ icon, label, title, dot = false, children }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const escape = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return (
    <div className="popover" ref={box}>
      <button type="button" className="cw-iconbtn" aria-label={label} title={label}
        aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <Icon name={icon} />
        {dot && <span className="cw-iconbtn__dot" aria-hidden="true" />}
      </button>
      {open && (
        <div className="popover__panel" id={id} role="dialog" aria-label={title}>
          <p className="popover__title">{title}</p>
          {children}
        </div>
      )}
    </div>
  );
}
