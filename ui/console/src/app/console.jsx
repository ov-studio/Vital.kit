import * as react                from 'react';
import * as lucide               from 'lucide-react';
import * as app_config           from './config';
import * as app_util             from './util';
import * as app_components       from './components';
import * as shared_ui_badge      from '../../../../shared/ui/badge/index.jsx';
import * as shared_ui_iconbutton from '../../../../shared/ui/iconbutton/index.jsx';

const post = (action, extra) => ipc.postMessage(JSON.stringify({ action, ...extra }));

export const Console = () => {
  const [logs, set_logs] = react.useState([]);
  const [seed_meta, set_seed_meta] = react.useState({});
  const [command_input, set_command_input] = react.useState('');
  const [is_dragging, set_is_dragging] = react.useState(false);
  const [command_history, set_command_history] = react.useState([]);
  const [history_index, set_history_index] = react.useState(-1);
  const [temp_input, set_temp_input] = react.useState('');
  const [position, set_position] = react.useState(app_config.DEFAULT_POSITION);
  const [bind_key, set_bind_key] = react.useState(null);
  const [size, set_size] = react.useState({ width: '800px', height: '360px' });

  const console_ref = react.useRef(null);
  const log_body_ref = react.useRef(null);
  const input_ref = react.useRef(null);
  const group_map_ref = react.useRef(new Map());
  const drag_offset_ref = react.useRef({ x: 0, y: 0 });
  const seed_meta_ref = react.useRef(seed_meta);
  const pinned_ref = react.useRef(true);
  const last_scroll_top_ref = react.useRef(0);
  const scroll_idle_ref = react.useRef(null);
  const logs_ref = react.useRef([]);
  const pending_ref = react.useRef([]);
  const flush_timer_ref = react.useRef(null);
  const log_id_ref = react.useRef(0);

  // add_log only accepts types present in seed_meta, so seed_meta is the full set of levels.
  const level_types = react.useMemo(
    () => Object.keys(seed_meta).sort((a, b) => (seed_meta[a]?.priority ?? 99) - (seed_meta[b]?.priority ?? 99)),
    [seed_meta]
  );

  const [deactivated, set_deactivated] = react.useState(() => new Set());
  const active_filters = react.useMemo(
    () => new Set(level_types.filter(t => !deactivated.has(t))),
    [level_types, deactivated]
  );

  const log_counts = react.useMemo(() => {
    const counts = Object.fromEntries(level_types.map(t => [t, 0]));
    logs.forEach(log => { counts[log.type]++; });
    return counts;
  }, [logs, level_types]);

  // Hidden (filtered-out) rows are not rendered at all, instead of staying in the DOM as display:none.
  const visible_logs = react.useMemo(
    () => logs.filter(log => active_filters.has(log.type)),
    [logs, active_filters]
  );

  const total_count = react.useMemo(() => Object.values(log_counts).reduce((s, c) => s + c, 0), [log_counts]);

  const handle_scroll = react.useCallback(() => {
    const el = log_body_ref.current;
    if (!el) return;

    if (el.scrollTop < last_scroll_top_ref.current) pinned_ref.current = false;
    last_scroll_top_ref.current = el.scrollTop;
    clearTimeout(scroll_idle_ref.current);
    scroll_idle_ref.current = setTimeout(() => {
      const near_bottom = el.scrollHeight - el.scrollTop - el.clientHeight < 30;
      if (near_bottom) pinned_ref.current = true;
    }, 150);
  }, []);

  const handle_log_mousedown = react.useCallback((e) => {
    const el = log_body_ref.current;
    if (!el) return;

    const scrollbar_width = el.offsetWidth - el.clientWidth;
    const rect = el.getBoundingClientRect();
    const clicked_scrollbar = scrollbar_width > 0 && e.clientX >= rect.right - scrollbar_width;
    if (e.button === 1 || clicked_scrollbar) pinned_ref.current = false;
  }, []);

  // Incoming logs are queued and applied in ONE state update per flush. A flood of prints
  // (hundreds per second) therefore costs a single re-render per flush instead of one per log.
  const flush_logs = react.useCallback(() => {
    flush_timer_ref.current = null;
    const batch = pending_ref.current;
    if (!batch.length) return;
    pending_ref.current = [];

    const now = Date.now();
    const groups = group_map_ref.current;
    for (const [k, g] of groups)
      if (now >= g.expires_at) groups.delete(k);

    const next = logs_ref.current.slice();
    for (const { mode, message, ts } of batch) {
      const key = `${mode}:${message}`;
      const existing = groups.get(key);
      if (existing) {
        existing.count++;
        existing.expires_at = now + app_config.LOG_DEBOUNCE;
        const idx = next.lastIndexOf(existing.log);
        if (idx !== -1) {
          const updated = { ...existing.log, repeat_count: existing.count, timestamp: ts };
          next[idx] = updated;
          existing.log = updated;
        }
      }
      else {
        const new_log = { id: ++log_id_ref.current, type: mode, message, timestamp: ts, repeat_count: 1 };
        next.push(new_log);
        groups.set(key, { log: new_log, count: 1, expires_at: now + app_config.LOG_DEBOUNCE });
      }
    }

    if (next.length > app_config.LOG_LIMIT) {
      const dropped = new Set(next.splice(0, next.length - app_config.LOG_LIMIT));
      for (const [k, g] of groups)
        if (dropped.has(g.log)) groups.delete(k);
    }

    logs_ref.current = next;
    set_logs(next);
  }, []);

  const add_log = react.useCallback((entry, meta) => {
    if (!entry.mode || !entry.message) return;
    if (!meta?.[entry.mode]) return;

    pending_ref.current.push({
      mode: entry.mode,
      message: entry.message,
      ts: entry.timestamp || new Date().toTimeString().slice(0, 8)
    });
    // setTimeout (not rAF) so logs still flush while the webview is hidden.
    if (flush_timer_ref.current === null) flush_timer_ref.current = setTimeout(flush_logs, 33);
  }, [flush_logs]);

  const clear_logs = react.useCallback(() => {
    // Drop anything still queued so old logs can't reappear after the clear.
    clearTimeout(flush_timer_ref.current);
    flush_timer_ref.current = null;
    pending_ref.current = [];
    group_map_ref.current.clear();
    logs_ref.current = [];
    pinned_ref.current = true;
    last_scroll_top_ref.current = 0;
    set_logs([]);
    post('clear');
  }, []);

  const handle_message = react.useCallback((e) => {
    const data = JSON.parse(e.detail);
    if (data.action === 'init') {
      if (data.types && typeof data.types === 'object') { seed_meta_ref.current = data.types; set_seed_meta(data.types); }
      if (data.bind) set_bind_key(data.bind);
    }
    else if (data.action === 'print') add_log(data, seed_meta_ref.current);
    else if (data.action === 'clear') clear_logs();
  }, [add_log, clear_logs]);

  const handle_command = react.useCallback((command) => {
    const message = command.trim();
    if (!message) return;

    set_command_history(prev => prev[prev.length - 1] !== message ? [...prev, message] : prev);
    set_history_index(-1);
    set_temp_input('');
    post('input', { message });
  }, []);

  const handle_send = react.useCallback(() => {
    if (!command_input.trim()) return;
    handle_command(command_input);
    set_command_input('');
    input_ref.current?.focus();
  }, [command_input, handle_command]);

  const handle_key_down = react.useCallback((e) => {
    if (bind_key && e.key === to_key(bind_key)) {
      e.preventDefault();
      return;
    }
    if (document.activeElement !== input_ref.current) return;

    if (e.key === 'Enter') handle_send();
    else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!command_history.length) return;
      if (history_index === -1) set_temp_input(command_input);
      const idx = history_index === -1 ? command_history.length - 1 : Math.max(0, history_index - 1);
      set_history_index(idx);
      set_command_input(command_history[idx]);
    }
    else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (history_index === -1) return;
      const idx = history_index + 1;
      if (idx >= command_history.length) { set_history_index(-1); set_command_input(temp_input); }
      else { set_history_index(idx); set_command_input(command_history[idx]); }
    }
  }, [command_input, command_history, history_index, temp_input, handle_send, bind_key]);

  const toggle_filter = react.useCallback((type) => set_deactivated(prev => {
    if (type === 'all') return level_types.every(t => !prev.has(t)) ? new Set(level_types) : new Set();
    const next = new Set(prev);
    if (!next.delete(type)) next.add(type);
    return next;
  }), [level_types]);

  const handle_mouse_down = react.useCallback((e) => {
    if (e.target.closest('.action-btn, .filter, .input-send-btn, .console-cmd')) return;

    e.preventDefault();
    set_is_dragging(true);
    const rect = console_ref.current.getBoundingClientRect();
    drag_offset_ref.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }, []);

  const handle_resize_start = react.useCallback((e) => {
    e.preventDefault(); e.stopPropagation();
    const { clientX: sx, clientY: sy } = e;
    const { width: sw, height: sh } = console_ref.current.getBoundingClientRect();
    const on_move = (e) => set_size({ width: Math.max(400, sw + e.clientX - sx) + 'px', height: Math.max(260, sh + e.clientY - sy) + 'px' });
    const on_end = () => { document.removeEventListener('mousemove', on_move); document.removeEventListener('mouseup', on_end); };
    document.addEventListener('mousemove', on_move);
    document.addEventListener('mouseup', on_end);
  }, []);

  // Stick to the bottom once per render (instead of forcing a layout every animation frame).
  react.useLayoutEffect(() => {
    const el = log_body_ref.current;
    if (el && pinned_ref.current) el.scrollTop = el.scrollHeight;
  }, [visible_logs]);

  react.useEffect(() => () => clearTimeout(flush_timer_ref.current), []);

  react.useEffect(() => {
    if (!is_dragging) return;

    const on_move = (e) => set_position({ x: e.clientX - drag_offset_ref.current.x, y: e.clientY - drag_offset_ref.current.y });
    const on_up   = () => set_is_dragging(false);
    document.addEventListener('mousemove', on_move);
    document.addEventListener('mouseup', on_up);
    return () => { document.removeEventListener('mousemove', on_move); document.removeEventListener('mouseup', on_up); };
  }, [is_dragging]);

  react.useEffect(() => {
    document.addEventListener('message', handle_message);
    return () => document.removeEventListener('message', handle_message);
  }, [handle_message]);

  // dev-only: signals the test harness (see main.jsx) that it's safe to send
  // fake events now that the 'message' listener is attached. Fires once on
  // mount. Harmless in production - nothing listens for it inside Godot.
  react.useEffect(() => {
    window.dispatchEvent(new Event('console-mounted'));
  }, []);

  react.useEffect(() => {
    document.addEventListener('keydown', handle_key_down);
    return () => document.removeEventListener('keydown', handle_key_down);
  }, [handle_key_down]);

  react.useEffect(() => {
    const on_visible = (e) => { if (e.detail.visible) input_ref.current?.focus(); };
    post('ready');
    window.addEventListener('webview:visible', on_visible);
    return () => window.removeEventListener('webview:visible', on_visible);
  }, []);

  return (
    <div ref={console_ref} className="console" style={{ left: `${position.x}px`, top: `${position.y}px`, width: size.width, height: size.height }}>
      <div className={`header ${is_dragging ? 'dragging' : ''}`} onMouseDown={handle_mouse_down}>
        <div className="header-top">
          <shared_ui_badge.Badge className="console-badge">Console</shared_ui_badge.Badge>
          <span className="count">#{total_count}</span>
        </div>
        <div className="header-bottom">
          <div className="filters">
            <app_components.FilterButton
              type="all"
              label="All"
              count={total_count}
              is_active={active_filters.size === level_types.length}
              on_click={() => toggle_filter('all')}
              color={[100, 220, 190]}
            />
            {level_types.map(type => (
              <app_components.FilterButton
                key={type}
                type={type}
                label={seed_meta[type]?.label ?? type}
                count={log_counts[type]}
                is_active={active_filters.has(type)}
                on_click={() => toggle_filter(type)}
                color={seed_meta[type]?.color ?? [220, 220, 220]}
              />
            ))}
          </div>
          <div className="tabbar-actions">
            <app_components.ActionButton icon={lucide.RotateCcw} label="Reset" on_click={() => set_position(app_config.DEFAULT_POSITION)}/>
            <app_components.ActionButton icon={lucide.Trash2} label="Clear" on_click={clear_logs}/>
          </div>
        </div>
      </div>

      <div className="log-section">
        <div ref={log_body_ref} className="log-body" onScroll={handle_scroll} onMouseDown={handle_log_mousedown}>
          {logs.length === 0 ? (
            <div className="log-empty">
              <span className="slabel">No logs yet</span>
              <span>Messages from the runtime will appear here</span>
            </div>
          ) : visible_logs.map(log => {
            const meta = seed_meta[log.type] ?? {};
            return (
              <app_components.LogRow
                key={log.id}
                type={log.type}
                badge={meta.badge}
                color={meta.color}
                timestamp={log.timestamp}
                message={log.message}
                repeat_count={log.repeat_count}
              />
            );
          })}
        </div>
      </div>

      <div className="input-bar">
        <div className="ui-search console-cmd">
          <span className="input-prompt" aria-hidden="true">❯</span>
          <input
            ref={input_ref}
            type="text"
            value={command_input}
            onChange={(e) => set_command_input(e.target.value)}
            placeholder="Enter command or expression…"
            aria-label="Command"
            autoComplete="off"
            spellCheck="false"
            autoCorrect="off"
            autoCapitalize="off"
          />
        </div>
        <shared_ui_iconbutton.IconButton
          className={`input-send-btn${command_input.trim() ? ' active' : ''}`}
          icon={lucide.SendHorizontal}
          iconProps={{ size: 13, strokeWidth: 2.5, fill: "currentColor" }}
          title="Send"
          onClick={handle_send}
        />
      </div>

      <div className="resize-handle" onMouseDown={handle_resize_start}/>
    </div>
  );
};