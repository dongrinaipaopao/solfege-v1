/* 练习记录本地存储（localStorage，保留最近 50 条） */
(function (root) {
  'use strict';

  var KEY = 'solfege_records_v1';

  function load() {
    try {
      var raw = root.localStorage ? root.localStorage.getItem(KEY) : null;
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function add(rec) {
    var arr = load();
    arr.push(rec);
    arr = arr.slice(-50);
    try {
      if (root.localStorage) root.localStorage.setItem(KEY, JSON.stringify(arr));
    } catch (e) { /* 隐私模式等忽略 */ }
    return arr;
  }

  function clear() {
    try {
      if (root.localStorage) root.localStorage.removeItem(KEY);
    } catch (e) { /* ignore */ }
  }

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function fmtDate(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  root.SolfegeStore = { load: load, add: add, clear: clear, fmtDate: fmtDate };
})(typeof window !== 'undefined' ? window : globalThis);
