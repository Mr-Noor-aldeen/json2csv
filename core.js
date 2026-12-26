/* Turning JSON into CSV, with nested objects flattened into columns. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.JSON2CSV = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function parseJson(text) {
    var source = String(text == null ? '' : text).trim();
    if (source === '') return { error: 'Nothing to read yet.' };
    try {
      return { value: JSON.parse(source), error: null };
    } catch (err) {
      return { error: 'That is not valid JSON: ' + err.message };
    }
  }

  // Finds the array of records inside whatever was pasted: an array, one object, or an object with one array inside it.
  function findRecords(value) {
    if (Array.isArray(value)) {
      return { records: value, note: null };
    }
    if (value && typeof value === 'object') {
      var keys = Object.keys(value);
      var arrayKeys = keys.filter(function (key) { return Array.isArray(value[key]); });
      if (arrayKeys.length === 1) {
        return { records: value[arrayKeys[0]], note: 'Read the records from "' + arrayKeys[0] + '".' };
      }
      return { records: [value], note: 'One object, so one row.' };
    }
    return { error: 'That JSON is a single value, not a list of records.' };
  }

  function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function flatten(value, options, prefix, out) {
    options = options || {};
    out = out || {};
    var separator = options.separator === undefined ? '.' : options.separator;
    var maxDepth = options.maxDepth === undefined ? 10 : options.maxDepth;

    if (isPlainObject(value)) {
      var keys = Object.keys(value);
      if (!keys.length && prefix) { out[prefix] = ''; return out; }
      keys.forEach(function (key) {
        var name = prefix ? prefix + separator + key : key;
        flatten(value[key], { separator: separator, maxDepth: maxDepth, arrayMode: options.arrayMode }, name, out);
      });
      return out;
    }

    if (Array.isArray(value)) {
      var primitives = value.every(function (item) { return item === null || typeof item !== 'object'; });
      if (primitives) {
        // A list of plain values becomes one cell, joined, so nothing is lost and the column stays a column.
        out[prefix] = value.map(function (item) {
          return item === null ? '' : String(item);
        }).join(options.arrayJoiner === undefined ? '; ' : options.arrayJoiner);
        return out;
      }
      value.forEach(function (item, index) {
        flatten(item, { separator: separator, maxDepth: maxDepth, arrayMode: options.arrayMode }, prefix + separator + index, out);
      });
      return out;
    }

    out[prefix] = value === null || value === undefined ? '' : String(value);
    return out;
  }

  function toRows(records, options) {
    var headers = [];
    var seen = Object.create(null);
    var flattened = records.map(function (record) {
      var flat = isPlainObject(record)
        ? flatten(record, options)
        : (function () { var single = {}; single.value = record === null || record === undefined ? '' : String(record); return single; })();
      Object.keys(flat).forEach(function (key) {
        if (!seen[key]) { seen[key] = true; headers.push(key); }
      });
      return flat;
    });

    var rows = [headers];
    flattened.forEach(function (flat) {
      rows.push(headers.map(function (header) {
        return flat[header] === undefined ? '' : flat[header];
      }));
    });
    return { rows: rows, headers: headers, recordCount: records.length };
  }

  function quote(cell, delimiter) {
    var text = cell == null ? '' : String(cell);
    var needs = text.indexOf('"') > -1 || text.indexOf('\n') > -1 || text.indexOf('\r') > -1 || text.indexOf(delimiter) > -1;
    return needs ? '"' + text.replace(/"/g, '""') + '"' : text;
  }

  function toCsv(rows, options) {
    options = options || {};
    var delimiter = options.delimiter === undefined ? ',' : options.delimiter;
    return rows.map(function (row) {
      return row.map(function (cell) { return quote(cell, delimiter); }).join(delimiter);
    }).join('\n');
  }

  function jsonToCsv(text, options) {
    options = options || {};
    var parsed = parseJson(text);
    if (parsed.error) return { csv: '', rowCount: 0, columns: [], error: parsed.error, note: null };

    var found = findRecords(parsed.value);
    if (found.error) return { csv: '', rowCount: 0, columns: [], error: found.error, note: null };
    if (!found.records.length) return { csv: '', rowCount: 0, columns: [], error: 'The list is empty, so there is nothing to write.', note: found.note };

    var table = toRows(found.records, {
      separator: options.separator === undefined ? '.' : options.separator
    });
    return {
      csv: toCsv(table.rows, { delimiter: options.delimiter === undefined ? ',' : options.delimiter }),
      rows: table.rows,
      rowCount: table.recordCount,
      columns: table.headers,
      error: null,
      note: found.note
    };
  }

    // Reading the bytes of a file the person dropped in. UTF-8 first, then the two byte order
  // marks that mean UTF-16 - which is what Excel's "Unicode Text" export writes, and the export
  // Arabic speakers reach for because it is the one that keeps Arabic intact. Without this the
  // UTF-16 file falls through to the code-page guess and every character arrives as garbage.
  // Scores a decoding: Arabic letters and ordinary printable text count in its favour,
  // control characters and replacement characters count hard against it.
  function badness(text) {
    var bad = 0, good = 0, n = text.length;
    for (var i = 0; i < n; i++) {
      var c = text.charCodeAt(i);
      if (c === 0 || (c < 0x20 && c !== 9 && c !== 10 && c !== 13) || c === 0xFFFD) { bad++; continue; }
      if (c < 0x7F) { good++; continue; }
      if ((c >= 0x0600 && c <= 0x06FF) || (c >= 0xFB50 && c <= 0xFEFF)) { good += 2; continue; }
      if ((c >= 0x00A0 && c <= 0x024F) || (c >= 0x2000 && c <= 0x206F) || (c >= 0x0600 && c <= 0x065F)) { good++; continue; }
      if (c === 0x20AC || c === 0x2018 || c === 0x2019 || c === 0x201C || c === 0x201D || c === 0x2013 || c === 0x2014) { good++; continue; }
      // Anything else - CJK, Hangul, private use, symbols - is what a single-byte Arabic file
      // turns into when it is read as UTF-16, so it counts against the reading.
      bad += 2;
    }
    return { bad: bad, score: good - bad * 4 };
  }

  function decodeBytes(bytes) {
    var b = bytes || new Uint8Array(0);
    if (!b.length) return { text: '', encoding: 'utf-8' };
    if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) {
      return { text: new TextDecoder('utf-16le').decode(b.subarray(2)), encoding: 'utf-16le' };
    }
    if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) {
      return { text: new TextDecoder('utf-16be').decode(b.subarray(2)), encoding: 'utf-16be' };
    }
    // No byte order mark. Excel and several ERP exports write UTF-16 without one, and an
    // Arabic file in that shape is mostly ASCII bytes in the low position plus 0x06 in the
    // high one, so a NUL count alone does not catch it and UTF-8 "succeeds" on the noise.
    // Decode every plausible way and keep the one with the fewest control characters.
    var evenNul = 0, oddNul = 0, pairs = 0;
    for (var i = 0; i + 1 < b.length; i += 2) {
      pairs++;
      if (b[i] === 0) evenNul++;
      if (b[i + 1] === 0) oddNul++;
    }
    if (pairs > 4 && oddNul > pairs * 0.6) return { text: new TextDecoder('utf-16le').decode(b), encoding: 'utf-16le' };
    if (pairs > 4 && evenNul > pairs * 0.6) return { text: new TextDecoder('utf-16be').decode(b), encoding: 'utf-16be' };

    var candidates = [];
    if (pairs > 4 && b.length % 2 === 0) {
      try {
        var le = new TextDecoder('utf-16le').decode(b);
        var sl = badness(le);
        candidates.push({ encoding: 'utf-16le', text: le, bad: sl.bad, score: sl.score });
      } catch (error) { /* ignore */ }
      try {
        var be = new TextDecoder('utf-16be').decode(b);
        var sb = badness(be);
        candidates.push({ encoding: 'utf-16be', text: be, bad: sb.bad, score: sb.score });
      } catch (error) { /* ignore */ }
    }
    var utf8 = null;
    try {
      var u = new TextDecoder('utf-8', { fatal: true }).decode(b);
      var su = badness(u);
      utf8 = { encoding: 'utf-8', text: u, bad: su.bad, score: su.score };
    } catch (error) { /* not UTF-8 */ }
    if (utf8) candidates.push(utf8);

    if (candidates.length) {
      var best = candidates[0];
      for (var k = 1; k < candidates.length; k++) {
        // A UTF-16 reading wins only if it scores strictly better, so ordinary UTF-8 text
        // that happens to be even-length is never pulled into UTF-16 by a tie.
        if (candidates[k].score > best.score) best = candidates[k];
      }
      if (best.bad === 0 || best.encoding === 'utf-8') return { text: best.text, encoding: best.encoding };
      // every reading has control characters: fall through to the legacy single-byte path
    }
    var high = 0, run = 0, longestRun = 0;
    for (var j = 0; j < b.length; j++) {
      if (b[j] < 0x80) { run = 0; continue; }
      high++;
      run++;
      if (run > longestRun) longestRun = run;
    }
    var encoding = high && longestRun >= 2 ? 'windows-1256' : 'windows-1252';
    return { text: new TextDecoder(encoding).decode(b), encoding: encoding };
  }

return {
    parseJson: parseJson,
    findRecords: findRecords,
    flatten: flatten,
    toRows: toRows,
    toCsv: toCsv,
    jsonToCsv: jsonToCsv,
    decodeBytes: decodeBytes
  };
});
