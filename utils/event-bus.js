/**
 * 轻量事件总线，用于服务层向活跃页面推送状态更新
 */

const listeners = Object.create(null);

function on(event, handler) {
  if (!listeners[event]) listeners[event] = new Set();
  listeners[event].add(handler);
  return () => off(event, handler);
}

function off(event, handler) {
  if (listeners[event]) {
    listeners[event].delete(handler);
  }
}

function emit(event, payload) {
  const set = listeners[event];
  if (!set) return;
  Array.from(set).forEach((fn) => {
    try {
      fn(payload);
    } catch (err) {
      console.error(`[EventBus] handler error on ${event}:`, err);
    }
  });
}

module.exports = { on, off, emit };
