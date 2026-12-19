// 独立 Electron 页面里的最小 shim：等价于 DSH Client 的 ctx.effect / slots 形状。
// 不定义 window.__petDesktop，因此原版插件走 web 路径（页面内拖拽、位置由页面自己记），
// 不依赖 Tauri 的 /__desktop/* 路由；桌面壳只负责窗口和全局光标喂入。
(function () {
  window.__petCtx = function petCtx() {
    return {
      effect(fn) {
        try { return fn(); } catch (error) { console.error('[xiaohan-shell] ctx.effect failed', error); return () => {}; }
      },
      slots: undefined,
      logger: console,
    };
  };

  // 主进程每 ~50ms 调用一次：喂全局光标给 Live2D 的 __petPointer（视线跟随），
  // 同时告诉主进程这个点是不是交互区（宠物/右键面板/气泡/贴在宠物旁的语音控制条），
  // 主进程据此 setIgnoreMouseEvents。
  window.__xiaohanShellPoint = function (x, y) {
    try { if (typeof window.__petPointer === 'function') window.__petPointer(x, y); } catch { /* ignore */ }
    try {
      const el = document.elementFromPoint(x, y);
      if (!el) return false;
      if (el.closest('[data-xiaohan-chat-root]')) return true;
      if (el.closest('[data-dsh-live2d-pet]')) return true;
      if (el.closest('[data-panel]')) return true;
      if (el.closest('[data-bubble]')) return true;
      return false;
    } catch { return false; }
  };
})();
