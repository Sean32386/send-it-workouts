/* Send It Voice Parser: turns messy speech-to-text into a set to log. Works in the browser (window.VoiceParser) and in Node (module.exports). */
(function (root) {
  'use strict';
  var ONES = { zero: 0, oh: 0, one: 1, a: 1, two: 2, to: 2, too: 2, three: 3, four: 4, for_: 4, five: 5, six: 6, seven: 7, eight: 8, ate: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
  var TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  var ORD = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, '1st': 1, '2nd': 2, '3rd': 3, '4th': 4, '5th': 5, '6th': 6 };
  var STRICT_ONES = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };

  // exercise groups: spoken pattern -> pattern that the plan's exercise name must contain
  var GROUPS = [
    { id: 'deadbug', say: /\bdead ?bugs?\b/, ex: /dead ?bug/ },
    { id: 'bench', say: /\bbench(ed|ing|es)?\b|\bbench press(ed)?\b/, ex: /bench/ },
    { id: 'pullup', say: /\b(pull|pulled|pool) ?ups?\b|\bchin ?ups?\b/, ex: /pull[- ]?up|chin[- ]?up/ },
    { id: 'dip', say: /\bdips?\b|\bdipped\b/, ex: /\bdips?\b/ },
    { id: 'row', say: /\brows?\b|\browed\b|\browing\b/, ex: /\brows?\b/ },
    { id: 'rdl', say: /\brdls?\b|\br d l\b|\bromanian\b|\bdead ?lifts?\b|\bdeadlifted\b/, ex: /rdl|romanian|deadlift/ },
    { id: 'wallsit', say: /\bwall ?sits?\b|\bwall ?sat\b|\bspanish (squat|hold)s?\b|\bspanish\b|\bisometric\b/, ex: /wall sit|spanish/ },
    { id: 'tke', say: /\btkes?\b|\bt k e\b|\bterminal\b|\bknee extensions?\b|\bt k es\b/, ex: /tke|terminal knee/ },
    { id: 'hip', say: /\bhip thrusts?\b|\bglute bridges?\b|\bbridges?\b|\bthrusts?\b|\bhip thrusted\b/, ex: /hip thrust|glute bridge|bridge/ },
    { id: 'calf', say: /\bcalf\b|\bcalves\b|\bcalf raises?\b/, ex: /calf/ },
    { id: 'tib', say: /\btibs?\b|\btibialis\b|\btibia\b/, ex: /tib/ },
    { id: 'face', say: /\bface ?pulls?\b|\bface ?pulled\b/, ex: /face pull/ },
    { id: 'pallof', say: /\bpallof\b|\bpal+ ?[ao]f+s?\b|\bpaloff\b|\bpalov\b|\bpal off\b|\bpilot press\b/, ex: /pallof/ },
    { id: 'clam', say: /\bclam ?shells?\b|\bclams?\b|\babductions?\b|\bhip abduction\b/, ex: /clam|abduction/ },
    { id: 'squat', say: /\bsquats?\b|\bsquatted\b/, ex: /squat/ },
    { id: 'ohp', say: /\boverhead\b|\bohp\b|\bmilitary\b|\bshoulder press\b/, ex: /overhead|ohp|military|shoulder press/ },
    { id: 'curl', say: /\bcurls?\b|\bcurled\b/, ex: /curl/ },
    { id: 'walk', say: /\bwalk(ed|ing)?\b/, ex: /walk/ }
  ];
  var STOP = { the: 1, and: 1, with: 1, just: 1, did: 1, got: 1, hit: 1, set: 1, sets: 1, rep: 1, reps: 1, lb: 1, lbs: 1, pound: 1, pounds: 1, for: 1, at: 1, of: 1, my: 1, on: 1, or: 1,
    warm: 1, up: 1, plus: 1, seconds: 1, second: 1, sec: 1, secs: 1, hold: 1, holds: 1, banded: 1, band: 1, standing: 1, straight: 1, knee: 1, if: 1, you: 1, can: 1, side: 1, leg: 1, arm: 1, per: 1, each: 1 };

  function words(s) {
    return String(s || '').toLowerCase()
      .replace(/(\d),(\d{3})/g, '$1$2')
      .replace(/[$€£]/g, ' ')
      .replace(/(\d)\s*(lbs?|pounds?|kg|x|reps?|secs?|s)\b/g, '$1 $2')
      .replace(/(\d)x(\d)/g, '$1 x $2')
      .replace(/(\d)\s*[*×]\s*(\d)/g, '$1 x $2')
      .replace(/[-\u2013\u2014]/g, ' ')
      .replace(/[^a-z0-9.+' ]/g, ' ')
      .replace(/'s\b/g, 's').replace(/'/g, '')
      .replace(/\+/g, ' plus ')
      .replace(/\s+/g, ' ').trim();
  }
  function stem(w) { return w.replace(/(ings|ing|ed|es|s)$/, ''); }

  // Convert number words to digits. "two twenty five" -> 225, "one ninety five" -> 195, "a hundred and ninety five" -> 195.
  function numberize(toks) {
    var out = [], i = 0;
    function isOne(t) { return t in STRICT_ONES; }
    function val(t) { if (/^\d+(\.\d+)?$/.test(t)) return Number(t); if (t in TENS) return TENS[t]; if (t in ONES && t !== 'a' && t !== 'to' && t !== 'too' && t !== 'ate' && t !== 'oh') return ONES[t]; return null; }
    while (i < toks.length) {
      var t = toks[i];
      // "a hundred", "one hundred and ninety five"
      if ((isOne(t) || t === 'a' || /^\d$/.test(t)) && toks[i + 1] === 'hundred') {
        var n = (t === 'a' ? 1 : (/^\d$/.test(t) ? Number(t) : STRICT_ONES[t])) * 100; i += 2;
        if (toks[i] === 'and') i++;
        var r = readTens(i); if (r) { n += r.v; i = r.i; }
        out.push(String(n)); continue;
      }
      if (t === 'hundred') { var n2 = 100; i++; if (toks[i] === 'and') i++; var r2 = readTens(i); if (r2) { n2 += r2.v; i = r2.i; } out.push(String(n2)); continue; }
      // lifter talk: "one thirty five" = 135, "two twenty five" = 225, "one oh five" = 105
      if ((isOne(t) || /^[1-9]$/.test(t)) && toks[i + 1] && (toks[i + 1] in TENS || (toks[i + 1] in ONES && ONES[toks[i + 1]] >= 10 && toks[i + 1] !== 'ten') || (toks[i + 1] === 'oh' && toks[i + 2] in STRICT_ONES))) {
        var h = /^\d$/.test(t) ? Number(t) : STRICT_ONES[t];
        if (toks[i + 1] === 'oh') { out.push(String(h * 100 + STRICT_ONES[toks[i + 2]])); i += 3; continue; }
        var r3 = readTens(i + 1);
        out.push(String(h * 100 + r3.v)); i = r3.i; continue;
      }
      var r4 = readTens(i);
      if (r4) { out.push(String(r4.v)); i = r4.i; continue; }
      out.push(t); i++;
    }
    function readTens(j) {
      var a = toks[j]; if (a == null) return null;
      if (a in TENS) { var v = TENS[a]; j++; if (toks[j] in STRICT_ONES) { v += STRICT_ONES[toks[j]]; j++; } return { v: v, i: j }; }
      if (a in ONES && a !== 'a' && a !== 'to' && a !== 'too' && a !== 'ate' && a !== 'oh') return { v: ONES[a], i: j + 1 };
      if (/^\d+(\.\d+)?$/.test(a)) return { v: Number(a), i: j + 1 };
      return null;
    }
    return out;
  }

  function isTimed(ex) { return !!ex && /\b(sec|secs|seconds?|min|mins|minutes?)\b|\bhold\b|wall sit|plank/i.test((ex.reps || '') + ' ' + (ex.name || '')); }

  function matchExercise(clean, list) {
    var best = -1, bestScore = 0, spoken = clean.split(' ');
    var groups = GROUPS.filter(function (g) { return g.say.test(clean); });
    list.forEach(function (ex, i) {
      var name = String(ex.name || '').toLowerCase(), score = 0;
      if (/gate check|roadmap|recovery|rest and|circuit/.test(name)) score -= 4;
      groups.forEach(function (g) { if (g.ex.test(name)) score += 10; });
      var nw = name.replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(function (w) { return w.length > 2 && !STOP[w]; }).map(stem);
      spoken.forEach(function (w) { if (w.length > 2 && !STOP[w] && nw.indexOf(stem(w)) >= 0) score += 1.5; });
      if (score <= 0) return;
      var warmName = /warm/.test(name), warmSaid = /\bwarm/.test(clean);
      if (warmName && !warmSaid) score -= 3; if (warmName && warmSaid) score += 3;
      if (/weighted/.test(name) && /\b(weighted|plus)\b/.test(clean)) score += 3;
      if (ex.open > 0) score += 0.5;
      if (score > bestScore) { bestScore = score; best = i; }
    });
    return bestScore >= 1.5 ? best : -1;
  }

  // list: [{name, reps, open}] for the selected day. Returns {kind:'log'|'done'|'undo'|'none', ...}
  function parse(text, list) {
    list = list || [];
    var raw = String(text || ''), clean = words(raw);
    clean = (' ' + clean + ' ')
      .replace(/\b(i just|i did|i got|i hit|just did|just got|just hit|i have|i've|ive|i|just|did|got|hit|that's it|thats it|that is it|okay|ok|um|uh|like|so|log|logged|please|hey|mick)\b/g, ' ')
      .replace(/\s+/g, ' ').trim();
    var res = { kind: 'none', heard: raw, clean: clean, exIndex: -1, set: null, weight: null, reps: null, seconds: null, bodyweight: false, plus: false };
    if (/^(undo|undo that|undo it|scratch that|delete that|delete last|cancel that|take that back|oops|undo last( set)?|remove that)$/.test(clean) || /^undo\b/.test(clean)) { res.kind = 'undo'; return res; }
    if (/^(the )?(next )?(set )?(is )?(done|finished|complete|completed|good)( set)?$/.test(clean) || /^(check( it)? off|next set|check)$/.test(clean)) { res.kind = 'done'; return res; }

    var toks = numberize(clean.split(' ').filter(Boolean));
    var ex = -1;
    // set number: "set 2", "set number two", "second set", "2nd set"
    for (var i = 0; i < toks.length; i++) {
      if (toks[i] === 'set' && toks[i + 1] === 'number' && /^\d+$/.test(toks[i + 2] || '')) { res.set = Number(toks[i + 2]); toks.splice(i, 3); i--; continue; }
      if (toks[i] === 'set' && /^\d+$/.test(toks[i + 1] || '') && Number(toks[i + 1]) <= 10) { res.set = Number(toks[i + 1]); toks.splice(i, 2); i--; continue; }
      if (toks[i] in ORD && toks[i + 1] === 'set') { res.set = ORD[toks[i]]; toks.splice(i, 2); i--; continue; }
    }
    if (/\b(body ?weight|bw|bodyweight)\b/.test(toks.join(' '))) res.bodyweight = true;
    var joined = toks.join(' ');
    ex = matchExercise(joined.replace(/\b\d+(\.\d+)?\b/g, ' ').replace(/\s+/g, ' '), list);
    var exObj = ex >= 0 ? list[ex] : null;

    // pull out numbers with their labels
    var nums = [];
    for (var j = 0; j < toks.length; j++) {
      var t = toks[j];
      if (!/^\d+(\.\d+)?$/.test(t)) continue;
      var v = Number(t), next = toks[j + 1] || '', prev = toks[j - 1] || '', label = '';
      if (/^(lbs?|pounds?|pound|kg)$/.test(next)) label = 'w';
      else if (/^(reps?|times|rep|repetitions?)$/.test(next)) label = 'r';
      else if (/^(seconds?|secs?|s)$/.test(next)) label = 's';
      else if (/^(minutes?|mins?)$/.test(next)) { label = 's'; v = v * 60; }
      if (prev === 'plus') { label = label === 'r' ? 'r' : 'w'; res.plus = true; }
      nums.push({ v: v, label: label, sep: /^(for|x|by|times)$/.test(next) });
    }
    if (/\ba minute\b/.test(joined) && !nums.some(function (n) { return n.label === 's'; })) nums.push({ v: 60, label: 's' });

    var timed = isTimed(exObj);
    nums.forEach(function (n) {
      if (n.label === 'w' && res.weight == null) res.weight = n.v;
      else if (n.label === 'r' && res.reps == null) res.reps = n.v;
      else if (n.label === 's' && res.seconds == null) res.seconds = n.v;
    });
    var free = nums.filter(function (n) { return !n.label; });
    if (free.length) {
      if (timed && res.seconds == null && free.length === 1 && res.weight == null) res.seconds = free[0].v;
      else if (res.weight == null && res.reps == null && free.length >= 2) { res.weight = free[0].v; res.reps = free[1].v; }
      else if (res.weight != null && res.reps == null) res.reps = free[0].v;
      else if (res.reps != null && res.weight == null) res.weight = free[0].v;
      else if (free.length === 1 && res.weight == null && res.reps == null) {
        // one bare number: big numbers are pounds, small ones are reps ("dips 12", "bench 195")
        if (free[0].v >= 40 && !timed) res.weight = free[0].v; else if (timed) res.seconds = free[0].v; else res.reps = free[0].v;
      }
    }
    if (res.bodyweight && res.weight == null) res.weight = 0;
    if (timed && res.seconds == null && res.reps != null && !/rep/.test(joined)) { res.seconds = res.reps; res.reps = null; }
    res.exIndex = ex;
    if (ex >= 0 || res.weight != null || res.reps != null || res.seconds != null) res.kind = 'log';
    if (/^(done|finished)\b|\b(done|finished)$/.test(clean) && res.reps == null && res.weight == null && res.seconds == null) res.kind = 'done';
    return res;
  }

  // Short human summary: "195 x 5", "BW x 10", "45 sec"
  function describe(r) {
    if (r.seconds != null) return r.seconds + ' sec';
    var w = r.weight == null ? '' : (r.weight === 0 ? 'BW' : (r.plus ? '+' : '') + r.weight);
    if (w && r.reps != null) return w + ' x ' + r.reps;
    if (r.reps != null) return r.reps + ' reps';
    if (w) return w + ' lb';
    return '';
  }

  var api = { parse: parse, describe: describe, words: words, numberize: numberize, isTimed: isTimed };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.VoiceParser = api;
})(typeof window !== 'undefined' ? window : this);
