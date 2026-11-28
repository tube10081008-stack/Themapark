/* Metaverse startup: local dependencies, bounded loading, actionable failure. */
(function () {
  'use strict';
  var panel = document.getElementById('loading');
  var message = document.getElementById('loadMessage');
  var actions = document.getElementById('loadActions');
  var timer;
  function fail(text) {
    clearTimeout(timer); panel.hidden = false; message.textContent = text;
    actions.hidden = false; panel.setAttribute('role', 'alert');
  }
  window.BongplayMetaverseBoot = {
    fail: fail,
    ready: function () { clearTimeout(timer); panel.hidden = true; actions.hidden = true; }
  };
  document.getElementById('retryMetaverse').addEventListener('click', function () { location.reload(); });
  window.addEventListener('error', function (event) {
    if (event.filename && /bongplay-metaverse|three-0\.160\.0/.test(event.filename)) {
      fail('3D 화면을 실행하지 못했어요. 브라우저를 업데이트하거나 Chrome·Edge·Safari에서 다시 열어 주세요.');
    }
  });
  timer = setTimeout(function () { fail('3D 화면을 불러오는 데 시간이 오래 걸리고 있어요. 연결 상태를 확인하고 다시 시도해 주세요.'); }, 20000);
  var supported = false;
  try {
    var probe = document.createElement('canvas');
    var gl = probe.getContext('webgl2') || probe.getContext('webgl');
    supported = !!gl;
    if (gl) { var ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); }
  } catch (error) { supported = false; }
  if (!supported) {
    fail('이 브라우저에서 3D 화면을 실행할 수 없어요. 브라우저의 그래픽 가속 설정을 확인하거나 다른 브라우저에서 열어 주세요.');
    return;
  }
  // Dynamic module import keeps dependency failures inside this error handler.
  import('./bongplay-metaverse.js').catch(function (error) {
    console.error('[Bongplay metaverse]', error);
    fail('3D 화면을 불러오지 못했어요. 연결 상태를 확인한 뒤 다시 시도해 주세요. 계속되면 브라우저를 업데이트해 주세요.');
  });
})();
