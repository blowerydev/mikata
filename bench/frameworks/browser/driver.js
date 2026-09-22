// In-page benchmark driver, injected before each app loads. Plain JS (not
// run through tsx) so the function reaches the page exactly as written.

// Resolves once the click's work has run and style/layout is up to date:
// a macrotask hop (after which synchronous, microtask and React sync-lane
// updates have all flushed), then a forced layout.
function settle() {
  return new Promise((done) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      void document.body.offsetHeight;
      done();
    };
    channel.port2.postMessage(0);
  });
}

function click(selector) {
  const el = document.querySelector(selector);
  if (!el) throw new Error(`No element for ${selector}`);
  el.click();
}

const rows = () => document.querySelectorAll('tbody tr');
const firstCell = (n) => rows()[n - 1]?.querySelector('td')?.textContent;

window.__measure = async function measure(spec) {
  const samples = [];
  for (let i = 0; i < spec.warmups + spec.runs; i++) {
    click('#clear');
    await settle();
    for (const selector of spec.setup) {
      click(selector);
      await settle();
    }
    const before = { second: firstCell(2), last: firstCell(999) };
    window.gc?.();
    await settle();

    const start = performance.now();
    click(spec.action);
    await settle();
    const elapsed = performance.now() - start;

    const count = rows().length;
    if (spec.expect.rows !== undefined && count !== spec.expect.rows) {
      throw new Error(`expected ${spec.expect.rows} rows, found ${count}`);
    }
    if (spec.expect.check === 'updated' && !rows()[0].textContent.includes(' !!!')) {
      throw new Error('row 1 was not updated');
    }
    if (spec.expect.check === 'selected' && !rows()[1].classList.contains('danger')) {
      throw new Error('row 2 was not selected');
    }
    if (spec.expect.check === 'swapped' && (firstCell(2) !== before.last || firstCell(999) !== before.second)) {
      throw new Error('rows 2 and 999 were not swapped');
    }
    if (i >= spec.warmups) samples.push(elapsed);
  }
  return samples;
};
