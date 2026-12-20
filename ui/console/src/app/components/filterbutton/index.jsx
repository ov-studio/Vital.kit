import * as app_util from '../../core/util.js';

export function FilterButton({ type, label, count, is_active, on_click, color, bg_alpha, border_alpha }) {
  return (
    <button
      type="button"
      className={`filter${is_active ? ' active' : ''}`}
      data-type={type}
      onClick={on_click}
      style={app_util.color_style(color, { bg_alpha, border_alpha })}
    >
      {label}
      {count > 0 && <span className="filter-count"> ({count})</span>}
    </button>
  );
}
