import * as shared_ui_iconbutton from '@ui/iconbutton';

export function ActionButton({ icon, label, on_click, variant }) {
  return (
    <shared_ui_iconbutton.IconButton
      className={`action-btn${variant ? ` ${variant}` : ''}`}
      icon={icon}
      iconProps={{ size: 14, strokeWidth: 2.2 }}
      title={label}
      label={label}
      onClick={on_click}
    />
  );
}
