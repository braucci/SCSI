/* processo di calcolo separato dall'interfaccia */
importScripts('core.js', 'cases.js', 'engine.js');
var handle = ENGINE.make(function (m, tr) { self.postMessage(m, tr || []); });
self.onmessage = function (e) { handle(e.data); };
