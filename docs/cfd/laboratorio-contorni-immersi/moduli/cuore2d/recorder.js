/* ============================================================================
   REGISTRAZIONE VIDEO
   Via principale: codifica fotogramma per fotogramma (WebCodecs) e multiplazione MP4.
   Ogni fotogramma riceve il proprio istante k/fps: il video scorre a cadenza costante
   qualunque sia stata la velocità del calcolo, e una pausa della simulazione non lascia tracce.
   Ripiego: MediaRecorder sul flusso della tela (cadenza legata al tempo reale).
   ============================================================================ */
'use strict';
var RECORDER = (function () {
  function exact() { return typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined' && typeof Mp4Muxer !== 'undefined'; }
  function realtime() { return typeof MediaRecorder !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream; }
  function candidates(w, h, fps) {
    var mbs = Math.ceil(w / 16) * Math.ceil(h / 16), lv = (mbs <= 8192 && mbs * fps <= 245760) ? '28' : (mbs <= 8704 && mbs * fps <= 522240) ? '2a' : '33';
    return [['avc', 'avc1.6400' + lv, 'H.264'], ['avc', 'avc1.4d00' + lv, 'H.264'], ['avc', 'avc1.4200' + lv, 'H.264'], ['avc', 'avc1.640033', 'H.264'], ['vp9', 'vp09.00.40.08', 'VP9'], ['av1', 'av01.0.08M.08', 'AV1']];
  }
  function pick(w, h, fps, bitrate) {
    var list = candidates(w, h, fps), i = 0;
    function next() {
      if (i >= list.length) return Promise.resolve(null);
      var c = list[i++], cfg = { codec: c[1], width: w, height: h, bitrate: bitrate, framerate: fps };
      return VideoEncoder.isConfigSupported(cfg).then(function (r) { return r && r.supported ? { mux: c[0], name: c[2], cfg: cfg } : next(); }, next);
    }
    return next();
  }
  /* o = { canvas, fps, bitrate, onError }  ->  Promise di una ripresa { add(), wait(), finish(), cancel(), exact, codec } */
  function start(o) {
    var w = o.canvas.width, h = o.canvas.height;
    if (exact()) return pick(w, h, o.fps, o.bitrate).then(function (sel) { return sel ? startExact(o, sel) : (realtime() ? startRealtime(o) : Promise.reject(new Error('nessun codificatore video disponibile'))); });
    if (realtime()) return Promise.resolve(startRealtime(o));
    return Promise.reject(new Error('questo browser non offre la registrazione video'));
  }
  function startExact(o, sel) {
    var w = o.canvas.width, h = o.canvas.height, fps = o.fps, count = 0, failed = null, closed = false;
    var muxer = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: sel.mux, width: w, height: h, frameRate: fps }, fastStart: 'in-memory' });
    var enc = new VideoEncoder({ output: function (chunk, meta) { muxer.addVideoChunk(chunk, meta); }, error: function (e) { failed = e; if (o.onError) o.onError(e); } });
    enc.configure(sel.cfg);
    return {
      exact: true, codec: sel.name, width: w, height: h, fps: fps,
      count: function () { return count; },
      add: function (canvas) {
        if (failed || closed) return;
        var f = new VideoFrame(canvas, { timestamp: Math.round(count * 1e6 / fps), duration: Math.round(1e6 / fps) });
        try { enc.encode(f, { keyFrame: count % (2 * fps) === 0 }); count++; } finally { f.close(); }
      },
      /* contropressione: si risolve quando la coda del codificatore è corta */
      wait: function () { return new Promise(function (res) { (function poll() { if (failed || closed || enc.encodeQueueSize <= 4) res(); else setTimeout(poll, 8); })(); }); },
      finish: function () {
        if (failed) return Promise.reject(failed); closed = true;
        return enc.flush().then(function () { enc.close(); muxer.finalize(); return { blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }), ext: 'mp4', frames: count, seconds: count / fps, codec: sel.name, width: w, height: h, fps: fps, exact: true }; });
      },
      cancel: function () { closed = true; try { enc.close(); } catch (e) { } }
    };
  }
  function startRealtime(o) {
    var types = ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'], type = '', i, count = 0, t0 = performance.now(), chunks = [];
    for (i = 0; i < types.length; i++) if (MediaRecorder.isTypeSupported(types[i])) { type = types[i]; break; }
    var stream = o.canvas.captureStream(0), track = stream.getVideoTracks()[0]; if (!track.requestFrame) { stream = o.canvas.captureStream(o.fps); track = null; }
    var mr = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: o.bitrate } : undefined);
    mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); }; mr.start(500);
    return {
      exact: false, codec: type.indexOf('mp4') >= 0 ? 'H.264' : 'WebM', width: o.canvas.width, height: o.canvas.height, fps: o.fps,
      count: function () { return count; }, add: function () { count++; if (track) track.requestFrame(); }, wait: function () { return Promise.resolve(); },
      finish: function () { var secs = (performance.now() - t0) / 1000; return new Promise(function (res) { mr.onstop = function () { res({ blob: new Blob(chunks, { type: type || 'video/webm' }), ext: type.indexOf('mp4') >= 0 ? 'mp4' : 'webm', frames: count, seconds: secs, codec: type.indexOf('mp4') >= 0 ? 'H.264' : 'WebM', width: o.canvas.width, height: o.canvas.height, fps: o.fps, exact: false }); }; mr.stop(); }); },
      cancel: function () { try { mr.onstop = null; mr.stop(); } catch (e) { } }
    };
  }
  return { start: start, exact: exact, available: function () { return exact() || realtime(); } };
})();
