/*!
 * pitch.js — 单声部音高检测（YIN / CMNDF 法），无依赖
 * 用法：detectPitch(Float32Array, sampleRate, opts) -> {freq, rms, clarity}
 * 返回 freq=0 表示未检测到稳定音高。
 */
(function (root) {
  'use strict';

  var NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  function freqToMidi(freq) {
    return 69 + 12 * Math.log2(freq / 440);
  }
  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }
  function midiToName(midi) {
    var r = Math.round(midi);
    return NOTE_NAMES[((r % 12) + 12) % 12] + (Math.floor(r / 12) - 1);
  }
  function centsBetween(freq, refFreq) {
    return 1200 * Math.log2(freq / refFreq);
  }

  /**
   * YIN 音高检测（累积均值归一化差分函数 CMNDF）。
   * 对人声、单音乐器较稳；帧长 1024–4096 效果最佳。
   * @param {Float32Array} input 时域采样
   * @param {number} sampleRate 采样率
   * @param {{minFreq?:number,maxFreq?:number,minRms?:number,threshold?:number}} [opts]
   */
  function detectPitch(input, sampleRate, opts) {
    opts = opts || {};
    var minF = opts.minFreq || 70;
    var maxF = opts.maxFreq || 1400;
    var minRms = opts.minRms != null ? opts.minRms : 0.006;
    var threshold = opts.threshold != null ? opts.threshold : 0.15;

    // 降采样到 24kHz 以内，降低差分函数计算量
    var dec = sampleRate > 24000 ? 2 : 1;
    var sr = sampleRate / dec;
    var n = Math.floor(input.length / dec);
    if (n < 128) return { freq: 0, rms: 0, clarity: 0 };

    var x = new Float32Array(n);
    var i, k, s;
    for (i = 0; i < n; i++) {
      s = 0;
      for (k = 0; k < dec; k++) s += input[i * dec + k] || 0;
      x[i] = s / dec;
    }
    var mean = 0;
    for (i = 0; i < n; i++) mean += x[i];
    mean /= n;
    var rms = 0;
    for (i = 0; i < n; i++) {
      x[i] -= mean;
      rms += x[i] * x[i];
    }
    rms = Math.sqrt(rms / n);
    if (rms < minRms) return { freq: 0, rms: rms, clarity: 0 };

    var tauMin = Math.max(2, Math.floor(sr / maxF));
    var tauMax = Math.min(Math.floor(sr / minF), Math.floor(n / 2));
    if (tauMax <= tauMin) return { freq: 0, rms: rms, clarity: 0 };

    // 差分函数 d(tau)
    var d = new Float32Array(tauMax + 1);
    var tau, sum, lim, diff;
    for (tau = 1; tau <= tauMax; tau++) {
      sum = 0;
      lim = n - tau;
      for (i = 0; i < lim; i++) {
        diff = x[i] - x[i + tau];
        sum += diff * diff;
      }
      d[tau] = sum;
    }

    // 累积均值归一化：cm(tau) = d(tau) / ((1/tau) * Σ_{j<=tau} d(j))
    var cm = new Float32Array(tauMax + 1);
    var running = 0;
    cm[0] = 1;
    for (tau = 1; tau <= tauMax; tau++) {
      running += d[tau];
      cm[tau] = running > 0 ? (d[tau] * tau) / running : 1;
    }

    // 找第一个低于阈值的谷；谷底继续下降则继续走
    tau = tauMin;
    while (tau <= tauMax && cm[tau] >= threshold) tau++;
    if (tau > tauMax) {
      // 兜底：取全局最小谷（不清晰则视为无音高）
      var best = Infinity, bestTau = -1;
      for (var t = tauMin; t <= tauMax; t++) {
        if (cm[t] < best) { best = cm[t]; bestTau = t; }
      }
      if (bestTau < 0 || best > 0.45) {
        return { freq: 0, rms: rms, clarity: Math.max(0, 1 - (bestTau < 0 ? 1 : best)) };
      }
      tau = bestTau;
    } else {
      while (tau + 1 <= tauMax && cm[tau + 1] < cm[tau]) tau++;
    }

    // 抛物线插值，细化周期
    var refined = tau;
    if (tau > 1 && tau < tauMax) {
      var y0 = cm[tau - 1], y1 = cm[tau], y2 = cm[tau + 1];
      var denom = y0 - 2 * y1 + y2;
      if (Math.abs(denom) > 1e-12) {
        refined = tau + (0.5 * (y0 - y2)) / denom;
      }
    }

    var freq = sr / refined;
    var clarity = Math.max(0, Math.min(1, 1 - cm[tau]));
    if (!isFinite(freq) || freq < minF * 0.9 || freq > maxF * 1.1) {
      return { freq: 0, rms: rms, clarity: clarity };
    }
    return { freq: freq, rms: rms, clarity: clarity };
  }

  /** 中值滤波：压掉个别跳变帧 */
  function median(nums) {
    var arr = nums
      .filter(function (v) { return v > 0; })
      .slice()
      .sort(function (a, b) { return a - b; });
    if (!arr.length) return 0;
    return arr[Math.floor(arr.length / 2)];
  }

  root.PitchDSP = {
    detectPitch: detectPitch,
    median: median,
    freqToMidi: freqToMidi,
    midiToFreq: midiToFreq,
    midiToName: midiToName,
    centsBetween: centsBetween,
    NOTE_NAMES: NOTE_NAMES
  };
})(typeof window !== 'undefined' ? window : globalThis);
