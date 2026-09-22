<script>
  import { buildData } from '../../shared/data.js';

  // Each row's label is its own piece of state so "update" changes text in
  // place; the list itself is replaced wholesale ($state.raw).
  class Row {
    label = $state('');
    constructor(id, label) {
      this.id = id;
      this.label = label;
    }
  }
  const makeRow = (id, label) => new Row(id, label);

  let rows = $state.raw([]);
  let selected = $state(null);

  const run = () => { rows = buildData(1000, makeRow); };
  const runLots = () => { rows = buildData(10000, makeRow); };
  const add = () => { rows = rows.concat(buildData(1000, makeRow)); };
  const update = () => {
    for (let i = 0; i < rows.length; i += 10) rows[i].label += ' !!!';
  };
  const clear = () => { rows = []; };
  const swapRows = () => {
    if (rows.length > 998) {
      const next = rows.slice();
      const tmp = next[1];
      next[1] = next[998];
      next[998] = tmp;
      rows = next;
    }
  };
  const remove = (id) => {
    const next = rows.slice();
    next.splice(next.findIndex((row) => row.id === id), 1);
    rows = next;
  };
</script>

<div class="container">
  <div class="jumbotron">
    <h1>Svelte</h1>
    <button type="button" class="btn" id="run" onclick={run}>Create 1,000 rows</button>
    <button type="button" class="btn" id="runlots" onclick={runLots}>Create 10,000 rows</button>
    <button type="button" class="btn" id="add" onclick={add}>Append 1,000 rows</button>
    <button type="button" class="btn" id="update" onclick={update}>Update every 10th row</button>
    <button type="button" class="btn" id="clear" onclick={clear}>Clear</button>
    <button type="button" class="btn" id="swaprows" onclick={swapRows}>Swap Rows</button>
  </div>
  <table class="table table-hover table-striped test-data">
    <tbody>
      {#each rows as row (row.id)}
        <tr class={selected === row.id ? 'danger' : ''}>
          <td class="col-md-1">{row.id}</td>
          <td class="col-md-4"><a onclick={() => (selected = row.id)}>{row.label}</a></td>
          <td class="col-md-1"><a onclick={() => remove(row.id)}><span class="remove" aria-hidden="true"></span></a></td>
          <td class="col-md-6"></td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>
