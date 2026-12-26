(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var SAMPLE = JSON.stringify([
    {
      id: 1,
      customer: { name: 'Ana Ruiz', city: 'Lisbon' },
      total: 1240.5,
      tags: ['vip', 'repeat'],
      lines: [{ sku: 'A-1', qty: 2 }, { sku: 'B-7', qty: 1 }]
    },
    {
      id: 2,
      customer: { name: 'Ben Carter', city: 'Berlin' },
      total: 980,
      tags: [],
      lines: [{ sku: 'C-3', qty: 4 }]
    }
  ], null, 2);

  var state = { csv: null, fileName: 'data' };

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function render() {
    var text = $('json').value;
    var delimiter = $('delimiter').value;
    var separator = $('separator').value || '.';

    if (!text.trim()) {
      $('summary').textContent = 'Paste JSON on the left and the columns appear here.';
      $('preview').innerHTML = '';
      state.csv = null;
      $('download').disabled = true;
      return;
    }

    var result = JSON2CSV.jsonToCsv(text, { delimiter: delimiter, separator: separator });
    if (result.error) {
      $('summary').innerHTML = '<span class="warn">' + escapeHtml(result.error) + '</span>';
      $('preview').innerHTML = '';
      state.csv = null;
      $('download').disabled = true;
      return;
    }

    var summary = '<span class="count">' + result.rowCount + '</span> row' + (result.rowCount === 1 ? '' : 's') +
      ' and <span class="count">' + result.columns.length + '</span> column' + (result.columns.length === 1 ? '' : 's') + '.';
    if (result.note) summary += ' ' + escapeHtml(result.note);
    $('summary').innerHTML = summary;

    var rows = result.rows;
    var html = '<tr>' + rows[0].map(function (name) { return '<th>' + escapeHtml(name) + '</th>'; }).join('') + '</tr>';
    var limit = Math.min(rows.length, 10);
    for (var r = 1; r < limit; r++) {
      html += '<tr>' + rows[r].map(function (cell) { return '<td class="mono">' + escapeHtml(cell) + '</td>'; }).join('') + '</tr>';
    }
    $('preview').innerHTML = html;
    $('more').textContent = rows.length > limit
      ? 'Showing the first ' + (limit - 1) + ' of ' + result.rowCount + ' rows. The download has all of them.'
      : '';
    state.csv = result.csv;
    $('download').disabled = false;
  }

  $('sample').addEventListener('click', function () {
    $('json').value = SAMPLE;
    render();
  });

  $('clear').addEventListener('click', function () {
    $('json').value = '';
    render();
  });

  $('json').addEventListener('input', render);
  $('delimiter').addEventListener('change', render);
  $('separator').addEventListener('input', render);

  // Reads a file as text. UTF-8 first, and only when the bytes are not valid UTF-8 does it
  // fall back: Windows-1256 when the high bytes look Arabic, Windows-1252 otherwise.
  // Reads a file as text. The sniffing lives in core.js so it can be tested: UTF-8
  // first, then the UTF-16 byte order marks Excel writes, then the code-page guess.
  function readFileText(file, done) {
    var reader = new FileReader();
    reader.onload = function () {
      var result = JSON2CSV.decodeBytes(new Uint8Array(reader.result));
      done(result.text, result.encoding);
    };
    reader.readAsArrayBuffer(file);
  }

  function showEncoding(encoding) {
    var note = $('encoding-note');
    if (!note) return;
    if (encoding === 'utf-8') {
      note.textContent = '';
      note.classList.add('hidden');
      return;
    }
    note.textContent = 'Read as ' + encoding + '. If the text looks wrong, save the file as CSV UTF-8 and load it again.';
    note.classList.remove('hidden');
  }

  $('file').addEventListener('change', function () {
    if (!this.files || !this.files[0]) return;
    var file = this.files[0];
    readFileText(file, function (text, encoding) {
      showEncoding(encoding);
      $('json').value = text;
      state.fileName = file.name.replace(/\.json$/i, '');
      render();
    });
  });

  $('download').addEventListener('click', function () {
    if (!state.csv) return;
    var blob = new Blob(['\uFEFF' + state.csv], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = state.fileName + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  });

  $('copy').addEventListener('click', function () {
    if (!state.csv) return;
    var button = this;
    navigator.clipboard.writeText(state.csv).then(function () {
      button.textContent = 'Copied';
      setTimeout(function () { button.textContent = 'Copy the CSV'; }, 1500);
    }).catch(function () {
      button.textContent = 'Select it above and copy';
    });
  });
})();
