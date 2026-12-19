(function () {
  const started = Date.now();
  async function waitForExports(timeoutMs) {
    while (Date.now() - started < timeoutMs) {
      const table = window.__pluginExports;
      if (table && table['xiaohan-live2d-pet']) return table['xiaohan-live2d-pet'];
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return undefined;
  }
  (async () => {
    const plugin = await waitForExports(20000);
    if (!plugin) throw new Error('plugin export missing: ' + (window.__bootError || 'timeout'));
    plugin.apply(window.__petCtx());
    window.__xiaohanShellBooted = true;
    console.log('[xiaohan-shell] boot ok in ' + (Date.now() - started) + 'ms');
  })().catch((error) => {
    window.__xiaohanShellBootError = String((error && error.stack) || error);
    console.error('[xiaohan-shell] boot failed', error);
  });
})();
